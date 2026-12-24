/* An E made of answer-sheet bubbles, with one still to fill. */
const FILLED = [[7, 7], [20, 7], [33, 7], [7, 20], [20, 20], [7, 33], [20, 33], [33, 33]];

function Logo() {
  return (
    <span className="logo">
      <svg viewBox="0 0 40 40" width="30" height="30" aria-hidden="true">
        {FILLED.map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="5.6" fill="currentColor" />)}
        <circle className="logo-open" cx="33" cy="20" r="4.6" fill="none" strokeWidth="2" />
      </svg>
      ExamiNation
    </span>
  );
}

export default Logo;
