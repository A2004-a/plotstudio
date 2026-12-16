'use strict';

/**
 * Pure zero-dependency PNG, Windows ICO, and macOS ICNS generator for PlotStudio icons.
 */
const zlib = require('zlib');

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function insideRoundedRect(x, y, size, radius) {
  const cx = Math.max(radius, Math.min(size - radius, x));
  const cy = Math.max(radius, Math.min(size - radius, y));
  const dx = x - cx;
  const dy = y - cy;
  return Math.hypot(dx, dy) <= radius;
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const wx = px - x1;
  const wy = py - y1;
  const len2 = vx * vx + vy * vy || 1;
  const t = Math.max(0, Math.min(1, (wx * vx + wy * vy) / len2));
  return Math.hypot(px - (x1 + t * vx), py - (y1 + t * vy));
}

function inLetterP(u, v) {
  // Normalized [0,1]x[0,1] crisp bold geometric "P" glyph
  const stroke = 0.068;
  // Vertical stem
  if (distToSegment(u, v, 0.34, 0.25, 0.34, 0.77) <= stroke) return true;
  // Top horizontal bar
  if (distToSegment(u, v, 0.34, 0.25, 0.56, 0.25) <= stroke) return true;
  // Middle horizontal bar
  if (distToSegment(u, v, 0.34, 0.52, 0.56, 0.52) <= stroke) return true;
  // Right semicircular bowl centered at (0.56, 0.385), radius 0.135
  const dx = u - 0.56;
  const dy = v - 0.385;
  if (u >= 0.56 && Math.abs(Math.hypot(dx, dy) - 0.135) <= stroke) return true;
  return false;
}

function encodePngRgba(width, height, raw) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function createIconPng(size) {
  const rowBytes = 1 + size * 4;
  const raw = Buffer.alloc(rowBytes * size);
  const rad = size * 0.22;
  const sub = 4;
  const invSub = 1 / sub;
  const invSamples = 1 / (sub * sub);

  for (let y = 0; y < size; y++) {
    const rowStart = y * rowBytes;
    raw[rowStart] = 0; // filter None
    const t = y / Math.max(1, size - 1);
    const bgR = 58 * (1 - t) + 31 * t;
    const bgG = 155 * (1 - t) + 111 * t;
    const bgB = 191 * (1 - t) + 181 * t;

    for (let x = 0; x < size; x++) {
      let fgCount = 0;
      let bgCount = 0;
      for (let sy = 0; sy < sub; sy++) {
        const py = y + (sy + 0.5) * invSub;
        const v = py / size;
        for (let sx = 0; sx < sub; sx++) {
          const pxSub = x + (sx + 0.5) * invSub;
          if (!insideRoundedRect(pxSub, py, size, rad)) continue;
          bgCount++;
          if (inLetterP(pxSub / size, v)) fgCount++;
        }
      }
      const px = rowStart + 1 + x * 4;
      const alpha = bgCount * invSamples;
      if (alpha === 0) {
        raw[px] = 0;
        raw[px + 1] = 0;
        raw[px + 2] = 0;
        raw[px + 3] = 0;
      } else {
        const fgFrac = fgCount / bgCount;
        raw[px] = Math.round(bgR * (1 - fgFrac) + 255 * fgFrac);
        raw[px + 1] = Math.round(bgG * (1 - fgFrac) + 255 * fgFrac);
        raw[px + 2] = Math.round(bgB * (1 - fgFrac) + 255 * fgFrac);
        raw[px + 3] = Math.round(255 * alpha);
      }
    }
  }

  return encodePngRgba(size, size, raw);
}

function roundedRectSdf(px, py, x0, y0, x1, y1, r) {
  const cx = Math.max(x0 + r, Math.min(x1 - r, px));
  const cy = Math.max(y0 + r, Math.min(y1 - r, py));
  return Math.hypot(px - cx, py - cy) - r;
}

function blendPixel(raw, idx, r, g, b, a) {
  if (a <= 0) return;
  const srcA = Math.min(1, a);
  const dstR = raw[idx];
  const dstG = raw[idx + 1];
  const dstB = raw[idx + 2];
  raw[idx] = Math.round(dstR * (1 - srcA) + r * srcA);
  raw[idx + 1] = Math.round(dstG * (1 - srcA) + g * srcA);
  raw[idx + 2] = Math.round(dstB * (1 - srcA) + b * srcA);
  raw[idx + 3] = 255;
}

function createDmgBackgroundPng(scale = 1) {
  const w = 640 * scale;
  const h = 400 * scale;
  const rowBytes = 1 + w * 4;
  const raw = Buffer.alloc(rowBytes * h);

  const leftCard = { x0: 87, y0: 98, x1: 263, y1: 274, r: 22 };
  const rightCard = { x0: 377, y0: 98, x1: 553, y1: 274, r: 22 };
  const ay = 186;
  const ax0 = 288;
  const ax1 = 352;
  const headLen = 13;
  const strokeHalf = 2.6;

  for (let y = 0; y < h; y++) {
    const rowStart = y * rowBytes;
    raw[rowStart] = 0;
    const ly = y / scale;
    const ty = y / Math.max(1, h - 1);
    const baseR = 248 * (1 - ty) + 232 * ty;
    const baseG = 251 * (1 - ty) + 241 * ty;
    const baseB = 255 * (1 - ty) + 250 * ty;

    for (let x = 0; x < w; x++) {
      const lx = x / scale;
      const idx = rowStart + 1 + x * 4;
      raw[idx] = Math.round(baseR);
      raw[idx + 1] = Math.round(baseG);
      raw[idx + 2] = Math.round(baseB);
      raw[idx + 3] = 255;

      // Top brand accent strip
      if (ly < 4) {
        const tx = x / Math.max(1, w - 1);
        raw[idx] = Math.round(58 * (1 - tx) + 31 * tx);
        raw[idx + 1] = Math.round(155 * (1 - tx) + 111 * tx);
        raw[idx + 2] = Math.round(191 * (1 - tx) + 181 * tx);
        continue;
      }

      // Left and right drop-zone cards
      const dL = roundedRectSdf(lx, ly, leftCard.x0, leftCard.y0, leftCard.x1, leftCard.y1, leftCard.r);
      if (dL < 1) {
        const fillAlpha = Math.max(0, Math.min(1, 0.5 - dL)) * 0.72;
        blendPixel(raw, idx, 255, 255, 255, fillAlpha);
        const borderAlpha = Math.max(0, 1 - Math.abs(dL));
        blendPixel(raw, idx, 198, 217, 235, borderAlpha * 0.9);
      }

      const dR = roundedRectSdf(lx, ly, rightCard.x0, rightCard.y0, rightCard.x1, rightCard.y1, rightCard.r);
      if (dR < 1) {
        const fillAlpha = Math.max(0, Math.min(1, 0.5 - dR)) * 0.55;
        blendPixel(raw, idx, 255, 255, 255, fillAlpha);
        const borderAlpha = Math.max(0, 1 - Math.abs(dR));
        blendPixel(raw, idx, 155, 196, 228, borderAlpha * 0.9);
      }

      // Center drag arrow pointing from PlotStudio.app to Applications
      const dShaft = distToSegment(lx, ly, ax0, ay, ax1 - 3, ay);
      const dTopWing = distToSegment(lx, ly, ax1 - headLen, ay - headLen, ax1, ay);
      const dBotWing = distToSegment(lx, ly, ax1 - headLen, ay + headLen, ax1, ay);
      const dArrow = Math.min(dShaft, dTopWing, dBotWing);
      if (dArrow <= strokeHalf + 1) {
        const aa = Math.max(0, Math.min(1, strokeHalf + 0.75 - dArrow));
        const tx = Math.max(0, Math.min(1, (lx - ax0) / (ax1 - ax0)));
        blendPixel(
          raw,
          idx,
          58 * (1 - tx) + 31 * tx,
          155 * (1 - tx) + 111 * tx,
          191 * (1 - tx) + 181 * tx,
          aa
        );
      }
    }
  }

  return encodePngRgba(w, h, raw);
}

function createIconIco(png256) {
  const hdr = Buffer.alloc(22);
  hdr.writeUInt16LE(0, 0); // reserved
  hdr.writeUInt16LE(1, 2); // icon type
  hdr.writeUInt16LE(1, 4); // 1 image
  hdr[6] = 0; // width 256 (0 means 256 in ICO)
  hdr[7] = 0; // height 256
  hdr[8] = 0;
  hdr[9] = 0;
  hdr.writeUInt16LE(1, 10); // color planes
  hdr.writeUInt16LE(32, 12); // bpp
  hdr.writeUInt32LE(png256.length, 14);
  hdr.writeUInt32LE(22, 18); // offset
  return Buffer.concat([hdr, png256]);
}

function createIconIcns(png256, png512, extra = {}) {
  const mkChunk = (type, payload) => {
    const c = Buffer.alloc(8 + payload.length);
    c.write(type, 0, 4, 'ascii');
    c.writeUInt32BE(8 + payload.length, 4);
    payload.copy(c, 8);
    return c;
  };
  const chunks = [];
  if (extra.png128) chunks.push(mkChunk('ic07', extra.png128));
  chunks.push(mkChunk('ic08', png256), mkChunk('ic09', png512));
  if (extra.png1024) chunks.push(mkChunk('ic10', extra.png1024));
  const body = Buffer.concat(chunks);
  const hdr = Buffer.alloc(8);
  hdr.write('icns', 0, 4, 'ascii');
  hdr.writeUInt32BE(8 + body.length, 4);
  return Buffer.concat([hdr, body]);
}

module.exports = { createIconPng, createIconIco, createIconIcns, createDmgBackgroundPng };
