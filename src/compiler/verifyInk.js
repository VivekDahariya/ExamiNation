/*
 * Was everything on the page read at all?
 *
 * Every page is drawn once the normal way. All places where the reader found a
 * letter, a line or a picture are painted over. Dark ink that is left was never
 * seen, so the questions printed there are shown as the original picture.
 */
import { notesOn } from "./notes.js";

const SCALE = 1.5;

export async function unseenInk(pdfPage, page) {
  const viewport = pdfPage.getViewport({ scale: SCALE }), canvas = document.createElement("canvas");
  canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
  const pen = canvas.getContext("2d", { willReadFrequently: true });
  pen.fillStyle = "#fff"; pen.fillRect(0, 0, canvas.width, canvas.height);
  await pdfPage.render({ canvas: null, canvasContext: pen, viewport, annotationMode: (await notesOn(pdfPage)).size ? 0 : 1 }).promise;
  pen.setTransform(SCALE, 0, 0, SCALE, 0, 0);
  pen.fillStyle = "#fff";
  const cover = (x0, y0, x1, y1, d) => pen.fillRect(x0 - d, y0 - d, x1 - x0 + 2 * d, y1 - y0 + 2 * d);
  for (const g of [...page.glyphs, ...page.light]) {
    if (g.tilted) { cover(g.x0, g.y, g.x1, g.y, g.s * 1.1); continue; }
    const big = /[()[\]{}|∣∑∏∫∮√\u2320-\u23ff]/.test(g.ch ?? "") || g.ch == null;
    cover(g.x0, g.y - g.s * Math.max(big ? 1.3 : 1, g.top ?? 0), g.x1, g.y + g.s * Math.max(big ? 1.6 : 0.4, g.bottom ?? 0), g.s * 0.3);
  }
  for (const b of [...page.art, ...page.images]) cover(b.x0, b.y0, b.x1, b.y1, 1.5);
  pen.setTransform(1, 0, 0, 1, 0, 0);
  const { data, width, height } = pen.getImageData(0, 0, canvas.width, canvas.height), cells = new Map(), size = 12;
  for (let i = 0; i < width * height; i++) {
    if (data[i * 4] * 0.3 + data[i * 4 + 1] * 0.59 + data[i * 4 + 2] * 0.11 > 130) continue;
    const key = ((i / width / size) | 0) * 10000 + (((i % width) / size) | 0);
    cells.set(key, (cells.get(key) ?? 0) + 1);
  }
  canvas.width = canvas.height = 0;
  return [...cells].filter(([, n]) => n >= 6).map(([key]) => ({ x: ((key % 10000) + 0.5) * size / SCALE, y: (Math.floor(key / 10000) + 0.5) * size / SCALE }));
}
