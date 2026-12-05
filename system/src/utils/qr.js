// ============================================================
// QR CODE GENERATOR (runs in the browser - nothing is sent anywhere)
// ============================================================
// Used for the authenticator set-up code (which contains a secret key, so it
// must never be sent to an outside QR service) and for the QR sign-in code.
//
// Supports text up to ~210 bytes at error-correction level M (versions 1-10),
// which is plenty for a set-up link or a sign-in link.
//
//   import { qrSvg } from '../utils/qr.js';
//   el.innerHTML = qrSvg('otpauth://totp/...');
// ============================================================

const ECC_PER_BLOCK_M = [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26];   // index = version
const NUM_BLOCKS_M    = [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5];
const MAX_VERSION = 10;

// ---------- Galois field maths ----------
function gfMul(x, y) {
  let z = 0;
  for (let i = 7; i >= 0; i -= 1) {
    z = (z << 1) ^ ((z >>> 7) * 0x11D);
    z ^= ((y >>> i) & 1) * x;
  }
  return z;
}
function rsDivisor(degree) {
  const result = new Array(degree).fill(0);
  result[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i += 1) {
    for (let j = 0; j < result.length; j += 1) {
      result[j] = gfMul(result[j], root);
      if (j + 1 < result.length) result[j] ^= result[j + 1];
    }
    root = gfMul(root, 0x02);
  }
  return result;
}
function rsRemainder(data, divisor) {
  const result = divisor.map(() => 0);
  for (const b of data) {
    const factor = b ^ result.shift();
    result.push(0);
    divisor.forEach((coef, i) => { result[i] ^= gfMul(coef, factor); });
  }
  return result;
}

// ---------- sizes ----------
const sizeOf = (ver) => ver * 4 + 17;
function rawDataModules(ver) {
  let r = (16 * ver + 128) * ver + 64;
  if (ver >= 2) {
    const n = Math.floor(ver / 7) + 2;
    r -= (25 * n - 10) * n - 55;
    if (ver >= 7) r -= 36;
  }
  return r;
}
const dataCodewords = (ver) =>
  Math.floor(rawDataModules(ver) / 8) - ECC_PER_BLOCK_M[ver] * NUM_BLOCKS_M[ver];

function alignPositions(ver) {
  if (ver === 1) return [];
  const n = Math.floor(ver / 7) + 2;
  const step = Math.ceil((ver * 4 + 4) / (n * 2 - 2)) * 2;
  const out = [6];
  for (let pos = sizeOf(ver) - 7; out.length < n; pos -= step) out.splice(1, 0, pos);
  return out;
}

const getBit = (x, i) => ((x >>> i) & 1) !== 0;

// ---------- build the matrix ----------
export function qrMatrix(text) {
  const bytes = Array.from(new TextEncoder().encode(String(text)));

  // smallest version that fits
  let ver = 1;
  for (; ver <= MAX_VERSION; ver += 1) {
    const countBits = ver < 10 ? 8 : 16;
    if (4 + countBits + bytes.length * 8 <= dataCodewords(ver) * 8) break;
  }
  if (ver > MAX_VERSION) throw new Error('Text is too long for this QR generator.');

  // --- data bits ---
  const bits = [];
  const push = (val, len) => { for (let i = len - 1; i >= 0; i -= 1) bits.push((val >>> i) & 1); };
  push(0b0100, 4);
  push(bytes.length, ver < 10 ? 8 : 16);
  bytes.forEach((b) => push(b, 8));
  const capBits = dataCodewords(ver) * 8;
  push(0, Math.min(4, capBits - bits.length));
  push(0, (8 - (bits.length % 8)) % 8);
  for (let pad = 0xEC; bits.length < capBits; pad ^= 0xEC ^ 0x11) push(pad, 8);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) {
    let v = 0; for (let j = 0; j < 8; j += 1) v = (v << 1) | bits[i + j]; data.push(v);
  }

  // --- error correction + interleave ---
  const nb = NUM_BLOCKS_M[ver];
  const ecc = ECC_PER_BLOCK_M[ver];
  const raw = Math.floor(rawDataModules(ver) / 8);
  const numShort = nb - (raw % nb);
  const shortLen = Math.floor(raw / nb);
  const divisor = rsDivisor(ecc);
  const blocks = [];
  for (let i = 0, k = 0; i < nb; i += 1) {
    const len = shortLen - ecc + (i < numShort ? 0 : 1);
    const dat = data.slice(k, k + len); k += len;
    const e = rsRemainder(dat, divisor);
    if (i < numShort) dat.push(0);
    blocks.push(dat.concat(e));
  }
  const all = [];
  for (let i = 0; i < blocks[0].length; i += 1) {
    blocks.forEach((blk, j) => { if (i !== shortLen - ecc || j >= numShort) all.push(blk[i]); });
  }

  // --- function patterns ---
  const size = sizeOf(ver);
  const mod = Array.from({ length: size }, () => new Array(size).fill(false));
  const fn  = Array.from({ length: size }, () => new Array(size).fill(false));
  const setFn = (x, y, dark) => { mod[y][x] = dark; fn[y][x] = true; };

  for (let i = 0; i < size; i += 1) { setFn(6, i, i % 2 === 0); setFn(i, 6, i % 2 === 0); }
  const finder = (cx, cy) => {
    for (let dy = -4; dy <= 4; dy += 1) for (let dx = -4; dx <= 4; dx += 1) {
      const d = Math.max(Math.abs(dx), Math.abs(dy)); const x = cx + dx; const y = cy + dy;
      if (x >= 0 && x < size && y >= 0 && y < size) setFn(x, y, d !== 2 && d !== 4);
    }
  };
  finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
  const ap = alignPositions(ver);
  ap.forEach((cx, i) => ap.forEach((cy, j) => {
    if ((i === 0 && j === 0) || (i === 0 && j === ap.length - 1) || (i === ap.length - 1 && j === 0)) return;
    for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) setFn(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }));

  const formatBits = (mask) => {
    const d = (0 << 3) | mask;                      // error level M = 0
    let rem = d;
    for (let i = 0; i < 10; i += 1) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const b = ((d << 10) | rem) ^ 0x5412;
    for (let i = 0; i <= 5; i += 1) setFn(8, i, getBit(b, i));
    setFn(8, 7, getBit(b, 6)); setFn(8, 8, getBit(b, 7)); setFn(7, 8, getBit(b, 8));
    for (let i = 9; i < 15; i += 1) setFn(14 - i, 8, getBit(b, i));
    for (let i = 0; i < 8; i += 1) setFn(size - 1 - i, 8, getBit(b, i));
    for (let i = 8; i < 15; i += 1) setFn(8, size - 15 + i, getBit(b, i));
    setFn(8, size - 8, true);
  };
  formatBits(0);                                     // reserve the area
  if (ver >= 7) {
    let rem = ver;
    for (let i = 0; i < 12; i += 1) rem = (rem << 1) ^ ((rem >>> 11) * 0x1F25);
    const b = (ver << 12) | rem;
    for (let i = 0; i < 18; i += 1) {
      const a = size - 11 + (i % 3); const c = Math.floor(i / 3);
      setFn(a, c, getBit(b, i)); setFn(c, a, getBit(b, i));
    }
  }

  // --- place data (zig-zag) ---
  let bi = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert += 1) {
      for (let j = 0; j < 2; j += 1) {
        const x = right - j;
        const y = ((right + 1) & 2) === 0 ? size - 1 - vert : vert;
        if (!fn[y][x] && bi < all.length * 8) { mod[y][x] = getBit(all[bi >>> 3], 7 - (bi & 7)); bi += 1; }
      }
    }
  }

  // --- masks ---
  const maskFn = [
    (x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
    (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
    (x, y) => ((((x * y) % 2) + ((x * y) % 3)) % 2) === 0, (x, y) => ((((x + y) % 2) + ((x * y) % 3)) % 2) === 0,
  ];
  const applyMask = (m) => {
    for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) if (!fn[y][x] && maskFn[m](x, y)) mod[y][x] = !mod[y][x];
  };
  const penalty = () => {
    let p = 0;
    const line = (get) => {
      let run = 1;
      for (let i = 1; i < size; i += 1) {
        if (get(i) === get(i - 1)) { run += 1; if (run === 5) p += 3; else if (run > 5) p += 1; } else run = 1;
      }
    };
    for (let y = 0; y < size; y += 1) line((i) => mod[y][i]);
    for (let x = 0; x < size; x += 1) line((i) => mod[i][x]);
    for (let y = 0; y < size - 1; y += 1) for (let x = 0; x < size - 1; x += 1) {
      const c = mod[y][x]; if (c === mod[y][x + 1] && c === mod[y + 1][x] && c === mod[y + 1][x + 1]) p += 3;
    }
    const pat = [true, false, true, true, true, false, true];
    const finderLike = (get) => {
      for (let i = 0; i + 7 <= size; i += 1) {
        if (!pat.every((v, k) => get(i + k) === v)) continue;
        const before = i >= 4 && [1, 2, 3, 4].every((k) => !get(i - k));
        const after  = i + 11 <= size && [7, 8, 9, 10].every((k) => !get(i + k));
        if (before || after) p += 40;
      }
    };
    for (let y = 0; y < size; y += 1) finderLike((i) => mod[y][i]);
    for (let x = 0; x < size; x += 1) finderLike((i) => mod[i][x]);
    let dark = 0; mod.forEach((r) => r.forEach((v) => { if (v) dark += 1; }));
    const total = size * size;
    p += (Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1) * 10;
    return p;
  };
  let best = 0; let bestPen = Infinity;
  for (let m = 0; m < 8; m += 1) {
    applyMask(m); formatBits(m);
    const pen = penalty();
    if (pen < bestPen) { best = m; bestPen = pen; }
    applyMask(m);                                    // undo (XOR)
  }
  applyMask(best); formatBits(best);
  return mod;
}

// ---------- SVG ----------
/**
 * @returns {string} an <svg> element as text (dark squares on white, with the quiet border scanners need)
 */
export function qrSvg(text, { margin = 4, dark = '#0F172A', light = '#FFFFFF', label = 'QR code' } = {}) {
  const m = qrMatrix(text);
  const n = m.length + margin * 2;
  let d = '';
  m.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      if (!row[x]) { x += 1; continue; }
      let len = 1; while (x + len < row.length && row[x + len]) len += 1;
      d += `M${x + margin} ${y + margin}h${len}v1h-${len}z`;
      x += len;
    }
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" role="img" aria-label="${label}">` +
    `<rect width="${n}" height="${n}" fill="${light}"/><path d="${d}" fill="${dark}"/></svg>`;
}
