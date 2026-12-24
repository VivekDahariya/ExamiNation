/*
 * Pages without text: photographs, scans, or letters turned into drawings.
 *
 * The page is drawn, its letters are recognised on this device, and the result is
 * written down in the same form as the text of an ordinary page. It is only used to
 * find where questions start and end and what kind they are. What the test shows
 * of such a page is always the original picture, never the recognised letters.
 */
import { createWorker, OEM } from "tesseract.js";
import workerPath from "tesseract.js/dist/worker.min.js?url";
import corePath from "tesseract.js-core/tesseract-core-simd-lstm.wasm.js?url";
import { OPS } from "pdfjs-dist";
import { drawRegion } from "./drawRegion.js";
import { bendOf, straightened } from "./straighten.js";
import { agreedDividers, asGlyphs, columnsOf, framedPages, inkBoxes, linesOf, misreadAnswer, missedLines, withDividers, withoutRepeats } from "./pictureText.js";

const SCALE = 3;
/** Lighter ink than this is a watermark, a tinted panel or the shade of the paper. */
const LIGHT = 165;
/** No letter has a straight stroke of this length, in points. */
const RULE = 40;

/** One whole page as it is shown: a photograph is made level, without the marks laid over it. `sheet` remembers how it was bent. */
export async function drawSheet(page, sheet) {
  const [x0, y0, x1, y1] = page.view, draw = marks => drawRegion(page, OPS, { x0: 0, y0: 0, x1: x1 - x0, y1: y1 - y0 }, SCALE, { skipImage: (n, size) => marks?.get(n) === size });
  const pixels = canvas => canvas.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, canvas.width, canvas.height);
  let canvas = await draw(sheet.bend && sheet.marks);
  const W = canvas.width, H = canvas.height;
  if (sheet.bend === undefined) {
    const measure = () => { const dark = darkOf(pixels(canvas).data); return bendOf(dark, inkBoxes(dark, W, H, SCALE), W, H, SCALE); };
    sheet.bend = measure();
    if (sheet.bend && sheet.marks.size) { canvas.width = canvas.height = 0; canvas = await draw(sheet.marks); sheet.bend = measure() ?? sheet.bend; }
  }
  if (sheet.bend) canvas.getContext("2d").putImageData(new ImageData(straightened(pixels(canvas).data, W, H, SCALE, sheet.bend), W, H), 0, 0);
  return canvas;
}

const greyOf = (d, k) => d[k] * 0.3 + d[k + 1] * 0.59 + d[k + 2] * 0.11;
const darkOf = d => { const dark = new Uint8Array(d.length / 4); for (let i = 0; i < dark.length; i++) dark[i] = greyOf(d, i * 4) > LIGHT ? 0 : 1; return dark; };

async function drawInk(page, sheet) {
  const canvas = await drawSheet(page, sheet);
  const pen = canvas.getContext("2d", { willReadFrequently: true }), image = pen.getImageData(0, 0, canvas.width, canvas.height), d = image.data;
  const dark = darkOf(d);
  for (let i = 0; i < dark.length; i++) {
    const k = i * 4, grey = greyOf(d, k);
    d[k] = d[k + 1] = d[k + 2] = dark[i] ? grey : 255;
  }
  // rules, frames and table lines are no letters, and a line of text close to one would be missed
  const rules = [];
  for (const [length, step, lines, next] of [[canvas.width, 1, canvas.height, canvas.width], [canvas.height, canvas.width, canvas.width, 1]]) {
    const rule = new Uint8Array(dark.length);
    rules.push(rule);
    for (let l = 0; l < lines; l++) for (let i = 0, from = 0; i <= length; i++) {
      if (i < length && dark[l * next + i * step]) continue;
      if (i - from > RULE * SCALE) for (let k = from; k < i; k++) { const at = l * next + k * step; rule[at] = 1; d[at * 4] = d[at * 4 + 1] = d[at * 4 + 2] = 255; }
      from = i + 1;
    }
  }
  pen.putImageData(image, 0, 0);
  return { canvas, dark, rules };
}

/** Recognises one part of a drawn page. The part is copied with a white margin, because letters at an edge are read badly. */
async function recognise(worker, canvas, area, mode) {
  const left = Math.max(0, Math.floor(area.x0)), top = Math.max(0, Math.floor(area.y0)), width = Math.min(canvas.width, Math.ceil(area.x1)) - left, height = Math.min(canvas.height, Math.ceil(area.y1)) - top, margin = 6 * SCALE;
  if (width < 20 || height < 12) return [];
  const part = document.createElement("canvas");
  part.width = width + margin * 2; part.height = height + margin * 2;
  const pen = part.getContext("2d");
  pen.fillStyle = "#fff"; pen.fillRect(0, 0, part.width, part.height);
  pen.drawImage(canvas, left, top, width, height, margin, margin, width, height);
  await worker.setParameters({ tessedit_pageseg_mode: mode });
  const { data } = await worker.recognize(part, {}, { blocks: true, text: false });
  part.width = part.height = 0;
  const place = b => ({ x0: (b.x0 + left - margin) / SCALE, x1: (b.x1 + left - margin) / SCALE, y0: (b.y0 + top - margin) / SCALE, y1: (b.y1 + top - margin) / SCALE });
  return (data.blocks ?? []).flatMap(block => block.paragraphs.flatMap(p => p.lines.flatMap(line => line.words.map(w => ({ text: w.text, sure: w.confidence, ...place(w.bbox), letters: w.symbols.map(s => ({ ch: s.text, ...place(s.bbox) })) })))))
    // two letters as wide as half a line of print are a piece that was not read
    .filter(w => !/[\p{L}\p{N}()]/u.test(w.text) || w.x1 - w.x0 < (w.text.length * 1.3 + 0.4) * (w.y1 - w.y0));
}
const apart = (a, b, by) => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) <= by || Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) <= by;
const inPixels = b => ({ x0: b.x0 * SCALE, x1: b.x1 * SCALE, y0: b.y0 * SCALE, y1: b.y1 * SCALE });

async function readOne(worker, page, sheet) {
  const { canvas, dark, rules } = await drawInk(page, sheet), W = canvas.width, H = canvas.height;
  const bands = columnsOf(dark, W, H, SCALE, sheet.bend?.fold), words = [];
  // a rule across the page and a line between the columns can touch, but they are two things
  const boxes = [dark.map((v, i) => (v && !rules[0][i] && !rules[1][i] ? 1 : 0)), ...rules].flatMap(ink => inkBoxes(ink, W, H, SCALE));
  // a title between the columns fills its part completely
  for (const b of bands) { const room = b.y1 - b.y0 < 40 * SCALE ? 5 * SCALE : 0; words.push(...(await recognise(worker, canvas, { ...b, y0: b.y0 - room, y1: b.y1 + room }, "6")).filter(w => words.every(o => apart(o, w, 1)))); }
  // a line of letters that was passed over is read on its own
  for (const b of bands) for (const s of missedLines(boxes, words, { x0: b.x0 / SCALE, x1: b.x1 / SCALE, y0: b.y0 / SCALE, y1: b.y1 / SCALE })) {
    const area = inPixels({ x0: s.x0 - 1, x1: s.x1 + 1, y0: s.y0 - 4, y1: s.y1 + 4 }), on = w => (w.y0 + w.y1) / 2 > s.y0 && (w.y0 + w.y1) / 2 < s.y1;
    let more = [];
    for (const mode of ["6", "7", "11"]) {
      more = (await recognise(worker, canvas, area, mode)).filter(on);
      if (more.reduce((n, w) => n + w.text.length, 0) >= s.n * 0.5) break;
    }
    words.push(...more.filter(w => words.every(o => apart(o, w, 1))));
  }
  canvas.width = canvas.height = 0;
  const dividers = bands.flatMap(({ divider: d }) => (d ? [{ x0: d.x0 / SCALE, x1: d.x1 / SCALE, y0: d.y0 / SCALE, y1: d.y1 / SCALE, n: 0 }] : []));
  return { words, boxes, dividers, photo: Boolean(sheet.bend) };
}

/** Looks once more at a part of a page, in other ways, only for the line that gives an answer away. */
async function findAnswerLine(worker, page, sheet, areas) {
  const { canvas } = await drawInk(page, sheet), found = [];
  for (const a of areas) for (const mode of ["11", "4", "3"]) {
    const lines = linesOf(await recognise(worker, canvas, inPixels(a), mode)).map(l => l.words.sort((x, y) => x.x0 - y.x0)).filter(l => misreadAnswer(l.map(w => w.text).join(" ")));
    if (lines.length) { found.push(...lines.sort((x, y) => x[0].y0 - y[0].y0)[0]); break; }
  }
  canvas.width = canvas.height = 0;
  return found;
}

/** Logos, banners and watermarks that lie on top of the picture of a page. The picture itself is never one of them. */
function laidOver(page, repeated) {
  const size = b => (b.x1 - b.x0) * (b.y1 - b.y0), own = page.images.filter(b => !repeated.has(b.n));
  return new Map(own.some(b => size(b) > page.width * page.height * 0.4) ? page.images.filter(b => repeated.has(b.n)).map(b => [b.n, b.size]) : []);
}

/** Replaces the evidence of the given pages by what can be read from their pictures. */
export async function readPictures(doc, pages, numbers, repeated, onProgress) {
  const sheets = new Map(numbers.map(n => [n, { marks: laidOver(pages[n - 1], repeated.get(n)) }]));
  const base = new URL(import.meta.env.BASE_URL, location.href).href, results = new Map(), team = [];
  const size = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1, numbers.length));
  const close = () => Promise.all(team.splice(0).map(w => w.terminate()));
  const share = async (list, work) => { const queue = [...list]; await Promise.all(team.map(async worker => { while (queue.length) await work(worker, queue.shift()); })); };
  // a few lines, such as the title, can be real text; those need no reading
  const typed = new Map(numbers.map(n => [n, pages[n - 1].glyphs])), over = (w, g) => g.x1 > w.x0 && g.x0 < w.x1 && g.y > w.y0 && g.y - g.s * 0.7 < w.y1;
  const publish = () => {
    // photographs of pages differ from each other, so every page is taken by itself
    const photos = numbers.some(n => results.get(n).photo), all = numbers.map(n => ({ ...results.get(n), width: pages[n - 1].width, height: pages[n - 1].height })), read = photos ? framedPages(all) : all;
    const dividers = photos ? read.map(r => r.dividers) : agreedDividers(read);
    const found = withoutRepeats(numbers.map((n, i) => ({ n, width: pages[n - 1].width, height: pages[n - 1].height, boxes: withDividers(read[i].boxes, dividers[i]), words: read[i].words })))
      .map(p => ({ ...p, words: p.words.filter(w => !typed.get(p.n).some(g => !g.space && over(w, g))) }));
    for (const { n, glyphs, art, patches } of asGlyphs(found)) Object.assign(pages[n - 1], { pictured: true, glyphs: [...typed.get(n), ...glyphs].map((g, i) => ({ ...g, i })), art, patches, lead: read[numbers.indexOf(n)].lead, light: [], images: Object.assign([], { total: 0 }), ink: [] });
  };
  try {
    await Promise.all(Array.from({ length: size }, async () => {
      const worker = await createWorker("eng", OEM.LSTM_ONLY, { workerPath: new URL(workerPath, base).href, corePath: new URL(corePath, base).href, langPath: `${base}tesseract`, workerBlobURL: false, cacheMethod: "none" });
      team.push(worker);
      await worker.setParameters({ user_defined_dpi: String(72 * SCALE) });
    }));
    await share(numbers, async (worker, n) => { results.set(n, await readOne(worker, await doc.getPage(n), sheets.get(n))); onProgress(results.size / numbers.length); });
    // nobody photographs one page of a paper: a single uneven page has a drawing or a table that looks like it
    const uneven = numbers.filter(n => sheets.get(n).bend);
    if (uneven.length && uneven.length < numbers.length * 0.3) await share(uneven, async (worker, n) => { sheets.get(n).bend = null; results.set(n, await readOne(worker, await doc.getPage(n), sheets.get(n))); });
    publish();
  } catch (e) { await close(); throw e; }
  return {
    sheets, close,
    /** Returns true when a line that was missed before was found. */
    async lookAgain(areas) {
      let more = false;
      await share([...new Set(areas.map(a => a.page))], async (worker, n) => {
        const words = await findAnswerLine(worker, await doc.getPage(n), sheets.get(n) ?? { marks: new Map(), bend: null }, areas.filter(a => a.page === n)), own = results.get(n);
        if (!words.length) return;
        more = true;
        own.words = own.words.filter(w => words.every(o => apart(o, w, 0))).concat(words);
      });
      if (more) publish();
      return more;
    },
  };
}
