export function createExamState(
  questions = []
) {
  return {
    currentQuestionIndex: 0,

    questions: questions.map(
      (question, index) => ({
        ...question,

        /*
         * Question 1 is displayed immediately
         * when the test starts, therefore it
         * has already been visited.
         */
        visited: index === 0,

        /*
         * Initial answer state depends on
         * question type.
         *
         * multiple-correct:
         *   [0, 2]
         *
         * matching:
         *   {
         *     A: ["P", "R"],
         *     B: ["Q"]
         *   }
         */
        selectedAnswer:
          question.type ===
          "multiple-correct"
            ? []
            : question.type ===
                "matching"
              ? {}
              : null,

        markedForReview: false,
      })
    ),
  };
}