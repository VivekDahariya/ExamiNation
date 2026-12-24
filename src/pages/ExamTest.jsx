import { useEffect, useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import ContentRenderer from "../components/questions/ContentRenderer";
import QuestionRenderer from "../components/questions/QuestionRenderer";

import { formatTime } from "../utils/formatTime";

import { exams } from "../exams/registry";
import { isSample } from "../exams/samplePapers";

import { createSheet } from "../utils/answerSheet";
import { groupSections } from "../utils/paperSections";
import { useUploadedPaper } from "../utils/useUploadedPaper";
import PaperMissing from "../components/PaperMissing";
import FullScreenButton from "../components/FullScreenButton";
import { leaveFullScreen } from "../utils/fullScreen";
import {
  clearProgress,
  hasProgress,
  loadProgress,
  restoreProgress,
  saveProgress,
} from "../utils/testProgress";
import { createExamState } from "../utils/createExamState";

import {
  getQuestionStatus,
  QUESTION_STATUS,
  STATUS_LEGEND,
} from "../utils/questionState";

import "./ExamTest.css";


/* ================= QUESTION CONTEXT ================= */

/*
 * Passage / shared-context data is intentionally independent
 * from the child's answer type.
 *
 * A child question remains:
 *
 * - single-correct
 * - multiple-correct
 * - numerical
 *
 * while context carries the shared passage/paragraph.
 *
 * normalizeQuestion() normally provides both:
 *
 *   question.context
 *   question.contexts
 *
 * where `context` is the primary context and is also present
 * inside `contexts`.
 *
 * Therefore we prefer the singular context and only fall back
 * to contexts when the singular form is absent. This prevents
 * rendering the same passage twice.
 */
function getQuestionContexts(
  question
) {
  if (
    question?.context &&
    typeof question.context ===
      "object"
  ) {
    return [
      question.context,
    ];
  }

  if (
    Array.isArray(
      question?.contexts
    )
  ) {
    return question.contexts.filter(
      context =>
        context &&
        typeof context ===
          "object"
    );
  }

  return [];
}


/* One row per subject: how many questions are in each palette state. */
function summarize(questions) {
  const rows = new Map();

  for (const question of questions) {
    const row = rows.get(question.subject) ?? { subject: question.subject, total: 0 };
    const status = getQuestionStatus(question);

    row.total += 1;
    row[status] = (row[status] ?? 0) + 1;
    rows.set(question.subject, row);
  }

  return [...rows.values()];
}


/** Whole seconds until a moment, never less than none. */
function secondsUntil(moment) {
  return Math.max(0, Math.ceil((moment - Date.now()) / 1000));
}


function ExamRunner({ paper }) {
  const { examId } = useParams();
  const navigate = useNavigate();

  const exam = exams.find(
    (item) => item.id === examId
  );

  const { questions } = paper;

  const durationMinutes =
    paper.durationMinutes ??
    exam?.duration ??
    0;

  // a test that was left without submitting goes on where it was
  const runningId = paper.id;

  const [saved] = useState(() =>
    runningId
      ? loadProgress(runningId, questions?.length ?? 0)
      : null
  );

  const [endsAt] = useState(
    () => saved?.endsAt ?? Date.now() + durationMinutes * 60 * 1000
  );

  const [timeLeft, setTimeLeft] = useState(() =>
    secondsUntil(endsAt)
  );

  const [examState, setExamState] = useState(() => {
    const fresh = createExamState(questions || []);

    return saved ? restoreProgress(fresh, saved) : fresh;
  });

  const [
    showSubmitConfirmation,
    setShowSubmitConfirmation,
  ] = useState(false);

  const [hasSubmitted, setHasSubmitted] =
    useState(false);

  /* ================= SUBMIT ================= */

  function submitExam() {
    if (!exam || hasSubmitted) {
      return;
    }

    setHasSubmitted(true);

    if (runningId) {
      clearProgress(runningId);
    }

    // the paper is not marked: the finish page counts what was done
    const result = { summary: summarize(examState.questions), sheet: createSheet(paper.title, groupSections(examState.questions)) };

    leaveFullScreen();

    navigate(`/exams/${examId}/result`, {
      replace: true,

      state: {
        result,
        examName: exam.name,
        sample: isSample(paper.id),
      },
    });
  }

  /* ================= TIMER ================= */

  useEffect(() => {
    if (!exam) {
      return;
    }

    const timer = setInterval(() => {
      const left = secondsUntil(endsAt);

      setTimeLeft(left);

      if (left === 0) {
        clearInterval(timer);
      }
    }, 1000);

    return () => {
      clearInterval(timer);
    };
  }, [exam, endsAt]);

  /* ================= KEEP PROGRESS ================= */

  useEffect(() => {
    if (runningId && !hasSubmitted) {
      saveProgress(runningId, examState, endsAt);
    }
  }, [runningId, hasSubmitted, examState, endsAt]);

  /* ================= AUTO SUBMIT ================= */

  useEffect(() => {
    if (
      exam &&
      timeLeft === 0 &&
      !hasSubmitted
    ) {
      submitExam();
    }
  }, [timeLeft, exam, hasSubmitted]);

  /* ================= INVALID EXAM ================= */

  if (!exam || !questions) {
    return (
      <main>
        <h1>Exam configuration unavailable</h1>

        <Link to="/">
          Back to ExamiNation
        </Link>
      </main>
    );
  }

  if (
    !examState.questions ||
    examState.questions.length === 0
  ) {
    return (
      <main>
        <h1>No questions available</h1>

        <Link to="/">
          Back to ExamiNation
        </Link>
      </main>
    );
  }

  const currentQuestion =
    examState.questions[
      examState.currentQuestionIndex
    ];

  if (!currentQuestion) {
    return (
      <main>
        <h1>Question unavailable</h1>

        <Link to="/">
          Back to ExamiNation
        </Link>
      </main>
    );
  }

  // a question shown as printed already carries its number inside the picture
  const printed = currentQuestion.metadata;
  const printedNumber =
    printed?.mode === "text"
      ? printed.label ?? `${printed.number}.`
      : null;

  const sections = groupSections(examState.questions);
  const currentSection = sections.find((section) =>
    section.items.some(
      (item) => item.index === examState.currentQuestionIndex
    )
  );
  const currentNumber = currentSection.items.find(
    (item) => item.index === examState.currentQuestionIndex
  ).number;

  const isAnswered = [
    QUESTION_STATUS.ANSWERED,
    QUESTION_STATUS.ANSWERED_MARKED,
  ].includes(getQuestionStatus(currentQuestion));

  const currentContexts =
    getQuestionContexts(
      currentQuestion
    );

  /* ================= SELECT ANSWER ================= */

  function selectAnswer(answer) {
    setExamState((previousState) => {
      const updatedQuestions = [
        ...previousState.questions,
      ];

      const currentIndex =
        previousState.currentQuestionIndex;

      const question =
        updatedQuestions[currentIndex];

      /* ---------- MATCHING ---------- */

      if (
        question.type ===
        "matching"
      ) {
        const {
          leftId,
          rightId,
        } =
          answer ?? {};

        if (
          !leftId ||
          !rightId
        ) {
          return previousState;
        }

        const currentAnswers =
          question.selectedAnswer &&
          typeof question.selectedAnswer ===
            "object" &&
          !Array.isArray(
            question.selectedAnswer
          )
            ? question.selectedAnswer
            : {};

        const currentRow =
          Array.isArray(
            currentAnswers[
              leftId
            ]
          )
            ? currentAnswers[
                leftId
              ]
            : [];

        const alreadySelected =
          currentRow.includes(
            rightId
          );

        const updatedRow =
          alreadySelected
            ? currentRow.filter(
                value =>
                  value !==
                  rightId
              )
            : [
                ...currentRow,
                rightId,
              ];

        const updatedAnswer = {
          ...currentAnswers,
        };

        if (
          updatedRow.length > 0
        ) {
          updatedAnswer[
            leftId
          ] = updatedRow;
        } else {
          delete updatedAnswer[
            leftId
          ];
        }

        updatedQuestions[
          currentIndex
        ] = {
          ...question,

          visited: true,

          selectedAnswer:
            updatedAnswer,

          markedForReview:
            false,
        };
      }

      /* ---------- MULTIPLE CORRECT ---------- */ 

      else if (
        question.type ===
        "multiple-correct"
      ) {
        const currentAnswers =
          Array.isArray(question.selectedAnswer)
            ? question.selectedAnswer
            : [];

        const alreadySelected =
          currentAnswers.includes(answer);

        const updatedAnswers =
          alreadySelected
            ? currentAnswers.filter(
                (item) => item !== answer
              )
            : [
                ...currentAnswers,
                answer,
              ];

        updatedQuestions[currentIndex] = {
          ...question,

          visited: true,

          selectedAnswer:
            updatedAnswers,

          markedForReview: false,
        };
      }

      /* ---------- NUMERICAL ---------- */

      else if (
        question.type === "numerical"
      ) {
        updatedQuestions[currentIndex] = {
          ...question,

          visited: true,

          /*
           * Keep the value as a string
           * while the candidate is typing.
           *
           * Examples:
           *
           * "-"
           * "1."
           * "-1.5"
           */
          selectedAnswer:
            answer === ""
              ? null
              : String(answer),

          markedForReview: false,
        };
      }

      /* ---------- SINGLE CORRECT ---------- */

      else {
        updatedQuestions[currentIndex] = {
          ...question,

          visited: true,

          selectedAnswer: answer,

          markedForReview: false,
        };
      }

      return {
        ...previousState,
        questions: updatedQuestions,
      };
    });
  }

  /* ================= NAVIGATION ================= */

  function goToQuestion(index) {
    if (
      index < 0 ||
      index >= examState.questions.length
    ) {
      return;
    }

    setExamState((previousState) => {
      const updatedQuestions = [
        ...previousState.questions,
      ];

      updatedQuestions[index] = {
        ...updatedQuestions[index],
        visited: true,
      };

      return {
        ...previousState,

        currentQuestionIndex: index,

        questions: updatedQuestions,
      };
    });
  }

  /* ================= CLEAR RESPONSE ================= */

  function clearResponse() {
    setExamState((previousState) => {
      const updatedQuestions = [
        ...previousState.questions,
      ];

      const currentIndex =
        previousState.currentQuestionIndex;

      const question =
        updatedQuestions[currentIndex];

      updatedQuestions[currentIndex] = {
        ...question,

        visited: true,

        selectedAnswer:
          question.type ===
          "multiple-correct"
            ? []
            : question.type ===
                "matching"
              ? {}
              : null,

        /*
         * IMPORTANT:
         * Clearing an answer does NOT clear
         * Mark for Review.
         */
        markedForReview:
          question.markedForReview,
      };

      return {
        ...previousState,
        questions: updatedQuestions,
      };
    });
  }

  /* ================= SAVE / MARK, THEN NEXT ================= */

  /*
   * Saving takes a mark away, marking sets it. An answer that was
   * given is kept in both cases. On the last question the test
   * stays where it is.
   */
  function finishQuestion(markedForReview) {
    setExamState((previousState) => {
      const index = previousState.currentQuestionIndex;
      const nextIndex = Math.min(
        index + 1,
        previousState.questions.length - 1
      );

      return {
        ...previousState,
        currentQuestionIndex: nextIndex,
        questions: previousState.questions.map((question, i) => {
          if (i === index) {
            return { ...question, visited: true, markedForReview };
          }

          return i === nextIndex
            ? { ...question, visited: true }
            : question;
        }),
      };
    });
  }

  function nextQuestion() {
    const nextIndex =
      examState.currentQuestionIndex + 1;

    if (
      nextIndex <
      examState.questions.length
    ) {
      goToQuestion(nextIndex);
    }
  }

  /* ================= PREVIOUS ================= */

  function previousQuestion() {
    const previousIndex =
      examState.currentQuestionIndex - 1;

    if (previousIndex >= 0) {
      goToQuestion(previousIndex);
    }
  }

  /* ================= SUBMIT MODAL ================= */

  function handleSubmit() {
    setShowSubmitConfirmation(true);
  }

  function cancelSubmit() {
    setShowSubmitConfirmation(false);
  }

  function confirmSubmit() {
    setShowSubmitConfirmation(false);
    submitExam();
  }

  const isFirstQuestion =
    examState.currentQuestionIndex === 0;

  const isLastQuestion =
    examState.currentQuestionIndex ===
    examState.questions.length - 1;

  /* ================= RENDER ================= */

  return (
    <div className="exam-page exam-page-typeset">

      {/* ================= HEADER ================= */}

      <header className="exam-header">
        <div>
          <h1>ExamiNation</h1>

          <p>
            {paper.title}
          </p>
        </div>

        <div className="exam-tools">
          <FullScreenButton />

          <Link to="/" onClick={leaveFullScreen}>
            Exit
          </Link>

          <div className="exam-timer">
            <span>Time Left</span>

            <strong>
              {formatTime(timeLeft)}
            </strong>
          </div>
        </div>
      </header>

      {/* ================= SECTIONS ================= */}

      {sections.length > 1 && (
        <nav className="exam-sections" aria-label="Sections">
          {sections.map((section) => (
            <button
              type="button"
              key={section.items[0].question.id}
              className={section === currentSection ? "active" : ""}
              aria-current={section === currentSection ? "true" : undefined}
              onClick={() => goToQuestion(section.items[0].index)}
            >
              {section.label}
            </button>
          ))}
        </nav>
      )}

      {/* ================= BODY ================= */}

      <div className="exam-body">

        {/* ================= QUESTION AREA ================= */}

        <section className="question-area">

          <div className="question-header">
            <span>
              {currentSection.label}
            </span>

            <strong>
              Question{" "}
              {currentNumber}
            </strong>
          </div>

          {/* a new question starts at its top again */}
          <div className="question-content" key={currentQuestion.id}>

            {/* ================= SHARED CONTEXT / PASSAGE ================= */}

            {currentContexts.length > 0 && (
              <div
                className="question-context"
                data-context-count={
                  currentContexts.length
                }
              >
                {currentContexts.map(
                  (context, index) => (
                    <section
                      className="question-context-block"
                      key={
                        context.id ??
                        `context-${index}`
                      }
                      data-context-id={
                        context.id ??
                        undefined
                      }
                      data-context-type={
                        context.type ??
                        "passage"
                      }
                    >
                      <div className="question-context-header">
                        <strong>
                          {context.label ??
                            (
                              context.type ===
                              "passage"
                                ? "Passage"
                                : "Context"
                            )}
                        </strong>

                        {context.number !==
                          null &&
                          context.number !==
                            undefined && (
                            <span>
                              {" "}
                              {context.number}
                            </span>
                          )}
                      </div>

                      <div className="question-context-content">
                        <ContentRenderer
                          content={
                            context.content
                          }
                        />
                      </div>
                    </section>
                  )
                )}
              </div>
            )}

            {/* ================= QUESTION TEXT ================= */}

            <div
              className={
                printedNumber
                  ? "question-text question-numbered"
                  : "question-text"
              }
            >
              {printedNumber && (
                <strong className="question-number">
                  {printedNumber}
                </strong>
              )}

              <div className="question-body">
                <ContentRenderer
                  content={
                    currentQuestion.question
                  }
                />
              </div>
            </div>

            {/* ================= ANSWER AREA ================= */}

            <QuestionRenderer
              question={currentQuestion}
              onAnswer={selectAnswer}
            />

          </div>

          {/* ================= ACTIONS ================= */}

          <div className="question-actions">

            <div className="question-actions-row">
              <button
                type="button"
                className="action-save"
                onClick={() => finishQuestion(false)}
              >
                Save & Next
              </button>

              <button
                type="button"
                onClick={clearResponse}
              >
                Clear
              </button>

              <button
                type="button"
                className="action-save-mark"
                onClick={() => finishQuestion(true)}
                disabled={!isAnswered}
              >
                Save & Mark for Review
              </button>

              <button
                type="button"
                className="action-mark"
                onClick={() => finishQuestion(true)}
              >
                Mark for Review & Next
              </button>
            </div>

            <div className="question-actions-row">
              <button
                type="button"
                onClick={previousQuestion}
                disabled={isFirstQuestion}
              >
                &lt;&lt; Back
              </button>

              <button
                type="button"
                onClick={nextQuestion}
                disabled={isLastQuestion}
              >
                Next &gt;&gt;
              </button>

              <button
                type="button"
                className="action-submit"
                onClick={handleSubmit}
              >
                Submit
              </button>
            </div>

          </div>
        </section>

        {/* ================= QUESTION PALETTE ================= */}

        <aside className="question-palette">

          <h2>
            Question Palette
          </h2>

          <div className="palette-legend">
            {STATUS_LEGEND.map(([status, label]) => (
              <div key={status}>
                <span className={`palette-mark ${status}`}>
                  {currentSection.items.filter(
                    ({ question }) => getQuestionStatus(question) === status
                  ).length}
                </span>
                {label}
              </div>
            ))}
          </div>

          <p className="palette-section">
            {currentSection.label}
          </p>

          <div className="palette-grid">
            {currentSection.items.map(
              ({ question, index, number }) => (
                <button
                  type="button"
                  key={question.id}
                  className={`palette-mark ${getQuestionStatus(question)}`}
                  aria-current={
                    question === currentQuestion ? "true" : undefined
                  }
                  onClick={() =>
                    goToQuestion(index)
                  }
                >
                  {number}
                </button>
              )
            )}
          </div>

        </aside>
      </div>

      {/* ================= SUBMIT CONFIRMATION ================= */}

      {showSubmitConfirmation && (
        <div className="submit-overlay">

          <div className="submit-dialog">

            <h2>
              Submit Exam?
            </h2>

            <p>
              Are you sure you want to
              submit your exam?
            </p>

            <p>
              You will not be able to change
              your answers after submission.
            </p>

            <div className="submit-dialog-actions">

              <button
                type="button"
                onClick={cancelSubmit}
              >
                Continue Exam
              </button>

              <button
                type="button"
                onClick={confirmSubmit}
              >
                Submit Exam
              </button>

            </div>
          </div>
        </div>
      )}

    </div>
  );
}

/* ================= UPLOADED PAPERS ================= */

/*
 * The runner is mounted only once the paper is available, so its
 * initial state is always complete. The clock starts with it, so a
 * test that is not running yet begins on the instructions page.
 */
function UploadedTest() {
  const { examId, paperId } = useParams();
  const { state } = useLocation();
  const paper = useUploadedPaper(paperId);

  const [begun] = useState(
    () => Boolean(state?.begun) || hasProgress(paperId)
  );

  if (!paper) {
    return <PaperMissing loading={paper === undefined} />;
  }

  if (!begun) {
    return (
      <Navigate
        replace
        to={`/exams/${examId}/papers/${paperId}/instructions`}
      />
    );
  }

  return <ExamRunner paper={paper} />;
}

function ExamTest() {
  const { paperId } = useParams();

  return <UploadedTest key={paperId} />;
}

export default ExamTest;
