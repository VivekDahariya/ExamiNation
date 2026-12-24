/* What the paper prints about itself: its name, its exam and its duration. */
import { runs, withoutShadows } from "./layout.js";

const EXAM = /\b(JEE|NEET)\b/i, YEAR = /\b20\d\d\b/, PART = /\b(paper|shift|slot|session|set)\W*(\d|[IV]+\b)|\b(morning|evening|forenoon|afternoon)\b|\b(sample|mock|practice|model)\b/i;
const DATE = /\b\d{1,2}(st|nd|rd|th)?[\s\-/.]*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b|\b\d{1,2}[-/.]\d{1,2}[-/.]20\d\d\b/i;
const NOT_A_NAME = /www\.|\.com|\.in\b|@|download|marks?\b|section|instruction|solution|answers?\b|questions?\b(?!\s*paper)|\bclass\b|^\W*\d{1,3}\s*[.)]\s/i;
const WORDS = { one: 1, two: 2, three: 3, four: 4 };

/** Lines printed before the first question, and headers or footers repeated through the paper. */
function openingLines(pages, first) {
  const read = page => runs(withoutShadows([...page.glyphs, ...(page.light ?? [])])).map(r => ({ text: r.text.replace(/\s+/g, " ").replace(/\W*(with )?(detailed )?(answer key|solutions?|answers?)\W*$/i, "").trim(), y: r.y, size: Math.max(...r.list.map(g => g.s)), page: page.number, guessed: r.list.some(g => g.font === "picture") }));
  const all = pages.map(read), key = l => l.text.replace(/\W*\d+$/, ""), seen = new Map();
  for (const list of all) for (const k of new Set(list.map(key))) seen.set(k, (seen.get(k) ?? 0) + 1);
  const before = l => first && (l.page < first.page || (l.page === first.page && l.y < first.y0 + l.size * 0.5));
  return all.slice(0, Math.max(2, first?.page ?? 1)).flat().filter(l => before(l) || (pages.length > 2 && seen.get(key(l)) > pages.length / 2));
}

const tidy = text => text.replace(/\s*\(\s*/g, " (").replace(/\s*\)/g, ")").replace(/\b(?!JEE|NEET|NTA|AIIMS|XI{0,2}\b)[A-Z]{4,}\b/g, m => m[0] + m.slice(1).toLowerCase()).replace(/(paper|shift)\s*[-–]\s*(?=\d|[IV])/gi, "$1 ").replace(/\s+/g, " ").replace(/^[\s\-–|:]+|[\s\-–|:]+$/g, "");

const worth = text => (EXAM.test(text) ? 3 : 0) + (YEAR.test(text) ? 3 : 0) + (PART.test(text) ? 2 : 0) + (DATE.test(text) ? 2 : 0);

/** A full name states two things, such as the exam and the year. A weaker line only helps when the file name says less. */
function findName(lines, fileName) {
  const score = l => worth(l.text);
  const usable = lines.filter(l => l.text.length <= 90 && l.text.split(" ").length <= 14 && !NOT_A_NAME.test(l.text) && !(/\bJEE\b/i.test(l.text) && /\bNEET\b/i.test(l.text)) && !(/\bmains?\b/i.test(l.text) && /\badv/i.test(l.text)));
  const ranked = usable.filter(l => score(l) >= 2).sort((a, b) => score(b) - score(a) || b.size - a.size);
  const best = ranked.find(l => score(l) >= 5) ?? (worth(fileName) >= 5 ? null : ranked.find(l => l.text.length <= 40));
  if (!best) return null;
  // a cover can print the exam, the date and the paper number on separate lines
  let name = best.text;
  for (const need of [DATE, PART]) if (!need.test(name)) { const more = usable.find(l => l !== best && l.text.length <= 40 && need.test(l.text)); if (more && !name.includes(more.text)) name += ` ${more.text}`; }
  return tidy(name);
}

function findMinutes(lines) {
  for (const { text } of lines) {
    if (!/\b(time|duration|hours?|hrs)\b/i.test(text)) continue;
    const clock = text.match(/(\d{1,2})[:.](\d\d)\s*([AP])\.?M\.?.{1,8}?(\d{1,2})[:.](\d\d)\s*([AP]\.?M|noon)/i);
    const of = (h, m, half) => (+h % 12) * 60 + +m + (/^(p|noon)/i.test(half) ? 720 : 0);
    const h = text.match(/(\d(?:\.\d+)?|one|two|three|four)\s*-?\s*(?:hours?|hrs?)\b/i), m = text.match(/(\d{1,3})\s*-?\s*(?:minutes?|mins?)\b/i);
    const hours = h ? WORDS[h[1].toLowerCase()] ?? +h[1] : 0;
    const total = clock ? of(clock[4], clock[5], clock[6]) - of(clock[1], clock[2], clock[3]) : hours ? hours * 60 + (m && +m[1] < 60 ? +m[1] : 0) : m ? +m[1] : 0;
    if (total >= 30 && total <= 400) return Math.round(total);
  }
  return null;
}

/** "neet_2025-set-1 (2).pdf" -> "NEET 2025 Set 1" */
function nameOfFile(file) {
  let name = file.replace(/\.pdf$/i, "").replace(/[_+]+/g, " ").replace(/\b[0-9a-f]{16,}\b/gi, "").replace(/\(\d+\)\s*$/, "").trim();
  if (!/\s/.test(name)) name = name.replace(/-+/g, " ");
  return tidy(name.replace(/\b(jee|neet)\b/gi, m => m.toUpperCase()).replace(/(^|\s)([a-z])/g, m => m.toUpperCase())) || "Question paper";
}

/** The name decides first, unless it names both JEE exams; then the subjects; then the wording of the questions. */
function findExam(name, text, subjects, manyCorrect) {
  const jee = /\bJEE\b/i.test(name), neet = /\bNEET\b/i.test(name);
  if (neet && !jee) return "neet";
  const both = /\bmains?\b/i.test(name) && /\badv/i.test(name);
  if (jee && !both && /\bJEE\W*adv?a/i.test(name)) return "jee-advanced";
  if (jee && !both && /\bmains?\b/i.test(name)) return "jee-main";
  if (/botany|zoology|biology/i.test(subjects)) return "neet";
  if (manyCorrect || /JEE\W*adv?a/i.test(text)) return "jee-advanced";
  if (!/math/i.test(subjects) && /\bNEET\b/i.test(text) && !/\bJEE\b/i.test(text)) return "neet";
  return "jee-main";
}

export function readPaperInfo(pages, questions, fileName) {
  const start = questions[0]?.crop?.[0], lines = openingLines(pages, start), fallback = nameOfFile(fileName), photographed = pages.some(p => p.lead);
  // the rules on the cover of a photographed booklet are read badly, and give no name
  const printed = findName(photographed ? lines.filter(l => !l.guessed) : lines, fallback);
  const subjects = [...new Set(questions.map(q => q.subject))].join(" ");
  const exam = findExam(`${printed ?? ""} ${printed && EXAM.test(printed) ? "" : fallback}`, lines.map(l => l.text).join(" "), subjects, questions.some(q => q.type === "multiple-correct"));
  const label = { "jee-main": "JEE Main", "jee-advanced": "JEE Advanced", neet: "NEET" }[exam];
  return { title: !printed ? fallback : EXAM.test(printed) ? printed : `${label} ${printed}`, exam, minutes: findMinutes(lines) };
}
