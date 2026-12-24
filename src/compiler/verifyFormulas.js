/*
 * Independent check of every reconstructed formula.
 *
 * The LaTeX is typeset in the browser and the position of each resulting
 * character is measured. Those positions must tell the same story as the
 * original page: same characters, same left-to-right order, same things above
 * and below each other. A formula that fails is not repaired; its question is
 * shown as the original picture instead.
 */
import katex from "katex";

const SAME = {
  "-": "−", "–": "−", "‐": "−", "*": "∗", "'": "′", "’": "′", "|": "∣", "∆": "Δ", "\u2126": "Ω", "µ": "μ", "·": "⋅", "∙": "⋅",
  "◦": "∘", "°": "∘", "⃗": "", "\u20d6": "", "→": "→", "∶": ":", "⟶": "→", "ˆ": "^", "\u0302": "^", "√": "", "\u0338": "", "℃": "∘C", "⁄": "/", "。": ".",
  "Α": "A", "Β": "B", "Ε": "E", "Ζ": "Z", "Η": "H", "Ι": "I", "Κ": "K", "Μ": "M", "Ν": "N", "Ο": "O", "Ρ": "P", "Τ": "T", "Χ": "X", "\u200b": "", "\u00a0": "", " ": "",
  "ℝ": "R", "ℤ": "Z", "ℕ": "N", "ℚ": "Q", "ℂ": "C", "ℏ": "ħ", "∅": "∅", "″": "′′", "~": "∼", "˜": "∼",
};
const norm = ch => [.../[ϕϵϑϖℝℤℕℚℂℏ]/.test(ch) ? ch : ch.normalize("NFKC")].map(c => SAME[c] ?? c).join("");

function sourceGlyphs(proof) {
  const out = [];
  for (const node of proof.src) collect(node, out, false);
  return out;
}
function collect(n, out, accent) {
  if (n.t === "matrix") { n.cells.flat(2).forEach(m => collect(m, out)); return; }
  if (n.t === "frac") { [...n.num, ...n.den].forEach(m => collect(m, out)); return; }
  if (n.t === "sqrt") { [...n.body, ...n.index].forEach(m => collect(m, out)); return; }
  if (n.t === "arrow") { [...n.over, ...n.under].forEach(m => collect(m, out)); collect({ ...n, t: "g" }, out); return; }
  if (n.t === "over") { n.body.forEach(m => collect(m, out)); return; }
  if (n.t === "acc") { collect(n.base, out); return; }
  if (n.t === "blank" || accent || (n.tall && /[|∣]/.test(n.ch))) return;
  for (const c of norm(n.ch ?? "")) out.push({ c, x: (n.x0 + n.x1) / 2, x0: n.x0, x1: n.x1, y: n.y, s: n.s });
}

let stage = null;
function typeset(latex) {
  if (!stage) {
    stage = document.createElement("div");
    stage.setAttribute("aria-hidden", "true");
    stage.style.cssText = "position:absolute;left:-9999px;top:0;font-size:40px;white-space:nowrap;visibility:hidden";
    document.body.append(stage);
  }
  stage.innerHTML = "";
  katex.render(latex, stage, { throwOnError: true, strict: false, output: "html" });
  return stage;
}

const metrics = new Map(), ruler = document.createElement("canvas").getContext("2d");
function ascent(style) {
  const key = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  if (!metrics.has(key)) { ruler.font = key; const m = ruler.measureText("x"); metrics.set(key, m.fontBoundingBoxAscent); }
  return metrics.get(key);
}

function typesetGlyphs(root) {
  const out = [], walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), range = document.createRange();
  for (let t = walker.nextNode(); t; t = walker.nextNode()) {
    const host = t.parentElement;
    if (host.closest(".accent-body, .delimsizing, .delim-size1, .delim-size4") && !/[A-Za-z0-9]/.test(t.data)) {
      if (host.closest(".accent-body") || host.closest(".minner > .mopen, .minner > .mclose")) continue;
    }
    if (host.closest(".delimsizing") && /[∣|]/.test(t.data)) continue;
    const style = getComputedStyle(host), size = parseFloat(style.fontSize);
    for (let i = 0; i < t.data.length; i++) {
      const c = norm(t.data[i]);
      if (!c) continue;
      range.setStart(t, i); range.setEnd(t, i + 1);
      const r = range.getBoundingClientRect();
      // KaTeX prints a negated relation as a slash followed by the relation
      const last = out.at(-1);
      if (last?.c === "\ue020" && c === "=") { Object.assign(last, { c: "≠", x0: r.left, x1: r.right, x: (r.left + r.right) / 2 }); continue; }
      for (const one of c) out.push({ c: one, x: (r.left + r.right) / 2, x0: r.left, x1: r.right, y: r.top + ascent(style), s: size });
    }
  }
  return out;
}

export function checkFormula(latex, proof) {
  let made;
  try { made = typesetGlyphs(typeset(latex)); } catch (e) { return `cannot be typeset: ${e.message.slice(0, 60)}`; }
  const source = sourceGlyphs(proof);
  const dots = list => list.filter(g => !/[.…⋯]/.test(g.c));
  const a = dots(source), b = dots(made);
  const tally = list => list.map(g => g.c).sort().join("");
  if (tally(a) !== tally(b)) return `characters differ: ${a.map(g => g.c).join("")} / ${b.map(g => g.c).join("")}`;
  if (a.length < 2) return null;

  // pair up equal characters in reading order
  const pairs = [], byChar = list => { const m = new Map(); for (const g of [...list].sort((p, q) => p.x - q.x || p.y - q.y)) m.set(g.c, [...(m.get(g.c) ?? []), g]); return m; };
  const A = byChar(a), B = byChar(b);
  const em = proof.em, px = 40 * 1.21;
  const left = list => Math.min(...list.map(g => g.x0)), width = list => Math.max(...list.map(g => g.x1)) - left(list);
  const ax = left(a), bx = left(b), ratio = (width(b) || 1) / (width(a) || 1);
  for (const [c, list] of A) {
    const rest = [...B.get(c)];
    // nearest in both directions after scaling; two equal characters are told apart by their size as well
    const large = l => Math.max(...l.map(g => g.s)), sa = large(list), sb = large(rest);
    const cost = (g, h) => Math.abs((h.x - bx) / ratio - (g.x - ax)) + Math.abs(((h.y - middle(b)) / px) * em - (g.y - middle(a))) * 0.8 + Math.abs(g.s / sa - h.s / sb) * em * 2;
    const mine = [];
    for (const g of list) { const h = rest.reduce((p, q) => (cost(g, q) < cost(g, p) ? q : p)); rest.splice(rest.indexOf(h), 1); mine.push([g, h]); }
    // the order of choosing must not decide: exchange partners while that brings all of them closer
    for (let more = true, k = 0; more && k < 20; k++) {
      more = false;
      for (let i = 0; i < mine.length; i++) for (let j = i + 1; j < mine.length; j++) {
        const [g, h] = mine[i], [p, q] = mine[j];
        if (cost(g, q) + cost(p, h) < cost(g, h) + cost(p, q) - 1e-6) { mine[i][1] = q; mine[j][1] = h; more = true; }
      }
    }
    pairs.push(...mine);
  }
  for (let i = 0; i < pairs.length; i++) for (let j = i + 1; j < pairs.length; j++) {
    const [p, P] = pairs[i], [q, Q] = pairs[j];
    const dy = (q.y - p.y) / em, dY = (Q.y - P.y) / px, dx = (q.x - p.x) / em, dX = (Q.x - P.x) / px;
    if (/[()[\]{}∣]/.test(p.c + q.c)) { if (Math.abs(dx) > 0.6 && dx * dX < 0 && Math.abs(dy) < 0.6) return `"${p.c}" and "${q.c}" swap order`; continue; }
    if (Math.abs(dx) < 0.25 && Math.abs(dy) > 0.45 && Math.abs(dX) > 1.6) return `"${p.c}" and "${q.c}" no longer stand above each other`;
    const close = Math.abs(dx) < 2.2;
    if (close && Math.abs(dy) > 0.24 && dy * dY < 0 && Math.abs(dY) > 0.05) return `"${p.c}" and "${q.c}" swap height`;
    if (/[′∘]/.test(p.c + q.c)) { if (Math.abs(dx) > 0.6 && dx * dX < 0) return `"${p.c}" and "${q.c}" swap order`; continue; }
    const big = p.s / q.s, made = P.s / Q.s;
    // two fonts on exactly one baseline can differ in nominal size without either being a script
    if (Math.abs(dx) < 3 && Math.abs(dy) > 0.04 && Math.max(p.s, q.s) > em * 0.87 && !/[∫∑∏]/.test(p.c + q.c) && ((big > 1.25 && made < 1.08) || (big < 0.8 && made > 0.93))) return `"${p.c}" and "${q.c}" lose their sizes`;
    if (Math.abs(dx) < 0.9 && !/[∫∑∏]/.test(p.c + q.c) && Math.abs(dy) > 0.3 && Math.abs(dY) < 0.06) return `"${p.c}" and "${q.c}" lose their levels`;
    if (close && Math.abs(dy) < 0.05 && Math.abs(dY) > 0.3 && !/[∑∏∫()[\]{}∣]/.test(p.c + q.c)) return `"${p.c}" and "${q.c}" gain a level`;
    if (Math.abs(dx) < 1.3 && !/[∫∑∏]/.test(p.c + q.c) && Math.abs(dy - dY) > 0.55 && Math.min(Math.abs(dy), Math.abs(dY)) < 0.3) return `"${p.c}" and "${q.c}" stand at another height`;
    if (Math.abs(dy) < 0.12 && Math.abs(dx) > 0.45 && dx * dX < 0) return `"${p.c}" and "${q.c}" swap order`;
  }
  return null;
}
const middle = list => { const y = list.map(g => g.y); return (Math.min(...y) + Math.max(...y)) / 2; };

const flat = blocks => blocks.flatMap(b => (b.type === "table" ? b.rows.flatMap(r => r.cells.flatMap(flat)) : [b]));
const formulasOf = q => flat([...(q.context ?? []), ...q.content, ...q.options.flatMap(o => o.content)]).filter(b => b.type === "formula");

export const loadMathFonts = () =>  Promise.all(["KaTeX_Main", "KaTeX_Math", "KaTeX_AMS", "KaTeX_Size1", "KaTeX_Size2", "KaTeX_Size3", "KaTeX_Size4"].map(f => document.fonts.load(`${f === "KaTeX_Math" ? "italic " : ""}40px ${f}`).catch(() => {})));

export async function verifyFormulas(questions, onProgress = () => {}) {
  await loadMathFonts();
  const rejected = [];
  let checked = 0;
  for (const [i, q] of questions.entries()) {
    if (q.mode !== "text") continue;
    for (const f of formulasOf(q)) {
      checked++;
      const fault = checkFormula(f.value, f.proof);
      if (fault) { rejected.push({ id: q.id, number: q.number, latex: f.value, fault }); q.fault = fault; }
    }
    if (i % 20 === 0) { onProgress(i / questions.length); await new Promise(r => setTimeout(r)); }
  }
  stage?.remove(); stage = null;
  return { checked, rejected };
}
