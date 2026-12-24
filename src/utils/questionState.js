export const QUESTION_STATUS = {
  UNVISITED: "unvisited",
  UNANSWERED: "unanswered",
  ANSWERED: "answered",
  MARKED: "marked",
  ANSWERED_MARKED:
    "answered-marked",
};


function matchingHasAnswer(
  selectedAnswer
) {
  if (
    !selectedAnswer ||
    typeof selectedAnswer !==
      "object" ||
    Array.isArray(
      selectedAnswer
    )
  ) {
    return false;
  }

  return Object.values(
    selectedAnswer
  ).some(
    matches =>
      Array.isArray(matches) &&
      matches.length > 0
  );
}


export function getQuestionStatus(
  question
) {
  let hasAnswer = false;

  if (
    question.type ===
    "matching"
  ) {
    hasAnswer =
      matchingHasAnswer(
        question.selectedAnswer
      );
  } else if (
    Array.isArray(
      question.selectedAnswer
    )
  ) {
    hasAnswer =
      question.selectedAnswer
        .length > 0;
  } else if (
    question.type ===
    "numerical"
  ) {
    // a minus or a point alone is not a number yet
    hasAnswer = /\d/.test(
      question.selectedAnswer ?? ""
    );
  } else {
    hasAnswer =
      question.selectedAnswer !==
        null &&
      question.selectedAnswer !==
        undefined &&
      question.selectedAnswer !==
        "";
  }

  if (
    question.markedForReview &&
    hasAnswer
  ) {
    return (
      QUESTION_STATUS
        .ANSWERED_MARKED
    );
  }

  if (
    question.markedForReview
  ) {
    return QUESTION_STATUS.MARKED;
  }

  if (hasAnswer) {
    return QUESTION_STATUS.ANSWERED;
  }

  if (question.visited) {
    return (
      QUESTION_STATUS.UNANSWERED
    );
  }

  return QUESTION_STATUS.UNVISITED;
}


/* The palette shows a status by shape and colour, so neither is needed alone. */
export const STATUS_LEGEND = [
  [QUESTION_STATUS.UNVISITED, "Not Visited"],
  [QUESTION_STATUS.UNANSWERED, "Not Answered"],
  [QUESTION_STATUS.ANSWERED, "Answered"],
  [QUESTION_STATUS.MARKED, "Marked for Review"],
  [QUESTION_STATUS.ANSWERED_MARKED, "Answered & Marked for Review"],
];
