# png-squeeze-01-run-20261127 — v4 (WASM optimal-parse DEFLATE + windowed re-parse)

Lossless PNG compressor: re-encodes each 1280×720 screenshot as the smallest
lossless PNG. Colour-form reduction (palette ≤256 / grey / grey+alpha / RGB /
RGBA / tRNS) + per-row filter screening, then a zopfli-style optimal-parse
DEFLATE encoder:

- **WASM core (AssemblyScript, embedded base64):** hash-chain match finding,
  `same` run array, long-run shortcut, mincost pruning, and a run-encoded
  sublen cache (zopfli LMC) so later passes reuse the match table instead of
  re-walking the chains. One exact pass builds the LMC (it is
  cost-independent); cached passes then alternate **integer Huffman-length**
  costs and **Shannon entropy costs** (`-log2 p`, per zopfli's
  `get_cost_stat`), keeping the best parse by actually emitted size, with a
  deterministic randomized convergence escape (fixed-seed Marsaglia MWC)
  when the iteration stalls.
- **Block splitting:** greedy row-boundary splits (max 25 blocks) with
  per-segment Huffman tables, re-emitted from the best token set.
- **Windowed re-parse (v4, biggest image only):** after the global best parse
  + splits, each segment is re-parsed by the cached DP with segment-local
  cost tables (init from the segment's global freqs, alternating int/entropy),
  reusing the global LMC — the DP window can still match data before the
  segment (new `start` parameter in the WASM core). Per segment the smaller
  of re-emit / windowed wins. Measured +4.4 KB on the biggest practice image.
- **Effort by value:** chains, cached-pass counts, `goodLen` and the windowed
  phase are keyed on screened size + data length (theme proxy, transfers to
  the final set). Fixed-Huffman init for big images (saves the lazy parse);
  `goodLen` 128 only where measured ~free. Images are processed in value
  order (biggest first) so the 56 s safety net — a last resort that degrades
  to chain 128 — can only hit the cheapest images. Brute per-row filter
  screening is kept (measured essential: +1.1/+4.0 KB on two images).
- **Fallback:** if WASM is unavailable the entry runs the pure-JS v2
  optimal-parse DP (same algorithm, integer costs) — same output format,
  slightly larger files.
- Deterministic (runs 2 and 3 byte-identical), no timestamps, no network.
  Node 22+, no dependencies; `node /bot/main.ts` with
  `MAKEFUN_INPUT_DIR` / `MAKEFUN_OUTPUT_DIR`.

Practice score (kit scorer, official): **758,092** (v3: 756,577; v2: 753,952;
v1: 703,947; house baseline fixed-paeth: 420,399). All 8 instances exact
(lossless). Runtime ~55 s CPU on the practice set (grader limit 60 s wall).
