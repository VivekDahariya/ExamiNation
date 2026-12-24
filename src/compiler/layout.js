/*
 * Page layout: running headers, columns and reading order.
 *
 * The output is one ordered list of regions for the whole document, so a
 * question that starts at the foot of one column and ends on the next page is
 * simply a range in that list.
 */
import { layoutRules } from "./grids.js";

export const median = list => {
  const a = [...list].sort((x, y) => x - y);
  return a.length ? a[a.length >> 1] : 0;
};

export function bodySize(pages) {
  const count = new Map();
  for (const p of pages) for (const g of p.glyphs) {
    if (g.ch && /[a-z]/i.test(g.ch)) { const k = Math.round(g.s * 2) / 2; count.set(k, (count.get(k) ?? 0) + 1); }
  }
  return [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 10;
}

/** Glyphs sharing a baseline, split where a gap is wider than `gap` ems. */
export function runs(glyphs, gap = 1.2) {
  const rows = [];
  for (const g of [...glyphs].filter(g => !g.space && g.ch && g.s > 2).sort((a, b) => a.y - b.y)) {
    const row = rows.at(-1);
    if (row && g.y - row.y <= 0.15 * g.s) row.list.push(g); else rows.push({ y: g.y, list: [g] });
  }
  const out = [];
  for (const row of rows) {
    row.list.sort((a, b) => a.x0 - b.x0);
    let cur = null;
    for (const g of row.list) {
      if (cur && g.x0 - cur.x1 <= gap * g.s) { cur.list.push(g); cur.x1 = Math.max(cur.x1, g.x1); }
      else out.push(cur = { y: row.y, x0: g.x0, x1: g.x1, list: [g] });
    }
  }
  for (const r of out) r.text = r.list.map((g, i) => (i && g.x0 - r.list[i - 1].x1 > 0.16 * g.s ? " " : "") + g.ch).join("");
  return out;
}

/** Shadowed or thickened titles print every letter twice, slightly shifted. */
export function withoutShadows(glyphs) {
  const seen = new Map();
  return glyphs.filter(g => {
    const twin = (seen.get(g.ch) ?? []).some(o => Math.abs(o.x0 - g.x0) < g.s * 0.06 && Math.abs(o.y - g.y) < g.s * 0.06 && Math.abs(o.s - g.s) < 0.1);
    if (!twin) seen.set(g.ch, [...(seen.get(g.ch) ?? []), g]);
    return !twin || g.space;
  });
}

/*
 * Some programs make letters bold by drawing their outlines again over the text.
 * Those outlines are not drawings: they are dropped, and the letters below them are marked bold.
 */
function withoutOutlines(page) {
  const paths = new Map(), rows = new Map();
  for (const a of page.art) if (!a.stroked) paths.set(a.path, [...(paths.get(a.path) ?? []), a]);
  for (const g of page.glyphs) if (!g.space && g.ch) { const k = Math.round(g.y / 8); rows.set(k, [...(rows.get(k) ?? []), g]); }
  const drop = new Set(), bold = new Set();
  for (const [id, parts] of paths) {
    const ink = parts.filter(a => a.x1 - a.x0 > 0.05 || a.y1 - a.y0 > 0.05), under = new Set();
    if (!ink.length) continue;
    const own = ink.every(a => {
      const k = Math.round(a.y1 / 8), g = [k - 1, k, k + 1].flatMap(r => rows.get(r) ?? []).find(g => a.x0 > g.x0 - g.s * 0.1 && a.x1 < g.x1 + g.s * 0.12 && a.y0 > g.y - g.s * 0.85 && a.y1 < g.y + g.s * 0.32);
      if (g) under.add(g);
      return Boolean(g);
    });
    if (!own) continue;
    // a real outline is about as wide and as high as its letters; a bar or a slash through one letter is not
    const wide = list => Math.max(...list.map(b => b.x1)) - Math.min(...list.map(b => b.x0)), letters = [...under];
    const high = Math.max(...ink.map(a => a.y1)) - Math.min(...ink.map(a => a.y0));
    if (wide(ink) < wide(letters) * 0.55 || high < letters[0].s * 0.3 || (letters.length === 1 && !/[\p{L}\p{N}]/u.test(letters[0].ch))) continue;
    drop.add(id);
    for (const g of letters) bold.add(g);
  }
  if (!drop.size) return page;
  return { ...page, art: page.art.filter(a => a.stroked || !drop.has(a.path)), glyphs: page.glyphs.map(g => (bold.has(g) ? { ...g, bd: true } : g)) };
}

/**
 * Pictures and boxes that belong to the page and not to a question: a watermark that sits at nearly the same
 * place on many pages, or a button, a banner or an answer box of one fixed size printed over and over.
 */
function repeatedPictures(pages) {
  const out = new Set(), w = b => b.x1 - b.x0, h = b => b.y1 - b.y0;
  const collect = (list, same) => {
    const groups = [];
    for (const it of list) { const g = groups.find(g => same(g.first, it.b)); if (g) { g.items.push(it.b); g.pages.add(it.i); } else groups.push({ first: it.b, items: [it.b], pages: new Set([it.i]) }); }
    return groups;
  };
  const dense = on => { const l = [...on].sort((a, b) => a - b); return l.length / (l.at(-1) - l[0] + 1); };
  const images = pages.flatMap((p, i) => p.images.map(b => ({ b, i }))), boxes = pages.flatMap((p, i) => p.art.filter(b => h(b) > 10 && w(b) > 50).map(b => ({ b, i })));
  const alike = (a, b) => Math.abs(w(a) - w(b)) < 2 && Math.abs(h(a) - h(b)) < 2;
  for (const g of collect(images, (a, b) => alike(a, b) && Math.abs(a.x0 - b.x0) < 10 && Math.abs(a.y0 - b.y0) < 10)) if (g.pages.size >= 5 && dense(g.pages) >= 0.4) for (const b of g.items) out.add(b);
  const many = Math.max(6, pages.length * 0.15);
  for (const g of collect(images, (a, b) => alike(a, b) && Math.abs(a.x0 - b.x0) < 2)) if (g.pages.size >= many && w(g.first) > 60) for (const b of g.items) out.add(b);
  // a frame or a filled box of one size and margin, without a drawing inside
  for (const g of collect(boxes, (a, b) => alike(a, b) && Math.abs(a.x0 - b.x0) < 2)) if (g.pages.size >= Math.max(5, pages.length * 0.08) && w(g.first) > h(g.first) * 3) for (const b of g.items) out.add(b);
  return out;
}

/** Remove text, rules and images that repeat at the same place on many pages (headers, footers, watermarks). */
export function removeFurniture(input) {
  const pages = input.map(p => withoutOutlines({ ...p, glyphs: withoutShadows(p.glyphs) }));
  const seen = new Map();
  const note = (key, page) => { if (!seen.has(key)) seen.set(key, new Set()); seen.get(key).add(page); };
  const snap = v => Math.round(v / 3);
  const runKey = r => `t${snap(r.y)}|${r.text.replace(/\d+/g, "#")}`;
  const boxKey = b => `${snap(b.x0)},${snap(b.y0)},${snap(b.x1)},${snap(b.y1)}`;
  const mark = g => g.tilted || g.s > 40; // letters of a watermark
  const slant = g => `s${g.ch}${snap(g.x0)},${snap(g.y)}`;
  const perPage = pages.map(p => runs(p.glyphs, 3));
  // the number of a question can stand at the top of every page
  const questionNumber = r => /^(?:Q(?:uestion)?\s*[.:]?\s*\d{1,3}\s*[.:)]?|\d{1,3}\s*[.)])$/i.test(r.text.trim());
  const pageNumber = (p, r) => (r.y < p.height * 0.1 || r.y > p.height * 0.9) && /^\d{1,3}$/.test(r.text);
  pages.forEach((p, i) => {
    // the same words at the same place on many pages, a slanted watermark, a printed frame
    for (const r of perPage[i]) if (r.text.length > 9 && /\p{L}{3}/u.test(r.text)) note(`w${runKey(r)}`, i);
    for (const g of p.glyphs) if (mark(g)) note(slant(g), i);
    for (const b of p.art) if (b.x1 - b.x0 > p.width * 0.6 && b.y1 - b.y0 > 5) note(`b${boxKey(b)}`, i);
    for (const r of perPage[i]) if (!questionNumber(r) && (r.y < p.height * 0.12 || r.y > p.height * 0.88) && (/\p{L}{3}/u.test(r.text) || perPage[i].filter(o => Math.abs(o.y - r.y) < 14).length === 1)) note(runKey(r), i);
    // a line of telephone numbers in the margin has no words
    for (const r of perPage[i]) if ((r.y < p.height * 0.12 || r.y > p.height * 0.88) && r.text.length > 14 && !/\p{L}{3}/u.test(r.text) && /\d{5}/.test(r.text)) note(`d${snap(r.y)}|${r.text}`, i);
    // a page number stands alone in the margin and grows with the pages
    for (const r of perPage[i]) if (pageNumber(p, r)) note(`n${snap(r.y)}|${+r.text - i}`, i);
    for (const b of p.images) note(`i${boxKey(b)}`, i);
    for (const b of p.art) if (b.y1 < p.height * 0.12 || b.y0 > p.height * 0.88) note(`a${boxKey(b)}`, i);
  });
  const frame = (p, b) => b.x1 - b.x0 > p.width * 0.6 && b.y1 - b.y0 > p.height * 0.6; // a border around the page or a mark behind it
  /** Often enough on the pages where it occurs: a file can hold several booklets, and left and right pages can differ. */
  const often = on => { const list = [...on].sort((a, b) => a - b); return list.length >= Math.max(3, Math.min(5, Math.ceil(pages.length * 0.4))) && list.length >= (list.at(-1) - list[0] + 1) * 0.4; };
  const repeated = key => often(seen.get(key) ?? []);
  const marks_ = repeatedPictures(pages);
  return pages.map((p, i) => {
    const drop = new Set(perPage[i].filter(r => repeated(runKey(r)) || repeated(`w${runKey(r)}`) || repeated(`d${snap(r.y)}|${r.text}`) || (pageNumber(p, r) && repeated(`n${snap(r.y)}|${+r.text - i}`))).flatMap(r => r.list));
    // small marks and page labels that share the line of a running title
    const strips = perPage[i].filter(r => r.list.every(g => drop.has(g)) && (r.y < p.height * 0.12 || r.y > p.height * 0.88)).map(r => r.y), strip = b => (b.y1 < p.height * 0.13 || b.y0 > p.height * 0.87) && strips.some(y => b.y0 > y - 16 && b.y1 < y + 10);
    for (const r of perPage[i]) if (r.text.length < 8 && !/^\W*(physics|botany|biology|zoology|maths?)\W*$/i.test(r.text) && strips.some(y => Math.abs(y - r.y) < 5) && !r.list.some(g => drop.has(g))) for (const g of r.list) drop.add(g);
    // a lone subject title on the paper's edge is branding, together with the logo it sits on
    const titles = perPage[i].filter(r => r.y > p.height * 0.97 && r.text.length < 20 && /^(physics|chemistry|math(ematic)?s?|botany|zoology|biology)$/i.test(r.text.trim()));
    for (const g of p.glyphs) if (mark(g) && repeated(slant(g))) drop.add(g);
    for (const r of titles) for (const g of r.list) drop.add(g);
    const written = p.glyphs.filter(g => !g.space).length > 150; // a page-size picture under a written page is its background
    const plain = b => repeated(`i${boxKey(b)}`) || marks_.has(b) || (written && frame(p, b)), gone = b => frame(p, b) || laid.has(b) || strip(b) || (repeated(`a${boxKey(b)}`) && (b.x1 - b.x0 > 60 || seen.get(`a${boxKey(b)}`).size >= pages.length * 0.4)) || repeated(`b${boxKey(b)}`) || marks_.has(b);
    const laid = p.pictured ? new Set() : layoutRules(p);
    const outer = b => titles.some(r => b.x0 < r.x1 + 25 && b.x1 > r.x0 - 25 && b.y1 > r.y - 30 && b.y0 > p.height * 0.94);
    return {
      ...p, glyphs: p.glyphs.filter(g => !drop.has(g)),
      images: p.images.filter(b => !plain(b) && !outer(b)), art: p.art.filter(b => !gone(b) && !outer(b) && !frame(p, b)),
      edge: titles.map(r => r.text), // may still name the subject
      watermarks: [...p.images.filter(plain), ...(p.faint?.images ?? [])],
      // drawing operations that only make page decoration
      decoration: { path: new Set([...(p.faint?.path ?? [])].concat(p.art.filter(b => gone(b) && !p.art.some(o => o.op === b.op && !gone(o))).map(b => b.op))), text: new Set([...(p.faint?.text ?? [])].concat([...drop].filter(g => !p.glyphs.some(o => o.op === g.op && !o.space && !drop.has(o))).map(g => g.op))) },
    };
  });
}

/** Vertical rules near the middle of a page; short ones count only where another page has a long one. */
function middleRules(page, share) {
  return page.art.filter(a => a.x1 - a.x0 < 2.5 && a.y1 - a.y0 > page.height * share && a.x0 > page.width * 0.33 && a.x0 < page.width * 0.67);
}

function findGutter(page, body, dividers, share = 0.08) {
  const W = page.width;
  const bars = middleRules(page, 0.12).filter(a => dividers.some(x => Math.abs(x - a.x0) < 4));
  if (bars.length) return { x: median(bars.map(b => (b.x0 + b.x1) / 2)), spans: bars.map(b => [b.y0, b.y1]) };

  // No printed divider: look for a vertical strip that text rows respect.
  const rows = runs(page.glyphs, 0.8).filter(r => r.x1 - r.x0 > body);
  if (rows.length < 30) return null;
  let best = null;
  for (let x = W * 0.35; x < W * 0.65; x += 2) {
    const crossing = rows.filter(r => r.x0 < x - 1 && r.x1 > x + 1).length;
    const before = rows.filter(r => r.x1 <= x + 1), left = before.filter(r => r.x0 < x - body * 6);
    const right = rows.filter(r => r.x0 >= x - 1 && r.x0 < x + body * 3).length;
    // short pieces just before the strip are the numbers of the right column
    const numbers = before.filter(r => r.x0 > x - body * 3).length;
    if (crossing / rows.length < share && left.length > rows.length * 0.25 && left.some(r => r.x1 > x - body * 2.5) && right > rows.length * (share > 0.1 ? 0.12 : 0.2)) {
      const score = left.filter(r => r.x1 > x - body * 2.5).length + right - crossing * 4 - numbers * 3;
      if (!best || score > best.score) best = { x, score };
    }
  }
  return best && { x: best.x, spans: null };
}

/** The clearest strip near the usual place of the gap: left and right pages can be shifted a little. */
function fitGutter(page, body, near) {
  const rows = runs(page.glyphs, 0.8).filter(r => r.x1 - r.x0 > body * 0.3), cost = [];
  for (let x = near - body * 2.5; x <= near + body * 2.5; x += 1) cost.push({ x, n: rows.filter(r => r.x0 < x - 0.5 && r.x1 > x + 0.5).length });
  const least = Math.min(...cost.map(c => c.n)), free = [];
  for (const c of cost.filter(c => c.n === least)) if (free.at(-1)?.at(-1).x === c.x - 1) free.at(-1).push(c); else free.push([c]);
  const away = list => Math.min(...list.map(c => Math.abs(c.x - near)));
  const best = free.sort((a, b) => away(a) - away(b) || b.length - a.length)[0];
  return best.some(c => Math.abs(c.x - near) < 1) && best.length > 3 && Math.min(near - best[0].x, best.at(-1).x - near) > 1 ? near : (best[0].x + best.at(-1).x) / 2;
}

export function readingOrder(pages, body) {
  const flow = [], dividers = pages.flatMap(p => middleRules(p, 0.4).map(a => a.x0)), gutters = pages.map(p => findGutter(p, body, dividers));
  // without a printed divider, columns are believed only when most pages agree on them; a file can hold several booklets, each with its own columns
  const plain = gutters.flatMap((g, i) => (g && !g.spans ? [{ x: g.x, i }] : [])), whole = median(plain.map(g => g.x));
  const typical = pages.map((_, i) => {
    const near = plain.filter(g => Math.abs(g.i - i) <= 4), own = plain.find(g => g.i === i)?.x ?? median(near.map(g => g.x)), mates = near.filter(g => Math.abs(g.x - own) < body * 2);
    const here = near.length && mates.length >= Math.min(9, pages.length) * 0.4 ? median(mates.map(g => g.x)) : null;
    if (plain.filter(g => Math.abs(g.x - whole) < body * 2).length >= Math.max(1, pages.length * 0.4) && (here === null || Math.abs(here - whole) < body * 2)) return whole;
    return here;
  });
  // once the columns are known, a page with a wide title above them is accepted as well
  pages.forEach((p, i) => { if (typical[i] === null) return; gutters[i] ??= findGutter(p, body, dividers, 0.35); if (gutters[i] && !gutters[i].spans && Math.abs(gutters[i].x - typical[i]) < body * 3) gutters[i].x = fitGutter(p, body, typical[i]); });
  for (const [i, page] of pages.entries()) {
    const full = { page: page.number, x0: 0, x1: page.width, y0: 0, y1: page.height };
    const gutter = gutters[i];
    if (!gutter || (!gutter.spans && !(typical[i] !== null && Math.abs(gutter.x - typical[i]) < body * 3))) { flow.push(full); continue; }
    const inSpan = y => !gutter.spans || gutter.spans.some(([a, b]) => y > a - body && y < b + body);
    const crosses = r => (gutter.spans ? r.list.some((g, i) => g.x0 < gutter.x && (g.x1 > gutter.x + g.s * 0.12 || r.list[i + 1]?.x0 < Math.min(g.x1 + g.s * 0.12, gutter.x + g.s * 0.12) && r.list[i + 1].x1 > gutter.x + g.s * 0.12)) : r.x0 < gutter.x - 2 && r.x1 > gutter.x + 2);
    const rows = runs(page.glyphs, 0.8).map(r => ({ y: r.y, wide: !inSpan(r.y) || crosses(r) }));
    const ys = [];
    for (const r of rows.sort((a, b) => a.y - b.y)) {
      const last = ys.at(-1);
      if (last && r.y - last.y < body * 0.5) last.wide ||= r.wide; else ys.push({ ...r });
    }
    const bands = [];
    for (const r of ys) {
      if (bands.at(-1)?.wide === r.wide) bands.at(-1).to = r.y; else bands.push({ wide: r.wide, from: r.y, to: r.y });
    }
    if (!bands.length) { flow.push(full); continue; }
    bands.forEach((b, k) => {
      const y0 = k ? (bands[k - 1].to + b.from) / 2 - body * 0.3 : 0;
      const y1 = k < bands.length - 1 ? (b.to + bands[k + 1].from) / 2 - body * 0.3 : page.height;
      if (b.wide) flow.push({ ...full, y0, y1 });
      else flow.push({ ...full, y0, y1, x1: gutter.x }, { ...full, y0, y1, x0: gutter.x });
    });
  }
  for (const region of flow) { const { lead } = pages[region.page - 1]; if (lead) region.lead = lead[region.x0 > 0 ? 1 : 0]; }
  return oneLanguage(flow, pages);
}

const INDIC = /[\u0900-\u0d7f]/;

/** Bilingual papers print every question twice, English beside an Indian language. The English column is kept. */
function oneLanguage(flow, pages) {
  const share = region => {
    const letters = pages[region.page - 1].glyphs.filter(g => !g.space && /\p{L}/u.test(g.ch ?? "") && g.y >= region.y0 && g.y < region.y1 && (g.x0 + g.x1) / 2 >= region.x0 && (g.x0 + g.x1) / 2 < region.x1);
    return { n: letters.length, part: letters.filter(g => INDIC.test(g.ch)).length / (letters.length || 1) };
  };
  const pairs = flow.flatMap((a, i) => (flow[i + 1] && a.page === flow[i + 1].page && a.y0 === flow[i + 1].y0 && a.x1 === flow[i + 1].x0 ? [[a, flow[i + 1]]] : []));
  const other = [0, 1].map(side => pairs.reduce((sum, p) => { const s = share(p[side]); return { n: sum.n + s.n, k: sum.k + s.n * s.part }; }, { n: 0, k: 0 }));
  let foreign = other.map(o => o.n > 200 && o.k / o.n > 0.4), plain = other.map(o => o.n > 200 && o.k / o.n < 0.05);
  // on pictures the other language was read as if it were English, which gives no English words
  if (pages.some(p => p.pictured)) {
    const words = [0, 1].map(side => pairs.flatMap(p => runs(pages[p[side].page - 1].glyphs.filter(g => g.y >= p[side].y0 && g.y < p[side].y1 && (g.x0 + g.x1) / 2 >= p[side].x0 && (g.x0 + g.x1) / 2 < p[side].x1)).flatMap(r => r.text.split(/\s+/)).filter(w => /^\p{L}{2,}/u.test(w))));
    const english = words.map(w => (w.length > 150 ? w.filter(t => /^(the|of|is|in|and|to|an|are|for|with|which|that|then|be|on|at|by|from|given|as|it|if|will|its)$/i.test(t)).length / w.length : null));
    if (english.every(e => e !== null)) { foreign = english.map((e, i) => e < english[1 - i] * 0.35); plain = english.map(e => e > 0.15); }
  }
  const drop = foreign[1] && plain[0] ? 1 : foreign[0] && plain[1] ? 0 : null;
  if (drop === null) return flow;
  const gone = new Set(pairs.map(p => p[drop]));
  return flow.filter(region => !gone.has(region));
}
