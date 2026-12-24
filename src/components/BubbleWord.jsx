/* Letters made of answer-sheet bubbles, five wide and seven high. */
const LETTERS = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  C: ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  I: ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
  J: ["00111", "00010", "00010", "00010", "00010", "10010", "01100"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  " ": ["000", "000", "000", "000", "000", "000", "000"],
};

const COLUMNS = 49;
const ROWS = 9;

function filledBubbles(word) {
  const filled = new Set();
  let left = 1;
  for (const letter of word) {
    LETTERS[letter].forEach((row, y) => [...row].forEach((dot, x) => {
      if (dot === "1") filled.add((y + 1) * COLUMNS + left + x);
    }));
    left += LETTERS[letter][0].length + 1;
  }
  return filled;
}

/** A strip of an answer sheet whose filled bubbles spell the word. */
function BubbleWord({ word }) {
  const filled = filledBubbles(word);

  return (
    <svg className="bubble-word" viewBox={`0 0 ${COLUMNS * 10} ${ROWS * 10}`} aria-hidden="true">
      {Array.from({ length: COLUMNS * ROWS }, (_, i) => (
        <circle key={i} cx={(i % COLUMNS) * 10 + 5} cy={Math.floor(i / COLUMNS) * 10 + 5} r="4" className={filled.has(i) ? "filled" : undefined} />
      ))}
    </svg>
  );
}

export default BubbleWord;
