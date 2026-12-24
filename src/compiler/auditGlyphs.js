/*
 * Does the font really draw the letter its code claims?
 *
 * Some PDFs store "P" and draw a double-struck R. Every distinct glyph used in
 * typed content is drawn with the PDF's own embedded font and compared with
 * the same character in reference fonts. Clear mismatches are not typed.
 */
const SIZE = 28;
const FONTS = ["KaTeX_Main", "italic KaTeX_Math", "KaTeX_AMS", "serif", "italic serif", "sans-serif", "bold serif", "italic bold serif"];
const canvas = document.createElement("canvas");
canvas.width = canvas.height = 120;
const ctx = canvas.getContext("2d", { willReadFrequently: true });

function shape(font, text) {
  ctx.clearRect(0, 0, 120, 120);
  const m = font.match(/^((?:italic |bold )*)(.*)$/);
  ctx.font = `${m[1]}64px ${/^(serif|sans-serif)$/.test(m[2]) ? m[2] : `"${m[2]}"`}`;
  ctx.fillText(text, 26, 84);
  const d = ctx.getImageData(0, 0, 120, 120).data;
  return sample((x, y) => d[(y * 120 + x) * 4 + 3], 120, 120);
}

/** Reduce any picture of a glyph to a small grid that ignores size and position. */
function sample(alpha, W, H) {
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (alpha(x, y) > 90) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return null;
  const w = x1 - x0 + 1, h = y1 - y0 + 1, grid = new Float32Array(SIZE * SIZE);
  for (let gy = 0; gy < SIZE; gy++) for (let gx = 0; gx < SIZE; gx++) {
    const x = Math.min(x1, Math.round(x0 + ((gx + 0.5) * w) / SIZE - 0.5)), y = Math.min(y1, Math.round(y0 + ((gy + 0.5) * h) / SIZE - 0.5));
    grid[gy * SIZE + gx] = alpha(x, y) / 255;
  }
  return { grid, w, h };
}

function similarity(a, b) {
  if (!a || !b) return 0;
  const near = (g, x, y) => { let m = 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const X = x + i, Y = y + j; if (X >= 0 && Y >= 0 && X < SIZE && Y < SIZE) m = Math.max(m, g[Y * SIZE + X] * (1 - 0.12 * (Math.abs(i) + Math.abs(j)))); } return m; };
  let hit = 0, all = 0;
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) { const p = a.grid[y * SIZE + x], q = b.grid[y * SIZE + x]; if (p > 0.4) { hit += near(b.grid, x, y); all++; } if (q > 0.4) { hit += near(a.grid, x, y); all++; } }
  const aspect = Math.min(a.w / a.h, b.w / b.h) / Math.max(a.w / a.h, b.w / b.h);
  return (hit / all) * (aspect < 0.45 ? 0.8 : 1);
}

const TRIVIAL = /^[\s.,;:'"`’‘“”\-–—−‐_|∣/\\·⋅•∙…=√∫∑∏(){}[\]⎛⎜⎝⎞⎟⎠⎡⎢⎣⎤⎥⎦⎧⎨⎩⎫⎬⎭⎪→←<>+±×÷∼~^ˆ′°∘◦]*$|^[\u20d6\u20d7⎯⇀↽⇌]$/;
const LETTERS = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789αβγδεζηθκλμνξπρστφχψωΓΔΘΛΞΠΣΦΨΩℝℤℕℚℂ∈∞∂∇∠∝≤≥"];
// the micro sign and the Greek letter are one letter with two codes, and which one a system font holds differs between computers
const plain = ch => (ch === "µ" ? "μ" : ch);
// a double-struck letter always resembles its plain form; the likeness proves nothing
const PLAIN_FORM = { "ℝ": "R", "ℤ": "Z", "ℕ": "N", "ℚ": "Q", "ℂ": "C" };
// a "1" without a foot is a stem with a flag; which of these it resembles depends on the fonts of the computer
const STEM = "1";
let references = null;
const likeness = (own, list) => list.reduce((best, r) => Math.max(best, similarity(own, r)), 0);

export function auditGlyphs(glyphs) {
  references ??= new Map(LETTERS.map(c => [c, FONTS.map(f => shape(f, c))]));
  const seen = new Set(), bad = new Map();
  for (const g of glyphs) {
    if (!g.face || !g.glyph || !g.ch || g.ch.length > 1 || (TRIVIAL.test(g.ch) && g.ch !== "°")) continue;
    const key = `${g.face}|${g.glyph}|${g.ch}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (!document.fonts.check(`20px "${g.face}"`)) continue;
    const own = shape(g.face, g.glyph);
    if (!own) continue;
    if (g.ch === "°") { // a ring is as wide as high and empty in the middle
      const mid = [12, 13, 14, 15].flatMap(y => [12, 13, 14, 15].map(x => own.grid[y * SIZE + x])).filter(v => v > 0.4).length;
      if (mid > 4 || own.w > own.h * 1.6 || own.h > own.w * 1.7) bad.set(key, { font: g.font, ch: g.ch, claimed: 0, looksLike: "another sign", score: 1 });
      continue;
    }
    const claimed = likeness(own, references.get(plain(g.ch)) ?? FONTS.map(f => shape(f, g.ch)));
    if (claimed > (g.ch === STEM ? 0.55 : 0.88)) continue;
    let other = { ch: null, score: 0 };
    for (const [ch, list] of references) if (ch !== plain(g.ch) && ch !== PLAIN_FORM[g.ch]) { const score = likeness(own, list); if (score > other.score) other = { ch, score }; }
    if (claimed < 0.45 || other.score > claimed + 0.08) bad.set(key, { font: g.font, ch: g.ch, claimed: +claimed.toFixed(2), looksLike: other.ch, score: +other.score.toFixed(2) });
  }
  return { isBad: g => bad.has(`${g.face}|${g.glyph}|${g.ch}`), bad: [...bad.values()], glyphs: seen.size };
}

/** A control code that the font does not draw looks the same in a font that does not exist. */
function notInFont(g) {
  if (!document.fonts.check(`20px "${g.face}"`)) return false;
  const [a, b] = [g.face, "no such font"].map(f => shape(f, g.glyph));
  return !a || (b !== null && a.w === b.w && a.h === b.h && a.grid.every((v, i) => v === b.grid[i]));
}

/** Letters without any code: the drawing in the font tells which sign it is, when it resembles one far more than any other. */
const NAMELESS = [..."ℓϵ∈∞∝∠∂∇∴∵≪≫"];
export function nameGlyphs(pages) {
  references ??= new Map(LETTERS.map(c => [c, FONTS.map(f => shape(f, c))]));
  const names = new Map();
  for (const p of pages) for (const g of p.glyphs) {
    if (g.ch != null || g.space || !g.face || !g.glyph) continue;
    const key = `${g.face}|${g.glyph}`;
    if (!names.has(key) && g.glyph < " " && notInFont(g)) names.set(key, " ");
    if (!names.has(key)) {
      const own = document.fonts.check(`20px "${g.face}"`) ? shape(g.face, g.glyph) : null;
      const signs = NAMELESS.map(ch => ({ ch, score: likeness(own, FONTS.map(f => shape(f, ch))) }));
      const rest = [...references].filter(([ch]) => !NAMELESS.includes(ch)).map(([ch, list]) => ({ ch, score: likeness(own, list) }));
      const [first, second] = [...signs, ...rest].sort((a, b) => b.score - a.score);
      names.set(key, own && first.score > 0.9 && first.score > second.score + 0.03 && NAMELESS.includes(first.ch) ? first.ch : null);
    }
    g.ch = names.get(key);
    g.space = g.ch === " ";
  }
}

/** White areas fully enclosed by ink: an R has one, a double-struck R has more. */
function holes(alpha, w, h) {
  const W = w + 2, H = h + 2, seen = new Uint8Array(W * H), stack = [];
  const ink = (x, y) => x > 0 && y > 0 && x <= w && y <= h && alpha[(y - 1) * w + x - 1] > 90;
  let count = 0;
  for (let i = 0; i < W * H; i++) {
    if (seen[i] || ink(i % W, (i / W) | 0)) continue;
    let size = 0;
    stack.push(i); seen[i] = 1;
    while (stack.length) {
      const p = stack.pop(), x = p % W, y = (p / W) | 0;
      size++;
      for (const [X, Y] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) { const q = Y * W + X; if (X >= 0 && Y >= 0 && X < W && Y < H && !seen[q] && !ink(X, Y)) { seen[q] = 1; stack.push(q); } }
    }
    if (size > w * h * 0.004) count++;
  }
  return count - 1; // the outside
}

/** Identify an isolated shape; null unless one symbol is clearly the best answer. */
const HOLLOW = { R: ["ℝ", 1], Z: ["ℤ", 0], N: ["ℕ", 0], Q: ["ℚ", 1], C: ["ℂ", 0] };
let pictured = null;
/** `tall` tells that the shape is higher than a letter of the text around it. */
export function bestMatch(alpha, w, h, tall) {
  pictured ??= [..."RZNQC∪∩∈⊂⊃ϵℓUBDEKMWVXSHAceltf"].map(ch => ({ ch, shapes: FONTS.map(f => shape(f, ch)) }));
  const own = sample((x, y) => alpha[y * w + x], w, h);
  const ranked = pictured.map(p => ({ ch: p.ch, score: likeness(own, p.shapes) })).sort((a, b) => b.score - a.score);
  const [first, second] = ranked;
  if (first.score < 0.86) return null;
  if (HOLLOW[first.ch]) return holes(alpha, w, h) > HOLLOW[first.ch][1] && first.score > second.score + 0.02 ? { ch: HOLLOW[first.ch][0], score: first.score } : null;
  // a plain U with even stroke width is the union sign; serifs would make it the letter, and so would the height of one
  const rival = tall && /[∪∩]/.test(first.ch) ? ranked.find(r => /[∪∩∈⊂⊃]/.test(r.ch) && r !== first) : second;
  return /[∪∩∈⊂⊃ϵℓ]/.test(first.ch) && (first.score > rival.score + 0.02) ? first : null;
}
