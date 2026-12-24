/*
 * The answer sheet: every question number with the answer that was chosen, on one A4 page.
 *
 * layoutSheet() turns the answers into simple shapes (circles, boxes and texts, in points from the
 * top left). The page on screen and the PDF are both drawn from these shapes.
 */

export const PAGE = { width: 595, height: 842 };

const MARGIN = 30;
const GAP = 12;
const TITLE_HEIGHT = 48;
const HEADING = 1.25;
const TALLEST_HEADING = 36;
/** Below this row height a sheet is hard to read, so it continues on another page. */
const SMALLEST_ROW = 13;
const LARGEST_BUBBLE_ROW = 34;

const LINE = "#d78a9f", TINT = "#fdf2f5", INK = "#1c1c1c", HEAD = "#a63a57";

const isChosen = value => value !== null && value !== undefined && value !== "";

/** What was chosen. The test stores options by their position and everything else as a text. */
function answerOf(question) {
  const answer = question.selectedAnswer;

  if (question.type === "numerical") {
    const text = String(answer ?? "").trim();
    return { text: /\d/.test(text) ? text : "" };
  }

  if (question.type === "matching") {
    const pairs = answer && typeof answer === "object" ? Object.entries(answer) : [];
    return { text: pairs.filter(([, right]) => right?.length).map(([left, right]) => `${left}-${right.join("")}`).join("  ") };
  }

  const chosen = Array.isArray(answer) ? answer : [answer].filter(isChosen);
  return { options: question.options.map((o, position) => ({ name: String(o.label ?? o.id), chosen: chosen.includes(position) })) };
}

/** Keeps only what the sheet needs from the sections of a finished test. */
export function createSheet(title, sections) {
  return {
    title,
    sections: sections.map(({ subject, label, items }) => ({
      subject,
      label,
      items: items.map(({ question, number }) => ({ number, ...answerOf(question) })),
    })),
  };
}

/** Fills columns of `limit` rows from top to bottom. A subject can be made to start a column of its own. */
function fillColumns(sections, limit, ownColumn) {
  const columns = [];
  let used = Infinity, subject;

  for (const section of sections) {
    const start = section.heading ? HEADING + 1 : 1;
    if (used + start > limit || (ownColumn && section.subject !== subject)) { columns.push([]); used = 0; }
    subject = section.subject;
    if (section.heading) { columns.at(-1).push({ heading: section.label, size: HEADING }); used += HEADING; }
    for (const item of section.items) {
      if (used + 1 > limit) { columns.push([]); used = 0; }
      columns.at(-1).push({ item, size: 1 });
      used += 1;
    }
  }
  return columns;
}

const heightOf = (row, pitch) => (row.heading ? Math.min(row.size * pitch, TALLEST_HEADING) : row.size * pitch);

/** Tries every number of rows and columns and takes the one that is easiest to read. */
function arrange(sections, bubbles) {
  const total = sections.reduce((n, s) => n + s.items.length, 0), height = PAGE.height - MARGIN * 2 - TITLE_HEIGHT;
  const units = 1.9 + bubbles * 1.15 + 1;
  let best = null;

  for (const ownColumn of [true, false]) for (let limit = 3; limit <= total + sections.length * HEADING + 1; limit += 0.25) {
    const columns = fillColumns(sections, limit, ownColumn);
    if (total > 5 && columns.length < 2) continue;
    const lengths = columns.map(c => c.reduce((n, row) => n + row.size, 0)), rows = Math.max(...lengths);
    for (let pages = 1; pages <= columns.length; pages += 1) {
      const across = Math.ceil(columns.length / pages);
      const width = (PAGE.width - MARGIN * 2 - GAP * (across - 1)) / across;
      const size = Math.min(height / rows, width / units, LARGEST_BUBBLE_ROW), pitch = Math.min(height / rows, size * 1.9);
      const heights = columns.map(c => c.reduce((n, row) => n + heightOf(row, pitch), 0)), balance = heights.reduce((n, h) => n + h, 0) / (Math.max(...heights) * columns.length);
      const readable = size >= SMALLEST_ROW;
      // one page when it can be read; subjects side by side unless that makes everything much smaller
      const score = (readable ? 1000 - pages * 100 : 0) + size * (ownColumn ? 1.25 : 1) + (pitch * rows) / height + balance * 10; // equally long columns look best
      if (!best || score > best.score) best = { score, columns, across, width, size, pitch };
    }
  }
  return best;
}

/** `measure(text, size, bold)` gives the width of a text. Returns one list of shapes per page. */
export function layoutSheet(sheet, measure) {
  const all = sheet.sections.filter(s => s.items.length);
  if (!all.length) return [];
  const named = all.length > 1 || (all[0].label && all[0].label !== "General");
  const sections = all.map(s => ({ ...s, heading: named }));
  const bubbles = Math.max(4, ...sections.flatMap(s => s.items.map(i => i.options?.length ?? 0)));
  const { columns, across, width, size, pitch } = arrange(sections, bubbles);
  const pages = [];

  const fit = (text, wanted, room, bold) => Math.min(wanted, (wanted * room) / Math.max(measure(text, wanted, bold), 0.01));

  for (let first = 0; first < columns.length; first += across) {
    const shapes = [];
    const text = (value, x, y, height, align, bold, color) => shapes.push({ kind: "text", value, x, y, size: height, align, bold, color, width: measure(value, height, bold) });
    const titleSize = fit(sheet.title, 17, PAGE.width - MARGIN * 2, true);
    text(sheet.title, PAGE.width / 2, MARGIN + 18, titleSize, "center", true, INK);

    columns.slice(first, first + across).forEach((column, c) => {
      const left = MARGIN + c * (width + GAP), top = MARGIN + TITLE_HEIGHT;
      const number = size * 1.9, dash = size, step = Math.min((width - number - dash) / bubbles, size * 1.5);
      const start = left + (width - number - dash - step * bubbles) / 2, answers = start + number, radius = size * 0.36, letter = size * 0.4;
      let y = top, shade = false;

      for (const row of column) {
        const high = heightOf(row, pitch), middle = y + high / 2;
        if (row.heading) {
          shapes.push({ kind: "rect", x: left, y, width, height: high, fill: HEAD });
          const wanted = Math.min(size * 0.55, 15);
          const headSize = fit(row.heading, wanted, width - 10, true);
          text(row.heading, left + width / 2, middle + headSize * 0.36, headSize, "center", true, "#ffffff");
          shade = false;
        } else {
          const { item } = row, blank = item.options ? !item.options.some(o => o.chosen) : !item.text;
          if (shade) shapes.push({ kind: "rect", x: left, y, width, height: high, fill: TINT });
          shade = !shade;
          text(String(item.number), answers - size * 0.45, middle + size * 0.17, size * 0.48, "right", true, INK);
          if (item.options) item.options.forEach((option, k) => {
            const x = answers + step * (k + 0.5);
            shapes.push({ kind: "circle", x, y: middle, radius, fill: option.chosen ? INK : "#ffffff", stroke: option.chosen ? INK : LINE });
            text(option.name, x, middle + letter * 0.36, letter, "center", option.chosen, option.chosen ? "#ffffff" : HEAD);
          });
          else {
            const inset = step / 2 - radius, box = step * bubbles - inset * 2;
            shapes.push({ kind: "rect", x: answers + inset, y: middle - radius, width: box, height: radius * 2, fill: "#ffffff", stroke: LINE });
            if (item.text) { const own = fit(item.text, size * 0.46, box - 6, true); text(item.text, answers + inset + box / 2, middle + own * 0.36, own, "center", true, INK); }
          }
          if (blank) text("-", answers + step * bubbles + dash * 0.4, middle + size * 0.17, size * 0.6, "center", true, INK);
        }
        y += high;
      }
      shapes.push({ kind: "rect", x: left, y: top, width, height: y - top, stroke: LINE });
    });
    pages.push(shapes);
  }
  return pages;
}
