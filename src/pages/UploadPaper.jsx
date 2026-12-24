import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import SitePage from "../components/SitePage";
import { exams } from "../exams/registry";
import { deletePaper, listPapers, loadPaper, savePaper } from "../compiler/paperStore";
import { enterFullScreen } from "../utils/fullScreen";
import { clearProgress, loadProgress } from "../utils/testProgress";
import "./UploadPaper.css";

const MAX_MB = 60;
const TYPES = { "single-correct": "One correct", "multiple-correct": "One or more correct", numerical: "Number", matching: "Column matching" };

/** 1, 2, 3, 7 -> "1–3, 7" */
const ranges = list => list.filter(n => !list.includes(n - 1)).map(from => { let to = from; while (list.includes(to + 1)) to++; return to > from ? `${from}–${to}` : `${from}`; }).join(", ");

function UploadPaper() {
  const navigate = useNavigate(), input = useRef(null);
  const [stage, setStage] = useState(null), [error, setError] = useState(null);
  const [paper, setPaper] = useState(null), [papers, setPapers] = useState([]);
  const [over, setOver] = useState(false);

  const refresh = () => listPapers().then(setPapers).catch(() => setPapers([]));
  useEffect(() => { refresh(); }, []);

  async function read(file) {
    if (!file) return;
    setError(null); setPaper(null);
    if (!/\.pdf$/i.test(file.name) && file.type !== "application/pdf") { setError("Please choose a PDF file."); return; }
    if (file.size > MAX_MB * 1024 * 1024) { setError(`This file is larger than ${MAX_MB} MB.`); return; }
    setStage({ label: "Opening the PDF", part: 0 });
    try {
      const { importPaper } = await import("../compiler/importPaper");
      const { questions, report, info } = await importPaper(file, { onProgress: (label, part) => setStage({ label, part }) });
      const made = { id: `upload-${Date.now().toString(36)}`, title: info.title, exam: info.exam, created: Date.now(), durationMinutes: info.minutes ?? exams.find(e => e.id === info.exam)?.duration ?? 180, questions, report };
      await savePaper(made);
      setPaper(made); refresh();
    } catch (e) {
      console.error(e);
      setError(e?.name === "PasswordException" ? "This PDF is locked with a password." : e?.report || /No numbered|scan/.test(e?.message ?? "") ? e.message : `This PDF could not be read (${e?.message ?? "unknown error"}).`);
    } finally { setStage(null); }
  }

  async function change(patch) {
    const next = { ...paper, ...patch };
    await savePaper(next); setPaper(next); refresh();
  }
  const typesOf = section => [...new Set(paper.questions.filter(q => q.subject === (section.subject ?? "General") && q.metadata.section === section.section).map(q => TYPES[q.type]))].join(", ");

  async function openSaved(id) { const p = await loadPaper(id); if (p) { setPaper(p); setError(null); window.scrollTo(0, 0); } }
  async function remove(id) { await deletePaper(id); clearProgress(id); if (paper?.id === id) setPaper(null); refresh(); }

  const running = Boolean(paper && loadProgress(paper.id, paper.questions.length));
  const short = paper?.report.sections.filter(s => s.stated && s.stated !== s.found) ?? [];

  return (
    <SitePage>
    <main className="upload-page">
      <h1>Turn a question paper into a test</h1>
      <p className="upload-lead">Upload a JEE Main, JEE Advanced or NEET paper. The PDF is read in this browser and never leaves your device.</p>

      <div className={`upload-drop${over ? " over" : ""}`} onDragOver={e => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
        onDrop={e => { e.preventDefault(); setOver(false); if (!stage) read(e.dataTransfer.files[0]); }}>
        {stage ? (
          <div role="status">
            <p>{stage.label}…</p>
            <progress max="1" value={stage.part} aria-label={stage.label} />
          </div>
        ) : (
          <>
            <button type="button" className="upload-primary" onClick={() => input.current.click()}>Choose a PDF</button>
            <span>or drop it here</span>
          </>
        )}
        <input ref={input} type="file" accept="application/pdf,.pdf" hidden aria-label="Question paper PDF" onChange={e => { read(e.target.files[0]); e.target.value = ""; }} />
      </div>
      {error && <p className="upload-error" role="alert">{error}</p>}

      {paper && (
        <section className="upload-result" aria-label="Paper summary">
          <h2>{paper.title}</h2>
          <p>{exams.find(e => e.id === paper.exam)?.name}, <strong>{paper.questions.length} questions</strong></p>
          <table>
            <thead><tr><th>Subject</th><th>Section</th><th>Questions</th><th>Answers</th></tr></thead>
            <tbody>{paper.report.sections.map((s, i) => <tr key={i}><td>{s.subject ?? "General"}</td><td>{s.section ?? "–"}</td><td>{s.found}{s.stated && s.stated !== s.found ? ` (paper says ${s.stated})` : ""}</td><td>{typesOf(s)}</td></tr>)}</tbody>
          </table>
          {(paper.report.gaps.length > 0 || short.length > 0) && <p className="upload-warn">Some questions may be missing{paper.report.gaps.length ? `: ${paper.report.gaps.join(", ")}` : ""}. Check the paper before you start.</p>}
          {paper.report.scanned.length > 0 && <p className="upload-warn">{paper.report.scanned.length === 1 ? "Page" : "Pages"} {ranges(paper.report.scanned)} could not be read, so any questions there are missing. The letters on them are pictures, not text.</p>}

          <div className="upload-row">
            <label>Minutes <input type="number" min="1" max="600" disabled={running} value={paper.durationMinutes} onChange={e => change({ durationMinutes: Math.max(1, +e.target.value || 1) })} /></label>
          </div>

          <button type="button" className="upload-primary" onClick={() => { enterFullScreen(); navigate(`/exams/${paper.exam}/papers/${paper.id}/${running ? "test" : "instructions"}`); }}>{running ? "Continue test" : "Start test"}</button>
        </section>
      )}

      {papers.length > 0 && (
        <section>
          <h2>Your papers</h2>
          <ul className="upload-list">{papers.map(p => (
            <li key={p.id}><button type="button" className="upload-link" onClick={() => openSaved(p.id)}>{p.title}</button><span>{p.count} questions</span><button type="button" onClick={() => remove(p.id)} aria-label={`Delete ${p.title}`}>Delete</button></li>
          ))}</ul>
        </section>
      )}
    </main>
    </SitePage>
  );
}

export default UploadPaper;
