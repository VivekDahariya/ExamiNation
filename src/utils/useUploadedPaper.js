import { useEffect, useState } from "react";
import { loadPaper } from "../compiler/paperStore";
import { isSample, loadSample } from "../exams/samplePapers";

/** A paper stored in this browser, or one that comes with the website: undefined while it is being opened, null when it is not there. */
export function useUploadedPaper(id) {
  const [loaded, setLoaded] = useState({ id: null, paper: null });

  useEffect(() => {
    let active = true;

    (isSample(id) ? loadSample(id) : loadPaper(id))
      .catch(() => null)
      .then(paper => {
        if (active) setLoaded({ id, paper: paper ?? null });
      });

    return () => {
      active = false;
    };
  }, [id]);

  return loaded.id === id ? loaded.paper : undefined;
}
