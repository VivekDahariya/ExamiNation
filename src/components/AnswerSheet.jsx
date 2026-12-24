import { useMemo } from "react";
import { layoutSheet, PAGE } from "../utils/answerSheet";
import { writePdf } from "../utils/writePdf";
import "./AnswerSheet.css";

const FONT = "Helvetica, Arial, 'Liberation Sans', sans-serif";
const ANCHOR = { center: "middle", right: "end" };

function createMeasure() {
  const pen = document.createElement("canvas").getContext("2d");

  return (text, size, bold) => {
    pen.font = `${bold ? "bold " : ""}100px ${FONT}`;
    return (pen.measureText(text).width * size) / 100;
  };
}

function Shape({ shape }) {
  const { kind, x, y } = shape, paint = { fill: shape.fill ?? "none", stroke: shape.stroke ?? "none", strokeWidth: 0.7 };

  if (kind === "circle") return <circle cx={x} cy={y} r={shape.radius} {...paint} />;
  if (kind === "rect") return <rect x={x} y={y} width={shape.width} height={shape.height} {...paint} />;

  return (
    <text x={x} y={y} fontSize={shape.size} fontWeight={shape.bold ? 700 : 400} textAnchor={ANCHOR[shape.align]} fill={shape.color}>
      {shape.value}
    </text>
  );
}

function AnswerSheet({ sheet }) {
  const pages = useMemo(() => layoutSheet(sheet, createMeasure()), [sheet]);

  if (!pages.length) return null;

  function download() {
    const url = URL.createObjectURL(writePdf(pages, { ...PAGE, title: sheet.title }));
    const link = document.createElement("a");

    link.href = url;
    link.download = `${sheet.title.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim() || "Answer sheet"}.pdf`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  return (
    <section className="answer-sheet">
      <div className="answer-sheet-bar">
        <h2>Your answers</h2>
        <button type="button" onClick={download}>Download PDF</button>
      </div>

      {pages.map((shapes, i) => (
        <svg key={i} className="answer-sheet-page" viewBox={`0 0 ${PAGE.width} ${PAGE.height}`} fontFamily={FONT} role="img" aria-label={`Answer sheet, page ${i + 1}`}>
          {shapes.map((shape, k) => <Shape key={k} shape={shape} />)}
        </svg>
      ))}
    </section>
  );
}

export default AnswerSheet;
