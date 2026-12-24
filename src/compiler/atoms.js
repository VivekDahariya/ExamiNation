/*
 * Evidence -> two-dimensional building blocks.
 *
 * Bars become fractions, roots or answer blanks; marks above a letter become
 * accents; bracket pieces become one bracket; connected artwork becomes a
 * figure. Anything that cannot be explained is reported, never dropped.
 */
import { ACCENTS, BRACKET_PIECES } from "./symbols.js";

const w = b => b.x1 - b.x0, h = b => b.y1 - b.y0;
export const union = list => list.reduce((a, b) => ({
  x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1),
}), { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity });
const near = (a, b, d) => !(a.x1 + d < b.x0 || b.x1 + d < a.x0 || a.y1 + d < b.y0 || b.y1 + d < a.y0);
const cx = b => (b.x0 + b.x1) / 2, cy = b => (b.y0 + b.y1) / 2;
const holds = (r, b) => cx(b) >= r.x0 && cx(b) <= r.x1 && cy(b) >= r.y0 && cy(b) <= r.y1;

export function cluster(boxes, d) {
  const out = [];
  for (const box of boxes) {
    let group = { ...union([box]), items: [box] };
    for (let hit; (hit = out.filter(g => near(g, group, d))).length;) {
      for (const g of hit) out.splice(out.indexOf(g), 1);
      const items = [...hit.flatMap(g => g.items), ...group.items];
      group = { ...union(items), items };
    }
    out.push(group);
  }
  return out;
}

/** Bracket heights of the common web maths fonts, for files that do not let the browser measure them. */
const TALL_FONT = { 1: [0.85, 0.35], 2: [1.15, 0.65], 3: [1.45, 0.95], 4: [1.75, 1.25] };

export function glyphNode(g) {
  const size = g.top == null && /^[()[\]{}]$/.test(g.ch ?? "") ? TALL_FONT[g.font?.match(/(?:MathJax|KaTeX)_Size([1-4])/)?.[1]] : null;
  const box = size ? { y0: g.y - size[0] * g.s, y1: g.y + size[1] * g.s } : g.top == null ? null : { y0: g.y - g.top * g.s, y1: g.y + g.bottom * g.s };
  if (/[∑∏∫∮]/.test(g.ch ?? "")) return { t: "g", ch: g.ch, x0: g.x0, x1: g.x1, ...(box ?? { y0: g.y - g.s * 0.8, y1: g.y + g.s * 0.28 }), y: g.y, s: g.s, it: g.it, bd: g.bd, font: g.font, src: [g] };
  const tall = /[()[\]{}|∣]/.test(g.ch ?? "");
  if (box && h(box) > g.s * 1.5) return { t: "g", ch: g.ch, x0: g.x0, x1: g.x1, ...box, y: cy(box) + g.s * 0.25, s: g.s, tall: h(box), src: [g] };
  const low = /[acemnorsuvwxzαειικνοπρστυωgpqyηγχμ+=−\-~∼<>→←]/.test(g.ch ?? "");
  return { t: "g", ch: g.ch, x0: g.x0, x1: g.x1, y: g.y, s: g.s, it: g.it, bd: g.bd, font: g.font,
    y0: g.y - g.s * (tall ? 0.76 : low ? 0.5 : 0.7), y1: g.y + g.s * (tall ? 0.24 : /[gjpqyηγχμρβφψ,;Q]/.test(g.ch ?? "") ? 0.22 : 0.02), src: [g] };
}

/* ---------- strokes that belong to formulas ---------- */

const isBar = (a, em) => h(a) <= Math.max(1.3, em * 0.11) && w(a) > h(a) * 1.8 && w(a) > em * 0.2;

/** A root sign drawn as one outline: long flat top, lowest point near the left. */
function rootOutline(a, em) {
  if (h(a) < em * 0.5 || h(a) > em * 4 || w(a) < em * 0.6) return null;
  const top = a.pts.filter(p => p[1] < a.y0 + em * 0.14), bottom = a.pts.filter(p => p[1] > a.y1 - em * 0.12);
  if (!top.length || !bottom.length) return null;
  const reach = Math.max(...top.map(p => p[0])), start = Math.min(...top.map(p => p[0]));
  const low = Math.max(...bottom.map(p => p[0]));
  const corner = a.pts.some(p => p[0] > a.x1 - em * 0.3 && p[1] > a.y0 + em * 0.35);
  if (corner || reach < a.x1 - em * 0.2 || low > a.x0 + em * 0.9 || start > a.x0 + em * 1.4) return null;
  return { x0: Math.max(start, low), x1: a.x1, y: a.y0 };
}

/** Arrow above a letter: the head is where the points spread vertically. */
function overArrow(group, em) {
  if (h(group) > em * 0.8 || h(group) < em * 0.12 || w(group) < em * 0.35) return null;
  const pts = group.items.flatMap(i => i.pts ?? []);
  const spread = side => { const v = pts.filter(side).map(p => p[1]); return v.length ? Math.max(...v) - Math.min(...v) : 0; };
  const left = spread(p => p[0] < group.x0 + w(group) * 0.3), right = spread(p => p[0] > group.x1 - Math.max(w(group) * 0.35, em * 0.3));
  // the shaft of an arrow meets its head in the middle
  const middle = side => { const v = pts.filter(side).map(p => p[1]); return (Math.max(...v) + Math.min(...v)) / 2; };
  return right > em * 0.12 && right > left * 1.8 && Math.abs(middle(p => p[0] < group.x0 + w(group) * 0.3) - middle(p => p[0] > group.x1 - Math.max(w(group) * 0.35, em * 0.3))) < right * 0.3;
}

/** A small hat: one peak in the middle, both ends low. */
function overHat(a, em) {
  if (h(a) < em * 0.1 || h(a) > em * 0.4 || w(a) < em * 0.25 || w(a) > em * 0.9 || w(a) < h(a) * 1.4) return false;
  const top = a.pts.filter(p => p[1] < a.y0 + h(a) * 0.15), low = side => a.pts.some(p => p[1] > a.y0 + h(a) * 0.6 && side(p[0]));
  return top.length > 0 && top.every(p => Math.abs(p[0] - cx(a)) < w(a) * 0.2) && low(x => x < a.x0 + w(a) * 0.2) && low(x => x > a.x1 - w(a) * 0.2);
}

/* ---------- figures ---------- */

/** Lines of running text. Their letters never become labels of a drawing. */
function sentenceBands(nodes, body, markers) {
  const rows = new Map();
  for (const n of nodes) if (Math.abs(n.s - body) < body * 0.15 && /[A-Za-z]/.test(n.ch ?? "")) {
    const k = [...rows.keys()].find(y => Math.abs(y - n.y) < body * 0.12) ?? n.y;
    if (!rows.has(k)) rows.set(k, []);
    rows.get(k).push(n);
  }
  const bands = [], others = [];
  for (const [y, list] of rows) {
    list.sort((a, b) => a.x0 - b.x0);
    let run = [];
    const text = () => run.map((n, i) => (i && n.x0 - run[i - 1].x1 > body * 0.17 ? " " : "") + n.ch).join("");
    const optionLine = () => nodes.some(n => markers.has(n.src[0]) && Math.abs(n.y - y) < body * 0.4 && n.x0 < run[0].x0 + body * 2 && run[0].x0 - n.x1 < body * 4) && /[a-z]{4}/.test(text());
    const flush = () => {
      if (!run.length) return;
      const band = { x0: run[0].x0 - body, x1: run.at(-1).x1 + body, y0: y - body * 1.35, y1: y + body * 0.95, base: y };
      if (run.length >= 18 || optionLine()) bands.push(band); else if (/[a-z]{2}/.test(text())) others.push(band);
      run = [];
    };
    for (const n of list) { if (run.length && n.x0 - run.at(-1).x1 > body * 4) flush(); run.push(n); }
    flush();
  }
  // the short last line of a paragraph starts at the same margin as the line above it
  for (let more = true; more;) {
    more = false;
    for (const o of [...others]) if (bands.some(b => Math.abs(o.x0 - b.x0) < body * 1.2 && Math.abs(o.base - b.base) < body * 3.6)) { bands.push(o); others.splice(others.indexOf(o), 1); more = true; }
  }
  return bands;
}

function findFigures(nodes, art, images, body, markers, extra) {
  const bands = sentenceBands(nodes, body, markers);
  const across = (b, r) => cx(b) > r.x0 && cx(b) < r.x1;
  const onLine = b => bands.some(r => across(b, r) && cy(b) > r.base - body * 1.05 && cy(b) < r.base + body * 0.35);
  const inText = b => bands.some(r => across(b, r) && cy(b) > r.y0 && cy(b) < r.y1);
  const onBase = nodes.filter(n => bands.some(r => across(n, r) && Math.abs(n.y - r.base) < body * 0.3)), base = new Set(onBase);
  const lineBars = art.filter(a => isBar(a, body) && onLine(a));
  // letters of a sentence, their scripts and accents, and the fractions standing in it
  const isText = n => base.has(n) || (inText(n) && (/[^\p{L}\p{N}]/u.test(n.ch ?? "x") || (n.s < body * 0.84 && onBase.some(o => near(o, n, body * 0.15))) || lineBars.some(a => n.x1 > a.x0 - 1 && n.x0 < a.x1 + 1 && Math.abs(cy(n) - cy(a)) < body * 1.1)));
  const odd = [], figures = [...extra];
  for (const im of images) {
    if (h(im) > body * 2.3 && w(im) > body * 1.5) figures.push({ ...im, raster: true });
    else if (nodes.some(n => near(n, im, body * 0.3)) || h(im) > body * 0.5 || w(im) < body * 15) odd.push(im); // only a long thin line is decoration
  }
  // the two strokes of a tall |x| standing in a line
  const enclosed = (a, o) => h(a) < body * 3.2 && Math.abs(o.x0 - a.x0) < body * 6 && nodes.some(n => n.s > body * 0.85 && cx(n) > Math.min(a.x0, o.x0) && cx(n) < Math.max(a.x0, o.x0) && n.y > a.y0 && n.y < a.y1) && !art.some(p => p !== a && p !== o && !isBar(p, body) && w(p) >= body * 0.12 && near(p, union([a, o]), 0));
  const twin = a => w(a) < body * 0.12 && art.some(o => o !== a && w(o) < body * 0.12 && Math.abs(o.y0 - a.y0) < 1 && Math.abs(o.y1 - a.y1) < 1 && Math.abs(o.x0 - a.x0) < body * 14 && (onLine(a) || enclosed(a, o)));
  const loose = art.filter(a => !(isBar(a, body) && inText(a)) && !(h(a) < body * 2.6 && inText(a)) && !twin(a));
  for (const c of cluster(loose, body * 0.12)) {
    // a root sign alone is no drawing, also when its small hook is a stroke of its own
    const sign = c.items.find(i => rootOutline(i, body));
    // nor is one with a fraction under it, or one drawn twice
    const under = i => i.x0 > sign.x0 - 1 && i.x1 < sign.x1 + 1 && i.y0 > sign.y0 - 1 && i.y1 < sign.y1 + 1 && (isBar(i, body) || i.x1 < sign.x0 + body * 0.9);
    const only = sign && c.items.every(i => i === sign || under(i) || (i.x1 < sign.x0 + body * 0.3 && w(i) < body * 0.6 && i.y0 > sign.y0 + h(sign) * 0.3));
    const real = c.items.some(i => h(i) > body * 0.5) && !only;
    if (real && h(c) > body * 2.2 && w(c) > body * 1.6) figures.push(c);
  }
  // dashed lines are drawn only in diagrams: everything standing around one is the diagram
  const dashes = art.filter(a => isBar(a, body) && w(a) < body * 0.9);
  for (const row of cluster(dashes, body * 0.6)) if (row.items.length >= 5 && h(row) < body * 0.2 && !onLine(row)) {
    const around = cluster([row, ...art.filter(a => !row.items.includes(a) && !onLine(a))], body * 0.6).find(c => c.items.includes(row));
    if (h(around) > body * 1.5) figures.push(union([around]));
  }
  // a pair of tall drawn brackets encloses one diagram
  const curves = cluster(loose, body * 0.12).filter(c => h(c) > body * 5 && w(c) < body * 3);
  for (const a of curves) for (const b of curves) if (b.x0 - a.x1 > body * 4 && Math.abs(a.y0 - b.y0) < 3 && Math.abs(a.y1 - b.y1) < 3 && a.items.some(i => i.curved) && b.items.some(i => i.curved)) figures.push(union([a, b]));
  if (!figures.length) return { figures, odd, inText, onLine, split: false };
  const inkOf = f => { const own = art.filter(a => holds(f, a)); return own.length ? own : [union([f])]; };
  let merged = cluster(figures, body * 0.2).map(c => ({ ...c, parts: inkOf(c), raster: c.items.every(i => i.raster) }));
  // the words of an option stay words even when a drawing ends close to them
  const worded = new Set();
  for (const m of nodes.filter(n => markers.has(n.src[0]) && /[).]/.test(n.ch ?? ""))) {
    const chain = [];
    let edge = m.x1;
    const level = [...nodes.filter(n => !markers.has(n.src[0]) && Math.abs(n.y - m.y) < body * 0.15), ...art.filter(a => isBar(a, body) && Math.abs(cy(a) - m.y + body * 0.25) < body * 0.3)];
    for (const n of level.filter(n => n.x0 > m.x0).sort((a, b) => a.x0 - b.x0)) { if (n.x0 - edge > body * 1.6) break; chain.push(n); edge = n.x1; }
    if (!chain.some(n => loose.some(a => !isBar(a, body) && near(a, n, body * 0.4)))) for (const n of nodes) if (chain.includes(n) || (!markers.has(n.src[0]) && cx(n) > m.x1 && cx(n) < edge && Math.abs(n.y - m.y) < body * 1.3)) worded.add(n);
  }
  // Labels join the drawing they are closest to; a letter between two pieces of one drawing joins the pieces.
  const gap = (f, b) => Math.max(f.x0 - b.x1, b.x0 - f.x1, 0) + Math.max(f.y0 - b.y1, b.y0 - f.y1, 0);
  const away = (f, b) => f.parts.reduce((m, p) => Math.min(m, gap(p, b)), Infinity);
  const words = cluster(nodes.filter(n => !markers.has(n.src[0])).map(n => ({ x0: n.x0 - body * 0.1, x1: n.x1 + body * 0.1, y0: n.y0 + body * 0.05, y1: Math.max(n.y1 - body * 0.05, n.y0 + body * 0.1), n })), 0).map(c => c.items.map(i => i.n));
  // in "List-I / List-II" questions the entry labels are barriers as well
  const spell = word => [...word].sort((a, b) => a.x0 - b.x0).map(n => n.ch).join("");
  const entries = words.filter(w => /^(List|Column)[-–−]?I{1,2}$/i.test(spell(w))).length >= 2 ? new Set(words.filter(w => /^\([P-T1-5]\)$/.test(spell(w))).flat()) : new Set();
  const labels = nodes.filter(n => markers.has(n.src[0]) || entries.has(n)), covers = box => labels.some(m => holds(box, m));
  const join = (b, reach) => {
    const near_ = merged.filter(f => near(f, b, reach(f))).sort((p, q) => away(p, b) - away(q, b));
    if (!near_.length) return;
    if (covers(union([near_[0], b])) && !covers(near_[0])) return;
    const touching = near_.filter((f, i) => !i || (!f.raster && near(f, b, body * 0.32) && !covers(union([near_[0], f, b]))));
    Object.assign(touching[0], union([...touching, b]), { parts: [...touching.flatMap(f => f.parts), union([b])] });
    if (touching.length > 1) merged = merged.filter(f => !touching.slice(1).includes(f));
  };
  const free = nodes.filter(n => !markers.has(n.src[0]) && !entries.has(n) && !worded.has(n) && !isText(n));
  let split = false;
  // touching parts first, wider gaps afterwards
  for (let k = 0; k < 8; k++) {
    const tight = k < 4;
    for (const a of loose) join(a, f => body * (f.raster ? 0.1 : tight ? 0.35 : 0.7));
    for (const n of free) join(n, f => (f.raster ? -body * 0.1 : tight || n.s < body * 0.95 ? body * 0.35 : body * 0.8));
    // a word is either a label or text, never half of each
    split = false;
    for (const word of words) for (const f of merged) {
      const inside = word.filter(n => holds(f, n)).length;
      if (!inside || inside === word.length || f.raster) continue;
      if (word.some(n => worded.has(n) || base.has(n))) split = true; else if (!covers(union([f, ...word]))) Object.assign(f, union([f, ...word])); else split = true;
    }
  }
  // a short label standing alone near a drawing belongs to it, even with a wider gap
  const alone = word => word.length <= 12 && word.every(n => free.includes(n)) && !nodes.some(n => !word.includes(n) && Math.abs(n.y - word[0].y) < body * 0.4 && !merged.some(f => holds(f, n)) && !markers.has(n.src[0]) && Math.max(n.x0 - Math.max(...word.map(m => m.x1)), Math.min(...word.map(m => m.x0)) - n.x1) < body * (word.length <= 4 ? 6 : 3));
  for (const word of words) if (alone(word) && !merged.some(f => holds(f, word[0]))) {
    const box = union(word), own = merged.filter(f => !f.raster && away(f, box) < body * (word.length <= 4 ? 2.6 : 1.6) && !covers(union([f, box]))).sort((p, q) => away(p, box) - away(q, box))[0];
    if (own) Object.assign(own, union([own, box]));
  }
  merged = cluster(merged, -0.5);
  if (merged.some(covers)) split = true;
  // a picture lying under printed sentences is a page background, not a diagram
  if (merged.some(f => f.raster && bands.some(b => b.y0 > f.y0 - body * 0.5 && b.y1 < f.y1 + body * 0.5 && b.x0 < f.x1 && b.x1 > f.x1 + body))) split = true;
  // a formula that continues inside a drawing cannot be typed
  for (const f of merged.filter(f => h(f) < body * 4.5)) {
    const inside = nodes.filter(n => holds(f, n) && n.s > body * 0.85), outside = nodes.filter(n => !holds(f, n) && !markers.has(n.src[0]) && n.s > body * 0.85 && /[\p{L}\p{N})]/u.test(n.ch ?? ""));
    if (outside.some(n => Math.max(n.x0 - f.x1, f.x0 - n.x1) < body * 1.2 && Math.max(n.x0 - f.x1, f.x0 - n.x1) > -1 && inside.some(i => Math.abs(i.y - n.y) < body * 0.1))) split = true;
  }
  return { figures: merged.map(f => ({ t: "fig", ...union([f]) })), odd, inText, onLine, split };
}

const left0 = bar => bar.x0left ?? bar.x0;

/* ---------- assembling ---------- */

export function buildAtoms(evidence, body, markers = new Set()) {
  const extra = [];
  for (let round = 0; ; round++) {
    const result = assemble(evidence, body, markers, extra);
    if (!result.loose.length || round === 8) return result;
    extra.push(...result.loose);
  }
}

function assemble({ glyphs, art, images }, body, markers, extra) {
  let nodes = glyphs.filter(g => !g.space && g.s > 2 && g.ch !== "\u200b" && g.ch !== "\u2060").map(glyphNode);
  const problems = [];
  const { figures, odd, inText, onLine, split } = findFigures(nodes, art, images, body, markers, extra);
  if (split) problems.push("text runs into a drawing");
  const loose = [];
  const inFigure = b => figures.some(f => holds(f, b));
  nodes = nodes.filter(n => markers.has(n.src[0]) || !inFigure(n));
  let strokes = art.filter(a => !inFigure(a));
  if (odd.filter(o => !inFigure(o)).length) problems.push("symbol drawn as a picture");
  for (const n of nodes.filter(n => n.ch == null)) {
    if (!inText(n) && figures.some(f => near(f, n, body * 2.5))) loose.push(union([n])); else problems.push("character without a readable code");
  }
  if (glyphs.some(g => g.tilted && !g.space && !inFigure(glyphNode(g)))) problems.push("rotated text");
  nodes = nodes.filter(n => n.ch != null);

  const take = (list, from = nodes) => { const set = new Set(list); return from.filter(n => !set.has(n)); };

  // a slash printed through a relation negates it
  for (const slash of nodes.filter(n => n.ch === "\u0338")) {
    const rel = nodes.find(n => n.ch === "=" && Math.abs(n.y - slash.y) < body * 0.2 && slash.x0 > n.x0 - body && slash.x0 < n.x1 + 1);
    if (!rel) { problems.push("unmatched negation"); continue; }
    nodes = take([slash, rel]);
    nodes.push({ ...rel, ch: "≠", src: [...rel.src, ...slash.src] });
  }
  // reaction arrows assembled from shaft pieces and heads
  if (nodes.some(n => /^[⎯⇀↽]$/.test(n.ch))) {
    for (const c of cluster(nodes.filter(n => /^[⎯⇀↽→]$/.test(n.ch)).map(n => ({ x0: n.x0, x1: n.x1, y0: n.y - n.s * 0.3, y1: n.y - n.s * 0.2, n })), body * 0.35)) {
      const group = c.items.map(i => i.n), has = ch => group.find(n => n.ch === ch);
      if (group.length === 1 && has("→")) continue;
      // half an arrow alone over a letter is the arrow of a vector
      if (group.length === 1 && has("⇀") && nodes.some(n => /^\p{L}$/u.test(n.ch ?? "") && cx(group[0]) > n.x0 - body * 0.3 && cx(group[0]) < n.x1 + body * 0.3 && n.y - group[0].y > body * 0.4 && n.y - group[0].y < body * 1.05)) { nodes = take(group); nodes.push({ ...group[0], ch: "→" }); continue; }
      const ch = has("⇀") && has("↽") ? "⇌" : has("→") && !has("⇀") && !has("↽") ? "→" : null;
      if (!ch) { problems.push("arrow without a head"); continue; }
      const main = has("→") ?? { ...group[0], y: (Math.min(...group.map(n => n.y)) + Math.max(...group.map(n => n.y))) / 2 };
      nodes = take(group);
      nodes.push({ ...main, ch, ...union(group), y: main.y, src: group.flatMap(n => n.src) });
    }
  }
  // some fonts place the arrow by its own baseline, others share the baseline of the letter below it
  const raised = n => /^mt-?extra/i.test(n.font ?? "") || n.ch === "→";
  const lonely = n => !nodes.some(o => o !== n && Math.abs(o.y - n.y) < n.s * 0.2 && Math.max(o.x0 - n.x1, n.x0 - o.x1) < n.s);
  // long arrows are printed as several overlapping pieces that end in a head
  const parts = nodes.filter(n => n.ch === "\u20d6" || n.ch === "\u20d7").sort((a, b) => a.x0 - b.x0);
  while (parts.length) {
    const group = [parts.shift()];
    for (let k = 0; k < parts.length;) {
      const last = group.at(-1), next = parts[k];
      if (Math.abs(next.y - last.y) < body * 0.1 && next.x0 <= last.x1 + (last.ch === "\u20d6" ? body * 0.3 : body * 0.02)) { group.push(next); parts.splice(k, 1); } else k++;
    }
    const head = group.at(-1), x0 = group[0].x0, x1 = head.x1;
    if (head.ch !== "\u20d7") { problems.push("arrow without a head"); continue; }
    const letters = nodes.filter(n => /\p{L}/u.test(n.ch ?? "") && cx(n) > x0 - body * 0.15 && cx(n) < x1 + body * 0.15 && n.y - head.y > body * (raised(head) ? 0.4 : -0.05) && n.y - head.y < body * 1.05);
    const under = letters.filter(n => Math.abs(n.y - letters[0].y) < body * 0.1);
    if (group.length > 1 && under.length > 1) {
      nodes = take([...group, ...under]);
      nodes.push({ t: "over", cmd: "\\overrightarrow", body: under, ...union(under), y0: union(under).y0 - body * 0.35, y: under[0].y, s: under[0].s, src: [...under, ...group].flatMap(n => n.src), it: true });
    } else if (group.length > 1) {
      nodes = take(group);
      nodes.push({ ...head, x0, src: group.flatMap(g => g.src) });
    }
  }

  // some programs type the bar of a root as a row of minus signs
  for (const root of nodes.filter(n => n.ch === "√")) {
    const level = nodes.filter(n => /^[−–]$/.test(n.ch ?? "") && Math.abs(n.s - root.s) < root.s * 0.1 && n.x1 > root.x1 && n.y - n.s * 0.25 < root.y - root.s * 0.55 && n.y - n.s * 0.25 > root.y - root.s * 1.7).sort((a, b) => a.x0 - b.x0);
    const first = level.filter(n => n.x0 < root.x1 + root.s * 0.15).sort((a, b) => Math.abs(a.x0 - root.x1) - Math.abs(b.x0 - root.x1))[0];
    if (!first) continue;
    const bar = [first];
    for (let more = true; more;) { more = false; for (const n of level) if (!bar.includes(n) && Math.abs(n.y - first.y) < 0.5 && bar.some(b => n.x0 < b.x1 + root.s * 0.05 && n.x1 > b.x0 - root.s * 0.05)) { bar.push(n); more = true; } }
    const box = union(bar), y = first.y - first.s * 0.25;
    nodes = take(bar);
    root.src = [...root.src, ...bar.flatMap(n => n.src)];
    strokes = [...strokes, { x0: root.x1, x1: box.x1 - root.s * 0.06, y0: y - 0.25, y1: y + 0.25, pts: [[root.x1, y], [box.x1, y]], curved: false, path: -1 }];
  }

  // a long arrow can be typed as a minus sign running into an arrow
  for (const arrow of nodes.filter(n => n.ch === "→")) {
    const shaft = nodes.find(n => n.ch === "−" && Math.abs(n.y - arrow.y) < 0.5 && Math.abs(n.s - arrow.s) < 0.5 && n.x0 < arrow.x0 && n.x1 > arrow.x0 - arrow.s * 0.02);
    if (!shaft) continue;
    nodes = take([shaft, arrow]);
    const long = { ...arrow, x0: shaft.x0, src: [...shaft.src, ...arrow.src] };
    // above two or more letters it is the arrow of a vector between two points
    const under = nodes.filter(n => /\p{L}/u.test(n.ch ?? "") && cx(n) > long.x0 && cx(n) < long.x1 && n.y - long.y > long.s * 0.4 && n.y - long.y < long.s * 1.15);
    if (under.length > 1 && under.every(n => Math.abs(n.y - under[0].y) < body * 0.1)) {
      nodes = take(under);
      nodes.push({ t: "over", cmd: "\\overrightarrow", body: under, ...union(under), y0: union(under).y0 - body * 0.35, y: under[0].y, s: under[0].s, src: [...under.flatMap(n => n.src), ...long.src], it: true });
    } else nodes.push(long);
  }
  // a dash stretched beyond any minus sign is a line
  for (const n of nodes.filter(n => n.src?.[0]?.cut && /^[−–—]$/.test(n.ch ?? "") && w(n) > n.s * 1.1)) {
    nodes = take([n]);
    const y = n.y - n.s * 0.25;
    strokes = [...strokes, { x0: n.x0, x1: n.x1, y0: y - 0.25, y1: y + 0.25, pts: [[n.x0, y], [n.x1, y]], curved: false, path: -1 }];
  }
  // a Greek letter borrowed from another font keeps its full size inside a small script; the letters on its baseline tell its real size
  for (const n of nodes.filter(n => n.t === "g" && /[\p{Script=Greek}∞]/u.test(n.ch ?? "") && n.s > body * 0.84)) {
    const mates = nodes.filter(o => o !== n && o.t === "g" && Math.abs(o.y - n.y) < body * 0.03 && Math.max(o.x0 - n.x1, n.x0 - o.x1) < body * 0.12 && !/^[|∣]$/.test(o.ch ?? ""));
    if (mates.length && mates.every(o => o.s < body * 0.84)) n.s = mates[0].s;
  }

  // the limits of an integral or a sum can be printed as large as the text
  for (const op of nodes.filter(n => /^[∑∏∫∮]$/.test(n.ch ?? ""))) for (const n of nodes) {
    if (n.t !== "g" || n === op || n.s <= body * 0.84 || Math.abs(cx(n) - cx(op)) > body * 0.9) continue;
    const off = Math.abs(n.y - n.s * 0.3 - cy(op)), beyond = n.y < cy(op) ? op.y0 - n.y : n.y - n.s * 0.7 - op.y1;
    if (beyond < -body * 0.45 || off > h(op) / 2 + body * 1.6) continue;
    if (nodes.some(o => o !== n && o.s > body * 0.84 && Math.abs(o.y - n.y) < body * 0.1 && Math.max(o.x0 - n.x1, n.x0 - o.x1) < body * 0.8)) continue;
    n.s = body * 0.72;
  }

  // a tall |x| can be typed as short strokes standing on each other
  for (const first of nodes.filter(n => /^[|∣]$/.test(n.ch ?? "")).sort((a, b) => a.y - b.y)) {
    if (!nodes.includes(first)) continue;
    const group = [first];
    for (let hit; (hit = nodes.find(n => !group.includes(n) && /^[|∣]$/.test(n.ch ?? "") && Math.abs(n.x0 - first.x0) < 0.4 && n.y > first.y && group.some(g => Math.abs(n.y - g.y) < n.s * 1.1)));) group.push(hit);
    if (group.length < 2) continue;
    const box = union(group);
    nodes = take(group);
    nodes.push({ ...first, ...box, y: cy(box) + body * 0.25, tall: h(box) > body * 1.4 ? h(box) : 0, src: group.flatMap(n => n.src) });
  }

  // tall brackets made of stacked pieces
  const pieces = nodes.filter(n => n.ch in BRACKET_PIECES).sort((a, b) => a.x0 - b.x0 || a.y - b.y);
  while (pieces.length) {
    const first = pieces.shift(), group = [first];
    for (let hit; (hit = pieces.findIndex(p => Math.abs(p.x0 - first.x0) < body * 0.2 && group.some(g => Math.abs(g.y - p.y) < first.s * 1.3))) >= 0;) group.push(...pieces.splice(hit, 1));
    if (!group.some(g => /[⎛⎞⎡⎤⎧⎫]/.test(g.ch)) || !group.some(g => /[⎝⎠⎣⎦⎩⎭]/.test(g.ch))) problems.push("incomplete bracket");
    const ch = group.map(g => BRACKET_PIECES[g.ch]).find(Boolean) ?? "{", box = union(group);
    nodes = take(group);
    nodes.push({ t: "g", ch, x0: box.x0, x1: box.x1, y0: box.y0 + first.s * 0.1, y1: box.y1, y: (box.y0 + box.y1) / 2 + body * 0.25, s: body, tall: h(box), src: group.flatMap(g => g.src) });
  }

  // the dot of an i can be stored on its own
  for (const dot of nodes.filter(n => n.ch === "\u0307")) {
    const i = nodes.find(n => /^[ij]$/.test(n.ch ?? "") && Math.abs(n.y - dot.y) < dot.s * 0.1 && Math.abs(n.x1 - cx(dot)) < dot.s * 0.12);
    if (i) { nodes = take([dot, i]); nodes.push({ ...i, src: [...i.src, ...dot.src] }); }
  }

  // accents printed as separate characters
  for (const a of nodes.filter(n => n.ch in ACCENTS)) {
    // combining marks have no width of their own, so their slot is only a hint
    const combining = a.ch === "\u20d7" && !raised(a) && nodes.filter(n => n !== a && n.t === "g" && /\p{L}/u.test(n.ch) && Math.abs(n.y - a.y) < a.s * 0.6).sort((p, q) => Math.abs(cx(p) - cx(a)) - Math.abs(cx(q) - cx(a)))[0];
    const base = combining && Math.abs(cx(combining) - cx(a)) < a.s * 0.75 ? combining : nodes.filter(n => n !== a && n.t !== "acc" && !(n.ch in ACCENTS) && /\p{L}/u.test(n.ch ?? "") && cx(a) > n.x0 - a.s * 0.12 && cx(a) < n.x1 + a.s * 0.3 && n.y - a.y > a.s * (raised(a) ? 0.4 : -0.08) && n.y - a.y < a.s * (a.ch === "→" ? 1.1 : raised(a) ? 1.05 : 0.95))
      .sort((p, q) => Math.abs(cx(p) - cx(a)) - Math.abs(cx(q) - cx(a)))[0];
    // a typed "^" is a hat only when it stands over its letter
    if (!base || (a.ch === "→" && !lonely(a)) || (a.ch === "^" && (cx(a) > base.x1 || a.y > base.y - a.s * 0.05 && a.x0 > base.x1 - a.s * 0.1))) continue;
    nodes = take([a, base]);
    nodes.push({ ...base, t: "acc", cmd: ACCENTS[a.ch], base, y0: Math.max(Math.min(base.y0, a.y0), base.y0 - base.s * 0.35), src: [...base.src, ...a.src] });
  }

  // reaction arrows drawn with strokes between two formulas
  for (const c of cluster(strokes.filter(a => h(a) < body * 0.7 && w(a) < body * 6), 1.2)) {
    if (w(c) < body * 1.1 || w(c) > body * 6 || h(c) > body * 0.8 || h(c) < body * 0.2) continue;
    const beside = side => nodes.some(n => n.s > body * 0.85 && Math.abs(n.y - body * 0.25 - cy(c)) < body * 0.35 && (side ? n.x0 - c.x1 : c.x0 - n.x1) > -1 && (side ? n.x0 - c.x1 : c.x0 - n.x1) < body * 1.3);
    if (!beside(0) || !beside(1)) continue;
    const shafts = c.items.filter(a => w(a) > w(c) * 0.55), rows = new Set(shafts.map(a => Math.round(cy(a) / 1.5)));
    const ch = rows.size >= 2 ? "⇌" : overArrow(c, body) ? "→" : null;
    if (!ch) continue;
    strokes = take(c.items, strokes);
    nodes.push({ t: "g", ch, drawn: true, x0: c.x0, x1: c.x1, y: cy(c) + body * 0.25, y0: c.y0, y1: c.y1, s: body, src: [] });
  }
  // conditions printed above and below a reaction arrow
  for (const arrow of nodes.filter(n => /^[→⇌⟶⇄]$/.test(n.ch ?? "") && n.s > body * 0.85)) {
    const axis = arrow.y - arrow.s * 0.25, side = up => {
      const close = nodes.filter(n => n !== arrow && n.t === "g" && n.s < body * 0.95 && !nodes.some(o => o !== arrow && o !== n && o.s > n.s * 1.1 && n.x0 - o.x1 > -body * 0.2 && n.x0 - o.x1 < body * 0.15 && Math.abs(o.y - arrow.y) < body * 0.2) && cx(n) > arrow.x0 - body * 0.6 && cx(n) < arrow.x1 + body * 0.6 && (up ? axis - n.y1 > -body * 0.1 && axis - n.y < body * 1.25 : n.y0 - axis > -body * 0.1 && n.y0 - axis < body * 0.9));
      const alone = close.length && !nodes.some(n => !close.includes(n) && n !== arrow && close.some(m => near(m, n, body * 0.4) && Math.abs(m.y - n.y) < body * 0.45));
      return alone ? close : [];
    };
    const over = side(true), under = side(false);
    if (!over.length && !under.length) continue;
    nodes = take([arrow, ...over, ...under]);
    nodes.push({ ...arrow, t: "arrow", over, under, x0: union([arrow, ...over, ...under]).x0, x1: union([arrow, ...over, ...under]).x1, src: [arrow, ...over, ...under].flatMap(n => n.src) });
  }

  // hats drawn above single letters
  for (const c of strokes.filter(a => overHat(a, body))) {
    const under = nodes.filter(n => n.t === "g" && /^\p{L}$/u.test(n.ch ?? "") && Math.abs(cx(n) - cx(c)) < body * 0.3 && w(c) < w(n) * 1.5 + 1 && n.y0 - c.y1 > -body * 0.35 && n.y0 - c.y1 < body * 0.3);
    if (under.length !== 1) continue;
    const [base] = under;
    nodes = take(under); strokes = take([c], strokes);
    nodes.push({ ...base, t: "acc", cmd: "\\hat", base, y0: Math.min(base.y0, c.y0) });
  }

  // arrows drawn above letters
  const small = strokes.filter(a => h(a) < body * 0.8 && w(a) < body * 8);
  for (const c of cluster(small, 0.6)) {
    if (!overArrow(c, body)) continue;
    const under = nodes.filter(n => cx(n) > c.x0 - body * 0.15 && cx(n) < c.x1 + body * 0.15 && n.y0 - c.y1 > -body * 0.35 && n.y0 - c.y1 < body * 0.5 && /\p{L}/u.test(n.ch ?? ""));
    if (!under.length || w(union(under)) < w(c) * 0.3) continue;
    nodes = take(under); strokes = take(c.items, strokes);
    const box = union([...under, c]);
    nodes.push({ t: "over", cmd: "\\overrightarrow", body: under, ...box, x0: union(under).x0, x1: union(under).x1, y: under[0].y, s: under[0].s, src: under.flatMap(n => n.src), it: true });
  }

  // bars, narrowest first so nested fractions close before the ones around them
  const roots = [], bars = [];
  for (const a of strokes) { const r = rootOutline(a, body); if (r) { roots.push({ ...r, sign: [a] }); } else if (isBar(a, body)) bars.push(a); }
  // the small hook in front of a root can be drawn on its own, stroke by stroke
  for (const r of roots) {
    const o = r.sign[0], touch = (a, b) => a.pts.some(p => b.pts.some(q => Math.abs(p[0] - q[0]) < body * 0.12 && Math.abs(p[1] - q[1]) < body * 0.12));
    const hook = [];
    for (let more = true; more;) { more = false; for (const a of strokes) if (a !== o && !hook.includes(a) && w(a) < body * 0.6 && a.x0 > o.x0 - body * 0.8 && a.x1 < o.x0 + body * 0.3 && a.y0 > o.y0 + h(o) * 0.3 && a.y1 < o.y1 + 1.5 && [o, ...hook].some(b => touch(a, b))) { hook.push(a); more = true; } }
    if (!hook.length) continue;
    strokes = strokes.filter(a => !hook.includes(a));
    for (const a of hook) if (bars.includes(a)) bars.splice(bars.indexOf(a), 1);
    r.left = Math.min(...hook.map(a => a.x0));
  }
  // the same root is often drawn twice, as an outline and as separate strokes
  const partOfRoot = a => roots.some(r => { const o = r.sign[0]; return a === o || (a.x0 > o.x0 - 1.5 && a.x1 < o.x1 + 1.5 && a.y0 > o.y0 - 1.5 && a.y1 < o.y1 + 1.5 && (a.path === o.path || a.x1 < r.x0 + 1.5 || (Math.abs(cy(a) - r.y) < 1.4 && a.x1 > o.x1 - 1.5 && a.x0 > o.x0 + body * 0.2))); });
  strokes = strokes.filter(a => !bars.includes(a) && !partOfRoot(a));
  for (const b of bars.filter(partOfRoot)) bars.splice(bars.indexOf(b), 1);
  const barList = [];
  for (const b of bars.sort((p, q) => p.x0 - q.x0)) {
    const twin = barList.find(o => Math.abs(o.y - cy(b)) < 1 && b.x0 <= o.x1 + 0.8 && b.x1 >= o.x0 - 0.8);
    if (twin) { twin.x1 = Math.max(twin.x1, b.x1); twin.x0 = Math.min(twin.x0, b.x0); } else barList.push({ x0: b.x0, x1: b.x1, y: cy(b), sign: [] });
  }
  const taken = new Set();
  for (const bar of [...barList].sort((a, b) => a.y - b.y)) {
    // over a fraction the sign is taller: the bar of that fraction lies below, as long as the line of the root
    const over = n => barList.some(o => o !== bar && !o.root && Math.abs(o.x0 - bar.x0) < 1.5 && Math.abs(o.x1 - bar.x1) < 1.5 && o.y > bar.y + n.s && o.y < n.y + n.s * 0.2 && o.y > n.y - n.s);
    const sign = nodes.find(n => n.ch === "√" && !taken.has(n) && Math.abs(n.x1 - bar.x0) < n.s * 0.3 && bar.y < n.y && (bar.y > n.y - n.s * 1.6 || (bar.y > n.y - n.s * 3.6 && over(n))));
    const slant = strokes.filter(a => !isBar(a, body) && w(a) > body * 0.12 && h(a) > body * 0.45 && Math.abs(a.x1 - bar.x0) < body * 0.18 && Math.abs(a.y0 - bar.y) < body * 0.2);
    if (sign) { taken.add(sign); bar.root = true; bar.signNode = sign; bar.high = bar.y <= sign.y - sign.s * 1.6; }
    else if (slant.length) {
      const all = cluster(strokes.filter(a => a.x1 < bar.x0 + body * 0.2 && a.x0 > bar.x0 - body * 1.2), 0.8).find(c => c.items.includes(slant[0]));
      bar.root = true; strokes = take(all.items, strokes); bar.x0left = all.x0; bar.bottom = all.y1;
    }
  }
  // small vertical strokes are the bars of |x|
  const upright = strokes.filter(a => w(a) < body * 0.12 && h(a) > body * 0.6), paired = a => upright.some(o => o !== a && Math.abs(o.y0 - a.y0) < 1 && Math.abs(o.y1 - a.y1) < 1 && Math.abs(o.x0 - a.x0) > body * 0.25);
  for (const a of upright.filter(a => h(a) < body * 3.2 || (h(a) < body * 9 && paired(a)))) {
    const same = nodes.find(n => /^[|∣]$/.test(n.ch ?? "") && Math.abs(cx(n) - cx(a)) < 1.5 && n.y1 > a.y0 - 2 && n.y0 < a.y1 + 2);
    if (same) { strokes = take([a], strokes); same.y0 = Math.min(same.y0, a.y0); same.y1 = Math.max(same.y1, a.y1); same.tall = same.y1 - same.y0 > body * 1.4 ? same.y1 - same.y0 : 0; continue; }
    strokes = take([a], strokes);
    if (!paired(a)) { problems.push("stroke without a partner"); continue; }
    nodes.push({ t: "g", ch: "|", drawn: true, x0: a.x0, x1: a.x1, y0: a.y0, y1: a.y1, y: cy(a) + body * 0.25, s: body, tall: h(a) > body * 1.4 ? h(a) : 0, src: [] });
  }

  const lines = [...roots.map(r => ({ ...r, root: true, x0left: r.left ?? r.sign[0].x0, bottom: r.sign[0].y1 })), ...barList].sort((a, b) => (a.x1 - a.x0) - (b.x1 - b.x0));
  // a fraction bar printed inside a root closes before the root does
  const waits = bar => bar.root && lines.some(o => o !== bar && !o.root && o.x0 > bar.x0 - body * 0.2 && o.x1 < bar.x1 + body * 0.2 && o.y > bar.y + body * 0.3 && o.y < (bar.bottom ?? bar.signNode?.y1 ?? bar.y));
  const blanks = [];
  /** A short bar at the height of a minus sign, with the letters it stands between. */
  const dashAt = bar => {
    const level = n => Math.abs((n.t === "frac" ? n.axis : n.y - n.s * 0.3) - bar.y) < n.s * 0.14 && w(bar) > n.s * 0.4 && w(bar) < n.s * 0.8;
    const next = nodes.filter(n => level(n) && n.x0 - bar.x1 > -n.s * 0.1 && n.x0 - bar.x1 < n.s * 0.6).sort((a, b) => a.x0 - b.x0)[0];
    const last = nodes.filter(n => level(n) && bar.x0 - n.x1 > -n.s * 0.1 && bar.x0 - n.x1 < n.s * 0.12).sort((a, b) => b.x1 - a.x1)[0];
    return next && !nodes.some(n => /^[−–-]$/.test(n.ch ?? "") && Math.abs(cx(n) - cx(bar)) < n.s * 0.3 && Math.abs(n.y - next.y) < n.s * 0.2) ? { next, last } : null;
  };
  findMatrices([...lines, ...roots]);
  while (lines.length) {
    const bar = lines.splice(Math.max(0, lines.findIndex(b => !waits(b))), 1)[0];
    const inside = n => !(/^[|∣]$/.test(n.ch ?? "") && n.y0 < bar.y - body * 0.3 && n.y1 > bar.y + body * 0.3) && cx(n) > bar.x0 - body * 0.12 && cx(n) < bar.x1 + body * 0.12 && n.x0 > bar.x0 - body * 0.35 && n.x1 < bar.x1 + body * 0.35;
    // the limits of a sum or an integral stand clear of its sign
    const big = n => /^[∑∏∫∮]$/.test(n.ch ?? "");
    const limitOf = (n, got) => [...got].some(m => (big(n) || big(m)) && Math.min(n.s, m.s) < body * 0.84 && near(n, m, body * 0.35));
    // a comma behind the end of a root's line belongs to the sentence
    const free = nodes.filter(n => n !== bar.signNode && inside(n) && !(bar.root && /^[.,;:]$/.test(n.ch ?? "") && cx(n) > bar.x1));
    const grow = seeds => {
      const got = new Set(seeds);
      for (let more = true; more;) {
        more = false;
        const box = union([...got]);
        for (const n of nodes) if (!got.has(n) && free.includes(n) && (limitOf(n, got) || (n.y1 > box.y0 - body * 0.02 && n.y0 < box.y1 + body * 0.02)) && (cy(n) - bar.y) * (cy(box) - bar.y) > 0) { got.add(n); more = true; }
      }
      return [...got];
    };
    const below = free.filter(n => n.y0 - bar.y > -body * 0.22 && n.y0 - bar.y < Math.max(body, n.s) * (bar.high ? 0.9 : n.t === "g" && n.y0 > n.y - n.s * 0.6 ? 0.55 : 0.42) && cy(n) > bar.y);
    if (bar.root) {
      const body_ = below.length ? grow(below) : [];
      if (!body_.length) { const b = { x0: left0(bar), x1: bar.x1, y0: bar.y, y1: bar.y + body }; if (inText(b)) problems.push("empty root"); else loose.push(b); continue; }
      const left = bar.x0left ?? bar.signNode?.x0 ?? bar.x0;
      const index = nodes.filter(n => n.s < body * 0.75 && cx(n) > left - body * 0.5 && cx(n) < bar.x0 - body * 0.05 && n.y < bar.y + body * 0.75 && n.y > bar.y + n.s * 0.12 && n !== bar.signNode && !body_.includes(n) && n.x1 < bar.x0 + body * 0.1);
      const idx = index.length && index.every(n => n.x0 > left - body * 0.15) ? index : [];
      nodes = take([...body_, ...idx, bar.signNode]);
      let main = body_.reduce((a, b) => (b.s > a.s ? b : a));
      if (bar.signNode && main.s < bar.signNode.s * 0.86) main = bar.signNode;
      nodes.push({ t: "sqrt", ...(body_.length === 1 && body_[0].t === "frac" ? { axis: body_[0].axis } : {}), body: body_, index: idx, x0: left, x1: bar.x1, y0: bar.y, y1: union(body_).y1, y: main.y, s: main.s, src: [...body_.flatMap(n => n.src), ...idx.flatMap(n => n.src), ...(bar.signNode?.src ?? [])] });
      continue;
    }
    const above = free.filter(n => bar.y - n.y1 > -body * 0.22 && bar.y - n.y1 < body * 0.5 && cy(n) < bar.y);
    if (above.length && below.length) {
      const num = grow(above), den = grow(below), box = union([...num, ...den]);
      nodes = take([...num, ...den]);
      nodes.push({ t: "frac", num, den, x0: Math.min(bar.x0, box.x0), x1: Math.max(bar.x1, box.x1), y0: box.y0, y1: box.y1, axis: bar.y, y: bar.y + body * 0.25, s: Math.max(...num.map(n => n.s), ...den.map(n => n.s)), src: [...num, ...den].flatMap(n => n.src) });
    } else if (below.length && !above.length && w(bar) < body * 3 && below.every(n => n.y0 - bar.y < body * 0.3)) {
      const under = grow(below), box = union(under);
      nodes = take(under);
      nodes.push({ t: "over", cmd: "\\overline", body: under, ...box, y0: bar.y, y: under[0].y, s: under[0].s, src: under.flatMap(n => n.src), it: true });
    } else if (dashAt(bar)) {
      // some programs draw the minus sign instead of printing it
      const { next, last } = dashAt(bar), minus = !(last && /\p{L}/u.test(last.ch ?? "") && !last.it) && (next.t !== "g" || next.it || /[^A-Za-z]/.test(next.ch));
      if (minus) nodes.push({ t: "g", ch: "−", drawn: true, x0: bar.x0, x1: bar.x1, y: next.y, y0: next.y - next.s * 0.5, y1: next.y, s: next.s, src: [] }); else problems.push("dash drawn as a line");
    } else if (!above.length && w(bar) > body * 0.6 && w(bar) < body * 14) blanks.push({ t: "blank", x0: bar.x0, x1: bar.x1, y0: bar.y - body, y1: bar.y, y: bar.y - body * 0.12, s: body, src: [] });
    else if (above.length === 1 && /^[<>+]$/.test(above[0].ch ?? "") && w(bar) < above[0].s) {
      const n = above[0];
      nodes = take([n]);
      nodes.push({ ...n, ch: { "<": "≤", ">": "≥", "+": "±" }[n.ch] });
    }
    // words close above a line are underlined for emphasis; a numerator stands clear of its line
    else if (above.length && w(bar) < body * 60 && above.filter(n => n.t === "g" && n.s > body * 0.84).every(n => bar.y - n.y < n.s * 0.3)) { /* emphasis only */ }
    else if (above.length) problems.push("fraction without a denominator");
    else strokes.push({ ...bar, y0: bar.y, y1: bar.y });
  }
  nodes.push(...blanks);

  findMatrices([]);
  function findMatrices(open_) {
  // two or more rows inside one pair of brackets: a matrix
  for (const open of nodes.filter(n => n.t === "g" && /^[[(|∣]$/.test(n.ch))) {
    if (!nodes.includes(open)) continue;
    const close = nodes.filter(n => n.t === "g" && n !== open && ({ "[": "]", "(": ")", "|": "|", "∣": "∣" })[open.ch] === n.ch && n.x0 > open.x1 + body * 0.3 && Math.abs(n.y - open.y) < body * 0.25 && Math.abs((n.tall || 0) - (open.tall || 0)) < body * 0.6).sort((a, b) => a.x0 - b.x0)[0];
    if (!close || open_.some(b => cx(b) > open.x1 && cx(b) < close.x0 && b.y > Math.min(open.y0, open.y - body * 1.2) && b.y < Math.max(open.y1, open.y + body))) continue;
    const tall = Math.max(open.tall ?? 0, 0), reach = tall ? tall / 2 + body * 0.2 : body * 1.25, axis = open.y - body * 0.25;
    const inner = nodes.filter(n => n !== open && n !== close && cx(n) > open.x1 - 1 && cx(n) < close.x0 + 1 && Math.abs((n.t === "frac" ? n.axis : n.y - n.s * 0.3) - axis) < reach);
    const rows = [];
    for (const n of inner.filter(n => n.s > body * 0.85 || n.t === "frac").sort((a, b) => a.y - b.y)) { const r = rows.at(-1); if (r && n.y - r.y < body * 0.45) r.list.push(n); else rows.push({ y: n.y, list: [n] }); }
    const offsets = rows.map(r => r.y - open.y);
    const fits = tall > body * 1.7 ? rows.length >= 2 : rows.length === 2 && offsets[0] < -body * 0.35 && offsets[0] > -body * 1.0 && offsets[1] > body * 0.35 && offsets[1] < body * 1.0;
    if (!fits || rows.length > 5) continue;
    for (const n of inner) if (!rows.some(r => r.list.includes(n))) rows.reduce((a, r) => (Math.abs(r.y - n.y) < Math.abs(a.y - n.y) ? r : a)).list.push(n);
    const cells = rows.map(r => { const out = []; for (const n of r.list.sort((a, b) => a.x0 - b.x0)) { const last = out.at(-1); if (last && n.x0 - Math.max(...last.map(m => m.x1)) < body * 0.75) last.push(n); else out.push([n]); } return out; });
    if (new Set(cells.map(r => r.length)).size !== 1) { problems.push("uneven rows inside brackets"); continue; }
    nodes = take([open, close, ...inner]);
    const all = union([open, close, ...inner]);
    nodes.push({ t: "matrix", cells, open: open.ch, close: close.ch, ...all, axis, y: open.y, s: body, src: [open, close, ...inner].flatMap(n => n.src) });
  }
  }

  // a tall brace that is never closed: one definition per row
  for (const open of nodes.filter(n => n.ch === "{" && (n.tall > body * 1.7 || n.s > body * 1.6))) {
    const axis = cy(open), base = axis + body * 0.25;
    if (nodes.some(n => n.ch === "}" && n.x0 > open.x1 && Math.abs(cy(n) - axis) < body * 0.4 && h(n) > h(open) * 0.75)) continue;
    const right = nodes.filter(n => n !== open && n.x0 > open.x1 - body * 0.2 && (n.t === "frac" ? n.axis : cy(n)) > open.y0 - body * 0.35 && (n.t === "frac" ? n.axis : cy(n)) < open.y1 + body * (n.s < body * 0.84 ? 0.8 : 0.35)).sort((a, b) => a.x0 - b.x0);
    const middle = right.filter(n => Math.abs(n.y - base) < body * 0.22 && n.s > body * 0.85);
    // text level with the brace continues the sentence, unless it starts right beside the brace
    // or it starts after a clear gap behind the longest row
    const level = new Set(middle), others = right.filter(n => !level.has(n) && n.s > body * 0.85 && Math.abs((n.t === "frac" ? n.axis : cy(n)) - axis) > body * 0.6);
    const after = middle.find((n, i) => i && others.length && n.x0 - Math.max(...middle.slice(0, i).map(m => m.x1)) > body * 1.2 && others.every(o => o.x1 < n.x0));
    const end = after ? after.x0 : middle.length && middle[0].x0 - open.x1 > body * 1.5 && right.some(n => n.x0 < middle[0].x0) ? middle[0].x0 : Infinity;
    const inner = right.filter(n => n.x0 < end - 0.1), rows = [];
    for (const n of inner.filter(n => n.s > body * 0.85).sort((a, b) => a.y - b.y)) { const r = rows.at(-1); if (r && n.y - r.y < body * 0.45) r.list.push(n); else rows.push({ y: n.y, list: [n] }); }
    if (rows.length < 2 || rows.length > 5) { problems.push("piecewise definition"); continue; }
    for (const n of inner) if (!rows.some(r => r.list.includes(n))) rows.reduce((a, r) => (Math.abs(r.y - n.y) < Math.abs(a.y - n.y) ? r : a)).list.push(n);
    for (const r of rows) r.list.sort((a, b) => a.x0 - b.x0);
    const gaps = rows.flatMap(r => { let edge = r.list[0].x1; for (const n of r.list) { if (n.x0 - edge > body * 0.85) return [n.x0]; edge = Math.max(edge, n.x1); } return []; }), column = gaps.length ? Math.min(...gaps) : Infinity;
    const cells = rows.map(r => { const out = []; let edge = null; for (const n of r.list.sort((a, b) => a.x0 - b.x0)) { if (edge != null && out.length < 2 && (n.x0 - edge > body * 0.85 || (Math.abs(n.x0 - column) < body * 0.7 && n.x0 - edge > body * 0.12))) out.push([n]); else if (out.length) out.at(-1).push(n); else out.push([n]); edge = Math.max(edge ?? -Infinity, n.x1); } return out; });
    nodes = take([open, ...inner]);
    nodes.push({ t: "matrix", piecewise: true, cells, levels: rows.map(r => r.y), open: "{", close: "", ...union([open, ...inner]), axis, y: base, s: body, src: [open, ...inner].flatMap(n => n.src) });
  }

  const stray = strokes.filter(a => h(a) > 0.8 || w(a) > body);
  // a thin short stroke beside letters is a sign that was not understood
  if (strokes.some(a => !stray.includes(a) && w(a) > body * 0.3 && nodes.some(n => near(n, { x0: a.x0, x1: a.x1, y0: a.y0, y1: a.y1 }, body * 0.7)))) problems.push("short line drawn between letters");
  const barOf = head => art.find(a => isBar(a, body) && w(a) > body * 1.5 && Math.abs(cy(a) - cy(head)) < body * 0.3 && a.x1 > head.x0 - body * 0.5 && a.x0 < head.x0);
  for (const c of cluster(stray, body * 1.2)) {
    if (w(c) < body && h(c) < body && !onLine(c)) {
      // an arrowhead takes its shaft along; a small part beside a drawing belongs to the drawing
      const shaft = barOf(c), home = figures.find(f => near(f, c, body * 1.3));
      if (shaft && !onLine(shaft)) { loose.push(union([c, shaft])); continue; }
      if (home) { loose.push(union([c, home])); continue; }
    }
    if (c.items.filter(onLine).length > c.items.length * 0.3 || w(c) < body * 0.8) problems.push("artwork that is not part of a figure"); else loose.push(union([c]));
  }
  if (nodes.some(n => n.ch === "√")) problems.push("root sign without a line");
  return { nodes, figures, problems, loose };
}
