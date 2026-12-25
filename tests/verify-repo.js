'use strict';

/**
 * Repository verification suite (zero third-party test dependencies; safe for CI):
 * 1. Validates index.html stylesheet and script references exist and match disk cleanly.
 * 2. Detects orphaned CSS/JS files in styles/, src/, and vendor/.
 * 3. Compiles every vendored and modular JS file with vm.Script.
 * 4. Checks static HTML uniqueness of DOM id attributes and script tags.
 * 5. Audits first-party source and docs for prohibited third-party trademark leaks.
 * 6. Builds the standalone single-file distribution in os.tmpdir() and verifies all inlined scripts compile.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const { spawnSync } = require('child_process');
const { buildStandalone } = require('../scripts/build-standalone');
const { getClientPayloads, installTarget } = require('../scripts/mcp-setup');
const { buildDmgFromDir, verifyDmgBuffer } = require('../scripts/lib/dmg-builder');

const REPO_ROOT = path.resolve(__dirname, '..');
const assert = (cond, msg) => {
  if (!cond) throw new Error('Verification failed: ' + msg);
};

function walkFiles(dirRel, exts, out = []) {
  const fullDir = path.join(REPO_ROOT, dirRel);
  if (!fs.existsSync(fullDir)) return out;
  for (const entry of fs.readdirSync(fullDir, { withFileTypes: true })) {
    const rel = path.posix.join(dirRel, entry.name);
    if (entry.isDirectory()) walkFiles(rel, exts, out);
    else if (exts.some((ext) => entry.name.endsWith(ext))) out.push(rel);
  }
  return out;
}

const indexHtml = fs.readFileSync(path.join(REPO_ROOT, 'index.html'), 'utf8');

// 1. Collect ordered stylesheet & script references
const cssRefs = [];
indexHtml.replace(/<link\s+rel=["']stylesheet["']\s+href=["']([^"']+)["']\s*>/gi, (_, href) => {
  cssRefs.push(href);
  return '';
});

const jsRefs = [];
indexHtml.replace(/<script[^>]*\ssrc=["']([^"']+)["'][^>]*><\/script>/gi, (_, src) => {
  jsRefs.push(src);
  return '';
});

assert(cssRefs.length === 12, 'Expected 12 stylesheets, found ' + cssRefs.length);
assert(jsRefs.length === 95, 'Expected 95 scripts (3 vendor + 92 modular), found ' + jsRefs.length);
assert(new Set(cssRefs).size === cssRefs.length, 'Duplicate stylesheet links in index.html');
assert(new Set(jsRefs).size === jsRefs.length, 'Duplicate script tags in index.html');

// 2. Ensure no orphaned asset files exist on disk unreferenced by index.html
const diskCss = walkFiles('styles', ['.css']).sort();
const diskJs = [...walkFiles('vendor', ['.js']), ...walkFiles('src', ['.js'])].sort();
assert(
  JSON.stringify(diskCss) === JSON.stringify([...cssRefs].sort()),
  'Mismatch between styles/ on disk and <link> tags in index.html'
);
assert(
  JSON.stringify(diskJs) === JSON.stringify([...jsRefs].sort()),
  'Mismatch between vendor/+src/ on disk and <script> tags in index.html'
);

// 3. Validate CSS contents and compile every JS file
for (const href of cssRefs) {
  const css = fs.readFileSync(path.join(REPO_ROOT, href), 'utf8');
  assert(css.trim().length > 0, 'Empty CSS file: ' + href);
  assert(!/<\/style/i.test(css), 'Unexpected </style in CSS file: ' + href);
  const stripped = css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/"(?:\\.|[^"\\])*"/g, '""')
    .replace(/'(?:\\.|[^'\\])*'/g, "''");
  let depth = 0;
  for (let i = 0; i < stripped.length; i++) {
    const ch = stripped[i];
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      assert(depth >= 0, 'Unmatched closing brace in CSS file: ' + href);
    }
  }
  assert(depth === 0, 'Unbalanced braces (' + depth + ') in CSS file: ' + href);
}

const browserScriptSet = new Set(jsRefs);
for (const src of [...jsRefs, ...walkFiles('scripts', ['.js'])]) {
  const js = fs.readFileSync(path.join(REPO_ROOT, src), 'utf8');
  assert(js.trim().length > 0, 'Empty JS file: ' + src);
  if (browserScriptSet.has(src)) {
    assert(!/<\/script/i.test(js), 'Unexpected </script in JS file: ' + src);
  }
  for (let i = 0; i < js.length; i++) {
    const c = js.charCodeAt(i);
    if ((c < 0x20 && c !== 9 && c !== 10 && c !== 13) || (c >= 0x7f && c <= 0x9f)) {
      throw new Error(`Unsafe control character U+${c.toString(16)} in ${src}`);
    }
  }
  new vm.Script(js, { filename: src });
}

// 4. Verify preserved critical script IDs & duplicate DOM IDs
assert(
  /<script\s+id=["']ps-step184-core["']\s+src=["']src\/core\/math-helpers\.js["']/i.test(indexHtml),
  'Missing id="ps-step184-core" script tag'
);
assert(
  /<script\s+id=["']ps-step156["']\s+src=["']src\/packaging\/pwa-installer\.js["']/i.test(indexHtml),
  'Missing id="ps-step156" script tag'
);

const idCounts = new Map();
const idRe = /\bid\s*=\s*["']([^"']+)["']/gi;
let idMatch;
while ((idMatch = idRe.exec(indexHtml)) !== null) {
  const id = idMatch[1];
  idCounts.set(id, (idCounts.get(id) || 0) + 1);
}
const dupIds = [...idCounts.entries()].filter(([, n]) => n > 1).map(([id, n]) => `${id} (${n}x)`);
assert(dupIds.length === 0, 'Duplicate static DOM IDs: ' + dupIds.join(', '));

// 5. Verify zero third-party commercial brand leaks across first-party files
const forbidRe =
  /\b(originpro|originlab|labtalk|originc|graphpad|sigmaplot|igor\s*pro|labview|tdms?|matlab|mathworks|tableau|prism|excel|google\s*drive|powerpoint)\b|\borigin\b/gi;
const safeOriginCtx =
  /location\.origin|format=json&origin=\*|\.origin\b|transform-origin|perspective-origin|cross-?origin|crossOrigin|allow-same-origin|(?:fill\s*[:=]\s*|fillMode\s*===\s*|fillArea\s*\?\s*|['"]FM['"].*?)['"]origin['"]|fill:\s*o\.fill\s*\?\s*'origin'|ds\.fill=o\.fill\?'origin'|origin:\s*cb198O\.checked|Linear through origin|through-origin|force through origin|Zero-crossing origin spines|Fill modes: To Baseline \('origin'\)|REVISED\/TABLEAU SIMPLEX|Build tableau columns|return\s*"origin"/i;

const firstPartyFiles = [
  'index.html',
  'package.json',
  'README.md',
  'CONTRIBUTING.md',
  'docs/ARCHITECTURE.md',
  'docs/MCP.md',
  ...walkFiles('scripts', ['.js']),
  ...walkFiles('platforms', ['.java', '.swift', '.xml', '.plist']),
  ...diskCss,
  ...walkFiles('src', ['.js']),
];
const brandHits = [];
for (const rel of firstPartyFiles) {
  const lines = fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8').split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    forbidRe.lastIndex = 0;
    let m;
    while ((m = forbidRe.exec(lines[i])) !== null) {
      const ctx = lines[i].slice(Math.max(0, m.index - 35), Math.min(lines[i].length, m.index + m[0].length + 35));
      if (!safeOriginCtx.test(ctx)) {
        brandHits.push(`${rel}:${i + 1} (${m[0]}): ${ctx.trim()}`);
      }
    }
  }
}
assert(brandHits.length === 0, 'Trademark / brand hits found:\n' + brandHits.slice(0, 10).join('\n'));

// 6. Test standalone single-file assembly in os.tmpdir()
const tmpOut = path.join(os.tmpdir(), `plotstudio-verify-${Date.now()}.html`);
try {
  const built = buildStandalone(tmpOut);
  assert(built.cssInlined === cssRefs.length, 'Standalone CSS count mismatch');
  assert(built.jsInlined === jsRefs.length, 'Standalone JS count mismatch');
  assert(built.sizeBytes > 5000000, 'Unexpectedly small standalone bundle: ' + built.sizeBytes);

  const inlineScriptRe = /<script\b[^>]*>([\s\S]*?)<\/script\s*>/gi;
  let inlineCount = 0;
  let sm;
  while ((sm = inlineScriptRe.exec(built.html)) !== null) {
    new vm.Script(sm[1], { filename: `standalone-script-${inlineCount + 1}.js` });
    inlineCount++;
  }
  assert(inlineCount === jsRefs.length, 'Standalone inline script count mismatch: ' + inlineCount);
} finally {
  if (fs.existsSync(tmpOut)) fs.unlinkSync(tmpOut);
}

// 7. Validate MCP client configs, installer logic, and live stdio JSON-RPC handshake
const mcpJson = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, '.mcp.json'), 'utf8'));
assert(mcpJson.mcpServers && mcpJson.mcpServers.plotstudio && mcpJson.mcpServers.plotstudio.command === 'node', 'Invalid .mcp.json');
const ocJson = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'opencode.json'), 'utf8'));
assert(ocJson.mcp && ocJson.mcp.plotstudio && Array.isArray(ocJson.mcp.plotstudio.command), 'Invalid opencode.json');
const agyJson = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, '.agents', 'mcp_config.json'), 'utf8'));
assert(agyJson.mcpServers && agyJson.mcpServers.plotstudio, 'Invalid .agents/mcp_config.json');
const codexToml = fs.readFileSync(path.join(REPO_ROOT, '.codex', 'config.toml'), 'utf8');
assert(codexToml.includes('[mcp_servers.plotstudio]') && codexToml.includes('scripts/mcp-server.js'), 'Invalid .codex/config.toml');

const payloads = getClientPayloads(false);
assert(payloads.claude && payloads.opencode && payloads.antigravity && payloads.codexToml, 'Missing getClientPayloads targets');

const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'plotstudio-mcp-home-'));
let installedFiles = [];
try {
  fs.mkdirSync(path.join(tmpHome, '.gemini', 'antigravity'), { recursive: true });
  installedFiles = installTarget('all', { homeDir: tmpHome });
  assert(installedFiles.length >= 4, 'Expected at least 4 installed config targets, got ' + installedFiles.length);
  for (const f of installedFiles) assert(fs.existsSync(f), 'Missing installed config file: ' + f);
} finally {
  fs.rmSync(tmpHome, { recursive: true, force: true });
}

const rpcInput = [
  JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'verify-repo', version: '1.0' } } }),
  JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized', params: {} }),
  JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }),
  JSON.stringify({ jsonrpc: '2.0', id: 3, method: 'resources/list', params: {} }),
  JSON.stringify({ jsonrpc: '2.0', id: 4, method: 'prompts/list', params: {} }),
  JSON.stringify({ jsonrpc: '2.0', id: 5, method: 'ping', params: {} }),
].join('\n') + '\n';
const mcpRun = spawnSync('node', [path.join(REPO_ROOT, 'scripts', 'mcp-server.js')], {
  cwd: REPO_ROOT,
  input: rpcInput,
  encoding: 'utf8',
  timeout: 10000,
});
assert(mcpRun.status === 0, 'MCP stdio handshake exited with status ' + mcpRun.status + ': ' + (mcpRun.stderr || ''));
const rpcReplies = mcpRun.stdout
  .trim()
  .split(/\r?\n/)
  .filter(Boolean)
  .map((line) => JSON.parse(line));
assert(rpcReplies.length === 5, 'Expected 5 JSON-RPC replies from stdio handshake, got ' + rpcReplies.length);
const toolsReply = rpcReplies.find((r) => r.id === 2);
assert(toolsReply && toolsReply.result && toolsReply.result.tools.length === 17, 'Expected 17 MCP tools');
assert(toolsReply.result.tools.every((t) => t.annotations && typeof t.annotations.readOnlyHint === 'boolean'), 'Expected annotations on all MCP tools');

// 8. Verify pure-Node macOS UDZO .dmg + ISO-9660 Rock Ridge builder & verifier round-trip
const dmgWork = fs.mkdtempSync(path.join(os.tmpdir(), 'plotstudio-dmg-verify-'));
try {
  const appMac = path.join(dmgWork, 'stage', 'PlotStudio.app', 'Contents', 'MacOS');
  const appRes = path.join(dmgWork, 'stage', 'PlotStudio.app', 'Contents', 'Resources');
  fs.mkdirSync(appMac, { recursive: true });
  fs.mkdirSync(appRes, { recursive: true });
  fs.writeFileSync(path.join(appMac, 'PlotStudio'), '#!/bin/sh\necho ok\n', 'utf8');
  fs.writeFileSync(path.join(appRes, 'empty.txt'), Buffer.alloc(0));
  const testDmgPath = path.join(dmgWork, 'test.dmg');
  buildDmgFromDir(path.join(dmgWork, 'stage'), testDmgPath, { volumeName: 'PlotStudio' });
  const dmgCheck = verifyDmgBuffer(fs.readFileSync(testDmgPath));
  assert(dmgCheck.valid && dmgCheck.crcMatch, 'DMG round-trip verification failed');
  const appsEntry = dmgCheck.entries.find((e) => e.path === '/Applications');
  const execEntry = dmgCheck.entries.find((e) => e.path === '/PlotStudio.app/Contents/MacOS/PlotStudio');
  const zeroEntry = dmgCheck.entries.find((e) => e.path === '/PlotStudio.app/Contents/Resources/empty.txt');
  assert(appsEntry && appsEntry.slTarget === '/Applications', 'DMG /Applications symlink missing');
  assert(execEntry && execEntry.mode === 0o100755, 'DMG executable permission mismatch');
  assert(zeroEntry && zeroEntry.lba === 0 && zeroEntry.size === 0, 'DMG zero-byte file LBA/size mismatch');
} finally {
  fs.rmSync(dmgWork, { recursive: true, force: true });
}

// 9. Verify version and build metadata consistency across manifest, mobile platforms, installer, and README
const rootPkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8'));
const appVersion = rootPkg.version;
const psBuildMeta = /<meta\s+name=["']ps-build["']\s+content=["']\d+;(\d+);[\d-]+["']/i.exec(indexHtml);
assert(psBuildMeta, 'Missing or invalid ps-build meta tag in index.html');
const buildCode = psBuildMeta[1];

const androidManifest = fs.readFileSync(path.join(REPO_ROOT, 'platforms', 'android', 'AndroidManifest.xml'), 'utf8');
assert(androidManifest.includes(`android:versionName="${appVersion}"`), 'AndroidManifest.xml versionName mismatch');
assert(androidManifest.includes(`android:versionCode="${buildCode}"`), 'AndroidManifest.xml versionCode mismatch');

const iosPlist = fs.readFileSync(path.join(REPO_ROOT, 'platforms', 'ios', 'PlotStudio', 'Info.plist'), 'utf8');
assert(
  new RegExp(`<key>CFBundleShortVersionString</key>\\s*<string>${appVersion.replace(/\./g, '\\.')}</string>`).test(iosPlist),
  'iOS Info.plist CFBundleShortVersionString mismatch'
);
assert(
  new RegExp(`<key>CFBundleVersion</key>\\s*<string>${buildCode}</string>`).test(iosPlist),
  'iOS Info.plist CFBundleVersion mismatch'
);

const macPlist = fs.readFileSync(path.join(REPO_ROOT, 'platforms', 'macos', 'PlotStudio', 'Info.plist'), 'utf8');
assert(
  new RegExp(`<key>CFBundleShortVersionString</key>\\s*<string>${appVersion.replace(/\./g, '\\.')}</string>`).test(macPlist),
  'macOS Info.plist CFBundleShortVersionString mismatch'
);
assert(
  new RegExp(`<key>CFBundleVersion</key>\\s*<string>${buildCode}</string>`).test(macPlist),
  'macOS Info.plist CFBundleVersion mismatch'
);

const pwaJs = fs.readFileSync(path.join(REPO_ROOT, 'src', 'packaging', 'pwa-installer.js'), 'utf8');
assert(
  pwaJs.includes(`APP_VERSION='${appVersion}'`) && pwaJs.includes(`PS_APP_VERSION='${appVersion}'`),
  'pwa-installer.js APP_VERSION mismatch'
);

const readmeMd = fs.readFileSync(path.join(REPO_ROOT, 'README.md'), 'utf8');
for (const expectedAsset of [
  `PlotStudio-Setup-${appVersion}-win64.exe`,
  `PlotStudio-Setup-${appVersion}-win32.exe`,
  `PlotStudio-${appVersion}-macOS.dmg`,
  `plotstudio_${appVersion}_all.deb`,
  `PlotStudio-Setup-${appVersion}.sh`,
  `PlotStudio-${appVersion}-android.apk`,
  `PlotStudio-${appVersion}-ios-unsigned.ipa`,
]) {
  assert(readmeMd.includes(expectedAsset), `README.md missing release asset reference: ${expectedAsset}`);
}

console.log(
  JSON.stringify(
    {
      repoVerified: true,
      version: appVersion,
      buildCode: Number(buildCode),
      stylesheets: cssRefs.length,
      scripts: jsRefs.length,
      uniqueStaticIds: idCounts.size,
      duplicateStaticIds: 0,
      brandCleanVerified: true,
      standaloneBundleCheck: 'passed',
      mcpConfigsVerified: 4,
      mcpToolsCount: toolsReply.result.tools.length,
      mcpHandshakeCheck: 'passed',
      dmgRoundTripCheck: 'passed',
      versionSyncVerified: true,
    },
    null,
    2
  )
);
