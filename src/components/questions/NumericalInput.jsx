import { useState } from "react";

const KEYS = ["7", "8", "9", "4", "5", "6", "1", "2", "3", "0", ".", "-"];
const MOST_CHARACTERS = 15;
const NUMBER = /^-?\d*\.?\d*$/;

/*
 * A number answer, entered only with the pad on the screen: keys go in at the cursor, as in the
 * real exam. Anything that could not become a number is not accepted.
 */
function NumericalInput({ value, onChange }) {
  const text = value === null || value === undefined ? "" : String(value);
  const [cursor, setCursor] = useState(text.length);

  // the answer can also be emptied from outside the pad
  const at = Math.min(cursor, text.length);
  const before = text.slice(0, at);
  const after = text.slice(at);

  function change(nextBefore, nextAfter) {
    const next = nextBefore + nextAfter;

    if (next.length > MOST_CHARACTERS || !NUMBER.test(next)) return;

    setCursor(nextBefore.length);
    onChange(next);
  }

  function press(key) {
    if (key === "-") {
      // a minus always stands first
      if (!text.startsWith("-")) change(`-${before}`, after);
    } else if (key === "." && !/\d/.test(before)) {
      change(`${before}0.`, after);
    } else {
      change(before + key, after);
    }
  }

  return (
    <div className="numerical-input">
      <div className="numerical-display" role="textbox" aria-readonly="true" aria-label="Your answer">
        <span>{before}</span>
        <span className="numerical-cursor" aria-hidden="true" />
        <span>{after}</span>
      </div>

      <div className="numerical-keypad">
        <button type="button" className="keypad-row" disabled={!before} onClick={() => change(before.slice(0, -1), after)}>
          Backspace
        </button>

        {KEYS.map(key => (
          <button type="button" key={key} aria-label={key === "-" ? "Minus" : key === "." ? "Decimal point" : undefined} onClick={() => press(key)}>
            {key === "-" ? "−" : key}
          </button>
        ))}

        <div className="keypad-row keypad-arrows">
          <button type="button" aria-label="Move left" disabled={!before} onClick={() => setCursor(at - 1)}>←</button>
          <button type="button" aria-label="Move right" disabled={!after} onClick={() => setCursor(at + 1)}>→</button>
        </div>

        <button type="button" className="keypad-row" disabled={!text} onClick={() => onChange("")}>
          Clear All
        </button>
      </div>
    </div>
  );
}

export default NumericalInput;
