/* Recognised letters and patches of ink -> the same evidence that a page with text gives. */
import { median } from "./layout.js";

/** Every stretch of at least `least` rows where `free` holds, small interruptions allowed. */
function stretches(H, free, slack, least) {
  const out = [];
  let from = -1, last = -1;
  for (let y = 0; y <= H; y++) {
    if (y < H && free(y)) { if (from < 0) from = y; last = y; }
    else if (from >= 0 && (y === H || y - last > slack)) { if (last + 1 - from >= least) out.push([from, last + 1]); from = -1; }
  }
  return out;
}
const total = list => list.reduce((sum, [a, b]) => sum + b - a, 0);

/**
 * Splits a page into the parts that are read one after the other. A printed line or a clear strip in the middle
 * separates two columns, and a title across the page can interrupt them.
 */
export function columnsOf(dark, W, H, scale, fold = null) {
  const whole = [{ x0: 0, y0: 0, x1: W, y1: H }], left = Math.round(W * 0.38), right = Math.round(W * 0.62), least = Math.round(H * 0.125), ink = (x, y) => dark[y * W + x];
  const empty = y => { for (let x = 0; x < W; x++) if (ink(x, y)) return false; return true; };
  // a part starts and ends between two lines of print, never inside one
  const between = y => { for (let d = 0; d < scale * 16; d++) for (const at of [y - d, y + d]) if (at <= 0 || at >= H || empty(at)) return Math.max(0, Math.min(H, at)); return y; };
  const parts = (x0, x1, list) => {
    const out = [];
    let at = 0;
    for (const [from, to] of list) {
      const y0 = Math.max(at, between(from)), y1 = between(to);
      if (y1 <= y0) continue;
      if (y0 > at) out.push({ x0: 0, y0: at, x1: W, y1: y0 });
      out.push({ x0: 0, y0, x1: x0, y1, divider: { x0: (x0 + x1) / 2, x1: (x0 + x1) / 2 + 1, y0, y1 } }, { x0: x1, y0, x1: W, y1 });
      at = y1;
    }
    if (at < H) out.push({ x0: 0, y0: at, x1: W, y1: H });
    return out;
  };
  // the line between the columns was followed down the page, and the columns go on below its end
  if (fold) return parts(fold.x - 1, fold.x + 2, [[fold.y0, H]]);
  // the text of a column reaches close to the middle, options or a drawing seldom do on both sides
  const rows = (a, b, y0, y1) => { let n = 0; for (let y = y0; y < y1; y++) for (let x = a; x < b; x++) if (ink(x, y)) { n++; break; } return n; };
  const near = Math.round(W * 0.12), edge = Math.round(W * 0.04), isColumn = (a, b, from, to, y0, y1) => { const n = rows(a, b, y0, y1); return n > (y1 - y0) * 0.15 && rows(from, to, y0, y1) > n * 0.35; };
  const options = [], offer = (x0, x1, list) => {
    const good = list.filter(([a, b]) => isColumn(edge, x0, x0 - near, x0, a, b) && isColumn(x1, W - edge, x1, x1 + near, a, b));
    // columns are about equally wide; the gap after the numbers of the right column is not the gap between the columns
    if (total(good) > H * 0.25) options.push({ x0, x1, list: good, score: total(good) / H - (Math.abs((x0 + x1) / 2 - W / 2) / W) * 2 });
  };
  for (let x = left; x < right; x++) {
    const list = stretches(H, y => ink(x, y) || ink(x + 1, y), scale * 2, least);
    if (total(list) < H * 0.25) continue;
    let end = x + 1;
    const solid = c => { let n = 0; for (const [a, b] of list) for (let y = a; y < b; y++) n += ink(c, y); return n > total(list) * 0.3; };
    while (end < right && solid(end)) end++;
    if (end - x <= scale * 3) offer(x - 1, end + 1, list);
    x = end;
  }
  // a line too thin to be seen, or none at all: the columns leave a strip free of ink, with print on both sides of it
  const wide = Math.round(scale * 4), count = new Uint16Array(H);
  let strip = null;
  for (let y = 0; y < H; y++) for (let x = left; x < left + wide; x++) count[y] += ink(x, y);
  for (let x = left; x <= right; x++) {
    const list = x < right ? stretches(H, y => !count[y], 0, least) : [], size = total(list);
    if (strip && size === strip.size) strip.x1 = x + wide;
    else {
      if (strip) { const middle = Math.round((strip.x0 + strip.x1) / 2); offer(middle, middle, strip.list); }
      strip = size > H * 0.25 ? { x0: x, x1: x + wide, size, list } : null;
    }
    for (let y = 0; y < H; y++) count[y] += ink(x + wide, y) - ink(x, y);
  }
  const best = options.sort((a, b) => b.score - a.score)[0];
  return best ? parts(best.x0, best.x1, best.list) : whole;
}

/** Connected patches of ink, in points. */
export function inkBoxes(dark, W, H, scale) {
  const parent = [], box = [];
  const root = a => { while (parent[a] !== a) a = parent[a] = parent[parent[a]]; return a; };
  let before = [];
  for (let y = 0; y < H; y++) {
    const now = [], at = y * W;
    let k = 0;
    for (let x = 0; x < W; x++) {
      if (!dark[at + x]) continue;
      const x0 = x;
      while (x < W && dark[at + x]) x++;
      let id = -1;
      while (k < before.length && before[k].x1 < x0) k++;
      for (let j = k; j < before.length && before[j].x0 <= x; j++) {
        const other = root(before[j].id);
        if (id < 0) id = other;
        else if (other !== id) {
          parent[other] = id;
          const a = box[id], b = box[other];
          a.x0 = Math.min(a.x0, b.x0); a.x1 = Math.max(a.x1, b.x1); a.y0 = Math.min(a.y0, b.y0); a.y1 = Math.max(a.y1, b.y1); a.n += b.n;
        }
      }
      if (id < 0) { id = parent.length; parent.push(id); box.push({ x0, x1: x, y0: y, y1: y + 1, n: 0 }); }
      const b = box[id];
      b.x0 = Math.min(b.x0, x0); b.x1 = Math.max(b.x1, x); b.y1 = y + 1; b.n += x - x0;
      now.push({ x0, x1: x, id });
    }
    before = now;
  }
  return box.filter((b, i) => parent[i] === i && b.n > scale).map(b => ({ x0: b.x0 / scale, x1: b.x1 / scale, y0: b.y0 / scale, y1: b.y1 / scale, n: b.n }));
}

const middle = (b, o) => (b.x0 + b.x1) / 2 >= o.x0 && (b.x0 + b.x1) / 2 <= o.x1 && (b.y0 + b.y1) / 2 >= o.y0 && (b.y0 + b.y1) / 2 <= o.y1;

/** Columns belong to the design of a paper: a gap that other pages do not have comes from a drawing. */
export function agreedDividers(list) {
  const all = list.flatMap((p, i) => (p.dividers ?? []).map(d => ({ ...d, i }))), near = d => new Set(all.filter(o => Math.abs(o.x0 - d.x0) < 14).map(o => o.i)).size;
  return list.map((_, i) => all.filter(d => d.i === i && near(d) >= Math.max(1, list.length * 0.4)));
}

/** The line between the columns, however thick or broken it was printed, is replaced by the clean one. */
export const withDividers = (boxes, dividers) => [...boxes.filter(b => !(b.x1 - b.x0 < 6 && dividers.some(d => Math.abs((b.x0 + b.x1) / 2 - d.x0) < 10 && b.y1 > d.y0 && b.y0 < d.y1 && b.y1 - b.y0 > 30))), ...dividers];

const sideOf = (b, middle) => ((b.x0 + b.x1) / 2 > middle ? 1 : 0);
/** The lines of print of both columns. */
const columnLines = ({ words, dividers }, width) => { const middle = dividers[0]?.x0 ?? width / 2; return [0, 1].map(s => linesOf(words.filter(w => sideOf(w, middle) === s))); };

/** Where most lines of a column start, close to `about` if that is known. */
function usualStart(lines, about = null) {
  const near = l => lines.filter(o => Math.abs(o.x0 - l.x0) < 3), numbers = lines.filter(l => /^\W?\d{1,3}[.,]/.test(l.words[0].text));
  // the numbers of the questions stand in front of it, and pages differ only a little in size
  const score = l => near(l).length + (about === null ? 0 : numbers.filter(n => l.x0 - n.x0 > 20 && l.x0 - n.x0 < 36).length * 4 - Math.abs(l.x0 - about) * 0.25);
  const best = lines.map(l => ({ l, n: score(l) })).sort((a, b) => b.n - a.n)[0];
  return best && near(best.l).length > (about === null ? 5 : 2) ? median(near(best.l).map(l => l.x0)) : null;
}

/**
 * Every photograph shows the page at another place, with a strip of the table or of the next page beside it.
 * `lead` tells where the lines of each column start; what lies outside the print is left out.
 */
function framed({ words, boxes, dividers, ...rest }, width, height, usual) {
  const middle = dividers[0]?.x0 ?? width / 2, side = b => sideOf(b, middle), inside = columnLines({ words, dividers }, width), lines = inside.flat();
  // on a page full of drawings most lines are labels, so the width of a column comes from all pages
  const lead = inside.map((l, s) => usualStart(l, middle + usual[s]));
  if (lead.some(x => x === null) || !dividers.length) return { words, boxes, dividers, ...rest };
  const reach = middle - lead[0], from = lead[0] - 42, to = lead[1] + reach + 6;
  // the number of the page and of the booklet stand alone above the print
  const heads = lines.filter(l => l.y1 < height * 0.17 && l.words.every(w => /^\W*\d{0,3}\W*$/.test(w.text) && !/\d\s?[.,:]/.test(w.text)) && /\d/.test(l.words.map(w => w.text).join("")) && !inside[side(l)].some(o => o !== l && (o.y0 + o.y1) / 2 < l.y1 && o.words.length > 2) && !(Math.abs(l.x0 - lead[side(l)]) < 40 && lines.some(o => o !== l && o.words.length > 1 && o.x0 - l.x1 < 20 && o.x0 > l.x0 && Math.abs(o.y1 - l.y1) < 5)));
  // so do notes written by hand; the print starts with the first line of real words or with an option
  const print = s => Math.min(height * 0.17, ...inside[s].filter(l => l.x0 > lead[s] - 40 && l.x0 < lead[s] + 40 && (l.words.filter(w => /^\p{L}{3,}[.,:;?]?$/u.test(w.text)).length >= 2 || /^(\(\s?[1-4]\s?\)|\d{1,3}[.,])/.test(l.words[0].text))).map(l => l.y0 - 2));
  const top = [0, 1].map(s => Math.max(0, print(s) >= height * 0.17 ? 0 : print(s), ...heads.filter(l => side(l) === s).map(l => l.y1 + 3)));
  const kept = b => b.n === 0 || (b.x0 > from - 8 && b.x0 < to && b.x1 < to + 25 && (b.y0 + b.y1) / 2 > top[side(b)] - 1 && b.y1 > top[side(b)] + (top[side(b)] ? 5 : 0));
  // crumbs of the line between the columns are read as letters
  const crumb = b => b.n !== 0 && Math.abs((b.x0 + b.x1) / 2 - middle) < 5 && b.x1 - b.x0 < 5;
  // the edge of the photograph below the print
  const edge = b => b.n > 0 && b.y0 > height * 0.9 && b.x1 - b.x0 > 40 && (b.y1 - b.y0 < 4 || b.n > (b.x1 - b.x0) * (b.y1 - b.y0) * 3);
  return { words: words.filter(w => kept(w) && !(crumb(w) && !/[\d\p{L}]{2}/u.test(w.text))), boxes: boxes.filter(b => kept(b) && !crumb(b) && !edge(b)), dividers, ...rest, lead };
}

/** Photographed pages one by one. What follows the last page with questions, such as an advertisement, is left out. */
export function framedPages(list) {
  const starts = list.filter(p => p.dividers.length).map(p => columnLines(p, p.width).map(l => usualStart(l)).map(x => x !== null && x - p.dividers[0].x0));
  const usual = [0, 1].map(s => median(starts.map(x => x[s]).filter(x => x !== false)) ?? 0);
  const out = list.map(p => framed(p, p.width, p.height, usual)), numbered = p => p.lead && linesOf(p.words).some(l => /^\d{1,3}\s?[.,]/.test(l.words[0].text) && p.lead.some(x => l.x0 - x > -40 && l.x0 - x < -20)), last = out.findLastIndex(numbered);
  return last < 0 ? out : out.map((p, i) => (i > last ? { ...p, words: [], boxes: [], dividers: [] } : p));
}

/** Ink at the same place on many pages is a running title, a frame or a mark of the publisher. */
export function withoutRepeats(list) {
  const cells = new Map(), key = (x, y) => `${x}|${y}`;
  list.forEach((p, i) => p.boxes.forEach(b => { const k = key(Math.round(b.x0 / 2), Math.round(b.y0 / 2)); if (!cells.has(k)) cells.set(k, []); cells.get(k).push({ b, i }); }));
  const need = Math.max(3, list.length * 0.4);
  const repeated = (b, height, share = need) => {
    const margin = b.y1 < height * 0.13 || b.y0 > height * 0.87, big = b.x1 - b.x0 > 60 || b.y1 - b.y0 > 60;
    if (!margin && !big) return false;
    const on = new Set(), x = Math.round(b.x0 / 2), y = Math.round(b.y0 / 2);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const o of cells.get(key(x + dx, y + dy)) ?? []) if (Math.abs(o.b.x0 - b.x0) < 1.5 && Math.abs(o.b.y0 - b.y0) < 1.5 && Math.abs(o.b.x1 - b.x1) < 1.5 && Math.abs(o.b.y1 - b.y1) < 1.5 && Math.abs(o.b.n - b.n) <= Math.max(4, b.n * 0.05)) on.add(o.i);
    return on.size >= share;
  };
  // the same shape on nearly every page is part of the page, whatever stands next to it
  const always = Math.max(3, list.length * 0.7);
  // a scanned page never lies in exactly the same place, but its running title has the same words
  const plain = w => w.text.toLowerCase().replace(/[^a-z]/g, ""), edges = list.map(p => p.words.filter(w => plain(w).length > 3 && (w.y1 < p.height * 0.1 || w.y0 > p.height * 0.9)));
  // elsewhere on the page only a whole phrase at exactly the same place counts
  const inside = list.map(p => p.words.filter(w => plain(w).length > 3)), phrase = (w, l) => l.some(o => plain(o) === plain(w) && Math.abs(o.x0 - w.x0) < 3 && Math.abs(o.y0 - w.y0) < 3);
  const stamped = w => inside.filter(l => phrase(w, l)).length >= Math.max(4, list.length * 0.3);
  const running = w => edges.filter(l => l.some(o => plain(o) === plain(w) && Math.abs(o.x0 - w.x0) < 12 && Math.abs(o.y0 - w.y0) < 8)).length >= need;
  // the frame around a page and rules from edge to edge hold no question
  const border = (b, p) => b.n > 0 && ((b.y1 - b.y0 > p.height * 0.6 && b.x1 - b.x0 < 6) || (b.x1 - b.x0 > p.width * 0.8 && b.y1 - b.y0 < 6) || (b.y1 - b.y0 > p.height * 0.6 && b.x1 - b.x0 > p.width * 0.8));
  return list.map((p, i) => {
    p = { ...p, boxes: p.boxes.filter(b => !border(b, p)) };
    const stamps = inside[i].filter(stamped), heads = [...edges[i].filter(running), ...stamps.filter(w => stamps.some(o => o !== w && Math.abs(o.y1 - w.y1) < 6))], inHead = b => heads.some(h => Math.abs((b.y0 + b.y1) / 2 - (h.y0 + h.y1) / 2) < Math.max(6, (h.y1 - h.y0) * 0.35) || (b.x1 - b.x0 > 100 && b.y1 - b.y0 < 6 && b.y0 > h.y0 - 14 && b.y1 < h.y1 + 14));
    const fixed = new Set(p.boxes.filter(b => b.x1 - b.x0 > 2.5 && repeated(b, p.height, always)));
    // a piece of a logo can be drawn a little differently every time
    const page = o => (o.y1 < p.height * 0.1 || o.y0 > p.height * 0.9) && [...fixed].filter(b => Math.abs((b.y0 + b.y1 - o.y0 - o.y1) / 2) < 10 && b.x0 < o.x1 + 40 && b.x1 > o.x0 - 40).length >= 3;
    p = { ...p, words: p.words.filter(w => !inHead(w) && !page(w)), boxes: p.boxes.filter(b => !inHead(b) && !fixed.has(b) && !page(b)) };
    const gone = new Set(p.boxes.filter(b => repeated(b, p.height))), small = b => b.y1 - b.y0 < 60 && b.x1 - b.x0 < 60;
    const again = new Set(p.words.filter(w => { const inside = p.boxes.filter(b => middle(b, w) && small(b)); return inside.length && inside.filter(b => gone.has(b)).length >= inside.length * 0.6; }));
    // question numbers often start a page at the same place; only words show that a line is a running title
    const titles = [...again].filter(w => /\p{L}{3}/u.test(w.text)), title = w => titles.some(t => Math.abs(t.y1 - w.y1) < 6);
    const lost = new Set([...again].filter(title)), words = p.words.filter(w => !lost.has(w));
    // an unread number in front of a line of print
    const starts = (b, w) => b.y1 - b.y0 < 14 && w.x0 - b.x1 > -1 && w.x0 - b.x1 < 30 && Math.abs((b.y0 + b.y1) / 2 - (w.y0 + w.y1) / 2) < 6;
    // columns are recognised by the line between them, so that line stays
    return { ...p, words, boxes: p.boxes.filter(b => !gone.has(b) || b.x1 - b.x0 < 2.5 && b.y1 - b.y0 > 60 || (small(b) && words.some(w => middle(b, w) || starts(b, w)))) };
  });
}

/** How much of the size of a font a word fills: letters without ascenders are lower than capitals. */
function sizeOf(word) {
  const t = word.text, up = /[A-Zbdfhklt0-9()[\]|/]/.test(t), down = /[gpqyj()[\]|,;/]/.test(t), high = word.y1 - word.y0;
  if (!/[\p{L}\p{N}]/u.test(t)) return null;
  return high / (up && down ? 0.93 : up ? 0.72 : down ? 0.69 : 0.48);
}

/** Rows of letter-sized ink inside `part` where no word was read. */
export function missedLines(boxes, words, part) {
  const left = boxes.filter(b => b.y1 - b.y0 > 3 && b.y1 - b.y0 < 14 && b.x1 - b.x0 > 0.8 && b.x1 - b.x0 < 16 && middle(b, part) && !words.some(w => middle(b, { x0: w.x0 - 1, x1: w.x1 + 1, y0: w.y0 - 2, y1: w.y1 + 2 }))), rows = [];
  for (const b of left.sort((a, o) => a.y1 - o.y1)) {
    const row = rows.find(r => Math.min(r.y1, b.y1) - Math.max(r.y0, b.y0) > (b.y1 - b.y0) * 0.5);
    if (row) { row.n++; row.y0 = Math.min(row.y0, b.y0); row.y1 = Math.max(row.y1, b.y1); row.x0 = Math.min(row.x0, b.x0); row.x1 = Math.max(row.x1, b.x1); } else rows.push({ n: 1, x0: b.x0, x1: b.x1, y0: b.y0, y1: b.y1 });
  }
  return rows.filter(r => r.n >= 6 && r.y1 - r.y0 < 30).sort((a, b) => a.y0 - b.y0);
}

/** Words standing on one line, without a wide gap between them. */
export function linesOf(words) {
  const out = [];
  for (const w of [...words].sort((a, b) => a.x0 - b.x0)) {
    const size = sizeOf(w), foot = /[gpqyjQ()[\]|,;/$]/.test(w.text) ? null : w.y1;
    const line = out.filter(l => w.x0 - l.x1 < 16 && Math.min(l.y1, w.y1) - Math.max(l.y0, w.y0) > Math.min(l.y1 - l.y0, w.y1 - w.y0) * 0.5).sort((a, b) => Math.abs(a.y1 - w.y1) - Math.abs(b.y1 - w.y1))[0];
    if (line) { line.words.push(w); line.x1 = Math.max(line.x1, w.x1); line.y0 = Math.min(line.y0, w.y0); line.y1 = Math.max(line.y1, w.y1); } else out.push({ words: [w], x0: w.x0, x1: w.x1, y0: w.y0, y1: w.y1, sizes: [], feet: [] });
    const own = line ?? out.at(-1);
    if (size) own.sizes.push(size);
    if (foot !== null && size) own.feet.push(foot);
  }
  return out;
}

export function asGlyphs(list) {
  const lines = list.map(p => linesOf(p.words));
  const usual = median(lines.flatMap(l => l.flatMap(o => (o.words.length > 4 && o.sizes.length ? [median(o.sizes)] : [])))) || 10;
  return list.map((p, k) => {
    const glyphs = [];
    for (const l of lines[k]) {
      const own = l.sizes.length ? median(l.sizes) : usual;
      // small differences come from the measuring, not from the print
      l.s = own > usual * 1.35 ? own : own < usual * 0.6 ? own : usual;
      l.y = l.feet.length ? median(l.feet) : l.y1 - l.s * 0.21;
    }
    // pieces of one line of print share its foot
    const rows = [...lines[k]].sort((a, b) => a.y - b.y);
    rows.forEach((l, i) => { const o = rows[i - 1]; if (o && l.y - o.y < usual * 0.3) l.y = o.y; });
    for (const l of lines[k]) l.words.sort((a, b) => a.x0 - b.x0).forEach((w, i) => {
      const base = { y: l.y, s: l.s, tilted: false, it: false, bd: false, font: "picture", face: null, glyph: null };
      const last = l.words[i - 1];
      if (last && w.x0 > last.x1) glyphs.push({ ...base, i: glyphs.length, ch: " ", space: true, x0: last.x1, x1: w.x0 });
      // letters of one word belong together, however far apart they are printed
      w.letters.forEach((s, j) => glyphs.push({ ...base, i: glyphs.length, ch: s.ch, space: false, x0: s.x0, x1: Math.max(s.x1, s.x0 + 0.5, (w.letters[j + 1]?.x0 ?? 0) - l.s * 0.1) }));
      // a gap between words is always seen as one
      const first = glyphs[glyphs.length - w.letters.length];
      if (last && first && first.x0 - last.x1 < l.s * 0.2) first.x0 = Math.min(first.x1 - 0.2, last.x1 + l.s * 0.2);
    });
    // ink that reaches above or below its line, such as the lower half of a fraction, is kept as ink
    const line = new Map(lines[k].flatMap(l => l.words.map(w => [w, l]))), covered = (b, w) => middle(b, w) && b.y0 > line.get(w).y - line.get(w).s * 0.76 && b.y1 < line.get(w).y + line.get(w).s * 0.25;
    const art = p.boxes.filter(b => !p.words.some(w => covered(b, w)))
      // only the lines found between columns may look like one; those of a table or a circuit may not
      .map((b, i) => ({ ...b, x1: b.n > 0 && b.y1 - b.y0 > 30 ? Math.max(b.x1, b.x0 + 2.6) : b.x1, path: -1 - i, op: -1 - i, stroked: true }));
    return { n: p.n, glyphs, art, patches: p.boxes };
  });
}

/** How well recognised letters fit a number: every digit that is there in the right order counts. */
function likeness(text, number) {
  const digits = text.replace(/[lI|]/g, "1").replace(/[Oo]/g, "0").replace(/S/g, "5").replace(/B/g, "8").replace(/Z/g, "2").replace(/\D/g, ""), want = String(number);
  let same = 0, at = 0;
  for (const d of digits) { const k = want.indexOf(d, at); if (k >= 0) { same++; at = k + 1; } }
  return same / Math.max(want.length, digits.length, 1);
}

/**
 * Numbers that were read wrongly or not at all. Between "62." and "64." only "63." can stand, so a line that starts
 * with something like a number, at the place where the paper prints its numbers, is taken for the missing one.
 */
export function mendNumbers(anchors, rows, pages, body, headings) {
  const out = [], edge = a => a.x0 - a.region.x0, column = a => a.region.x0 > 0;
  // in many papers nothing but the numbers starts this far left
  const starts = new Set(anchors.map(a => a.row)), typical = median(anchors.map(edge)), there = rows.filter(r => r.runs[0].list?.length && Math.abs(r.x0 - r.region.x0 - typical) < body * 0.35);
  const reserved = there.filter(r => starts.has(r)).length > there.length * 0.8;
  /** What starts a row at the place of the numbers, or null. Pages can lie a little differently, so the nearest questions tell the place. */
  const candidate = (row, i) => {
    const page = pages[row.region.page - 1], side = row.region.x0 > 0;
    if (!page.pictured || !row.runs[0].list?.length) return null;
    const mates = anchors.filter(b => column(b) === side).sort((a, b) => Math.abs(anchors.indexOf(a) - i) - Math.abs(anchors.indexOf(b) - i)).slice(0, 5), at = median((mates.length ? mates : anchors).map(edge)) + row.region.x0;
    const run = row.runs[0], text = run.text.match(/^\W{0,2}(Q\s*[.,]?\s*)?[\dlIOoSBZ|](\s?[.,]?\s?[\dlIOoSBZ|]){0,2}\s*[.,):]?(?=\s|$|\D)/)?.[0];
    let glyphs = null, odd = false;
    if (Math.abs(run.x0 - at) < body * 0.5 && text && /\d|[.):]/.test(text)) { let need = text.replace(/\s/g, "").length; glyphs = run.list.filter(g => (need -= g.ch.length) >= -g.ch.length + 1); }
    if (!glyphs && (reserved || (/^Q/.test(run.text) && anchors[0].style === "Q")) && Math.abs(run.x0 - at) < body * 0.35) { glyphs = run.list.filter(g => g.x0 < at + body * 1.5); odd = true; }
    if (glyphs) return { row, glyphs, x0: glyphs[0].x0, x1: glyphs.at(-1).x1, text: odd ? "" : text.trim() };
    // ink that was not recognised, alone in the column of the numbers
    const ink = page.art.filter(b => b.x0 > at - body * 0.4 && b.x1 < at + body * 2 && b.y1 < row.y + body * 0.4 && b.y0 > row.y - body * 1.4 && b.y1 - b.y0 < body);
    if (!ink.some(b => b.y1 - b.y0 > body * 0.5 && Math.abs(b.x0 - at) < body * 0.4) || run.x0 < Math.max(...ink.map(b => b.x1)) + body * 0.2) return null;
    return { row, glyphs: [], x0: Math.min(...ink.map(b => b.x0)), x1: Math.max(...ink.map(b => b.x1)), text: "" };
  };
  const anchor = (c, k, style) => ({ k, y: c.row.y, x0: c.x0, x1: c.x1, r: c.row.r, region: c.row.region, glyphs: c.glyphs, row: c.row, label: style === "Q" ? `Q.${k}` : `${k}.`, style, bold: false, weak: false, mended: true });
  anchors.forEach((a, i) => {
    const before = anchors[i - 1], opening = !before || (a.k > 1 && a.k <= before.k);
    const missing = opening ? Array.from({ length: Math.min(a.k - 1, 12) }, (_, n) => a.k - Math.min(a.k - 1, 12) + n) : Array.from({ length: Math.max(0, a.k - before.k - 1) }, (_, n) => before.k + 1 + n);
    if (missing.length) {
      const list = rows.slice(before ? before.row.index + 1 : 0, a.row.index).map(row => candidate(row, i)).filter(Boolean);
      // the best way to give the lines to the missing numbers, in order
      const best = Array.from({ length: list.length + 1 }, () => Array(missing.length + 1).fill(0));
      const worth = (l, n) => { const same = likeness(list[l].text, missing[n]); return same > 0.3 ? 1 + same : list.length === missing.length ? 0.5 : !list[l].text ? 0.2 : 0; };
      for (let l = 1; l <= list.length; l++) for (let n = 1; n <= missing.length; n++) best[l][n] = Math.max(best[l - 1][n], best[l][n - 1], worth(l - 1, n - 1) ? best[l - 1][n - 1] + worth(l - 1, n - 1) : 0);
      const taken = [];
      for (let l = list.length, n = missing.length; l && n;) {
        if (best[l][n] === best[l - 1][n]) l--; else if (best[l][n] === best[l][n - 1]) n--;
        else { l--; n--; taken.unshift(anchor(list[l], missing[n], a.style)); }
      }
      out.push(...taken);
    }
    out.push(a);
    // after the last number of a part, a line that nearly reads as the next number is that number
    const next = anchors[i + 1];
    if (next && next.k > a.k) return;
    const until = Math.min(next?.row.index ?? rows.length, headings.find(h => h.index > a.row.index && (h.section || h.subject))?.index ?? Infinity);
    for (const row of rows.slice(a.row.index + 1, until)) {
      const c = candidate(row, i), k = out.at(-1).k + 1;
      // so is unread ink that stands alone at the place of the numbers
      if (c && (c.glyphs.length ? k > 9 && likeness(c.text, k) > 0.6 : true)) out.push(anchor(c, k, a.style));
    }
  });
  return out;
}

/**
 * The questions of a photographed booklet. Its numbers stand alone beside the lines, but pencil marks and bad light
 * make many of them unreadable. They simply count up, so all of them together are matched to 1, 2, 3 ...
 */
export function countNumbers(rows, pages, body) {
  const spots = [];
  for (const row of rows) {
    const page = pages[row.region.page - 1], { lead } = row.region, run = row.runs[0];
    if (lead == null || !run.list?.length || run.x0 > lead + body * 1.5) continue;
    const ink = page.patches.filter(b => (b.x0 + b.x1) / 2 > lead - body * 4 && (b.x0 + b.x1) / 2 < lead - body * 0.2 && b.x1 < lead + body * 1.2 && (b.y0 + b.y1) / 2 > row.y - body * 0.95 && (b.y0 + b.y1) / 2 < row.y + body * 0.25 && b.y1 - b.y0 > body * 0.35);
    const read = /^(\W|\d\s){0,2}[\dSOBZlI|§%]{1,4}\s?[.,:]/.test(run.text) && run.x0 < lead - body * 1.6 && run.x0 > lead - body * 4.4;
    if (!read && (!ink.length || (ink.length < 2 && ink[0].x1 - ink[0].x0 < body * 0.9) || Math.min(...ink.map(b => b.x0)) > lead - body * 1.6)) continue;
    const glyphs = run.list.filter(g => (g.x0 + g.x1) / 2 < lead - body * 0.15), text = glyphs.map(g => g.ch).join("").trim();
    // the letters of a list and the labels of options stand there too
    if (/^\W{0,2}([A-HPQR][.,:]|[([{]\s?[1-4A-Da-d]\s?[)\]}]|[1-4]\s?\))/.test(run.text)) continue;
    // the first line of a question can be unreadable, and then its number stands above the line that was read
    const digits = page.patches.filter(b => b.x0 > lead - body * 4 && b.x1 < lead - body * 0.2 && b.y1 - b.y0 > body * 0.5 && b.y1 - b.y0 < body && b.y1 > row.y - body * 1.7 && b.y1 < row.y + body * 0.3), foot = digits.length > 1 ? median(digits.map(b => b.y1)) : row.y;
    const y = row.y - foot > body * 0.7 && !rows.some(o => o.r === row.r && Math.abs(o.y - foot) < body * 0.4) ? foot : row.y;
    const last = spots.at(-1), spot = { row, y, glyphs, text, x0: Math.min(run.x0, ...ink.map(b => b.x0)), x1: Math.max(lead - body, ...ink.map(b => b.x1)) };
    // both halves of a crossed number
    if (last?.row.r === row.r && row.y - last.row.y < body * 1.2) { if (!/\d/.test(last.text)) Object.assign(last, { glyphs, text }); } else spots.push(spot);
  }
  const most = Math.min(300, spots.length * 2), best = [new Float64Array(most + 1).map((_, n) => -0.7 * n)], way = [];
  const worth = (spot, n) => { const same = likeness(spot.text, n); return same === 1 ? 2 : same > 0.5 ? 1 : /\d/.test(spot.text) ? 0.3 : 0.1; };
  spots.forEach((spot, i) => {
    const now = new Float64Array(most + 1), from = new Uint8Array(most + 1);
    now[0] = best[i][0] - 0.4;
    for (let n = 1; n <= most; n++) {
      const take = best[i][n - 1] + worth(spot, n), leave = best[i][n] - 0.4, miss = now[n - 1] - 0.7;
      now[n] = Math.max(take, leave, miss); from[n] = now[n] === take ? 1 : now[n] === leave ? 0 : 2;
    }
    best.push(now); way.push(from);
  });
  const out = [];
  for (let i = spots.length, n = best.at(-1).indexOf(Math.max(...best.at(-1))); i && n;) {
    const step = way[i - 1][n];
    if (step === 2) { n--; continue; }
    i--;
    if (step === 0) continue;
    const { row, y, glyphs, x0, x1 } = spots[i];
    out.unshift({ k: n, y, x0, x1, r: row.r, region: row.region, glyphs, row, label: `${n}.`, style: "N", bold: false, weak: false, mended: true });
    n--;
  }
  return out;
}

/** Which questions have options: labels are often misread, but they stand where the labels of the whole paper stand. */
export function findPictureOptions(drafts, body) {
  const all = drafts.flat(2);
  // the ways to print a label: what it looks like when read well, and what is left of it when read badly
  const styles = [
    { sure: /^\(\s*[A-Da-d1-4]\s*\)/, like: /^[([{]?\s*[A-Da-d1-4860&©®€@¢]\s*[)\]}]|^\(\s*[A-Da-d1-4]\s|^[©®]|^\(\s*[\dA-DlIZzSs|]\S?(?![a-z]{2})/ },
    { sure: /^[A-D]\s*[.)]|^[B-D](\s+[\p{L}\d]|$)/u, like: /^([A-D](?=\s|[.,:)]|\d|$)|C[lLc](?=\s|[.,:)]|$))/ },
    { sure: /^[a-d]\s*[.)]/, like: /^([a-d](?=\s|[.,:)]|\d)|[¢©](?=\s|[.,:)]))/ },
  ].map(s => ({ ...s, found: all.filter(r => s.sure.test(r.text)) }));
  const { like, found: sure } = styles.reduce((a, b) => (b.found.length > a.found.length ? b : a));
  const places = sure.filter(r => sure.filter(o => Math.abs(o.x - r.x) < body * 0.4).length >= Math.max(3, sure.length * 0.03)).map(r => r.x);
  return drafts.map(slices => {
    const spots = [];
    for (const list of slices) for (const r of list) if (like.test(r.text) && places.some(x => Math.abs(x - r.x) < body * 0.8) && !spots.some(o => o.list === list && Math.abs(o.x - r.x) < body && Math.abs(o.y - r.y) < body)) spots.push({ ...r, list });
    // a sentence can start with "A", but not with two different labels
    return spots.length >= 2 && new Set(spots.map(s => s.text.replace(/^\W*/, "")[0]?.toLowerCase() ?? s.text[0])).size >= 2;
  });
}

/**
 * A subject has its questions with options together and those with a number to enter together. A single question
 * that seems to be of the other kind in the middle of them was misread.
 */
export function settleTypes(questions) {
  const open = q => q.pictured && !q.typed, group = q => `${q.subject}|${q.section}`;
  const blocks = [...new Set(questions.filter(open).map(group))].map(key => {
    const mine = questions.filter(q => open(q) && group(q) === key), choice = mine.map(q => q.type !== "numerical");
    // labels are missed more often than seen where there are none
    const faults = Array.from({ length: mine.length + 1 }, (_, cut) => choice.reduce((n, c, i) => n + (c && i >= cut ? 2 : !c && i < cut ? 1 : 0), 0)), least = Math.min(...faults);
    return { mine, faults, least, cut: faults.indexOf(least) };
  });
  for (const { mine, faults, least, cut } of blocks) {
    if (mine.length < 5 || least > mine.length * 0.3) continue;
    // subjects of one paper share the same plan, so a close call goes the way of the others
    const plan = blocks.filter(b => b.mine.length === mine.length).map(b => b.cut), usual = median(plan), end = faults[usual] <= least + 1 && plan.filter(c => c === usual).length > plan.length / 2 ? usual : cut;
    const kind = mine.find(q => q.type !== "numerical")?.type ?? "single-correct", last = mine.length >= 20 && mine.length - end < 4 ? mine.length : end;
    mine.forEach((q, i) => {
      if ((q.type !== "numerical") === i < last) return;
      q.type = i < last ? kind : "numerical";
      q.options = i < last ? [..."ABCD"].map(id => ({ id, content: [] })) : [];
    });
  }
}

/** Smallest number of letters to change, add or leave out to turn one word into the other. */
function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

/** The line that gives the answer away, also when some of its letters were misread: "AMSWER: A", "Offlcial Ans. by NTA (4)". */
export function misreadAnswer(text) {
  const t = text.trim(), first = t.match(/^\W{0,2}([\p{L}\d]{4,8})\s*[:;.]/u)?.[1];
  if (first && distance(first.toUpperCase(), "ANSWER") <= 2) return "ans";
  if (first && first.length > 5 && distance(first.toUpperCase(), "SOLUTION") <= 2) return "sol";
  if (/^\W{0,2}[\p{L}\d]{3,9}\s+an[s5]\W/iu.test(t)) return "ans";
  if (/^\W{0,2}([s5]o[l1I|]|an[s5])\s?[.,:]/i.test(t)) return /^\W{0,2}a/i.test(t) ? "ans" : "sol";
  return undefined;
}
