'use strict';

/**
 * Zero-dependency embedded static HTTP server, RFC 6455 WebSocket client,
 * and Chrome DevTools Protocol (CDP) controller for PlotStudio MCP.
 */
const http = require('http');
const net = require('net');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.csv': 'text/csv; charset=utf-8',
  '.tsv': 'text/tab-separated-values; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function findFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = addr && addr.port;
      srv.close((err) => (err ? reject(err) : resolve(port)));
    });
  });
}

function startStaticServer(repoRoot) {
  const rootResolved = path.resolve(repoRoot);
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const rawPath = (req.url || '/').split('?')[0];
      if (rawPath === '/__mcp_health') {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: true }));
        return;
      }
      let decoded;
      try {
        decoded = decodeURIComponent(rawPath);
      } catch (_) {
        res.writeHead(400);
        res.end('Bad request');
        return;
      }
      const relPath = decoded === '/' ? 'index.html' : decoded.replace(/^\/+/, '');
      const fullPath = path.resolve(rootResolved, relPath);
      if (!fullPath.startsWith(rootResolved + path.sep) && fullPath !== rootResolved) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }
      if (!fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(fullPath).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'Cache-Control': 'no-store',
      });
      const stream = fs.createReadStream(fullPath);
      stream.on('error', () => {
        if (!res.headersSent) res.writeHead(500);
        res.end('Internal error');
      });
      stream.pipe(res);
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({
        server,
        port: addr.port,
        baseUrl: `http://127.0.0.1:${addr.port}`,
        close: () => new Promise((r) => server.close(() => r())),
      });
    });
  });
}

function getHttpJson(urlStr) {
  return new Promise((resolve, reject) => {
    http
      .get(urlStr, (res) => {
        let raw = '';
        res.setEncoding('utf8');
        res.on('data', (c) => {
          raw += c;
        });
        res.on('end', () => {
          try {
            resolve(JSON.parse(raw));
          } catch (err) {
            reject(new Error(`Invalid JSON from ${urlStr}: ${err.message}`));
          }
        });
      })
      .on('error', reject);
  });
}

/**
 * Pure Node.js RFC 6455 WebSocket client so zero external ws dependency is required
 * across Node 18 through Node 26+.
 */
class MinimalWsClient {
  constructor(wsUrl) {
    this.url = new URL(wsUrl);
    this.socket = null;
    this.buffer = Buffer.alloc(0);
    this.fragments = [];
    this.fragOpcode = 0;
    this.closed = false;
    this.onMessage = null;
    this.onClose = null;
    this.onError = null;
  }

  connect() {
    return new Promise((resolve, reject) => {
      const host = this.url.hostname;
      const port = Number(this.url.port || (this.url.protocol === 'wss:' ? 443 : 80));
      const reqPath = this.url.pathname + this.url.search;
      const key = crypto.randomBytes(16).toString('base64');

      const sock = net.connect({ host, port });
      this.socket = sock;
      let upgraded = false;

      const onInitialError = (err) => {
        sock.destroy();
        reject(err);
      };
      sock.once('error', onInitialError);

      sock.once('connect', () => {
        const headers = [
          `GET ${reqPath} HTTP/1.1`,
          `Host: ${host}:${port}`,
          'Upgrade: websocket',
          'Connection: Upgrade',
          `Sec-WebSocket-Key: ${key}`,
          'Sec-WebSocket-Version: 13',
          '\r\n',
        ].join('\r\n');
        sock.write(headers);
      });

      const onData = (chunk) => {
        this.buffer = Buffer.concat([this.buffer, chunk]);
        if (!upgraded) {
          const idx = this.buffer.indexOf('\r\n\r\n');
          if (idx === -1) return;
          const head = this.buffer.slice(0, idx).toString('utf8');
          if (!/^HTTP\/1\.1 101 /i.test(head)) {
            sock.removeListener('error', onInitialError);
            sock.destroy();
            reject(new Error('WebSocket handshake failed: ' + head.split('\r\n')[0]));
            return;
          }
          upgraded = true;
          this.buffer = this.buffer.slice(idx + 4);
          sock.removeListener('error', onInitialError);
          sock.on('error', (err) => {
            if (this.onError) this.onError(err);
          });
          sock.on('close', () => {
            this.closed = true;
            if (this.onClose) this.onClose();
          });
          resolve();
        }
        this._drainFrames();
      };

      sock.on('data', onData);
    });
  }

  _sendFrame(opcode, payloadBuf) {
    if (this.closed || !this.socket || this.socket.destroyed) return;
    const len = payloadBuf.length;
    const mask = crypto.randomBytes(4);
    let header;
    if (len < 126) {
      header = Buffer.alloc(6);
      header[0] = 0x80 | (opcode & 0x0f);
      header[1] = 0x80 | len;
      mask.copy(header, 2);
    } else if (len < 65536) {
      header = Buffer.alloc(8);
      header[0] = 0x80 | (opcode & 0x0f);
      header[1] = 0x80 | 126;
      header.writeUInt16BE(len, 2);
      mask.copy(header, 4);
    } else {
      header = Buffer.alloc(14);
      header[0] = 0x80 | (opcode & 0x0f);
      header[1] = 0x80 | 127;
      header.writeBigUInt64BE(BigInt(len), 2);
      mask.copy(header, 10);
    }
    const masked = Buffer.allocUnsafe(len);
    for (let i = 0; i < len; i++) masked[i] = payloadBuf[i] ^ mask[i & 3];
    this.socket.write(Buffer.concat([header, masked]));
  }

  sendText(text) {
    this._sendFrame(0x1, Buffer.from(String(text), 'utf8'));
  }

  _drainFrames() {
    while (this.buffer.length >= 2) {
      const b0 = this.buffer[0];
      const b1 = this.buffer[1];
      const fin = (b0 & 0x80) !== 0;
      const opcode = b0 & 0x0f;
      const isMasked = (b1 & 0x80) !== 0;
      let payloadLen = b1 & 0x7f;
      let offset = 2;

      if (payloadLen === 126) {
        if (this.buffer.length < 4) return;
        payloadLen = this.buffer.readUInt16BE(2);
        offset = 4;
      } else if (payloadLen === 127) {
        if (this.buffer.length < 10) return;
        payloadLen = Number(this.buffer.readBigUInt64BE(2));
        offset = 10;
      }

      const maskBytes = isMasked ? 4 : 0;
      if (this.buffer.length < offset + maskBytes + payloadLen) return;

      let payload = this.buffer.slice(offset + maskBytes, offset + maskBytes + payloadLen);
      if (isMasked) {
        const mask = this.buffer.slice(offset, offset + 4);
        const unmasked = Buffer.allocUnsafe(payloadLen);
        for (let i = 0; i < payloadLen; i++) unmasked[i] = payload[i] ^ mask[i & 3];
        payload = unmasked;
      }
      this.buffer = this.buffer.slice(offset + maskBytes + payloadLen);

      if (opcode === 0x8) {
        // Close frame
        try {
          this._sendFrame(0x8, Buffer.alloc(0));
        } catch (_) {}
        this.close();
        return;
      }
      if (opcode === 0x9) {
        // Ping -> Pong
        this._sendFrame(0xa, payload);
        continue;
      }
      if (opcode === 0xa) {
        continue;
      }

      if (opcode !== 0x0) {
        this.fragOpcode = opcode;
        this.fragments = [payload];
      } else {
        this.fragments.push(payload);
      }

      if (fin) {
        const full = Buffer.concat(this.fragments);
        this.fragments = [];
        if ((this.fragOpcode === 0x1 || this.fragOpcode === 0x2) && this.onMessage) {
          this.onMessage(full.toString('utf8'));
        }
      }
    }
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    try {
      if (this.socket && !this.socket.destroyed) this.socket.destroy();
    } catch (_) {}
  }
}

function findBrowserExecutable() {
  const envBin = process.env.PLOTSTUDIO_BROWSER || process.env.CHROME_PATH;
  if (envBin && fs.existsSync(envBin)) return envBin;

  const platform = process.platform;
  const candidates = [];
  if (platform === 'win32') {
    const pf = process.env['ProgramFiles'] || 'C:\\Program Files';
    const pf86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
    const localApp = process.env.LOCALAPPDATA || '';
    candidates.push(
      path.join(pf, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(pf86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(localApp, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(pf86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      path.join(pf, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      path.join(pf, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe')
    );
  } else if (platform === 'darwin') {
    candidates.push(
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
      '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser'
    );
  } else {
    candidates.push(
      '/usr/bin/google-chrome',
      '/usr/bin/google-chrome-stable',
      '/usr/bin/chromium',
      '/usr/bin/chromium-browser',
      '/snap/bin/chromium',
      '/usr/bin/microsoft-edge'
    );
  }

  for (const c of candidates) {
    if (c && fs.existsSync(c)) return c;
  }
  throw new Error(
    'No Chromium/Chrome/Edge browser executable found. Set PLOTSTUDIO_BROWSER or CHROME_PATH environment variable.'
  );
}

class BrowserSession {
  constructor(repoRoot) {
    this.repoRoot = path.resolve(repoRoot);
    this.httpInfo = null;
    this.chrome = null;
    this.ws = null;
    this.userDataDir = null;
    this.cmdId = 0;
    this.pending = new Map();
    this.runtimeErrors = [];
    this.consoleErrors = [];
    this.options = { headless: true, target: 'index', width: 1366, height: 820 };
    this.ready = false;
    this.bootPromise = null;
  }

  async ensureReady(opts) {
    const req = Object.assign({}, this.options, opts || {});
    const needsRestart =
      this.ready &&
      ((opts && opts.headless !== undefined && Boolean(opts.headless) !== Boolean(this.options.headless)) ||
        (opts && opts.target && opts.target !== this.options.target));

    if (needsRestart) {
      await this.close();
    }
    if (this.ready && this.chrome && !this.chrome.killed && this.ws && !this.ws.closed) {
      if (opts && (opts.width || opts.height)) {
        await this.setViewport(opts.width || this.options.width, opts.height || this.options.height, !!opts.mobile);
      }
      return this.status();
    }
    if (this.bootPromise) return this.bootPromise;

    this.bootPromise = this._boot(req).finally(() => {
      this.bootPromise = null;
    });
    return this.bootPromise;
  }

  async _boot(req) {
    this.options = {
      headless: req.headless !== false,
      target: req.target === 'standalone' ? 'standalone' : 'index',
      width: Math.max(320, Math.min(3840, Number(req.width) || 1366)),
      height: Math.max(320, Math.min(2400, Number(req.height) || 820)),
    };

    const browserBin = findBrowserExecutable();
    if (!this.httpInfo) {
      this.httpInfo = await startStaticServer(this.repoRoot);
    }

    const cdpPort = await findFreePort();
    this.userDataDir = path.join(os.tmpdir(), `plotstudio-mcp-${process.pid}-${Date.now()}`);
    fs.mkdirSync(this.userDataDir, { recursive: true });

    const args = [
      `--remote-debugging-port=${cdpPort}`,
      `--user-data-dir=${this.userDataDir}`,
      `--window-size=${this.options.width},${this.options.height}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-background-networking',
      '--disable-popup-blocking',
    ];
    if (this.options.headless) {
      args.unshift('--headless=new', '--disable-gpu', '--no-sandbox');
    }
    args.push('about:blank');

    this.chrome = spawn(browserBin, args, { shell: false, stdio: 'ignore' });
    this.chrome.on('exit', () => {
      this.ready = false;
      this.pending.forEach(({ reject }) => reject(new Error('Browser process exited unexpectedly')));
      this.pending.clear();
    });

    let wsUrl = null;
    const deadline = Date.now() + 20000;
    while (Date.now() < deadline) {
      try {
        const list = await getHttpJson(`http://127.0.0.1:${cdpPort}/json/list`);
        const page = Array.isArray(list) && list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
        if (page) {
          wsUrl = page.webSocketDebuggerUrl;
          break;
        }
      } catch (_) {}
      await sleep(200);
    }
    if (!wsUrl) {
      await this.close();
      throw new Error('Timed out waiting for headless/headed browser DevTools endpoint.');
    }

    this.ws = new MinimalWsClient(wsUrl);
    this.ws.onMessage = (raw) => this._handleWsMessage(raw);
    this.ws.onClose = () => {
      this.ready = false;
    };
    await this.ws.connect();

    await this.sendCdp('Page.enable', {});
    await this.sendCdp('Runtime.enable', {});
    await this.sendCdp('Emulation.setDeviceMetricsOverride', {
      width: this.options.width,
      height: this.options.height,
      deviceScaleFactor: 1,
      mobile: this.options.width <= 600,
    });

    const targetUrl =
      this.options.target === 'standalone' && fs.existsSync(path.join(this.repoRoot, 'dist', 'PlotStudio.html'))
        ? `${this.httpInfo.baseUrl}/dist/PlotStudio.html`
        : `${this.httpInfo.baseUrl}/index.html`;

    this.runtimeErrors = [];
    this.consoleErrors = [];
    await this.sendCdp('Page.navigate', { url: targetUrl });

    const readyDeadline = Date.now() + 25000;
    let lastState = null;
    while (Date.now() < readyDeadline) {
      try {
        const probe = await this.evalExpr(
          `JSON.stringify({
            core: !!window.__psCoreReady,
            mount: typeof window.psMountMainChart === 'function',
            safeCompile: typeof window.__psSafeCompile === 'function',
            fitCount: document.querySelectorAll('#fitType option').length,
            proCount: Object.keys(window).filter(function(k){ return /^PS_/.test(k); }).length
          })`
        );
        lastState = JSON.parse(probe);
        if (lastState.core && lastState.mount && lastState.safeCompile && lastState.fitCount >= 40) {
          break;
        }
      } catch (_) {}
      await sleep(200);
    }
    if (!lastState || !lastState.core) {
      throw new Error('PlotStudio failed to initialize within timeout: ' + JSON.stringify(lastState));
    }
    await sleep(250);
    this.ready = true;
    return this.status();
  }

  _handleWsMessage(raw) {
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch (_) {
      return;
    }
    if (msg.method === 'Runtime.exceptionThrown') {
      const ex = msg.params && msg.params.exceptionDetails;
      const text = (ex && ((ex.exception && ex.exception.description) || ex.text)) || 'Runtime exception';
      this.runtimeErrors.push({ time: new Date().toISOString(), text });
      if (this.runtimeErrors.length > 100) this.runtimeErrors.shift();
    } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params && msg.params.type === 'error') {
      const text = (msg.params.args || []).map((a) => a.value || a.description || '').join(' ');
      if (!/favicon\.ico/i.test(text)) {
        this.consoleErrors.push({ time: new Date().toISOString(), text });
        if (this.consoleErrors.length > 100) this.consoleErrors.shift();
      }
    }
    if (msg.id && this.pending.has(msg.id)) {
      const entry = this.pending.get(msg.id);
      this.pending.delete(msg.id);
      clearTimeout(entry.timer);
      if (msg.error) entry.reject(new Error(msg.error.message || 'CDP command error'));
      else entry.resolve(msg.result);
    }
  }

  sendCdp(method, params = {}, timeoutMs = 30000) {
    if (!this.ws || this.ws.closed) {
      return Promise.reject(new Error('CDP socket is not connected'));
    }
    const id = ++this.cmdId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error(`CDP timeout waiting for ${method}`));
        }
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      this.ws.sendText(JSON.stringify({ id, method, params }));
    });
  }

  async evalExpr(expression, timeoutMs = 30000) {
    const res = await this.sendCdp(
      'Runtime.evaluate',
      {
        expression,
        returnByValue: true,
        awaitPromise: true,
      },
      timeoutMs
    );
    if (res && res.exceptionDetails) {
      const d = res.exceptionDetails;
      const msg = (d.exception && (d.exception.description || d.exception.value)) || d.text || 'Evaluation failed';
      throw new Error(msg);
    }
    return res && res.result ? res.result.value : undefined;
  }

  async callFn(fn, args = []) {
    await this.ensureReady();
    const serializedArgs = JSON.stringify(args);
    const expr = `(${fn.toString()}).apply(null, ${serializedArgs})`;
    return this.evalExpr(expr);
  }

  async setViewport(width, height, mobile = false) {
    this.options.width = Math.max(320, Math.min(3840, Number(width) || 1366));
    this.options.height = Math.max(320, Math.min(2400, Number(height) || 820));
    await this.sendCdp('Emulation.setDeviceMetricsOverride', {
      width: this.options.width,
      height: this.options.height,
      deviceScaleFactor: mobile ? 2 : 1,
      mobile: Boolean(mobile),
    });
    await sleep(150);
  }

  async captureScreenshot(clipRect) {
    await this.ensureReady();
    const params = { format: 'png' };
    if (clipRect && clipRect.width > 0 && clipRect.height > 0) {
      params.clip = {
        x: Math.max(0, clipRect.x),
        y: Math.max(0, clipRect.y),
        width: clipRect.width,
        height: clipRect.height,
        scale: 2,
      };
    }
    const res = await this.sendCdp('Page.captureScreenshot', params);
    return res.data; // base64 PNG
  }

  status() {
    return {
      ready: this.ready,
      url: this.httpInfo
        ? `${this.httpInfo.baseUrl}/${this.options.target === 'standalone' ? 'dist/PlotStudio.html' : 'index.html'}`
        : null,
      options: this.options,
      runtimeErrors: this.runtimeErrors.slice(-20),
      consoleErrors: this.consoleErrors.slice(-20),
    };
  }

  clearErrors() {
    this.runtimeErrors = [];
    this.consoleErrors = [];
  }

  async close() {
    this.ready = false;
    this.pending.forEach(({ reject, timer }) => {
      clearTimeout(timer);
      reject(new Error('Session closed'));
    });
    this.pending.clear();
    if (this.ws) {
      try {
        this.ws.close();
      } catch (_) {}
      this.ws = null;
    }
    if (this.chrome) {
      try {
        this.chrome.kill('SIGKILL');
      } catch (_) {}
      this.chrome = null;
    }
    await sleep(150);
    if (this.userDataDir) {
      try {
        fs.rmSync(this.userDataDir, { recursive: true, force: true });
      } catch (_) {}
      this.userDataDir = null;
    }
    if (this.httpInfo) {
      try {
        await this.httpInfo.close();
      } catch (_) {}
      this.httpInfo = null;
    }
  }
}

module.exports = {
  BrowserSession,
  MinimalWsClient,
  findBrowserExecutable,
  startStaticServer,
};
