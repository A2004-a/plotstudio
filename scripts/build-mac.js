'use strict';

/** Builds only the macOS disk image: exports/PlotStudio-<version>-macOS.dmg (universal arm64 + x86_64). Requires Xcode command line tools. */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { buildStandalone } = require('./build-standalone');
const { createIconPng } = require('./lib/icon-assets');
const { buildMacAppBundle, buildStyledMacDmg } = require('./lib/mac-packager');

if (process.platform !== 'darwin') {
  console.error('build:mac needs macOS. Use "npm run build:packages" on other systems.');
  process.exit(1);
}
const repoRoot = path.resolve(__dirname, '..');
const version = JSON.parse(fs.readFileSync(path.join(repoRoot, 'package.json'), 'utf8')).version;
const [v, s, d] = fs.readFileSync(path.join(repoRoot, 'index.html'), 'utf8').match(/name="ps-build" content="([^"]+)"/)[1].split(';');
const outDir = path.join(repoRoot, 'exports');
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'plotstudio-mac-'));
try {
  const html = path.join(work, 'PlotStudio.html');
  const stageDir = path.join(work, 'stage');
  fs.mkdirSync(stageDir);
  fs.mkdirSync(outDir, { recursive: true });
  buildStandalone(html);
  const { icnsBuf } = buildMacAppBundle({
    repoRoot, stageDir, version, buildInfo: { v, s: Number(s), d },
    htmlBuf: fs.readFileSync(html), png256: createIconPng(256), png512: createIconPng(512),
  });
  const outDmgPath = path.join(outDir, `PlotStudio-${version}-macOS.dmg`);
  buildStyledMacDmg({ stageDir, outDmgPath, icnsBuf });
  console.log(`${outDmgPath} (${(fs.statSync(outDmgPath).size / 1048576).toFixed(1)} MB)`);
} finally {
  fs.rmSync(work, { recursive: true, force: true });
}
