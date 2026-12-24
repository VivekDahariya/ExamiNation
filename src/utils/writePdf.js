/* Writes pages of circles, boxes and texts as a PDF file. The two fonts used are part of every PDF reader. */

/** Signs outside Latin-1 that the standard fonts have at a place of their own. */
const SPECIAL = { "€": 128, "…": 133, "‘": 145, "’": 146, "“": 147, "”": 148, "•": 149, "–": 150, "—": 151, "™": 153 };

const n = value => String(Math.round(value * 100) / 100);
const color = hex => [1, 3, 5].map(i => n(parseInt(hex.slice(i, i + 2), 16) / 255)).join(" ");

function literal(text) {
  return `(${[...text].map(ch => {
    const code = SPECIAL[ch] ?? ch.codePointAt(0);
    if (code > 255) return "?";
    return code < 32 || code > 126 || "()\\".includes(ch) ? `\\${code.toString(8).padStart(3, "0")}` : ch;
  }).join("")})`;
}

function draw(shape, height) {
  const paint = shape.fill && shape.stroke ? "B" : shape.fill ? "f" : "S";
  const style = `${shape.fill ? `${color(shape.fill)} rg ` : ""}${shape.stroke ? `${color(shape.stroke)} RG 0.7 w ` : ""}`;

  if (shape.kind === "rect") return `${style}${n(shape.x)} ${n(height - shape.y - shape.height)} ${n(shape.width)} ${n(shape.height)} re ${paint}`;

  if (shape.kind === "circle") {
    const { x, radius: r } = shape, y = height - shape.y, k = r * 0.5523;
    const curve = (...points) => `${points.map(n).join(" ")} c`;
    return `${style}${n(x + r)} ${n(y)} m ${curve(x + r, y + k, x + k, y + r, x, y + r)} ${curve(x - k, y + r, x - r, y + k, x - r, y)} ${curve(x - r, y - k, x - k, y - r, x, y - r)} ${curve(x + k, y - r, x + r, y - k, x + r, y)} ${paint}`;
  }

  const left = shape.x - (shape.align === "center" ? shape.width / 2 : shape.align === "right" ? shape.width : 0);
  return `BT ${color(shape.color)} rg /${shape.bold ? "F2" : "F1"} ${n(shape.size)} Tf ${n(left)} ${n(height - shape.y)} Td ${literal(shape.value)} Tj ET`;
}

export function writePdf(pages, { width, height, title }) {
  const font = name => `<< /Type /Font /Subtype /Type1 /BaseFont /${name} /Encoding /WinAnsiEncoding >>`;
  const objects = ["<< /Type /Catalog /Pages 2 0 R >>", "", font("Helvetica"), font("Helvetica-Bold"), `<< /Title ${literal(title)} >>`];
  const kids = pages.map(shapes => {
    const content = shapes.map(shape => draw(shape, height)).join("\n");
    objects.push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${objects.length} 0 R >>`);
    return `${objects.length} 0 R`;
  });
  objects[1] = `<< /Type /Pages /Kids [${kids.join(" ")}] /Count ${pages.length} >>`;

  // everything written is plain ASCII, so characters and bytes are counted alike
  let file = "%PDF-1.4\n";
  const places = objects.map((object, i) => { const at = file.length; file += `${i + 1} 0 obj\n${object}\nendobj\n`; return at; });
  const table = file.length;
  file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${places.map(at => `${String(at).padStart(10, "0")} 00000 n \n`).join("")}`;
  file += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${table}\n%%EOF\n`;
  return new Blob([file], { type: "application/pdf" });
}
