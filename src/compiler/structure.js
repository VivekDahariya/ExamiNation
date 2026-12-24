/* Where questions start, which section they are in, and what the paper says about marks and answers. */
import { runs, median } from "./layout.js";
import { misreadAnswer } from "./pictureText.js";

const SUBJECTS = [
  [/^phy(sics)?\b/i, "Physics"], [/^chem(istry)?\b/i, "Chemistry"], [/^math(s|ematics)?\b/i, "Mathematics"],
  [/^botany\b/i, "Botany"], [/^zoology\b/i, "Zoology"], [/^biology\b/i, "Biology"],
];
const withoutPart = text => text.trim().replace(/^(part|paper|section)[\s-]*([IVX]+|\d|[A-D])?\s*[:.\-–]*\s*/i, "");
export const subjectOf = text => SUBJECTS.find(([re]) => re.test(withoutPart(text)))?.[1] ?? null;

const ANSWERS_START = /^\W*(answers?(\s*key)?|solutions?|(answers?|hints?)\s*[,&]?\s*(and|&|hints?\s*(and|&))?\s*(detailed\s*)?solutions?)\W*$/i;

export function rowsOf(flow, pages) {
  const rows = [];
  flow.forEach((region, r) => {
    const page = pages[region.page - 1];
    const glyphs = page.glyphs.filter(g => g.y >= region.y0 && g.y < region.y1 && (g.x0 + g.x1) / 2 >= region.x0 && (g.x0 + g.x1) / 2 < region.x1);
    const by = [];
    for (const run of runs(glyphs, 1.2)) {
      const row = by.at(-1);
      if (row && run.y - row.y < 2.2) { row.runs.push(run); } else by.push({ y: run.y, runs: [run], r, region });
    }
    for (const row of by) {
      row.runs.sort((a, b) => a.x0 - b.x0);
      Object.assign(row, { x0: row.runs[0].x0, x1: Math.max(...row.runs.map(q => q.x1)), text: row.runs.map(q => q.text).join("  ") });
      rows.push(row);
    }
  });
  return rows;
}

const SOLUTION = /^\W{0,2}(ans(wer)?|sol(utio)?n?|hints?|explanation|correct (answer|option))\s*(key)?\s*(([.:]|[-–]\s*([A-D1-9](?!\p{L})|$)|\(\s*[-−.]?[A-D0-9])|$)/iu;

/** "Answer Key : (3)", also with the name of the publisher before it. */
const ANSWER_KEY = /^\W{0,2}(?:[\p{L}\d.&']+\s+){0,3}ans(?:wers?)?\.?\s*key\s*[:.–-]+\s*\(?\s*[-−.]?[A-D\d]/iu;

/** Some papers print the answer or a worked solution under every question. Everything from there to the next question is not part of the test. */
export function findSolutions(rows) {
  const kind = row => row.runs[0].text.match(SOLUTION)?.[1].slice(0, 3).toLowerCase() ?? (ANSWER_KEY.test(row.text) ? "key" : undefined) ?? (row.runs[0].list[0]?.font === "picture" ? misreadAnswer(row.runs[0].text) : undefined);
  const all = rows.map((row, index) => ({ row, index, kind: kind(row) })).filter(a => a.kind);
  // one such line is a heading or a sentence; many of the same kind are a habit of the paper
  return all.filter(a => all.filter(b => b.kind === a.kind).length >= 4);
}

function findAnswersStart(rows, body, solutions = []) {
  const inline = new Set(solutions.map(s => s.index));
  const loud = row => row.runs.every(r => r.list[0].bd || r.list[0].s > body * 1.12);
  // questions come first: a title or a list of answers counts only after several numbered lines (solutions can be far longer than the paper)
  const numbered = rows.map(row => /^\*?(?:Q\s*\.?\s*)?\d{1,3}\s*[.)]/i.test(row.text)), before = [];
  numbered.reduce((n, yes, k) => { before[k] = n; return n + (yes ? 1 : 0); }, 0);
  // "Solutions" is also a chapter of chemistry: a title after which the numbers simply go on starts nothing
  const nth = row => +(row.text.match(/^\*?(?:Q\s*\.?\s*)?(\d{1,3})\s*[.)]/i)?.[1] ?? 0);
  const goesOn = k => { const next = rows.findIndex((_, j) => j > k && numbered[j]), last = numbered.lastIndexOf(true, k - 1); return next > 0 && next - k < 4 && last >= 0 && nth(rows[next]) > 1 && nth(rows[next]) === nth(rows[last]) + 1; };
  // on a picture, a button under every question can be read as the title "Solution"
  const picture = row => row.runs[0].list?.[0]?.font === "picture", button = rows.filter(row => picture(row) && row.text.length < 32 && /\bso\w{3,7}n\b/i.test(row.text)).length > 4;
  let i = rows.findIndex((row, k) => before[k] >= 5 && !inline.has(k) && !(button && picture(row) && /sol/i.test(row.text)) && ANSWERS_START.test(row.text) && !goesOn(k) && (loud(row) || /[A-Z]{6}/.test(row.text)));
  // an answer grid without a heading: several rows made only of numbered answers
  const grid = rows.map(row => row.runs.length > 1 && (list => list.some(a => a.grid) || list.filter(a => a.whole).length === row.runs.length)(readAnswers([row])));
  // worked answers after the paper: numbering starts again, and every number is followed at once by the letter of an answer
  const solved = rows.map(row => /^\*?\d{1,3}\s*[.)]\s*\(\s*[a-dA-D1-4]\s*\)(?!\s*(?:\(|and|,))/.test(row.text));
  const again = rows.findIndex((row, k) => before[k] >= 5 && solved[k] && !inline.has(k) && (() => { const next = rows.slice(k).map((_, j) => k + j).filter(j => numbered[j]).slice(0, 12); return next.length >= 6 && next.filter(j => solved[j]).length >= next.length * 0.75; })());
  if (again >= 0 && (i < 0 || again < i)) i = again;
  const first = grid.findIndex((ok, k) => ok && k > rows.length * 0.5 && [1, 2, 3, 4].filter(n => grid[k + n]).length >= 2);
  if (first >= 0 && (i < 0 || first < i)) i = first;
  if (i < 0) return rows.length;
  // titles printed above the heading on the same page belong to the answers
  while (i > 0 && rows[i - 1].region.page === rows[i].region.page && loud(rows[i - 1]) && !/^\W*\(?[A-D1-9]\W/.test(rows[i - 1].text)) i--;
  return i;
}

/**
 * The parts of a file that hold answers. A file can hold several papers, each followed by its own answers:
 * a new paper starts on a later page with a section title and with questions 1, 2, 3 ... that have options and were not printed before.
 */
export function findAnswerParts(rows, body, solutions) {
  const parts = [], number = row => +(row.text.match(/^\*?(?:Q\s*\.?\s*)?(\d{1,3})\s*[.)](?!\d)/i)?.[1] ?? 0), key = text => text.toLowerCase().replace(/[^a-z]/g, "").slice(0, 40);
  const seen = new Map();
  rows.forEach((row, i) => { const k = key(row.text); if (k.length > 20 && !seen.has(k)) seen.set(k, i); });
  const opensPaper = j => {
    if (!/^\W*(section|part)\W*([A-D]|\d|[IVX]+)\W*$/i.test(rows[j].text) && !(subjectOf(rows[j].text) && rows[j].text.length < 30)) return false;
    const starts = [];
    for (let i = j + 1; i < rows.length && i < j + 160 && starts.length < 6; i++) if (number(rows[i]) === starts.length + 1) starts.push(i);
    if (starts.length < 6) return false;
    const lists = starts.slice(0, 5).map((s, i) => rows.slice(s, starts[i + 1]).map(r => r.text).join("  "));
    if (lists.some(t => /^\W*\d+\s*[.)]\s*\(\s*[a-dA-D1-4]\s*\)/.test(t)) || lists.filter(t => /(^|\s)\(?[bB2]\s*[.)]/.test(t) && /(^|\s)\(?[dD4]\s*[.)]/.test(t)).length < 4) return false;
    return starts.slice(0, 5).filter(s => (seen.get(key(rows[s].text)) ?? s) < j).length < 2;
  };
  for (let from = 0; from < rows.length;) {
    const start = from + findAnswersStart(rows.slice(from), body, solutions.filter(s => s.index >= from).map(s => ({ ...s, index: s.index - from })));
    if (start >= rows.length) break;
    let next = start + 1;
    while (next < rows.length && !(rows[next].region.page > rows[start].region.page && opensPaper(next))) next++;
    while (next < rows.length && rows[next - 1].region.page === rows[next].region.page && rows[next].region.page > rows[start].region.page) next--;
    parts.push({ start, end: next });
    from = next;
  }
  return parts;
}

/** Topic names printed between questions, always in the same large letters, are titles and not part of a question. */
export function findTitles(rows, body) {
  const style = row => (row.runs.every(r => r.list.every(g => g.s > body * 1.12 && Math.abs(g.s - row.runs[0].list[0].s) < 0.3)) && row.text.length < 60 && /\p{L}{4}/u.test(row.text) && !/^\W*(\d|\(?[a-dA-D][.)])/.test(row.text) ? `${row.runs[0].list[0].font}|${row.runs[0].list[0].s.toFixed(1)}` : null);
  const all = rows.map((row, index) => ({ row, index, style: style(row) })).filter(a => a.style);
  const before = a => { let i = a.index + 1; while (rows[i] && style(rows[i])) i++; return rows[i] && /^\*?(?:Q\s*\.?\s*)?\d{1,3}\s*[.)]/i.test(rows[i].text); };
  const habit = new Map();
  for (const a of all) if (before(a)) habit.set(a.style, (habit.get(a.style) ?? 0) + 1);
  return all.filter(a => habit.get(a.style) >= 4 && !SUBJECTS.some(([re]) => re.test(a.row.text.trim()) && !/\s/.test(a.row.text.trim())));
}

function anchorOf(row, body, known = null) {
  const run = row.runs[0], m = run.text.match(/^(\*?\s*)(Q\s*\.?\s*|Question\s*)?(\d{1,3})\s*([.):])?(?=\s|$|\D)/i);
  if (!m || !run.list.length) return null;
  // "Q66.2.8": the first dot still belongs to the number of the question
  const dot = m[2] && !m[4] && run.text.slice(m[0].length).match(/^\s*[.):]/)?.[0];
  if (dot) { m[0] += dot; m[4] = dot.trim(); }
  const alone = run.text.length === m[0].length;
  // a number without its dot counts only where exactly this number is missing
  if (!m[2] && !m[4] && !alone && !(+m[3] === known && /^\*?\d{1,3}\s+[\p{Lu}(“"]/u.test(run.text))) return null;
  if (!m[2] && m[4] && /^\d/.test(run.text.slice(m[0].length))) return null;
  let need = m[0].replace(/\s/g, "").length, used = [];
  for (const g of run.list) { if (need <= 0) break; used.push(g); need -= g.ch.length; }
  const s = used[0].s;
  if (s < body * 0.85) return null;
  return { k: +m[3], y: median(used.map(g => g.y)), x0: used[0].x0, x1: used.at(-1).x1, r: row.r, region: row.region, glyphs: used, row,
    label: m[0].replace("*", "").trim(), style: m[2] ? "Q" : "N", bold: used.some(g => g.bd), weak: !m[2] && !m[4] };
}

/** Longest believable numbering: 1, 2, 3 ... with restarts at 1 for a new subject or section. */
export function findQuestions(rows, body, headings) {
  const all = rows.map(row => anchorOf(row, body)).filter(Boolean);
  let best = [];
  // on a picture nobody can tell whether a number is bold, so it goes with either kind
  const seen = a => a.glyphs[0].font === "picture";
  for (const key of new Set(all.map(a => `${a.style}${a.bold}`))) {
    let list = all.filter(a => `${a.style}${a.bold}` === key || (seen(a) && key.startsWith(a.style)));
    const column = a => (a.region.x0 > 0 ? "R" : "L"), place = a => a.x0 - (a.region.lead ?? 0);
    for (const side of ["L", "R"]) {
      const strong = list.filter(a => column(a) === side && !a.weak);
      if (strong.length < 3) continue;
      const xs = strong.map(a => Math.round(place(a) / 3)), mode = xs.sort((a, b) => xs.filter(x => Math.abs(x - b) <= 1).length - xs.filter(x => Math.abs(x - a) <= 1).length)[0] * 3;
      list = list.filter(a => column(a) !== side || Math.abs(place(a) - mode) < body * 1.3);
    }
    const score = [], from = [];
    // on a badly lit photograph many numbers can be unreadable, sometimes those of a whole page
    list.forEach((a, i) => {
      score[i] = 1 - (a.k - 1) * 0.3; from[i] = -1;
      for (let j = Math.max(0, i - 90); j < i; j++) {
        const b = list[j], jump = a.k - b.k;
        const step = jump === 1 ? 1 : a.region.lead && jump > 1 && jump <= 24 ? 0.5 - 0.02 * jump : jump > 1 && jump <= 6 ? 1 - 0.6 * (jump - 1) : a.k === 1 && b.k >= 4 ? (headings.some(h => h.index > b.row.index && h.index < a.row.index) ? 0.9 : 0.4) : null;
        if (step != null && score[j] + step > score[i]) { score[i] = score[j] + step; from[i] = j; }
      }
    });
    let end = score.indexOf(Math.max(...score));
    const chain = [];
    for (; end >= 0; end = from[end]) chain.unshift(list[end]);
    if (chain.length > best.length) best = chain;
  }
  // single numbers printed differently from the others: in a gap, or after the last number of a section
  for (let i = 0; i < best.length; i++) {
    const a = best[i], next = best[i + 1], until = next?.row.index ?? rows.length;
    if (next && next.k === a.k + 1) continue;
    const side = a.region.x0 > 0, edge = o => o.x0 - (o.region.lead ?? o.region.x0), stop = headings.find(h => h.index > a.row.index && (h.stop || h.section || h.subject) && !best.some(b => b.k === 1 && b.row.index > a.row.index && b.row.index < h.index));
    for (const row of rows.slice(a.row.index + 1, next && next.k > a.k + 1 ? until : Math.min(until, stop && next ? stop.index : until))) {
      const found = anchorOf(row, body, a.k + 1), mates = best.filter(b => (b.region.x0 > 0) === (row.region.x0 > 0) && b.style === a.style), same = mates.length ? mates : best.filter(b => (b.region.x0 > 0) === side);
      if (!found || found.k !== a.k + 1 || (found.weak && !(next && next.k > a.k + 1)) || !same.some(b => Math.abs(edge(b) - edge(found)) < body * 0.4)) continue;
      best.splice(i + 1, 0, found);
      break;
    }
  }
  // numbered general instructions printed before the first section are not questions
  const first = headings.find(h => h.section || h.subject), restart = best.findIndex((a, i) => i > 0 && a.k === 1);
  if (first && restart > 0 && restart < 13 && best[restart - 1].row.index < first.index && best[restart].row.index > first.index) best = best.slice(restart);
  return best;
}

export function findHeadings(rows, body, pages) {
  const out = [];
  for (const page of pages) {
    const subject = SUBJECTS.find(([re]) => page.edge?.some(t => re.test(t.trim()) && t.length < 20))?.[1], top = rows.findIndex(r => r.region.page === page.number);
    if (subject && top >= 0) out.push({ index: top - 0.5, row: rows[top], y: rows[top].y, r: rows[top].r, subject, section: null, passage: false, text: "", silent: true });
  }
  rows.forEach((row, index) => {
    row.index = index;
    const text = row.text.trim();
    // a section title can be followed by its instructions on the same line
    const long = text.length > 70 && text.match(/^section\W{0,3}([A-D]|\d|[IVX]+)\s*[:.\-–(].{0,20}\b(section|questions?|contains?)\b/i);
    if (long) { out.push({ index, row, y: row.y, r: row.r, subject: null, section: long[1].toUpperCase(), passage: false, text }); return; }
    if (text.length > 70) return;
    if (/^\W*(end of (the )?(question )?paper|(space for )?rough work)\W*(page\s*\d.*|[\u0900-\u0d7f].*)?$/i.test(text)) { out.push({ index, row, y: row.y, r: row.r, stop: true, subject: null, section: null, passage: false, text: "" }); return; }
    const loud = row.runs.some(r => r.list.some(g => g.bd || g.s > body * 1.12)) || text === text.toUpperCase() || (row.runs[0].list[0].font === "picture" && (/^\W{0,2}SECTION\b/.test(text) || /^\W{0,3}section\W{0,3}(\d|[A-D]|[IVX]+)\W{0,3}max/i.test(text)) && text.length < 45);
    const first = text.replace(/^(part|paper)[\s-]*([IVX]+|\d|[A-D])?\s*[:.\-–]*\s*/i, "").replace(/^(section|sec)[\s-]*([IVX]+|\d|[A-D])?\s*[:.\-–]*\s*/i, "");
    const subject = SUBJECTS.find(([re]) => re.test(first) || (row.y < row.region.y0 + 70 && row.region.y0 === 0 && text.split(/\s{2,}/).some(t => re.test(t) && t.length < 14)))?.[1] ?? null;
    const section = (row.runs[0].list[0].font !== "picture" || /^\W{0,3}(sec|part|paper)|^\W{0,3}\p{L}{3,}\W+sec/iu.test(text)) && text.match(row.runs[0].list[0].font === "picture" ? /\bsec(?:tion)?\b[\s\-–:.]*\(?([A-D](?![A-Za-z])|\d(?!\d)|[IVX]+\b)(\s*\(\s*(?:i{1,3}|iv|[a-d])\s*\))?/i : /\bsec(?:tion)?\b[\s\-–:.]*\(?([A-D]|\d|[IVX]+)\b(\s*\(\s*(?:i{1,3}|iv|[a-d])\s*\))?/i);
    const passage = /^(paragraph|passage|comprehension|question stem)\b/i.test(text);
    if ((subject && (loud || section) && text.length < 45) || (section && loud) || (passage && loud)) {
      const page = pages[row.region.page - 1];
      // a subject printed right above its section is a title, however high on the page it stands
      const titled = rows[index + 1]?.region.page === row.region.page && rows[index + 1].y - row.y < 60 && /^\W*section\W*([A-D]|\d|[IVX]+)\W*$/i.test(rows[index + 1].text);
      const margin = subject && !section && !passage && !titled && (row.y < page.height * 0.09 || row.y > page.height * 0.91);
      if (margin) { // a running title names the subject of its whole page
        const top = rows.findIndex(r => r.region.page === row.region.page), first = rows[top];
        out.push({ index: top - 0.5, row: first, y: first.y, r: first.r, subject, section: null, passage: false, text, silent: true });
        return;
      }
      out.push({ index, row, y: row.y, r: row.r, subject, section: section ? section[1].toUpperCase().replace(/^8$/, "B") + (section[2] ? ` ${section[2].trim()}` : "") : null, passage, text });
    }
  });
  return out;
}

const NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, fifteen: 15, twenty: 20 };

/** Read a section's printed instructions. */
export function readInstructions(text) {
  const t = text.replace(/−|–/g, "-").replace(/\s+/g, " ");
  const info = { type: null, count: null, marking: null };
  if (/one or more than one|one or more|\bone or m\S{2,3} than one/i.test(t)) info.type = "multiple-correct";
  else if (/only one of the(se)? four|only one (option|is correct)|one correct answer/i.test(t)) info.type = "single-correct";
  else if (/numerical value|integer|numeric(al)? answer/i.test(t)) info.type = "numerical";
  const count = t.match(/section contains (\w+)/i)?.[1]?.toLowerCase();
  if (count) info.count = NUM[count] ?? (+count || null);
  const full = t.match(/full marks\s*:?\s*\+?\s*(\d+)/i) ?? t.match(/\+\s*(\d+)\s+(?:if|for) (?:only |the )?(?:the )?(?:bubble|correct)/i);
  const wrong = t.match(/negative marks?\s*:?\s*-\s*(\d+)/i) ?? t.match(/-\s*(\d+)\s+in all other/i);
  const zeroElse = /zero marks\s*:?\s*0 in all other|\b0 in all other/i.test(t);
  if (full) {
    info.marking = { maxMarks: +full[1], incorrect: wrong ? -wrong[1] : zeroElse ? 0 : null, unanswered: 0 };
    const partial = [...t.matchAll(/partial marks\s*:?\s*\+\s*(\d+) if (.*?)(?=partial marks|zero marks|negative marks)/gi)].map(m => {
      const chosen = m[2].match(/only (one|two|three) options?/i)?.[1]?.toLowerCase(), total = m[2].match(/if|(?:^|\b)(all the four|(two|three) or more)/i);
      return chosen ? { marks: +m[1], selectedCorrect: NUM[chosen], minimumTotalCorrect: /four options are correct/i.test(m[2]) ? 4 : NUM[total?.[2]?.toLowerCase()] ?? NUM[chosen] + 1, requiresNoIncorrectSelections: true } : null;
    }).filter(Boolean);
    if (partial.length) info.marking.partial = partial;
    if (info.marking.incorrect === null) delete info.marking.incorrect;
  }
  return info;
}

const clean = s => s.toUpperCase().match(/[A-D]/g)?.filter((v, i, a) => a.indexOf(v) === i).sort() ?? [];

/** Answers printed after the questions: "12. (A)", "12. A, C", "12. 7" in one or several columns. */
export function readAnswers(rows) {
  const answers = [];
  const value = t => (/^\(?[A-D]\)?(\s*,\s*\(?[A-D]\)?)*$/.test(t) ? clean(t) : /^-?\d+(\.\d+)?$|^\(\s*-?\d+(\.\d+)?\s*\)$/.test(t) ? t.replace(/[()\s]/g, "") : null);
  for (const row of rows) {
    // a printed grid keeps the number and its answer in neighbouring cells
    const cells = row.runs.map(r => r.text.trim());
    if (cells.length < 2 || !/^\*?\d{1,3}\s*[.):]$/.test(cells[0])) continue;
    const pairs = [];
    for (let i = 0; i < cells.length; i++) if (/^\*?\d{1,3}\s*[.):]$/.test(cells[i])) pairs.push([parseInt(cells[i].replace("*", ""), 10), cells[++i] ?? ""]); else if (pairs.length) pairs.at(-1)[1] += ` ${cells[i]}`;
    if (pairs.length < 2 || pairs.filter(([, t]) => value(t)).length < pairs.length / 2) continue;
    for (const [k, t] of pairs) if (value(t)) answers.push({ k, value: value(t), whole: true, grid: true, row });
  }
  for (const row of rows) for (const run of row.runs.length === 2 && /→/.test(row.text) ? [{ text: row.text.replace(/\s+/g, " ") }] : row.runs) {
    const match = run.text.match(/^\*?(\d{1,3})\s*[.):]?\s*((?:\(?[A-D]\)?\s*→\s*\(?\s*[P-T](?:\s*,\s*[P-T])*\s*\)?\W*){3,})$/);
    if (match) { answers.push({ k: +match[1], value: Object.fromEntries([...match[2].matchAll(/([A-D])\)?\s*→\s*\(?\s*([P-T](?:\s*,\s*[P-T])*)/g)].map(m => [m[1], m[2].match(/[P-T]/g)])), whole: true, row }); continue; }
    if (!run.list) continue;
    const m = run.text.match(/^\*?(?:Q\s*\.?\s*)?(\d{1,3})\s*[.):]\s*(?:Ans(?:wer)?\W*)?(\(?[A-D]\)?(?:\s*,\s*\(?[A-D]\)?)*|-?\d+(?:\.\d+)?|\(\s*-?\d+(?:\.\d+)?\s*\))(?=$|\s)/);
    if (m) answers.push({ k: +m[1], value: /[A-D]/.test(m[2]) ? clean(m[2]) : m[2], whole: m[0].length === run.text.length, row });
  }
  return answers;
}
