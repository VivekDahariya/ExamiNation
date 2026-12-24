import { Link, useLocation } from "react-router-dom";
import AnswerSheet from "../components/AnswerSheet";
import SitePage from "../components/SitePage";
import { QUESTION_STATUS } from "../utils/questionState";

const COLUMNS = [
  ["Questions", "total"],
  ["Answered", QUESTION_STATUS.ANSWERED],
  ["Not answered", QUESTION_STATUS.UNANSWERED],
  ["Marked for review", QUESTION_STATUS.MARKED],
  ["Answered and marked", QUESTION_STATUS.ANSWERED_MARKED],
  ["Not visited", QUESTION_STATUS.UNVISITED],
];

function ExamSummary({ rows, sheet, sample }) {
  const sum = key => rows.reduce((total, row) => total + (row[key] ?? 0), 0);
  const cell = { padding: "8px 16px", border: "1px solid #c9d1d9", textAlign: "center" };

  return (
    <main style={{ maxWidth: 948, overflowX: "auto" }}>
      <h1>Exam submitted</h1>
      <table style={{ borderCollapse: "collapse", margin: "16px 0 24px" }}>
        <thead>
          <tr>
            <th style={cell}>Subject</th>
            {COLUMNS.map(([label]) => <th key={label} style={cell}>{label}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map(row => (
            <tr key={row.subject}>
              <th style={cell}>{row.subject}</th>
              {COLUMNS.map(([label, key]) => <td key={label} style={cell}>{row[key] ?? 0}</td>)}
            </tr>
          ))}
          <tr>
            <th style={cell}>Total</th>
            {COLUMNS.map(([label, key]) => <th key={label} style={cell}>{sum(key)}</th>)}
          </tr>
        </tbody>
      </table>
      {sheet && <AnswerSheet sheet={sheet} />}
      <p style={{ marginTop: 32 }}>
        {sample
          ? <Link to="/" className="site-button">Try another paper</Link>
          : <Link to="/upload" className="site-button">Back to your papers</Link>}
      </p>
    </main>
  );
}

function ExamResult() {
  const location = useLocation();

  const { result, sample } = location.state ?? {};

  return (
    <SitePage>
      {result
        ? <ExamSummary rows={result.summary} sheet={result.sheet} sample={sample} />
        : (
          <main>
            <h1>Result unavailable</h1>
            <p>A result is shown once, right after a test is submitted.</p>
            <Link to="/" className="site-button">Back to the papers</Link>
          </main>
        )}
    </SitePage>
  );
}

export default ExamResult;