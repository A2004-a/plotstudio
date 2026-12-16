'use strict';

/**
 * Builds native OS installer packages in dist/packages/:
 *   - Windows: PlotStudio-Setup-<version>-win64.exe & PlotStudio-Setup-<version>-win32.exe
 *   - Linux:   plotstudio_<version>_all.deb & PlotStudio-Setup-<version>.sh
 *   - macOS:   PlotStudio-<version>-macOS.dmg (hdiutil on macOS, pure-Node UDZO + ISO-9660 Rock Ridge elsewhere)
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const zlib = require('zlib');
const { execFileSync } = require('child_process');
const { buildStandalone } = require('./build-standalone');
const { createIconPng, createIconIco, createIconIcns } = require('./lib/icon-assets');
const { buildDmgFromDir, verifyDmgBuffer } = require('./lib/dmg-builder');

const REPO_ROOT = path.resolve(__dirname, '..');

function loadWinStubs() {
  const code = fs.readFileSync(path.join(REPO_ROOT, 'src/packaging/win-stub-payloads.js'), 'utf8');
  const ctx = { window: {} };
  vm.runInNewContext(code, ctx, { filename: 'win-stub-payloads.js' });
  const stubs = ctx.window.__PS_WIN_STUBS;
  if (!stubs || !stubs.x64 || !stubs.x32) {
    throw new Error('Failed to load Windows PE stub payloads');
  }
  return {
    x64: Buffer.from(stubs.x64, 'base64'),
    x32: Buffer.from(stubs.x32, 'base64'),
  };
}

function buildTar(entries) {
  const mtime = Math.floor(Date.now() / 1000);
  const oct = (val, len) => val.toString(8).padStart(len - 1, '0') + '\0';
  const chunks = [];
  for (const e of entries) {
    const data = e.data ? Buffer.from(e.data) : Buffer.alloc(0);
    const hdr = Buffer.alloc(512);
    Buffer.from(e.name, 'utf8').copy(hdr, 0, 0, 100);
    Buffer.from(oct(e.mode, 8), 'ascii').copy(hdr, 100, 0, 8);
    Buffer.from(oct(0, 8), 'ascii').copy(hdr, 108, 0, 8);
    Buffer.from(oct(0, 8), 'ascii').copy(hdr, 116, 0, 8);
    Buffer.from(oct(data.length, 12), 'ascii').copy(hdr, 124, 0, 12);
    Buffer.from(oct(mtime, 12), 'ascii').copy(hdr, 136, 0, 12);
    hdr.fill(32, 148, 156);
    hdr[156] = (e.type || '0').charCodeAt(0);
    if (e.link) Buffer.from(e.link, 'utf8').copy(hdr, 157, 0, 100);
    Buffer.from('ustar\0', 'ascii').copy(hdr, 257, 0, 6);
    Buffer.from('00', 'ascii').copy(hdr, 263, 0, 2);
    Buffer.from('root', 'ascii').copy(hdr, 265, 0, 4);
    Buffer.from('root', 'ascii').copy(hdr, 297, 0, 4);
    Buffer.from(oct(0, 8), 'ascii').copy(hdr, 329, 0, 8);
    Buffer.from(oct(0, 8), 'ascii').copy(hdr, 337, 0, 8);
    let sum = 0;
    for (let i = 0; i < 512; i++) sum += hdr[i];
    Buffer.from(oct(sum, 7), 'ascii').copy(hdr, 148, 0, 7);
    hdr[155] = 32;
    chunks.push(hdr);
    if (data.length) {
      chunks.push(data);
      const pad = (512 - (data.length % 512)) % 512;
      if (pad) chunks.push(Buffer.alloc(pad));
    }
  }
  chunks.push(Buffer.alloc(1024));
  return Buffer.concat(chunks);
}

function buildAr(files) {
  const parts = [Buffer.from('!<arch>\n', 'ascii')];
  const mtime = String(Math.floor(Date.now() / 1000));
  for (const f of files) {
    const data = Buffer.from(f.data);
    const hdr =
      f.name.padEnd(16) +
      mtime.padEnd(12) +
      '0'.padEnd(6) +
      '0'.padEnd(6) +
      '100644'.padEnd(8) +
      String(data.length).padEnd(10) +
      '`\n';
    parts.push(Buffer.from(hdr, 'ascii'), data);
    if (data.length % 2) parts.push(Buffer.from('\n', 'ascii'));
  }
  return Buffer.concat(parts);
}

const SH_FUNCS = [
  'ok(){ [ -f "$1" ] && grep -a -q \'id="ps-step156"\' "$1" 2>/dev/null; }',
  'ver(){ grep -a -o -m1 \'name="ps-build" content="[0-9]*;[0-9]*\' "$1" 2>/dev/null | head -1 | sed \'s/.*;//\'; }',
  'num(){ case "$1" in \'\'|*[!0-9]*) echo 0;; *) echo "$1";; esac; }',
  "enc(){ printf '%s' \"$1\" | sed -e 's/%/%25/g' -e 's/ /%20/g' -e 's/#/%23/g' -e 's/?/%3F/g'; }",
].join('\n');

const SH_BROWSER_TAIL = `PATH="$PATH:/snap/bin:/var/lib/flatpak/exports/bin:$HOME/.local/share/flatpak/exports/bin:/opt/google/chrome:/opt/brave.com/brave:/opt/microsoft/msedge:/opt/vivaldi"
for b in google-chrome google-chrome-stable google-chrome-beta chrome chromium chromium-browser microsoft-edge microsoft-edge-stable microsoft-edge-beta brave-browser brave-browser-stable brave vivaldi vivaldi-stable opera thorium-browser; do
  if command -v "$b" >/dev/null 2>&1; then exec "$b" --app="$URL" --class=PlotStudio --name=PlotStudio --no-first-run --no-default-browser-check; fi
done
if command -v flatpak >/dev/null 2>&1; then
  for f in com.google.Chrome org.chromium.Chromium com.brave.Browser com.microsoft.Edge; do
    if flatpak info "$f" >/dev/null 2>&1; then exec flatpak run "$f" --app="$URL"; fi
  done
fi
if command -v xdg-open >/dev/null 2>&1; then exec xdg-open "$H"; fi
if command -v gio >/dev/null 2>&1; then exec gio open "$H"; fi
exit 1
`;

const SH_RUN = `#!/bin/bash
D="$(cd "$(dirname "$0")" && pwd)"; H="$D/PlotStudio.html"
${SH_FUNCS}
URL="file://$(enc "$H")?psapp=lin"
if ! ok "$H"; then echo "PlotStudio.html is missing in $D"; exit 1; fi
${SH_BROWSER_TAIL}`;

const SH_DEB = `#!/bin/bash
SRC=/opt/plotstudio/PlotStudio.html
D="$HOME/PlotStudio"; H="$D/PlotStudio.html"
${SH_FUNCS}
NV=$(num "$(ver "$SRC")"); OV=0
[ -f "$H" ] && OV=$(num "$(ver "$H")")
mkdir -p "$D" 2>/dev/null
if ok "$SRC" && { [ ! -f "$H" ] || [ "$NV" -gt "$OV" ] || { [ "$NV" -eq "$OV" ] && ! cmp -s "$SRC" "$H"; }; }; then
  [ -f "$H" ] && [ "$NV" -gt "$OV" ] && cp "$H" "$D/PlotStudio.previous.html"
  cp "$SRC" "$H"
fi
URL="file://$(enc "$H")?psapp=lin"
if ! ok "$H"; then echo "PlotStudio.html is missing"; exit 1; fi
${SH_BROWSER_TAIL}`;

const SH_UNINSTALL = `#!/bin/bash
rm -f "$HOME/.local/share/applications/plotstudio.desktop" "$HOME/.local/share/icons/plotstudio.png"
rm -rf "$HOME/PlotStudio" "$HOME/.local/share/PlotStudio"
echo "PlotStudio removed."
`;

const SH_LINUX_INSTALL = `#!/bin/bash
S="$(cd "$(dirname "$0")" && pwd)"
D="$HOME/PlotStudio"
${SH_FUNCS}
SRC="$1"
[ -z "$SRC" ] && SRC="$S/PlotStudio.html"
if ! ok "$SRC"; then echo "PlotStudio.html not found."; exit 1; fi
NV=$(num "$(ver "$SRC")")
mkdir -p "$D" "$HOME/.local/share/applications" "$HOME/.local/share/icons"
cp "$SRC" "$D/PlotStudio.html"
cp "$S/PlotStudio.sh" "$S/uninstall.sh" "$D/"
cp "$S/icon.png" "$D/icon.png"
cp "$S/icon.png" "$HOME/.local/share/icons/plotstudio.png"
chmod +x "$D/PlotStudio.sh" "$D/uninstall.sh"
{
  echo "[Desktop Entry]"
  echo "Type=Application"
  echo "Name=PlotStudio"
  echo "Comment=Scientific graphing workbench"
  echo "Exec=\\"$D/PlotStudio.sh\\""
  echo "Icon=$HOME/.local/share/icons/plotstudio.png"
  echo "Categories=Education;Science;Graphics;"
  echo "Terminal=false"
  echo "StartupWMClass=PlotStudio"
  echo "X-PlotStudio-Build=$NV"
} > "$HOME/.local/share/applications/plotstudio.desktop"
chmod +x "$HOME/.local/share/applications/plotstudio.desktop"
command -v update-desktop-database >/dev/null 2>&1 && update-desktop-database "$HOME/.local/share/applications" 2>/dev/null || true
echo "Installed PlotStudio (build $NV) into $D"
`;

const SH_MAC = `#!/bin/bash
R="$(cd "$(dirname "$0")/../Resources" && pwd)"
D="$HOME/Library/Application Support/PlotStudio"; mkdir -p "$D"
${SH_FUNCS}
SRC="$R/PlotStudio.html"
if ! ok "$SRC"; then
  osascript -e 'display alert "PlotStudio" message "PlotStudio.html resource missing inside app bundle."' >/dev/null 2>&1
  exit 1
fi
NV=$(num "$(ver "$SRC")"); OV=0
[ -f "$D/PlotStudio.html" ] && OV=$(num "$(ver "$D/PlotStudio.html")")
if [ ! -f "$D/PlotStudio.html" ] || [ "$NV" -gt "$OV" ] || { [ "$NV" -eq "$OV" ] && ! cmp -s "$SRC" "$D/PlotStudio.html"; }; then
  [ -f "$D/PlotStudio.html" ] && cp "$D/PlotStudio.html" "$D/PlotStudio.previous.html"
  cp "$SRC" "$D/PlotStudio.html"
fi
H="$D/PlotStudio.html"; URL="file://$(enc "$H")?psapp=mac"
for id in com.google.Chrome com.microsoft.edgemac com.brave.Browser org.chromium.Chromium com.vivaldi.Vivaldi company.thebrowser.Browser com.operasoftware.Opera; do
  if [ -n "$(mdfind "kMDItemCFBundleIdentifier == '$id'" 2>/dev/null | head -1)" ]; then exec open -n -b "$id" --args --app="$URL"; fi
done
for a in "Google Chrome" "Microsoft Edge" "Brave Browser" "Chromium" "Vivaldi" "Arc" "Opera"; do
  if [ -d "/Applications/$a.app" ] || [ -d "$HOME/Applications/$a.app" ]; then exec open -na "$a" --args --app="$URL"; fi
done
exec open "$H"
`;

function buildPackages() {
  const pkgJson = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8'));
  const version = pkgJson.version || '2026.2.0';
  const standalonePath = path.join(REPO_ROOT, 'dist', 'PlotStudio.html');
  const built = buildStandalone(standalonePath);
  const htmlBuf = Buffer.from(built.html, 'utf8');

  const buildMatch = /<meta\s+name=["']ps-build["']\s+content=["']([^"']+)["']/i.exec(built.html);
  const bParts = (buildMatch ? buildMatch[1] : '178;288;2026-12-16').split(';');
  const buildInfo = { v: bParts[0] || '178', s: Number(bParts[1]) || 288, d: bParts[2] || '2026-12-16' };
  const metaBuf = Buffer.from(`${buildInfo.s}|v${buildInfo.v}|${buildInfo.d}`, 'utf8');

  const outDir = path.join(REPO_ROOT, 'dist', 'packages');
  fs.mkdirSync(outDir, { recursive: true });

  const png256 = createIconPng(256);
  const png512 = createIconPng(512);
  const icoBuf = createIconIco(png256);
  const icnsBuf = createIconIcns(png256, png512);

  // 1. Windows Setup .exe (x64 & x86)
  const stubs = loadWinStubs();
  const win64Name = `PlotStudio-Setup-${version}-win64.exe`;
  const win32Name = `PlotStudio-Setup-${version}-win32.exe`;
  for (const [name, stub] of [
    [win64Name, stubs.x64],
    [win32Name, stubs.x32],
  ]) {
    const tr = Buffer.alloc(24);
    tr.write('PSEXE001', 0, 'ascii');
    tr.writeUInt32LE(metaBuf.length, 8);
    tr.writeUInt32LE(icoBuf.length, 12);
    tr.writeUInt32LE(htmlBuf.length, 16);
    fs.writeFileSync(path.join(outDir, name), Buffer.concat([stub, metaBuf, icoBuf, htmlBuf, tr]));
  }

  // 2. Linux .deb package
  const debName = `plotstudio_${version}_all.deb`;
  const desk = [
    '[Desktop Entry]',
    'Type=Application',
    'Name=PlotStudio',
    'GenericName=Graphing workbench',
    'Comment=Scientific graphing and data analysis workbench',
    'Exec=/opt/plotstudio/plotstudio-launch',
    'Icon=plotstudio',
    'Terminal=false',
    'Categories=Education;Science;Graphics;',
    'StartupWMClass=PlotStudio',
    '',
  ].join('\n');
  const debDirs = [
    './',
    './opt/',
    './opt/plotstudio/',
    './usr/',
    './usr/bin/',
    './usr/share/',
    './usr/share/applications/',
    './usr/share/icons/',
    './usr/share/icons/hicolor/',
    './usr/share/icons/hicolor/256x256/',
    './usr/share/icons/hicolor/256x256/apps/',
  ];
  const debDataTar = buildTar([
    ...debDirs.map((n) => ({ name: n, mode: 0o755, type: '5' })),
    { name: './opt/plotstudio/PlotStudio.html', data: htmlBuf, mode: 0o644 },
    { name: './opt/plotstudio/plotstudio-launch', data: SH_DEB, mode: 0o755 },
    { name: './usr/bin/plotstudio', mode: 0o777, type: '2', link: '/opt/plotstudio/plotstudio-launch' },
    { name: './usr/share/applications/plotstudio.desktop', data: desk, mode: 0o644 },
    { name: './usr/share/icons/hicolor/256x256/apps/plotstudio.png', data: png256, mode: 0o644 },
  ]);
  const kb = Math.ceil((htmlBuf.length + SH_DEB.length + png256.length + desk.length) / 1024);
  const control = [
    'Package: plotstudio',
    `Version: ${version}+build${buildInfo.s}`,
    'Section: science',
    'Priority: optional',
    'Architecture: all',
    `Installed-Size: ${kb}`,
    'Maintainer: PlotStudio <noreply@github.com>',
    'Recommends: chromium | chromium-browser | google-chrome-stable | microsoft-edge-stable | brave-browser',
    'Suggests: xdg-utils',
    'Description: PlotStudio scientific graphing workbench',
    ' Offline graphing, worksheet, curve-fitting and scientific analysis',
    ' workbench distributed as a self-contained desktop package.',
    '',
  ].join('\n');
  const refresh =
    'command -v update-desktop-database >/dev/null 2>&1 && update-desktop-database -q /usr/share/applications || true\n' +
    'command -v gtk-update-icon-cache >/dev/null 2>&1 && gtk-update-icon-cache -q -t -f /usr/share/icons/hicolor || true\n';
  const debCtlTar = buildTar([
    { name: './', mode: 0o755, type: '5' },
    { name: './control', data: control, mode: 0o644 },
    { name: './postinst', data: '#!/bin/sh\nset -e\nchmod 755 /opt/plotstudio/plotstudio-launch\n' + refresh + 'exit 0\n', mode: 0o755 },
    { name: './postrm', data: '#!/bin/sh\nset -e\n' + refresh + 'exit 0\n', mode: 0o755 },
  ]);
  const debBuf = buildAr([
    { name: 'debian-binary', data: '2.0\n' },
    { name: 'control.tar.gz', data: zlib.gzipSync(debCtlTar) },
    { name: 'data.tar.gz', data: zlib.gzipSync(debDataTar) },
  ]);
  fs.writeFileSync(path.join(outDir, debName), debBuf);

  // 3. Linux self-extracting .sh installer
  const shName = `PlotStudio-Setup-${version}.sh`;
  const pngB64 = png256.toString('base64');
  const shHeader =
    `#!/bin/bash\n# PlotStudio self-extracting Linux installer (run with: bash ${shName})\n` +
    'T="$(mktemp -d)" || exit 1\ntrap \'rm -rf "$T"\' EXIT\n' +
    `cat > "$T/PlotStudio.sh" <<'PS_EOF_RUN'\n${SH_RUN}PS_EOF_RUN\n` +
    `cat > "$T/uninstall.sh" <<'PS_EOF_UN'\n${SH_UNINSTALL}PS_EOF_UN\n` +
    `cat > "$T/install.sh" <<'PS_EOF_INST'\n${SH_LINUX_INSTALL}PS_EOF_INST\n` +
    `base64 -d > "$T/icon.png" <<'PS_EOF_ICON'\n${pngB64}\nPS_EOF_ICON\n` +
    `N=$(grep -a -n -m1 '^__PLOTSTUDIO_HTML__$' "$0" | cut -d: -f1)\n` +
    'if [ -z "$N" ]; then echo "Installer data missing."; exit 1; fi\n' +
    'tail -n +$((N+1)) "$0" > "$T/PlotStudio.html"\n' +
    'chmod +x "$T/PlotStudio.sh" "$T/uninstall.sh" "$T/install.sh"\n' +
    'bash "$T/install.sh" "$T/PlotStudio.html"\nexit $?\n__PLOTSTUDIO_HTML__\n';
  fs.writeFileSync(path.join(outDir, shName), Buffer.concat([Buffer.from(shHeader, 'utf8'), htmlBuf]), { mode: 0o755 });

  // 4. Stage macOS PlotStudio.app bundle temporarily for .dmg wrapping
  const macAppDir = path.join(outDir, 'macos', 'PlotStudio.app');
  fs.rmSync(path.join(outDir, 'macos'), { recursive: true, force: true });
  fs.mkdirSync(path.join(macAppDir, 'Contents', 'MacOS'), { recursive: true });
  fs.mkdirSync(path.join(macAppDir, 'Contents', 'Resources'), { recursive: true });
  const plist = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
    '<plist version="1.0"><dict>',
    '<key>CFBundleExecutable</key><string>PlotStudio</string>',
    '<key>CFBundleName</key><string>PlotStudio</string>',
    '<key>CFBundleDisplayName</key><string>PlotStudio</string>',
    '<key>CFBundleIdentifier</key><string>app.plotstudio.workbench</string>',
    '<key>CFBundleIconFile</key><string>PlotStudio</string>',
    '<key>CFBundlePackageType</key><string>APPL</string>',
    '<key>CFBundleInfoDictionaryVersion</key><string>6.0</string>',
    `<key>CFBundleShortVersionString</key><string>${version}</string>`,
    `<key>CFBundleVersion</key><string>${buildInfo.s}</string>`,
    '<key>NSHighResolutionCapable</key><true/>',
    '<key>LSApplicationCategoryType</key><string>public.app-category.education</string>',
    '<key>LSMinimumSystemVersion</key><string>10.13</string>',
    '</dict></plist>',
    '',
  ].join('\n');
  fs.writeFileSync(path.join(macAppDir, 'Contents', 'Info.plist'), plist, 'utf8');
  fs.writeFileSync(path.join(macAppDir, 'Contents', 'MacOS', 'PlotStudio'), SH_MAC, { mode: 0o755 });
  fs.writeFileSync(path.join(macAppDir, 'Contents', 'Resources', 'PlotStudio.icns'), icnsBuf);
  fs.writeFileSync(path.join(macAppDir, 'Contents', 'Resources', 'PlotStudio.html'), htmlBuf);
  fs.writeFileSync(
    path.join(macAppDir, 'Contents', 'Resources', 'version.txt'),
    `${buildInfo.s}|v${buildInfo.v}|${buildInfo.d}\n`,
    'utf8'
  );

  // 5. macOS compressed disk image .dmg (native hdiutil on macOS, pure-Node UDZO + ISO-9660 Rock Ridge on Windows/Linux)
  const dmgName = `PlotStudio-${version}-macOS.dmg`;
  const dmgPath = path.join(outDir, dmgName);
  if (fs.existsSync(dmgPath)) fs.unlinkSync(dmgPath);
  if (process.platform === 'darwin') {
    const appsLink = path.join(outDir, 'macos', 'Applications');
    if (!fs.lstatSync(appsLink, { throwIfNoEntry: false })) {
      fs.symlinkSync('/Applications', appsLink);
    }
    try {
      execFileSync('hdiutil', ['create', '-volname', 'PlotStudio', '-srcfolder', path.join(outDir, 'macos'), '-ov', '-format', 'UDZO', dmgPath], { stdio: 'pipe' });
    } finally {
      try {
        if (fs.lstatSync(appsLink, { throwIfNoEntry: false })) fs.unlinkSync(appsLink);
      } catch (_) {}
    }
  } else {
    buildDmgFromDir(path.join(outDir, 'macos'), dmgPath, { volumeName: 'PlotStudio' });
    verifyDmgBuffer(fs.readFileSync(dmgPath));
  }
  fs.rmSync(path.join(outDir, 'macos'), { recursive: true, force: true });

  return {
    version,
    outDir: path.relative(REPO_ROOT, outDir),
    files: [
      { file: win64Name, bytes: fs.statSync(path.join(outDir, win64Name)).size },
      { file: win32Name, bytes: fs.statSync(path.join(outDir, win32Name)).size },
      { file: debName, bytes: fs.statSync(path.join(outDir, debName)).size },
      { file: shName, bytes: fs.statSync(path.join(outDir, shName)).size },
      { file: dmgName, bytes: fs.statSync(dmgPath).size },
    ],
  };
}

if (require.main === module) {
  console.log(JSON.stringify(buildPackages(), null, 2));
}

module.exports = { buildPackages };
