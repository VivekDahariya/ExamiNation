/* Uploaded papers live in this browser only (IndexedDB). */
const DB = "examination", STORE = "papers";

function open() {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: "id" });
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
async function run(mode, work) {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode), request = work(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally { db.close(); }
}
export const savePaper = paper => run("readwrite", s => s.put(paper));
export const loadPaper = id => run("readonly", s => s.get(id));
export const deletePaper = id => run("readwrite", s => s.delete(id));
export const listPapers = async () => (await run("readonly", s => s.getAll())).map(({ questions, ...p }) => ({ ...p, count: questions.length })).sort((a, b) => b.created - a.created);
