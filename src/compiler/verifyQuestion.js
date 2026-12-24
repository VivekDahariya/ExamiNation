/*
 * Independent check of a whole typed question against the page it came from.
 *
 * The reader decides what a page means. This module does not repeat that; it
 * only asks whether everything printed between two question numbers is in the
 * typed version exactly once, in the order it is printed, and with the right
 * owner. A question that fails is shown as the original picture.
 */
import { runs } from "./layout.js";

const cx = b => (b.x0 + b.x1) / 2, cy = b => (b.y0 + b.y1) / 2;
const mid = list => { const a = [...list].sort((p, q) => p - q); return a[a.length >> 1]; };
const inside = (box, x, y, d = 0) => x > box.x0 - d && x < box.x1 + d && y > box.y0 - d && y < box.y1 + d;
const IGNORED = /^[\u200b\u2060\u00ad]$/;

/** Every leaf node of a formula or a word. */
function nodesOf(list, out = []) {
  for (const n of list) {
    out.push(n);
    for (const key of ["num", "den", "body", "index", "over", "under"]) if (Array.isArray(n[key])) nodesOf(n[key], out);
    if (n.cells) nodesOf(n.cells.flat(2), out);
    if (n.base) nodesOf([n.base], out);
  }
  return out;
}

/** Content -> the printed pieces it was made from, in the order the reader will show them. */
function unitsOf(blocks, where, body) {
  const out = [];
  for (const b of blocks) {
    if (b.type === "image") out.push({ kind: "image", box: b.crop });
    else if (b.type === "table") out.push({ kind: "table", at: b.at, rows: b.rows, units: b.rows.map(r => r.cells.map(c => unitsOf(c, where, body))) });
    else if (b.type === "formula") out.push(piece("formula", b.proof.src, b.proof.y, b.value));
    else for (const w of b.parts ?? []) out.push(piece("text", w.src, null, w.value));
  }
  return out;
  function piece(kind, src, y, value) {
    const glyphs = src.flatMap(n => n.src ?? []), at = glyphs.length ? where.get(glyphs[0]) : null;
    const level = src.filter(n => n.t === "g" && n.s > body * 0.84);
    return { kind, value, nodes: src, glyphs, si: at ?? null, y: y ?? mid((level.length ? level : src).map(n => n.y)), x0: Math.min(...src.map(n => n.x0)), x1: Math.max(...src.map(n => n.x1)), y0: Math.min(...src.map(n => n.y0)), y1: Math.max(...src.map(n => n.y1)) };
  }
}
const flat = units => units.flatMap(u => (u.kind === "table" ? u.units.flat(2).flatMap(x => flat([x])) : [u]));

const clean = s => s.normalize("NFKC").replace(/\s|_/g, "");

/* ---------- everything once ---------- */

function coverage({ evidence, units, known, body, grids }) {
  const used = new Map(), images = units.filter(u => u.kind === "image");
  for (const u of units) for (const g of new Set(u.glyphs ?? [])) used.set(g, (used.get(g) ?? 0) + 1);
  for (const e of evidence) for (const g of e.glyphs) {
    if (g.space || IGNORED.test(g.ch ?? "")) continue;
    if (g.s <= 2) { if (g.x1 - g.x0 > 2.5) return "letters of an unknown size"; continue; }
    const y = g.y - g.s * 0.3, pictured = images.filter(i => i.box.page === e.slice.page && inside(i.box, cx(g), y)).length, typed = used.get(g) ?? 0;
    if (known.has(g)) { if (typed + pictured) return "the number or a label is inside the question"; continue; }
    if (typed + pictured === 0) return `"${g.ch ?? "?"}" is printed but was not typed`;
    if (pictured > 1) return `"${g.ch ?? "?"}" is in two pictures`;
    if (typed && pictured) return `"${g.ch ?? "?"}" is typed and also inside a picture`;
    if (typed > 1) return `"${g.ch ?? "?"}" was typed twice`;
  }
  for (const e of evidence) for (const b of e.images) {
    const shown = images.filter(i => i.box.page === e.slice.page && inside(i.box, cx(b), cy(b))).length;
    if (shown !== 1 && !grids.some(g => g.page === e.slice.page && inside(g, cx(b), cy(b)))) return shown ? "a picture is shown twice" : "a picture is printed but not shown";
  }
  for (let i = 0; i < images.length; i++) for (let j = i + 1; j < images.length; j++) if (images[i].box.page === images[j].box.page && inside(images[i].box, cx(images[j].box), cy(images[j].box))) return "a picture is shown twice";
  // words are compared letter by letter
  for (const u of units) if (u.kind === "text" && !/^\s?_{4,}/.test(u.value)) {
    const made = clean(u.value).replace(/\.{3}/g, "…"), from = clean(u.nodes.map(n => n.ch ?? "").join("")).replace(/\.{3}/g, "…");
    if (made !== from) return `"${from.slice(0, 20)}" was typed as "${made.slice(0, 20)}"`;
  }
  // a mark removed as part of the page may have stood inside a line
  for (const e of evidence) for (const g of e.removed) if (e.glyphs.some(o => !o.space && used.has(o) && Math.abs(o.y - g.y) < body * 0.1 && Math.max(o.x0 - g.x1, g.x0 - o.x1) < body * 0.6 && Math.max(o.x0 - g.x1, g.x0 - o.x1) > -body * 0.3)) return `"${g.ch}" was taken for a page mark`;
  return null;
}

/** Every printed line must be part of a picture, a table or a typed sign. */
function strokes({ evidence, units, body, grids }) {
  const images = units.filter(u => u.kind === "image"), nodes = units.flatMap(u => (u.nodes ? nodesOf(u.nodes) : []));
  for (const e of evidence) for (const a of e.art) {
    const w = a.x1 - a.x0, h = a.y1 - a.y0;
    if (images.some(i => i.box.page === e.slice.page && inside(i.box, cx(a), cy(a)))) continue;
    if (grids.some(g => g.lines.has(a))) continue;
    if (w < body * 0.06 && h < body * 0.06) continue;
    const mine = nodes.filter(n => n.x0 < a.x1 + body * 0.4 && n.x1 > a.x0 - body * 0.4 && n.y0 < a.y1 + body * 0.6 && n.y1 > a.y0 - body * 0.6);
    const sign = mine.some(n => {
      if (n.t === "frac") return h < body * 0.2 && Math.abs(n.axis - cy(a)) < body * 0.12;
      if (n.t === "sqrt") return a.x0 > n.x0 - body * 0.3 && a.x1 < n.x1 + body * 0.3 && a.y0 > n.y0 - body * 0.3 && a.y1 < n.y1 + body * 0.4;
      if (n.t === "acc") return w < body * 0.9 && h < body * 0.4 && cy(a) < n.y - n.s * 0.4 && Math.abs(cx(a) - cx(n)) < body * 0.3;
      if (n.t === "over") return cy(a) < n.y - n.s * 0.4 && a.x0 > n.x0 - body * 0.5 && a.x1 < n.x1 + body * 0.5;
      if (n.t === "matrix") return w < body * 0.15 && Math.min(Math.abs(cx(a) - n.x0), Math.abs(cx(a) - n.x1)) < body * 0.3 && cy(a) > n.y0 - body * 0.3 && cy(a) < n.y1 + body * 0.3;
      if (n.t === "blank") return h < body * 0.2 && Math.abs(cy(a) - n.y1) < body * 0.2;
      if (n.t === "arrow" || n.drawn || n.tall) return inside(n, cx(a), cy(a), body * 0.35);
      if (/^[≤≥±√|∣]$/.test(n.ch ?? "")) return inside(n, cx(a), cy(a), body * 0.35);
      return false;
    });
    if (sign) continue;
    // a line under words is emphasis; under a formula it means something
    const over = mine.filter(n => n.t === "g" && cx(n) > a.x0 - 1 && cx(n) < a.x1 + 1 && n.y <= cy(a) + body * 0.1 && cy(a) - n.y < body * 0.35);
    if (h < body * 0.15 && over.length && units.filter(u => u.kind === "text" && u.nodes.some(n => over.includes(n))).flatMap(u => u.nodes).filter(n => over.includes(n)).length === over.length && over.some(n => /\p{L}{1}/u.test(n.ch ?? ""))) continue;
    return "a printed line has no place in the typed version";
  }
  return null;
}

/* ---------- order ---------- */

function order(units, body) {
  let last = null;
  const text = units.filter(u => u.kind !== "image" && u.kind !== "table" && u.si !== null);
  for (const u of text) {
    if (last) {
      if (u.si < last.si) return "text out of order";
      if (u.si === last.si) {
        if (u.y < last.y - body * 0.75) return `"${u.value.trim().slice(0, 12)}" is typed after the text below it`;
        if (Math.abs(u.y - last.y) <= body * 0.5 && u.x0 < last.x1 - body * 0.6 && u.x0 < last.x0 + body * 0.2) return `"${u.value.trim().slice(0, 12)}" is typed after the text to its right`;
      }
    }
    last = u;
  }
  return null;
}

function linesOf(units, body) {
  const lines = [];
  for (const u of units.filter(u => u.si !== null && (u.kind === "text" || u.kind === "formula"))) {
    const l = lines.find(l => l.si === u.si && Math.abs(l.y - u.y) < body * 0.5);
    if (l) l.units.push(u); else lines.push({ si: u.si, y: u.y, units: [u] });
  }
  for (const l of lines) { l.units.sort((a, b) => a.x0 - b.x0); l.x0 = l.units[0].x0; l.x1 = Math.max(...l.units.map(u => u.x1)); l.top = Math.min(...l.units.map(u => u.y0)); l.bottom = Math.max(...l.units.map(u => u.y1)); }
  return lines.sort((a, b) => a.si - b.si || a.y - b.y);
}

/** A line to write on belongs to a sentence or ends the question; any other one is a rule nobody understood. */
function loneBlank(units, body) {
  const lines = linesOf(units, body), alone = lines.filter(l => l.units.every(u => /^[\s_]*$/.test(u.value)));
  return alone.length > 1 || (alone.length && (alone[0] !== lines.at(-1) || alone[0].units.length > 1 || units.some(u => u.kind === "image"))) ? "a printed line stands alone" : null;
}

/** Two blocks printed side by side must not be read across, line by line. */
function sideBySide(units, body) {
  const starts = [], kind = t => { const l = t.match(/^\(?([ivx]{1,4}|[IVX]{1,4}|[P-T]|[A-E]|[a-e]|\d)[).]/)?.[1]; return !l ? null : /^[ivx]+$/.test(l) ? "roman" : /^[IVX]+$/.test(l) ? "ROMAN" : /^[P-T]$/.test(l) ? "P-T" : /^[A-E]$/.test(l) ? "A-E" : /^[a-e]$/.test(l) ? "a-e" : "number"; };
  const lists = linesOf(units, body).filter(l => {
    const words = l.units.map(u => u.value.trim()), first = words[0], rest = l.units.slice(1).filter((u, i) => u.x0 - l.units[i].x1 > body * 1.2).map(u => u.value.trim());
    if (/^(list|column)\b/i.test(first) && rest.some(t => /^(list|column)\b/i.test(t))) return true;
    return kind(first) && rest.some(t => kind(t) && kind(t) !== kind(first));
  });
  if (lists.length >= 2) return "two lists side by side were read as one";
  linesOf(units, body).forEach((l, k) => l.units.forEach((u, i) => {
    const before = l.units[i - 1];
    if (before && u.x0 - before.x1 > body * 2.2) starts.push({ k, si: l.si, y: l.y, x: u.x0, text: u.value.trim(), left: l.units[0].value.trim() });
  }));
  // equations stacked in the middle of a sentence belong together, whatever stands beside the middle one
  const all = linesOf(units, body);
  for (const a of all) if (a.units.every(u => u.kind === "formula") && a.x1 - a.x0 > body * 4) for (const b of all) if (b !== a && b.si === a.si && Math.abs(b.y - a.y) < body * 1.6 && b.units.some(u => u.kind === "text" && /\p{L}{2}/u.test(u.value) && u.x1 < a.x0 + body) && b.units.some(u => u.kind === "formula" && Math.abs(u.x0 - a.x0) < body * 1.2 && u.x1 - u.x0 > body * 4)) return "equations stacked inside a sentence were read as lines";
  const label = /^\(?([ivx]{1,4}|[a-zA-Z]|\d)[).]/;
  for (const a of starts) for (const b of starts) if (b.si === a.si && b.k > a.k && b.k - a.k <= 2 && Math.abs(a.x - b.x) < body * 0.6) {
    // "(i) … (ii) …" over "(iii) … (iv) …" is read across
    const kinds = [a.left, a.text, b.left, b.text].map(t => t.match(label)?.[1]);
    if (kinds.every(Boolean) && new Set(kinds).size === 4) {
      const rank = t => { const r = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii"].indexOf(t); return r >= 0 ? r : t.toLowerCase().charCodeAt(0); }, [p, q, r, s] = kinds.map(rank);
      if (p < q && q < r && r < s) continue;
    }
    return "two columns inside the question may have been read across";
  }
  return null;
}

/* ---------- pictures ---------- */

function pictures({ evidence, stem, options, markers, body }) {
  const all = [...stem, ...options.flatMap(o => o.units)].filter(u => u.kind === "image");
  for (const u of all) {
    const e = evidence.find(e => e.slice.page === u.box.page && inside(e.slice, Math.min(Math.max(cx(u.box), e.slice.x0 + 1), e.slice.x1 - 1), cy(u.box), 1));
    if (!e) return "a picture lies outside its question";
    for (const a of [...e.art, ...e.images]) if (inside(u.box, cx(a), cy(a)) && (u.box.x0 - a.x0 > 2.5 || a.x1 - u.box.x1 > 2.5 || u.box.y0 - a.y0 > 2.5 || a.y1 - u.box.y1 > 2.5)) return "a picture is cut at its edge";
    for (const a of e.images) if (!inside(u.box, cx(a), cy(a)) && Math.min(a.x1, u.box.x1) - Math.max(a.x0, u.box.x0) > 3 && Math.min(a.y1, u.box.y1) - Math.max(a.y0, u.box.y0) > 3) return "pictures overlap";
    for (const g of e.glyphs) if (!g.space && inside(u.box, cx(g), g.y - g.s * 0.3) && (u.box.x0 - g.x0 > g.s * 0.15 || g.x1 - u.box.x1 > g.s * 0.15 || u.box.y0 - g.y + g.s * 0.6 > g.s * 0.15 || g.y - u.box.y1 > g.s * 0.1)) return "a picture cuts through a letter";
    // a sentence belongs in the text, not in a drawing
    for (const r of runs(e.glyphs.filter(g => inside(u.box, cx(g), g.y - g.s * 0.3)), 1)) if (r.list[0].s > body * 0.85 && (r.text.match(/(^| )[a-z]{2,}(?= |$|[.,;:])/g) ?? []).length >= 4) return "a sentence is inside a picture";
  }
  // neither does an equation: a picture that holds one and no drawing is a line of the text that could not be read
  for (const u of all) {
    const e = evidence.find(e => e.slice.page === u.box.page && inside(e.slice, Math.min(Math.max(cx(u.box), e.slice.x0 + 1), e.slice.x1 - 1), cy(u.box), 1));
    if (u.box.y1 - u.box.y0 > body * 4 || e.images.some(a => inside(u.box, cx(a), cy(a)))) continue;
    for (const r of runs(e.glyphs.filter(g => inside(u.box, cx(g), g.y - g.s * 0.3)), 2)) if (r.list.filter(g => g.s > body * 0.85 && !g.space).length >= 8 && /\p{L}\S{0,6}\s*=/u.test(r.text)) return "an equation is inside a picture";
  }
  // a scrap that touches a larger drawing belongs to it, so the two cannot stand in different parts of the question
  const high = u => u.box.y1 - u.box.y0;
  const parts = [stem, ...options.map(o => o.units)].map(list => list.filter(u => u.kind === "image"));
  for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) for (const a of parts[i]) for (const b of parts[j]) if (a.box.page === b.box.page && Math.min(high(a), high(b)) < body * 1.9 && Math.max(high(a), high(b)) > body * 3.5 && Math.max(a.box.x0 - b.box.x1, b.box.x0 - a.box.x1) < 0 && Math.max(a.box.y0 - b.box.y1, b.box.y0 - a.box.y1) < body * 0.8) return "a drawing may be divided between two parts of the question";
  // text above a picture comes first, text below it comes later
  stem.forEach((u, i) => { if (u.kind === "table") u.at_ = i; else u.at = i; });
  for (const u of stem.filter(u => u.kind === "image")) {
    const e = evidence.findIndex(e => e.slice.page === u.box.page && inside(e.slice, Math.min(Math.max(cx(u.box), e.slice.x0 + 1), e.slice.x1 - 1), cy(u.box), 1));
    const text = stem.filter(t => (t.kind === "text" || t.kind === "formula") && t.si === e), across = t => Math.min(t.x1, u.box.x1) - Math.max(t.x0, u.box.x0) > body * 0.5;
    const beside = text.some(t => !across(t) && t.y > u.box.y0 && t.y - body * 0.5 < u.box.y1);
    if (text.some(t => t.at > u.at && across(t) && t.y < u.box.y0 + body * 0.3)) return "a picture moved above the text printed over it";
    if (!beside && text.some(t => t.at < u.at && across(t) && t.y - body * 0.7 > u.box.y1)) return "a picture moved below the text printed under it";
    if (text.some(t => t.at > u.at && t.si === e) && text.filter(t => t.at < u.at && t.y - body * 0.7 > u.box.y1).length > 40) return "a picture moved far from its place";
  }
  for (const t of stem.filter(t => t.kind === "table" && t.at)) for (const u of stem.filter(u => u.kind === "image" && u.box.page === t.at.page)) if ((u.box.y1 < t.at.y0 + 2 && u.at > t.at_) || (u.box.y0 > t.at.y1 - 2 && u.at < t.at_)) return "a picture and a table changed places";
  // a reaction that starts with a drawing goes on beside it
  for (const u of stem.filter(u => u.kind === "image")) for (const t of stem) if (t.kind === "formula" && t.nodes.some(n => n.t === "arrow" || /[→⇌⟶]/.test(n.ch ?? "")) && evidence[t.si]?.slice.page === u.box.page && t.y - body * 0.3 > u.box.y0 && t.y - body * 0.3 < u.box.y1 && Math.max(t.x0 - u.box.x1, u.box.x0 - t.x1) < body * 4 && Math.max(t.x0 - u.box.x1, u.box.x0 - t.x1) > -body) return "a reaction is divided between text and picture";
  // measures printed along the edge of a drawing are part of the drawing
  for (const l of linesOf(stem, body)) if (l.units.length > 1 && l.units.some((u, i) => i && u.x0 - l.units[i - 1].x1 > body * 2) && !l.units.some(u => /[a-z]{4}/.test(u.value)) && stem.some(u => u.kind === "image" && u.box.page === evidence[l.si].slice.page && l.x1 > u.box.x0 && l.x0 < u.box.x1 && Math.min(Math.abs(l.top - u.box.y1), Math.abs(l.bottom - u.box.y0)) < body * 0.9)) return "the labels of a drawing stand outside it";
  // a picture of an option stands closest to the label or the words of that option; what is printed below it hardly owns it
  if (markers) {
    const start = o => markers.find(m => m.id === o.id).y - body * 1.2, pics = o => o.units.filter(u => u.kind === "image");
    // one picture under every label: there is only one way to share them out
    const plain = options.every(o => { const m = markers.find(m => m.id === o.id), p = pics(o); return p.length === 1 && o.units.length === 1 && p[0].box.page === evidence[m.si].slice.page && p[0].box.y0 > start(o) && p[0].box.x1 > m.x0 && !markers.some(n => n !== m && n.si === m.si && Math.abs(n.y - m.y) < body && n.x0 > m.x0 ? p[0].box.x1 > n.x0 + body : false) && !markers.some(n => n !== m && n.si === m.si && n.y > m.y + body && cy(p[0].box) > n.y); });
    if (!plain) for (const o of options) for (const u of pics(o)) {
      const far = m => {
        const own = options.find(x => x.id === m.id).units.filter(t => t.kind === "text" || t.kind === "formula");
        if (evidence[m.si].slice.page !== u.box.page || m.x0 > u.box.x0 + body) return Infinity;
        return Math.min(...[{ x1: m.x1, y0: m.y - body * 0.7, y1: m.y, si: m.si }, ...own.map(t => ({ x1: t.x1, y0: t.y - body * 0.7, y1: t.y, si: t.si }))].filter(t => t.si === m.si).map(t => Math.max(u.box.x0 - t.x1, 0) + Math.max(u.box.y0 - t.y1, t.y0 - u.box.y1 > 0 ? t.y0 - u.box.y1 + body : 0, 0)));
      };
      const level = m => m.y - body * 0.3 > u.box.y0 - body * 0.3 && m.y - body * 0.3 < u.box.y1;
      const near = markers.map(m => ({ id: m.id, d: far(m), level: level(m) })).sort((a, b) => (Math.abs(a.d - b.d) < body * 0.5 ? b.level - a.level : 0) || a.d - b.d);
      if (near[0].id !== o.id || (near[1].d - near[0].d < body * 0.5 && near[0].level === near[1].level)) return `the picture of option ${o.id} may belong to option ${near[0].id === o.id ? near[1].id : near[0].id}`;
    }
  }
  return null;
}

/* ---------- options ---------- */

function ownership({ options, markers, body }) {
  if (!markers) return null;
  const rows = [];
  for (const m of [...markers].sort((a, b) => a.si - b.si || a.y - b.y)) { const r = rows.find(r => r.si === m.si && Math.abs(r.y - m.y) < body * 0.5); if (r) r.list.push(m); else rows.push({ si: m.si, y: m.y, list: [m] }); }
  for (const o of options) {
    const m = markers.find(m => m.id === o.id), row = rows.findIndex(r => r.list.includes(m)), next = rows[row + 1];
    const right = Math.min(Infinity, ...rows[row].list.filter(x => x.x0 > m.x0).map(x => x.x0));
    for (const u of flat(o.units).filter(u => u.si !== null && u.kind !== "image")) {
      if (u.si < m.si || (u.si === m.si && (u.y < m.y - body * 1.1 || u.x0 < m.x0 - body * 0.5 || u.x0 > right))) return `text of option ${o.id} stands outside its place`;
      if (next && (u.si > next.si || (u.si === next.si && u.y > next.y - body * 0.35))) return `text of option ${o.id} stands beside a later option`;
    }
    // words far below an option belong to something else
    const lines = linesOf(o.units, body), pics = o.units.filter(u => u.kind === "image");
    for (let i = 1; i < lines.length; i++) if (lines[i].si === lines[i - 1].si && lines[i].top - lines[i - 1].bottom > body * 1.6 && !pics.length) return `there is a wide gap inside option ${o.id}`;
    const words = o.units.filter(u => u.kind === "text" || u.kind === "formula").map(u => u.value).join(" ");
    if (!pics.length && !o.units.some(u => u.kind === "table") && !/[\p{L}\p{N}∞]|\\[a-zA-Z]+/u.test(words)) return `option ${o.id} has no readable content`;
  }
  const same = options.map(o => (o.units.some(u => u.kind === "image" || u.kind === "table") ? null : o.units.map(u => u.value.trim()).join(" ")));
  // every letter has been counted once, so two equal sentences are printed twice; two equal numbers can be a half-read formula
  const sentence = t => (t.match(/\p{L}{2,}/gu) ?? []).length >= 4;
  for (let i = 0; i < same.length; i++) for (let j = i + 1; j < same.length; j++) if (same[i] !== null && same[i] === same[j] && !sentence(same[i])) return `options ${options[i].id} and ${options[j].id} are the same`;
  return null;
}

/* ---------- formulas ---------- */

/** Raised or lowered signs that no formula contains: they are signs of the line, read at the wrong height. */
function formulas(units) {
  for (const u of units) if (u.kind === "formula") {
    const v = u.value;
    if (/_\{(?:[-+=<>]|\\(?:times|cdot|pm|div|le|ge|ne|rightarrow))\}/.test(v)) return "a sign is typed as an index";
    if (/[\^_]\{(?:=|[^{}]*[=<>]\}(?!\}))/.test(v)) return "a relation is typed as an index";
    // a bracket opened in an index is closed in the same index
    for (const m of v.matchAll(/[\^_]\{/g)) {
      let depth = 1, k = m.index + 2;
      for (; k < v.length && depth; k++) if (v[k] === "{" && v[k - 1] !== "\\") depth++; else if (v[k] === "}" && v[k - 1] !== "\\") depth--;
      const part = v.slice(m.index + 2, k - 1), count = c => part.split(c).length;
      if (count("(") !== count(")") || count("[") !== count("]")) return "a bracket is only half inside an index";
    }
    if (/[\^_]\{[-+][\^_]\{/.test(v)) return "an index hangs on a lone sign";
    // only the upper number of an isotope or of nCr, an inverse or a degree stand before nothing
    for (const m of v.matchAll(/\{\}\^\{((?:[^{}]|\{[^{}]*\})*)\}(.{0,14})/g)) {
      const t = m[1].replace(/\\(?:mathrm|circ|prime)|[{}\s]/g, "");
      if (/[=<>]|[a-z]{2}/.test(t) || (/[-+]/.test(t) && t !== "-1" && !/^\\mathrm\{[A-Z]\}_|^[A-Z]_/.test(m[2]))) return "raised letters stand alone";
    }
  }
  return null;
}

/* ---------- the cut between two questions ---------- */

function splitting({ evidence, stem, units, anchor, markers, body }) {
  const first = evidence[0];
  if (first && anchor) {
    for (const u of stem.filter(u => u.kind === "image" && u.box.page === first.slice.page)) if (u.box.y1 < anchor.y - body * 0.6 && u.box.x1 > first.slice.x0 && u.box.x0 < first.slice.x1 && inside(first.slice, cx(u.box), cy(u.box), 2)) return "a picture above the number may belong to the question before";
    if (stem.some(u => u.kind === "text" && u.si === 0 && u.y < anchor.y - body * 0.9 && /\p{L}{2}/u.test(u.value))) return "words above the number may belong to the question before";
  }
  // the next number may stand unnoticed at the same margin
  if (anchor) for (const [si, e] of evidence.entries()) for (const r of runs(e.glyphs, 1.2)) {
    const m = r.text.match(/^(?:Q\s*\.?\s*)?(\d{1,3})\s*([.)])(?=\s|\p{L}|$)/u);
    if (m && +m[1] === anchor.k + 1 && (si > 0 || r.y > anchor.y + body) && Math.abs((r.x0 - e.slice.x0) - (anchor.x0 - first.slice.x0)) < body * 0.8) return `question ${anchor.k + 1} may start inside this one`;
  }
  if (stem.every(u => u.kind === "image")) return "the question has no words";
  // four labels in a row that nobody took for options
  if (!markers) {
    const lines = linesOf(stem.filter(u => u.si !== null), body).flatMap(l => l.units.filter((u, i) => !i || u.x0 - l.units[i - 1].x1 > body * 1.5).map(u => u.value.trim().match(/^\(?([A-Da-d1-4])[.)]?(?=\s|$)/)?.[1]).filter(Boolean)).join("");
    if (/ABCD|abcd|1234/.test(lines) && !/following|statement|match|consider|list/i.test(units.filter(u => u.value).map(u => u.value).join(""))) return "the options were not recognised";
  }
  // a figure the words speak of must be there
  const words = units.filter(u => u.value).map(u => u.value).join("").replace(/\s+/g, " ");
  if (/\b(as shown|shown in|given in|from|in|see|consider|refer(?:ring)? to|of) (the |this |adjoining |adjacent |given |following |above |below )*(figure|fig\.?|diagram|graph)\b|\b(figure|diagram|graph) (shows|shown|given|below|represents)\b|\bas shown\b/i.test(words) && !units.some(u => u.kind === "image")) return "the question speaks of a figure, but none was found";
  return null;
}

/** null when the typed question tells the same story as the page, otherwise the first difference. */
export function checkQuestion({ pages, removed, slices, anchor, known, markers, body, content, options, context, contextSlices, contextKnown, evidenceOf, gridsOf }) {
  const look = list => list.map(slice => { const e = evidenceOf(slice); return { slice, ...e, removed: (removed.get(slice.page) ?? []).filter(g => cx(g) >= slice.x0 && cx(g) < slice.x1 && g.y >= slice.y0 && g.y < slice.y1) }; });
  const one = (list, blocks, opts, k, a, m) => {
    const evidence = look(list), where = new Map(evidence.flatMap((e, si) => e.glyphs.map(g => [g, si])));
    const stem = unitsOf(blocks, where, body), choices = opts.map(o => ({ id: o.id, units: unitsOf(o.content, where, body) })), units = flat([...stem, ...choices.flatMap(o => o.units)]);
    const grids = evidence.flatMap(e => gridsOf(e).map(g => ({ ...g, page: e.slice.page })));
    const all = { pages, evidence, units, stem, options: choices, markers: m, known: k, body, grids, anchor: a };
    return coverage(all) ?? strokes(all) ?? order(stem, body) ?? [stem, ...choices.map(o => o.units)].map(list => loneBlank(list, body)).find(Boolean) ?? choices.map(o => order(o.units, body)).find(Boolean) ?? formulas(units) ?? sideBySide(stem, body) ?? pictures(all) ?? ownership(all) ?? splitting(all);
  };
  const shared = context ? one(contextSlices, context, [], contextKnown, null, null) : null;
  if (shared) return `passage: ${shared}`;
  const fault = one(slices, content, options, known, anchor, markers);
  // the figure can be printed with the passage
  return fault && context?.some(b => b.type === "image") && /speaks of a figure/.test(fault) ? null : fault;
}
