'use strict';

/**
 * Bundles index.html + linked vendor/, styles/, and src/ assets
 * back into a self-contained single-file HTML distribution.
 */
const fs = require('fs');
const path = require('path');

const REPO_ROOT = path.resolve(__dirname, '..');

function buildStandalone(outFile) {
  const entryPath = path.join(REPO_ROOT, 'index.html');
  const html = fs.readFileSync(entryPath, 'utf8');

  let cssInlined = 0;
  let jsInlined = 0;

  let bundled = html.replace(
    /<link\s+rel=["']stylesheet["']\s+href=["']([^"']+)["']\s*>/gi,
    (_, relHref) => {
      const assetPath = path.resolve(REPO_ROOT, relHref);
      if (!fs.existsSync(assetPath)) {
        throw new Error('Missing stylesheet referenced by index.html: ' + relHref);
      }
      const css = fs.readFileSync(assetPath, 'utf8');
      if (/<\/style/i.test(css)) {
        throw new Error('Unsafe </style sequence found in ' + relHref);
      }
      cssInlined++;
      return '<style>\n' + css.trimEnd() + '\n</style>';
    }
  );

  bundled = bundled.replace(
    /<script([^>]*?)\ssrc=["']([^"']+)["']([^>]*)><\/script>/gi,
    (_, preAttrs, relSrc, postAttrs) => {
      const assetPath = path.resolve(REPO_ROOT, relSrc);
      if (!fs.existsSync(assetPath)) {
        throw new Error('Missing script referenced by index.html: ' + relSrc);
      }
      const js = fs.readFileSync(assetPath, 'utf8');
      if (/<\/script/i.test(js)) {
        throw new Error('Unsafe </script sequence found in ' + relSrc);
      }
      const combinedAttrs = (preAttrs + ' ' + postAttrs).trim();
      const attrStr = combinedAttrs ? ' ' + combinedAttrs : '';
      jsInlined++;
      return '<script' + attrStr + '>\n' + js.trimEnd() + '\n</script>';
    }
  );

  const target = path.resolve(outFile);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, bundled, 'utf8');

  return {
    outputPath: target,
    cssInlined,
    jsInlined,
    sizeBytes: Buffer.byteLength(bundled, 'utf8'),
    html: bundled,
  };
}

if (require.main === module) {
  const outArgIdx = process.argv.indexOf('--out');
  const outTarget =
    outArgIdx >= 0 && process.argv[outArgIdx + 1]
      ? process.argv[outArgIdx + 1]
      : path.join(REPO_ROOT, 'dist', 'PlotStudio.html');

  const result = buildStandalone(outTarget);
  console.log(
    JSON.stringify(
      {
        status: 'ok',
        outputPath: path.relative(REPO_ROOT, result.outputPath),
        cssInlined: result.cssInlined,
        jsInlined: result.jsInlined,
        sizeBytes: result.sizeBytes,
      },
      null,
      2
    )
  );
}

module.exports = { buildStandalone };
