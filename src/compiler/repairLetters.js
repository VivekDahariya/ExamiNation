/*
 * Letters whose code is missing or wrong, repaired from evidence inside the file.
 *
 * - Some programs store the place of a sign in the Symbol font instead of its code.
 * - "fi", "fl" and "ffi" are often one drawing without a name.
 * - Cyrillic and Greek capitals typed by mistake look exactly like Latin ones.
 */
import { decodeSymbol } from "./symbols.js";

const TWINS = Object.fromEntries([..."АAВBСCЕEНHКKМMОOРPТTХXаaсcеeоoрpхxуyοo"].join("").match(/../gu).map(p => [...p]));

function symbolPlaces(pages) {
  const latin = new Set();
  for (const p of pages) for (const g of p.glyphs) if (/^symbol/i.test(g.font) && /^[A-Za-z]$/.test(g.ch ?? "")) latin.add(g.font);
  for (const p of pages) for (const g of p.glyphs) {
    if (!/^symbol/i.test(g.font)) continue;
    // a sign that already has a proper name keeps it
    if (g.ch != null && !/^[\x20-\x7e]$|\p{Script=Latin}/u.test(g.ch)) continue;
    const place = g.code;
    if (latin.has(g.font) && place >= 3 && place < 98) { g.ch = decodeSymbol(place + 29); g.space = place === 3; g.moved = true; }
    else if ((g.ch == null || latin.has(g.font)) && place >= 98 && place < 200) { g.ch = decodeSymbol(place + 63); g.moved = true; }
  }
}

// common words with these letters; a drawing is named only when they agree on one reading
const WORDS = {
  fi: "first find final field figure fixed five define defined definite definition infinite infinitely finite satisfy satisfies satisfying fill filled filling film filter fifth fifty fire fine specific significant modified identified magnification magnified confirm configuration classified simplified profit office artificial identify identified amplifier fibre fibrous firm fish fit fitted fission",
  fl: "flow flows flowing flat float floats floating fluid fluids flux flask fly flower flowers flame flexible flash reflect reflected reflection deflect deflected deflection inflated influence conflict fluorine fluoride fluorescent flip flight inflorescence",
  ff: "different difference differ differential differentiable effect effects effective off offer offered buffer coffee affinity affect affected cutoff stiff diffusion diffraction offspring suffer",
  ffi: "coefficient coefficients efficient efficiency sufficient sufficiently difficult difficulty affinity diffident officinalis",
  ffl: "baffle shuffled shuffle effluent",
};
const KNOWN = Object.fromEntries(Object.entries(WORDS).map(([k, v]) => [k, new Set(v.split(" "))]));

function ligatures(pages) {
  const missing = new Map();
  for (const p of pages) p.glyphs.forEach((g, i) => {
    if (g.ch != null || g.space) return;
    const key = `${g.font}|${g.face}|${g.code}`, letter = o => o && !o.space && /^\p{L}$/u.test(o.ch ?? "") && Math.abs(o.y - g.y) < g.s * 0.05;
    let a = "", b = "", left = g, right = g;
    for (let k = i - 1; letter(p.glyphs[k]) && left.x0 - p.glyphs[k].x1 < g.s * 0.12; k--) { left = p.glyphs[k]; a = left.ch + a; }
    for (let k = i + 1; letter(p.glyphs[k]) && p.glyphs[k].x0 - right.x1 < g.s * 0.12; k++) { right = p.glyphs[k]; b += right.ch; }
    if (!missing.has(key)) missing.set(key, { list: [], words: [] });
    const m = missing.get(key);
    m.list.push(g); m.words.push([a.toLowerCase(), b.toLowerCase()]);
  });
  for (const { list, words } of missing.values()) {
    const votes = Object.entries(KNOWN).map(([name, known]) => ({ name, n: words.filter(([a, b]) => a + b && known.has(a + name + b)).length })).sort((p, q) => q.n - p.n);
    const wide = (list[0].x1 - list[0].x0) / list[0].s;
    if (votes[0].n && !votes[1].n && wide > (votes[0].name.length > 2 ? 0.65 : 0.4) && wide < (votes[0].name.length > 2 ? 1 : 0.7)) for (const g of list) g.ch = { fi: "ﬁ", fl: "ﬂ", ff: "ﬀ", ffi: "ﬃ", ffl: "ﬄ" }[votes[0].name];
  }
}

/** Signs of the MathType font that a file stores without a name, by their place in the font. */
const MATHTYPE = { 0x55: "⇌", 0x5c: "ℝ", 0x76: "∮" };
function mathtypeSigns(pages) {
  for (const p of pages) for (const g of p.glyphs) if (g.ch == null && !g.space && /^mt-?\s?extra/i.test(g.font)) g.ch = MATHTYPE[g.code] ?? null;
}

/** The third glyph of a TrueType font is the space; some files give it no code. */
function namelessSpaces(pages) {
  for (const p of pages) for (const g of p.glyphs) if (g.ch == null && !g.space && g.code === 3 && !/symbol|extra|math/i.test(g.font) && g.x1 - g.x0 > g.s * 0.2 && g.x1 - g.x0 < g.s * 0.35) { g.ch = " "; g.space = true; }
}

/** In fonts without feet a capital I and a small l are one drawing: "In" before the tall bracket of a fraction is the logarithm. */
function logarithms(pages) {
  for (const p of pages) for (const g of p.glyphs) {
    if (g.ch !== "I" || !/arial|helvetica|calibri|sans/i.test(g.font)) continue;
    const right = (o, d) => p.glyphs.filter(n => !n.space && n !== o && n.x0 > o.x0 + o.s * 0.1 && n.x0 - o.x1 < o.s * d && n.x0 > o.x1 - o.s * 0.15).sort((a, b) => a.x0 - b.x0);
    const n = right(g, 0.12).find(o => Math.abs(o.y - g.y) < 0.3 && Math.abs(o.s - g.s) < 0.3);
    if (n?.ch !== "n") continue;
    const next = right(n, 0.5).filter(o => Math.abs(o.y - n.y) < n.s * 2.2)[0];
    if (next && (/[⎛⎡]/.test(next.ch ?? "") || (/[([]/.test(next.ch ?? "") && next.s > n.s * 1.3))) g.ch = "l";
  }
}

export function repairLetters(pages) {
  symbolPlaces(pages);
  mathtypeSigns(pages);
  namelessSpaces(pages);
  ligatures(pages);
  logarithms(pages);
  // a foreign capital between Latin letters
  for (const p of pages) p.glyphs.forEach((g, i) => { if (g.ch in TWINS && [p.glyphs[i - 1], p.glyphs[i + 1]].every(o => !o || o.ch in TWINS || !/[\u0400-\u04ff]/.test(o.ch ?? ""))) g.ch = TWINS[g.ch]; });
}
