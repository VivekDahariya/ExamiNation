/*
 * PDF evidence -> examination.
 *
 * Rule for every question: it is published either completely as text and
 * typeset formulas (with diagrams as pictures), or completely as a picture of
 * the original. The two are never mixed.
 */
import { bodySize, median, readingOrder, removeFurniture, runs } from "./layout.js";
import { buildAtoms, union } from "./atoms.js";
import { findGrids } from "./grids.js";
import { joinLines, linePieces, toLines } from "./lines.js";
import { checkQuestion } from "./verifyQuestion.js";
import { countNumbers, findPictureOptions, mendNumbers } from "./pictureText.js";
import { findAnswerParts, subjectOf, findHeadings, findQuestions, findSolutions, findTitles, readInstructions, rowsOf } from "./structure.js";

const cx = b => (b.x0 + b.x1) / 2, cy = b => (b.y0 + b.y1) / 2;

/** The emptiest horizontal strip just above `y`: a safe place to cut between two questions. */
function cutAbove(page, region, y, body) {
  // notes written by hand can fill the space between two questions, so on a photograph only the lines of print count
  if (region.lead != null) {
    const letters = page.patches.filter(b => cx(b) > region.lead - body * 4 && cx(b) >= region.x0 && cx(b) < region.x1 && b.y1 - b.y0 < body * 1.3 && b.y1 - b.y0 > body * 0.3 && b.y1 > y - body * 2 && b.y0 < y);
    let best = null;
    for (let at = y - body * 1.55; at <= y - body * 0.5; at += 0.5) {
      const n = letters.filter(b => b.y0 < at && b.y1 > at).length;
      if (!best || n < best.n) best = { n, from: at, to: at, last: at }; else if (n === best.n && at - best.last < 0.6) { best.to = at; best.last = at; }
    }
    return Math.max(region.y0, (best.from + best.to) / 2);
  }
  const spans = page.glyphs.filter(g => !g.space && cx(g) >= region.x0 && cx(g) < region.x1 && g.y > y - body * 3 && g.y < y + body * 0.3).map(g => [g.y - g.s * 0.72, g.y + g.s * 0.2])
    .concat([...page.images, ...page.art].filter(b => !(b.x1 - b.x0 < 2.5 && b.y1 - b.y0 > page.height * 0.12) && cx(b) >= region.x0 && cx(b) < region.x1 && b.y1 > y - body * 3 && b.y0 < y).map(b => [b.y0, b.y1]))
    .sort((a, b) => a[0] - b[0]);
  // the line above is part of the question before, however close it stands; the top of a fraction is not a line
  const above = runs(page.glyphs.filter(g => !g.space && g.s > body * 0.74 && cx(g) >= region.x0 && cx(g) < region.x1 && g.y > y - body * 2.6 && g.y < y - body * 0.95), 3)
    .filter(r => (r.list.filter(g => g.s > body * 0.84 && /[\p{L}\p{N}]/u.test(g.ch ?? "")).length >= 3 || r.list.filter(g => /\p{L}/u.test(g.ch ?? "")).length >= 12 || /^(\(\s*[A-Da-d1-4]\s*\)|[A-Da-d][.)])\s*[\p{L}\p{N}]/u.test(r.text)) && !page.art.some(a => a.y1 - a.y0 < 2 && a.x1 - a.x0 < page.width * 0.4 && a.y0 > r.y - 1 && a.y1 < y && a.x0 < r.x1 && a.x1 > r.x0));
  let edge = Math.max(y - body * 2.4, ...above.map(r => r.y + body * 0.25)), best = { size: -1, at: Math.max(y - body * 0.95, edge) };
  for (const [a, b] of spans) {
    if (a > edge && a <= y - body * 0.4) { const size = Math.min(a, y) - edge; if (size > best.size + 0.3) best = { size, at: (a + edge) / 2 }; }
    edge = Math.max(edge, b);
    if (edge > y) break;
  }
  // limits and accents of the first line can stand clear above it: small print with more room above than below
  const small = page.glyphs.filter(g => !g.space && cx(g) >= region.x0 && cx(g) < region.x1 && g.y < best.at + body * 0.2 && g.y > best.at - body * 1.7).sort((a, b) => b.y - a.y);
  if (small.length && small.every(g => g.s < body * 0.8)) {
    const top = Math.min(...small.map(g => g.y - g.s * 0.8)), bottom = Math.max(...small.map(g => g.y + g.s * 0.2));
    const over = [...page.glyphs.filter(g => !g.space && cx(g) >= region.x0 && cx(g) < region.x1 && g.y < top).map(g => g.y + g.s * 0.2), ...[...page.art, ...page.images].filter(b => cx(b) >= region.x0 && cx(b) < region.x1 && b.y0 < top - 2 && !(b.x1 - b.x0 < 2.5 && b.y1 - b.y0 > page.height * 0.12)).map(b => Math.min(b.y1, top))], room = top - Math.max(region.y0, ...over);
    if (room > Math.max(body * 0.7, y - body * 0.75 - bottom)) return Math.max(region.y0, top - Math.min(room / 2, body * 0.5));
  }
  let at = best.at;
  const inside = b => cx(b) >= region.x0 && cx(b) < region.x1, letters = page.glyphs.filter(g => !g.space && inside(g));
  // a picture printed level with the number can start far above it
  for (const im of page.images.filter(b => inside(b) && b.y0 < at && b.y1 > y - body * 0.3 && y - b.y0 < body * 12)) {
    const over = [...letters.map(g => ({ y0: g.y - g.s * 0.7, y1: g.y + g.s * 0.2 })), ...page.images.filter(b => b !== im && inside(b))].filter(b => b.y1 > im.y0 && b.y0 < at && (b.y0 + b.y1) / 2 < at);
    if (!over.length) at = im.y0 - 1;
  }
  // so can a tall bracket of a matrix in its first line, set from pieces
  const pieces = letters.filter(g => /[\u239b-\u23ad]/.test(g.ch ?? "")), column = g => { const own = [g]; for (let more = true; more;) { more = false; for (const o of pieces) if (!own.includes(o) && Math.abs(o.x0 - g.x0) < 1.5 && own.some(p => Math.abs(p.y - o.y) < g.s * 1.4)) { own.push(o); more = true; } } return own.map(o => o.y); };
  for (const g of pieces.filter(g => Math.abs(g.y - y) < body * 1.4)) {
    const ys = column(g), top = Math.min(...ys) - g.s * 0.95;
    if (top > at || Math.max(...ys) < y - body * 0.3) continue;
    const over = Math.max(region.y0, ...letters.map(o => o.y + o.s * 0.2).filter(v => v <= top + body * 0.3));
    at = Math.min(at, (over + top) / 2);
  }
  // so can the upper limits of an integral or a sum in its first line
  const signs = letters.filter(g => /[∑∏∫∮]/.test(g.ch ?? "") && Math.abs(g.y - y) < body * 1.3);
  const limit = g => signs.some(o => g.x0 > o.x0 - body * 1.2 && g.x1 < o.x1 + body * 3 && o.y - g.y > body * 0.7 && o.y - g.y < body * 2.8);
  for (const g of signs.length ? letters.filter(limit) : []) {
    const row = letters.filter(o => Math.abs(o.y - g.y) < body * 0.35);
    if (row.every(limit) && g.y - g.s * 0.8 < at + body * 0.2) at = Math.min(at, g.y - g.s * 0.8 - body * 0.15);
  }
  // on a picture the real ink is known: a letter that reaches over the cut is not cut in two
  // and a drawing beside the number starts where its ink starts
  const real = (page.patches ?? []).filter(b => inside(b) && !(b.x1 - b.x0 < 6 && b.y1 - b.y0 > body * 4) && b.y1 > y - body * 14 && b.y0 < y).sort((a, b) => b.y1 - a.y1);
  for (let more = true, top = at; more;) { more = false; for (const b of real) if (b.y0 < top && b.y1 > top + 0.5) { top = b.y0 - 0.7; more = true; } if (!more && y - top < body * 12) at = top; }
  return Math.max(region.y0, at);
}

/** A heading can stand in a printed box, or on a small label, whose top belongs to the heading as well. */
function boxTop(page, y, body, at, row = null) {
  const plate = [];
  if (row) for (let more = true; more;) {
    more = false;
    const own = plate.length ? plate : [{ x0: row.x0, x1: row.x1, y0: y - row.runs[0].list[0].s * 0.5, y1: y }];
    for (const a of [...page.art, ...page.images]) if (!plate.includes(a) && a.y1 - a.y0 > 5 && a.y1 - a.y0 < body * 6 && a.x1 - a.x0 < page.width * 0.4 && a.y0 < y - body * 0.5 && a.y1 > y - body && own.some(o => a.x0 < o.x1 && a.x1 > o.x0 && a.y0 < o.y1 && a.y1 > o.y0)) { plate.push(a); more = true; }
  }
  // the label holds its words; anything smaller is part of a drawing
  if (plate.some(a => a.x0 < row.x0 && a.x1 > row.x1)) at = Math.min(at, ...plate.map(a => a.y0 - 1.5));
  const box = page.art.filter(a => a.x1 - a.x0 > page.width * 0.4 && a.y1 - a.y0 > 5 && a.y1 - a.y0 < body * 6 && a.y0 < y && a.y1 > y - body * 2.6);
  return Math.min(at, ...box.map(a => a.y0 - 1.5));
}

function slicesBetween(flow, from, to) {
  const out = [];
  for (let r = from.r; r <= Math.min(to.r, flow.length - 1); r++) {
    const region = flow[r], y0 = r === from.r ? from.y : region.y0, y1 = r === to.r ? to.y : region.y1;
    if (y1 - y0 > 2) out.push({ page: region.page, x0: region.x0, x1: region.x1, y0, y1 });
  }
  return out;
}

/** A separator stands alone; an axis of a drawing meets arrowheads and other lines. */
const touched = (a, p) => p.art.some(o => o !== a && o.x1 - o.x0 >= 2 && o.x1 - o.x0 < p.width * 0.4 && o.y0 < a.y1 + 2 && o.y1 > a.y0 - 2 && o.x0 < a.x1 + 2 && o.x1 > a.x0 - 2);
/** Printed separators between columns and sections carry no question content. */
const isDivider = (a, p, s, glyphs) => (a.x1 - a.x0 < 2 && p.art.some(o => o.x1 - o.x0 < 2 && Math.abs(o.x0 - a.x0) > p.width * 0.5 && Math.abs(o.y0 - a.y0) < 1.5 && Math.abs(o.y1 - a.y1) < 1.5)) || (a.y1 - a.y0 < 2 && a.x1 - a.x0 > 150 && (a.y0 > p.height * 0.92 || a.y1 < p.height * 0.08)) || (a.y1 - a.y0 < 2 && a.x1 - a.x0 > 150 && !glyphs.some(g => !g.space && g.x1 > a.x0 && g.x0 < a.x1 && g.y > a.y0 - 30 && g.y - g.s < a.y1 + 24)) || (a.x1 - a.x0 < 2 && !touched(a, p) && (!glyphs.some(g => g.x1 > a.x0 && !g.space) || !glyphs.some(g => g.x0 < a.x1 && !g.space)) && (a.y1 - a.y0 > 40 || p.art.some(o => o !== a && Math.abs(o.x0 - a.x0) < 1 && o.x1 - o.x0 < 2 && o.y1 - o.y0 > 40))) || (a.y1 - a.y0 < 2.5 && a.x1 - a.x0 > Math.min((s.x1 - s.x0) * 0.8, p.width * 0.7)) || (a.x1 - a.x0 < 2.5 && a.y1 - a.y0 > p.height * 0.12 && (Math.abs(a.x0 - s.x1) < 4 || Math.abs(a.x1 - s.x0) < 4));

/** Some programs save one picture as a stack of thin strips. The last strip can reach into the next question. */
function joinStrips(images, s) {
  const out = [];
  for (const b of [...images].sort((a, b) => a.y0 - b.y0)) {
    const above = out.find(o => Math.abs(o.x0 - b.x0) < 1 && Math.abs(o.x1 - b.x1) < 1 && Math.abs(b.y0 - o.y1) < 1);
    if (above) above.y1 = Math.min(b.y1, s.y1 - 1); else out.push({ ...b });
  }
  return out;
}

const within = (s, b, y = cy(b)) => cx(b) >= s.x0 && cx(b) < s.x1 && y >= s.y0 && y < s.y1;
function evidence(pages, s, skip) {
  const p = pages[s.page - 1];
  const glyphs = p.glyphs.filter(g => !skip.has(g) && within(s, { ...g, y0: g.y, y1: g.y }, g.y - g.s * 0.3));
  return {
    glyphs,
    art: p.art.filter(a => within(s, a) && !isDivider(a, p, s, glyphs)), images: joinStrips(p.images.filter(a => within(s, a)), s),
  };
}

/** Trim a slice to its ink so crops have even margins. */
function inkBox(pages, s, body) {
  const p = pages[s.page - 1], e = evidence(pages, s, new Set());
  const boxes = [...e.glyphs.filter(g => !g.space && g.s > 2).map(g => ({ x0: g.x0, x1: g.x1, y0: g.y - g.s * 0.78, y1: g.y + g.s * 0.26 })), ...e.art, ...e.images];
  if (!boxes.length) return null;
  const b = union(boxes);
  const drawn = [...e.art, ...e.images], low = Math.min(s.y0, ...drawn.map(d => d.y0)), high = Math.max(s.y1, ...drawn.map(d => d.y1)); // a drawing may reach past the cut
  // on a picture nothing may: the next thing printed there can be the answer
  if (p.pictured) { b.y0 = Math.max(b.y0, s.y0); b.y1 = Math.min(b.y1, s.y1); }
  for (const o of p.patches ?? []) if (o.y1 - o.y0 < body * 2 && o.x1 - o.x0 < body * 2 && within(s, o)) { b.x0 = Math.min(b.x0, o.x0); b.x1 = Math.max(b.x1, o.x1); b.y0 = Math.min(b.y0, o.y0); b.y1 = Math.max(b.y1, o.y1); }
  return { page: s.page, x0: Math.max(s.x0, b.x0 - body * 0.3), x1: Math.min(s.x1, b.x1 + body * 0.3, p.width), y0: Math.max(p.pictured ? s.y0 : low, b.y0 - body * 0.15), y1: Math.min(p.pictured ? s.y1 : high, b.y1 + body * 0.15) };
}

/* ---------- options ---------- */

const STYLES = [
  { id: "(A)", re: /\(\s*([A-D])\s*\)/g, labels: "ABCD", anywhere: true },
  { id: "A.", re: /^([A-D])\s*[.)](?=\s|$|\S)/g, labels: "ABCD" },
  { id: "(1)", re: /^\(\s*([1-4])\s*\)/g, labels: "1234" },
  { id: "(a)", re: /^\(\s*([a-d])\s*\)/g, labels: "abcd" },
  { id: "a.", re: /(?<=^|\s)([a-d])\s*[.)](?=\s|$|\S)/g, labels: "abcd" },
  { id: "A", re: /^([A-D])$/g, labels: "ABCD" },
];

function markersIn(slices, pages, skip, body, style) {
  const found = [];
  slices.forEach((s, si) => {
    for (const run of runs(evidence(pages, s, skip).glyphs, 0.8)) {
      for (const m of run.text.matchAll(style.re)) {
        let seen = 0;
        const glyphs = [], end = m.index + m[0].length;
        run.list.forEach((g, i) => { if (i && g.x0 - run.list[i - 1].x1 > 0.16 * g.s) seen++; if (seen >= m.index && seen < end) glyphs.push(g); seen += g.ch.length; });
        if (!glyphs.length || glyphs[0].s < body * 0.8) continue;
        found.push({ label: m[1], si, y: run.y, x0: glyphs[0].x0, x1: glyphs.at(-1).x1, glyphs, strong: m.index === 0 });
      }
    }
  });
  const after = (a, b) => a.si - b.si || (Math.abs(a.y - b.y) > body * 0.5 ? a.y - b.y : a.x0 - b.x0);
  found.sort(after);
  // the last complete A-D set in which at least three markers open a run
  const starts = found.filter(m => m.label === style.labels[0] && m.strong).reverse();
  for (const first of starts) {
    const set = [first];
    for (const label of style.labels.slice(1)) {
      const options = found.filter(m => m.label === label && (m.si > first.si || m.y > first.y - body * 0.5) && !set.includes(m) && after(m, first) > 0);
      const pick = options.find(m => m.strong) ?? options[0];
      if (pick) set.push(pick);
    }
    // four labels on one line, set too close together for every one to open a run
    const inRow = l => l[0].strong && l.every((m, i) => m.si === l[0].si && Math.abs(m.y - l[0].y) < body * 0.2 && (!i || m.x0 > l[i - 1].x1));
    const row = m => set.some(o => o !== m && o.strong && o.si === m.si && Math.abs(o.y - m.y) < body * 0.5);
    if (set.length === 4 && (set.filter(m => m.strong).length >= 3 || (set[0].strong && set[2].strong && set.every(m => m.strong || row(m))) || inRow(set))) return set.map((m, i) => ({ ...m, id: "ABCD"[i] }));
  }
  // some labels without the others: the question has options, but they were not all found
  const partial = new Set(found.filter(m => m.strong).map(m => m.label)).size >= 2;
  return partial ? { incomplete: true } : null;
}

/** Column matching: rows A-D are matched with P-T directly, so the labels are not answer options. */
function matchingLabels(slices, pages, skip, body) {
  const all = slices.flatMap((s, si) => runs(evidence(pages, s, skip).glyphs, 0.8).map(r => ({ ...r, si })));
  if (!all.some(r => /^column\W*(I|1)\W*$/i.test(r.text)) || !all.some(r => /^column\W*(II|2)\W*$/i.test(r.text))) return null;
  const at = label => all.find(r => new RegExp(`^\\*?\\(\\s*${label}\\s*\\)`).test(r.text));
  const left = [..."ABCD"].filter(at), right = [..."PQRST"].filter(at);
  if (left.length < 3 || right.length < 4) return null;
  const a = at("A"), p = at("P");
  return a.si === p.si && Math.abs(a.y - p.y) < body * 3 ? { left, right } : null;
}

/* ---------- one question ---------- */

class Unreadable extends Error {}

/*
 * "List-I / List-II" questions print two independent columns side by side.
 * Reading across them would mix the entries, so each column is read on its own.
 */
function findMatchTable(nodes, body, firstOption) {
  const glyphs = nodes.flatMap(n => (n.t === "g" ? [{ ch: n.ch, x0: n.x0, x1: n.x1, y: n.y, s: n.s, node: n }] : []));
  const all = runs(glyphs, 1.2), rowsAt = y => all.filter(r => Math.abs(r.y - y) < body * 0.4).sort((a, b) => a.x0 - b.x0);
  const title = /^(list|column|set)\W*(I{1,2}|[12AB])\W*$/i;
  const head = all.find(r => title.test(r.text) && r.y < firstOption && rowsAt(r.y).filter(o => title.test(o.text)).length === 2);
  if (!head) return null;
  const [left, right] = rowsAt(head.y).filter(o => title.test(o.text));
  const below = all.filter(r => r.y > head.y + body * 0.5 && r.y < firstOption - body * 0.5);
  const label = /^\(?(?:[1-9]|[a-ep-tA-EP-T]|[ivx]+|[IVX]+)[.)]/;
  const second = below.filter(r => label.test(r.text) && r.x0 > left.x1 && r.x0 > (left.x0 + right.x0) / 2 - body).map(r => r.x0);
  if (second.length < 2) return null;
  const split = Math.min(...second) - body * 0.4;
  // the lists end at the first clear vertical gap after the last label
  const lastLabel = Math.max(...below.filter(r => label.test(r.text)).map(r => r.y)), ys = [...new Set(below.map(r => r.y))].sort((a, b) => a - b);
  // a line that starts left of the labels, or announces the options, is outside the lists
  const margin = Math.min(...below.filter(r => label.test(r.text) && r.x0 < split).map(r => r.x0));
  const outside = y => below.some(r => r.y === y && (r.x0 < margin - body * 0.25 || /^(the correct|choose|which|select)\b/i.test(r.text)));
  let end = lastLabel;
  for (const y of ys) if (y > end) { if (y - end >= body * 1.75 || outside(y)) break; end = y; }
  const y0 = head.y - body * 1.1, y1 = end + body * 0.7, inside = nodes.filter(n => { const y = n.t === "frac" ? n.axis : n.y; return y > y0 && y < y1 + (n.t === "frac" ? body * 0.4 : 0); });
  return { nodes: new Set(inside), labels: below.filter(r => label.test(r.text) && r.y <= end), split, headY: head.y, y0, y1, label };
}

function readTable(table, body, spaces, hyphen, keep, pictures, place) {
  const read = side => {
    const items = [], starts = [];
    const mine = [...table.nodes].filter(n => (n.x0 < table.split) === (side === 0));
    for (const line of toLines(mine, body)) {
      const pieces = keep(linePieces(line.nodes, line.y, body, spaces)), text = pieces.map(p => (p.type === "text" ? p.value : p.src.map(n => n.ch ?? "").join(""))).join("").trim();
      const entry = { pieces, x0: line.nodes[0].x0, x1: Math.max(...line.nodes.map(n => n.x1)) };
      if (!items.length || Math.abs(line.y - table.headY) < body * 0.4 || table.label.test(text)) { items.push([entry]); starts.push(line.y); } else items.at(-1).push(entry);
    }
    // the drawings printed under one label form one picture
    const drawn = new Map();
    for (const f of pictures.filter(f => (cx(f) < table.split) === (side === 0))) {
      const at = starts.findLastIndex(y => y < cy(f) + body * 0.4);
      if (at < 1 || (side ? f.x0 < table.split - body : f.x1 > table.split + body)) throw new Unreadable("list pictures could not be separated");
      drawn.set(at, [...(drawn.get(at) ?? []), f]);
    }
    for (const [at, list] of drawn) items[at].push({ figure: place(union(list)) });
    return items.map(list => joinLines(list, 0, body, hyphen));
  };
  const a = read(0), b = read(1);
  if (a.length < 3 || b.length < 3) throw new Unreadable("lists could not be separated");
  return { type: "table", rows: Array.from({ length: Math.max(a.length, b.length) }, (_, i) => ({ cells: [a[i] ?? [], b[i] ?? []] })) };
}

/** Every cell of a ruled table is read on its own, like a small page. */
function readGrid(grid, ev, body, hyphen, keep, expected, place) {
  const rows = Array.from({ length: grid.rows }, () => ({ cells: [], spans: [] }));
  for (const cell of grid.cells) {
    const inside = b => grid.holds(cell, cx(b), cy(b)), glyphs = ev.glyphs.filter(g => grid.holds(cell, cx(g), g.y - g.s * 0.3));
    const { nodes, figures, problems } = buildAtoms({ glyphs, art: ev.art.filter(a => !grid.lines.has(a) && inside(a)), images: ev.images.filter(inside) }, body);
    if (problems.length) throw new Unreadable(`table: ${problems[0]}`);
    for (const n of nodes) for (const g of n.src) expected.add(g);
    const spaces = glyphs.filter(g => g.space);
    const lines = toLines(nodes, body).map(l => ({ pieces: keep(linePieces(l.nodes, l.y, body, spaces)), x0: l.nodes[0].x0, x1: Math.max(...l.nodes.map(n => n.x1)), y: l.y }));
    for (const f of figures) lines.push({ figure: place(f), y: cy(f) });
    lines.sort((a, b) => a.y - b.y);
    const content = joinLines(lines, cell.x1, body, hyphen);
    // a narrow cell breaks its lines only for want of room
    for (const b of content) if (b.type === "text" && !/[.:;]\n/.test(b.value)) b.value = b.value.replace(/\n/g, " ");
    rows[cell.r].cells.push(content); rows[cell.r].spans.push({ colSpan: cell.cs, rowSpan: cell.rs });
  }
  return { type: "table", ruled: true, rows };
}

function readSlices(slices, pages, skip, markers, body, hyphen, needOptions) {
  const stem = [], cells = new Map((markers ?? []).map(m => [m.id, []]));
  const markerGlyphs = new Set((markers ?? []).flatMap(m => m.glyphs)), expected = new Set(), used = new Set();
  const keep = pieces => { for (const p of pieces) for (const n of p.src) for (const g of n.src) used.add(g); return pieces; };
  let current = [];
  slices.forEach((s, si) => {
    const found = evidence(pages, s, skip);
    const grids = findGrids(found, body).filter(g => ![...markerGlyphs].some(m => found.glyphs.includes(m) && m.x0 > g.x0 && m.x1 < g.x1 && m.y > g.y0 && m.y < g.y1));
    const inGrid = b => grids.some(g => cx(b) > g.x0 && cx(b) < g.x1 && cy(b) > g.y0 && cy(b) < g.y1);
    const ev = {
      glyphs: found.glyphs.filter(g => !inGrid({ ...g, y0: g.y - g.s * 0.6, y1: g.y })),
      art: found.art.filter(a => !inGrid(a) && !grids.some(g => g.lines.has(a))), images: found.images.filter(b => !inGrid(b)),
    };
    const { nodes, figures, problems } = buildAtoms(ev, body, markerGlyphs);
    if (problems.length) throw new Unreadable(problems[0]);
    for (const n of nodes) for (const g of n.src) if (!markerGlyphs.has(g)) expected.add(g);
    const spaces = ev.glyphs.filter(g => g.space);
    const rows = [];
    for (const m of (markers ?? []).filter(m => m.si === si)) {
      const row = rows.find(r => Math.abs(r.y - m.y) < body * 0.5);
      if (row) row.list.push(m); else rows.push({ y: m.y, list: [m] });
    }
    rows.sort((a, b) => a.y - b.y).forEach(r => r.list.sort((a, b) => a.x0 - b.x0));
    const firstOption = rows[0]?.y ?? (current.length ? -Infinity : Infinity);

    // one drawing can hold the pictures of several options or list entries; cut it at their rows
    const cutAtRows = (f, ys) => {
      const ink = [...ev.art, ...ev.images, ...ev.glyphs.map(g => ({ x0: g.x0, x1: g.x1, y0: g.y - g.s * 0.75, y1: g.y + g.s * 0.25 }))].filter(b => cx(b) > f.x0 && cx(b) < f.x1 && cy(b) > f.y0 && cy(b) < f.y1);
      const cuts = [];
      for (let k = 1; k < ys.length; k++) {
        const free = [];
        for (let y = ys[k - 1] + body * 0.3; y < ys[k] + body * 0.3; y += 0.5) if (!ink.some(b => b.y0 < y && b.y1 > y)) free.push(y);
        if (!free.length) throw new Unreadable("option pictures touch each other");
        const target = Math.max(...free.filter((y, i) => i === 0 || y - free[i - 1] < 0.6));
        cuts.push(free.reduce((a, b) => (Math.abs(b - (target + free[0]) / 2) < Math.abs(a - (target + free[0]) / 2) ? b : a)));
      }
      const edges = [f.y0, ...cuts, f.y1];
      return edges.slice(1).map((y1, i) => { const part = ink.filter(b => cy(b) > edges[i] && cy(b) < y1); return part.length ? { ...f, ...union(part) } : null; }).filter(Boolean);
    };
    const cutFigures = figures.flatMap(f => {
      const col = rows.flatMap(r => r.list).filter(m => m.x0 <= f.x0 + body && !rows.some(r => r.list.some(o => o.x0 > m.x0 + 1 && o.x0 <= f.x0 + body && Math.abs(o.y - m.y) < body)));
      const ys = [...new Set(col.filter(m => m.y > f.y0 - body * 2 && m.y < f.y1 + body * 0.5).map(m => m.y))].sort((a, b) => a - b);
      if (ys.length < 2) return [f];
      // every option beside the drawing already has its own words: the drawing serves the whole question
      const worded = ys.filter(y => nodes.some(n => n.t === "g" && !markerGlyphs.has(n.src[0]) && /[\p{L}\d]/u.test(n.ch) && Math.abs(n.y - y) < body * 0.3 && n.x1 < f.x0 && rows.some(r => Math.abs(r.y - y) < 1 && r.list.some(m => m.x1 < n.x0 + 1))));
      if (worded.length === ys.length) return [{ ...f, shared: true }];
      return cutAtRows(f, ys);
    });

    // give every picture to the option printed beside it, or to the stem
    const figs = cutFigures.map(f => {
      if (f.shared) return { f, owner: null };
      if (!rows.length || f.y1 < firstOption - body * 0.9) return { f, owner: current.length && !rows.length ? current[0].id : null };
      const all = rows.flatMap(r => r.list.map((m, i) => ({ m, y: r.y, right: r.list[i + 1]?.x0 ?? Infinity }))).filter(c => c.m.x0 <= f.x0 + body && f.x0 < c.right);
      // beside a label, the picture is that option; between two labels, it continues the option above
      const beside = all.filter(c => f.y0 < c.y + body * 0.4 && f.y1 > c.y - body * 0.9).sort((a, b) => Math.abs(cy(f) - a.y) - Math.abs(cy(f) - b.y))[0];
      const pick = beside ?? all.filter(c => c.y < f.y0 + body * 0.5).sort((a, b) => b.y - a.y)[0];
      if (!pick || f.y0 - pick.y > body * 6) throw new Unreadable("picture without a clear owner");
      return { f, owner: pick.m.id };
    });
    const place = f => ({ type: "image", crop: { page: s.page, x0: f.x0 - 1, y0: f.y0 - 1, x1: f.x1 + 1, y1: f.y1 + 1 }, em: body });

    const table = findMatchTable(nodes, body, firstOption);
    const lines = toLines(table ? nodes.filter(n => !table.nodes.has(n)) : nodes, body).map(l => ({ ...l, x0: l.nodes[0].x0, x1: Math.max(...l.nodes.map(n => n.x1)) }));
    const listed = table ? figs.filter(x => !x.owner && x.f.y0 > table.headY && x.f.y1 < firstOption).flatMap(({ f }) => {
      const labels = table.labels.filter(l => (l.x0 < table.split) === (cx(f) < table.split) && l.y > f.y0 - body * 2 && l.y < f.y1 + body * 0.5).map(l => l.y);
      return labels.length > 1 ? cutAtRows(f, labels) : [f];
    }) : [];
    if (listed.length) table.y1 = Math.max(table.y1, ...listed.map(f => f.y1));
    const listing = f => table && f.y0 > table.headY && f.y1 < firstOption;
    const waiting = [], follows = new Map();
    for (const { f } of figs.filter(x => !x.owner && !listing(x.f))) for (const l of lines.filter(l => l.y < firstOption - body * 0.75 && l.y > f.y0 && l.y - body * 0.5 < f.y1)) {
      const left = l.nodes.filter(n => n.x1 < f.x0 + 1.5), right = l.nodes.filter(n => n.x0 > f.x1 - 1.5);
      const near = (list, d) => list.length && d < body * 4;
      // the order of a sentence would be lost if a picture inside it moved
      if (near(left, f.x0 - Math.max(...left.map(n => n.x1))) && near(right, Math.min(...right.map(n => n.x0)) - f.x1)) throw new Unreadable("picture inside a line of text");
      if (left.length && left.length === l.nodes.length && /^\(?([a-zA-Z]|[ivxIVX]{1,4}|\d)[).]$/.test(left.map(n => n.ch ?? "").join(""))) follows.set(l, [...(follows.get(l) ?? []), f]);
    }
    const led = new Set([...follows.values()].flat());
    // drawings printed side by side stay side by side
    for (const f of figs.filter(x => !x.owner && !listing(x.f) && !led.has(x.f)).map(x => x.f).sort((a, b) => a.x0 - b.x0)) {
      const mate = waiting.find(o => Math.min(o.y1, f.y1) - Math.max(o.y0, f.y0) > Math.min(o.y1 - o.y0, f.y1 - f.y0) * 0.5 && !nodes.some(n => { const u = union([o, f]); return cx(n) > u.x0 && cx(n) < u.x1 && cy(n) > u.y0 && cy(n) < u.y1; }));
      if (mate) Object.assign(mate, union([mate, f])); else waiting.push({ ...f });
    }
    // joined drawings can reach into each other; then they are one
    for (let more = true; more;) {
      more = false;
      for (const a of waiting) { const b = waiting.find(o => o !== a && Math.min(a.x1, o.x1) - Math.max(a.x0, o.x0) > 0 && Math.min(a.y1, o.y1) - Math.max(a.y0, o.y0) > -1); if (b && !nodes.some(n => { const u = union([a, b]); return cx(n) > u.x0 && cx(n) < u.x1 && cy(n) > u.y0 && cy(n) < u.y1; })) { Object.assign(a, union([a, b])); waiting.splice(waiting.indexOf(b), 1); more = true; break; } }
    }
    waiting.sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
    let endsParagraph = true, above = -Infinity;
    const right = Math.max(...lines.map(l => l.x1));
    // lines printed beside a drawing are as wide as the space left for them
    const besides = f => lines.filter(l => l.y > f.y0 && l.y - body * 0.6 < f.y1 && (l.x1 < f.x0 + 1 || l.x0 > f.x1 - 1) && l.nodes.length > 8);
    for (const f of waiting) { const list = besides(f); f.beside = list.length > 0; for (let more = list.length > 0; more;) {
        // the column keeps its width for a few lines below the drawing
        const last = Math.max(...list.map(l => l.y)), edge = Math.max(...list.map(l => l.x1)), next = lines.find(l => !list.includes(l) && l.y > last && l.y - last < body * 1.9 && l.x1 < edge + body * 1.5 && l.x1 > edge - body * 1.5);
        more = Boolean(next); if (next) list.push(next);
      }
      for (const l of list) l.right = Math.max(...list.map(o => o.x1)); }
    let short = true;
    if (grids.some(g => g.y1 > firstOption)) throw new Unreadable("table between the options");
    const pending = [...(table ? [{ y0: table.y0, y1: table.y1, make: () => readTable(table, body, spaces, hyphen, keep, listed, place) }] : []), ...grids.map(g => ({ y0: g.y0, y1: g.y1, make: () => readGrid(g, found, body, hyphen, keep, expected, place) }))].sort((a, b) => a.y1 - b.y1);
    const placeTable = () => {
      const t = pending.shift();
      // a drawing printed above the table comes before it
      while (waiting.length && waiting[0].y1 < t.y0 + body) stem.push({ figure: place(waiting.shift()) });
      stem.push({ block: { ...t.make(), at: { page: s.page, y0: t.y0, y1: t.y1 } } });
    };
    for (const line of lines) {
      while (pending.length && line.y > pending[0].y1) placeTable();
      const inOptions = line.y >= firstOption - body * 0.75;
      if (!inOptions) {
        // a drawing between two lines stays there; one printed beside the text waits for the paragraph to end
        while (waiting.length && waiting[0].y1 < line.y + body * 0.2 && (waiting[0].beside ? endsParagraph && short : endsParagraph || waiting[0].y0 > above - body * 0.3)) stem.push({ figure: place(waiting.shift()) });
        const pieces = keep(linePieces(line.nodes, line.y, body, spaces));
        stem.push({ pieces, x0: line.x0, x1: line.x1, right: line.right ?? right });
        for (const f of [...follows.keys()].filter(k => k.y === line.y && k.x0 === line.x0).flatMap(k => follows.get(k))) stem.push({ figure: place(f) });
        short = line.x1 < (line.right ?? right) - body * 3.5;
        above = line.y;
        endsParagraph = /[.:?_]\s*$/.test(pieces.at(-1)?.value ?? "") || pieces.at(-1)?.type === "formula";
        continue;
      }
      const row = rows.filter(r => r.y <= line.y + body * 0.75).at(-1);
      if (row) current = row.list;
      for (let i = 0; i < current.length; i++) {
        const m = current[i], right = current[i + 1]?.x0 ?? Infinity;
        const mine = line.nodes.filter(n => !markerGlyphs.has(n.src?.[0]) && n.x0 >= (i ? m.x0 - 0.5 : -Infinity) && n.x0 < right - 0.5);
        if (mine.length) cells.get(m.id).push({ pieces: keep(linePieces(mine, line.y, body, spaces)), x0: mine[0].x0, x1: Math.max(...mine.map(n => n.x1)) });
      }
    }
    while (pending.length) placeTable();
    for (const f of waiting) stem.push({ figure: place(f) });
    for (const id of new Set(figs.map(x => x.owner).filter(Boolean))) {
      // pictures of one option that stand side by side stay side by side
      const mine = [];
      for (const { f } of figs.filter(x => x.owner === id).sort((a, b) => a.f.x0 - b.f.x0)) { const mate = mine.find(o => Math.min(o.y1, f.y1) - Math.max(o.y0, f.y0) > Math.min(o.y1 - o.y0, f.y1 - f.y0) * 0.5 && !nodes.some(n => { const u = union([o, f]); return cx(n) > u.x0 && cx(n) < u.x1 && cy(n) > u.y0 && cy(n) < u.y1; })); if (mate) Object.assign(mate, union([mate, f])); else mine.push({ ...f }); }
      for (const f of mine.sort((a, b) => a.y0 - b.y0)) cells.get(id).push({ figure: place(f) });
    }
  });
  // nothing printed may disappear
  const lost = [...expected].filter(g => !used.has(g));
  if (lost.length) throw new Unreadable(`could not place "${lost.slice(0, 6).map(g => g.ch).join("")}"`);
  const width = list => Math.max(...list.filter(i => i.pieces).map(i => i.x1), 0);
  const content = joinLines(stem, width(stem), body, hyphen);
  const options = [...cells].map(([id, list]) => ({ id, content: joinLines(list, 0, body, hyphen) }));
  // one bold option among plain ones would point at an answer
  if (options.some(o => !o.content.some(b => b.bold))) for (const o of options) for (const b of o.content) delete b.bold;
  if (!content.length) throw new Unreadable("no question text found");
  if (needOptions && options.some(o => !o.content.length)) throw new Unreadable("an option has no content");
  return { content, options, glyphs: [...used] };
}

/** A box with the numbers of the page and circles to fill in belongs to the paper form, not to a question. */
function removeResponseGrids(pages, body) {
  for (const p of pages) {
    const all = runs(p.glyphs, 1.2), rows = [];
    // black squares close a paper
    const end = new Set(all.filter(r => /^[■▪◼\s]+$/.test(r.text)).flatMap(r => r.list));
    if (end.size) p.glyphs = p.glyphs.filter(g => !end.has(g));
    // the line for rough work ends the questions of a page
    const rough = all.find(r => /^\W*space for rough work\W*$/i.test(r.text));
    if (rough && !all.some(r => r.y > rough.y + body && /^(Q\s*\.?\s*)?\d{1,3}\s*[.)]/.test(r.text))) {
      const top = Math.min(rough.y - body, ...p.art.filter(a => a.y1 - a.y0 < 3 && a.x1 - a.x0 > p.width * 0.3 && a.y1 > rough.y - body * 2.5 && a.y0 < rough.y).map(a => a.y0 - 1));
      p.ended = top;
      p.glyphs = p.glyphs.filter(g => g.y < top);
      p.art = p.art.filter(a => a.y1 < top);
      p.images = p.images.filter(a => cy(a) < top);
    }
    for (const r of all.filter(r => /^\d{1,3}\s*\.$/.test(r.text))) { const row = rows.find(o => Math.abs(o.y - r.y) < 1.5); if (row) row.list.push(r); else rows.push({ y: r.y, list: [r] }); }
    const grid = rows.filter(row => {
      const k = row.list.sort((a, b) => a.x0 - b.x0).map(r => parseInt(r.text, 10));
      // letters beside the numbers would make it a table of answers
      if (all.some(r => Math.abs(r.y - row.y) < 2 && !row.list.includes(r))) return false;
      return k.length >= 3 && k.every((v, i) => !i || v === k[i - 1] + 1);
    });
    if (!grid.length) continue;
    const y0 = Math.min(...grid.map(r => r.y)) - body * 1.4, y1 = Math.max(...grid.map(r => r.y)) + body * 0.7;
    const box = p.art.filter(a => a.y0 < y1 && a.y1 > y0 && a.y1 - a.y0 < body * 12 && a.y1 - a.y0 > body), low = Math.min(y0, ...box.map(b => b.y0 - 1)), last = Math.max(y1, ...box.map(b => b.y1 + 1));
    // whatever is printed below it, up to the end of the page, belongs to the form too
    const high = all.some(r => r.y > last && /^(Q\s*\.?\s*)?\d{1,3}\s*[.)]/.test(r.text)) ? last : Infinity;
    p.glyphs = p.glyphs.filter(g => g.y < low || g.y > high);
    p.art = p.art.filter(a => cy(a) < low || cy(a) > high);
    p.images = p.images.filter(a => cy(a) < low || cy(a) > high);
  }
}

/* ---------- section notices printed as pictures ---------- */

/** Wide pictures of the same width that recur through the paper are section headers, not diagrams. */
function findNotices(pages, flow, rows) {
  const wide = pages.flatMap(p => p.images.filter(b => b.x1 - b.x0 > p.width * 0.72 && b.y1 - b.y0 > 35 && b.y1 - b.y0 < p.height * 0.45).map(b => ({ p, b })));
  const same = wide.filter(a => wide.filter(o => Math.abs(o.b.x0 - a.b.x0) < 5 && Math.abs(o.b.x1 - a.b.x1) < 5).length >= 3);
  return same.map(({ p, b }) => {
    p.images = p.images.filter(i => i !== b);
    const r = flow.findIndex(f => f.page === p.number && b.y0 + 5 >= f.y0 && b.y0 + 5 < f.y1), region = flow[r];
    const after = rows.findIndex(row => row.r > r || (row.r === r && row.y > b.y0));
    return { index: (after < 0 ? rows.length : after) - 0.4, row: { region, r, y: b.y0 }, r, y: b.y0 + 2, notice: true, subject: null, section: null, passage: false, text: "" };
  });
}

/** Subject titles printed in white on a dark label. The label is decoration, its words are a heading. */
function findLabels(pages, flow, rows) {
  return pages.flatMap(p => runs((p.light ?? []).filter(g => g.ch), 2).flatMap(run => {
    const subject = subjectOf(run.text);
    if (!subject || run.text.length > 45) return [];
    const box = { x0: run.x0, x1: run.x1, y0: run.y - run.list[0].s, y1: run.y + run.list[0].s * 0.3 };
    const plate = p.art.filter(a => a.x0 < box.x1 && a.x1 > box.x0 && a.y0 < box.y1 && a.y1 > box.y0);
    p.art = p.art.filter(a => !plate.includes(a));
    const y = Math.min(box.y0, ...plate.map(a => a.y0)) + 4, r = flow.findIndex(f => f.page === p.number && y >= f.y0 && y < f.y1 && run.x0 >= f.x0 - 1);
    if (r < 0) return [];
    const after = rows.findIndex(row => row.r > r || (row.r === r && row.y > y));
    return [{ index: (after < 0 ? rows.length : after) - 0.45, row: { region: flow[r], r, y }, r, y, subject, section: null, passage: false, text: run.text }];
  }));
}

/** Where a paper does not state how many options are correct, its own wording usually does. */
function inferTypes(drafts, sections, pages) {
  const plural = /\(\s*(?:are|is|s)\s*\)|\bis\s*\/\s*are\b/i;
  for (const s of sections.filter(s => !s.info?.type)) {
    const mine = drafts.filter(d => d.sec === s);
    const hinted = mine.filter(d => plural.test(d.slices.map(sl => runs(evidence(pages, sl, new Set()).glyphs, 3).map(r => r.text).join(" ")).join(" ")));
    if (hinted.length >= Math.max(1, mine.length * 0.25)) { s.guess = "multiple-correct"; }
  }
  // subjects of one paper share the same section plan
  for (const s of sections) if (!s.info?.type && !s.guess && s.section && sections.some(o => o.guess && o.section === s.section)) s.guess = "multiple-correct";
  for (const d of drafts) d.guess = d.sec.guess;
}

/* ---------- the paper ---------- */

/** A page full of ink but without letters is a photograph, or its letters were turned into drawings. */
export function pagesWithoutText(rawPages, pages = removeFurniture(rawPages)) {
  const area = b => (b.x1 - b.x0) * (b.y1 - b.y0);
  const letters = p => p.glyphs.filter(g => !g.space).length, drawn = p => p.art.filter(b => b.y1 - b.y0 > 2.5 && b.y1 - b.y0 < 13 && b.x1 - b.x0 < 13).length;
  const poor = most => pages.filter((p, i) => letters(p) < most && (letters(p) < 40 || drawn(p) > letters(p) * 3 || rawPages[i].images.some(b => area(b) > p.width * p.height * 0.5)) && (p.art.length > 60 || p.images.some(b => area(b) > p.width * p.height * 0.05) || rawPages[i].images.some(b => area(b) > p.width * p.height * 0.3))).map(p => p.number);
  const list = poor(40);
  // in a paper of pictures, a few typed lines such as a title do not make a page readable
  return list.length > pages.length / 2 ? poor(300) : list;
}

export function compilePaper(rawPages, { exam } = {}) {
  const started = Date.now();
  const pages = removeFurniture(rawPages), body = bodySize(pages);
  const kept = new Map(pages.map(p => [p.number, new Set(p.glyphs.map(g => g.i))])), removed = new Map(rawPages.map(p => {
    const twin = g => p.glyphs.some(o => o !== g && o.ch === g.ch && kept.get(p.number).has(o.i) && Math.abs(o.x0 - g.x0) < g.s * 0.06 && Math.abs(o.y - g.y) < g.s * 0.06);
    return [p.number, p.glyphs.filter(g => !g.space && !g.tilted && g.s < 40 && !kept.get(p.number).has(g.i) && !twin(g))];
  }));
  const scanned = pagesWithoutText(rawPages, pages);
  removeResponseGrids(pages, body);
  const flow = readingOrder(pages, body), rows = rowsOf(flow, pages);
  const notices = findNotices(pages, flow, rows);
  const solutions = findSolutions(rows).map(({ row, index }) => ({ index, row, y: row.y, r: row.r, stop: true, subject: null, section: null, passage: false, text: "" }));
  // in a page with one column nothing follows the line for rough work; in two columns the text goes on in the next one
  const ends = pages.filter(p => p.ended).flatMap(p => {
    const r = flow.findIndex(f => f.page === p.number && f.x0 === 0 && f.x1 === p.width && p.ended >= f.y0 && p.ended < f.y1 + 1);
    if (r < 0) return [];
    const after = rows.findIndex(row => row.r > r || (row.r === r && row.y > p.ended));
    return [{ index: (after < 0 ? rows.length : after) - 0.5, row: { region: flow[r], r, y: p.ended }, r, y: p.ended + body, stop: true, subject: null, section: null, passage: false, text: "" }];
  });
  const allHeadings = [...ends, ...findHeadings(rows, body, pages).filter(h => !solutions.some(s => s.index === h.index)), ...solutions, ...notices, ...findLabels(pages, flow, rows)].sort((a, b) => a.index - b.index);
  const answers = findAnswerParts(rows, body, solutions), last = answers.at(-1), cut = last?.end === rows.length ? last.start : rows.length;
  const answering = i => answers.some(p => i >= p.start && i < p.end), empty = { runs: [{ text: "", list: [] }], text: "" };
  const paperRows = rows.slice(0, cut).map((row, i) => (answering(i) ? { ...row, ...empty } : row));
  const startOf = k => (rows[k - 1]?.region.page !== rows[k].region.page ? { r: rows[k].r, y: flow[rows[k].r].y0 } : { r: rows[k].r, y: boxTop(pages[flow[rows[k].r].page - 1], rows[k].y, body, cutAt(rows[k].r, rows[k].y).y) }); // the answers can start on a page of their own
  const between = answers.filter(p => p.end < rows.length).map(p => ({ index: p.start - 0.01, row: rows[p.start], r: rows[p.start].r, y: rows[p.start].y, stop: true, paper: true, subject: null, section: null, passage: false, text: "" }));
  const titles = findTitles(paperRows, body).filter(t => !allHeadings.some(h => h.index === t.index && (h.section || h.stop || h.passage))).map(({ row, index }) => ({ index, row, y: row.y, r: row.r, title: true, subject: null, section: null, passage: false, text: "" }));
  const headings = [...allHeadings.filter(h => h.index < cut && !answering(Math.ceil(h.index)) && !titles.some(t => t.index === h.index)), ...between, ...titles].sort((a, b) => a.index - b.index);
  // every paper of the file has its own numbering
  const anchors = [0, ...answers.map(p => p.end)].filter(from => from < cut).flatMap((from, i) => {
    const to = answers[i]?.start ?? cut, mine = headings.filter(h => h.index >= from - 0.6 && h.index < to);
    const own = paperRows.map((row, k) => (k >= from && k < to ? row : { ...row, ...empty })), found = findQuestions(own, body, mine);
    // one numbering from the first question to the last
    if (pages.some(p => p.lead) && found.filter(a => a.k === 1).length === 1) { const all = countNumbers(own, pages, body); if (all.length > found.length) return all; }
    return found.some(a => pages[a.region.page - 1].pictured) ? mendNumbers(found, own, pages, body, mine) : found;
  });

  const vocabulary = new Map();
  for (const row of rows) for (const m of row.text.matchAll(/\p{L}+(?:-\p{L}+)*/gu)) vocabulary.set(m[0].toLowerCase(), (vocabulary.get(m[0].toLowerCase()) ?? 0) + 1);
  const count = word => vocabulary.get(word.toLowerCase()) ?? 0, prefixed = new Set([...vocabulary.keys()].filter(w => w.includes("-")).map(w => w.split("-")[0]));
  const hyphen = (a, b) => count(`${a}-${b}`) > count(`${a}${b}`) || (!count(`${a}${b}`) && prefixed.has(a.toLowerCase()));

  const cutAt = (r, y) => ({ r, y: cutAbove(pages[flow[r].page - 1], flow[r], y, body) });
  const stop = cut < rows.length ? startOf(cut) : { r: flow.length - 1, y: flow.at(-1)?.y1 ?? 0 };
  const marks = [
    ...anchors.map(a => ({ kind: "q", a, index: a.row.index, ...cutAt(a.r, a.y) })),
    ...headings.map(h => { const c = h.paper ? startOf(Math.ceil(h.index)) : cutAt(h.r, h.y); return { kind: "h", h, index: h.index, r: c.r, y: h.subject || h.section ? Math.max(flow[h.r].y0, boxTop(pages[flow[h.r].page - 1], h.y, body, c.y, h.silent || !h.row.runs ? null : h.row)) : c.y }; }),
  ].sort((a, b) => a.index - b.index);

  let subject = exam?.subjects?.length === 1 ? exam.subjects[0] : null, section = null, info = null, passage = null, passageLeft = 0;
  const drafts = [], sections = [];
  let part = 0, papers = 1;
  marks.forEach((mark, i) => {
    if (mark.h?.silent) { if (mark.h.subject !== subject) { subject = mark.h.subject; } return; }
    const next = marks.slice(i + 1).find(m => !m.h?.silent) ?? { ...stop, index: cut };
    if (mark.kind === "h") {
      const { h } = mark;
      if (h.paper) { subject = `Part ${++papers}`; section = null; info = null; passage = null; }
      if (h.stop || h.title) return;
      if (h.notice) {
        const following = marks.slice(i + 1).find(m => m.kind === "q");
        if (following?.a.k === 1) { part++; section = "1"; if (!h.subject) subject = `Part ${part}`; } else section = String(+(section ?? 0) + 1);
        info = null; passage = null;
        return;
      }
      if (h.subject && h.subject !== subject) { subject = h.subject; section = null; info = null; passage = null; }
      if (h.section) { section = h.section; info = null; passage = null; }
      const text = paperRows.slice(mark.index + (h.passage ? 0 : 1), next.index).map(r => r.text).join(" ");
      if (h.passage) {
        const range = `${h.text} ${text}`.match(/questions?\s*(?:nos?\.?)?\s*(\d+)\s*(?:to|and|&|-|–)\s*(\d+)/i);
        passage = { id: `p${i}`, slices: slicesBetween(flow, mark, next), heading: h.row }; passageLeft = range ? range[2] - range[1] + 1 : 2;
      } else if (text.length > 40) { const r = readInstructions(`${h.text} ${text}`); if (r.type || r.marking) info = r; }
      return;
    }
    const key = `${subject ?? ""}|${section ?? ""}`;
    let sec = sections.at(-1);
    if (sec?.key !== key) sections.push(sec = { key, subject, section, info, count: 0 });
    sec.count++;
    drafts.push({ sec, anchor: mark.a, ended: solutions.some(s => s.index === next.h?.index), slices: slicesBetween(flow, mark, next), subject, section, info, passage: passage && passageLeft-- > 0 ? passage : null });
  });

  // the name of the paper, printed again above a new part, belongs to that part
  for (const d of drafts) while (d.slices.length > 1 && pages[d.slices.at(-1).page - 1].pictured && d.slices.at(-1).page !== d.slices.at(-2).page) {
    const s = d.slices.at(-1), text = runs(evidence(pages, s, new Set()).glyphs, 1.2).map(r => r.text).join(" ").trim();
    if (text !== text.toUpperCase() || !(/\b(JEE|NEET|PAPER|EXAM\w*)\b/.test(text) || (!text && !inkBox(pages, s, body))) || s.y1 > pages[s.page - 1].height * 0.25) break;
    d.slices.pop();
  }

  inferTypes(drafts, sections, pages);

  // one option style is used throughout a paper; take the one that explains most questions
  const skipOf = d => new Set(d.anchor.glyphs);
  const votes = STYLES.map(style => ({ style, n: drafts.filter(d => markersIn(d.slices, pages, skipOf(d), body, style)?.length === 4).length })).sort((a, b) => b.n - a.n);
  const style = votes[0]?.n ? votes[0].style : null;

  // a question without options among questions with options has lost them, unless it speaks of a number to enter
  const mostly = new Set(sections.filter(s => { const mine = drafts.filter(d => d.sec === s); return style && mine.length >= 8 && mine.filter(d => markersIn(d.slices, pages, skipOf(d), body, style)?.length === 4).length >= mine.length * 0.9; }));
  const read = new Map(), pictured = d => d.slices.some(s => pages[s.page - 1].pictured);
  const choices = findPictureOptions(drafts.map(d => (pictured(d) ? d.slices.map(s => runs(evidence(pages, s, skipOf(d)).glyphs, 0.8).map(r => ({ x: r.x0 - (pages[s.page - 1].lead?.[s.x0 > 0 ? 1 : 0] ?? s.x0), y: r.y, text: r.text }))) : [])), body);
  const questions = drafts.map((d, i) => {
    const skip = skipOf(d);
    let seen = style && markersIn(d.slices, pages, skip, body, style);
    // a single question can be labelled in another way than the rest of the paper
    if (!seen && d.info?.type && d.info.type !== "numerical") for (const other of STYLES) { const found = markersIn(d.slices, pages, skip, body, other); if (found?.length === 4) { seen = found; break; } }
    if (pictured(d)) seen = choices[i] ? { incomplete: true } : null;
    const incomplete = Boolean(seen?.incomplete), markers = incomplete ? null : seen;
    const matching = matchingLabels(d.slices, pages, skip, body);
    const choice = markers || incomplete || (d.info?.type && d.info.type !== "numerical");
    const type = matching ? "matching" : choice ? ((d.info?.type ?? d.guess) === "multiple-correct" ? "multiple-correct" : "single-correct") : "numerical";
    const q = { id: `q${i + 1}`, number: d.anchor.k, label: d.anchor.label, subject: d.subject ?? "General", section: d.section, type, marking: d.info?.marking ?? null, page: d.slices[0]?.page, passage: d.passage?.id ?? null, warnings: [] };
    if (matching) { q.matching = { left: matching.left.map(id => ({ id, content: [] })), right: matching.right.map(id => ({ id, content: [] })), allowMultiplePerLeft: true }; q.warnings.push("column matching is shown as printed"); }
    else if (pictured(d)) Object.assign(q, { pictured: true, typed: Boolean(d.info?.type) });
    else if (incomplete) q.warnings.push("not all options were found");
    else if (!markers && d.info?.type && d.info.type !== "numerical") q.warnings.push("options were not found");
    else if (!markers && !d.info?.type && mostly.has(d.sec)) q.warnings.push("options were not found");
    q.area = d.passage ? [...d.passage.slices, ...d.slices] : d.slices;
    q.crop = d.slices.map(s => inkBox(pages, s, body)).filter(Boolean);
    try {
      if (q.area.some(s => pages[s.page - 1].pictured)) throw new Unreadable("this page is a picture");
      if (d.passage && !read.has(d.passage.id)) {
        try { read.set(d.passage.id, readSlices(d.passage.slices, pages, new Set(d.passage.heading.runs.flatMap(r => r.list)), null, body, hyphen)); } catch (e) { read.set(d.passage.id, e); }
      }
      const shared = d.passage && read.get(d.passage.id);
      if (shared instanceof Error) throw new Unreadable(`passage: ${shared.message}`);
      const r = readSlices(d.slices, pages, skip, markers, body, hyphen, Boolean(markers));
      if (q.warnings.length) throw new Unreadable(q.warnings[0]);
      const fault = checkQuestion({
        pages, removed, body, slices: d.slices, anchor: d.anchor, markers, known: new Set([...skip, ...(markers ?? []).flatMap(m => m.glyphs)]), content: r.content, options: r.options,
        context: shared?.content ?? null, contextSlices: d.passage?.slices, contextKnown: new Set(d.passage?.heading.runs.flatMap(r => r.list)),
        evidenceOf: s => evidence(pages, s, new Set()), gridsOf: e => findGrids(e, body),
      });
      if (fault) throw new Unreadable(`question check: ${fault}`);
      Object.assign(q, { mode: "text", content: r.content, options: r.options, context: shared ? shared.content : null, glyphs: [...r.glyphs, ...(shared?.glyphs ?? [])] });
    } catch (e) {
      Object.assign(q, { mode: "image", reason: e.message });
    }
    q.passageCrop = d.passage ? d.passage.slices.map(s => inkBox(pages, s, body)).filter(Boolean) : null;
    if (q.mode === "image") Object.assign(q, { content: [], options: type === "numerical" || type === "matching" ? [] : [..."ABCD"].map(id => ({ id, content: [] })), context: null });
    return q;
  });

  // where nearly every question is followed by its answer, one without that line would show its answer
  const scans = drafts.filter(pictured), unclear = scans.filter(d => d.ended).length > scans.length * 0.6 ? questions.filter((q, i) => pictured(drafts[i]) && !drafts[i].ended) : [];
  const report = {
    unclear,
    pages: pages.length, scanned, body, optionStyle: style?.id ?? null, found: questions.length,
    asText: questions.filter(q => q.mode === "text").length, asImage: questions.filter(q => q.mode === "image").length,
    gaps: anchors.flatMap((a, i) => { const p = anchors[i - 1]; return p && a.k > p.k + 1 ? Array.from({ length: a.k - p.k - 1 }, (_, n) => p.k + 1 + n) : []; }),
    sections: sections.map(s => ({ subject: s.subject, section: s.section, found: s.count, stated: drafts.some(d => d.sec === s && d.passage) ? null : s.info?.count ?? null, type: s.info?.type ?? s.guess ?? null, guessed: !s.info?.type })),
    pictureNotices: notices.length,
    ms: Date.now() - started,
  };
  // a cover printed as a picture is not a loss when every section is complete
  if (scanned.length < 3 && sections.length && !report.gaps.length && report.sections.every(s => s.stated && s.stated === s.found)) report.scanned = [];
  return { questions, report };
}

/** Publish a question as the original picture, options and all. */
export function showOriginal(q, reason) {
  Object.assign(q, { mode: "image", reason, content: [], context: null, options: q.type === "numerical" || q.type === "matching" ? [] : [..."ABCD"].map(id => ({ id, content: [] })) });
}
export { median };
