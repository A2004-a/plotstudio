'use strict';

/**
 * Zero-dependency macOS Apple Disk Image (.dmg) builder & verifier.
 * Constructs an ISO-9660 + SUSP v1.12 / RRIP v1.12 (Rock Ridge) filesystem image
 * preserving POSIX filenames, executable modes (0755), and the /Applications symlink,
 * then wraps and compresses it as a standard Apple UDIF (UDZO) .dmg with CRC32
 * DataChecksum & MasterChecksum, XML blkx/mish chunk table, and 512-byte koly trailer.
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const ISO_SECTOR = 2048;
const DMG_SECTOR = 512;

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[i] = c >>> 0;
  }
  return t;
})();

function calcCrc32(buf) {
  if (typeof zlib.crc32 === 'function') return zlib.crc32(buf) >>> 0;
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function writeU16Both(buf, off, val) {
  buf.writeUInt16LE(val, off);
  buf.writeUInt16BE(val, off + 2);
}

function writeU32Both(buf, off, val) {
  buf.writeUInt32LE(val >>> 0, off);
  buf.writeUInt32BE(val >>> 0, off + 4);
}

function isoDate7(date = new Date()) {
  const b = Buffer.alloc(7);
  b[0] = Math.max(0, date.getUTCFullYear() - 1900);
  b[1] = date.getUTCMonth() + 1;
  b[2] = date.getUTCDate();
  b[3] = date.getUTCHours();
  b[4] = date.getUTCMinutes();
  b[5] = date.getUTCSeconds();
  b[6] = 0;
  return b;
}

function isoDate17(date = new Date()) {
  const p = (n, w) => String(n).padStart(w, '0');
  const s =
    p(date.getUTCFullYear(), 4) +
    p(date.getUTCMonth() + 1, 2) +
    p(date.getUTCDate(), 2) +
    p(date.getUTCHours(), 2) +
    p(date.getUTCMinutes(), 2) +
    p(date.getUTCSeconds(), 2) +
    '00';
  const b = Buffer.alloc(17, 0);
  Buffer.from(s, 'ascii').copy(b, 0);
  return b;
}

function padAscii(str, len) {
  const b = Buffer.alloc(len, 0x20);
  Buffer.from(String(str || ''), 'ascii').copy(b, 0, 0, len);
  return b;
}

function toIso83Name(name, isDir, usedSet) {
  const clean = (s) => s.toUpperCase().replace(/[^A-Z0-9_]/g, '_');
  let isoBase;
  if (isDir) {
    isoBase = clean(name).slice(0, 12) || 'DIR';
    let candidate = isoBase;
    let n = 1;
    while (usedSet.has(candidate)) {
      const suf = `_${n++}`;
      candidate = isoBase.slice(0, Math.max(1, 12 - suf.length)) + suf;
    }
    usedSet.add(candidate);
    return candidate;
  }
  const dot = name.lastIndexOf('.');
  const rawStem = dot > 0 ? name.slice(0, dot) : name;
  const rawExt = dot > 0 ? name.slice(dot + 1) : '';
  const stem = clean(rawStem).slice(0, 8) || 'FILE';
  const ext = clean(rawExt).slice(0, 3);
  let baseOnly = stem;
  let n = 1;
  let candidate = ext ? `${baseOnly}.${ext};1` : `${baseOnly};1`;
  while (usedSet.has(candidate)) {
    const suf = `_${n++}`;
    baseOnly = stem.slice(0, Math.max(1, 8 - suf.length)) + suf;
    candidate = ext ? `${baseOnly}.${ext};1` : `${baseOnly};1`;
  }
  usedSet.add(candidate);
  return candidate;
}

function buildSuspPx(mode, nlink, ino) {
  const b = Buffer.alloc(44);
  Buffer.from('PX', 'ascii').copy(b, 0);
  b[2] = 44;
  b[3] = 1;
  writeU32Both(b, 4, mode);
  writeU32Both(b, 12, nlink);
  writeU32Both(b, 20, 0); // UID
  writeU32Both(b, 28, 0); // GID
  writeU32Both(b, 36, ino); // file serial number
  return b;
}

function buildSuspNm(posixName) {
  const nb = Buffer.from(posixName, 'utf8');
  const len = 5 + nb.length;
  if (len > 250) throw new Error('POSIX name too long for single Rock Ridge NM record: ' + posixName);
  const b = Buffer.alloc(len);
  Buffer.from('NM', 'ascii').copy(b, 0);
  b[2] = len;
  b[3] = 1;
  b[4] = 0; // normal name
  nb.copy(b, 5);
  return b;
}

function buildSuspSl(targetPath) {
  const parts = [];
  let p = String(targetPath || '');
  if (p.startsWith('/')) {
    parts.push(Buffer.from([0x08, 0x00])); // ROOT '/' component
    p = p.slice(1);
  }
  for (const seg of p.split('/').filter(Boolean)) {
    if (seg === '.') parts.push(Buffer.from([0x02, 0x00]));
    else if (seg === '..') parts.push(Buffer.from([0x04, 0x00]));
    else {
      const sb = Buffer.from(seg, 'utf8');
      const c = Buffer.alloc(2 + sb.length);
      c[0] = 0x00;
      c[1] = sb.length;
      sb.copy(c, 2);
      parts.push(c);
    }
  }
  const compBuf = Buffer.concat(parts);
  const len = 5 + compBuf.length;
  const b = Buffer.alloc(len);
  Buffer.from('SL', 'ascii').copy(b, 0);
  b[2] = len;
  b[3] = 1;
  b[4] = 0; // non-continued
  compBuf.copy(b, 5);
  return b;
}

function buildSuspSp() {
  return Buffer.from([0x53, 0x50, 0x07, 0x01, 0xbe, 0xef, 0x00]); // 'SP', len=7, ver=1, 0xBEEF, skip=0
}

function buildSuspErRrip() {
  const extId = Buffer.from('RRIP_1991A', 'ascii');
  const extDes = Buffer.from('RRIP', 'ascii');
  const extSrc = Buffer.from('IEEE_P1282', 'ascii');
  const len = 8 + extId.length + extDes.length + extSrc.length;
  const b = Buffer.alloc(len);
  Buffer.from('ER', 'ascii').copy(b, 0);
  b[2] = len;
  b[3] = 1;
  b[4] = extId.length;
  b[5] = extDes.length;
  b[6] = extSrc.length;
  b[7] = 1; // extension version
  let pos = 8;
  extId.copy(b, pos); pos += extId.length;
  extDes.copy(b, pos); pos += extDes.length;
  extSrc.copy(b, pos);
  return b;
}

function buildDirRecord(opts) {
  const fiBuf = typeof opts.fileId === 'string' ? Buffer.from(opts.fileId, 'ascii') : opts.fileId;
  const padFi = fiBuf.length % 2 === 0 ? 1 : 0;
  const sua = opts.sua ? Buffer.concat(opts.sua) : Buffer.alloc(0);
  let totalLen = 33 + fiBuf.length + padFi + sua.length;
  const evenPad = totalLen % 2;
  totalLen += evenPad;
  if (totalLen > 254) {
    throw new Error(`Directory record overflow (${totalLen} > 254 bytes) for ${opts.debugName || opts.fileId}`);
  }
  const b = Buffer.alloc(totalLen);
  b[0] = totalLen;
  b[1] = 0; // extended attribute length
  writeU32Both(b, 2, opts.extentLba);
  writeU32Both(b, 10, opts.dataLength);
  isoDate7(opts.mtime).copy(b, 18);
  b[25] = opts.flags || 0;
  b[26] = 0; // unit size
  b[27] = 0; // gap size
  writeU16Both(b, 28, 1); // volume sequence
  b[32] = fiBuf.length;
  fiBuf.copy(b, 33);
  if (sua.length) sua.copy(b, 33 + fiBuf.length + padFi);
  return b;
}

function scanTree(rootDir, symlinks) {
  let nextIno = 2;
  const dirs = [];

  function walk(absDir, posixPath, parentDir) {
    const dirNode = {
      isDir: true,
      ino: nextIno++,
      posixName: posixPath === '/' ? '' : path.posix.basename(posixPath),
      isoName: posixPath === '/' ? '' : '',
      parent: parentDir,
      dirNum: 0,
      extentLba: 0,
      dataLength: ISO_SECTOR,
      children: [],
    };
    dirs.push(dirNode);
    const usedIso = new Set();

    const seenNames = new Set();
    const entries = [];
    if (fs.existsSync(absDir)) {
      for (const e of fs.readdirSync(absDir, { withFileTypes: true })) {
        if (e.name === '.DS_Store') continue;
        seenNames.add(e.name);
        if (e.isSymbolicLink()) {
          entries.push({
            name: e.name,
            symlinkTarget: fs.readlinkSync(path.join(absDir, e.name)),
            isDir: false,
            isSymlink: true,
          });
        } else {
          entries.push({
            name: e.name,
            fullPath: path.join(absDir, e.name),
            isDir: e.isDirectory(),
            isSymlink: false,
          });
        }
      }
    }

    if (posixPath === '/' && Array.isArray(symlinks)) {
      for (const sl of symlinks) {
        if (seenNames.has(sl.name)) continue;
        entries.push({
          name: sl.name,
          symlinkTarget: sl.target,
          isDir: false,
          isSymlink: true,
        });
      }
    }

    for (const item of entries) {
      if (item.isDir) {
        const childDir = walk(
          item.fullPath,
          (posixPath === '/' ? '' : posixPath) + '/' + item.name,
          dirNode
        );
        childDir.posixName = item.name;
        childDir.isoName = toIso83Name(item.name, true, usedIso);
        dirNode.children.push(childDir);
      } else if (item.isSymlink) {
        dirNode.children.push({
          isDir: false,
          isSymlink: true,
          ino: nextIno++,
          posixName: item.name,
          isoName: toIso83Name(item.name, false, usedIso),
          symlinkTarget: item.symlinkTarget,
          mode: 0o120777,
          data: Buffer.alloc(0),
          extentLba: 0,
          dataLength: 0,
        });
      } else {
        const st = fs.statSync(item.fullPath);
        const data = fs.readFileSync(item.fullPath);
        const isExec =
          (st.mode & 0o111) !== 0 ||
          item.fullPath.replace(/\\/g, '/').includes('/Contents/MacOS/') ||
          path.extname(item.name) === '.sh';
        dirNode.children.push({
          isDir: false,
          isSymlink: false,
          ino: nextIno++,
          posixName: item.name,
          isoName: toIso83Name(item.name, false, usedIso),
          mode: isExec ? 0o100755 : 0o100644,
          data,
          extentLba: 0,
          dataLength: data.length,
        });
      }
    }

    dirNode.children.sort((a, b) => (a.isoName < b.isoName ? -1 : a.isoName > b.isoName ? 1 : 0));
    return dirNode;
  }

  const root = walk(rootDir, '/', null);
  root.parent = root;

  // Breadth-first order required by ISO-9660 Path Table
  const bfsDirs = [];
  const q = [root];
  while (q.length) {
    const cur = q.shift();
    cur.dirNum = bfsDirs.length + 1;
    bfsDirs.push(cur);
    for (const ch of cur.children) {
      if (ch.isDir) q.push(ch);
    }
  }
  return { root, bfsDirs };
}

function packDirectoryRecords(records) {
  const sectors = [];
  let cur = Buffer.alloc(ISO_SECTOR);
  let pos = 0;
  for (const rec of records) {
    if (pos + rec.length > ISO_SECTOR) {
      sectors.push(cur);
      cur = Buffer.alloc(ISO_SECTOR);
      pos = 0;
    }
    rec.copy(cur, pos);
    pos += rec.length;
  }
  sectors.push(cur);
  return Buffer.concat(sectors);
}

function buildPathTable(bfsDirs, bigEndian) {
  const parts = [];
  for (const d of bfsDirs) {
    const nameBuf = d.dirNum === 1 ? Buffer.from([0x00]) : Buffer.from(d.isoName, 'ascii');
    const pad = nameBuf.length % 2 === 1 ? 1 : 0;
    const rec = Buffer.alloc(8 + nameBuf.length + pad);
    rec[0] = nameBuf.length;
    rec[1] = 0;
    if (bigEndian) {
      rec.writeUInt32BE(d.extentLba, 2);
      rec.writeUInt16BE(d.parent.dirNum, 6);
    } else {
      rec.writeUInt32LE(d.extentLba, 2);
      rec.writeUInt16LE(d.parent.dirNum, 6);
    }
    nameBuf.copy(rec, 8);
    parts.push(rec);
  }
  return Buffer.concat(parts);
}

function buildIso9660Image(sourceDir, options = {}) {
  const volName = options.volumeName || 'PlotStudio';
  const symlinks = options.symlinks || [{ name: 'Applications', target: '/Applications' }];
  const now = options.mtime || new Date();
  const { root, bfsDirs } = scanTree(sourceDir, symlinks);

  const buildDirBuf = (d) => {
    const isRoot = d === root;
    const dotSua = isRoot
      ? [buildSuspSp(), buildSuspErRrip(), buildSuspPx(0o040755, 2 + d.children.filter((c) => c.isDir).length, d.ino)]
      : [buildSuspPx(0o040755, 2 + d.children.filter((c) => c.isDir).length, d.ino)];
    const dotRec = buildDirRecord({
      fileId: Buffer.from([0x00]),
      extentLba: d.extentLba,
      dataLength: d.dataLength,
      flags: 0x02,
      mtime: now,
      sua: dotSua,
      debugName: '.',
    });
    const dotDotRec = buildDirRecord({
      fileId: Buffer.from([0x01]),
      extentLba: d.parent.extentLba,
      dataLength: d.parent.dataLength,
      flags: 0x02,
      mtime: now,
      sua: [buildSuspPx(0o040755, 2 + d.parent.children.filter((c) => c.isDir).length, d.parent.ino)],
      debugName: '..',
    });
    const recs = [dotRec, dotDotRec];
    for (const ch of d.children) {
      if (ch.isDir) {
        recs.push(
          buildDirRecord({
            fileId: ch.isoName,
            extentLba: ch.extentLba,
            dataLength: ch.dataLength,
            flags: 0x02,
            mtime: now,
            sua: [buildSuspPx(0o040755, 2 + ch.children.filter((x) => x.isDir).length, ch.ino), buildSuspNm(ch.posixName)],
            debugName: ch.posixName,
          })
        );
      } else if (ch.isSymlink) {
        recs.push(
          buildDirRecord({
            fileId: ch.isoName,
            extentLba: 0,
            dataLength: 0,
            flags: 0x00,
            mtime: now,
            sua: [buildSuspPx(0o120777, 1, ch.ino), buildSuspNm(ch.posixName), buildSuspSl(ch.symlinkTarget)],
            debugName: ch.posixName,
          })
        );
      } else {
        recs.push(
          buildDirRecord({
            fileId: ch.isoName,
            extentLba: ch.extentLba,
            dataLength: ch.dataLength,
            flags: 0x00,
            mtime: now,
            sua: [buildSuspPx(ch.mode, 1, ch.ino), buildSuspNm(ch.posixName)],
            debugName: ch.posixName,
          })
        );
      }
    }
    return packDirectoryRecords(recs);
  };

  // Pass 1: estimate directory sector sizes with dummy LBAs
  for (const d of bfsDirs) {
    d.extentLba = 20;
    d.dataLength = buildDirBuf(d).length;
  }

  // Reserve Path Table LBA & MBA after VDST (sector 17)
  const dummyPt = buildPathTable(bfsDirs, false);
  const ptSectors = Math.max(1, Math.ceil(dummyPt.length / ISO_SECTOR));
  const ptLLba = 18;
  const ptMLba = ptLLba + ptSectors;
  let nextLba = ptMLba + ptSectors;

  // Assign final LBAs to directories (sizes depend only on child names/modes, not LBAs)
  for (const d of bfsDirs) {
    d.extentLba = nextLba;
    const sz = buildDirBuf(d).length;
    d.dataLength = sz;
    nextLba += Math.ceil(sz / ISO_SECTOR);
  }

  // Assign LBAs to regular files
  const files = [];
  for (const d of bfsDirs) {
    for (const ch of d.children) {
      if (!ch.isDir && !ch.isSymlink) {
        if (ch.dataLength > 0) {
          ch.extentLba = nextLba;
          nextLba += Math.ceil(ch.dataLength / ISO_SECTOR);
        } else {
          ch.extentLba = 0;
        }
        files.push(ch);
      }
    }
  }

  const totalIsoSectors = nextLba;
  const img = Buffer.alloc(totalIsoSectors * ISO_SECTOR, 0);

  // Build final Path Tables & Directory Extents
  const ptL = buildPathTable(bfsDirs, false);
  const ptM = buildPathTable(bfsDirs, true);
  ptL.copy(img, ptLLba * ISO_SECTOR);
  ptM.copy(img, ptMLba * ISO_SECTOR);

  for (const d of bfsDirs) {
    const dirBuf = buildDirBuf(d);
    if (dirBuf.length !== d.dataLength) throw new Error('Internal ISO directory length mismatch');
    dirBuf.copy(img, d.extentLba * ISO_SECTOR);
  }

  for (const f of files) {
    f.data.copy(img, f.extentLba * ISO_SECTOR);
  }

  // Build Primary Volume Descriptor (sector 16)
  const pvd = Buffer.alloc(ISO_SECTOR, 0);
  pvd[0] = 1;
  Buffer.from('CD001', 'ascii').copy(pvd, 1);
  pvd[6] = 1;
  padAscii('APPLE COMPUTER, INC., TYPE: 0002', 32).copy(pvd, 8);
  padAscii(volName, 32).copy(pvd, 40);
  writeU32Both(pvd, 80, totalIsoSectors);
  writeU16Both(pvd, 120, 1);
  writeU16Both(pvd, 124, 1);
  writeU16Both(pvd, 128, ISO_SECTOR);
  writeU32Both(pvd, 132, ptL.length);
  pvd.writeUInt32LE(ptLLba, 140);
  pvd.writeUInt32LE(0, 144);
  pvd.writeUInt32BE(ptMLba, 148);
  pvd.writeUInt32BE(0, 152);
  const rootRecordPvd = buildDirRecord({
    fileId: Buffer.from([0x00]),
    extentLba: root.extentLba,
    dataLength: root.dataLength,
    flags: 0x02,
    mtime: now,
  });
  if (rootRecordPvd.length !== 34) throw new Error('PVD root directory record must be 34 bytes');
  rootRecordPvd.copy(pvd, 156);
  padAscii(volName, 128).copy(pvd, 190);
  padAscii('PLOTSTUDIO', 128).copy(pvd, 318);
  padAscii('PLOTSTUDIO', 128).copy(pvd, 446);
  padAscii('PLOTSTUDIO DMG BUILDER', 128).copy(pvd, 574);
  pvd.fill(0x20, 702, 813);
  isoDate17(now).copy(pvd, 813);
  isoDate17(now).copy(pvd, 830);
  Buffer.from('0000000000000000\x00', 'ascii').copy(pvd, 847);
  isoDate17(now).copy(pvd, 864);
  pvd[881] = 1;
  pvd.copy(img, 16 * ISO_SECTOR);

  // Volume Descriptor Set Terminator (sector 17)
  const vdst = Buffer.alloc(ISO_SECTOR, 0);
  vdst[0] = 255;
  Buffer.from('CD001', 'ascii').copy(vdst, 1);
  vdst[6] = 1;
  vdst.copy(img, 17 * ISO_SECTOR);

  return img;
}

function wrapUdifUdzo(rawImage, partName = 'whole disk (Apple_ISO : 0)') {
  if (rawImage.length % DMG_SECTOR !== 0) {
    const pad = DMG_SECTOR - (rawImage.length % DMG_SECTOR);
    rawImage = Buffer.concat([rawImage, Buffer.alloc(pad)]);
  }
  const totalSectors = rawImage.length / DMG_SECTOR;
  const maxChunkSectors = 512; // 256 KB per zlib chunk
  const chunks = [];
  const dataForkParts = [];
  let curDataOff = 0;

  for (let sec = 0; sec < totalSectors; ) {
    const cnt = Math.min(maxChunkSectors, totalSectors - sec);
    const slice = rawImage.subarray(sec * DMG_SECTOR, (sec + cnt) * DMG_SECTOR);
    let allZero = true;
    for (let i = 0; i < slice.length; i++) {
      if (slice[i] !== 0) {
        allZero = false;
        break;
      }
    }
    if (allZero) {
      chunks.push({
        type: 0x00000000,
        sectorNumber: sec,
        sectorCount: cnt,
        compOffset: curDataOff,
        compLength: 0,
      });
    } else {
      const comp = zlib.deflateSync(slice, { level: 6 });
      dataForkParts.push(comp);
      chunks.push({
        type: 0x80000005, // UDZO zlib
        sectorNumber: sec,
        sectorCount: cnt,
        compOffset: curDataOff,
        compLength: comp.length,
      });
      curDataOff += comp.length;
    }
    sec += cnt;
  }

  // Terminator chunk
  chunks.push({
    type: 0xffffffff,
    sectorNumber: totalSectors,
    sectorCount: 0,
    compOffset: 0,
    compLength: 0,
  });

  const dataForkBuf = Buffer.concat(dataForkParts);
  const rawCrc = calcCrc32(rawImage);

  // Build mish binary table (204 header + 40 * N)
  const mishBuf = Buffer.alloc(204 + chunks.length * 40, 0);
  Buffer.from('mish', 'ascii').copy(mishBuf, 0);
  mishBuf.writeUInt32BE(1, 4); // version
  mishBuf.writeBigUInt64BE(0n, 8); // StartingSector
  mishBuf.writeBigUInt64BE(BigInt(totalSectors), 16); // SectorCount
  mishBuf.writeBigUInt64BE(0n, 24); // DataOffset
  mishBuf.writeUInt32BE(maxChunkSectors + 8, 32); // BuffersNeeded (chunk sectors + headroom)
  mishBuf.writeUInt32BE(0, 36); // BlockDescriptors
  // 24 reserved bytes (40..63) zero
  mishBuf.writeUInt32BE(2, 64); // UDIFChecksum.type = 2 (CRC32)
  mishBuf.writeUInt32BE(32, 68); // UDIFChecksum.size = 32 bits
  mishBuf.writeUInt32BE(rawCrc, 72); // UDIFChecksum.data[0]
  mishBuf.writeUInt32BE(chunks.length, 200);

  for (let i = 0; i < chunks.length; i++) {
    const off = 204 + i * 40;
    const c = chunks[i];
    mishBuf.writeUInt32BE(c.type >>> 0, off);
    mishBuf.writeUInt32BE(0, off + 4);
    mishBuf.writeBigUInt64BE(BigInt(c.sectorNumber), off + 8);
    mishBuf.writeBigUInt64BE(BigInt(c.sectorCount), off + 16);
    mishBuf.writeBigUInt64BE(BigInt(c.compOffset), off + 24);
    mishBuf.writeBigUInt64BE(BigInt(c.compLength), off + 32);
  }

  const mishB64 = mishBuf.toString('base64');
  const wrappedB64 = mishB64.replace(/(.{76})/g, '$1\n').trimEnd();
  const escXml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const plistXml =
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n' +
    '<plist version="1.0">\n' +
    '<dict>\n' +
    '\t<key>resource-fork</key>\n' +
    '\t<dict>\n' +
    '\t\t<key>blkx</key>\n' +
    '\t\t<array>\n' +
    '\t\t\t<dict>\n' +
    '\t\t\t\t<key>Attributes</key>\n' +
    '\t\t\t\t<string>0x0050</string>\n' +
    '\t\t\t\t<key>CFName</key>\n' +
    `\t\t\t\t<string>${escXml(partName)}</string>\n` +
    '\t\t\t\t<key>Data</key>\n' +
    `\t\t\t\t<data>\n${wrappedB64}\n\t\t\t\t</data>\n` +
    '\t\t\t\t<key>ID</key>\n' +
    '\t\t\t\t<string>-1</string>\n' +
    '\t\t\t\t<key>Name</key>\n' +
    `\t\t\t\t<string>${escXml(partName)}</string>\n` +
    '\t\t\t</dict>\n' +
    '\t\t</array>\n' +
    '\t</dict>\n' +
    '</dict>\n' +
    '</plist>\n';

  const xmlBuf = Buffer.from(plistXml, 'utf8');
  const xmlOffset = BigInt(dataForkBuf.length);
  const xmlLen = BigInt(xmlBuf.length);

  // MasterChecksum = CRC32 over the 4-byte BE data checksum of each blkx block
  const masterCrcBuf = Buffer.alloc(4);
  masterCrcBuf.writeUInt32BE(rawCrc, 0);
  const masterCrc = calcCrc32(masterCrcBuf);

  // 512-byte koly trailer
  const koly = Buffer.alloc(512, 0);
  Buffer.from('koly', 'ascii').copy(koly, 0);
  koly.writeUInt32BE(4, 4); // Version
  koly.writeUInt32BE(512, 8); // HeaderSize
  koly.writeUInt32BE(1, 12); // Flags (flattened)
  koly.writeBigUInt64BE(0n, 16); // RunningDataForkOffset
  koly.writeBigUInt64BE(0n, 24); // DataForkOffset
  koly.writeBigUInt64BE(BigInt(dataForkBuf.length), 32); // DataForkLength
  koly.writeBigUInt64BE(0n, 40); // RsrcForkOffset
  koly.writeBigUInt64BE(0n, 48); // RsrcForkLength
  koly.writeUInt32BE(1, 56); // SegmentNumber
  koly.writeUInt32BE(1, 60); // SegmentCount
  crypto.randomBytes(16).copy(koly, 64); // SegmentID
  koly.writeUInt32BE(2, 80); // DataChecksum.type = CRC32
  koly.writeUInt32BE(32, 84); // DataChecksum.size = 32 bits
  koly.writeUInt32BE(rawCrc, 88); // DataChecksum.data[0]
  koly.writeBigUInt64BE(xmlOffset, 216); // XMLOffset
  koly.writeBigUInt64BE(xmlLen, 224); // XMLLength
  koly.writeUInt32BE(2, 352); // MasterChecksum.type = CRC32
  koly.writeUInt32BE(32, 356); // MasterChecksum.size = 32 bits
  koly.writeUInt32BE(masterCrc, 360); // MasterChecksum.data[0]
  koly.writeUInt32BE(1, 488); // ImageVariant
  koly.writeBigUInt64BE(BigInt(totalSectors), 492); // SectorCount

  const dmgBuf = Buffer.concat([dataForkBuf, xmlBuf, koly]);
  return {
    dmgBuf,
    rawSectors: totalSectors,
    rawBytes: rawImage.length,
    compressedBytes: dataForkBuf.length,
    xmlBytes: xmlBuf.length,
    rawCrc,
    masterCrc,
    chunkCount: chunks.length,
  };
}

function buildDmgFromDir(sourceDir, outDmgPath, options = {}) {
  const isoBuf = buildIso9660Image(sourceDir, options);
  const res = wrapUdifUdzo(isoBuf, `whole disk (${options.volumeName || 'PlotStudio'} ISO : 0)`);
  fs.mkdirSync(path.dirname(outDmgPath), { recursive: true });
  fs.writeFileSync(outDmgPath, res.dmgBuf);
  return {
    dmgPath: outDmgPath,
    bytes: res.dmgBuf.length,
    rawBytes: res.rawBytes,
    compressedBytes: res.compressedBytes,
    rawCrc: res.rawCrc,
    masterCrc: res.masterCrc,
    chunkCount: res.chunkCount,
  };
}

function verifyDmgBuffer(dmgBuf) {
  if (!Buffer.isBuffer(dmgBuf) || dmgBuf.length < 512) {
    throw new Error('Invalid DMG buffer: smaller than 512-byte koly trailer');
  }
  const koly = dmgBuf.subarray(dmgBuf.length - 512);
  if (koly.subarray(0, 4).toString('ascii') !== 'koly') {
    throw new Error('Missing koly trailer signature');
  }
  const version = koly.readUInt32BE(4);
  const headerSize = koly.readUInt32BE(8);
  const dataForkLen = Number(koly.readBigUInt64BE(32));
  const dataCrc = koly.readUInt32BE(88);
  const xmlOff = Number(koly.readBigUInt64BE(216));
  const xmlLen = Number(koly.readBigUInt64BE(224));
  const masterCrc = koly.readUInt32BE(360);
  const totalSectors = Number(koly.readBigUInt64BE(492));
  if (version !== 4 || headerSize !== 512) {
    throw new Error(`Unexpected koly version=${version} headerSize=${headerSize}`);
  }
  if (xmlOff < dataForkLen || xmlOff + xmlLen > dmgBuf.length - 512) {
    throw new Error('XML blkx bounds out of range');
  }

  const xml = dmgBuf.subarray(xmlOff, xmlOff + xmlLen).toString('utf8');
  const dataMatch = /<data>([\s\S]*?)<\/data>/i.exec(xml);
  if (!dataMatch) throw new Error('Missing <data> mish table in XML plist');
  const mish = Buffer.from(dataMatch[1].replace(/\s+/g, ''), 'base64');
  if (mish.length < 204 || mish.subarray(0, 4).toString('ascii') !== 'mish') {
    throw new Error('Invalid mish header in blkx resource');
  }

  const mishCrc = mish.readUInt32BE(72);
  const nChunks = mish.readUInt32BE(200);
  const secCnt = Number(mish.readBigUInt64BE(16));
  if (secCnt !== totalSectors) {
    throw new Error(`Sector count mismatch: koly=${totalSectors} mish=${secCnt}`);
  }

  const raw = Buffer.alloc(secCnt * DMG_SECTOR, 0);
  let sawTerminator = false;
  for (let i = 0; i < nChunks; i++) {
    const o = 204 + i * 40;
    const type = mish.readUInt32BE(o);
    const sn = Number(mish.readBigUInt64BE(o + 8));
    const sc = Number(mish.readBigUInt64BE(o + 16));
    const co = Number(mish.readBigUInt64BE(o + 24));
    const cl = Number(mish.readBigUInt64BE(o + 32));
    if (type === 0xffffffff) {
      sawTerminator = true;
      break;
    }
    if (type === 0x80000005) {
      const dec = zlib.inflateSync(dmgBuf.subarray(co, co + cl));
      if (dec.length !== sc * DMG_SECTOR) {
        throw new Error(`Chunk ${i} size mismatch: ${dec.length} !== ${sc * DMG_SECTOR}`);
      }
      dec.copy(raw, sn * DMG_SECTOR);
    }
  }
  if (!sawTerminator) throw new Error('Missing blkx chunk terminator (0xffffffff)');

  const rawCrc = calcCrc32(raw);
  if (rawCrc !== dataCrc || rawCrc !== mishCrc) {
    throw new Error(`DMG CRC32 mismatch: raw=${rawCrc} koly=${dataCrc} mish=${mishCrc}`);
  }
  const masterBuf = Buffer.alloc(4);
  masterBuf.writeUInt32BE(dataCrc, 0);
  if (calcCrc32(masterBuf) !== masterCrc) {
    throw new Error('DMG MasterChecksum mismatch');
  }

  const pvd = raw.subarray(16 * ISO_SECTOR, 17 * ISO_SECTOR);
  const vdst = raw.subarray(17 * ISO_SECTOR, 18 * ISO_SECTOR);
  if (pvd[0] !== 1 || pvd.subarray(1, 6).toString('ascii') !== 'CD001') {
    throw new Error('Invalid ISO-9660 Primary Volume Descriptor');
  }
  if (vdst[0] !== 255 || vdst.subarray(1, 6).toString('ascii') !== 'CD001') {
    throw new Error('Invalid ISO-9660 Volume Descriptor Set Terminator');
  }

  const rootLba = pvd.readUInt32LE(156 + 2);
  const rootLen = pvd.readUInt32LE(156 + 10);
  const entries = [];
  (function walkIso(lba, len, prefix) {
    const buf = raw.subarray(lba * ISO_SECTOR, lba * ISO_SECTOR + len);
    let pos = 0;
    while (pos < buf.length) {
      const recLen = buf[pos];
      if (recLen === 0) {
        pos = (Math.floor(pos / ISO_SECTOR) + 1) * ISO_SECTOR;
        continue;
      }
      const rec = buf.subarray(pos, pos + recLen);
      pos += recLen;
      const fLba = rec.readUInt32LE(2);
      const fLen = rec.readUInt32LE(10);
      const flags = rec[25];
      const fiLen = rec[32];
      const fi = rec.subarray(33, 33 + fiLen);
      if (fiLen === 1 && (fi[0] === 0 || fi[0] === 1)) continue;
      let suaPos = 33 + fiLen + (fiLen % 2 === 0 ? 1 : 0);
      let nm = fi.toString('ascii');
      let pxMode = null;
      let slTarget = null;
      while (suaPos + 4 <= recLen) {
        const sig = rec.subarray(suaPos, suaPos + 2).toString('ascii');
        const sLen = rec[suaPos + 2];
        if (!sLen) break;
        if (sig === 'NM') nm = rec.subarray(suaPos + 5, suaPos + sLen).toString('utf8');
        else if (sig === 'PX') pxMode = rec.readUInt32LE(suaPos + 4);
        else if (sig === 'SL') {
          let p2 = suaPos + 5;
          const parts = [];
          while (p2 < suaPos + sLen) {
            const cf = rec[p2];
            const clen = rec[p2 + 1];
            p2 += 2;
            parts.push(cf & 8 ? '' : rec.subarray(p2, p2 + clen).toString('utf8'));
            p2 += clen;
          }
          slTarget = parts.join('/') || '/';
        }
        suaPos += sLen;
      }
      const fullPath = prefix + '/' + nm;
      entries.push({ path: fullPath, mode: pxMode, dir: Boolean(flags & 2), lba: fLba, size: fLen, slTarget });
      if (flags & 2) walkIso(fLba, fLen, fullPath);
    }
  })(rootLba, rootLen, '');

  return {
    valid: true,
    sectors: totalSectors,
    rawBytes: raw.length,
    crcMatch: true,
    entries,
  };
}

module.exports = {
  calcCrc32,
  buildIso9660Image,
  wrapUdifUdzo,
  buildDmgFromDir,
  verifyDmgBuffer,
};
