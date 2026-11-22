import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { deflateSync } from 'node:zlib';

const SIZES = [16, 32, 48, 128];
const rootDir = resolve(import.meta.dirname, '..');
const svgPath = join(rootDir, 'public', 'icons', 'icon.svg');
const outDir = join(rootDir, 'dist', 'icons');
mkdirSync(outDir, { recursive: true });

function tryMacOsRender() {
  const tempDir = mkdtempSync(join(tmpdir(), 'repix-ext-icons-'));
  try {
    execFileSync('qlmanage', ['-t', '-s', '512', '-o', tempDir, svgPath], { stdio: 'ignore' });
    const rendered512 = join(tempDir, 'icon.svg.png');
    if (!existsSync(rendered512)) {
      return false;
    }
    for (const size of SIZES) {
      const dest = join(outDir, `icon-${size}.png`);
      execFileSync('sips', ['-z', String(size), String(size), rendered512, '--out', dest], {
        stdio: 'ignore',
      });
    }
    return true;
  } catch {
    return false;
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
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
  const radius = size * 0.23;
  for (let y = 0; y < size; y += 1) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0;
    for (let x = 0; x < size; x += 1) {
      const px = rowStart + 1 + x * 4;
      const dx = Math.max(radius - x, 0, x - (size - 1 - radius));
      const dy = Math.max(radius - y, 0, y - (size - 1 - radius));
      if (dx * dx + dy * dy > radius * radius) {
        continue;
      }
      // Deep navy rounded badge (#20203F) + crisp Repix geometric accent tiles
      let r = 32;
      let g = 32;
      let b = 63;
      const nx = x / size;
      const ny = y / size;
      if (nx >= 0.16 && nx <= 0.34 && ny >= 0.35 && ny <= 0.52) {
        r = 237;
        g = 233;
        b = 254;
      } else if (nx >= 0.16 && nx <= 0.34 && ny >= 0.62 && ny <= 0.79) {
        r = 124;
        g = 58;
        b = 237;
      } else if (nx >= 0.34 && nx <= 0.52 && ny >= 0.48 && ny <= 0.63) {
        r = 167;
        g = 139;
        b = 250;
      } else if (
        (nx >= 0.34 && nx <= 0.78 && ny >= 0.2 && ny <= 0.36) ||
        (nx >= 0.62 && nx <= 0.8 && ny >= 0.2 && ny <= 0.56) ||
        (nx >= 0.5 && nx <= 0.78 && ny >= 0.48 && ny <= 0.6) ||
        (nx >= 0.5 && nx <= 0.82 && ny >= 0.6 && ny <= 0.8 && nx - ny >= -0.08 && nx - ny <= 0.14)
      ) {
        r = 255;
        g = 255;
        b = 255;
      }
      raw[px] = r;
      raw[px + 1] = g;
      raw[px + 2] = b;
      raw[px + 3] = 255;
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
