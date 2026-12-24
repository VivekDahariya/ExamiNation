/*
 * A running test is kept in this browser until it is submitted, so a refresh or a closed tab
 * loses nothing. The end of the test is stored as a moment in time: the clock cannot be paused
 * by leaving the page.
 */
const key = id => `examination:running:${id}`;

/** The saved state of a test, or null when none is running or it does not belong to these questions. */
export function loadProgress(id, count) {
  try {
    const saved = JSON.parse(localStorage.getItem(key(id)));
    const usable = saved && Number.isFinite(saved.endsAt) && saved.answers?.length === count && saved.current >= 0 && saved.current < count;
    return usable ? saved : null;
  } catch {
    return null;
  }
}

/** Whether anything is stored for a test. Unreadable data still belongs to one that was begun. */
export function hasProgress(id) {
  try {
    return localStorage.getItem(key(id)) !== null;
  } catch {
    return false;
  }
}

export function saveProgress(id, { currentQuestionIndex, questions }, endsAt) {
  try {
    localStorage.setItem(key(id), JSON.stringify({
      endsAt,
      current: currentQuestionIndex,
      answers: questions.map(q => [q.selectedAnswer, q.markedForReview, q.visited]),
    }));
  } catch (error) {
    // the test itself goes on when the browser refuses to store anything
    console.error("The running test could not be saved in this browser.", error);
  }
}

export function clearProgress(id) {
  try {
    localStorage.removeItem(key(id));
  } catch {
    // nothing was stored
  }
}

/** Puts saved answers back into a freshly created exam state. */
export function restoreProgress(state, saved) {
  return {
    currentQuestionIndex: saved.current,
    questions: state.questions.map((question, i) => {
      const [selectedAnswer, markedForReview, visited] = saved.answers[i];
      return { ...question, selectedAnswer, markedForReview, visited };
    }),
  };
}
