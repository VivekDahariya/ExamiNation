/* Building blocks -> text lines -> ordered text and formula pieces. */
import { rowToLatex, LayoutError } from "./latex.js";
import { FUNCTIONS } from "./symbols.js";

const MATHY = /[=<>+^|~\\_*−×÷±≤≥≠≈→∈√∑∫{}]/;
const CALL = /^[([{|\d.]*(sin|cos|tan|cot|sec|cosec|log|ln|det|adj)(?![a-z])/i;
const PLAIN = /^[A-Za-zÀ-ɏﬁﬂﬀ0-9.,;:!?'"’‘“”()[\]%/&@$#°\-–—‐…•□]+$/;
const REL_END = /[=<>+−×÷±≤≥≠≈→⇒∈⋅·≡∼∝∪∩]$/, REL_START = /^[=<>+−×÷±≤≥≠≈→⇒∈⋅·≡∼∝∪∩]/;
const cx = b => (b.x0 + b.x1) / 2;

export function toLines(nodes, body) {
  const isMain = n => n.t !== "frac" && n.t !== "matrix" && n.t !== "fig" && !n.tall && n.s >= body * 0.84 && !/^[∑∏∫|∣]$/.test(n.ch ?? "") && !(n.s > body * 1.25 && /^[()[\]{}]$/.test(n.ch ?? ""));
  const lines = [];
  for (const n of nodes.filter(isMain).sort((a, b) => a.y - b.y)) {
    let best = null;
    for (const l of lines) { const d = Math.abs(l.y - n.y); if (d < body * 0.36 && (!best || d < Math.abs(best.y - n.y))) best = l; }
    if (best) { best.nodes.push(n); best.ys.push(n.y); } else lines.push({ y: n.y, ys: [n.y], nodes: [n] });
  }
  for (const l of lines) l.y = l.ys.sort((a, b) => a - b)[l.ys.length >> 1];
  // a "line" holding one or two raised letters is really a script or limit of its neighbour
  for (const l of [...lines]) {
    const host = lines.filter(o => o !== l && Math.abs(o.y - l.y) < body * 0.8 && o.nodes.length > l.nodes.length * 2 && o.nodes.length > 3)[0];
    if (host && l.nodes.length <= 3 && l.nodes.every(n => host.nodes.some(o => Math.min(Math.abs(o.x1 - n.x0), Math.abs(n.x1 - o.x0)) < body * 0.4))) { host.nodes.push(...l.nodes); lines.splice(lines.indexOf(l), 1); }
  }
  const big = n => /^[∑∏∫∮]$/.test(n.ch ?? ""), hostOf = n => lines.find(l => l.nodes.includes(n));
  const h = b => b.y1 - b.y0, rank = n => (big(n) ? 2 : n.s < body * 0.84 ? 0 : 1);
  for (const n of nodes.filter(n => !isMain(n)).sort((a, b) => rank(b) - rank(a))) {
    // limits belong to the operator they are printed above or below
    if (n.s < body * 0.84 && !big(n)) {
      // an exponent belongs to the letter or bracket it follows, not to the line it happens to touch
      const mid = (n.y0 + n.y1) / 2, before = nodes.filter(o => o !== n && !big(o) && (isMain(o) || o.tall || (o.s > body * 1.1 && /[)\]}]/.test(o.ch ?? ""))) && n.x0 - o.x1 > -body * 0.25 && n.x0 - o.x1 < body * 0.35)
        .map(o => ({ o, off: o.tall || h(o) > body * 1.4 ? Math.min(Math.abs(mid - o.y0), Math.abs(mid - o.y1)) : Math.min(Math.abs(n.y - o.y + body * 0.4), Math.abs(n.y - o.y - body * 0.2)) })).filter(c => c.off < body * 0.5).sort((a, b) => a.off - b.off)[0];
      if (before && !isMain(before.o) && hostOf(before.o)) { hostOf(before.o).nodes.push(n); continue; }
      const script = nodes.some(o => isMain(o) && n.x0 - o.x1 > -body * 0.2 && n.x0 - o.x1 < body * 0.15 && Math.abs(o.y - n.y) < body * 0.6);
      const op = !script && nodes.filter(o => big(o) && n.x0 < o.x1 + body * 0.9 && n.x1 > o.x0 - body * 0.9 && n.y1 > o.y0 - body * 1.3 && n.y0 < o.y1 + body * 1.3).sort((a, b) => Math.abs((a.y0 + a.y1) - (n.y0 + n.y1)) - Math.abs((b.y0 + b.y1) - (n.y0 + n.y1)))[0];
      if (op && hostOf(op)) { hostOf(op).nodes.push(n); continue; }
    }
    const mid = n.t === "frac" || n.t === "matrix" ? n.axis : (n.y0 + n.y1) / 2;
    const cost = l => {
      const off = Math.abs(mid - (l.y - body * 0.25));
      const touches = l.nodes.some(o => o !== n && (Math.abs(n.x0 - o.x1) < body * 0.3 || Math.abs(o.x0 - n.x1) < body * 0.3 || (n.x0 < o.x1 && n.x1 > o.x0)));
      return off + (touches ? 0 : body * 0.55);
    };
    const best = lines.reduce((a, l) => (!a || cost(l) < cost(a) ? l : a), null);
    if (best && Math.abs(mid - (best.y - body * 0.25)) < body * (n.tall ? 2.2 : 1.5)) best.nodes.push(n);
    else lines.push({ y: n.y, ys: [n.y], nodes: [n], loose: true });
  }
  // rows made only of fractions or symbols that ended up apart join by overlap
  const loose = lines.filter(l => l.loose), solid = lines.filter(l => !l.loose);
  for (const l of loose) { const mate = solid.find(s => s.fromLoose && Math.abs(s.y - l.y) < body * 0.9); if (mate) mate.nodes.push(...l.nodes); else solid.push({ ...l, fromLoose: true }); }
  for (const l of solid) l.nodes.sort((a, b) => a.x0 - b.x0);
  return solid.sort((a, b) => a.y - b.y);
}

function toWords(nodes, em, spaces) {
  const words = [];
  for (const n of nodes) {
    const last = words.at(-1), prev = last?.nodes.at(-1);
    const right = last ? Math.max(...last.nodes.map(m => m.x1)) : 0;
    const gap = last ? n.x0 - right : 0;
    const space = last && (gap > em * 0.17 || spaces.some(s => s.x0 >= prev.x0 && s.x0 < n.x0 + 0.1 && Math.abs(s.y - n.y) < em * 0.5 && gap > em * 0.08));
    const letter = m => /^\p{L}$/u.test(m.ch ?? "");
    const styleBreak = prev && ((prev.ch === "_") !== (n.ch === "_") || prev.t !== "g" || n.t !== "g" || (prev.it !== n.it && (letter(prev) || letter(n))) || prev.bd !== n.bd || Math.abs(prev.s - n.s) > em * 0.1 || Math.abs(prev.y - n.y) > em * 0.12);
    if (!last || space || styleBreak) words.push({ nodes: [n], glue: Boolean(last) && !space, gap });
    else last.nodes.push(n);
  }
  // "3matrix": a word set tightly after a number or a bracket is still a word
  for (let i = 0; i < words.length; i++) {
    const list = words[i].nodes, text = list.map(n => (n.t !== "g" || n.it ? "\u25a1" : n.ch.length === 1 ? n.ch : "x")).join(""), m = text.match(/^(.*?[\d)\u25a1′(])([a-z]{4,}[.,;:]?)$/);
    // "α-helix": the letter is a formula, the rest is a word
    const greek = text.match(/^([\u0370-\u03ff]{1,2})([-‐–][a-z]{3,}[.,;:]?)$/);
    if (greek) { words.splice(i, 1, { ...words[i], nodes: list.slice(0, greek[1].length) }, { nodes: list.slice(greek[1].length), glue: true, gap: 0 }); i++; continue; }
    if (m && m[1].length && !(m[1] === "(")) words.splice(i, 1, { ...words[i], nodes: list.slice(0, m[1].length) }, { nodes: list.slice(m[1].length), glue: false, gap: 0 });
  }
  for (const w of words) { w.text = w.nodes.map(n => n.ch ?? "\u25a1").join(""); w.x0 = w.nodes[0].x0; w.x1 = Math.max(...w.nodes.map(n => n.x1)); }
  return words;
}

/** Turn the nodes of one line (or one option cell of a line) into content pieces. */
export function linePieces(nodes, lineY, body, spaces) {
  if (!nodes.length) return [];
  const sizes = nodes.filter(n => n.t === "g" && /[\p{L}\d]/u.test(n.ch) && Math.abs(n.y - lineY) < body * 0.2).map(n => n.s).sort((a, b) => a - b);
  // subscripts can outnumber full-size letters, so only full-size ones may set the scale
  const full_ = sizes.filter(s => s > body * 0.85), scale = full_.length ? full_ : sizes;
  const em = scale.length ? scale[scale.length >> 1] : body;
  const ys = nodes.filter(n => n.t === "g" && n.s > em * 0.88 && Math.abs(n.y - lineY) < body * 0.36 && !n.tall).map(n => n.y).sort((a, b) => a - b);
  const y = ys.length ? ys[ys.length >> 1] : lineY;
  const words = toWords(nodes, em, spaces);
  const letters = w => (w.text.match(/\p{L}/gu) ?? []).length;
  const small = w => /^(to|of|is|in|at|on|by|or|if|as|be|an|and|are|for|the)$/.test(w.text) && w.nodes.every(n => !n.it);
  const real = w => small(w) || letters(w) >= 3 && !(w.math && !w.nodes.some(n => !n.it)) && !FUNCTIONS.has(w.text.replace(/\W/g, "")) && !CALL.test(w.text) && w.nodes.every(n => n.t === "g");
  // names such as "2-methylbutan-1-ol" or "volume-temperature" contain signs without being formulas
  const named = t => /^[\w(),+\-–−′'.:;?]+$/.test(t) && /(^|[-–−)])[A-Za-z]?[a-z]{4,}/.test(t) && /[-–−]/.test(t);
  for (const w of words) {
    const level = w.nodes.every(n => n.t === "g" && Math.abs(n.y - y) < em * 0.14 && n.s > em * (/^[a-z]{3,}[.,;:]?$/.test(w.text) ? 0.7 : 0.87) && n.s < em * 1.16);
    const italic = w.nodes.some(n => n.it && /\p{L}/u.test(n.ch ?? ""));
    w.blank = w.nodes[0].t === "blank" || /^_{2,}[.,:;?]?$/.test(w.text);
    const word = /^[A-Za-z]?[a-z]{2,}[.,;:]?$/.test(w.text) && /[aeiouy]/.test(w.text) && letters(w) >= 3;
    w.math = !w.blank && !(level && !(CALL.test(w.text) && /[\d(]/.test(w.text)) && (named(w.text) || (PLAIN.test(w.text) && !MATHY.test(w.text))) && (!italic || word));
    w.italic = italic && !w.math;
  }
  for (let changed = true; changed;) {
    changed = false;
    for (let i = 0; i < words.length; i++) {
      const a = words[i], b = words[i + 1];
      if (!b || a.blank || b.blank || a.math === b.math) continue;
      const p = a.math ? b : a;
      const tail = a.math && b.glue && /^[.,;:?!]+$/.test(b.text);
      if (tail && !(words[i + 2]?.glue && words[i + 2].math)) continue;
      const flat = n => n && (n.t !== "g" || Math.abs(n.y - y) < em * 0.14) && !(n.s < em * 0.87);
      const op = a.math ? REL_END.test(a.text) && flat(a.nodes.at(-1)) : REL_START.test(b.text) && flat(b.nodes[0]);
      const level = m => m.nodes.every(n => Math.abs(n.y - y) < em * 0.14 && n.s > em * 0.87);
      const joined = b.glue && (!real(p) || (!a.math && !small(p) && !level(b)));
      const operand = op && b.gap < em * 0.6 && !real(p) && letters(p) <= 2 && !/^[a-z]{2}$/.test(p.text) && !/[.;:?]$/.test(a.text);
      if (joined || operand) { p.math = true; changed = true; }
    }
  }
  // plain numbers and commas between an opening bracket and its partner are part of the same formula
  const open = [];
  words.forEach((w, i) => w.nodes.forEach(n => {
    if (/^[([{]$/.test(n.ch ?? "")) open.push(i);
    else if (/^[)\]}]$/.test(n.ch ?? "") && open.length) {
      const from = open.pop(), span = words.slice(from, i + 1);
      if (from < i && span.some(v => v.math) && !span.some(v => v.blank || real(v) || (!v.math && letters(v) > 1))) for (const v of span) v.math = true;
    }
  }));
  const pieces = [];
  for (let i = 0; i < words.length;) {
    const w = words[i], space = i > 0 && !w.glue;
    if (!w.math) {
      pieces.push({ type: "text", value: (space ? " " : "") + (w.blank ? "________" + (w.text.match(/[.,:;?]$/)?.[0] ?? "") : w.text.normalize("NFKC").replace(/…/g, "...")), bold: w.nodes.every(n => n.bd), italic: w.italic, src: w.nodes });
      i++; continue;
    }
    const list = [];
    let j = i;
    while (j < words.length && words[j].math && (j === i || words[j].gap < em * 1.6)) list.push(...words[j++].nodes);
    const full = list.some(n => n.t === "g" && n.s > em * 0.87 && !n.tall && Math.abs(n.y - y) < em * 0.3);
    // a formula set in a slightly smaller font than the words around it has its own scale
    const own = list.filter(n => n.t === "g" && !n.tall && /[\p{L}\p{N}]/u.test(n.ch) && Math.abs(n.y - y) < em * 0.04 && n.s > em * 0.75).map(n => n.s), size = own.length ? Math.min(em, Math.max(...own)) : em;
    const latex = rowToLatex(list, full ? { y: median(list.filter(n => n.t === "g" && n.s > em * 0.87 && !n.tall && Math.abs(n.y - y) < em * 0.3).map(n => n.y)), s: size } : { y: list.find(n => n.t === "frac" && Math.abs(n.axis - y + em * 0.25) < em * 0.6)?.y ?? y, s: size });
    const open = /^(?:[=<>+]|\\(?:times|rightarrow|le|ge|ne|in|cdot|pm|approx|equiv|rightleftharpoons)\b)/.test(latex) ? "{}" : "", close = /(?:[=<>+-]|\\(?:times|rightarrow|le|ge|ne|in|cdot|pm|approx|equiv|rightleftharpoons))$/.test(latex) ? "{}" : "";
    pieces.push({ type: "formula", value: open + latex + close, space, src: list, em, y });
    i = j;
  }
  return pieces;
}
const median = l => { const a = [...l].sort((p, q) => p - q); return a[a.length >> 1]; };

const ROMAN = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii"];
/** "(b) ..." at the start of a line: the kind of list and the place in it. */
function listLabel(text) {
  const m = text.trim().match(/^\(([a-h]|[A-H]|[ivx]+)\)/)?.[1];
  if (!m) return null;
  return ROMAN.includes(m) ? { kind: "roman", k: ROMAN.indexOf(m) } : m.length === 1 ? { kind: m < "a" ? "capital" : "letter", k: m.toLowerCase().charCodeAt(0) - 97 } : null;
}

/** Join the pieces of successive lines into flowing content. */
export function joinLines(list, right, body, hyphen) {
  const out = [];
  const add = (value, bold, italic) => { const l = out.at(-1); if (l?.type === "text" && ((Boolean(l.bold) === Boolean(bold) && Boolean(l.italic) === Boolean(italic)) || !value.trim())) l.value += value; else out.push({ type: "text", value, parts: [], ...(bold ? { bold: true } : {}), ...(italic ? { italic: true } : {}) }); };
  let prev = null;
  const items = [];
  for (const item of list) {
    if (item.figure || item.block) { out.push(item.figure ?? item.block); prev = null; continue; }
    const edge = item.right ?? right;
    const { pieces, x0, x1 } = item;
    if (!pieces.length) continue;
    if (prev) {
      const first = pieces[0], tail = out.at(-1);
      const short = prev.x1 < prev.edge - body * 3.5 || x0 > prev.left + body * 3 || prev.x0 > prev.left + body * 3;
      const newItem = first.type === "text" && /^((Set|List|Statement|Column)[\s\-–]*[IVX1-9]+|(Assertion|Reason)\s*\(?[AR]\)?)\s*[:.]/.test(pieces.slice(0, 3).map(p => p.type === "text" ? p.value : "").join("").trim()) || first.type === "text" && /^(\(?[A-EP-Ta-e]\)?[.)]|\([ivx]+\)|(Statement|List|Assertion|Reason|Column)\b)/.test(first.value.trim()) && /[.:;?]\s*$/.test(tail?.value ?? "") || (first.type === "text" && /^(Choose the|In (the )?(light|above|following))\b/.test([first, pieces[1], pieces[2]].filter(p => p?.type === "text").map(p => p.value).join("").trim()));
      const label = first.type === "text" ? listLabel(first.value) : null, nextItem = label && items.some(o => o.kind === label.kind && o.k === label.k - 1);
      if (label) items.push(label);
      if (short || newItem || nextItem) add("\n");
      else if (tail?.type === "text" && /[\p{L}][-‐]$/u.test(tail.value) && first.type === "text" && /^\p{Ll}/u.test(first.value)) {
        const head = tail.value.match(/(\p{L}+)[-‐]$/u)[1], next = first.value.match(/^\p{L}+/u)[0];
        if (head.length > 1 && !hyphen(head, next)) tail.value = tail.value.slice(0, -1);
      } else if (!(tail?.type === "text" && /\p{L}[-‐]$/u.test(tail.value) && first.type === "text" && /^\p{Lu}/u.test(first.value))) add(" "); // "Hardy-" and "Weinberg" stay one name
    }
    for (const p of pieces) {
      if (p.type === "text") { add(p.value, p.bold, p.italic); out.at(-1).parts.push({ value: p.value, src: p.src }); }
      else { if (p.space) add(" "); out.push({ type: "formula", value: p.value, proof: { src: p.src, em: p.em, y: p.y } }); }
    }
    if (!prev) { const label = pieces[0].type === "text" ? listLabel(pieces[0].value) : null; if (label) items.push(label); }
    prev = { x0, x1, edge, left: item.right === undefined || prev?.edge === edge ? Math.min(prev?.left ?? x0, x0) : x0 };
  }
  // the space between a formula and a word is often too narrow to be measured
  out.forEach((b, i) => {
    if (b.type !== "text") return;
    if (out[i - 1]?.type === "formula") b.value = b.value.replace(/^(?!(?:th|st|nd|rd)\b)(?=[a-z]{2})/, " ").replace(/^([.,;:])(?=[A-Za-z]{2})/, "$1 ");
    if (out[i + 1]?.type === "formula") b.value = b.value.replace(/([a-z]{2}[,;:]?)$/, "$1 ");
  });
  for (const b of out) if (b.type === "text") b.value = b.value.replace(/[ \t]+/g, " ").replace(/ ?\n ?/g, "\n").replace(/ ([,;?])/g, "$1");
  if (out[0]?.type === "text") out[0].value = out[0].value.trimStart();
  return out.filter(b => b.type !== "text" || b.value !== "");
}
export { LayoutError, cx };
