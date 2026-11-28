'use strict';

/**
 * Compiles platforms/android/ + dist/PlotStudio.html into a signed PlotStudio-<version>-android.apk
 * using the Android SDK (aapt2, d8, zipalign, apksigner) and JDK (javac, keytool) without Gradle downloads.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { buildStandalone } = require('./build-standalone');
const { createIconPng } = require('./lib/icon-assets');

const REPO_ROOT = path.resolve(__dirname, '..');
const IS_WIN = process.platform === 'win32';

function findAndroidSdk() {
  const candidates = [
    process.env.ANDROID_HOME,
    process.env.ANDROID_SDK_ROOT,
    IS_WIN ? path.join(os.homedir(), 'AppData', 'Local', 'Android', 'Sdk') : path.join(os.homedir(), 'Android', 'Sdk'),
    '/usr/local/lib/android/sdk',
  ].filter(Boolean);
  for (const dir of candidates) {
    if (fs.existsSync(dir)) return dir;
  }
  throw new Error('Android SDK not found (set ANDROID_HOME or ANDROID_SDK_ROOT)');
}

function findLatestDir(parent, prefix = '') {
  if (!fs.existsSync(parent)) return null;
  const entries = fs
    .readdirSync(parent, { withFileTypes: true })
    .filter((d) => d.isDirectory() && (!prefix || d.name.startsWith(prefix)))
    .map((d) => d.name)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  return entries.length ? path.join(parent, entries[entries.length - 1]) : null;
}

function findJdkBin() {
  const candidates = [
    process.env.JAVA_HOME && path.join(process.env.JAVA_HOME, 'bin'),
    IS_WIN && 'C:\\tools\\jdk-21.0.13+9\\bin',
    '/usr/lib/jvm/java-17-openjdk-amd64/bin',
  ].filter(Boolean);
  const javacName = IS_WIN ? 'javac.exe' : 'javac';
  for (const binDir of candidates) {
    if (fs.existsSync(path.join(binDir, javacName))) return binDir;
  }
  return ''; // rely on PATH
}

function runTool(cmd, args, opts = {}) {
  return execFileSync(cmd, args, { stdio: 'pipe', encoding: 'utf8', ...opts });
}

function buildApk() {
  const pkgJson = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8'));
  const version = pkgJson.version || '2026.1.0';
  const sdk = findAndroidSdk();
  const buildTools = findLatestDir(path.join(sdk, 'build-tools'));
  const platformDir = findLatestDir(path.join(sdk, 'platforms'), 'android-3') || findLatestDir(path.join(sdk, 'platforms'));
  if (!buildTools || !platformDir) {
    throw new Error(`Incomplete Android SDK under ${sdk}`);
  }
  const androidJar = path.join(platformDir, 'android.jar');
  if (!fs.existsSync(androidJar)) throw new Error('Missing android.jar at ' + androidJar);

  const tool = (base, ext = '') => path.join(buildTools, base + (IS_WIN ? ext : ''));
  const aapt2 = tool('aapt2', '.exe');
  const d8Jar = path.join(buildTools, 'lib', 'd8.jar');
  const zipalign = tool('zipalign', '.exe');
  const apksignerJar = path.join(buildTools, 'lib', 'apksigner.jar');
  const jdkBin = findJdkBin();
  const javaExe = jdkBin ? path.join(jdkBin, IS_WIN ? 'java.exe' : 'java') : 'java';
  const javac = jdkBin ? path.join(jdkBin, IS_WIN ? 'javac.exe' : 'javac') : 'javac';
  const jarExe = jdkBin ? path.join(jdkBin, IS_WIN ? 'jar.exe' : 'jar') : 'jar';
  const keytool = jdkBin ? path.join(jdkBin, IS_WIN ? 'keytool.exe' : 'keytool') : 'keytool';

  const standalonePath = path.join(REPO_ROOT, 'dist', 'PlotStudio.html');
  buildStandalone(standalonePath);

  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'plotstudio-apk-'));
  try {
    const resDir = path.join(work, 'res');
    const assetsDir = path.join(work, 'assets');
    const compiledDir = path.join(work, 'compiled');
    const genDir = path.join(work, 'gen');
    const clsDir = path.join(work, 'classes');
    const dexDir = path.join(work, 'dex');
    for (const d of [resDir, path.join(resDir, 'values'), path.join(resDir, 'mipmap-xxhdpi'), assetsDir, compiledDir, genDir, clsDir, dexDir]) {
      fs.mkdirSync(d, { recursive: true });
    }

    fs.copyFileSync(standalonePath, path.join(assetsDir, 'PlotStudio.html'));
    fs.copyFileSync(
      path.join(REPO_ROOT, 'platforms/android/res/values/strings.xml'),
      path.join(resDir, 'values', 'strings.xml')
    );
    fs.writeFileSync(path.join(resDir, 'mipmap-xxhdpi', 'ic_launcher.png'), createIconPng(192));

    // Compile XML & PNG resources
    runTool(aapt2, ['compile', '--dir', resDir, '-o', path.join(compiledDir, 'res.flata')]);

    // Link resources + assets into base APK & generate R.java
    const unalignedApk = path.join(work, 'unaligned.apk');
    runTool(aapt2, [
      'link',
      '-I',
      androidJar,
      '--manifest',
      path.join(REPO_ROOT, 'platforms/android/AndroidManifest.xml'),
      '-A',
      assetsDir,
      '-o',
      unalignedApk,
      '--java',
      genDir,
      path.join(compiledDir, 'res.flata'),
    ]);

    // Compile Java sources -> classes -> classes.dex
    const rJava = path.join(genDir, 'app', 'plotstudio', 'workbench', 'R.java');
    const mainJava = path.join(REPO_ROOT, 'platforms/android/src/app/plotstudio/workbench/MainActivity.java');
    runTool(javac, ['--release', '8', '-classpath', androidJar, '-d', clsDir, rJava, mainJava]);

    const classFiles = [];
    (function collectClasses(d) {
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        const p = path.join(d, e.name);
        if (e.isDirectory()) collectClasses(p);
        else if (e.name.endsWith('.class')) classFiles.push(p);
      }
    })(clsDir);

    runTool(javaExe, ['-cp', d8Jar, 'com.android.tools.r8.D8', '--min-api', '24', '--lib', androidJar, '--output', dexDir, ...classFiles]);

    // Add classes.dex to base APK (stored cleanly; jar preserves existing uncompressed resources.arsc entries)
    runTool(jarExe, ['uf', unalignedApk, '-C', dexDir, 'classes.dex']);

    const alignedApk = path.join(work, 'aligned.apk');
    runTool(zipalign, ['-f', '-p', '4', unalignedApk, alignedApk]);

    // Sign APK (use provided release keystore env vars if set, else generate ephemeral keystore)
    let ksPath = path.join(work, 'release.jks');
    let ksPass = process.env.ANDROID_KEYSTORE_PASS || 'plotstudio_release';
    let ksAlias = process.env.ANDROID_KEY_ALIAS || 'plotstudio';
    if (process.env.ANDROID_KEYSTORE_B64) {
      fs.writeFileSync(ksPath, Buffer.from(process.env.ANDROID_KEYSTORE_B64, 'base64'));
    } else {
      runTool(keytool, [
        '-genkeypair',
        '-v',
        '-keystore',
        ksPath,
        '-storepass',
        ksPass,
        '-keypass',
        ksPass,
        '-alias',
        ksAlias,
        '-keyalg',
        'RSA',
        '-keysize',
        '2048',
        '-validity',
        '10000',
        '-dname',
        'CN=PlotStudio, O=PlotStudio, C=US',
      ]);
    }

    const outDir = path.join(REPO_ROOT, 'dist', 'packages');
    fs.mkdirSync(outDir, { recursive: true });
    const apkName = `PlotStudio-${version}-android.apk`;
    const outApk = path.join(outDir, apkName);

    runTool(javaExe, [
      '-jar',
      apksignerJar,
      'sign',
      '--ks',
      ksPath,
      '--ks-pass',
      `pass:${ksPass}`,
      '--ks-key-alias',
      ksAlias,
      '--key-pass',
      `pass:${ksPass}`,
      '--out',
      outApk,
      alignedApk,
    ]);

    runTool(javaExe, ['-jar', apksignerJar, 'verify', outApk]);
    writeAndroidIdeFiles(androidJar);
    return {
      apk: path.relative(REPO_ROOT, outApk),
      bytes: fs.statSync(outApk).size,
      sdkPlatform: path.basename(platformDir),
      buildTools: path.basename(buildTools),
    };
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

/**
 * Generates gitignored Eclipse/VS Code JDT metadata (.project, .classpath) inside platforms/android/
 * pointing to the local Android SDK android.jar so IDEs resolve android.* imports cleanly.
 */
function writeAndroidIdeFiles(explicitAndroidJar) {
  let androidJar = explicitAndroidJar;
  if (!androidJar) {
    const sdk = findAndroidSdk();
    const platformDir =
      findLatestDir(path.join(sdk, 'platforms'), 'android-3') || findLatestDir(path.join(sdk, 'platforms'));
    if (!platformDir) throw new Error(`No Android platform found under ${sdk}`);
    androidJar = path.join(platformDir, 'android.jar');
  }
  const androidDir = path.join(REPO_ROOT, 'platforms', 'android');
  const jarPosix = androidJar.replace(/\\/g, '/').replace(/&/g, '&amp;').replace(/"/g, '&quot;');

  const projectXml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<projectDescription>',
    '  <name>plotstudio-android</name>',
    '  <comment></comment>',
    '  <projects></projects>',
    '  <buildSpec>',
    '    <buildCommand>',
    '      <name>org.eclipse.jdt.core.javabuilder</name>',
    '      <arguments></arguments>',
    '    </buildCommand>',
    '  </buildSpec>',
    '  <natures>',
    '    <nature>org.eclipse.jdt.core.javanature</nature>',
    '  </natures>',
    '</projectDescription>',
    '',
  ].join('\n');

  const classpathXml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<classpath>',
    '  <classpathentry kind="src" path="src"/>',
    '  <classpathentry kind="con" path="org.eclipse.jdt.launching.JRE_CONTAINER"/>',
    `  <classpathentry kind="lib" path="${jarPosix}"/>`,
    '  <classpathentry kind="output" path="bin"/>',
    '</classpath>',
    '',
  ].join('\n');

  fs.writeFileSync(path.join(androidDir, '.project'), projectXml, 'utf8');
  fs.writeFileSync(path.join(androidDir, '.classpath'), classpathXml, 'utf8');
  return { androidDir: path.relative(REPO_ROOT, androidDir), androidJar: jarPosix };
}

if (require.main === module) {
  if (process.argv.includes('--ide-only')) {
    console.log(JSON.stringify(writeAndroidIdeFiles(), null, 2));
  } else {
    console.log(JSON.stringify(buildApk(), null, 2));
  }
}

module.exports = { buildApk, writeAndroidIdeFiles };
