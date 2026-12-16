'use strict';

/**
 * Native macOS .app compiler (Universal arm64 + x86_64 Swift/WKWebView)
 * and styled HFS+ UDZO .dmg packager.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { createIconPng, createIconIcns, createDmgBackgroundPng } = require('./icon-assets');

function dirSizeBytes(dir) {
  let total = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) total += dirSizeBytes(p);
    else total += fs.statSync(p).size;
  }
  return total;
}

function buildMacIcns(workDir, png256, png512) {
  const iconsetDir = path.join(workDir, 'PlotStudio.iconset');
  const outIcns = path.join(workDir, 'PlotStudio.icns');
  fs.rmSync(iconsetDir, { recursive: true, force: true });
  fs.mkdirSync(iconsetDir, { recursive: true });

  try {
    const png1024 = createIconPng(1024);
    const masterPath = path.join(workDir, 'icon_1024.png');
    fs.writeFileSync(masterPath, png1024);
    fs.writeFileSync(path.join(iconsetDir, 'icon_512x512@2x.png'), png1024);
    fs.writeFileSync(path.join(iconsetDir, 'icon_512x512.png'), png512);
    fs.writeFileSync(path.join(iconsetDir, 'icon_256x256@2x.png'), png512);
    fs.writeFileSync(path.join(iconsetDir, 'icon_256x256.png'), png256);

    const resizeJobs = [
      ['icon_128x128@2x.png', 256],
      ['icon_128x128.png', 128],
      ['icon_32x32@2x.png', 64],
      ['icon_32x32.png', 32],
      ['icon_16x16@2x.png', 32],
      ['icon_16x16.png', 16],
    ];
    for (const [name, px] of resizeJobs) {
      execFileSync('sips', ['-z', String(px), String(px), masterPath, '--out', path.join(iconsetDir, name)], { stdio: 'pipe' });
    }
    execFileSync('iconutil', ['-c', 'icns', iconsetDir, '-o', outIcns], { stdio: 'pipe' });
    return fs.readFileSync(outIcns);
  } catch (_) {
    const png128 = createIconPng(128);
    return createIconIcns(png256, png512, { png128 });
  }
}

function buildUniversalSwiftBinary(swiftSrc, outBinary) {
  const tmpBuild = fs.mkdtempSync(path.join(os.tmpdir(), 'plotstudio-mac-bin-'));
  const modCache = path.join(os.tmpdir(), 'plotstudio-swift-modcache');
  fs.mkdirSync(modCache, { recursive: true });
  try {
    const armOut = path.join(tmpBuild, 'PlotStudio-arm64');
    const x64Out = path.join(tmpBuild, 'PlotStudio-x86_64');
    execFileSync(
      'swiftc',
      ['-O', '-module-cache-path', modCache, '-target', 'arm64-apple-macos11.0', swiftSrc, '-o', armOut],
      { stdio: 'pipe' }
    );
    execFileSync(
      'swiftc',
      ['-O', '-module-cache-path', modCache, '-target', 'x86_64-apple-macos11.0', swiftSrc, '-o', x64Out],
      { stdio: 'pipe' }
    );
    execFileSync('lipo', ['-create', armOut, x64Out, '-output', outBinary], { stdio: 'pipe' });
    fs.chmodSync(outBinary, 0o755);
  } finally {
    fs.rmSync(tmpBuild, { recursive: true, force: true });
  }
}

function syncPlistVersion(plistXml, version, buildNumber) {
  return plistXml
    .replace(
      /(<key>CFBundleShortVersionString<\/key>\s*<string>)[^<]*(<\/string>)/,
      `$1${version}$2`
    )
    .replace(
      /(<key>CFBundleVersion<\/key>\s*<string>)[^<]*(<\/string>)/,
      `$1${buildNumber}$2`
    );
}

function buildMacAppBundle({ repoRoot, stageDir, version, buildInfo, htmlBuf, png256, png512 }) {
  const macAppDir = path.join(stageDir, 'PlotStudio.app');
  const contentsDir = path.join(macAppDir, 'Contents');
  const macosDir = path.join(contentsDir, 'MacOS');
  const resourcesDir = path.join(contentsDir, 'Resources');
  fs.mkdirSync(macosDir, { recursive: true });
  fs.mkdirSync(resourcesDir, { recursive: true });

  const icnsWork = fs.mkdtempSync(path.join(os.tmpdir(), 'plotstudio-icns-'));
  let icnsBuf;
  try {
    icnsBuf = buildMacIcns(icnsWork, png256, png512);
  } finally {
    fs.rmSync(icnsWork, { recursive: true, force: true });
  }

  const plistTemplate = fs.readFileSync(
    path.join(repoRoot, 'platforms', 'macos', 'PlotStudio', 'Info.plist'),
    'utf8'
  );
  const plist = syncPlistVersion(plistTemplate, version, String(buildInfo.s));

  fs.writeFileSync(path.join(contentsDir, 'Info.plist'), plist, 'utf8');
  fs.writeFileSync(path.join(contentsDir, 'PkgInfo'), 'APPL????', 'ascii');
  fs.writeFileSync(path.join(resourcesDir, 'PlotStudio.icns'), icnsBuf);
  fs.writeFileSync(path.join(resourcesDir, 'PlotStudio.html'), htmlBuf);
  fs.writeFileSync(
    path.join(resourcesDir, 'version.txt'),
    `${buildInfo.s}|v${buildInfo.v}|${buildInfo.d}\n`,
    'utf8'
  );

  const swiftSrc = path.join(repoRoot, 'platforms', 'macos', 'PlotStudio', 'main.swift');
  buildUniversalSwiftBinary(swiftSrc, path.join(macosDir, 'PlotStudio'));

  execFileSync('codesign', ['--force', '--deep', '--sign', '-', macAppDir], { stdio: 'pipe' });
  execFileSync('codesign', ['--verify', '--deep', '--strict', macAppDir], { stdio: 'pipe' });

  return { macAppDir, icnsBuf };
}

function buildStyledMacDmg({ stageDir, outDmgPath, icnsBuf, volumeName = 'PlotStudio' }) {
  const bgDir = path.join(stageDir, '.background');
  fs.mkdirSync(bgDir, { recursive: true });

  const bg1x = path.join(bgDir, 'background@1x.png');
  const bg2x = path.join(bgDir, 'background@2x.png');
  const bgTiff = path.join(bgDir, 'background.tiff');
  fs.writeFileSync(bg1x, createDmgBackgroundPng(1));
  fs.writeFileSync(bg2x, createDmgBackgroundPng(2));

  let bgFileName = 'background.tiff';
  try {
    execFileSync('tiffutil', ['-cathidpicheck', bg1x, bg2x, '-out', bgTiff], { stdio: 'pipe' });
    fs.unlinkSync(bg1x);
    fs.unlinkSync(bg2x);
  } catch (_) {
    fs.renameSync(bg1x, path.join(bgDir, 'background.png'));
    try { fs.unlinkSync(bg2x); } catch (_) {}
    bgFileName = 'background.png';
  }

  const appsLink = path.join(stageDir, 'Applications');
  if (!fs.lstatSync(appsLink, { throwIfNoEntry: false })) {
    fs.symlinkSync('/Applications', appsLink);
  }

  const rwDmgPath = outDmgPath.replace(/\.dmg$/i, '.rw.dmg');
  if (fs.existsSync(rwDmgPath)) fs.unlinkSync(rwDmgPath);
  if (fs.existsSync(outDmgPath)) fs.unlinkSync(outDmgPath);

  const stageMb = Math.ceil(dirSizeBytes(stageDir) / (1024 * 1024));
  const dmgSizeMb = Math.max(48, stageMb + 24);

  execFileSync(
    'hdiutil',
    [
      'create',
      '-volname',
      volumeName,
      '-srcfolder',
      stageDir,
      '-fs',
      'HFS+',
      '-fsargs',
      '-c c=64,a=16,e=16',
      '-size',
      `${dmgSizeMb}m`,
      '-format',
      'UDRW',
      '-ov',
      rwDmgPath,
    ],
    { stdio: 'pipe' }
  );

  // Detach any pre-existing volume with the same name to prevent Finder disk name collisions
  const defaultVol = `/Volumes/${volumeName}`;
  if (fs.existsSync(defaultVol)) {
    try {
      execFileSync('hdiutil', ['detach', defaultVol, '-force'], { stdio: 'pipe' });
    } catch (_) {}
  }

  const attachOut = execFileSync(
    'hdiutil',
    ['attach', '-readwrite', '-noverify', '-noautoopen', rwDmgPath],
    { encoding: 'utf8' }
  );
  const volLine = attachOut
    .split(/\r?\n/)
    .find((line) => line.includes('/Volumes/'));
  const mountPoint = volLine ? volLine.slice(volLine.indexOf('/Volumes/')).trim() : defaultVol;
  const diskName = path.basename(mountPoint);

  let styledOk = false;
  try {
    fs.writeFileSync(path.join(mountPoint, '.VolumeIcon.icns'), icnsBuf);
    try {
      execFileSync('SetFile', ['-a', 'C', mountPoint], { stdio: 'pipe' });
      execFileSync('SetFile', ['-a', 'V', path.join(mountPoint, '.background')], { stdio: 'pipe' });
      execFileSync('SetFile', ['-a', 'V', path.join(mountPoint, '.VolumeIcon.icns')], { stdio: 'pipe' });
    } catch (_) {}

    const appleScript = [
      'tell application "Finder"',
      `  tell disk "${diskName}"`,
      '    open',
      '    set current view of container window to icon view',
      '    set toolbar visible of container window to false',
      '    set statusbar visible of container window to false',
      '    set the bounds of container window to {200, 120, 840, 520}',
      '    set viewOptions to the icon view options of container window',
      '    set arrangement of viewOptions to not arranged',
      '    set icon size of viewOptions to 112',
      '    set text size of viewOptions to 13',
      `    set background picture of viewOptions to file ".background:${bgFileName}"`,
      '    set position of item "PlotStudio.app" of container window to {175, 186}',
      '    set position of item "Applications" of container window to {465, 186}',
      '    close',
      '    open',
      '    update without registering applications',
      '    delay 2',
      '    close',
      '  end tell',
      'end tell',
    ].join('\n');

    try {
      execFileSync('osascript', ['-e', appleScript], { stdio: 'pipe', timeout: 25000 });
      styledOk = true;
    } catch (_) {
      // Headless CI environments without WindowServer skip Finder .DS_Store styling gracefully
    }

    try {
      execFileSync('sync', [], { stdio: 'pipe' });
    } catch (_) {}
  } finally {
    let detached = false;
    for (let attempt = 0; attempt < 3 && !detached; attempt++) {
      try {
        execFileSync('hdiutil', ['detach', mountPoint], { stdio: 'pipe' });
        detached = true;
      } catch (_) {
        execFileSync('sleep', ['1']);
      }
    }
    if (!detached) {
      execFileSync('hdiutil', ['detach', mountPoint, '-force'], { stdio: 'pipe' });
    }
  }

  execFileSync(
    'hdiutil',
    ['convert', rwDmgPath, '-format', 'UDZO', '-imagekey', 'zlib-level=9', '-ov', '-o', outDmgPath],
    { stdio: 'pipe' }
  );
  if (fs.existsSync(rwDmgPath)) fs.unlinkSync(rwDmgPath);
  execFileSync('hdiutil', ['verify', outDmgPath], { stdio: 'pipe' });

  return { dmgPath: outDmgPath, styledFinderLayout: styledOk };
}

module.exports = {
  buildMacAppBundle,
  buildStyledMacDmg,
};
