// make.fun png-squeeze-01-run-20261127 — v3 entry (single self-contained file).
// Lossless PNG compressor: colour-form + filter screening, greedy-parse init,
// WASM optimal-parse DEFLATE (AssemblyScript; hash chains, same-array,
// long-run shortcut, mincost pruning, run-encoded sublen cache / LMC) with
// DUAL cost models — integer Huffman lengths and Shannon entropy costs —
// sharing ONE exact pass (the LMC is cost-independent), best by emitted size,
// + greedy row-boundary block splitting with per-segment Huffman tables.
// Falls back to the pure-JS v2 optimal-parse DP if WASM is unavailable.
// Deterministic (fixed-seed RNG for the convergence-escape randomization),
// no timestamps, no I/O beyond MAKEFUN_INPUT_DIR / MAKEFUN_OUTPUT_DIR.
// Node 22+, plain JS + WebAssembly. Techniques from zopfli (Apache 2.0) as
// algorithms, reimplemented (entropy cost model + randomized convergence
// escape, per zopfli squeeze.c lz77_optimal).
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
import { inflateSync, deflateSync, constants } from 'node:zlib';

// ---------- WASM optimal-parse DP (AssemblyScript core) ----------
const WASM_B64 = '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';
let wasm = null;
function wasmInit() {
  if (wasm !== null) return wasm;
  try {
    const bytes = Buffer.from(WASM_B64, 'base64');
    const mod = new WebAssembly.Module(bytes);
    const inst = new WebAssembly.Instance(mod, { env: { abort() { throw new Error('wasm abort'); }, now: () => performance.now() } });
    const w = inst.exports;
    const MAXN = 3700000;
    w.begin();
    const dataPtr = w.alloc(MAXN);
    const litCostPtr = w.alloc(288 * 8);
    const distCostPtr = w.alloc(30 * 8);
    const outLitPtr = w.alloc(MAXN);
    const outDistPtr = w.alloc(MAXN * 2);
    const outLenPtr = w.alloc(MAXN * 2);
    if (dataPtr < 0 || litCostPtr < 0 || outLenPtr < 0) return null;
    wasm = { w, dataPtr, litCostPtr, distCostPtr, outLitPtr, outDistPtr, outLenPtr, MAXN };
    return wasm;
  } catch (e) { return null; }
}
// Run one DP pass. mode 0 = exact (walk chains, build LMC), 1 = cached (reuse LMC).
// litCost/distCost are Float64Array(288)/Float64Array(30). Returns tokens or null.
function wasmDP(data, ll, dd, chain, mode, goodLen, start = 0, flags = 0, end = data.length) {
  const g = wasm;
  const n = end;
  if (n > g.MAXN || n <= 0 || start < 0 || start >= n) return null;
  let buf = g.w.memory.buffer;
  new Uint8Array(buf, g.dataPtr, n).set(data.subarray(0, n));
  new Float64Array(buf, g.litCostPtr, 288).set(ll);
  new Float64Array(buf, g.distCostPtr, 30).set(dd);
  const ntok = g.w.dp(g.dataPtr, n, g.litCostPtr, g.distCostPtr, chain, 15, goodLen || 0, mode, g.outLitPtr, g.outDistPtr, g.outLenPtr, start, flags);
  if (ntok < 0) return null;
  buf = g.w.memory.buffer;
  return {
    lit: [...new Uint8Array(buf, g.outLitPtr, ntok)],
    dist: [...new Uint16Array(buf, g.outDistPtr, ntok)],
    len: [...new Uint16Array(buf, g.outLenPtr, ntok)],
  };
}
// v5d: select the WASM DP matches loop per image (core3 setBP). 0 = all-k
// (byte-exact), 1 = breakpoint (faster, loses bytes). Called in encodeImage
// before the exact pass; the flag is global in the WASM so all passes for
// that image (exact/cached/windowed) share it. Images are processed
// sequentially, so setting it per image is correct.
function wasmSetBP(v) {
  if (wasm !== null && typeof wasm.w.setBP === 'function') wasm.w.setBP(v);
}
// ent.mjs — zopfli-style entropy cost model + deterministic randomization escape.
// Cost model = Shannon entropy -log2(p) per symbol (f64), NOT integer Huffman
// lengths. This is the difference that lets zopfli's iterations keep gaining
// (~10% in passes 2..15) where integer-length costs saturate after ~3 passes.
const LOG2 = Math.log(2);
const log2 = (x) => Math.log(x) / LOG2;

// freqs: {lf: Uint32Array(288) or array, df: Uint32Array(30) or array}.
// Returns {ll: Float64Array(288), dd: Float64Array(30)} entropy costs.
// Mirrors zopfli SymbolStats::calculate_entropy + get_statistics (litlens[256]=1).
function entropyCosts(lf, df) {
  const ll = new Float64Array(288);
  const dd = new Float64Array(30);
  let sumL = 0, sumD = 0;
  for (let i = 0; i < 288; i++) sumL += lf[i];
  for (let i = 0; i < 30; i++) sumD += df[i];
  const logL = log2(sumL === 0 ? 288 : sumL);
  const logD = log2(sumD === 0 ? 30 : sumD);
  for (let i = 0; i < 288; i++) {
    ll[i] = lf[i] === 0 ? logL : logL - log2(lf[i]);
    if (ll[i] < 0 && ll[i] > -1e-5) ll[i] = 0;
  }
  for (let i = 0; i < 30; i++) {
    dd[i] = df[i] === 0 ? logD : logD - log2(df[i]);
    if (dd[i] < 0 && dd[i] > -1e-5) dd[i] = 0;
  }
  return { ll, dd };
}

// Deterministic Marsaglia MWC RNG (zopfli RanState, seed m_w=1, m_z=2).
function makeRng() {
  let mw = 1, mz = 2;
  return function rand() {
    mz = (36969 * (mz & 65535) + (mz >>> 16)) >>> 0;
    mw = (18000 * (mw & 65535) + (mw >>> 16)) >>> 0;
    return (((mz << 16) >>> 0) + mw) >>> 0;
  };
}

// zopfli SymbolStats::randomize_stat_freqs: for each i, with prob 1/3,
// freqs[i] = freqs[rand() % n]. Operates in place on a copy. litlens[256]=1 after.
function randomizeFreqs(lf, df, rand) {
  const rl = (arr) => {
    const n = arr.length;
    for (let i = 0; i < n; i++) {
      if (((rand() >>> 4) % 3) === 0) arr[i] = arr[rand() % n];
    }
  };
  rl(lf); rl(df);
  lf[256] = 1;
}

// Blend stats: result = stats*1.0 + last*0.5 (zopfli add_weighed_stat_freqs).
function blendFreqs(cur, last) {
  const out = new Uint32Array(cur.length);
  for (let i = 0; i < cur.length; i++) out[i] = Math.floor(cur[i] * 1.0 + last[i] * 0.5);
  return out;
}
// Experiment lib: v1-equivalent PNG logic (decode, colour forms, filters) +
// hand-written lazy DEFLATE. Rebuilt fresh 27 Nov after /tmp was wiped by a
// service restart; logic re-derived from the kit's scale.mjs/png.mjs spec and
// the v1 verify doc (score 703,947). NOT the entry file.

const WIDTH = 1280, HEIGHT = 720;

// ---------- CRC32 / Adler32 / PNG chunks ----------
const CRC_T = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();
function crc32(bytes, start = 0, end = bytes.length) {
  let c = -1;
  for (let i = start; i < end; i++) c = CRC_T[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}
function adler32(bytes) {
  let a = 1, b = 0;
  for (let i = 0; i < bytes.length;) {
    const end = Math.min(bytes.length, i + 5552);
    for (; i < end; i++) { a += bytes[i]; b += a; }
    a %= 65521; b %= 65521;
  }
  return ((b << 16) | a) >>> 0;
}
const ascii = (s) => Uint8Array.from(s, (ch) => ch.charCodeAt(0));
function pngOf(chunks) {
  let size = 8;
  for (const [, d] of chunks) size += 12 + d.length;
  const out = new Uint8Array(size);
  const v = new DataView(out.buffer);
  out.set([137, 80, 78, 71, 13, 10, 26, 10], 0);
  let at = 8;
  for (const [type, data] of chunks) {
    v.setUint32(at, data.length);
    out.set(ascii(type), at + 4);
    out.set(data, at + 8);
    v.setUint32(at + 8 + data.length, crc32(out, at + 4, at + 8 + data.length));
    at += 12 + data.length;
  }
  return out;
}
function ihdrOf(width, height, colourType) {
  const d = new Uint8Array(13);
  new DataView(d.buffer).setUint32(0, width);
  new DataView(d.buffer).setUint32(4, height);
  d[8] = 8; d[9] = colourType;
  return d;
}

// ---------- PNG decode -> RGBA ----------
function decodePng(bytes) {
  if (bytes.length < 8 || bytes[0] !== 137) throw new Error('bad signature');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 8, header = null, palette = null, trns = null;
  const idat = [];
  let ended = false;
  while (at < bytes.length) {
    if (ended) throw new Error('bytes after IEND');
    const len = view.getUint32(at);
    const type = String.fromCharCode(bytes[at + 4], bytes[at + 5], bytes[at + 6], bytes[at + 7]);
    if (crc32(bytes, at + 4, at + 8 + len) !== view.getUint32(at + 8 + len)) throw new Error('CRC fail ' + type);
    const data = bytes.subarray(at + 8, at + 8 + len);
    at += 12 + len;
    if (type === 'IHDR') {
      header = { width: view.getUint32(8 + 0), height: 0, colourType: data[9] };
      const dv = new DataView(data.buffer, data.byteOffset, 13);
      header = { width: dv.getUint32(0), height: dv.getUint32(4), colourType: data[9] };
    } else if (type === 'PLTE') palette = data;
    else if (type === 'tRNS') trns = data;
    else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') ended = true;
    else throw new Error('chunk ' + type);
  }
  const { width, height, colourType } = header;
  const CH = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
  const bpp = CH[colourType];
  const stride = width * bpp;
  const raw = inflateSync(idat.length === 1 ? idat[0] : Buffer.concat(idat));
  const samples = new Uint8Array(height * stride);
  const paeth = (a, b, c) => {
    const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
    if (pa <= pb && pa <= pc) return a;
    return pb <= pc ? b : c;
  };
  for (let y = 0; y < height; y++) {
    const ft = raw[y * (stride + 1)];
    const src = y * (stride + 1) + 1, o = y * stride, p = o - stride;
    if (ft === 0) samples.set(raw.subarray(src, src + stride), o);
    else if (ft === 1) for (let i = 0; i < stride; i++) samples[o + i] = raw[src + i] + (i >= bpp ? samples[o + i - bpp] : 0);
    else if (ft === 2) for (let i = 0; i < stride; i++) samples[o + i] = raw[src + i] + (y > 0 ? samples[p + i] : 0);
    else if (ft === 3) for (let i = 0; i < stride; i++) samples[o + i] = raw[src + i] + (((i >= bpp ? samples[o + i - bpp] : 0) + (y > 0 ? samples[p + i] : 0)) >> 1);
    else for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? samples[o + i - bpp] : 0;
      const b = y > 0 ? samples[p + i] : 0;
      const c = y > 0 && i >= bpp ? samples[p + i - bpp] : 0;
      samples[o + i] = raw[src + i] + paeth(a, b, c);
    }
  }
  const n = width * height, rgba = new Uint8Array(n * 4);
  if (colourType === 6) rgba.set(samples);
  else if (colourType === 2) {
    const key = trns === null ? -1 : (trns[1] << 16) | (trns[3] << 8) | trns[5];
    for (let i = 0, s = 0, d = 0; i < n; i++, s += 3, d += 4) {
      rgba[d] = samples[s]; rgba[d + 1] = samples[s + 1]; rgba[d + 2] = samples[s + 2];
      rgba[d + 3] = ((samples[s] << 16) | (samples[s + 1] << 8) | samples[s + 2]) === key ? 0 : 255;
    }
  } else if (colourType === 0) {
    const key = trns === null ? -1 : trns[1];
    for (let i = 0, d = 0; i < n; i++, d += 4) {
      const g = samples[i];
      rgba[d] = rgba[d + 1] = rgba[d + 2] = g;
      rgba[d + 3] = g === key ? 0 : 255;
    }
  } else if (colourType === 4) {
    for (let i = 0, s = 0, d = 0; i < n; i++, s += 2, d += 4) {
      rgba[d] = rgba[d + 1] = rgba[d + 2] = samples[s];
      rgba[d + 3] = samples[s + 1];
    }
  } else {
    const entries = palette.length / 3;
    const lut = new Uint8Array(entries * 4);
    for (let e = 0; e < entries; e++) {
      lut[e * 4] = palette[e * 3]; lut[e * 4 + 1] = palette[e * 3 + 1]; lut[e * 4 + 2] = palette[e * 3 + 2];
      lut[e * 4 + 3] = trns !== null && e < trns.length ? trns[e] : 255;
    }
    for (let i = 0, d = 0; i < n; i++, d += 4) {
      const e = samples[i];
      rgba[d] = lut[e * 4]; rgba[d + 1] = lut[e * 4 + 1]; rgba[d + 2] = lut[e * 4 + 2]; rgba[d + 3] = lut[e * 4 + 3];
    }
  }
  return { rgba };
}

// ---------- PNG filters ----------
function paethPredictor(a, b, c) {
  const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  return pb <= pc ? b : c;
}
function filterRow(type, cur, prev, bpp, out) {
  const n = cur.length;
  if (type === 0) out.set(cur);
  else if (type === 1) for (let i = 0; i < n; i++) out[i] = cur[i] - (i >= bpp ? cur[i - bpp] : 0);
  else if (type === 2) for (let i = 0; i < n; i++) out[i] = cur[i] - (prev === null ? 0 : prev[i]);
  else if (type === 3) for (let i = 0; i < n; i++) out[i] = cur[i] - (((i >= bpp ? cur[i - bpp] : 0) + (prev === null ? 0 : prev[i])) >> 1);
  else for (let i = 0; i < n; i++) {
    const a = i >= bpp ? cur[i - bpp] : 0;
    const b = prev === null ? 0 : prev[i];
    const c = prev !== null && i >= bpp ? prev[i - bpp] : 0;
    out[i] = cur[i] - paethPredictor(a, b, c);
  }
}
function signedSum(row) {
  let s = 0;
  for (let i = 0; i < row.length; i++) { const v = row[i]; s += v < 128 ? v : 256 - v; }
  return s;
}

// ---------- Colour forms ----------
function wordsOf(rgba) {
  const at = rgba.byteOffset % 4 === 0 ? rgba : rgba.slice();
  return new Uint32Array(at.buffer, at.byteOffset, at.length >>> 2);
}
function analyse(rgba) {
  const n = rgba.length >>> 2;
  const u32 = wordsOf(rgba);
  let opaque = true, grey = true;
  const counts = new Map();
  let many = false;
  for (let i = 0, d = 0; i < n; i++, d += 4) {
    if (rgba[d + 3] !== 255) opaque = false;
    if (rgba[d] !== rgba[d + 1] || rgba[d] !== rgba[d + 2]) grey = false;
    if (!many) {
      const c = u32[i], k = counts.get(c);
      if (k === undefined) {
        if (counts.size === 256) many = true;
        else counts.set(c, 1);
      } else counts.set(c, k + 1);
    }
  }
  const colours = many ? null : [...counts.keys()].map((c) => {
    const b = new Uint8Array(Uint32Array.of(c).buffer);
    return { rgba: [b[0], b[1], b[2], b[3]], word: c, count: counts.get(c) };
  });
  return { opaque, grey, colours };
}
function transparentKey(rgba, grey) {
  let key = -1;
  for (let d = 0; d < rgba.length; d += 4) {
    const a = rgba[d + 3];
    if (a === 255) continue;
    if (a !== 0) return null;
    const v = grey ? rgba[d] : (rgba[d] << 16) | (rgba[d + 1] << 8) | rgba[d + 2];
    if (key === -1) key = v;
    else if (key !== v) return null;
  }
  if (key === -1) return null;
  for (let d = 0; d < rgba.length; d += 4) {
    if (rgba[d + 3] !== 255) continue;
    const v = grey ? rgba[d] : (rgba[d] << 16) | (rgba[d + 1] << 8) | rgba[d + 2];
    if (v === key) return null;
  }
  return key;
}
function samplesOf(rgba, ct) {
  const n = rgba.length >>> 2;
  if (ct === 6) return rgba;
  const ch = ct === 0 ? 1 : ct === 4 ? 2 : 3;
  const out = new Uint8Array(n * ch);
  for (let i = 0, d = 0, s = 0; i < n; i++, d += 4, s += ch) {
    if (ct === 0) out[s] = rgba[d];
    else if (ct === 4) { out[s] = rgba[d]; out[s + 1] = rgba[d + 3]; }
    else { out[s] = rgba[d]; out[s + 1] = rgba[d + 1]; out[s + 2] = rgba[d + 2]; }
  }
  return out;
}
function paletteOrder(colours, order) {
  const lum = (c) => 299 * c.rgba[0] + 587 * c.rgba[1] + 114 * c.rgba[2];
  return [...colours].sort((x, y) => {
    const ta = x.rgba[3] === 255 ? 1 : 0, tb = y.rgba[3] === 255 ? 1 : 0;
    if (ta !== tb) return ta - tb;
    if (ta === 0 && x.rgba[3] !== y.rgba[3]) return x.rgba[3] - y.rgba[3];
    if (order === 'luminance') return lum(x) - lum(y) || x.word - y.word;
    return y.count - x.count || x.word - y.word;
  });
}
function paletteForm(rgba, colours, order) {
  const entries = paletteOrder(colours, order);
  const index = new Map(entries.map((c, i) => [c.word, i]));
  const plte = new Uint8Array(entries.length * 3);
  let transparent = 0;
  entries.forEach((c, i) => {
    plte[i * 3] = c.rgba[0]; plte[i * 3 + 1] = c.rgba[1]; plte[i * 3 + 2] = c.rgba[2];
    if (c.rgba[3] !== 255) transparent = i + 1;
  });
  const trns = transparent === 0 ? null : Uint8Array.from(entries.slice(0, transparent), (c) => c.rgba[3]);
  const n = rgba.length >>> 2, u32 = wordsOf(rgba);
  const indices = new Uint8Array(n);
  for (let i = 0; i < n; i++) indices[i] = index.get(u32[i]);
  return { plte, trns, indices };
}
const FILTERS = Object.freeze({
  palette: Object.freeze([0]),
  paletteByLuminance: Object.freeze([0]), // v5: palette minsum/brute never win (practice: lose by 466-1266 B); saves ~1.4 s screening
  channels: Object.freeze([0, 1, 2, 4, 'brute']), // v5: minsum never wins; pairs wins i006 by 85 B only; saves ~1.7 s
});
function formsOf(rgba) {
  const { opaque, grey, colours } = analyse(rgba);
  const forms = [];
  if (colours !== null) {
    for (const [order, filters] of [['count', FILTERS.palette], ['luminance', FILTERS.paletteByLuminance]]) {
      const p = paletteForm(rgba, colours, order);
      forms.push({ colourType: 3, bpp: 1, samples: p.indices, plte: p.plte, trns: p.trns, filters });
    }
    if (!grey) return forms;
  }
  const key = opaque ? null : transparentKey(rgba, grey);
  let ct, trns = null;
  if (grey) {
    ct = opaque || key !== null ? 0 : 4;
    if (key !== null) trns = Uint8Array.of(0, key);
  } else {
    ct = opaque || key !== null ? 2 : 6;
    if (key !== null) trns = Uint8Array.of(0, key >>> 16, 0, (key >>> 8) & 0xff, 0, key & 0xff);
  }
  const bpp = { 0: 1, 2: 3, 4: 2, 6: 4 }[ct];
  forms.push({ colourType: ct, bpp, samples: samplesOf(rgba, ct), plte: null, trns, filters: FILTERS.channels });
  return forms;
}
const chunkOverhead = (form) =>
  (form.plte === null ? 0 : 12 + form.plte.length) + (form.trns === null ? 0 : 12 + form.trns.length);

// ---------- Per-row filter choice ----------
const BRUTE_CONTEXT = 32768, BRUTE_LEVEL = 4;
function pairsOf(row, seen, stamp) {
  let n = 0;
  for (let i = 1; i < row.length; i++) {
    const pair = (row[i - 1] << 8) | row[i];
    if (seen[pair] !== stamp) { seen[pair] = stamp; n++; }
  }
  return n;
}
function filtered(samples, width, height, bpp, choice, raw = new Uint8Array(height * (width * bpp + 1))) {
  const stride = width * bpp;
  const trial = Array.from({ length: 5 }, (_, t) => {
    const row = new Uint8Array(stride + 1);
    row[0] = t;
    return row;
  });
  const seen = new Uint32Array(65536);
  let stamp = 0;
  for (let y = 0; y < height; y++) {
    const cur = samples.subarray(y * stride, (y + 1) * stride);
    const prev = y === 0 ? null : samples.subarray((y - 1) * stride, y * stride);
    const at = y * (stride + 1);
    if (typeof choice === 'number') {
      raw[at] = choice;
      filterRow(choice, cur, prev, bpp, raw.subarray(at + 1, at + 1 + stride));
      continue;
    }
    const before = raw.subarray(Math.max(0, at - BRUTE_CONTEXT), at);
    let type = 0, best = Infinity;
    if (choice === 'brute2') {
      const pc = [];
      for (let t = 0; t < 5; t++) { filterRow(t, cur, prev, bpp, trial[t].subarray(1)); pc.push([pairsOf(trial[t].subarray(1), seen, ++stamp), t]); }
      pc.sort((a, b) => a[0] - b[0]);
      for (let k = 0; k < 2; k++) {
        const t = pc[k][1];
        const cost = deflateSync(trial[t], before.length === 0 ? { level: BRUTE_LEVEL, memLevel: 9 } : { level: BRUTE_LEVEL, memLevel: 9, dictionary: before }).length;
        if (cost < best) { best = cost; type = t; }
      }
    } else for (let t = 0; t < 5; t++) {
      filterRow(t, cur, prev, bpp, trial[t].subarray(1));
      let cost;
      if (choice === 'minsum') cost = signedSum(trial[t].subarray(1));
      else if (choice === 'pairs') cost = pairsOf(trial[t].subarray(1), seen, ++stamp);
      else cost = deflateSync(trial[t], before.length === 0 ? { level: BRUTE_LEVEL, memLevel: 9 } : { level: BRUTE_LEVEL, memLevel: 9, dictionary: before }).length;
      if (cost < best) { best = cost; type = t; }
    }
    raw.set(trial[type], at);
  }
  return raw;
}
const SCREEN = Object.freeze({ level: 6, memLevel: 8, strategy: constants.Z_DEFAULT_STRATEGY });
// Winning filtered data + form for an image (screened by zlib-6 + chunk overhead).
function winningData(rgba) {
  const forms = formsOf(rgba);
  let best = null, spare = null;
  for (const form of forms) {
    const size = HEIGHT * (WIDTH * form.bpp + 1);
    const chunks = chunkOverhead(form);
    for (const choice of form.filters) {
      const effChoice = choice === 'brute' && form.colourType === 6 ? 'brute2' : choice; // v5: alpha brute via pairs shortlist
      const data = filtered(form.samples, WIDTH, HEIGHT, form.bpp, effChoice, spare !== null && spare.length === size ? spare : new Uint8Array(size));
      spare = null;
      const zlib = deflateSync(data, SCREEN);
      const bytes = zlib.length + chunks;
      if (best === null || bytes < best.bytes) {
        if (best !== null) spare = best.data;
        best = { form, choice, data, bytes };
      } else spare = data;
    }
  }
  return best;
}

// ---------- DEFLATE (hand-written, lazy parse + dynamic Huffman) ----------
const LEN_BASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
const LEN_EXTRA = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DIST_BASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
const DIST_EXTRA = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
function lenSym(len) {
  let lo = 0, hi = 28;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (LEN_BASE[mid] <= len) lo = mid; else hi = mid - 1; }
  return 257 + lo;
}
function distSym(dist) {
  let lo = 0, hi = 29;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (DIST_BASE[mid] <= dist) lo = mid; else hi = mid - 1; }
  return lo;
}
// Huffman code lengths from frequencies (two-queue tree; balanced-ordered
// fallback when the tree is deeper than maxBits; Kraft fixed to exactly
// 2^maxBits so inflate never sees an incomplete code). needComplete adds a
// dummy second symbol when only one symbol is present.
// Length-limited Huffman via package-merge (Katajainen-Moffat-Turpin):
// L lists; each level packages adjacent pairs of the previous list and
// merges them with the original singletons, keeping the smallest 2n-2.
// A symbol's code length = the number of packages in the final list that
// contain it. Optimal among codes with length <= maxBits.
function packageMergeLengths(freqs, syms, maxBits) {
  const n = syms.length;
  const lens = new Uint8Array(freqs.length);
  if (n === 1) { lens[syms[0]] = 1; return lens; }
  if (n === 2) { lens[syms[0]] = 1; lens[syms[1]] = 1; return lens; }
  let seq = 0;
  const mk = (w, symsArr) => ({ w, syms: symsArr, id: seq++ });
  const byWeight = (a, b) => (a.w - b.w) || (a.id - b.id);
  const singletons = [...syms].sort((a, b) => freqs[a] - freqs[b] || a - b)
    .map((s) => mk(freqs[s], [s]));
  const keep = 2 * n - 2;
  let list = singletons;
  for (let level = 1; level < maxBits; level++) {
    const packaged = [];
    for (let i = 0; i + 1 < list.length; i += 2) {
      packaged.push(mk(list[i].w + list[i + 1].w, list[i].syms.concat(list[i + 1].syms)));
    }
    // Merge packaged + singletons (both sorted by weight), keep smallest.
    const merged = [];
    let a = 0, b = 0;
    while (merged.length < keep && (a < packaged.length || b < singletons.length)) {
      if (b >= singletons.length || (a < packaged.length && byWeight(packaged[a], singletons[b]) <= 0)) merged.push(packaged[a++]);
      else merged.push(singletons[b++]);
    }
    list = merged;
    if (list.length < 2) break;
  }
  for (const pkg of list) for (const s of pkg.syms) lens[s]++;
  // Safety: every symbol must have a length; missing ones get maxBits.
  for (const s of syms) if (lens[s] === 0) lens[s] = maxBits;
  return lens;
}
function huffLens(freqs, maxBits, needComplete = false) {
  const n = freqs.length;
  const lens = new Uint8Array(n);
  const syms = [];
  for (let i = 0; i < n; i++) if (freqs[i] > 0) syms.push(i);
  if (syms.length === 0) return lens;
  if (syms.length === 1 && needComplete) {
    for (let i = 0; i < n; i++) if (freqs[i] === 0) { syms.push(i); break; }
  }
  if (syms.length === 1) { lens[syms[0]] = 1; return lens; }
  // Two-queue Huffman tree over (freq, symbol), leaves in freq order.
  const order = [...syms].sort((a, b) => freqs[a] - freqs[b] || a - b);
  const leaves = order.map((s) => ({ f: freqs[s], s, left: null, right: null }));
  const q1 = [...leaves];
  const q2 = [];
  let i1 = 0, i2 = 0;
  const take = () => {
    const a = i1 < q1.length ? q1[i1] : null;
    const b = i2 < q2.length ? q2[i2] : null;
    if (a !== null && (b === null || a.f <= b.f)) { i1++; return a; }
    i2++; return b;
  };
  let root = null;
  while (true) {
    const a = take(), b = take();
    if (b === null) { root = a; break; }
    q2.push({ f: a.f + b.f, s: -1, left: a, right: b });
  }
  const depth = (node, d) => {
    if (node.s >= 0) { lens[node.s] = d; return; }
    depth(node.left, d + 1);
    depth(node.right, d + 1);
  };
  depth(root, 0);
  let maxLen = 0;
  for (const s of syms) if (lens[s] > maxLen) maxLen = lens[s];
  if (maxLen > maxBits) {
    // Optimal length-limited code (package-merge), not a balanced tree.
    const pm = packageMergeLengths(freqs, syms, maxBits);
    for (const s of syms) lens[s] = pm[s];
  }
  // Kraft: sum 2^(maxBits-len) must equal 2^maxBits exactly.
  const kraft = () => {
    let k = 0;
    for (const s of syms) k += 1 << (maxBits - lens[s]);
    return k;
  };
  const target = 1 << maxBits;
  let guard = 0;
  while (kraft() > target && guard++ < 10000) {
    // Lengthen a longest code that is still below maxBits.
    let worst = -1;
    for (const s of syms) if (lens[s] < maxBits && (worst < 0 || lens[s] > lens[worst])) worst = s;
    if (worst < 0) break;
    lens[worst]++;
  }
  guard = 0;
  while (kraft() < target && guard++ < 10000) {
    // Shorten a longest code (never below 1).
    let worst = -1;
    for (const s of syms) if (lens[s] > 1 && (worst < 0 || lens[s] > lens[worst])) worst = s;
    if (worst < 0) break;
    lens[worst]--;
  }
  return lens;
}
function codesFromLens(lens) {
  const maxBits = Math.max(...lens, 1);
  const blCount = new Uint16Array(maxBits + 1);
  for (const l of lens) if (l > 0) blCount[l]++;
  const nextCode = new Uint16Array(maxBits + 2);
  let code = 0;
  for (let b = 1; b <= maxBits; b++) { code = (code + blCount[b - 1]) << 1; nextCode[b] = code; }
  const codes = new Uint16Array(lens.length);
  for (let s = 0; s < lens.length; s++) {
    const l = lens[s];
    if (l > 0) codes[s] = nextCode[l]++;
  }
  return codes;
}
// Fixed Huffman code lengths (RFC 1951) and the explicit fixed codes
// (literals 280-287 take codes 0xC0-0xC7, NOT the canonical-in-order values).
const FIXED_LIT_LEN = (() => {
  const l = new Uint8Array(288);
  for (let i = 0; i < 144; i++) l[i] = 8;
  for (let i = 144; i < 256; i++) l[i] = 9;
  for (let i = 256; i < 280; i++) l[i] = 7;
  for (let i = 280; i < 288; i++) l[i] = 8;
  return l;
})();
const FIXED_DIST_LEN = new Uint8Array(30).fill(5);
const FIXED_LIT_CODE = (() => {
  const codes = codesFromLens(FIXED_LIT_LEN);
  // Override 280-287 with the true fixed codes 0xC0..0xC7.
  for (let i = 280; i < 288; i++) codes[i] = 0xc0 + (i - 280);
  return codes;
})();
const FIXED_DIST_CODE = codesFromLens(FIXED_DIST_LEN);

class BitWriter {
  constructor() { this.bytes = []; this.acc = 0; this.nbits = 0; }
  writeRaw(val, n) {
    this.acc |= (val & ((1 << n) - 1)) << this.nbits;
    this.nbits += n;
    while (this.nbits >= 8) { this.bytes.push(this.acc & 0xff); this.acc >>>= 8; this.nbits -= 8; }
  }
  writeBits(code, len) { this.writeRaw(code, len); }
  writeCode(code, len) {
    // DEFLATE writes Huffman codes MSB-first within the bit stream.
    let rev = 0;
    for (let i = 0; i < len; i++) { rev = (rev << 1) | ((code >> i) & 1); }
    this.writeRaw(rev, len);
  }
  finish() {
    if (this.nbits > 0) this.bytes.push(this.acc & 0xff);
    return new Uint8Array(this.bytes);
  }
}

// Lazy LZ77 parse: tokens as parallel arrays {lit[], dist[], len[]}
// (len==1 => literal lit[i]; else match of length len[i] at dist[i]).
// litLens/distLens are code lengths (or null => fixed costs) for the lazy
// decision; chainLimit bounds the hash-chain walk.
function parseLZ(data, litLens, distLens, chainLimit) {
  const n = data.length;
  const lit = [], dist = [], len = [];
  if (n === 0) return { lit, dist, len };
  const litCost = litLens ?? FIXED_LIT_LEN;
  const distCost = distLens ?? FIXED_DIST_LEN;
  const litCostOf = (b) => litCost[b];
  const matchCostOf = (l, d) => {
    const ls = lenSym(l);
    return litCost[ls] + LEN_EXTRA[ls - 257] + distCost[distSym(d)] + DIST_EXTRA[distSym(d)];
  };
  const HEAD = new Int32Array(32768).fill(-1);
  const prev = new Int32Array(n).fill(-1);
  const hashAt = (p) => ((data[p] << 10) ^ (data[p + 1] << 5) ^ data[p + 2]) & 0x7fff;
  const insert = (p) => {
    if (p + 2 >= n) return;
    const h = hashAt(p);
    prev[p] = HEAD[h];
    HEAD[h] = p;
  };
  const longestAt = (p) => {
    if (p + 2 >= n) return { len: 0, dist: 0 };
    const limit = Math.min(258, n - p);
    let bestLen = 0, bestDist = 0;
    let cand = HEAD[hashAt(p)];
    if (cand === p) cand = prev[cand]; // head holds p itself (dist 0) — skip it
    let count = 0;
    while (cand >= 0 && count < chainLimit) {
      const d = p - cand;
      if (d > 32768) break;
      if (bestLen > 0 && data[cand + bestLen] !== data[p + bestLen]) { cand = prev[cand]; count++; continue; }
      let l = 0;
      while (l < limit && data[cand + l] === data[p + l]) l++;
      if (l > bestLen) { bestLen = l; bestDist = d; if (l >= limit) break; }
      cand = prev[cand];
      count++;
    }
    return { len: bestLen, dist: bestDist };
  };
  let pos = 0;
  insert(0);
  while (pos < n) {
    const m1 = longestAt(pos);
    if (m1.len >= 3) {
      const m2 = pos + 1 < n ? longestAt(pos + 1) : { len: 0, dist: 0 };
      const cMatch = matchCostOf(m1.len, m1.dist);
      const cLit = litCostOf(data[pos]);
      if (m2.len > m1.len && matchCostOf(m2.len, m2.dist) + cLit < cMatch + litCostOf(data[pos + 1])) {
        lit.push(data[pos]); dist.push(0); len.push(1);
        pos++;
        insert(pos);
        continue;
      }
      lit.push(0); dist.push(m1.dist); len.push(m1.len);
      for (let k = 1; k < m1.len; k++) insert(pos + k);
      pos += m1.len;
      if (pos < n) insert(pos);
    } else {
      lit.push(data[pos]); dist.push(0); len.push(1);
      pos++;
      if (pos < n) insert(pos);
    }
  }
  return { lit, dist, len };
}
function freqsOf(parsed) {
  const lf = new Uint32Array(288), df = new Uint32Array(30);
  for (let i = 0; i < parsed.len.length; i++) {
    if (parsed.len[i] === 1) lf[parsed.lit[i]]++;
    else {
      const ls = lenSym(parsed.len[i]);
      lf[ls]++;
      df[distSym(parsed.dist[i])]++;
    }
  }
  lf[256]++;
  return { lf, df };
}
const CL_ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
function emitDynamic(w, parsed, litLens, distLens, bfinal) {
  let nLit = 288;
  while (nLit > 257 && litLens[nLit - 1] === 0) nLit--;
  let nDist = 30;
  while (nDist > 1 && distLens[nDist - 1] === 0) nDist--;
  const all = new Uint8Array(nLit + nDist);
  all.set(litLens.subarray(0, nLit), 0);
  all.set(distLens.subarray(0, nDist), nLit);
  const clFreq = new Uint32Array(19);
  const seq = [];
  for (let i = 0; i < all.length;) {
    const v = all[i];
    let run = 1;
    while (i + run < all.length && all[i + run] === v) run++;
    if (v === 0) {
      let left = run;
      while (left >= 11) { const take = Math.min(left, 138); seq.push([18, take]); clFreq[18]++; left -= take; }
      if (left >= 3) { seq.push([17, left]); clFreq[17]++; left = 0; }
      while (left > 0) { seq.push([0, 1]); clFreq[0]++; left--; }
    } else {
      seq.push([v, 1]); clFreq[v]++;
      let left = run - 1;
      while (left >= 3) { const take = Math.min(left, 6); seq.push([16, take]); clFreq[16]++; left -= take; }
      while (left > 0) { seq.push([v, 1]); clFreq[v]++; left--; }
    }
    i += run;
  }
  const clLens = huffLens(clFreq, 7, true);
  const clCodes = codesFromLens(clLens);
  let nCl = 19;
  while (nCl > 4 && clLens[CL_ORDER[nCl - 1]] === 0) nCl--;
  const litCodes = codesFromLens(litLens), distCodes = codesFromLens(distLens);
  w.writeRaw(bfinal, 1);
  w.writeRaw(2, 2);
  w.writeRaw(nLit - 257, 5);
  w.writeRaw(nDist - 1, 5);
  w.writeRaw(nCl - 4, 4);
  for (let i = 0; i < nCl; i++) w.writeRaw(clLens[CL_ORDER[i]], 3);
  const emitSym = (sym, extra, extraBits) => {
    w.writeCode(clCodes[sym], clLens[sym]);
    if (extraBits > 0) w.writeRaw(extra, extraBits);
  };
  for (const [sym, rep] of seq) {
    if (sym === 18) emitSym(18, rep - 11, 7);
    else if (sym === 17) emitSym(17, rep - 3, 3);
    else if (sym === 16) emitSym(16, rep - 3, 2);
    else emitSym(sym, 0, 0);
  }
  for (let i = 0; i < parsed.len.length; i++) {
    if (parsed.len[i] === 1) {
      const b = parsed.lit[i];
      w.writeCode(litCodes[b], litLens[b]);
    } else {
      const ls = lenSym(parsed.len[i]);
      w.writeCode(litCodes[ls], litLens[ls]);
      const eb = LEN_EXTRA[ls - 257];
      if (eb > 0) w.writeRaw(parsed.len[i] - LEN_BASE[ls - 257], eb);
      const ds = distSym(parsed.dist[i]);
      w.writeCode(distCodes[ds], distLens[ds]);
      const ed = DIST_EXTRA[ds];
      if (ed > 0) w.writeRaw(parsed.dist[i] - DIST_BASE[ds], ed);
    }
  }
  w.writeCode(litCodes[256], litLens[256]);
}
function emitFixed(w, parsed, bfinal) {
  w.writeRaw(bfinal, 1);
  w.writeRaw(1, 2);
  for (let i = 0; i < parsed.len.length; i++) {
    if (parsed.len[i] === 1) {
      const b = parsed.lit[i];
      w.writeCode(FIXED_LIT_CODE[b], FIXED_LIT_LEN[b]);
    } else {
      const ls = lenSym(parsed.len[i]);
      w.writeCode(FIXED_LIT_CODE[ls], FIXED_LIT_LEN[ls]);
      const eb = LEN_EXTRA[ls - 257];
      if (eb > 0) w.writeRaw(parsed.len[i] - LEN_BASE[ls - 257], eb);
      const ds = distSym(parsed.dist[i]);
      w.writeCode(FIXED_DIST_CODE[ds], FIXED_DIST_LEN[ds]);
      const ed = DIST_EXTRA[ds];
      if (ed > 0) w.writeRaw(parsed.dist[i] - DIST_BASE[ds], ed);
    }
  }
  w.writeCode(FIXED_LIT_CODE[256], FIXED_LIT_LEN[256]);
}
function emitBlock(w, parsed, litLens, distLens, bfinal) {
  const wd = new BitWriter();
  emitDynamic(wd, parsed, litLens, distLens, bfinal);
  const dyn = wd.finish();
  const wf = new BitWriter();
  emitFixed(wf, parsed, bfinal);
  const fix = wf.finish();
  if (dyn.length <= fix.length) emitDynamic(w, parsed, litLens, distLens, bfinal);
  else emitFixed(w, parsed, bfinal);
}
// Best raw-DEFLATE stream for `data`: lazy parse x2 iterations, dynamic/fixed
// choice, vs zlib level 9 (default + Z_FILTERED); smallest wins.
function bestDeflate(data) {
  const chain = data.length > 2_000_000 ? 1024 : 2048;
  let parsed = parseLZ(data, null, null, chain);
  let { lf, df } = freqsOf(parsed);
  let litLens = huffLens(lf, 15), distLens = huffLens(df, 15);
  parsed = parseLZ(data, litLens, distLens, chain);
  ({ lf, df } = freqsOf(parsed));
  litLens = huffLens(lf, 15); distLens = huffLens(df, 15);
  const w = new BitWriter();
  emitBlock(w, parsed, litLens, distLens, 1);
  let best = w.finish();
  const z9 = deflateSync(data, { level: 9, memLevel: 9 });
  const z9f = deflateSync(data, { level: 9, memLevel: 9, strategy: constants.Z_FILTERED });
  const strip = (z) => new Uint8Array(z.subarray(2, z.length - 4));
  const rawZ = (z) => new Uint8Array(z.buffer, z.byteOffset, z.length);
  for (const cand of [strip(z9), strip(z9f)]) {
    if (cand.length < best.length) best = cand;
  }
  void rawZ;
  return best;
}
function zlibWrap(raw, data) {
  const out = new Uint8Array(raw.length + 6);
  out[0] = 0x78; out[1] = 0x9c;
  out.set(raw, 2);
  new DataView(out.buffer).setUint32(raw.length + 2, adler32(data));
  return out;
}
// Optimal-parse DEFLATE (zopfli-style), rebuilt 27 Nov after /tmp wipe.
// Techniques ported from zopfli's squeeze.c/lz77.c (Apache 2.0) as algorithms,
// reimplemented here in my own code:
//  - hash-chain match finding, chain limit 8192 (ZOPFLI_MAX_CHAIN_HITS)
//  - `same` array: run length of identical bytes, skips redundant extension
//  - long-repetition shortcut: inside a run of >=517 identical bytes, emit
//    (258, dist 1) matches 258 positions at a time, no chain walk
//  - mincost pruning of DP updates (zopfli's GetBestLengths)
//  - longest-match cache across passes: pass 1 walks chains and records
//    (bestLen, bestDist) per position; later passes reuse them (match finding
//    does not depend on Huffman costs), so extra iterations are ~10x cheaper
//  - sublen: for each length, the smallest distance achieving it (first
//    candidate in recency order); DP considers every length 3..bestLen
//  - best emission kept across passes (dynamic vs fixed, smallest wins)

const MAX_MATCH = 258;
const WINDOW = 32768;

function hash3(data, p) {
  return ((data[p] << 10) ^ (data[p + 1] << 5) ^ data[p + 2]) & 0x7fff;
}

// One optimal-parse DP run over data[bs, be).
// litLen/distLen: current Huffman code lengths (cost model).
// cache: {len: Uint16Array, dist: Uint16Array} from a previous exact run
//        (reuse matches, skip chain walks), or null for an exact run.
// Returns {parsed, cacheLen, cacheDist} where parsed = {lit, dist, len}.
function optimalParse(data, bs, be, litLen, distLen, chain, cache, propT = 0, useShortcut = true, hashBits = 15, goodLen = 0) {
  const n = be - bs;
  const costs = new Float64Array(n + 1).fill(Infinity);
  const lenArr = new Uint16Array(n + 1);
  const distArr = new Uint16Array(n + 1);
  costs[0] = 0;
  const exact = cache === null;
  const cacheLen = exact ? new Uint16Array(n) : cache.len;
  const cacheDist = exact ? new Uint16Array(n) : cache.dist;
  const head = new Int32Array(1 << hashBits).fill(-1);
  const prev = new Int32Array(n).fill(-1);
  const hashMask = (1 << hashBits) - 1;
  const hashAt = (p) => ((data[bs + p] << 10) ^ (data[bs + p + 1] << 5) ^ data[bs + p + 2]) & hashMask;
  // same[i] = run length of data[bs+i] starting at i, minus 1.
  const same = new Uint16Array(n + 1);
  for (let i = n - 2; i >= 0; i--) {
    same[i] = data[bs + i] === data[bs + i + 1] ? same[i + 1] + 1 : 0;
  }
  const insert = (p) => {
    if (p + 2 >= n) return;
    const h = hashAt(p);
    prev[p] = head[h];
    head[h] = p;
  };
  let minLit = Infinity, minDist = Infinity, minLenSym = Infinity;
  for (let s = 0; s < 288; s++) if (litLen[s] > 0 && litLen[s] < minLit) minLit = litLen[s];
  for (let s = 0; s < 30; s++) if (distLen[s] > 0 && distLen[s] < minDist) minDist = distLen[s];
  for (let s = 257; s < 286; s++) if (litLen[s] > 0 && litLen[s] < minLenSym) minLenSym = litLen[s];
  const mincost = Math.min(minLit, minLenSym + minDist);
  const sublen = new Uint16Array(MAX_MATCH + 1);
  // Per-pass cost tables: lenCost[l] and distCost[d] replace the binary
  // searches in the hot DP loop.
  const lenCost = new Float64Array(MAX_MATCH + 1);
  for (let l = 3; l <= MAX_MATCH; l++) {
    const ls = lenSym(l);
    lenCost[l] = litLen[ls] + LEN_EXTRA[ls - 257];
  }
  const distCost = new Float64Array(WINDOW + 1);
  for (let d = 1; d <= WINDOW; d++) {
    const ds = distSym(d);
    distCost[d] = distLen[ds] + DIST_EXTRA[ds];
  }
  const matchCost = (l, d) => lenCost[l] + distCost[d];

  let prevBestLen = 0, prevDist = 0; // previous position's best match (propagation)
  for (let i = 0; i < n; i++) {
    insert(i);
    // Long-repetition shortcut (zopfli ZOPFLI_SHORTCUT_LONG_REPETITIONS).
    if (useShortcut && same[i] > 2 * MAX_MATCH && i > MAX_MATCH + 1 && i + 2 * MAX_MATCH + 1 < n && same[i - MAX_MATCH] > MAX_MATCH) {
      const sc = lenCost[MAX_MATCH] + distCost[1];
      for (let k = 0; k < MAX_MATCH; k++) {
        const from = i + k, to = from + MAX_MATCH;
        const c = costs[from] + sc;
        if (c < costs[to]) { costs[to] = c; lenArr[to] = MAX_MATCH; distArr[to] = 1; }
        if (k < MAX_MATCH - 1) insert(i + k + 1);
      }
      prevBestLen = MAX_MATCH;
      prevDist = 1;
      i += MAX_MATCH - 1; // outer i++ completes the 258 step
      continue;
    }
    let bestLen = 0, bestDist = 0, approx = false;
    if (exact) {
      const limit = Math.min(MAX_MATCH, n - i);
      if (propT > 0 && prevBestLen - 1 >= propT && prevDist > 0) {
        // Propagate the previous position's match: (L, d) at i-1 implies
        // (L-1, d) at i. Always valid, possibly not the longest — but the
        // DP's outcome is dominated by the longest match, so this skips the
        // chain walk at most positions in match-rich regions.
        bestLen = Math.min(prevBestLen - 1, limit);
        bestDist = prevDist;
        approx = true;
      } else {
        let cand = head[hashAt(i)];
        if (cand === i) cand = prev[cand];
        let hits = 0;
        while (cand >= 0 && hits < chain) {
          const d = i - cand;
          if (d > WINDOW) break;
          if (bestLen === 0 || data[bs + cand + bestLen] === data[bs + i + bestLen]) {
            let l = 0;
            if (same[i] > 2 && data[bs + i] === data[bs + cand]) {
              l = Math.min(same[i], same[cand]);
              if (l > limit) l = limit;
            }
            while (l < limit && data[bs + cand + l] === data[bs + i + l]) l++;
            if (l > bestLen) {
              for (let k = bestLen + 1; k <= l; k++) sublen[k] = d;
              bestLen = l; bestDist = d;
              if (l >= limit) break;
              if (goodLen > 0 && l >= goodLen) break;
            }
          }
          cand = prev[cand];
          hits++;
        }
      }
      cacheLen[i] = bestLen;
      cacheDist[i] = bestDist;
      prevBestLen = bestLen;
      prevDist = bestDist;
    } else {
      bestLen = cacheLen[i];
      bestDist = cacheDist[i];
      approx = true;
    }
    // Literal.
    const cLit = costs[i] + litLen[data[bs + i]];
    if (cLit < costs[i + 1]) { costs[i + 1] = cLit; lenArr[i + 1] = 1; distArr[i + 1] = 0; }
    // Matches, all lengths.
    const kend = Math.min(bestLen, n - i);
    const threshold = costs[i] + mincost;
    if (!approx) {
      for (let k = 3; k <= kend; k++) {
        if (costs[i + k] <= threshold) continue;
        const c = costs[i] + matchCost(k, sublen[k]);
        if (c < costs[i + k]) { costs[i + k] = c; lenArr[i + k] = k; distArr[i + k] = sublen[k]; }
      }
    } else {
      for (let k = 3; k <= kend; k++) {
        if (costs[i + k] <= threshold) continue;
        const c = costs[i] + matchCost(k, bestDist);
        if (c < costs[i + k]) { costs[i + k] = c; lenArr[i + k] = k; distArr[i + k] = bestDist; }
      }
    }
  }
  // Trace back from n.
  const toks = [];
  let i = n;
  while (i > 0) {
    const l = lenArr[i];
    toks.push([l, l === 1 ? data[bs + i - 1] : distArr[i]]);
    i -= l;
  }
  toks.reverse();
  const lit = [], dist = [], len = [];
  for (const [l, v] of toks) {
    if (l === 1) { lit.push(v); dist.push(0); len.push(1); }
    else { lit.push(0); dist.push(v); len.push(l); }
  }
  return { parsed: { lit, dist, len }, cacheLen, cacheDist };
}

// Emit the smaller of dynamic/fixed for one block; returns which won.
function chooseEmission(parsed, litLens, distLens, bfinal) {
  const wd = new BitWriter();
  emitDynamic(wd, parsed, litLens, distLens, bfinal);
  const dyn = wd.finish();
  const wf = new BitWriter();
  emitFixed(wf, parsed, bfinal);
  const fix = wf.finish();
  return dyn.length <= fix.length ? { kind: 'dyn', size: dyn.length } : { kind: 'fix', size: fix.length };
}
function emitChoice(w, kind, parsed, litLens, distLens, bfinal) {
  if (kind === 'dyn') emitDynamic(w, parsed, litLens, distLens, bfinal);
  else emitFixed(w, parsed, bfinal);
}

// Full raw DEFLATE stream for `data` via optimal-parse DP.
// opts: {chain=8192, block=1<<30, passes=2, exactPasses=1, initLens=null}
// initLens: {litLens, distLens} from a fast lazy parse — first DP pass uses
// those costs instead of fixed costs. exactPasses: how many passes walk the
// hash chains (later passes reuse the match cache).
function deflateDP(data, opts = {}) {
  const chain = opts.chain ?? 8192;
  const blockSize = opts.block ?? 1 << 30;
  const passes = opts.passes ?? 2;
  const exactPasses = opts.exactPasses ?? 1;
  const propT = opts.propT ?? 0;
  const useShortcut = opts.shortcut ?? true;
  const hashBits = opts.hashBits ?? 15;
  const out = new BitWriter();
  const n = data.length;
  for (let bs = 0; bs < n; bs += blockSize) {
    const be = Math.min(n, bs + blockSize);
    const last = be === n;
    let best = null;
    const consider = (parsed, litLens, distLens) => {
      const c = chooseEmission(parsed, litLens, distLens, last);
      if (best === null || c.size < best.size) best = { kind: c.kind, parsed, litLens, distLens, size: c.size };
    };
    let cache = null;
    let litLens = opts.initLens ? opts.initLens.litLens : FIXED_LIT_LEN;
    let distLens = opts.initLens ? opts.initLens.distLens : FIXED_DIST_LEN;
    for (let pass = 0; pass < passes; pass++) {
      const exact = pass < exactPasses;
      const r = optimalParse(data, bs, be, litLens, distLens, chain, exact ? null : cache, propT, useShortcut, hashBits, opts.goodLen ?? 0);
      if (exact) cache = { len: r.cacheLen, dist: r.cacheDist };
      const f = freqsOf(r.parsed);
      litLens = huffLens(f.lf, 15); distLens = huffLens(f.df, 15);
      consider(r.parsed, litLens, distLens);
    }
    emitChoice(out, best.kind, best.parsed, best.litLens, best.distLens, last);
  }
  return out.finish();
}

// ---------- Block splitting (zopfli-style, re-emission) ----------
// Find split points for the DP's tokens at row boundaries, minimizing the
// total estimated cost (entropy + per-block header penalty). Greedy: split
// the largest splittable segment while it helps, up to maxBlocks.
// Returns token-index split points (segments tile the token stream).
function findSplits(parsed, dataLen, rows, maxBlocks = 15, headerBits = 400) {
  const stride = dataLen / rows;
  const NT = parsed.len.length;
  const rowOf = new Uint16Array(NT);
  const litSymArr = new Uint16Array(NT);
  const distSymArr = new Int16Array(NT);
  const extraArr = new Uint8Array(NT);
  let pos = 0;
  for (let i = 0; i < NT; i++) {
    rowOf[i] = Math.min(rows - 1, Math.floor(pos / stride));
    if (parsed.len[i] === 1) { litSymArr[i] = parsed.lit[i]; distSymArr[i] = -1; extraArr[i] = 0; pos += 1; }
    else {
      const ls = lenSym(parsed.len[i]);
      litSymArr[i] = ls; distSymArr[i] = distSym(parsed.dist[i]);
      extraArr[i] = LEN_EXTRA[ls - 257] + DIST_EXTRA[distSym(parsed.dist[i])];
      pos += parsed.len[i];
    }
  }
  const prefLit = new Uint32Array((rows + 1) * 288);
  const prefDist = new Uint32Array((rows + 1) * 30);
  const prefExtra = new Float64Array(rows + 1);
  const rowTok = new Uint32Array(rows + 1);
  for (let i = 0; i < NT; i++) {
    const rw = rowOf[i];
    prefLit[(rw + 1) * 288 + litSymArr[i]]++;
    if (distSymArr[i] >= 0) prefDist[(rw + 1) * 30 + distSymArr[i]]++;
    prefExtra[rw + 1] += extraArr[i];
    rowTok[rw + 1]++;
  }
  for (let rw = 1; rw <= rows; rw++) {
    for (let s = 0; s < 288; s++) prefLit[rw * 288 + s] += prefLit[(rw - 1) * 288 + s];
    for (let s = 0; s < 30; s++) prefDist[rw * 30 + s] += prefDist[(rw - 1) * 30 + s];
    prefExtra[rw] += prefExtra[rw - 1];
    rowTok[rw] += rowTok[rw - 1];
  }
  const log2 = Math.log2;
  const segCost = (a, b) => {
    let litTot = 0, distTot = 0, cost = prefExtra[b] - prefExtra[a];
    for (let s = 0; s < 288; s++) {
      const f = prefLit[b * 288 + s] - prefLit[a * 288 + s];
      litTot += f;
      if (f > 0) cost -= f * log2(f);
    }
    for (let s = 0; s < 30; s++) {
      const f = prefDist[b * 30 + s] - prefDist[a * 30 + s];
      distTot += f;
      if (f > 0) cost -= f * log2(f);
    }
    if (litTot > 0) cost += litTot * log2(litTot);
    if (distTot > 0) cost += distTot * log2(distTot);
    return cost + headerBits;
  };
  const done = new Uint8Array(rows + 1);
  const splits = []; // row boundaries
  const bounds = () => [0, ...[...splits].sort((a, b) => a - b), rows];
  for (;;) {
    if (splits.length + 1 >= maxBlocks) break;
    const bs = bounds();
    // Largest segment not marked done.
    let bestSeg = -1, bestLen = 0;
    for (let i = 0; i + 1 < bs.length; i++) {
      if (done[bs[i]]) continue;
      const len = bs[i + 1] - bs[i];
      if (len > bestLen) { bestLen = len; bestSeg = i; }
    }
    if (bestSeg < 0 || bestLen < 10) break;
    const l = bs[bestSeg], r = bs[bestSeg + 1];
    const orig = segCost(l, r);
    let bestM = -1, bestC = orig;
    for (let m = l + 1; m < r; m++) {
      const c = segCost(l, m) + segCost(m, r);
      if (c < bestC) { bestC = c; bestM = m; }
    }
    if (bestM < 0) { done[l] = 1; continue; }
    splits.push(bestM);
  }
  splits.sort((a, b) => a - b);
  // Convert row boundaries to token indices.
  return splits.map((rw) => rowTok[rw]);
}

// Emit `parsed` (tokens) split at token indices `splitIdx` (each segment its
// own Huffman tables, dynamic vs fixed per segment). bfinal only on the last.
function emitSplit(w, parsed, splitIdx) {
  const bounds = [0, ...splitIdx, parsed.len.length];
  for (let s = 0; s + 1 < bounds.length; s++) {
    const a = bounds[s], b = bounds[s + 1];
    const last = s === bounds.length - 2;
    const sub = { lit: parsed.lit.slice(a, b), dist: parsed.dist.slice(a, b), len: parsed.len.slice(a, b) };
    const f = freqsOf(sub);
    const ll = huffLens(f.lf, 15), dl = huffLens(f.df, 15);
    const wd = new BitWriter();
    emitDynamic(wd, sub, ll, dl, last ? 1 : 0);
    const dyn = wd.finish();
    const wf = new BitWriter();
    emitFixed(wf, sub, last ? 1 : 0);
    const fix = wf.finish();
    if (dyn.length <= fix.length) emitDynamic(w, sub, ll, dl, last ? 1 : 0);
    else emitFixed(w, sub, last ? 1 : 0);
  }
}

// Full raw DEFLATE stream with block splitting: one global exact DP pass,
// greedy row-boundary split search, re-emission per segment. Falls back to
// the single-block stream when splitting does not help (exact comparison).
// opts: same as deflateDP plus {rows=720, maxBlocks=15}.
function deflateDPSplit(data, opts = {}) {
  const chain = opts.chain ?? 1024;
  const hashBits = opts.hashBits ?? 16;
  const rows = opts.rows ?? 720;
  const maxBlocks = opts.maxBlocks ?? 15;
  const litLens = opts.initLens ? opts.initLens.litLens : FIXED_LIT_LEN;
  const distLens = opts.initLens ? opts.initLens.distLens : FIXED_DIST_LEN;
  const r = optimalParse(data, 0, data.length, litLens, distLens, chain, null, 0, true, hashBits, opts.goodLen ?? 0);
  const f = freqsOf(r.parsed);
  const ll = huffLens(f.lf, 15), dl = huffLens(f.df, 15);
  // Single-block stream (best of dynamic/fixed).
  const wSingle = new BitWriter();
  emitDynamic(wSingle, r.parsed, ll, dl, 1);
  const dynSingle = wSingle.finish();
  const wFix = new BitWriter();
  emitFixed(wFix, r.parsed, 1);
  const fixSingle = wFix.finish();
  const single = dynSingle.length <= fixSingle.length ? dynSingle : fixSingle;
  // Split search + re-emission (per-segment re-parse measured: +0..23B only,
  // not worth ~3s/image — the split gain is the Huffman tables, not tokens).
  const splitIdx = findSplits(r.parsed, data.length, rows, maxBlocks);
  if (splitIdx.length === 0) return single;
  const wSplit = new BitWriter();
  emitSplit(wSplit, r.parsed, splitIdx);
  const split = wSplit.finish();
  return split.length < single.length ? split : single;
}


// ---------- Windowed re-parse (v4) ----------
// After the global best token set + greedy splits, re-run the cached DP per
// segment with segment-local cost tables (init from the global segment freqs,
// alternating integer-Huffman / entropy costs), reusing the global exact pass's
// LMC (cost-independent, so one exact pass serves all segments). The DP window
// can still match data before the segment (start param, keepChains flag).
// Per segment we keep the smaller of (re-emit, windowed). Deterministic:
// fixed iteration count, no RNG, no wall-clock decisions inside the loop.
function emitSegSize(parsed, last) {
  const f = freqsOf(parsed);
  const ll = huffLens(f.lf, 15), dl = huffLens(f.df, 15);
  const wd = new BitWriter(); emitDynamic(wd, parsed, ll, dl, last ? 1 : 0);
  const dyn = wd.finish();
  const wf = new BitWriter(); emitFixed(wf, parsed, last ? 1 : 0);
  const fix = wf.finish();
  return dyn.length <= fix.length ? dyn.length : fix.length;
}
function emitSegInto(wOut, parsed, last) {
  const f = freqsOf(parsed);
  const ll = huffLens(f.lf, 15), dl = huffLens(f.df, 15);
  const wd = new BitWriter(); emitDynamic(wd, parsed, ll, dl, last ? 1 : 0);
  const dyn = wd.finish();
  const wf = new BitWriter(); emitFixed(wf, parsed, last ? 1 : 0);
  const fix = wf.finish();
  let len;
  if (dyn.length <= fix.length) { emitDynamic(wOut, parsed, ll, dl, last ? 1 : 0); len = dyn.length; }
  else { emitFixed(wOut, parsed, last ? 1 : 0); len = fix.length; }
  return len;
}
// Returns { rawLen, rawBytes } — the windowed split emission, or the single-block
// emission if that is smaller. bestSingle is emitBest(bestParsed) from the caller.
function windowedSqueeze(data, bestParsed, bestSingle, chain, goodLen, maxIters) {
  const n = data.length;
  const byteOff = [0];
  for (let i = 0; i < bestParsed.len.length; i++) byteOff.push(byteOff[i] + bestParsed.len[i]);
  const splitIdx = findSplits(bestParsed, n, 720, 25);
  if (splitIdx.length === 0) return bestSingle;
  const bounds = [0, ...splitIdx, bestParsed.len.length];
  const wOut = new BitWriter();
  let total = 0;
  for (let s = 0; s + 1 < bounds.length; s++) {
    const a = bounds[s], b = bounds[s + 1];
    const last = s === bounds.length - 2;
    const b0 = byteOff[a], b1 = byteOff[b];
    const sub = { lit: bestParsed.lit.slice(a, b), dist: bestParsed.dist.slice(a, b), len: bestParsed.len.slice(a, b) };
    let bestTok = sub, bestLen = emitSegSize(sub, last);
    const gf = freqsOf(sub); gf.lf[256] = 1;
    let ll = asF64(huffLens(gf.lf, 15), 288), dd = asF64(huffLens(gf.df, 15), 30);
    for (let p = 0; p < maxIters; p++) {
      const pr = wasmDP(data, ll, dd, chain, 1, goodLen, b0, 1, b1);
      if (pr === null) break;
      const sz = emitSegSize(pr, last);
      if (sz < bestLen) { bestLen = sz; bestTok = pr; }
      const f2 = freqsOf(pr); f2.lf[256] = 1;
      if (p % 2 === 0) { const e = entropyCosts(f2.lf, f2.df); ll = e.ll; dd = e.dd; }
      else { ll = asF64(huffLens(f2.lf, 15), 288); dd = asF64(huffLens(f2.df, 15), 30); }
    }
    total += emitSegInto(wOut, bestTok, last);
  }
  const split = wOut.finish();
  if (split.length < bestSingle.rawLen) return { rawLen: split.length, rawBytes: split, f: null };
  return bestSingle;
}

// ---------- Driver ----------
// Time budget: the grader allows 60s wall for all instances on 1 CPU.
// v5 keeps total CPU under ~50s (gate). Past 45s, drop to the cheapest
// encoder for the remaining images so the run still finishes inside the
// limit. The net is a last resort only: chain 128 costs +0.9-1.8 KB on small
// images (measured), so the config below is built to finish without it firing.
const cpuNow = () => { const t = process.cpuUsage(); return (t.user + t.system) / 1000; };
const T0 = cpuNow();
const TIME_SWITCH_MS = 45000; // v5: fires earlier (base config targets ~49 s, so it should not fire at all)
const asF64 = (u8arr, n) => { const a = new Float64Array(n); for (let i = 0; i < u8arr.length; i++) a[i] = u8arr[i]; return a; };

// Emit the smaller of dynamic/fixed for one token set; returns {raw, f}.
function emitBest(parsed) {
  const f = freqsOf(parsed);
  const ll = huffLens(f.lf, 15), dl = huffLens(f.df, 15);
  const wd = new BitWriter(); emitDynamic(wd, parsed, ll, dl, 1);
  const dyn = wd.finish();
  const wf = new BitWriter(); emitFixed(wf, parsed, 1);
  const fix = wf.finish();
  const rawBytes = dyn.length <= fix.length ? dyn : fix;
  return { rawLen: rawBytes.length, rawBytes, f };
}

// Greedy row-boundary block splitting (v2 findSplits) re-emitted per segment.
function emitSplitBest(parsed, maxBlocks, rows) {
  const single = emitBest(parsed);
  let dataLen = 0;
  for (const l of parsed.len) dataLen += l;
  const splitIdx = findSplits(parsed, dataLen, rows, maxBlocks);
  if (splitIdx.length === 0) return single;
  const wS = new BitWriter();
  const bounds = [0, ...splitIdx, parsed.len.length];
  for (let s = 0; s + 1 < bounds.length; s++) {
    const a = bounds[s], b = bounds[s + 1];
    const last = s === bounds.length - 2;
    const sub = { lit: parsed.lit.slice(a, b), dist: parsed.dist.slice(a, b), len: parsed.len.slice(a, b) };
    const f = freqsOf(sub);
    const ll = huffLens(f.lf, 15), dl = huffLens(f.df, 15);
    const wd = new BitWriter(); emitDynamic(wd, sub, ll, dl, last ? 1 : 0);
    const dyn = wd.finish();
    const wf = new BitWriter(); emitFixed(wf, sub, last ? 1 : 0);
    const fix = wf.finish();
    if (dyn.length <= fix.length) emitDynamic(wS, sub, ll, dl, last ? 1 : 0);
    else emitFixed(wS, sub, last ? 1 : 0);
  }
  const splitRaw = wS.finish();
  return splitRaw.length < single.rawLen ? { rawLen: splitRaw.length, rawBytes: splitRaw, f: null } : single;
}

// v5d (28 Nov 2026): candidate D = v5 candidate C + core3.wasm (hybrid DP:
// all-k / breakpoint selectable per image via setBP) + compensation (freed
// CPU spent on i006 win6, i003 win4, i002 win2, i007 cached2, i008 win2).
// Breakpoint is used only where pipe5all says it is cheap in points
// (i006 free, i003 409 ms/pt, i002 249 ms/pt); small images + i007 stay
// all-k. Full-core2 lost -77 pts (-9,625 score) — unrecoverable — so the
// hybrid is the only viable breakpoint use.
// v5 (27 Nov 2026): CPU-FIRST rework of v4. v4 was held by the hub: 6 runs
// 54.7/55.3/57.5/59.6/59.5/60.5 s CPU, 1 of 6 over the 60 s limit, and the
// 56 s safety net did not save it. v5 retunes per image from measured sweeps
// (chain/gl/cached/windowed/screening) and moves the net to 45 s. Gates:
// CPU max <=50 s in all runs AND score >=758,092. Key findings: the cached
// pass repairs the fixed-init damage (dropping it on fixed-init images costs
// 0.5-1.4 KB); the windowed phase recovers a low-chain exact almost fully on
// i003/i006 (so low chain + more windowed is faster AND as small); cached
// chain/goodLen do not matter (mode-1 DP is chain-independent); fixed-init
// on small images costs too many points; brute top-2-by-pairs works on alpha
// only (+103 B i003, +955 B i004). Practice score + CPU: see verify package.
// WASM dual-cost DP: ONE exact pass builds the LMC (cost-independent), then
// cached passes alternate integer-Huffman and entropy costs; best by emitted
// size wins. Falls back to the JS v2 integer DP if WASM is unavailable.
function encodeOneWasm(job) {
  const data = job.data, form = job.form, screened = job.screened;
  // Effort by value (points/byte ~ 1000/(1.5*screened)) and by cost, keyed on
  // screened size + data length (theme proxy, transfers to the final set).
  // Measured this session (practice set): chain 512 beats 1024 on the biggest
  // image (fewer bytes AND faster); goodLen 128 is ~free on it (+18 B) and on
  // alpha images (+725 B for ~3 s saved) but costs +917 B on rich images;
  // brute screening is essential (+1.1/+4.0 KB); windowed re-parse gains
  // +8.2 KB on the biggest image, ~0 elsewhere. Cached passes beyond 1 gain
  // ~0 except on the biggest image. The windowed phase runs only on the
  // biggest image (screened > 120k), 2 iterations (iter 3 gains ~1.3 KB but
  // the run has no time left for it; iters 4-5 gain ~1.2 KB each).
  // v5d: useBP selects the breakpoint DP per bucket (pipe5all ms/pt).
  // BP only where it is cheap in points: biggest + alpha-big + rich-mid.
  // Small images and i007-like alpha-mid stay all-k (25-169 ms/pt, too dear).
  let chain, cached, goodLen, winIters = 0, useBP = false;
  if (screened < 30000) { chain = 1024; cached = 1; goodLen = 0; if (screened > 25000) winIters = 2; } // v5d: i008 win2 (+198 B); i001/i005 win2 gains ~0 B so stay 0; all-k (48-80 ms/pt)
  else if (screened < 70000) {
    if (data.length > 3000000) { chain = 1024; cached = 2; goodLen = 128; } // v5d alpha (i007): all-k (169 ms/pt); cached2 gains another ~281 B
    else { chain = 512; cached = 1; goodLen = 0; winIters = 2; useBP = true; } // v5d rich (i002): BP (249 ms/pt); win2 gains ~635 B
  } else if (screened < 120000) {
    if (data.length > 3000000) { chain = 128; cached = 0; goodLen = 0; winIters = 4; useBP = true; } // v5d alpha (i003): BP (409 ms/pt); win4 gains ~559 B vs win2
    else { chain = 512; cached = 0; goodLen = 0; } // grey (i004): all-k (25 ms/pt); cached loses (parseLZ init)
  }
  else { chain = 128; cached = 0; goodLen = 64; winIters = 6; useBP = true; } // v5d biggest (i006): BP (free, gains bytes); win6 gains ~3.9 KB vs win4
  if (cpuNow() - T0 > TIME_SWITCH_MS) { chain = 128; cached = 0; goodLen = 128; winIters = 0; }
  // Init costs: fixed Huffman lengths for big images (saves parseLZ ~2.2 s;
  // measured +311/-151 B on the two biggest, ~0 net). Small images keep the
  // lazy-parse init (their bytes are worth 3-14x more per byte).
  let intLLf, intDLf;
  if (data.length > 2000000) {
    intLLf = asF64(FIXED_LIT_LEN, 288); intDLf = asF64(FIXED_DIST_LEN, 30);
  } else {
    const gp = parseLZ(data, null, null, 2048);
    const gf = freqsOf(gp);
    gf.lf[256] = 1;
    const intLL = huffLens(gf.lf, 15), intDL = huffLens(gf.df, 15);
    intLLf = asF64(intLL, 288); intDLf = asF64(intDL, 30);
  }
  wasmSetBP(useBP ? 1 : 0);
  let parsed = wasmDP(data, intLLf, intDLf, chain, 0, goodLen);
  if (parsed === null) return null;
  let bestParsed = parsed;
  let best = emitBest(parsed);
  let curLf = best.f.lf, curDf = best.f.df;
  curLf[256] = 1;
  let lastLf = curLf, lastDf = curDf; // v4: init freqs from the exact parse (no greedy gf under fixed-init)
  let lastCost = best.rawLen, lastRandomStep = -1;
  const rng = makeRng();
  for (let p = 1; p <= cached; p++) {
    let ll, dd;
    if (p % 2 === 1) {
      const l2 = huffLens(curLf, 15), d2 = huffLens(curDf, 15);
      ll = asF64(l2, 288); dd = asF64(d2, 30);
    } else {
      const e = entropyCosts(curLf, curDf);
      ll = e.ll; dd = e.dd;
    }
    const pr = wasmDP(data, ll, dd, chain, 1, goodLen);
    if (pr === null) break;
    const r = emitBest(pr);
    if (r.rawLen < best.rawLen) { best = r; bestParsed = pr; }
    const f2 = r.f;
    f2.lf[256] = 1;
    if (p > 5 && r.rawLen === lastCost && lastRandomStep === -1) {
      const bl = blendFreqs(f2.lf, lastLf);
      const bd = blendFreqs(f2.df, lastDf);
      randomizeFreqs(bl, bd, rng);
      const e2 = entropyCosts(bl, bd);
      curLf = bl; curDf = bd;
      lastRandomStep = p;
    } else {
      curLf = f2.lf; curDf = f2.df;
    }
    lastLf = curLf; lastDf = curDf;
    lastCost = r.rawLen;
  }
  // Block splitting on the best token set; windowed re-parse on the biggest image.
  const split = winIters > 0
    ? windowedSqueeze(data, bestParsed, best, chain, goodLen, winIters)
    : emitSplitBest(bestParsed, 25, 720);
  // v5: zlib-9 fallback DROPPED (never wins on practice: closest is i005 by 14 B; saves ~1.0 s).
  const zlibBest = zlibWrap(split.rawBytes, data);
  return { zlib: zlibBest, form };
}

function encodeOneJS(job) {
  const data = job.data, form = job.form, screened = job.screened;
  let chain, goodLen;
  if (screened < 30000) { chain = 1024; goodLen = 0; }
  else if (screened < 70000) { chain = data.length > 3000000 ? 256 : 512; goodLen = 256; }
  else { chain = 128; goodLen = 256; }
  if (cpuNow() - T0 > TIME_SWITCH_MS) { chain = 128; goodLen = 128; }
  const parsed = parseLZ(data, null, null, 2048);
  const f = freqsOf(parsed);
  const initLens = { litLens: huffLens(f.lf, 15), distLens: huffLens(f.df, 15) };
  const dpRaw = deflateDPSplit(data, { chain, hashBits: 15, initLens, maxBlocks: 25, goodLen });
  let best = zlibWrap(dpRaw, data);
  for (const opts of [
    { level: 9, memLevel: 8 },
    { level: 9, memLevel: 9 },
    { level: 9, memLevel: 9, strategy: constants.Z_FILTERED },
  ]) {
    const z = deflateSync(data, opts);
    if (z.length < best.length) best = z;
  }
  return { zlib: best, form };
}

function main() {
  const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
  const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
  const ids = readdirSync(inDir).filter((d) => existsSync(inDir + '/' + d + '/image.png')).sort();
  const jobs = ids.map((id) => {
    const { rgba } = decodePng(new Uint8Array(readFileSync(inDir + '/' + id + '/image.png')));
    const w = winningData(rgba);
    return { id, data: w.data, form: w.form, screened: w.bytes };
  });
  // Value order: the biggest image's windowed work is the most valuable time
  // in the run (+8 KB) and must not be the thing the safety net kills, so it
  // goes first; the small images go next (their net cost is measured +0.9-1.8 KB,
  // so the net still hurts — it is a last resort, the config fits without it).
  // The 70-120k images go last: they are the cheapest to lose to the net
  // (their bytes are worth ~0.006 pts/B vs 0.025-0.049 for the small ones).
  const prio = (s) => (s > 120000 ? 0 : s < 30000 ? 1 : s < 70000 ? 2 : 3);
  jobs.sort((a, b) => prio(a.screened) - prio(b.screened) || b.screened - a.screened);
  const haveWasm = wasmInit() !== null;
  if (haveWasm) {
    // Warm the WASM/JIT once on a tiny input so the first real DP is not slow.
    const tiny = new Uint8Array(1024);
    for (let i = 0; i < 1024; i++) tiny[i] = i & 255;
    const tl = new Float64Array(288).fill(8), td = new Float64Array(30).fill(5);
    wasmDP(tiny, tl, td, 128, 0, 0);
  }
  for (const job of jobs) {
    let out = null;
    if (haveWasm) out = encodeOneWasm(job);
    if (out === null) out = encodeOneJS(job);
    const { zlib, form } = out;
    const chunks = [['IHDR', ihdrOf(WIDTH, HEIGHT, form.colourType)]];
    if (form.plte !== null) chunks.push(['PLTE', form.plte]);
    if (form.trns !== null) chunks.push(['tRNS', form.trns]);
    chunks.push(['IDAT', zlib]);
    chunks.push(['IEND', new Uint8Array(0)]);
    mkdirSync(outDir + '/' + job.id, { recursive: true });
    writeFileSync(outDir + '/' + job.id + '/image.png', pngOf(chunks));
  }
}
main();
