#!/usr/bin/env node
'use strict';

/**
 * PlotStudio Model Context Protocol (MCP) Stdio Server.
 * Zero third-party dependencies. Compatible with Claude Code, OpenCode,
 * Codex CLI, Google Antigravity, and any standard MCP stdio client.
 */
const fs = require('fs');
const path = require('path');
const { BrowserSession } = require('./lib/mcp-cdp');
const { TOOL_SPECS } = require('./lib/mcp-tools');

const REPO_ROOT = path.resolve(__dirname, '..');
const WORK_DIR = process.env.PLOTSTUDIO_WORKDIR ? path.resolve(process.env.PLOTSTUDIO_WORKDIR) : REPO_ROOT;

const SUPPORTED_PROTOCOL_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];

const pkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8'));

class PlotStudioMcpServer {
  constructor() {
    this.session = new BrowserSession(REPO_ROOT);
    this.toolMap = new Map(TOOL_SPECS.map((t) => [t.name, t]));
    this.framing = 'ndjson'; // 'ndjson' | 'content-length'
    this.inBuffer = Buffer.alloc(0);
    this.closed = false;
    this.logLevel = 'info';
  }

  log(level, msg) {
    process.stderr.write(`[plotstudio-mcp:${level}] ${msg}\n`);
  }

  sendMessage(payload) {
    const json = JSON.stringify(payload);
    if (this.framing === 'content-length') {
      const len = Buffer.byteLength(json, 'utf8');
      process.stdout.write(`Content-Length: ${len}\r\n\r\n${json}`);
    } else {
      process.stdout.write(`${json}\n`);
    }
  }

  sendResult(id, result) {
    this.sendMessage({ jsonrpc: '2.0', id, result });
  }

  sendError(id, code, message, data) {
    const err = { code, message };
    if (data !== undefined) err.data = data;
    this.sendMessage({ jsonrpc: '2.0', id, error: err });
  }

  async handleRequest(msg) {
    if (!msg || typeof msg !== 'object') {
      this.sendError(null, -32600, 'Invalid JSON-RPC request');
      return;
    }

    const { id, method, params } = msg;
    const isNotification = id === undefined || id === null;

    try {
      if (method === 'initialize') {
        const reqVer = params && params.protocolVersion;
        const protocolVersion = SUPPORTED_PROTOCOL_VERSIONS.includes(reqVer)
          ? reqVer
          : SUPPORTED_PROTOCOL_VERSIONS[0];
        this.sendResult(id, {
          protocolVersion,
          capabilities: {
            tools: { listChanged: false },
            resources: { subscribe: false, listChanged: false },
            prompts: { listChanged: false },
            logging: {},
          },
          serverInfo: {
            name: 'plotstudio',
            version: pkg.version || '2026.2.0',
          },
          instructions:
            'Full headless/headed control over PlotStudio (17 tools): session lifecycle, live UI & Pro modal automation (inspect_modal / interact_modal), screenshots, multi-sheet workbooks, data reshape/pivot/join/file-import, F(x) formulas & DAG scripts, charts & specialty plots, Axis Master, NLFit Pro (single/global/multipeak/compare_aicc), signal filtering/PSD/STFT/CWT/DWT/2D-COS, thermal/chem/chrom/DOE/domain-fit/ODE suites, stats/multivar/biostat/SPC/timeseries/Bayesian/optimization/surface/calculus, layout composer & themes, SVG/layout_svg/PNG/XLSX/project exports, and live runtime inspection.',
        });
        return;
      }

      if (method === 'notifications/initialized' || method === 'notifications/cancelled') {
        return;
      }

      if (method === 'ping') {
        if (!isNotification) this.sendResult(id, {});
        return;
      }

      if (method === 'logging/setLevel') {
        if (params && params.level) this.logLevel = String(params.level);
        if (!isNotification) this.sendResult(id, {});
        return;
      }

      if (method === 'tools/list') {
        const tools = TOOL_SPECS.map((t) => {
          const item = {
            name: t.name,
            description: t.description,
            inputSchema: t.inputSchema,
          };
          if (t.annotations) item.annotations = t.annotations;
          return item;
        });
        this.sendResult(id, { tools });
        return;
      }

      if (method === 'tools/call') {
        const name = params && params.name;
        const toolArgs = (params && params.arguments) || {};
        const spec = this.toolMap.get(name);
        if (!spec) {
          this.sendError(id, -32602, `Unknown tool: ${name}`);
          return;
        }
        try {
          const result = await spec.handler(
            {
              session: this.session,
              repoRoot: REPO_ROOT,
              workDir: WORK_DIR,
              server: this,
            },
            toolArgs
          );
          this.sendResult(id, result);
        } catch (err) {
          this.sendResult(id, {
            isError: true,
            content: [{ type: 'text', text: `Tool "${name}" failed: ${err && err.message ? err.message : String(err)}` }],
          });
        }
        return;
      }

      if (method === 'resources/list') {
        this.sendResult(id, {
          resources: [
            {
              uri: 'plotstudio://session/state',
              name: 'PlotStudio Session & Workbook State',
              description: 'Active views, theme, sheets, graph count, layout shelf count, and captured console/runtime errors.',
              mimeType: 'application/json',
            },
            {
              uri: 'plotstudio://session/chart.svg',
              name: 'Active Chart Vector SVG',
              description: 'Live vector SVG markup exported via PSExport.buildSvgString.',
              mimeType: 'image/svg+xml',
            },
            {
              uri: 'plotstudio://session/layout.svg',
              name: 'Composed Multi-Panel Layout SVG',
              description: 'Live multi-panel SVG composed from PS_LAYOUT_COMPOSE_PRO shelf.',
              mimeType: 'image/svg+xml',
            },
            {
              uri: 'plotstudio://session/screenshot.png',
              name: 'Live Workbench PNG Screenshot',
              description: 'PNG screenshot binary resource of the current PlotStudio browser viewport.',
              mimeType: 'image/png',
            },
            {
              uri: 'plotstudio://capabilities/catalog',
              name: 'PlotStudio Algorithms & Suites Catalog',
              description: 'Available Pro modules, regression models, chart types, signal tools, theme presets, and scientific workflows.',
              mimeType: 'application/json',
            },
            {
              uri: 'plotstudio://docs/architecture',
              name: 'PlotStudio Architecture Guide',
              description: 'Modular source structure and design notes.',
              mimeType: 'text/markdown',
            },
          ],
        });
        return;
      }

      if (method === 'resources/read') {
        const uri = params && params.uri;
        if (uri === 'plotstudio://docs/architecture') {
          const archPath = path.join(REPO_ROOT, 'docs', 'ARCHITECTURE.md');
          const text = fs.existsSync(archPath) ? fs.readFileSync(archPath, 'utf8') : '# PlotStudio Architecture';
          this.sendResult(id, {
            contents: [{ uri, mimeType: 'text/markdown', text }],
          });
          return;
        }
        if (uri === 'plotstudio://session/state') {
          const snap = await this.session.callFn(() => ({
            theme: document.documentElement.dataset.theme || document.body.getAttribute('data-theme') || 'light',
            sheetsCount: (window.sheets && window.sheets.length) || 0,
            activeSheetIdx: window.activeSheetIdx || 0,
            numRows: window.numRows || 0,
            columns: (window.columns || []).map((c, i) => ({ index: i, name: c.name, longName: c.longName, units: c.units, type: c.type })),
            graphsCount: (window.graphs && window.graphs.length) || 0,
            activeGraphIdx: window.activeGraphIdx || 0,
            layoutPanelsCount: (window.PS_LAYOUT_COMPOSE_PRO && PS_LAYOUT_COMPOSE_PRO.shelf ? PS_LAYOUT_COMPOSE_PRO.shelf.length : 0),
            chartTitle: (document.getElementById('chartTitle') || {}).value || '',
          }));
          this.sendResult(id, {
            contents: [{ uri, mimeType: 'application/json', text: JSON.stringify({ browser: this.session.status(), workbench: snap }, null, 2) }],
          });
          return;
        }
        if (uri === 'plotstudio://session/chart.svg') {
          const svg = await this.session.callFn(() => {
            if (!window.PSExport || typeof PSExport.buildSvgString !== 'function') {
              throw new Error('PSExport.buildSvgString unavailable');
            }
            return PSExport.buildSvgString({ bg: '#ffffff' });
          });
          this.sendResult(id, {
            contents: [{ uri, mimeType: 'image/svg+xml', text: svg }],
          });
          return;
        }
        if (uri === 'plotstudio://session/layout.svg') {
          const svg = await this.session.callFn(() => {
            const LC = window.PS_LAYOUT_COMPOSE_PRO;
            if (!LC || typeof LC.composeLayoutSvg !== 'function') {
              throw new Error('PS_LAYOUT_COMPOSE_PRO unavailable');
            }
            const panels = LC.shelf && LC.shelf.length ? LC.shelf : LC.captureAllOpenGraphs();
            return LC.composeLayoutSvg(panels, {});
          });
          this.sendResult(id, {
            contents: [{ uri, mimeType: 'image/svg+xml', text: svg }],
          });
          return;
        }
        if (uri === 'plotstudio://session/screenshot.png') {
          const b64 = await this.session.captureScreenshot();
          this.sendResult(id, {
            contents: [{ uri, mimeType: 'image/png', blob: b64 }],
          });
          return;
        }
        if (uri === 'plotstudio://capabilities/catalog') {
          const cat = await this.session.callFn(() => ({
            proModules: Object.keys(window).filter((k) => /^PS_/.test(k)),
            fitModels: Array.from(document.querySelectorAll('#fitType option')).map((o) => ({ id: o.value, label: o.textContent })),
            nlfitModels: window.PS_NLFIT_PRO && PS_NLFIT_PRO.MODELS ? Object.keys(PS_NLFIT_PRO.MODELS) : [],
            chartTypes: Array.from(document.querySelectorAll('#chartTypeSelect option')).map((o) => ({ id: o.value, label: o.textContent })),
            palettes: Array.from(document.querySelectorAll('#paletteSelect option')).map((o) => ({ id: o.value, label: o.textContent })),
            themePresets: window.PS_THEME_CLONE_PRO && PS_THEME_CLONE_PRO.THEME_PRESETS ? Object.keys(PS_THEME_CLONE_PRO.THEME_PRESETS) : [],
            journalPresets: Array.from(document.querySelectorAll('#psJournalSelect option')).filter((o) => o.value).map((o) => o.value),
          }));
          this.sendResult(id, {
            contents: [{ uri, mimeType: 'application/json', text: JSON.stringify(cat, null, 2) }],
          });
          return;
        }
        this.sendError(id, -32602, `Unknown resource URI: ${uri}`);
        return;
      }

      if (method === 'prompts/list') {
        this.sendResult(id, {
          prompts: [
            {
              name: 'analyze_and_plot',
              description: 'Load tabular data into PlotStudio, inspect statistics, render a publication chart, and visually verify via screenshot.',
              arguments: [
                { name: 'goal', description: 'What scientific data and chart style to produce', required: true },
              ],
            },
            {
              name: 'curve_fitting_workflow',
              description: 'Fit parametric or custom nonlinear models via plotstudio_fit, inspect parameters/residuals, and export figure.',
              arguments: [
                { name: 'model', description: 'Model family (e.g. gaussian, expdecay, fourpl, custom)', required: false },
              ],
            },
            {
              name: 'publication_export',
              description: 'Apply journal preset formatting, verify SVG/PNG visual quality in Light and Dark themes, and export vector artifacts.',
              arguments: [
                { name: 'journal', description: 'Target preset (e.g. Nature, Science, ACS, IEEE)', required: false },
              ],
            },
          ],
        });
        return;
      }

      if (method === 'prompts/get') {
        const pName = params && params.name;
        const pArgs = (params && params.arguments) || {};
        if (pName === 'analyze_and_plot') {
          this.sendResult(id, {
            messages: [
              {
                role: 'user',
                content: {
                  type: 'text',
                  text: `Use PlotStudio MCP tools to accomplish: ${pArgs.goal || 'load dataset, plot, and inspect'}.\n1. Load data via plotstudio_sheet_write.\n2. Plot and apply styling via plotstudio_plot & plotstudio_axis.\n3. Verify visually using plotstudio_screenshot.`,
                },
              },
            ],
          });
          return;
        }
        if (pName === 'curve_fitting_workflow') {
          this.sendResult(id, {
            messages: [
              {
                role: 'user',
                content: {
                  type: 'text',
                  text: `Run a regression workflow in PlotStudio using model "${pArgs.model || 'gaussian'}": inspect data via plotstudio_sheet_read, run plotstudio_fit, overlay on graph, inspect residuals with plotstudio_screenshot, and export via plotstudio_export.`,
                },
              },
            ],
          });
          return;
        }
        if (pName === 'publication_export') {
          this.sendResult(id, {
            messages: [
              {
                role: 'user',
                content: {
                  type: 'text',
                  text: `Format the active PlotStudio figure for publication (${pArgs.journal || 'Nature'}), verify Dark/Light contrast with plotstudio_screenshot, and save SVG + PNG + XLSX via plotstudio_export.`,
                },
              },
            ],
          });
          return;
        }
        this.sendError(id, -32602, `Unknown prompt: ${pName}`);
        return;
      }

      if (!isNotification) {
        this.sendError(id, -32601, `Method not found: ${method}`);
      }
    } catch (err) {
      if (!isNotification) {
        this.sendError(id, -32603, err && err.message ? err.message : String(err));
      } else {
        this.log('error', `Unhandled notification error: ${err && err.stack ? err.stack : err}`);
      }
    }
  }

  _processBuffer() {
    while (this.inBuffer.length > 0) {
      // Skip leading whitespace before checking framing
      let ws = 0;
      while (ws < this.inBuffer.length && (this.inBuffer[ws] === 0x20 || this.inBuffer[ws] === 0x09 || this.inBuffer[ws] === 0x0d || this.inBuffer[ws] === 0x0a)) {
        ws++;
      }
      if (ws > 0) this.inBuffer = this.inBuffer.slice(ws);
      if (this.inBuffer.length === 0) return;

      const peekHead = this.inBuffer.slice(0, Math.min(32, this.inBuffer.length)).toString('ascii');
      if (/^Content-Length:\s*\d+/i.test(peekHead)) {
        const sepIdx = this.inBuffer.indexOf('\r\n\r\n');
        const sepLfIdx = this.inBuffer.indexOf('\n\n');
        let hdrEnd = -1;
        let sepLen = 4;
        if (sepIdx !== -1 && (sepLfIdx === -1 || sepIdx < sepLfIdx)) {
          hdrEnd = sepIdx;
          sepLen = 4;
        } else if (sepLfIdx !== -1) {
          hdrEnd = sepLfIdx;
          sepLen = 2;
        }
        if (hdrEnd === -1) return;

        const hdrText = this.inBuffer.slice(0, hdrEnd).toString('ascii');
        const m = hdrText.match(/Content-Length:\s*(\d+)/i);
        if (!m) {
          this.inBuffer = this.inBuffer.slice(hdrEnd + sepLen);
          continue;
        }
        const contentLen = parseInt(m[1], 10);
        const bodyStart = hdrEnd + sepLen;
        if (this.inBuffer.length < bodyStart + contentLen) return;

        this.framing = 'content-length';
        const rawBody = this.inBuffer.slice(bodyStart, bodyStart + contentLen).toString('utf8');
        this.inBuffer = this.inBuffer.slice(bodyStart + contentLen);
        this._dispatchRawJson(rawBody);
      } else {
        const nlIdx = this.inBuffer.indexOf('\n');
        if (nlIdx === -1) return;
        const line = this.inBuffer.slice(0, nlIdx).toString('utf8').trim();
        this.inBuffer = this.inBuffer.slice(nlIdx + 1);
        if (line) {
          this.framing = 'ndjson';
          this._dispatchRawJson(line);
        }
      }
    }
  }

  _dispatchRawJson(text) {
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch (err) {
      this.sendError(null, -32700, `Parse error: ${err.message}`);
      return;
    }
    const items = Array.isArray(parsed) ? parsed : [parsed];
    items.forEach((msg) => {
      Promise.resolve(this.handleRequest(msg)).catch((err) => {
        this.log('error', `Dispatch error: ${err && err.stack ? err.stack : err}`);
      });
    });
  }

  async shutdown() {
    if (this.closed) return;
    this.closed = true;
    await this.session.close();
  }

  start() {
    process.stdin.on('data', (chunk) => {
      this.inBuffer = Buffer.concat([this.inBuffer, chunk]);
      this._processBuffer();
    });
    process.stdin.on('end', () => {
      this.shutdown().finally(() => process.exit(0));
    });
    process.on('SIGINT', () => {
      this.shutdown().finally(() => process.exit(0));
    });
    process.on('SIGTERM', () => {
      this.shutdown().finally(() => process.exit(0));
    });
  }
}

if (require.main === module) {
  const server = new PlotStudioMcpServer();
  server.start();
}

module.exports = { PlotStudioMcpServer };
