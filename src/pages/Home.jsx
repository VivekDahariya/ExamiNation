import { useEffect } from "react";
import { Link } from "react-router-dom";

import BubbleWord from "../components/BubbleWord";
import SitePage from "../components/SitePage";
import { samplePapers } from "../exams/samplePapers";
import { enterFullScreen } from "../utils/fullScreen";
import { hasProgress } from "../utils/testProgress";

import "./Home.css";

function PaperSheet({ paper }) {
  const running = hasProgress(paper.id);

  return (
    <li className="paper-sheet">
      <BubbleWord word={paper.bubbles} />
      <div className="paper-about">
        <h2>{paper.name}</h2>
        <p>{paper.sitting}</p>
        <p>{paper.count} questions, {paper.time}</p>
        <Link
          to={`/exams/${paper.exam}/papers/${paper.id}/${running ? "test" : "instructions"}`}
          className="site-button"
          onClick={enterFullScreen}
          aria-label={`${running ? "Continue" : "Start"} ${paper.name} test`}
        >
          {running ? "Continue test" : "Start test"}
        </Link>
      </div>
    </li>
  );
}

function Home() {
  useEffect(() => { window.scrollTo(0, 0); }, []);

  return (
    <SitePage>
      <main className="home">
        <h1>Three real papers, ready to start</h1>
        <p className="home-laptop">The test is made for a laptop or desktop screen.</p>
        <ul className="papers">
          {samplePapers.map(paper => <PaperSheet key={paper.id} paper={paper} />)}
        </ul>
        <section className="home-upload">
          <p><strong>Have another paper?</strong> Upload its PDF and take it as a test.</p>
          <Link to="/upload" className="site-button">Upload a PDF</Link>
        </section>
      </main>
    </SitePage>
  );
}

export default Home;
