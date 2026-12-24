import { Link } from "react-router-dom";

import SitePage from "./SitePage";

/** Shown in place of a paper that is still being opened, or that is not in this browser. */
function PaperMissing({ loading }) {
  if (loading) {
    return (
      <SitePage>
        <main>
          <p role="status">Opening your paper…</p>
        </main>
      </SitePage>
    );
  }

  return (
    <SitePage>
      <main>
        <h1>Paper not found</h1>
        <p>Uploaded papers are kept in the browser they were added from.</p>
        <Link to="/upload" className="site-button">Upload a paper</Link>
      </main>
    </SitePage>
  );
}

export default PaperMissing;
