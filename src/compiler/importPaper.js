/* Browser entry point: a PDF file in, a paper for the test screen out. Runs entirely on the device. */
import * as pdfjs from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { readPage } from "./readPage.js";
import { repairLetters } from "./repairLetters.js";
import { drawRegion } from "./drawRegion.js";
import { readSymbolPictures } from "./readSymbolPictures.js";
import { compilePaper, pagesWithoutText, showOriginal } from "./compilePaper.js";
import { drawSheet, readPictures } from "./readPictures.js";
import { settleTypes } from "./pictureText.js";
import { bodySize, removeFurniture, runs } from "./layout.js";
import { loadMathFonts, verifyFormulas } from "./verifyFormulas.js";
import { unseenInk } from "./verifyInk.js";
import { auditGlyphs, nameGlyphs } from "./auditGlyphs.js";
import { findMainSections, findSubjects, listSections } from "./findSubjects.js";
import { readPaperInfo } from "./paperInfo.js";
import { createQuestion } from "../types/questionSchema.js";

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
/** Tall brackets are separate drawings in the font; only the drawing itself tells how tall. */
function measureBrackets(pages) {
  const pen = document.createElement("canvas").getContext("2d"), known = new Map(), named = new Map(), blank = new Map();
  // Some fonts label a real sign as a space. A "space" that draws ink is not one.
  for (const page of pages) for (const g of page.glyphs) if (!g.space && g.ch && g.code > 255) named.set(`${g.font}|${g.code}`, g.ch);
  for (const page of pages) for (const g of page.glyphs) {
    if (!g.space || !g.face || !g.glyph || g.glyph < "\u2000") continue;
    const key = `${g.face}|${g.glyph}`;
    if (!blank.has(key)) {
      pen.font = `100px "${g.face}"`;
      const size = m => [m.actualBoundingBoxRight + m.actualBoundingBoxLeft, m.actualBoundingBoxAscent + m.actualBoundingBoxDescent];
      const own = document.fonts.check(pen.font) ? size(pen.measureText(g.glyph)) : [0, 0];
      // a glyph the font does not have is borrowed by the browser from its default font
      pen.font = `100px "${g.face}-missing"`;
      const box = size(pen.measureText(g.glyph));
      blank.set(key, own[0] < 3 || own[1] < 3 || (Math.abs(own[0] - box[0]) < 0.5 && Math.abs(own[1] - box[1]) < 0.5));
    }
    if (!blank.get(key)) Object.assign(g, { space: false, ch: named.get(`${g.font}|${g.code}`) ?? null });
  }
  // long arrows are assembled from pieces, and a piece without a name continues the arrow it touches
  const arrow = new Set();
  for (const page of pages) page.glyphs.forEach((g, i) => { const last = page.glyphs[i - 1]; if (g.ch === null && last?.ch === "\u20d7" && last.font === g.font && last.y === g.y && g.x0 < last.x1) arrow.add(`${g.font}|${g.code}`); });
  for (const page of pages) for (const g of page.glyphs) if (g.ch === null && arrow.has(`${g.font}|${g.code}`)) g.ch = "\u20d7";
  for (const page of pages) for (const g of page.glyphs) {
    if (g.cut || !g.face || !g.glyph || !/^[()[\]{}|∣∑∏∫∮]$/.test(g.ch ?? "")) continue;
    const key = `${g.face}|${g.glyph}`;
    if (!known.has(key)) {
      pen.font = `100px "${g.face}"`;
      const m = document.fonts.check(pen.font) ? pen.measureText(g.glyph) : null;
      known.set(key, m && { top: m.actualBoundingBoxAscent / 100, bottom: m.actualBoundingBoxDescent / 100 });
    }
    Object.assign(g, known.get(key));
  }
}

/**
 * Fonts of the same size in points can look very different in height. Letters are compared by how tall they
 * really are, so a font drawn unusually small counts as the size it looks.
 */
function measureLetters(pages) {
  const pen = document.createElement("canvas").getContext("2d"), use = new Map();
  for (const page of pages) for (const g of page.glyphs) if (g.face && !g.space) {
    if (!use.has(g.face)) use.set(g.face, { n: 0, heights: new Map() });
    const f = use.get(g.face);
    if (g.ch === "x" || g.ch === "u" || g.ch === "n" || g.ch === "v") f.heights.set(g.ch, g.glyph);
    f.n += /[a-z]/.test(g.ch ?? "") ? 1 : 0;
  }
  const most = Math.max(...[...use.values()].map(f => f.n), 1), factor = new Map();
  for (const [face, f] of use) {
    if (f.n < most * 0.05 || !f.heights.size) continue;
    pen.font = `100px "${face}"`;
    if (!document.fonts.check(pen.font)) continue;
    const list = [...f.heights.values()].map(t => pen.measureText(t).actualBoundingBoxAscent / 100).sort((a, b) => a - b), high = list[list.length >> 1];
    if (high > 0.2 && high < 0.4) factor.set(face, high / 0.45);
  }
  if (factor.size) for (const page of pages) for (const g of [...page.glyphs, ...page.light]) if (factor.has(g.face)) g.s *= factor.get(g.face);
}

const SCALE = 3, READING_SIZE = 17;

function pictureMaker(doc, pages, sheets) {
  const evidence = new Map(removeFurniture(pages).map(p => [p.number, { ink: p.ink, decoration: p.decoration, marks: new Map(p.watermarks.map(w => [w.n, w.size])) }]));
  // a watermark lies at the same place on most pages
  const place = i => `${i.kind}${[i.box.x0, i.box.y0, i.box.x1, i.box.y1].map(v => Math.round(v / 3))}`, times = new Map();
  for (const { ink } of evidence.values()) for (const k of new Set(ink.map(place))) times.set(k, (times.get(k) ?? 0) + 1);
  const cache = new Map();
  let queue = Promise.resolve(), open = null;
  // one at a time: pages with transparency cannot be drawn twice at the same moment
  return box => {
    const key = JSON.stringify(box);
    if (!cache.has(key)) { queue = queue.then(() => draw(box)); cache.set(key, queue); }
    return cache.get(key);
  };

  /** A part of a page that is itself a picture. */
  async function cut(box, sheet) {
    // the questions of a page follow each other, so the page is drawn once for all of them
    if (open?.page !== box.page) { if (open) open.whole.width = open.whole.height = 0; open = { page: box.page, whole: await drawSheet(await doc.getPage(box.page), sheet) }; }
    const { whole } = open, part = document.createElement("canvas");
    part.width = Math.ceil((box.x1 - box.x0) * SCALE); part.height = Math.ceil((box.y1 - box.y0) * SCALE);
    const pen = part.getContext("2d");
    pen.fillStyle = "#fff"; pen.fillRect(0, 0, part.width, part.height);
    pen.drawImage(whole, -Math.round(box.x0 * SCALE), -Math.round(box.y0 * SCALE));
    return part.toDataURL("image/png");
  }

  async function draw(box) {
    const sheet = sheets.get(box.page);
    if (sheet?.bend) return cut(box, sheet);
    const { ink, marks, decoration } = evidence.get(box.page);
    // ink that belongs to a neighbour, a header or a divider is left out of the picture
    const outside = { text: new Map(), path: new Map() };
    for (const mark of ink) {
      const { kind, n, check, box: b } = mark;
      if (decoration[kind].has(n)) { outside[kind].set(n, check); continue; }
      // single letters share their places by chance
      if (pages.length > 4 && !(kind === "text" && b.x1 - b.x0 < 30) && times.get(place(mark)) > pages.length * 0.4) { outside[kind].set(n, check); continue; }
      const x = (b.x0 + b.x1) / 2, y = (b.y0 + b.y1) / 2;
      if (x < box.x0 || x > box.x1 || y < box.y0 || y > box.y1) outside[kind].set(n, check);
    }
    const canvas = await drawRegion(await doc.getPage(box.page), pdfjs.OPS, box, SCALE, {
      skipText: (n, length) => outside.text.get(n) === length,
      skipPath: (n, bounds) => outside.path.has(n) && outside.path.get(n) === (bounds ? Array.from(bounds).join() : ""),
      skipImage: (n, size) => marks.get(n) === size,
    });
    return canvas.toDataURL("image/png");
  }
}

/** Three subjects with the same number of questions, or as many questions as NEET has, and no number missing. */
function isComplete({ questions, report }) {
  if (report.gaps.length || report.sections.some(s => s.stated && s.stated !== s.found)) return false;
  const count = new Map();
  for (const q of questions) count.set(q.subject, (count.get(q.subject) ?? 0) + 1);
  return questions.length >= 180 || [75, 90].includes(questions.length) || (questions.length >= 45 && count.size >= 3 && new Set(count.values()).size === 1);
}

export async function importPaper(file, { exam, onProgress = () => {} } = {}) {
  const started = performance.now();
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), standardFontDataUrl: `${import.meta.env.BASE_URL}pdfjs/standard_fonts/`, cMapUrl: `${import.meta.env.BASE_URL}pdfjs/cmaps/`, wasmUrl: `${import.meta.env.BASE_URL}pdfjs/wasm/`, verbosity: 0 });
  const doc = await task.promise;
  const pages = [];
  for (let n = 1; n <= doc.numPages; n++) {
    pages.push(await readPage(await doc.getPage(n), pdfjs.OPS));
    onProgress("Reading pages", n / doc.numPages);
  }
  onProgress("Finding questions", 0);
  await loadMathFonts();
  await document.fonts.ready;
  repairLetters(pages);
  nameGlyphs(pages);
  measureBrackets(pages);
  measureLetters(pages);
  const repeated = new Map(removeFurniture(pages).map(p => [p.number, new Set(p.watermarks.map(w => w.n))]));
  const symbols = await readSymbolPictures(doc, pdfjs.OPS, pages, bodySize(pages), (p, b) => repeated.get(p.number).has(b.n));
  const pictures = pagesWithoutText(pages), attempt = () => compilePaper(structuredClone(pages), { exam });
  // a complete paper can be followed by solutions printed as pictures, which nobody has to read
  const whole = pictures.length > 0 && pictures.length < pages.length && isComplete(attempt());
  let sheets = new Map();
  if (pictures.length && !whole) {
    onProgress("Reading pictures of pages", 0);
    const reader = await readPictures(doc, pages, pictures, repeated, p => onProgress("Reading pictures of pages", p));
    sheets = reader.sheets;
    try { const { unclear } = attempt().report; if (unclear.length) await reader.lookAgain(unclear.flatMap(q => q.area)); } finally { await reader.close(); }
  }
  let { questions, report } = compilePaper(pages, { exam });
  if (whole) report.scanned = [];
  // a question whose answer cannot be cut off safely is left out
  if (report.unclear.length) { report.gaps.push(...report.unclear.map(q => q.number)); questions = questions.filter(q => !report.unclear.includes(q)); report.found = questions.length; }
  delete report.unclear;
  if (!questions.length) {
    const error = new Error(report.scanned.length ? "The pages of this PDF are pictures, and the letters on them could not be read." : "No numbered questions were found in this PDF.");
    error.report = report;
    throw error;
  }

  onProgress("Checking letters", 0);
  await document.fonts.ready;
  const words = q => q.area.map(s => runs(pages[s.page - 1].glyphs.filter(g => g.x0 >= s.x0 && g.x0 < s.x1 && g.y >= s.y0 && g.y < s.y1), 1.2).map(r => r.text).join(" ")).join(" ");
  findSubjects(questions, words);
  settleTypes(questions);
  const info = readPaperInfo(pages, questions, file.name);
  if (info.exam === "jee-main") findMainSections(questions);
  report.sections = listSections(questions, report.sections);
  const audit = auditGlyphs(questions.flatMap(q => q.glyphs ?? []));
  for (const q of questions) {
    const wrong = q.mode === "text" && q.glyphs.find(audit.isBad);
    if (wrong) showOriginal(q, `the font does not draw "${wrong.ch}" as "${wrong.ch}"`);
  }
  const drawnPages = [...new Set(questions.filter(q => q.mode === "text").flatMap(q => q.area.map(s => s.page)))], unseen = new Map();
  for (const [i, n] of drawnPages.entries()) { unseen.set(n, await unseenInk(await doc.getPage(n), pages[n - 1])); onProgress("Checking the pages", (i + 1) / drawnPages.length); }
  // ink at the same place in the margin of several pages is a printed badge or a page number
  const spot = p => `${Math.round(p.x)},${Math.round(p.y)}`, spots = new Map();
  for (const list of unseen.values()) for (const p of list) spots.set(spot(p), (spots.get(spot(p)) ?? 0) + 1);
  for (const [n, list] of unseen) unseen.set(n, list.filter(p => !(spots.get(spot(p)) >= 3 && (p.y < pages[n - 1].height * 0.1 || p.y > pages[n - 1].height * 0.9))));
  for (const q of questions) if (q.mode === "text" && q.area.some(s => unseen.get(s.page).some(p => p.x > s.x0 && p.x < s.x1 && p.y > s.y0 && p.y < s.y1))) showOriginal(q, "question check: something printed here could not be read");
  onProgress("Checking formulas", 0);
  const check = await verifyFormulas(questions, p => onProgress("Checking formulas", p));
  for (const q of questions) if (q.fault) showOriginal(q, `formula check: ${q.fault}`);
  // a passage is shared, so its questions are shown the same way
  for (const q of questions) if (q.passage && q.mode === "text" && questions.some(o => o.passage === q.passage && o.mode === "image")) showOriginal(q, "another question of this passage is shown as printed");

  const crop = pictureMaker(doc, pages, sheets), out = [];
  for (const [i, q] of questions.entries()) {
    const picture = async (box, em, role) => {
      const width = ((box.x1 - box.x0) / em) * READING_SIZE;
      return { type: "image", value: await crop(box), alt: role === "original" ? `Question ${q.number} as printed` : "Diagram", presentation: { role: role === "original" ? "image" : role, maxWidth: Math.round(width), maxHeight: 4000, align: "left", margin: role === "original" ? "0" : "10px 0" } };
    };
    const blocks = async (list, role) => Promise.all(list.map(async b => (b.type === "table" ? { type: "table", ruled: Boolean(b.ruled), rows: await Promise.all(b.rows.map(async r => ({ ...(r.spans ? { spans: r.spans } : {}), cells: await Promise.all(r.cells.map(c => blocks(c, role))) }))) } : b.type === "image" ? picture(b.crop, b.em, role) : b.type === "formula" ? { type: "formula", value: b.value } : { type: b.type, value: b.value, ...(b.bold ? { bold: true } : {}), ...(b.italic ? { italic: true } : {}) })));
    const whole = q.mode === "image";
    // beside a picture of the question, the options are called what the picture calls them
    const names = whole ? { "(1)": "1234", "(a)": "abcd", "a.": "abcd" }[report.optionStyle] : null;
    const original = whole ? await Promise.all([...(q.passageCrop ?? []), ...q.crop].map(b => picture(b, report.body, "original"))) : [];
    out.push(createQuestion({
      id: `${q.id}`, subject: q.subject, type: q.type, marking: q.marking, correctAnswer: null,
      context: !whole && q.context ? { id: q.passage, type: "passage", label: "Paragraph", content: await blocks(q.context, "stem-diagram") } : null,
      question: { content: whole ? original : await blocks(q.content, "stem-diagram") },
      options: await Promise.all(q.options.map(async (o, k) => ({ id: o.id, ...(names ? { label: names[k] } : {}), content: await blocks(o.content, "option-image") }))),
      matching: q.matching ?? null,
      metadata: { number: q.number, label: q.label, section: q.section, sourcePage: q.page, mode: q.mode, reason: q.reason ?? null },
    }));
    onProgress("Preparing pictures", (i + 1) / questions.length);
  }
  Object.assign(report, {
    asText: questions.filter(q => q.mode === "text").length, asImage: questions.filter(q => q.mode === "image").length,
    formulas: check.checked, rejected: check.rejected, audit: audit.bad, symbols, seconds: +((performance.now() - started) / 1000).toFixed(1),
    originals: questions.filter(q => q.mode === "image").map(q => ({ number: q.number, subject: q.subject, reason: q.reason })),
  });
  await task.destroy();
  return { questions: out, report, info };
}
