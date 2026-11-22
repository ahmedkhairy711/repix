import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { deflateSync } from 'node:zlib';

const SIZES = [16, 32, 48, 128];
const rootDir = resolve(import.meta.dirname, '..');
const svgPath = join(rootDir, 'public', 'icons', 'icon.svg');
const outDir = join(rootDir, 'dist', 'icons');
mkdirSync(outDir, { recursive: true });

function tryMacOsRender() {
  try {
    for (const size of SIZES) {
      const dest = join(outDir, `icon-${size}.png`);
      execFileSync(
        'sips',
        ['-s', 'format', 'png', '-z', String(size), String(size), svgPath, '--out', dest],
        { stdio: 'ignore' },
      );
      if (!existsSync(dest)) {
        return false;
      }
    }
    return true;
  } catch {
    return false;
  }
}

function tryRsvgRender() {
  try {
    for (const size of SIZES) {
      const dest = join(outDir, `icon-${size}.png`);
      execFileSync('rsvg-convert', ['-w', String(size), '-h', String(size), svgPath, '-o', dest], {
        stdio: 'ignore',
      });
    }
    return true;
  } catch {
    return false;
  }
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i];
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodeFallbackBrandPng(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y += 1) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0;
    for (let x = 0; x < size; x += 1) {
      const px = rowStart + 1 + x * 4;
      const nx = x / size;
      const ny = y / size;
      // Transparent background — render only the Repix Pixel-R geometric mark
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      if (nx >= 0.05 && nx <= 0.26 && ny >= 0.32 && ny <= 0.52) {
        r = 167;
        g = 139;
        b = 250;
        a = 255;
      } else if (nx >= 0.05 && nx <= 0.26 && ny >= 0.68 && ny <= 0.89) {
        r = 124;
        g = 58;
        b = 237;
        a = 255;
      } else if (nx >= 0.25 && nx <= 0.47 && ny >= 0.5 && ny <= 0.68) {
        r = 192;
        g = 132;
        b = 252;
        a = 255;
      } else if (
        (nx >= 0.25 && nx <= 0.88 && ny >= 0.11 && ny <= 0.31) ||
        (nx >= 0.68 && nx <= 0.94 && ny >= 0.14 && ny <= 0.62) ||
        (nx >= 0.48 && nx <= 0.88 && ny >= 0.5 && ny <= 0.67) ||
        (nx >= 0.48 && nx <= 0.94 && ny >= 0.64 && ny <= 0.89 && nx - ny >= -0.1 && nx - ny <= 0.16)
      ) {
        r = 115;
        g = 18;
        b = 249;
        a = 255;
      }
      if (a === 0) {
        continue;
      }
      raw[px] = r;
      raw[px + 1] = g;
      raw[px + 2] = b;
      raw[px + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const idat = deflateSync(raw);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

if (!tryMacOsRender() && !tryRsvgRender()) {
  for (const size of SIZES) {
    writeFileSync(join(outDir, `icon-${size}.png`), encodeFallbackBrandPng(size));
  }
}
