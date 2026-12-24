/*
 * Some publishers paste symbols such as a double-struck R or a union sign as
 * tiny pictures. Each picture is drawn on its own, separated into shapes and
 * compared with reference fonts. Only confident matches become characters;
 * otherwise the picture stays and its question is shown as printed.
 */
import { bestMatch } from "./auditGlyphs.js";
import { drawRegion } from "./drawRegion.js";

const SCALE = 8;
const CAP = { "∪": 0.6, "∩": 0.6, "∈": 0.55, "⊂": 0.55, "⊃": 0.55, "ϵ": 0.43, "ℓ": 0.71 };

function components(data, w, h) {
  const label = new Int32Array(w * h), out = [], stack = [];
  for (let i = 0; i < w * h; i++) {
    if (label[i] || data[i * 4] > 140) continue;
    const c = { x0: w, y0: h, x1: 0, y1: 0, size: 0, pixels: [] };
    stack.push(i); label[i] = out.length + 1;
    while (stack.length) {
      const p = stack.pop(), x = p % w, y = (p / w) | 0;
      c.size++; c.pixels.push(p);
      if (x < c.x0) c.x0 = x;
      if (x > c.x1) c.x1 = x;
      if (y < c.y0) c.y0 = y;
      if (y > c.y1) c.y1 = y;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const X = x + dx, Y = y + dy, q = Y * w + X;
        if (X >= 0 && Y >= 0 && X < w && Y < h && !label[q] && data[q * 4] <= 140) { label[q] = out.length + 1; stack.push(q); }
      }
    }
    out.push(c);
  }
  return out;
}

/** The small arrow of a vector: a thin shaft that meets its head in the middle. */
function isSmallArrow(c, w, em) {
  const cw = c.x1 - c.x0 + 1, ch = c.y1 - c.y0 + 1;
  if (cw < em * 0.22 || cw > em * 0.6 || ch < em * 0.06 || ch > em * 0.2 || cw < ch * 2) return false;
  const rows = side => { const y = c.pixels.filter(p => side((p % w) - c.x0)).map(p => ((p / w) | 0) - c.y0); return [Math.min(...y), Math.max(...y)]; };
  const [a, b] = rows(x => x < cw * 0.45), [top, bottom] = rows(x => x > cw * 0.55);
  return bottom - top >= ch - 2 && b - a < ch * 0.5 && Math.abs((a + b) / 2 - (ch - 1) / 2) < ch * 0.2;
}

/** The ring of a degree sign: as wide as high, with an even line around an empty middle. */
function isRing(c, w, em) {
  const cw = c.x1 - c.x0 + 1, ch = c.y1 - c.y0 + 1, r = (cw + ch) / 4;
  if (cw < em * 0.12 || cw > em * 0.4 || Math.abs(cw - ch) > cw * 0.12) return false;
  return c.pixels.every(p => Math.hypot((p % w) - c.x0 - (cw - 1) / 2, ((p / w) | 0) - c.y0 - (ch - 1) / 2) > r * 0.6) && c.size > r * 5;
}

export async function readSymbolPictures(doc, OPS, pages, body, skip) {
  let read = 0, left = 0;
  for (const page of pages) {
    const small = page.images.filter(b => !skip(page, b) && b.y1 - b.y0 < body * 2.3 && b.y1 - b.y0 > body * 0.4 && page.glyphs.some(g => !g.space && g.x1 > b.x0 - body && g.x0 < b.x1 + body && Math.abs(g.y - body * 0.3 - (b.y0 + b.y1) / 2) < body));
    if (!small.length) continue;
    const pdfPage = await doc.getPage(page.number);
    for (const b of small) {
      const canvas = await drawRegion(pdfPage, OPS, b, SCALE, { skipText: () => true, skipImage: (n, size) => n !== b.n || size !== b.size });
      const w = canvas.width, h = canvas.height, data = canvas.getContext("2d").getImageData(0, 0, w, h).data;
      // the lines of the page itself are in the drawing too; they are known already
      const line = c => page.art.some(a => Math.min(a.x1 - a.x0, a.y1 - a.y0) < 1.5 && b.x0 + c.x0 / SCALE > a.x0 - 1 && b.x0 + (c.x1 + 1) / SCALE < a.x1 + 1 && b.y0 + c.y0 / SCALE > a.y0 - 1 && b.y0 + (c.y1 + 1) / SCALE < a.y1 + 1);
      const all = components(data, w, h).filter(c => c.size > 12), parts = all.filter(c => !line(c));
      const found = parts.map(c => {
        const cw = c.x1 - c.x0 + 1, ch = c.y1 - c.y0 + 1;
        const box = { x0: b.x0 + c.x0 / SCALE, x1: b.x0 + (c.x1 + 1) / SCALE, y0: b.y0 + c.y0 / SCALE, y1: b.y0 + (c.y1 + 1) / SCALE };
        const sign = { i: -1, space: false, x0: box.x0, x1: box.x1, tilted: false, it: false, bd: false, font: "picture" };
        if (isSmallArrow(c, w, body * SCALE)) return { ...sign, ch: "→", y: (box.y0 + box.y1) / 2 + body * 0.25, s: body };
        if (isRing(c, w, body * SCALE)) {
          // a raised ring stands behind a letter of its line
          const mate = page.glyphs.filter(g => !g.space && /[\p{L}\p{N})]/u.test(g.ch ?? "") && box.x0 - g.x1 > -g.s * 0.1 && box.x0 - g.x1 < g.s * 0.5 && g.y - box.y1 > g.s * 0.25 && g.y - box.y1 < g.s * 0.8).sort((p, q) => q.x1 - p.x1)[0];
          return mate ? { ...sign, ch: "°", y: mate.y, s: mate.s } : null;
        }
        // thin shapes go back to being strokes: fraction bars, roots' lines, arrows over letters
        if (cw > ch * 3 && cw > body * SCALE * 0.35 && ch < body * SCALE * 0.5) {
          const pts = c.pixels.filter((_, i) => i % 3 === 0).map(p => [b.x0 + (p % w) / SCALE, b.y0 + ((p / w) | 0) / SCALE]);
          return { stroke: { ...box, pts, curved: false, path: -1, stroked: false } };
        }
        if (cw < body * SCALE * 0.22 && ch < body * SCALE * 0.22 && cw < ch * 1.6 && ch < cw * 1.6 && c.size > cw * ch * 0.65) return { ...sign, ch: ".", y: box.y1, s: body };
        if (ch < body * SCALE * 0.3 || ch > body * SCALE * 1.2) return null;
        const alpha = new Uint8Array(cw * ch);
        for (const p of c.pixels) alpha[((p / w | 0) - c.y0) * cw + (p % w) - c.x0] = 255;
        const match = bestMatch(alpha, cw, ch, ch > body * SCALE * 0.85);
        if (!match) return null;
        return { ...sign, ch: match.ch, y: box.y1, s: Math.max(body * 0.9, Math.min(body * 1.15, ch / SCALE / (CAP[match.ch] ?? 0.68))) };
      });
      if (!all.length || found.some(f => !f)) { left++; continue; }
      page.art.push(...found.filter(f => f.stroke).map(f => f.stroke));
      page.glyphs.push(...found.filter(f => !f.stroke)); page.images = page.images.filter(i => i !== b); read += found.length;
    }
  }
  return { read, left };
}
