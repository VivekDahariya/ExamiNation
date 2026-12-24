/*
 * A photographed page is tilted and curved. The printed lines show how: every line of print was level once,
 * and the line between the columns was upright. From that follows, for every place of the level page, where
 * its ink is found in the photograph.
 */
import { median } from "./layout.js";

/** The powers of x and y that describe how far a line of print leaves its level. Without x there is nothing to see. */
const POWERS = [1, 2, 3].flatMap(a => [0, 1, 2, 3].map(b => [a, b]));
const terms = (x, y) => POWERS.map(([a, b]) => x ** a * y ** b);

/** Solves the normal equations of a least squares problem. */
function solve(A, b) {
  const n = b.length, M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
  }
  return M.map((row, i) => row[n] / row[i]);
}

/** Letters that follow each other on one line of print, as far as the line goes without a wide gap. */
function printedLines(boxes) {
  const letters = boxes.filter(b => b.y1 - b.y0 > 4 && b.y1 - b.y0 < 13 && b.x1 - b.x0 > 1.5 && b.x1 - b.x0 < 14).sort((a, b) => a.x0 - b.x0), lines = [];
  for (const b of letters) {
    const y = b.y1;
    const line = lines.filter(l => b.x0 - l.last.x1 < 14 && b.x0 - l.last.x1 > -3 && Math.abs(y - l.last.y1) < 2.6).sort((p, q) => Math.abs(p.last.y1 - y) - Math.abs(q.last.y1 - y))[0];
    if (line) { line.points.push({ x: (b.x0 + b.x1) / 2, y }); line.last = b; } else lines.push({ last: b, points: [{ x: (b.x0 + b.x1) / 2, y }] });
  }
  return lines.map(l => l.points).filter(p => p.length >= 8 && p.at(-1).x - p[0].x > 60);
}

/** How far each place lies below its level, as a formula, or null when the page has too few lines of print. */
function fitLevel(lines, x0, x1, height) {
  if (lines.length < 6) return null;
  const across = x => Math.max(0, Math.min(1, (x - x0) / (x1 - x0))) - 0.5;
  const rows = lines.map(l => l.map(p => ({ t: terms(across(p.x), p.y / height - 0.5), y: p.y, w: 1 }))), n = POWERS.length;
  let k = null;
  for (let round = 0; round < 8; round++) {
    const A = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 0.02 : 0))), b = Array(n).fill(0);
    for (const l of rows) {
      const all = l.reduce((s, p) => s + p.w, 0) || 1, my = l.reduce((s, p) => s + p.w * p.y, 0) / all, mt = POWERS.map((_, i) => l.reduce((s, p) => s + p.w * p.t[i], 0) / all);
      for (const p of l) for (let i = 0; i < n; i++) { const d = p.w * (p.t[i] - mt[i]); b[i] += d * (p.y - my); for (let j = 0; j < n; j++) A[i][j] += d * (p.t[j] - mt[j]); }
    }
    k = solve(A, b);
    // tails of letters and small letters do not stand on the line
    for (const l of rows) { const rest = l.map(p => p.y - p.t.reduce((s, t, i) => s + t * k[i], 0)), at = median(rest); l.forEach((p, i) => { p.w = 1 / (1 + ((rest[i] - at) / 0.8) ** 2); }); }
  }
  // where there is no print to go by, the page goes on as at the last line
  const all = lines.map(l => l[0].y), top = Math.min(...all), foot = Math.max(...all);
  return (x, y) => terms(across(x), Math.max(top, Math.min(foot, y)) / height - 0.5).reduce((s, t, i) => s + t * k[i], 0);
}

/** Follows the printed line between the columns down the page. Returns its place in every row, or null. */
export function followDivider(dark, W, H, scale) {
  const left = Math.round(W * 0.36), right = Math.round(W * 0.64), n = right - left, reach = Math.round(scale * 14), thin = scale * 3;
  // ink of an upright stroke that is longer than a letter is high
  const stroke = new Uint8Array(n * H), tall = scale * 16;
  for (let x = 0; x < n; x++) for (let y = 0, from = 0; y <= H; y++) {
    if (y < H && (dark[y * W + left + x] || dark[y * W + left + x + 1] || dark[y * W + left + x - 1])) continue;
    if (y - from > tall) for (let k = from; k < y; k++) stroke[k * n + x] = 1;
    from = y + 1;
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < n; x++) if (stroke[y * n + x]) { let e = x; while (e < n && stroke[y * n + e]) e++; if (e - x > thin + 2) stroke.fill(0, y * n + x, y * n + e); x = e; }
  const step = 4, rows = Math.floor(H / step), back = new Int8Array(rows * n);
  let score = new Float32Array(n);
  for (let r = 0; r < rows; r++) {
    const next = new Float32Array(n);
    for (let x = 0; x < n; x++) {
      let best = -Infinity, from = 0;
      for (let d = -1; d <= 1; d++) if (x + d >= 0 && x + d < n && score[x + d] - Math.abs(d) * 0.6 > best) { best = score[x + d] - Math.abs(d) * 0.6; from = d; }
      next[x] = best + stroke[r * step * n + x]; back[r * n + x] = from;
    }
    score = next;
  }
  let x = score.indexOf(Math.max(...score));
  const path = new Float32Array(H), seen = [];
  for (let r = rows - 1; r >= 0; r--) { if (stroke[r * step * n + x]) seen.push([r * step, x + left]); x += back[r * n + x]; }
  if (seen.length < rows * 0.35) return null;
  seen.reverse();
  path.from = seen[0][0];
  // between the places where it is seen, and above and below, it goes on in the same direction
  for (let y = 0, i = 0; y < H; y++) {
    while (i < seen.length - 1 && seen[i + 1][0] <= y) i++;
    const near = seen.filter(([v]) => Math.abs(v - Math.max(seen[0][0], Math.min(seen.at(-1)[0], y))) <= reach * 3);
    if (y % step && y) { path[y] = path[y - 1]; continue; }
    const my = near.reduce((s, p) => s + p[0], 0) / near.length, mx = near.reduce((s, p) => s + p[1], 0) / near.length;
    const up = near.reduce((s, p) => s + (p[0] - my) ** 2, 0), slope = up ? near.reduce((s, p) => s + (p[0] - my) * (p[1] - mx), 0) / up : 0;
    path[y] = mx + slope * (y - my);
  }
  return path;
}

/**
 * For a page that is not level: how far each place lies below its level, in points, and the line between the columns.
 * An open booklet bends at its fold, so each column has its own level. Returns null for a page that is straight.
 */
export function bendOf(dark, boxes, W, H, scale) {
  const lines = printedLines(boxes), path = followDivider(dark, W, H, scale), width = W / scale, height = H / scale;
  const fold = y => path[Math.max(0, Math.min(H - 1, Math.round(y * scale)))] / scale, centre = path ? median([...path].filter((_, i) => i % 16 === 0)) / scale : 0;
  const sides = path ? [lines.filter(l => l.at(-1).x < fold(l.at(-1).y) + 2), lines.filter(l => l[0].x > fold(l[0].y) - 2)] : [lines];
  const part = list => { const x = list.flat().map(p => p.x).sort((a, b) => a - b); return list.length ? [x[Math.floor(x.length * 0.02)], x[Math.floor(x.length * 0.98)]] : [0, width]; };
  const levels = sides.map(list => fitLevel(list, ...part(list), height));
  const off = sides.flatMap((list, i) => list.map(l => (levels[i] ? Math.abs(levels[i](l.at(-1).x, l.at(-1).y) - levels[i](l[0].x, l[0].y)) : 0)));
  // a scanned page is level to a third of a point, a photograph never is
  if (lines.length < 12 || off.filter(d => d > 0.8).length < lines.length * 0.2) return null;
  // the print of a column can start a little above the line
  return { level: (x, y) => (levels[path && x > centre ? 1 : 0]?.(x + (path ? fold(y) - centre : 0), y) ?? 0), path, centre: centre * scale, fold: path && { x: Math.round(centre * scale), y0: Math.max(0, path.from - 45 * scale) } };
}

/** Moves the pixels of a photographed page to where they belong. */
export function straightened(source, W, H, scale, { level, path, centre }) {
  const out = new Uint8ClampedArray(source.length).fill(255);
  // the cells start at the fold, because the level can change there
  const cell = 16, from = path ? (Math.round(centre) % cell) - cell : 0, at = c => from + c * cell, cols = Math.ceil((W - from) / cell) + 2, rows = Math.ceil(H / cell) + 2, fold = path ? Math.round((Math.round(centre) - from) / cell) : -1;
  const measure = shift => { const g = new Float32Array(cols * rows); for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) g[r * cols + c] = level((at(c) + shift) / scale, (r * cell) / scale) * scale; return g; };
  const right = measure(0.5), left = measure(-0.5);
  for (let y = 0; y < H; y++) {
    const r = Math.floor(y / cell), v = y / cell - r;
    for (let x = 0; x < W; x++) {
      const c = Math.floor((x - from) / cell), u = (x - at(c)) / cell, i = r * cols + c, grid = c < fold ? left : right;
      const fy = y + (grid[i] * (1 - u) + grid[i + 1] * u) * (1 - v) + (grid[i + cols] * (1 - u) + grid[i + cols + 1] * u) * v;
      const row = Math.max(0, Math.min(H - 1, Math.round(fy))), fx = path ? x + path[row] - centre : x;
      const x0 = Math.floor(fx), y0 = Math.floor(fy);
      if (x0 < 0 || y0 < 0 || x0 >= W - 1 || y0 >= H - 1) continue;
      const a = fx - x0, b = fy - y0, k = (y0 * W + x0) * 4, o = (y * W + x) * 4;
      for (let p = 0; p < 3; p++) out[o + p] = (source[k + p] * (1 - a) + source[k + 4 + p] * a) * (1 - b) + (source[k + W * 4 + p] * (1 - a) + source[k + W * 4 + 4 + p] * a) * b;
    }
  }
  return out;
}
