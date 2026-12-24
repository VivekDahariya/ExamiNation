/* Real papers that are read already and come with the website, in public/papers. */
export const samplePapers = [
  { id: "jee-main-2026-january-21-shift-1", exam: "jee-main", name: "JEE Main", bubbles: "JEE MAIN", sitting: "21 January 2026, Shift 1", count: 75, time: "3 hours", source: "eSaral", owner: "NTA" },
  { id: "jee-advanced-2026-paper-2", exam: "jee-advanced", name: "JEE Advanced", bubbles: "ADVANCED", sitting: "2026, Paper 2", count: 54, time: "3 hours", source: "official JEE (Advanced) paper", owner: "the IITs" },
  { id: "neet-2026-june-21", exam: "neet", name: "NEET", bubbles: "NEET", sitting: "21 June 2026", count: 180, time: "3 h 15 min", source: "PW (Physics Wallah)", owner: "NTA" },
];

export const sampleOf = id => samplePapers.find(paper => paper.id === id);
export const isSample = id => Boolean(sampleOf(id));

export async function loadSample(id) {
  const answer = await fetch(`${import.meta.env.BASE_URL}papers/${id}.json`);
  if (!answer.ok) throw new Error(`The paper ${id} could not be loaded (${answer.status}).`);
  return answer.json();
}
