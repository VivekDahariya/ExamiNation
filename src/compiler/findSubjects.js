/*
 * Subjects of a paper that does not print them.
 *
 * Every subject has words of its own ("resistor", "enzyme", "eccentricity").
 * A paper is made of whole blocks, one per subject, so the blocks are found
 * together and not question by question. Without a clear answer nothing is named.
 */
const WORDS = {
  Physics: "velocity acceleration momentum friction torque inertia pulley projectile kinetic gravitational satellite orbiting viscosity viscous buoyant young's modulus stress strain wire carnot adiabatic isothermal isobaric thermodynamic thermal conductivity blackbody pendulum oscillation oscillating harmonic amplitude resonance wavelength wavefront beats organ pipe tuning fork electric magnetic field dipole charge charged capacitor capacitance dielectric resistor resistance resistors ammeter voltmeter galvanometer battery emf potentiometer inductor inductance solenoid toroid coil flux lorentz impedance transformer lens mirror prism refractive refraction reflection focal diffraction interference fringe slit slits polaroid photoelectric photoelectrons photon threshold nucleus radioactive decay binding diode zener transistor semiconductor logic gate rectifier microscope telescope newton joule tesla farad watt ohm string rod sphere disc block inclined plane mass speed force pressure piston collision bullet spring rotating angular rotational dimension dimensional vernier calliper gauge meter bridge bob liquid bubble surface tension earth height ball particle body moving travels train car displacement acceleration circuit voltage current",
  Chemistry: "molecule molecules molecular molar mole moles molality molarity mol compound compounds complex complexes ligand coordination isomer isomers isomerism oxidation oxidising reducing reduction redox electrode electrolysis galvanic cell electrochemical ionic ion ions cation anion orbital orbitals hybridisation hybridization bond bonds bonding lone electronegativity ionization ionisation enthalpy gibbs entropy equilibrium catalyst catalysed reaction reagent product products reactant alcohol aldehyde ketone carboxylic amine amines phenol aniline benzene toluene ether ester alkene alkyne alkane alkyl aryl halide nucleophilic electrophilic substitution elimination polymer monomer glucose fructose acid acids acidic base bases basic basicity acidity buffer ph salt salts precipitate solubility solution solvent solute aqueous boiling freezing osmotic colloid sol adsorption metal metals ore metallurgy lanthanoid actinoid transition periodic element elements atomic number configuration diamagnetic paramagnetic hydrocarbon hydrogenation chlorination bromine chlorine iodine sulphur nitrogen phosphorus oxygen ammonia sodium potassium calcium carbonate sulphate nitrate chloride hydroxide oxide permanganate dichromate chromatography distillation litmus tollen's fehling lassaigne's organic inorganic stoichiometry titration rate constant half-life activation arrhenius nernst raoult's vapour henry's crystal unit-cell octahedral tetrahedral carbocation carbanion dehydration hydrolysis detergent amphoteric oxoacid",
  Mathematics: "equation equations quadratic roots root polynomial matrix matrices determinant adjoint invertible singular transpose vector vectors integral integrals integer integers differentiable differentiation derivative continuous continuity limit function functions domain codomain bijective one-one onto injective surjective relation reflexive symmetric transitive equivalence sequence progression arithmetic geometric a.p. g.p. term terms series sum binomial expansion coefficient permutation combination digits digit probability dice die variance deviation median mean observations random variable parabola ellipse hyperbola eccentricity directrix latus rectum focus foci tangent normal circle centre chord locus line lines plane planes triangle vertices vertex orthocentre orthocenter centroid circumcentre incentre collinear coplanar perpendicular intersect intersection intercept slope origin axis complex conjugate argument modulus real tautology logical statement contrapositive trigonometric inverse maximum minimum local interval solution solutions satisfying satisfies satisfy set sets subset elements ordered pair pairs area bounded region curve curves differential skew shortest distance tetrahedron parallelogram numbers divisible remainder natural bag balls drawn denotes denote let",
  Biology: "species genus family phylum kingdom taxonomy taxonomic organism organisms plant plants animal animals leaf leaves root stem flower flowers seed seeds fruit pollen ovule ovary embryo endosperm gametophyte sporophyte moss mosses fern algae fungi bacteria bacterial virus viruses mitosis meiosis chromosome chromosomes chromatid dna rna mrna trna gene genes genetic allele alleles inheritance mendel pedigree transcription translation codon enzyme enzymes protein proteins amino lipid membrane mitochondria chloroplast ribosome golgi nucleus cytoplasm tissue tissues epithelium muscle muscles blood heart kidney nephron liver hormone hormones gland glands neuron neural brain lung respiratory respiration photosynthesis stomata xylem phloem transpiration auxin gibberellin ethylene ecosystem population biodiversity food chain trophic predation parasitism mutualism disease diseases infection immunity antibody antibodies vaccine plasmid cloning recombinant biotechnology pcr evolution darwin fossil reproduction reproductive sperm ovum uterus menstrual pregnancy placenta foetus contraceptive digestion intestine stomach bone bones joint skeletal cockroach frog earthworm human syndrome mutation cells cell bark cambium",
};
const NAMES = Object.keys(WORDS), LISTS = NAMES.map(n => new Set(WORDS[n].split(" ")));
// a word that several subjects use says little about any of them
const WEIGHT = new Map();
for (const list of LISTS) for (const w of list) WEIGHT.set(w, 1 / LISTS.filter(l => l.has(w)).length);
const FORMULA = /\b(?:(?:[A-Z][a-z]?\d*|\((?:[A-Z][a-z]?\d*)+\)\d*){2,})\b/g, SIGNS = /[∫∑∏∈∀∞]|\blim\b|\b(?:sin|cos|tan|log)\b/g;

/** How strongly the words of one question speak for each subject. */
export function evidenceOf(text) {
  const words = new Set(text.toLowerCase().replace(/’/g, "'").match(/[a-z][a-z.'-]*[a-z.]|ph/g)?.flatMap(w => [w, w.replace(/[.'-]+$/, "")]) ?? []);
  const score = LISTS.map(list => [...words].reduce((sum, w) => sum + (list.has(w) ? WEIGHT.get(w) ** 2 : 0), 0));
  const formulas = new Set((text.match(FORMULA) ?? []).filter(f => /\d/.test(f) && /[A-Z].*[A-Z]/.test(f)));
  score[1] += Math.min(3, formulas.size);
  score[2] += Math.min(1.5, new Set(text.match(SIGNS) ?? []).size * 0.5);
  // one long question must not outweigh several short ones
  return score.map(v => Math.min(v, 4));
}

/** Split a list of questions into blocks, every subject at most once. Returns a name for every question, or null. */
function split(list) {
  const n = list.length, points = list.map(q => evidenceOf(q.text)), least = Math.min(n, 10);
  const sums = NAMES.map((_, s) => points.reduce((all, p) => [...all, all.at(-1) + p[s]], [0]));
  // a new subject starts where the plan of the paper starts again
  const opens = i => (list[i].number === 1 || (list[i - 1].type === "numerical" && list[i].type !== "numerical") || (list[i].section !== list[i - 1].section && /^(1|A|I)\b/.test(list[i].section ?? "")) ? 0 : [3, 4].some(k => n % k === 0 && i % (n / k) === 0) ? 1 : 6) + 4;
  const best = new Map([["0|0", { score: 0, blocks: [] }]]);
  for (let to = least; to <= n; to++) for (let used = 1; used < 1 << NAMES.length; used++) for (let s = 0; s < NAMES.length; s++) {
    if (!(used & (1 << s))) continue;
    for (let from = 0; from <= to - least; from++) {
      const before = best.get(`${from}|${used & ~(1 << s)}`);
      if (!before || (from > 0 && !before.blocks.length)) continue;
      const score = before.score + sums[s][to] - sums[s][from] - (from ? opens(from) : 0), key = `${to}|${used}`;
      if (!best.has(key) || score > best.get(key).score) best.set(key, { score, blocks: [...before.blocks, { s, from, to }] });
    }
  }
  const top = [...best].filter(([k]) => k.startsWith(`${n}|`)).map(([, v]) => v).sort((a, b) => b.score - a.score)[0];
  if (!top) return null;
  const sure = top.blocks.every(({ s, from, to }) => {
    const total = NAMES.map((_, k) => sums[k][to] - sums[k][from]), next = Math.max(...total.filter((_, k) => k !== s));
    return total[s] > next * 1.6 && total[s] > (to - from) * 0.5;
  });
  return sure ? top.blocks.flatMap(b => Array(b.to - b.from).fill(NAMES[b.s])) : null;
}

const unnamed = subject => !subject || subject === "General" || /^Part \d+$/.test(subject);

/** Name the subjects the paper left out. `textOf` gives the printed words of a question. */
export function findSubjects(questions, textOf) {
  const known = new Set(questions.map(q => q.subject).filter(s => !unnamed(s)));
  for (let i = 0; i < questions.length;) {
    let to = i + 1;
    while (to < questions.length && questions[to].subject === questions[i].subject) to++;
    const block = questions.slice(i, to);
    if (unnamed(block[0].subject)) {
      const names = split(block.map(q => ({ text: textOf(q), number: q.number, type: q.type, section: q.section })));
      // a printed name is never used a second time
      if (names && !names.some(n => known.has(n))) block.forEach((q, k) => { q.subject = names[k]; known.add(names[k]); });
    }
    i = to;
  }
}

/** In JEE Main every subject has questions with options in Section A and numbers to enter in Section B. */
export function findMainSections(questions) {
  for (const subject of new Set(questions.map(q => q.subject))) {
    const mine = questions.filter(q => q.subject === subject);
    // a single label in the middle of a subject names nothing
    if (unnamed(subject) || mine[0].section) continue;
    const first = mine.findIndex(q => q.type === "numerical");
    if (first > 0 && mine.slice(first).every(q => q.type === "numerical")) mine.forEach((q, i) => { q.section = i < first ? "A" : "B"; });
  }
}

/** The list of sections after subjects or sections were named. What the paper states about its own sections stays. */
export function listSections(questions, printed) {
  const out = [];
  for (const q of questions) {
    const subject = q.subject === "General" ? null : q.subject, last = out.at(-1);
    if (last && last.subject === subject && last.section === q.section) last.found++; else out.push({ subject, section: q.section, found: 1, stated: null, type: null, guessed: true });
  }
  let at = 0;
  const starts = new Map(printed.map(s => { const from = at; at += s.found; return [`${from}|${s.found}`, s]; }));
  at = 0;
  return out.map(s => { const same = starts.get(`${at}|${s.found}`); at += s.found; return same ? { ...same, subject: s.subject, section: s.section } : s; });
}
