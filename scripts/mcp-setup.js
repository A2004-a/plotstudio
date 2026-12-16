#!/usr/bin/env node
'use strict';

/**
 * Generates and optionally installs MCP configuration files for:
 * - Claude Code (.mcp.json / ~/.claude.json)
 * - OpenCode (opencode.json / ~/.config/opencode/opencode.json)
 * - Codex CLI (.codex/config.toml / ~/.codex/config.toml)
 * - Antigravity (~/.gemini/config/mcp_config.json / ~/.gemini/antigravity/mcp_config.json)
 */
const fs = require('fs');
const path = require('path');
const os = require('os');

const REPO_ROOT = path.resolve(__dirname, '..');
const SERVER_PATH = path.resolve(__dirname, 'mcp-server.js');
const REL_SERVER_PATH = 'scripts/mcp-server.js';

function getClientPayloads(useAbsolute) {
  const srv = useAbsolute ? SERVER_PATH : REL_SERVER_PATH;
  return {
    claude: {
      mcpServers: {
        plotstudio: {
          type: 'stdio',
          command: 'node',
          args: [srv],
          env: {
            PLOTSTUDIO_WORKDIR: REPO_ROOT,
          },
        },
      },
    },
    opencode: {
      $schema: 'https://opencode.ai/config.json',
      mcp: {
        plotstudio: {
          type: 'local',
          command: ['node', srv],
          enabled: true,
          environment: {
            PLOTSTUDIO_WORKDIR: REPO_ROOT,
          },
        },
      },
    },
    antigravity: {
      mcpServers: {
        plotstudio: {
          command: 'node',
          args: [srv],
          env: {
            PLOTSTUDIO_WORKDIR: REPO_ROOT,
          },
        },
      },
    },
    codexToml: [
      '[mcp_servers.plotstudio]',
      'command = "node"',
      `args = [${JSON.stringify(srv)}]`,
      'startup_timeout_sec = 20',
      'tool_timeout_sec = 120',
      '',
      '[mcp_servers.plotstudio.env]',
      `PLOTSTUDIO_WORKDIR = ${JSON.stringify(REPO_ROOT)}`,
    ].join('\n'),
  };
}

function mergeJsonFile(filePath, mutator) {
  let obj = {};
  if (fs.existsSync(filePath)) {
    const raw = fs.readFileSync(filePath, 'utf8').trim();
    if (raw) obj = JSON.parse(raw);
  }
  mutator(obj);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(obj, null, 2) + '\n', 'utf8');
  return filePath;
}

function upsertTomlBlock(filePath, blockHeader, blockText) {
  let raw = fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : '';
  const escaped = blockHeader.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const stripSection = (txt, hdr) => {
    const re = new RegExp(`(^|\\r?\\n)\\[${hdr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\][\\s\\S]*?(?=\\r?\\n\\[|$)`, 'g');
    return txt.replace(re, '').trim();
  };
  raw = stripSection(raw, blockHeader);
  raw = stripSection(raw, blockHeader + '.env');
  const next = (raw ? raw + '\n\n' : '') + blockText.trim() + '\n';
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, next, 'utf8');
  void escaped;
  return filePath;
}

function installTarget(target, opts) {
  const home = (opts && opts.homeDir) || process.env.PLOTSTUDIO_TEST_HOME || os.homedir();
  const abs = getClientPayloads(true);
  const updated = [];

  const doClaude = () => {
    updated.push(
      mergeJsonFile(path.join(home, '.claude.json'), (obj) => {
        obj.mcpServers = obj.mcpServers || {};
        obj.mcpServers.plotstudio = abs.claude.mcpServers.plotstudio;
      })
    );
  };
  const doOpenCode = () => {
    updated.push(
      mergeJsonFile(path.join(home, '.config', 'opencode', 'opencode.json'), (obj) => {
        obj.$schema = obj.$schema || 'https://opencode.ai/config.json';
        obj.mcp = obj.mcp || {};
        obj.mcp.plotstudio = abs.opencode.mcp.plotstudio;
      })
    );
  };
  const doCodex = () => {
    updated.push(upsertTomlBlock(path.join(home, '.codex', 'config.toml'), 'mcp_servers.plotstudio', abs.codexToml));
  };
  const doAntigravity = () => {
    const agyPaths = [
      path.join(home, '.gemini', 'config', 'mcp_config.json'),
      path.join(home, '.gemini', 'antigravity', 'mcp_config.json'),
    ];
    agyPaths.forEach((p) => {
      if (fs.existsSync(path.dirname(p)) || p.includes(path.join('.gemini', 'config'))) {
        updated.push(
          mergeJsonFile(p, (obj) => {
            obj.mcpServers = obj.mcpServers || {};
            obj.mcpServers.plotstudio = abs.antigravity.mcpServers.plotstudio;
          })
        );
      }
    });
  };

  if (target === 'claude' || target === 'all') doClaude();
  if (target === 'opencode' || target === 'all') doOpenCode();
  if (target === 'codex' || target === 'all') doCodex();
  if (target === 'antigravity' || target === 'all') doAntigravity();
  return updated;
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const installIdx = args.indexOf('--install');
  if (installIdx !== -1) {
    const target = (args[installIdx + 1] || 'all').toLowerCase();
    const valid = ['all', 'claude', 'opencode', 'codex', 'antigravity'];
    if (!valid.includes(target)) {
      console.error(`Invalid --install target "${target}". Use one of: ${valid.join(', ')}`);
      process.exit(1);
    }
    const files = installTarget(target);
    console.log(JSON.stringify({ installed: files }, null, 2));
  } else {
    const payloads = getClientPayloads(true);
    console.log('PlotStudio MCP Server Path:', SERVER_PATH);
    console.log('\n=== Claude Code (.mcp.json / ~/.claude.json) ===\n' + JSON.stringify(payloads.claude, null, 2));
    console.log('\n=== OpenCode (opencode.json / ~/.config/opencode/opencode.json) ===\n' + JSON.stringify(payloads.opencode, null, 2));
    console.log('\n=== Codex CLI (~/.codex/config.toml) ===\n' + payloads.codexToml);
    console.log('\n=== Antigravity (~/.gemini/config/mcp_config.json) ===\n' + JSON.stringify(payloads.antigravity, null, 2));
    console.log('\nRun with --install all (or claude|opencode|codex|antigravity) to write global config entries automatically.');
  }
}

module.exports = { getClientPayloads, installTarget };
