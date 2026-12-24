/*
 * Notes that somebody put on a finished paper with a PDF program: a circle around the right option, a stroke of a
 * marker, the word "BONUS". They are not part of the paper. A white cover over a footer or a heading typed as a
 * note are, so only small marks and remarks about the answer count.
 */
const MARKS = new Set(["Circle", "Square", "Ink", "Line", "Polygon", "PolyLine", "Highlight", "Underline", "StrikeOut", "Squiggly"]);
const REMARK = /^\W*(bonus|dropped|cancelled|ans(wer)?\b.{0,24}|correct\b.{0,24})\W*$/i;
const known = new WeakMap();

export function notesOn(page) {
  if (!known.has(page)) known.set(page, page.getAnnotations().then(list => {
    const [x0, y0, x1, y1] = page.view, small = r => Math.abs((r[2] - r[0]) * (r[3] - r[1])) < (x1 - x0) * (y1 - y0) * 0.05;
    return new Set(list.filter(a => a.rect && (MARKS.has(a.subtype) ? small(a.rect) : a.subtype === "FreeText" && REMARK.test((a.contentsObj?.str ?? "").trim()))).map(a => a.id));
  }));
  return known.get(page);
}
