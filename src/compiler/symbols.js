/*
 * Character knowledge used by the compiler.
 *
 * Nothing here is specific to a paper: it is the Adobe Symbol encoding, which
 * MathType-era PDFs expose as private-use code points, and a map from Unicode
 * to LaTeX.
 */

const SYMBOL_UPPER = {
  0xa1: "ϒ", 0xa2: "′", 0xa3: "≤", 0xa4: "⁄", 0xa5: "∞", 0xa6: "ƒ", 0xab: "↔",
  0xac: "←", 0xad: "↑", 0xae: "→", 0xaf: "↓", 0xb0: "°", 0xb1: "±", 0xb2: "″",
  0xb3: "≥", 0xb4: "×", 0xb5: "∝", 0xb6: "∂", 0xb7: "•", 0xb8: "÷", 0xb9: "≠",
  0xba: "≡", 0xbb: "≈", 0xbc: "…", 0xbe: "⎯", 0xc4: "⊗", 0xc5: "⊕", 0xc6: "∅", 0xc7: "∩",
  0xc8: "∪", 0xc9: "⊃", 0xca: "⊇", 0xcb: "⊄", 0xcc: "⊂", 0xcd: "⊆", 0xce: "∈",
  0xcf: "∉", 0xd0: "∠", 0xd1: "∇", 0xd5: "∏", 0xd6: "√", 0xd7: "⋅", 0xd8: "¬",
  0xd9: "∧", 0xda: "∨", 0xdb: "⇔", 0xdc: "⇐", 0xdd: "⇑", 0xde: "⇒", 0xdf: "⇓",
  0xe1: "⟨", 0xe5: "∑", 0xe6: "⎛", 0xe7: "⎜", 0xe8: "⎝", 0xe9: "⎡", 0xea: "⎢",
  0xeb: "⎣", 0xec: "⎧", 0xed: "⎨", 0xee: "⎩", 0xef: "⎪", 0xf1: "⟩", 0xf2: "∫",
  0xf3: "⌠", 0xf4: "⎮", 0xf5: "⌡", 0xf6: "⎞", 0xf7: "⎟", 0xf8: "⎠", 0xf9: "⎤",
  0xfa: "⎥", 0xfb: "⎦", 0xfc: "⎫", 0xfd: "⎬", 0xfe: "⎭",
};

const SYMBOL_LOWER = {
  0x22: "∀", 0x24: "∃", 0x27: "∋", 0x2a: "∗", 0x2d: "−", 0x40: "≅", 0x5c: "∴",
  0x5e: "⊥", 0x7e: "∼",
};
const SYMBOL_GREEK_UP = "ΑΒΧΔΕΦΓΗΙϑΚΛΜΝΟΠΘΡΣΤΥςΩΞΨΖ";
// the font draws the straight phi in the place of the round one, and the other way round
const SYMBOL_GREEK_LOW = "αβχδεϕγηιφκλμνοπθρστυϖωξψζ";

export function decodeSymbol(code) {
  if (SYMBOL_UPPER[code]) return SYMBOL_UPPER[code];
  if (SYMBOL_LOWER[code]) return SYMBOL_LOWER[code];
  if (code >= 0x41 && code <= 0x5a) return SYMBOL_GREEK_UP[code - 0x41];
  if (code >= 0x61 && code <= 0x7a) return SYMBOL_GREEK_LOW[code - 0x61];
  if (code >= 0x20 && code < 0x7f) return String.fromCharCode(code);
  return null;
}

/*
 * Private-use code points mean whatever their font says they mean. A letter
 * slot in a decorative font is not that letter, so only fonts with a known
 * layout are decoded; everything else stays unreadable and is shown as printed.
 */
const MT_EXTRA = { 0x72: "\u20d7", 0x75: "\u20d6", 0x6c: "ℓ", 0x68: "ℏ", 0x4b: "…", 0x4c: "⋯", 0x6d: "∓", 0x86: "⇀", 0x87: "↽", 0x88: "⎯", 0x55: "⇌" };
const DOUBLE_STRUCK = { R: "ℝ", Z: "ℤ", N: "ℕ", Q: "ℚ", C: "ℂ" };

export function decodePrivate(code, fontName) {
  if (/^(symbol|wp-?symbol)/i.test(fontName)) return decodeSymbol(code);
  if (/^mt-?extra/i.test(fontName)) return MT_EXTRA[code] ?? null;
  if (/euclid ?math ?two|msbm|_AMS|double-?struck|blackboard/i.test(fontName)) return DOUBLE_STRUCK[String.fromCharCode(code)] ?? null;
  if (/^(times|arial|calibri|cambria)/i.test(fontName)) return decodeSymbol(code);
  return null;
}

const greek = Object.fromEntries(
  ("α alpha,β beta,γ gamma,δ delta,ε varepsilon,ϵ epsilon,ζ zeta,η eta,θ theta,ϑ vartheta," +
   "ι iota,κ kappa,λ lambda,μ mu,ν nu,ξ xi,π pi,ϖ varpi,ρ rho,σ sigma,ς varsigma,τ tau,υ upsilon," +
   "φ varphi,ϕ phi,χ chi,ψ psi,ω omega,Γ Gamma,Δ Delta,Θ Theta,Λ Lambda,Ξ Xi,Π Pi,Σ Sigma," +
   "Υ Upsilon,Φ Phi,Ψ Psi,Ω Omega")
    .split(",").map(pair => { const [c, n] = pair.split(" "); return [c, `\\${n}`]; })
);

export const LATEX = {
  ...greek,
  "∆": "\\Delta", "\u2126": "\\Omega", "µ": "\\mu", "ℓ": "\\ell", "ħ": "\\hbar", "ℏ": "\\hbar", "ℛ": "\\mathcal{R}",
  "−": "-", "–": "-", "‐": "-", "×": "\\times", "÷": "\\div", "±": "\\pm", "∓": "\\mp",
  "⋅": "\\cdot", "·": "\\cdot", "∙": "\\cdot", "∗": "*", "•": "\\bullet", "∘": "\\circ", "°": "^{\\circ}",
  "◦": "\\circ", "≤": "\\le", "≥": "\\ge", "⩾": "\\geqslant", "⩽": "\\leqslant", "≠": "\\ne",
  "≈": "\\approx", "≡": "\\equiv", "≅": "\\cong", "∼": "\\sim", "~": "{\\sim}", "≃": "\\simeq", "∝": "\\propto",
  "≪": "\\ll", "≫": "\\gg", "∞": "\\infty", "∈": "\\in", "∉": "\\notin", "∋": "\\ni",
  "⊂": "\\subset", "⊃": "\\supset", "⊆": "\\subseteq", "⊇": "\\supseteq", "⊄": "\\not\\subset",
  "∪": "\\cup", "∩": "\\cap", "∅": "\\emptyset", "∀": "\\;\\forall ", "∃": "\\exists", "¬": "\\neg",
  "∧": "\\wedge", "∨": "\\vee", "⊥": "\\perp", "∥": "\\parallel", "∠": "\\angle", "∇": "\\nabla",
  "∂": "\\partial", "∴": "\\therefore", "∵": "\\because", "→": "\\rightarrow", "⟶": "\\longrightarrow",
  "←": "\\leftarrow", "↔": "\\leftrightarrow", "↑": "\\uparrow", "↓": "\\downarrow",
  "⇒": "\\Rightarrow", "⟹": "\\Longrightarrow", "⇐": "\\Leftarrow", "⇔": "\\Leftrightarrow", "⇌": "\\rightleftharpoons",
  "↦": "\\mapsto", "…": "\\ldots", "⋯": "\\cdots", "′": "'", "″": "''", "∑": "\\sum", "∏": "\\prod",
  "∫": "\\int", "∮": "\\oint", "⟨": "\\langle", "⟩": "\\rangle", "∣": "|", "∖": "\\setminus",
  "⊗": "\\otimes", "⊕": "\\oplus", "⊙": "\\odot", "△": "\\triangle", "⊖": "\\ominus",
  "ℝ": "\\mathbb{R}", "ℤ": "\\mathbb{Z}", "ℕ": "\\mathbb{N}", "ℚ": "\\mathbb{Q}", "ℂ": "\\mathbb{C}",
  "⁄": "/", "℃": "^{\\circ}\\mathrm{C}", "。": ".", "Α": "\\mathrm{A}", "Β": "\\mathrm{B}", "Ε": "\\mathrm{E}",
  "Ζ": "\\mathrm{Z}", "Η": "\\mathrm{H}", "Ι": "\\mathrm{I}", "Κ": "\\mathrm{K}", "Μ": "\\mathrm{M}", "Ν": "\\mathrm{N}",
  "Ο": "\\mathrm{O}", "Ρ": "\\mathrm{P}", "Τ": "\\mathrm{T}", "Χ": "\\mathrm{X}", "∶": ":", "’": "'", "‘": "`", "%": "\\%", "$": "\\$", "#": "\\#", "&": "\\&", "{": "\\{", "}": "\\}", "_": "\\_",
};

export const ACCENTS = {
  "^": "\\hat", "ˆ": "\\hat", "\u0302": "\\hat", "→": "\\vec", "\u20d7": "\\vec", "¯": "\\bar",
  "ˉ": "\\bar", "\u0304": "\\bar", "~": "\\tilde", "˜": "\\tilde", "\u0303": "\\tilde",
  "˙": "\\dot", "\u0307": "\\dot", "¨": "\\ddot",
};

export const FUNCTIONS = new Set(
  "sin cos tan cot sec csc arcsin arccos arctan sinh cosh tanh log ln exp lim max min det gcd".split(" ")
);

/* Pieces from which tall brackets are assembled. */
export const BRACKET_PIECES = {
  "⎛": "(", "⎜": "(", "⎝": "(", "⎞": ")", "⎟": ")", "⎠": ")",
  "⎡": "[", "⎢": "[", "⎣": "[", "⎤": "]", "⎥": "]", "⎦": "]",
  "⎧": "{", "⎨": "{", "⎩": "{", "⎫": "}", "⎬": "}", "⎭": "}", "⎪": "",
};
