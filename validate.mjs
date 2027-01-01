import fs from "node:fs";
import { TOPICS } from "./src/topics.mjs";
import { CITATIONS, FRAMEWORKS } from "./src/reference.mjs";
const FWS = Object.keys(FRAMEWORKS);
const issues = [];
const pages = [];
const wc = s => (s || "").trim().split(/\s+/).filter(Boolean).length;

// Allowed citation tokens per framework, normalised
function allowedTokens(fw) {
  const set = new Set();
  for (const id of Object.keys(CITATIONS)) {
    const c = CITATIONS[id];
    if (c.fw !== fw) continue;
    set.add(norm(c.ref));
    // also bare forms
    set.add(norm(c.ref.replace(/^ISO\/IEC 27001:2022 /, "")));
    set.add(norm(c.ref.replace(/^DPDP Act, 2023, /, "").replace(/^DPDP Rules, 2025, /, "")));
    set.add(norm(c.ref.replace(/^GDPR /, "")));
    set.add(norm(c.ref.replace(/^45 CFR /, "")));
  }
  return set;
}
const norm = s => s.toLowerCase().replace(/article/g, "art.").replace(/section/g, "s.").replace(/\s+/g, " ").replace(/[()]/g, m => m).trim();

const patterns = {
  soc2: [/\b(?:CC\d\.\d|A1\.\d|C1\.\d|PI1\.\d)\b/g],
  iso27001: [/\bA\.\d{1,2}\.\d{1,2}\b/g, /\bClause \d+(?:\.\d+)*\b/g],
  dpdp: [/\b(?:Section|s\.)\s?\d+(?:\(\d+\))?(?:\([a-z]\))?/g, /\bRule \d+(?:\(\d+\))?/g],
  gdpr: [/\b(?:Art\.|Article)\s?\d+(?:\(\d+\))?/g],
  hipaa: [/\b164\.\d{3}(?:\([a-z0-9]+\))*/g],
};

function checkCitations(fw, text) {
  const allowed = allowedTokens(fw);
  const found = [];
  for (const re of patterns[fw]) for (const m of text.matchAll(re)) found.push(m[0]);
  const bad = [];
  for (const f of found) {
    const n = norm(f);
    if (allowed.has(n)) continue;
    // parent reference: e.g. 164.308(a)(1) allowed if a more specific allowed starts with it
    let ok = false;
    for (const a of allowed) if (a.startsWith(n) || n.startsWith(a + "(") ) { ok = true; break; }
    if (!ok) bad.push(f);
  }
  return { found: found.length, bad };
}

for (const t of TOPICS) {
  const d = JSON.parse(fs.readFileSync(`drafts/${t.slug}.json`, "utf8"));
  for (const fw of FWS) {
    const p = d[fw];
    const id = `${fw}/${t.slug}`;
    if (!p) { issues.push(id + " missing"); continue; }
    for (const k of ["asking","requirement","template"]) if (typeof p[k] !== "string" || wc(p[k]) < 40) issues.push(`${id} short ${k} ${wc(p[k])}`);
    if (!Array.isArray(p.evidence) || p.evidence.length < 3) issues.push(id + " evidence");
    if (!Array.isArray(p.mistakes) || p.mistakes.length < 2) issues.push(id + " mistakes");
    if (!Array.isArray(p.faq) || p.faq.length < 2 || p.faq.some(f => !f.q || !f.a)) issues.push(id + " faq");
    if (!/\[[^\]]+\]/.test(p.template || "")) issues.push(id + " template lacks placeholders");
    const all = [p.asking, p.requirement, p.template, ...(p.evidence||[]), ...(p.mistakes||[]), ...(p.faq||[]).flatMap(f => [f.q, f.a])].join(" ");
    // citations from OTHER frameworks appearing
    for (const other of FWS) if (other !== fw) {
      const r = checkCitations(other, all);
      if (other === "soc2" && fw === "iso27001") continue; // A1.x not in iso
    }
    const cc = checkCitations(fw, all);
    if (cc.bad.length) issues.push(`${id} unverified citation: ${[...new Set(cc.bad)].join(", ")}`);
    if (/\b(users|customers) (trust|love)|trusted by|\d[\d,]*\+? (users|customers)/i.test(all)) issues.push(id + " traction claim");
    pages.push({ id, fw, slug: t.slug, words: wc(all), text: all, citesFound: cc.found });
  }
}
// cross-framework citation leakage
for (const pg of pages) {
  for (const other of FWS) {
    if (other === pg.fw) continue;
    if (other === "iso27001" && pg.fw === "soc2") { const m = pg.text.match(/\bA\.\d+\.\d+\b/g); if (m) issues.push(pg.id + " mentions ISO controls " + m.join(",")); continue; }
    if (other === "soc2") { const m = pg.text.match(/\bCC\d\.\d\b/g); if (m) issues.push(pg.id + " mentions SOC2 " + m.join(",")); }
    if (other === "hipaa") { const m = pg.text.match(/\b164\.\d{3}/g); if (m && pg.fw !== "hipaa") issues.push(pg.id + " mentions HIPAA CFR"); }
    if (other === "gdpr") { const m = pg.text.match(/\b(?:GDPR )?(?:Art\.|Article) \d+/g); if (m && pg.fw !== "gdpr") issues.push(pg.id + " mentions GDPR articles " + m.join(",")); }
  }
}
// similarity: 5-word shingle Jaccard
function shingles(s) { const w = s.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter(Boolean); const set = new Set(); for (let i = 0; i + 5 <= w.length; i++) set.add(w.slice(i, i+5).join(" ")); return set; }
const sh = pages.map(p => shingles(p.text));
let maxSim = 0, maxPair = "", high = [];
for (let i = 0; i < pages.length; i++) for (let j = i + 1; j < pages.length; j++) {
  let inter = 0; for (const x of sh[i]) if (sh[j].has(x)) inter++;
  const sim = inter / (sh[i].size + sh[j].size - inter);
  if (sim > maxSim) { maxSim = sim; maxPair = pages[i].id + " ~ " + pages[j].id; }
  if (sim > 0.25) high.push(pages[i].id + " ~ " + pages[j].id + " " + sim.toFixed(2));
}
const words = pages.map(p => p.words).sort((a,b)=>a-b);
console.log("pages", pages.length);
console.log("words min/median/max", words[0], words[Math.floor(words.length/2)], words[words.length-1]);
console.log("pages citing at least one reference:", pages.filter(p => p.citesFound > 0).length);
console.log("max similarity", maxSim.toFixed(3), maxPair, "pairs>0.25:", high.length);
console.log(high.slice(0, 20).join("\n"));
console.log("issues", issues.length);
console.log(issues.join("\n"));
