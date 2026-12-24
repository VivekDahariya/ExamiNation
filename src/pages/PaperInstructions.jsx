import { useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";

import FullScreenButton from "../components/FullScreenButton";
import PaperMissing from "../components/PaperMissing";
import { sampleOf } from "../exams/samplePapers";
import { enterFullScreen, leaveFullScreen } from "../utils/fullScreen";
import { groupSections } from "../utils/paperSections";
import { QUESTION_STATUS, STATUS_LEGEND } from "../utils/questionState";
import { hasProgress } from "../utils/testProgress";
import { useUploadedPaper } from "../utils/useUploadedPaper";

import "./ExamTest.css";
import "./PaperInstructions.css";

/* What each colour of the palette says about a question. */
const STATUS_MEANING = {
  [QUESTION_STATUS.UNVISITED]: "You have not visited the question yet.",
  [QUESTION_STATUS.UNANSWERED]: "You have visited the question but not answered it.",
  [QUESTION_STATUS.ANSWERED]: "You have answered the question.",
  [QUESTION_STATUS.MARKED]: "You have not answered the question, but marked it for review.",
  [QUESTION_STATUS.ANSWERED_MARKED]: "You have answered the question and marked it for review. The answer counts as given.",
};

const ANSWER_TYPES = [
  ["single-correct", "One correct option", "Click the option you choose. Clicking another option changes your answer."],
  ["multiple-correct", "One or more correct options", "Click every option you choose. Click an option again to remove it."],
  ["numerical", "Number answer", "Enter the number with the number pad on the screen."],
  ["matching", "Column matching", "In the table, tick every match you choose for each entry."],
];

const minutes = count => `${count} ${count === 1 ? "minute" : "minutes"}`;

function PaperInstructions() {
  const { examId, paperId } = useParams();
  const navigate = useNavigate();
  const paper = useUploadedPaper(paperId);
  const [agreed, setAgreed] = useState(false);

  const sample = sampleOf(paperId);
  const test = `/exams/${examId}/papers/${paperId}/test`;

  if (!paper) return <PaperMissing loading={paper === undefined} />;

  // the clock of this test is already going
  if (hasProgress(paperId)) return <Navigate replace to={test} />;

  const sections = groupSections(paper.questions);
  const types = new Set(paper.questions.map(question => question.type));

  function begin() {
    enterFullScreen();
    navigate(test, { replace: true, state: { begun: true } });
  }

  return (
    <div className="exam-page">
      <header className="exam-header">
        <div>
          <h1>ExamiNation</h1>
          <p>{paper.title}</p>
        </div>

        <div className="exam-tools">
          <FullScreenButton />
          <Link to={sample ? "/" : "/upload"} onClick={leaveFullScreen}>Exit</Link>
        </div>
      </header>

      <main className="instructions">
        <h2>Instructions</h2>
        <p>Please read these instructions carefully. The clock starts only when you press “I am ready to begin”.</p>

        <h3>The paper</h3>
        <ol>
          <li>You have <strong>{minutes(paper.durationMinutes)}</strong> for <strong>{paper.questions.length} questions</strong>.</li>
          <li>The clock at the top right shows the time left. When it reaches zero, the test is submitted by itself.</li>
          <li>The clock does not stop if you refresh or close the page. Your answers stay saved in this browser, so you can come back and continue.</li>
        </ol>

        {sample && (
          <p>
            This paper is only for demo. We do not own it: the questions belong to {sample.owner}. Source of the
            PDF: {sample.source}.
          </p>
        )}

        <table>
          <thead><tr><th>Section</th><th>Questions</th></tr></thead>
          <tbody>
            {sections.map(section => (
              <tr key={section.items[0].index}><td>{section.label}</td><td>{section.items.length}</td></tr>
            ))}
          </tbody>
        </table>

        <h3>Question palette</h3>
        <p>The palette on the right shows the status of every question:</p>
        <ul className="instructions-status">
          {STATUS_LEGEND.map(([status, label]) => (
            <li key={status}>
              <span className={`palette-mark ${status}`} aria-hidden="true" />
              <span><strong>{label}:</strong> {STATUS_MEANING[status]}</span>
            </li>
          ))}
        </ul>

        <h3>Moving between questions</h3>
        <ol>
          <li>Click a number in the palette to go straight to that question, or a section name at the top to open that section.</li>
          <li><strong>Save &amp; Next</strong> goes to the next question and removes a review mark.</li>
          <li><strong>Save &amp; Mark for Review</strong> and <strong>Mark for Review &amp; Next</strong> mark the question so you can find it again, then go to the next one.</li>
          <li><strong>&lt;&lt; Back</strong> and <strong>Next &gt;&gt;</strong> only move. They change nothing.</li>
        </ol>

        <h3>Answering</h3>
        <ol>
          {ANSWER_TYPES.filter(([type]) => types.has(type)).map(([type, label, how]) => (
            <li key={type}><strong>{label}:</strong> {how}</li>
          ))}
          <li>Your answer is kept as soon as you enter it. <strong>Clear</strong> removes it.</li>
        </ol>

        <h3>Submitting</h3>
        <ol>
          <li>Press <strong>Submit</strong> when you have finished. You cannot change your answers after that.</li>
          <li>You then get an answer sheet with every answer you chose, to compare with the answer key yourself.</li>
        </ol>
      </main>

      <footer className="instructions-begin">
        <label>
          <input type="checkbox" checked={agreed} onChange={event => setAgreed(event.target.checked)} />
          I have read and understood the instructions.
        </label>

        <button type="button" disabled={!agreed} onClick={begin}>I am ready to begin</button>
      </footer>
    </div>
  );
}

export default PaperInstructions;
