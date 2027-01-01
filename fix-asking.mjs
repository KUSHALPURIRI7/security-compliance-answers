import fs from "node:fs";
import { TOPICS } from "./src/topics.mjs";
import { CITATIONS, FRAMEWORKS } from "./src/reference.mjs";
const KEY = process.env.GEMINI_API_KEY;
const wc = s => (s || "").trim().split(/\s+/).filter(Boolean).length;
async function gem(prompt, attempt = 0) {
  const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent", {
    method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": KEY },
    body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: "application/json", temperature: 0.6 } }),
  });
  if (!res.ok) { if (attempt < 5) { await new Promise(r => setTimeout(r, 3000 * (attempt + 1))); return gem(prompt, attempt + 1); } throw new Error("HTTP " + res.status); }
  const data = await res.json();
  const text = data.candidates?.[0]?.content?.parts?.map(p => p.text).join("") ?? "";
  try { return JSON.parse(text); } catch { if (attempt < 3) return gem(prompt, attempt + 1); throw new Error("json"); }
}
const jobs = [];
for (const t of TOPICS) {
  const path = `drafts/${t.slug}.json`;
  const d = JSON.parse(fs.readFileSync(path, "utf8"));
  const shortFws = Object.keys(FRAMEWORKS).filter(fw => wc(d[fw].asking) < 45);
  if (shortFws.length) jobs.push({ t, path, d, shortFws });
}
console.log("topics to expand:", jobs.length);
let idx = 0;
async function worker() {
  while (idx < jobs.length) {
    const { t, path, d, shortFws } = jobs[idx++];
    const blocks = shortFws.map(fw => {
      const f = FRAMEWORKS[fw];
      const cites = t.cites[fw].map(id => CITATIONS[id].ref + " (" + CITATIONS[id].title + ")").join("; ");
      return `"${fw}": framework ${f.full}; lens: ${f.lens}; reviewer: ${f.reviewer}; relevant references: ${cites}`;
    }).join("\n");
    const prompt = `Security questionnaire question: "${t.q}" (domain: ${t.domain}).

For each framework below, write a plain-English paragraph of 80-120 words explaining what this question is really asking: why a customer, auditor or reviewer raises it, what they are trying to learn about the vendor, and what a good answer demonstrates. Make each paragraph specific to that framework's perspective and vocabulary, and different from the others. English only. Do not invent citation numbers; you may mention the listed references. Do not mention products, companies or statistics.

${blocks}

Return ONLY JSON: { "<framework key>": "<paragraph>", ... } with keys ${shortFws.join(", ")}.`;
    const out = await gem(prompt);
    for (const fw of shortFws) {
      if (typeof out[fw] === "string" && wc(out[fw]) >= 50) d[fw].asking = out[fw].trim();
      else console.log("still short", t.slug, fw, wc(out[fw]));
    }
    fs.writeFileSync(path, JSON.stringify(d, null, 1));
  }
}
await Promise.all(Array.from({ length: 6 }, worker));
console.log("done");
