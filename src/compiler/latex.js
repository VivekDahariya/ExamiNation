/*
 * A row of building blocks -> LaTeX.
 *
 * Works from size and baseline only. It has no list of expected formulas; when
 * the geometry does not fit a known relationship it throws, and the caller
 * falls back to showing the complete original question.
 */
import { LATEX, FUNCTIONS } from "./symbols.js";
import { linePieces } from "./lines.js";

let depth = 0;

export class LayoutError extends Error {}

const REL = /[=<>≤≥≠≈≡≅∼≃∝≪≫∈∉∋⊂⊃⊆⊇→←↔⇒⇐⇔⇌⩾⩽⟶∴∵+−–±∓×÷⋅∗∪∩∧∨]/;
const BIG = new Set(["∑", "∏"]);
const LIMIT_WORDS = new Set(["lim", "max", "min"]);
const OPEN = "([{⟨", CLOSE = ")]}⟩";
const cx = b => (b.x0 + b.x1) / 2;

function symbol(n) {
  const c = n.ch;
  if (/^[A-Za-z]$/.test(c)) return n.bd ? `${n.it ? "\\boldsymbol" : "\\mathbf"}{${c}}` : n.it ? c : `\\mathrm{${c}}`;
  if (c in LATEX) return LATEX[c];
  if (/^[\x21-\x7e]$/.test(c) && c !== "\\" && c !== "^" && c !== "~") return c;
  if (/^[ﬀ-ﬄ]$/.test(c)) return `\\mathrm{${c.normalize("NFKC")}}`;
  throw new LayoutError(`unsupported character ${c} U+${c.codePointAt(0).toString(16)}`);
}

function rowBaseline(nodes) {
  const top = Math.max(...nodes.filter(n => n.t !== "frac" && n.t !== "matrix" && !n.tall && !/^[()[\]{}|∣∑∏∫]$/.test(n.ch ?? "")).map(n => n.s), 0);
  const main = nodes.filter(n => n.t !== "frac" && n.t !== "matrix" && !n.tall && n.s >= top * 0.86 && !/^[()[\]{}|∣∑∏∫]$/.test(n.ch ?? ""));
  if (!main.length) {
    const f = nodes[0];
    return { y: f.y, s: f.t === "frac" ? f.s * 1.2 : f.s };
  }
  // a sign from another font may be larger than the letters of its row
  const named = main.filter(n => /[\p{L}\p{N}]/u.test(n.ch ?? "")), letters = nodes.filter(n => n.t === "g" && /[\p{L}\p{N}]/u.test(n.ch ?? ""));
  if (!named.length && letters.length && main.every(n => /^[−–+]$/.test(n.ch ?? ""))) return rowBaseline(letters);
  const votes = main.map(n => ({ y: n.y, c: main.filter(o => Math.abs(o.y - n.y) < top * 0.14).length }));
  return { y: votes.sort((a, b) => b.c - a.c)[0].y, s: top };
}

/** A cell may hold words as well as a formula ("if x > 0"). */
const mixed = (list, y, body) => linePieces(list, y, body, []).map(p => p.type === "text" ? `\\text{${p.value.replace(/[%&$#_{}]/g, "\\$&")}}` : (p.space ? "\\text{ }" : "") + p.value).join("");

export function rowToLatex(input, given) {
  let nodes = [...input].sort((a, b) => a.x0 - b.x0 || a.y - b.y);
  if (!nodes.length) throw new LayoutError("empty row");
  const base = given ?? rowBaseline(nodes), em = base.s;

  // the smallest scripts have no smaller size left: only their height tells them apart, and only in an otherwise level row
  const steady = nodes.filter(n => n.t === "g" && Math.abs(n.y - base.y) < em * 0.03).length, tiny = n => depth > 0 && n.t === "g" && /^[\p{L}\p{N}]$/u.test(n.ch ?? "") && steady >= 3 && Math.abs(n.y - base.y) > em * 0.17;
  const place = n => {
    if (nodes.length === 1 && /^(sqrt|frac)$/.test(n.t)) return 0;
    if (n.t === "frac" || (n.t === "sqrt" && n.axis != null)) { const d = (n.axis - (base.y - 0.25 * em)) / em, small = n.t === "frac" && n.s < em * 0.62; return Math.abs(d) < (small ? 0.14 : 0.3) ? 0 : d < 0 ? 1 : -1; }
    if (n.t === "blank" || n.t === "matrix" || n.t === "arrow") return 0;
    if (n.tall || (/^[()[\]{}|∣]$/.test(n.ch ?? "") && n.s > em * 1.12 && Math.abs(n.y - base.y) < em * 0.6)) return 0;
    if (BIG.has(n.ch) || n.ch === "∫" || n.ch === "∮") return 0;
    const d = (n.y - base.y) / em;
    if (n.ch === "′" || n.ch === "°") return d < -0.12 ? 1 : 0;
    if (n.ch === "∘" || n.ch === "◦") return n.s >= em * 0.86 ? 0 : d < -0.1 ? 1 : d > 0.05 ? -1 : 0;
    // letters and brackets of a slightly smaller font on exactly the same line are no index
    if (n.s < em * 0.86 && n.s > em * 0.74 && Math.abs(d) < 0.05 && (n.t === "sqrt" || (/[\p{L}()[\]]/u.test(n.ch ?? "") && !n.it))) return 0;
    if (n.s < em * 0.86 && n.s > em * 0.8 && Math.abs(d) < 0.02) return 0;
    if (n.s < em * 0.86) { if (d < -0.12) return 1; if (d > 0.06) return -1; if (/[.,;:]/.test(n.ch ?? "")) return 0; return d < 0 ? 1 : -1; }
    if (Math.abs(d) < 0.3 && !tiny(n)) return 0;
    if (Math.abs(d) < 0.75 && n.s <= em * 1.02) return d < 0 ? 1 : -1;
    throw new LayoutError("text on two levels");
  };
  const level = new Map(nodes.map(n => [n, place(n)]));

  // upright words on the main level
  const words = [];
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    if (level.get(n) !== 0 || n.t !== "g" || n.it || !/^[A-Za-zﬁﬂ]$/.test(n.ch)) continue;
    const word = [n];
    for (let j = i + 1; j < nodes.length; j++) {
      const m = nodes[j];
      if (level.get(m) !== 0) { if (m.x0 > word.at(-1).x1 - em * 0.02 && cx(m) <= word.at(-1).x1 + em) break; continue; }
      if (m.t !== "g" || m.it || !/^[A-Za-zﬁﬂ]$/.test(m.ch) || m.x0 - word.at(-1).x1 > em * 0.14 || m.bd !== n.bd) break;
      word.push(m);
    }
    words.push(word);
    i = nodes.indexOf(word.at(-1));
  }

  // limits stacked over and under an operator
  const limits = new Map();
  const claim = (key, x0, x1, tight, off = 0.55) => {
    const wide = (x1 - x0) / 2 + em * (tight ? 0.15 : 0.9), mid = (x0 + x1) / 2;
    const pick = side => {
      const zone = nodes.filter(n => level.get(n) === side && (side < 0 ? n.y - base.y > em * 0.5 : base.y - n.y > em * 0.75));
      const seed = zone.filter(n => n.x0 < x1 && n.x1 > x0);
      if (!seed.length) return [];
      let a = Math.min(...seed.map(n => n.x0)), b = Math.max(...seed.map(n => n.x1));
      const got = new Set(seed);
      for (let more = true; more;) { more = false; for (const n of zone) if (!got.has(n) && n.x0 < b + em * 0.3 && n.x1 > a - em * 0.3 && Math.abs(cx(n) - mid) < wide + em) { got.add(n); a = Math.min(a, n.x0); b = Math.max(b, n.x1); more = true; } }
      return Math.abs((a + b) / 2 - mid) < em * off ? [...got] : [];
    };
    const sub = pick(-1), sup = pick(1);
    if (sub.length || sup.length) { limits.set(key, { sub, sup }); const used = new Set([...sub, ...sup]); nodes = nodes.filter(n => !used.has(n)); }
  };
  for (const n of nodes.filter(n => BIG.has(n.ch))) claim(n, n.x0, n.x1, true);
  for (const n of nodes.filter(n => n.ch === "∫" || n.ch === "∮")) claim(n, n.x0, n.x1, true, 0.35);
  for (const word of words) if (LIMIT_WORDS.has(word.map(n => n.ch).join(""))) claim(word[0], word[0].x0, word.at(-1).x1, false);

  const wordOf = new Map(words.flatMap(word => word.map(n => [n, word])));
  const out = [];
  let i = 0, prev = null;
  const unit = n => /\d$/.test(prev?.ch ?? "") && !n.it && /^[A-Za-z]$/.test(n.ch ?? "") && n.x0 - prev.x1 > em * 0.15;
  const word = m => m.t === "g" && !m.it && /^[A-Za-z]$/.test(m.ch ?? "");
  const spaced = n => prev && unit(n) ||
    prev && level.get(n) === 0 && word(n) && word(prev) && n.x0 - prev.x1 > em * 0.17 ||
    prev && prev.s === undefined && level.get(n) === 0 && n.ch === "(" && n.x0 - prev.x1 > em * 0.22 && !REL.test(prev.ch ?? "") && !OPEN.includes(prev.ch ?? "x") ||
    prev && n.x0 - prev.x1 > em * 0.3 && !REL.test(prev.ch ?? "") && !REL.test(n.ch ?? "") && !OPEN.includes(prev.ch ?? "x");
  // a degree sign that is already raised is not raised again
  const script = list => { depth++; try { return rowToLatex(list).replace(/^(?:\{\})?\^\{(\\circ)\}$/, "$1"); } finally { depth--; } };

  // a fraction alone under a root is as large as the line lets it be
  const rooted = list => rowToLatex(list, list.length === 1 && list[0].t === "frac" && list[0].s > em * 0.88 ? { y: list[0].axis + em * 0.25, s: em } : undefined);

  while (i < nodes.length) {
    const n = nodes[i];
    if (level.get(n) !== 0) {
      const sup = [], sub = [];
      let edge = null;
      while (i < nodes.length && level.get(nodes[i]) !== 0) {
        if (edge != null && nodes[i].x0 - edge > em * 0.75) break;
        (level.get(nodes[i]) > 0 ? sup : sub).push(nodes[i]);
        edge = Math.max(edge ?? -Infinity, nodes[i].x1); i++;
      }
      if (sup.length && sup.every(m => m.ch === "′" || m.ch === "″")) sup.splice(0, sup.length, ...sup.map(m => ({ ...m, prime: true })));
      const primes = sup.filter(m => m.prime).length, rest = sup.filter(m => !m.prime);
      if (!prev && sup.length && sub.length && ![...sup, ...sub].every(m => /^\d$/.test(m.ch ?? ""))) throw new LayoutError("scripts with nothing to attach to");
      const word_ = prev && wordOf.get(prev);
      if (word_?.length > 4 && !spaced(n) && /^[a-z]+$/.test(word_.map(m => m.ch).join("")) && !/(mol|gram|litre|metre)$|^cosec$/.test(word_.map(m => m.ch).join(""))) throw new LayoutError(`script on the word "${word_.map(m => m.ch).join("")}"`);
      // the numbers of an isotope stand before its symbol
      const isotope = prev && sup.length && (prev.t === "frac" || REL.test(prev.ch ?? "") || (sub.length > 0 && OPEN.includes(prev.ch ?? "x"))) && i < nodes.length;
      if (isotope) out.push("{}"); else if (!prev || spaced(n)) out.push(`${prev ? "\\;" : ""}{}`);
      if (sub.length) out.push(`_{${script(sub)}}`);
      if (primes) out.push(`^{${"\\prime".repeat(primes)}${rest.length ? script(rest) : ""}}`);
      else if (rest.length) out.push(`^{${script(rest)}}`);
      prev = { ch: "x", x1: edge, x0: n.x0 };
      continue;
    }
    if (spaced(n)) out.push("\\;");
    if (n.t === "frac") { out.push(`${n.s > em * 0.88 ? (depth ? "\\tfrac" : "\\dfrac") : "\\frac"}{${rowToLatex(n.num)}}{${rowToLatex(n.den)}}`); prev = n; i++; }
    else if (n.t === "sqrt") { out.push(`\\sqrt${n.index.length ? `[${rowToLatex(n.index)}]` : ""}{${rooted(n.body)}}`); prev = n; i++; }
    else if (n.t === "arrow") { const s = symbol(n); out.push(`${n.over.length ? `\\overset{${script(n.over)}}` : ""}{${n.under.length ? `\\underset{${script(n.under)}}` : ""}{${s}}}`); prev = n; i++; }
    else if (n.t === "acc") { out.push(`${n.cmd}{${symbol(n.base)}}`); prev = n; i++; }
    else if (n.t === "over") { out.push(`${n.cmd}{${rowToLatex(n.body)}}`); prev = n; i++; }
    else if (n.piecewise) {
      out.push(`\\begin{cases}${n.cells.map((r, k) => r.map(c => mixed(c, n.levels[k], n.s)).join(" & ")).join(" \\\\ ")}\\end{cases}`); prev = n; i++;
    } else if (n.t === "matrix") {
      const left = { "[": "[", "(": "(", "|": "|", "∣": "|" }[n.open], right = { "]": "]", ")": ")", "|": "|", "∣": "|" }[n.close];
      out.push(`\\left${left}\\begin{matrix}${n.cells.map(r => r.map(c => rowToLatex(c)).join(" & ")).join(" \\\\ ")}\\end{matrix}\\right${right}`); prev = n; i++;
    } else if (n.t === "blank") { out.push("\\_\\_\\_\\_"); prev = n; i++; }
    else if (wordOf.has(n)) {
      const word = wordOf.get(n), text = word.map(m => m.ch).join("").normalize("NFKC"), lim = limits.get(n);
      if (FUNCTIONS.has(text)) out.push(`\\${text}`);
      else out.push(text.length > 1 && /^(cosec|sgn|arg|adj|tr)$/.test(text) ? `\\operatorname{${text}}` : n.bd ? `\\mathbf{${text}}` : `\\mathrm{${text}}`);
      if (lim) out.push(lim.sub.length ? `\\limits_{${script(lim.sub)}}` : "", lim.sup.length ? `^{${script(lim.sup)}}` : "");
      prev = word.at(-1); i = nodes.indexOf(prev) + 1;
      // scripts printed inside the word's span would have broken the word, so nothing is skipped here
      if (nodes.slice(nodes.indexOf(n), i).some(m => !word.includes(m))) throw new LayoutError("script inside a word");
    } else {
      const lim = limits.get(n);
      const big = n.tall ? n.tall > em * 2.6 ? "\\Bigg" : n.tall > em * 1.9 ? "\\bigg" : "\\Big" : n.s > em * 1.9 ? "\\bigg" : n.s > em * 1.55 ? "\\Big" : n.s > em * 1.2 ? "\\big" : "";
      if (big && (OPEN + CLOSE + "|∣").includes(n.ch)) out.push(`${big}${OPEN.includes(n.ch) ? "l" : CLOSE.includes(n.ch) ? "r" : ""}${symbol(n)}`);
      else out.push((/^\^/.test(symbol(n)) && /^\^/.test(out.at(-1) ?? "") ? "{}" : "") + symbol(n));
      if (lim) out.push(lim.sub.length || lim.sup.length ? "\\limits" : "", lim.sub.length ? `_{${script(lim.sub)}}` : "", lim.sup.length ? `^{${script(lim.sup)}}` : "");
      prev = n; i++;
    }
  }
  return out.filter(Boolean).reduce((a, b) => a + (/\\[a-zA-Z]+$/.test(a) && /^[A-Za-z]/.test(b) ? " " : "") + b, "");
}
