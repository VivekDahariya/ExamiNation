/*
 * Tables drawn with ruled lines -> rows and cells.
 *
 * Only a complete grid counts: straight rules that enclose at least two rows
 * and two columns, most of them holding text. Anything else stays a figure.
 */
import { cluster } from "./atoms.js";

const w = b => b.x1 - b.x0, h = b => b.y1 - b.y0, cx = b => (b.x0 + b.x1) / 2, cy = b => (b.y0 + b.y1) / 2;
const THIN = 1.7;

function levels(values) {
  const out = [];
  for (const v of [...values].sort((a, b) => a - b)) if (out.length && v - out.at(-1).max < 2) { out.at(-1).max = v; out.at(-1).all.push(v); } else out.push({ max: v, all: [v] });
  return out.map(l => l.all[l.all.length >> 1]);
}

function rulesOf(a) {
  if (w(a) < THIN || h(a) < THIN) return [{ x0: a.x0, x1: a.x1, y0: a.y0, y1: a.y1, art: a }];
  const outline = a.stroked && !a.curved && a.pts.length <= 5 && a.pts.every(p => (p[0] - a.x0 < 1.5 || a.x1 - p[0] < 1.5) && (p[1] - a.y0 < 1.5 || a.y1 - p[1] < 1.5));
  if (!outline) return [];
  const { x0, x1, y0, y1 } = a;
  return [{ x0, x1, y0, y1: y0 + 1 }, { x0, x1, y0: y1 - 1, y1 }, { x0, x1: x0 + 1, y0, y1 }, { x0: x1 - 1, x1, y0, y1 }].map(r => ({ ...r, art: a }));
}

const covered = (rules, from, to) => {
  let reach = from + 1.5, total = 0;
  for (const [a, b] of rules.sort((p, q) => p[0] - q[0])) { if (b <= reach || a >= to) continue; total += Math.min(b, to) - Math.max(a, reach); reach = b; }
  return total > (to - from) * 0.8;
};

const textIn = (glyphs, box) => glyphs.filter(g => !g.space && cx(g) > box.x0 && cx(g) < box.x1 && g.y - g.s * 0.3 > box.y0 && g.y - g.s * 0.3 < box.y1);

/**
 * Rules that only lay out the page: a box around a whole question, or a table that keeps every
 * option in a cell of its own. They say nothing, unlike the rules of a table of data.
 */
export function layoutRules({ art, glyphs, width }) {
  const out = new Set();
  for (const group of cluster(art.flatMap(rulesOf), 0.9)) {
    if (w(group) < width * 0.4 || h(group) < 12) continue;
    const across = group.items.filter(r => h(r) < THIN), down = group.items.filter(r => w(r) < THIN);
    const lying = y => across.filter(l => Math.abs(cy(l) - y) < 2.2), standing = x => down.filter(l => Math.abs(cx(l) - x) < 2.2);
    const reaches = (x, y0, y1) => covered(standing(x).map(l => [l.y0, l.y1]), y0, y1);
    // the rules of the box run from side to side; the bar of a fraction inside it does not
    const ys = levels(across.map(cy)).filter(y => covered(lying(y).map(l => [l.x0, l.x1]), group.x0, group.x1));
    const xs = levels(down.map(cx)).filter(x => (ys.length < 2 ? reaches(x, group.y0, group.y1) : ys.some((y, r) => r && reaches(x, ys[r - 1], y))));
    if (!ys.length || xs.length < 2 || Math.abs(xs[0] - group.x0) > 2 || Math.abs(xs.at(-1) - group.x1) > 2) continue;
    const drop = () => { for (const r of [...ys.flatMap(lying), ...xs.flatMap(standing)]) out.add(r.art); };
    if (xs.length === 2 && ys.length <= 2) {
      if (textIn(glyphs, group).length > 30) drop();
      continue;
    }
    // every row reads label, option, label, option: a table of data has more cells between two labels
    const labels = [];
    let plain = ys.length > 1;
    for (let r = 0; r + 1 < ys.length && plain; r++) {
      const walls = xs.filter(x => reaches(x, ys[r], ys[r + 1]));
      const row = walls.slice(1).map((x, c) => {
        const text = textIn(glyphs, { x0: walls[c], x1: x, y0: ys[r], y1: ys[r + 1] });
        return text.length > 3 ? null : text.sort((a, b) => a.x0 - b.x0).map(g => g.ch).join("").match(/^\(?([A-D1-4])[).]?$/)?.[1] ?? null;
      }).filter((_, c) => c % 2 === 0);
      plain = walls.length % 2 === 1 && row.every(l => l !== null);
      labels.push(...row);
    }
    if (plain && /^(ABCD|1234)$/.test([...labels].sort().join(""))) drop();
  }
  return out;
}

export function findGrids({ art, glyphs }, body) {
  const grids = [];
  for (const group of cluster(art.flatMap(rulesOf), 0.9)) {
    if (group.items.length < 6 || h(group) < body * 2 || w(group) < body * 4) continue;
    const across = group.items.filter(r => w(r) > 3 && h(r) < THIN), down = group.items.filter(r => h(r) > 3 && w(r) < THIN);
    // the rules of a table end at its columns; the bar of a fraction inside a cell does not
    const xs = levels(down.map(cx)), rules = across.filter(l => xs.some(x => Math.abs(x - l.x0) < 2.6) && xs.some(x => Math.abs(x - l.x1) < 2.6)), inner = new Set(across.filter(l => !rules.includes(l) && w(l) < body * 6).map(l => l.art));
    const ys = levels((rules.length ? rules : across).map(cy)), R = ys.length - 1, C = xs.length - 1;
    if (R < 2 || C < 2 || R > 40 || C > 14) continue;
    const top = (r, c) => covered(across.filter(l => Math.abs(cy(l) - ys[r]) < 2.2).map(l => [l.x0, l.x1]), xs[c], xs[c + 1]);
    const left = (r, c) => covered(down.filter(l => Math.abs(cx(l) - xs[c]) < 2.2).map(l => [l.y0, l.y1]), ys[r], ys[r + 1]);
    const all = n => Array.from({ length: n }, (_, i) => i);
    if (!all(C).every(c => top(0, c) && top(R, c)) || !all(R).every(r => left(r, 0) && left(r, C))) continue;
    // cells without a rule between them are one cell
    const owner = new Map(), cells = [];
    for (const r of all(R)) for (const c of all(C)) {
      if (owner.has(`${r},${c}`)) continue;
      let cs = 1, rs = 1;
      while (c + cs < C && !left(r, c + cs)) cs++;
      while (r + rs < R && all(cs).every(k => !top(r + rs, c + k))) rs++;
      const cell = { r, c, rs, cs, x0: xs[c], x1: xs[c + cs], y0: ys[r], y1: ys[r + rs] };
      for (const i of all(rs)) for (const k of all(cs)) owner.set(`${r + i},${c + k}`, cell);
      cells.push(cell);
    }
    if (cells.length < 4) continue;
    const holds = (cell, x, y) => x > cell.x0 && x < cell.x1 && y > cell.y0 && y < cell.y1;
    const full = cells.filter(cell => glyphs.some(g => !g.space && holds(cell, cx(g), g.y - g.s * 0.3))).length;
    if (full < cells.length * 0.6) continue;
    const box = { x0: xs[0], x1: xs[C], y0: ys[0], y1: ys[R] }, lines = new Set(group.items.map(r => r.art).filter(a => !inner.has(a)));
    // shading behind the cells
    for (const a of art) if (!a.curved && a.pts.length <= 5 && a.x0 > box.x0 - 2 && a.x1 < box.x1 + 2 && a.y0 > box.y0 - 2 && a.y1 < box.y1 + 2 && w(a) > body && h(a) > body * 0.9) lines.add(a);
    grids.push({ ...box, rows: R, cells, lines, holds });
  }
  return grids;
}
