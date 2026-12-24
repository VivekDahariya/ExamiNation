/*
 * PDF page -> positioned evidence.
 *
 * pdf.js exposes the drawing program of a page. This module replays it and
 * records where every character, stroke and image lands, in points with the
 * origin at the top left. Nothing is interpreted here.
 */
import { notesOn } from "./notes.js";
import { imageSize } from "./drawRegion.js";
import { decodePrivate } from "./symbols.js";

const mul = (m, n) => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
];
const at = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

function boxOf(points) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of points) {
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  return { x0, y0, x1, y1 };
}
const intersect = (a, b) => ({
  x0: Math.max(a.x0, b.x0), y0: Math.max(a.y0, b.y0),
  x1: Math.min(a.x1, b.x1), y1: Math.min(a.y1, b.y1),
});

/** Path buffers are [op, ...coords]: 0 move, 1 line, 2 cubic, 3 quadratic, 4 close. */
function subpaths(data, m) {
  const out = [];
  let cur = null;
  for (let i = 0; i < data.length;) {
    const op = data[i++];
    const n = op === 2 ? 3 : op === 3 ? 2 : op === 4 ? 0 : 1;
    if (op === 0 || !cur) out.push(cur = { pts: [], curved: false });
    if (op === 2 || op === 3) cur.curved = true;
    for (let k = 0; k < n; k++, i += 2) cur.pts.push(at(m, data[i], data[i + 1]));
  }
  return out.filter(s => s.pts.length > 1);
}

function decode(glyph, fontName) {
  // a raised "o" of Spanish numbers is used as a degree sign
  const ch = glyph.unicode === "º" && !/symbol/i.test(fontName) ? "°" : glyph.unicode ?? "";
  // the same code in a font of signs stands for something else
  if (ch === "º") return decodePrivate(0xba, "Symbol");
  // the arrow of a font made for vectors stands over its letter
  if (ch === "→" && /_Vector\b/i.test(fontName)) return "\u20d7";
  // the Symbol font draws the two forms of phi under each other's names
  if (/^[φϕ]$/.test(ch) && /^symbol/i.test(fontName)) return ch === "φ" ? "ϕ" : "φ";
  const code = ch.codePointAt(0);
  if (code >= 0xf000 && code <= 0xf0ff) return decodePrivate(code - 0xf000, fontName);
  if (/^mt-?extra/i.test(fontName) && code >= 0x20 && code < 0xff && decodePrivate(code, fontName)) return decodePrivate(code, fontName);
  if (code === 0xe020 && /^katex/i.test(fontName)) return "\u0338";
  if (/msbm|_AMS|euclid ?math ?two/i.test(fontName) && /[RZNQC]/.test(ch)) return decodePrivate(code, fontName);
  if (!ch || (code >= 0xe000 && code <= 0xf8ff) || code < 0x20 || code === 0xfffd) return null;
  return ch;
}

/** Letters such as U+1D446 carry their own style; reduce them to a plain letter plus flags. */
function plainLetter(ch) {
  const code = ch?.codePointAt(0) ?? 0;
  if (code === 0x210e) return { ch: "h", it: true };
  if (code < 0x1d400 || code > 0x1d7ff) return null;
  const upright = code <= 0x1d433 || code >= 0x1d7ce;
  const bold = upright || (code >= 0x1d468 && code <= 0x1d49b);
  // compatibility mapping would merge the two printed forms of phi, epsilon, theta, kappa, rho and pi
  const variant = code >= 0x1d6a8 && code <= 0x1d7cb ? { 52: "ϵ", 53: "ϑ", 54: "ϰ", 55: "ϕ", 56: "ϱ", 57: "ϖ" }[((code - 0x1d6a8) % 58)] : null;
  return { ch: variant ?? ch.normalize("NFKC"), it: !upright, bd: bold };
}

/** Small raised or lowered letters with a code of their own ("²", "₂") are ordinary letters, printed small. */
function smallLetter(ch) {
  const code = ch?.codePointAt(0) ?? 0;
  const up = code === 0xb2 || code === 0xb3 || code === 0xb9 || (code >= 0x2070 && code <= 0x207f) || (code >= 0x1d2c && code <= 0x1d61), down = (code >= 0x2080 && code <= 0x209c) || (code >= 0x1d62 && code <= 0x1d6a);
  return up || down ? { ch: ch.normalize("NFKC"), up } : null;
}

/** Usual width of a letter as a share of the size of its font. */
const WIDTHS = { a: 0.52, b: 0.54, c: 0.48, d: 0.54, e: 0.51, h: 0.54, i: 0.25, l: 0.25, m: 0.83, n: 0.54, o: 0.54, r: 0.34, s: 0.47, t: 0.31, u: 0.54, 0: 0.54, 1: 0.54, 2: 0.54, 3: 0.54, 4: 0.54, 5: 0.54, 6: 0.54, 7: 0.54, 8: 0.54, 9: 0.54 };
/** Fonts made of drawings state their size in units of their own. The width of the letters tells the real size. */
function sizeDrawnFonts(glyphs, drawn) {
  const all = new Map();
  for (const g of glyphs) if (drawn.has(g.face) && g.ch in WIDTHS && g.x1 > g.x0) all.set(g.face, [...(all.get(g.face) ?? []), (g.x1 - g.x0) / WIDTHS[g.ch] / g.s]);
  const middle = list => list.sort((a, b) => a - b)[list.length >> 1];
  // narrow and wide designs differ a little from the usual; only a clearly different unit is corrected
  const scale = new Map([...all].map(([face, list]) => [face, middle(list)]).map(([face, k]) => [face, k > 0.7 && k < 1.4 ? 1 : k])), rest = [...scale.values()].sort((a, b) => a - b), usual = rest[rest.length >> 1];
  for (const g of glyphs) if (drawn.has(g.face)) g.s *= scale.get(g.face) ?? usual ?? 1;
}

/** Ink this thin is a mark behind the page, never a part of a question. */
const FAINT = 0.2;
const isWhite = colour => typeof colour === "string" && /^#f[a-f0-9]f[a-f0-9]f[a-f0-9]$/i.test(colour);

export async function readPage(page, OPS) {
  const [vx0, vy0, vx1, vy1] = page.view;
  const width = vx1 - vx0, height = vy1 - vy0;
  const list = await page.getOperatorList(), notes = await notesOn(page);
  let inNote = false;

  let s = {
    ctm: [1, 0, 0, -1, -vx0, vy1], clip: { x0: 0, y0: 0, x1: width, y1: height },
    fill: "#000000", stroke: "#000000", line: 1, clear: 1, clearLine: 1, group: 1,
    font: null, size: 0, cs: 0, ws: 0, hs: 1, rise: 0, mode: 0, leading: 0,
  };
  const stack = [], fresh = s;
  let tm = [1, 0, 0, 1, 0, 0], tlm = tm, pendingClip = false, pathId = 0;
  const glyphs = [], light = [], art = [], images = [], ink = [], drawn = new Set(), faint = { path: new Set(), text: new Set(), images: [] };
  images.total = 0;
  // every text and path operation is counted, so that a drawing can later leave some of them out
  const count = { text: 0, path: 0 };
  let current = null;
  const mark = b => { if (current.box) current.box = { x0: Math.min(current.box.x0, b.x0), y0: Math.min(current.box.y0, b.y0), x1: Math.max(current.box.x1, b.x1), y1: Math.max(current.box.y1, b.y1) }; else { current.box = { x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1 }; ink.push(current); } };
  const moveLine = (x, y) => { tm = tlm = mul(tlm, [1, 0, 0, 1, x, y]); };
  const getFont = id => { try { return page.commonObjs.get(id); } catch { return null; } };

  function showText(items) {
    const font = s.font;
    const unit = font?.fontMatrix?.[0] ?? 0.001;
    const name = (font?.name ?? "").replace(/^[A-Z]{6}\+/, "");
    const m = mul(mul(s.ctm, tm), [s.hs, 0, 0, 1, 0, s.rise]);
    const scale = Math.hypot(m[2], m[3]);
    let x = 0;
    if (font?.isType3Font) drawn.add(font.loadedName);
    // fully transparent letters stand under a drawing of the same letters and are kept
    if (s.clear * s.group < FAINT && s.clear * s.group > 0) { const [px, py] = at(m, 0, 0); faint.text.add(current.n); mark({ x0: px, x1: px, y0: py, y1: py }); items.forEach(g => { if (typeof g === "number") x -= (g * s.size) / 1000; else if (g) x += g.width * unit * s.size + s.cs + (g.isSpace ? s.ws : 0); }); tm = mul(tm, [1, 0, 0, 1, x * s.hs, 0]); return; }
    for (const g of items) {
      if (typeof g === "number") { x -= (g * s.size) / 1000; continue; }
      if (!g) continue;
      const w = g.width * unit * s.size;
      if (s.mode !== 3 && s.mode !== 7 && isWhite(s.fill)) {
        const [px, py] = at(m, x, 0), [qx] = at(m, x + w, 0);
        light.push({ face: font?.loadedName ?? null, ch: decode(g, name), space: g.isSpace, x0: Math.min(px, qx), x1: Math.max(px, qx), y: py, s: Math.abs(s.size) * scale });
      }
      if (s.mode !== 3 && s.mode !== 7 && !isWhite(s.fill)) {
        const [px, py] = at(m, x, 0), [qx, qy] = at(m, x + w, 0);
        if (!g.isSpace) mark({ x0: Math.min(px, qx), x1: Math.max(px, qx), y0: py - Math.abs(s.size) * scale * 0.7, y1: py + Math.abs(s.size) * scale * 0.2 });
        const raw = decode(g, name), small = smallLetter(raw), styled = small ?? plainLetter(raw);
        glyphs.push({
          op: current.n,
          i: glyphs.length, ch: styled?.ch ?? raw, space: raw === " " || raw === "\u00a0",
          x0: Math.min(px, qx), x1: Math.max(px, qx), y: py, s: Math.abs(s.size) * scale,
          tilted: Math.abs(qy - py) > 0.05 * Math.abs(qx - px) + 0.01,
          it: styled?.it ?? (Boolean(font?.italic) || /ital|obli|CMMI/i.test(name)),
          code: g.originalCharCode, glyph: g.fontChar, face: font?.loadedName ?? null,
          bd: styled?.bd ?? (Boolean(font?.bold) || /bold|CMBX/i.test(name)), font: name,
        });
        // a sign stretched to any length and cut to its frame: the frame tells its real size
        const wide = Math.hypot(m[0], m[1]) / scale, own = glyphs.at(-1);
        if (wide > 10) { own.x0 = Math.max(own.x0, s.clip.x0); own.x1 = Math.max(own.x0, Math.min(own.x1, s.clip.x1)); own.cut = true; }
        else if (wide < 0.1 && wide > 0) {
          own.s *= wide; own.y = (s.clip.y0 + s.clip.y1) / 2 + own.s * 0.25; own.cut = true;
          own.top = (own.y - s.clip.y0) / own.s; own.bottom = (s.clip.y1 - own.y) / own.s;
        }
        if (small) { const g = glyphs.at(-1); g.y += g.s * (small.up ? -0.33 : 0.15); g.s *= 0.65; }
      }
      x += w + s.cs + (g.isSpace ? s.ws : 0);
    }
    tm = mul(tm, [1, 0, 0, 1, x * s.hs, 0]);
  }

  function addPath(op, data) {
    const clipping = pendingClip;
    pendingClip = false;
    if (!data || typeof data[Symbol.iterator] !== "function") return;
    const subs = subpaths(data, s.ctm);
    if (!subs.length) return;
    if (clipping) s.clip = intersect(s.clip, boxOf(subs.flatMap(p => p.pts)));
    if (op === OPS.endPath) return;
    const stroked = op === OPS.stroke || op === OPS.closeStroke;
    if (isWhite(stroked ? s.stroke : s.fill)) return;
    const half = stroked ? Math.max(0.1, (s.line * Math.hypot(s.ctm[0], s.ctm[1])) / 2) : 0;
    const thin = (stroked ? s.clearLine : s.clear) * s.group < FAINT;
    if (thin) faint.path.add(current.n); else pathId++;
    for (const sub of subs) {
      const b = boxOf(sub.pts);
      const c = intersect(
        { x0: b.x0 - half, y0: b.y0 - half, x1: b.x1 + half, y1: b.y1 + half },
        { x0: s.clip.x0 - half, y0: s.clip.y0 - half, x1: s.clip.x1 + half, y1: s.clip.y1 + half });
      if (c.x1 < c.x0 || c.y1 < c.y0) continue;
      if (!clipping) mark(c);
      if (thin) continue;
      art.push({ ...c, pts: sub.pts, curved: sub.curved, path: pathId, stroked, op: current.n });
    }
  }

  function addImage(size) {
    const n = images.total++;
    const corners = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([x, y]) => at(s.ctm, x, y));
    const b = intersect(boxOf(corners), s.clip);
    if (b.x1 - b.x0 > 0.5 && b.y1 - b.y0 > 0.5) (s.clear * s.group < FAINT ? faint.images : images).push({ ...b, n, size });
  }

  for (let i = 0; i < list.fnArray.length; i++) {
    const a = list.argsArray[i];
    switch (list.fnArray[i]) {
      case OPS.save: stack.push(s); s = { ...s }; break;
      case OPS.restore: case OPS.paintFormXObjectEnd: if (stack.length) s = stack.pop(); break;
      case OPS.transform: s.ctm = mul(s.ctm, a); break;
      case OPS.paintFormXObjectBegin: stack.push(s); s = { ...s }; if (a[0]) s.ctm = mul(s.ctm, a[0]); break;
      // text added on top of a page has a place of its own
      case OPS.beginAnnotation: inNote = notes.has(a[0]); stack.push(s); s = { ...fresh, ctm: mul(mul(fresh.ctm, a[2] ?? [1, 0, 0, 1, 0, 0]), a[3] ?? [1, 0, 0, 1, 0, 0]) }; break;
      case OPS.endAnnotation: inNote = false; if (stack.length) s = stack.pop(); break;
      case OPS.setFillRGBColor: s.fill = a[0]; break;
      case OPS.setStrokeRGBColor: s.stroke = a[0]; break;
      case OPS.setLineWidth: s.line = a[0]; break;
      case OPS.setGState: for (const [key, value] of a[0] ?? []) if (key === "ca") s.clear = value; else if (key === "CA") s.clearLine = value; break;
      case OPS.beginGroup: stack.push(s); s = { ...s, group: s.group * s.clear, clear: 1, clearLine: 1 }; break;
      case OPS.endGroup: if (stack.length) s = stack.pop(); break;
      case OPS.clip: case OPS.eoClip: pendingClip = true; break;
      case OPS.constructPath: current = { kind: "path", n: count.path++, check: a[2] ? Array.from(a[2]).join() : "", box: null }; if (!inNote) addPath(a[0], a[1]?.[0]); break;
      case OPS.beginText: tm = tlm = [1, 0, 0, 1, 0, 0]; break;
      case OPS.setFont: s.font = getFont(a[0]); s.size = a[1]; break;
      case OPS.setTextMatrix: tm = tlm = Array.from(a.length === 6 ? a : a[0]); break;
      case OPS.moveText: moveLine(a[0], a[1]); break;
      case OPS.setLeadingMoveText: s.leading = a[1]; moveLine(a[0], a[1]); break;
      case OPS.setLeading: s.leading = -a[0]; break;
      case OPS.nextLine: moveLine(0, s.leading); break;
      case OPS.setCharSpacing: s.cs = a[0]; break;
      case OPS.setWordSpacing: s.ws = a[0]; break;
      case OPS.setHScale: s.hs = a[0] / 100; break;
      case OPS.setTextRise: s.rise = a[0]; break;
      case OPS.setTextRenderingMode: s.mode = a[0]; break;
      case OPS.showText: current = { kind: "text", n: count.text++, check: a[0].length, box: null }; if (!inNote) showText(a[0]); break;
      case OPS.paintImageXObject: case OPS.paintImageMaskXObject: if (inNote) images.total++; else addImage(imageSize(a)); break;
      default: break;
    }
  }
  sizeDrawnFonts(glyphs, drawn);
  sizeDrawnFonts(light, drawn);
  return { number: page.pageNumber, width, height, glyphs, light, art, images, ink, faint };
}
