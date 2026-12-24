import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

import Logo from "./Logo";

import "./SitePage.css";

const NOTES = {
  "About": "For most students, JEE Main is the first computer-based exam they ever take, because coaching centres usually test on paper with an OMR sheet. ExamiNation lets you get used to the screen, the timer and the palette first, for free.",
  "Coming soon": "Marks and score, time spent on each question, weak areas by chapter, AI answers when a paper has no key, and GATE, CAT and CUET papers.",
  "Credits": "The three papers on the home page are only for demo. We do not own them: the questions belong to NTA (JEE Main and NEET) and the IITs (JEE Advanced). The JEE Main PDF is by eSaral, the NEET PDF is by PW (Physics Wallah) and the JEE Advanced PDF is the official one, and all credit for them goes to them. ExamiNation is independent and not connected with any of them.",
};

/** The three buttons at the top; each opens its note right below, until it is closed or something else is clicked. */
function SiteNotes() {
  const [open, setOpen] = useState(null);
  const box = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const outside = event => { if (!box.current.contains(event.target)) setOpen(null); };
    const escape = event => { if (event.key === "Escape") setOpen(null); };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <div ref={box} className="site-notes">
      {Object.keys(NOTES).map(name => (
        <button key={name} type="button" className="site-button site-button-light" aria-expanded={open === name} onClick={() => setOpen(open === name ? null : name)}>{name}</button>
      ))}
      {open && <p className="site-note" role="status">{NOTES[open]}</p>}
    </div>
  );
}

/** The frame around every page outside the test: name and notes above, copyright below. */
function SitePage({ children }) {
  return (
    <div className="site">
      <header className="site-header">
        <Link to="/" className="site-home"><Logo /></Link>
        <SiteNotes />
      </header>
      {children}
      <footer className="site-footer">
        <p>© 2026 ExamiNation. Demo papers from eSaral, PW and JEE (Advanced). We do not own them.</p>
      </footer>
    </div>
  );
}

export default SitePage;
