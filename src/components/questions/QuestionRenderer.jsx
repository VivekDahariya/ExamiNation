import ContentRenderer from "./ContentRenderer";
import NumericalInput from "./NumericalInput";


function renderOptionContent(
  option
) {
  /*
   * NEW FORMAT
   */
  if (
    Array.isArray(
      option.content
    )
  ) {
    return (
      <ContentRenderer
        content={
          option.content
        }
      />
    );
  }

  /*
   * CURRENT / LEGACY FORMAT
   */
  if (
    typeof option.text ===
      "string" ||
    Array.isArray(
      option.images
    ) ||
    Array.isArray(
      option.formulas
    )
  ) {
    return (
      <ContentRenderer
        content={{
          text:
            option.text || "",

          images:
            option.images || [],

          formulas:
            option.formulas || [],
        }}
      />
    );
  }

  if (
    typeof option.text ===
    "string"
  ) {
    return option.text;
  }

  return null;
}


/* =========================================================
   MATCHING
========================================================= */

function MatchingRenderer({
  question,
  onAnswer,
}) {
  const matching =
    question.matching ?? {};

  const left =
    Array.isArray(
      matching.left
    )
      ? matching.left
      : [];

  const right =
    Array.isArray(
      matching.right
    )
      ? matching.right
      : [];

  const selectedAnswer =
    question.selectedAnswer &&
    typeof question.selectedAnswer ===
      "object" &&
    !Array.isArray(
      question.selectedAnswer
    )
      ? question.selectedAnswer
      : {};


  if (
    left.length === 0 ||
    right.length === 0
  ) {
    return (
      <p>
        Matching data unavailable.
      </p>
    );
  }


  return (
    <div className="matching-question">

      {/* ================= INSTRUCTION ================= */}

      <p className="matching-instruction">
        Match the entries in{" "}
        <strong>
          {matching.leftLabel ??
            "Column I"}
        </strong>{" "}
        with the appropriate entries in{" "}
        <strong>
          {matching.rightLabel ??
            "Column II"}
        </strong>
        {matching.allowMultiplePerLeft !==
          false
          ? ". One or more matches may be selected for each row."
          : "."}
      </p>


      {/* ================= REFERENCE COLUMNS ================= */}

      {[...left, ...right].some(
        item => item.content?.length > 0
      ) && (
      <div className="matching-reference">

        {/* ---------- COLUMN I ---------- */}

        <section className="matching-reference-column">
          <h3>
            {matching.leftLabel ??
              "Column I"}
          </h3>

          <div className="matching-reference-list">
            {left.map(
              item => (
                <div
                  className="matching-reference-item"
                  key={
                    item.id
                  }
                >
                  <div className="matching-reference-id">
                    ({item.id})
                  </div>

                  <div className="matching-reference-content">
                    <ContentRenderer
                      content={
                        item.content
                      }
                    />
                  </div>
                </div>
              )
            )}
          </div>
        </section>


        {/* ---------- COLUMN II ---------- */}

        <section className="matching-reference-column">
          <h3>
            {matching.rightLabel ??
              "Column II"}
          </h3>

          <div className="matching-reference-list">
            {right.map(
              item => (
                <div
                  className="matching-reference-item"
                  key={
                    item.id
                  }
                >
                  <div className="matching-reference-id">
                    ({item.id})
                  </div>

                  <div className="matching-reference-content">
                    <ContentRenderer
                      content={
                        item.content
                      }
                    />
                  </div>
                </div>
              )
            )}
          </div>
        </section>

      </div>


      )}

      {/* ================= RESPONSE MATRIX ================= */}

      <div className="matching-response-section">

        <div className="matching-response-title">
          Select your matches
        </div>

        <div className="matching-matrix-wrapper">

          <table className="matching-matrix">

            <thead>
              <tr>
                <th
                  className="matching-matrix-corner"
                  aria-label={
                    matching.leftLabel ??
                    "Column I"
                  }
                />

                {right.map(
                  rightItem => (
                    <th
                      key={
                        rightItem.id
                      }
                      scope="col"
                    >
                      {rightItem.id}
                    </th>
                  )
                )}
              </tr>
            </thead>


            <tbody>
              {left.map(
                leftItem => {
                  const selected =
                    Array.isArray(
                      selectedAnswer[
                        leftItem.id
                      ]
                    )
                      ? selectedAnswer[
                          leftItem.id
                        ]
                      : [];

                  return (
                    <tr
                      key={
                        leftItem.id
                      }
                    >
                      <th
                        scope="row"
                      >
                        {leftItem.id}
                      </th>

                      {right.map(
                        rightItem => {
                          const checked =
                            selected.includes(
                              rightItem.id
                            );

                          return (
                            <td
                              key={
                                rightItem.id
                              }
                            >
                              <label
                                className={`matching-choice ${
                                  checked
                                    ? "selected"
                                    : ""
                                }`}
                                aria-label={`Match ${leftItem.id} with ${rightItem.id}`}
                              >
                                <input
                                  type="checkbox"
                                  checked={
                                    checked
                                  }
                                  onChange={() =>
                                    onAnswer({
                                      leftId:
                                        leftItem.id,

                                      rightId:
                                        rightItem.id,
                                    })
                                  }
                                />

                                <span
                                  className="matching-choice-indicator"
                                  aria-hidden="true"
                                />
                              </label>
                            </td>
                          );
                        }
                      )}
                    </tr>
                  );
                }
              )}
            </tbody>

          </table>

        </div>
      </div>

    </div>
  );
}


/* =========================================================
   QUESTION RENDERER
========================================================= */

function QuestionRenderer({
  question,
  onAnswer,
}) {

  /* =======================================================
     SINGLE CORRECT
  ======================================================= */

  if (
    question.type ===
    "single-correct"
  ) {
    return (
      <div className="options">
        {question.options.map(
          (
            option,
            optionIndex
          ) => {
            const selected =
              question.selectedAnswer ===
              optionIndex;

            return (
              <label
                key={option.id}
                className={`option ${
                  selected
                    ? "selected"
                    : ""
                }`}
              >
                <input
                  type="radio"
                  name={
                    question.id
                  }
                  checked={
                    selected
                  }
                  onChange={() =>
                    onAnswer(
                      optionIndex
                    )
                  }
                />

                <span className="option-label">
                  <strong>
                    {option.label ?? option.id}.
                  </strong>

                  {renderOptionContent(
                    option
                  )}
                </span>
              </label>
            );
          }
        )}
      </div>
    );
  }


  /* =======================================================
     MULTIPLE CORRECT
  ======================================================= */

  if (
    question.type ===
    "multiple-correct"
  ) {
    const selectedAnswers =
      Array.isArray(
        question.selectedAnswer
      )
        ? question.selectedAnswer
        : [];

    return (
      <div className="options">
        {question.options.map(
          (
            option,
            optionIndex
          ) => {
            const selected =
              selectedAnswers.includes(
                optionIndex
              );

            return (
              <label
                key={option.id}
                className={`option ${
                  selected
                    ? "selected"
                    : ""
                }`}
              >
                <input
                  type="checkbox"
                  checked={
                    selected
                  }
                  onChange={() =>
                    onAnswer(
                      optionIndex
                    )
                  }
                />

                <span className="option-label">
                  <strong>
                    {option.label ?? option.id}.
                  </strong>

                  {renderOptionContent(
                    option
                  )}
                </span>
              </label>
            );
          }
        )}
      </div>
    );
  }


  /* =======================================================
     MATCHING
  ======================================================= */

  if (
    question.type ===
    "matching"
  ) {
    return (
      <MatchingRenderer
        question={
          question
        }
        onAnswer={
          onAnswer
        }
      />
    );
  }


  /* =======================================================
     NUMERICAL
  ======================================================= */

  if (
    question.type ===
    "numerical"
  ) {
    return (
      <NumericalInput
        value={question.selectedAnswer}
        onChange={onAnswer}
      />
    );
  }


  return (
    <p>
      Unsupported question type:{" "}
      {question.type}
    </p>
  );
}


export default QuestionRenderer;