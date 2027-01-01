import fs from "node:fs";
import { TOPICS } from "./src/topics.mjs";
import { CITATIONS, FRAMEWORKS } from "./src/reference.mjs";
const KEY = process.env.GEMINI_API_KEY;
async function gem(prompt, attempt = 0) {
  const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent", {
    method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": KEY },
    body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: "application/json", temperature: 0.4 } }),
  });
  if (!res.ok) { if (attempt < 5) { await new Promise(r => setTimeout(r, 3000 * (attempt + 1))); return gem(prompt, attempt + 1); } throw new Error("HTTP " + res.status); }
  const data = await res.json();
  return JSON.parse(data.candidates?.[0]?.content?.parts?.map(p => p.text).join("") ?? "{}");
}
const jobs = [];
for (const t of TOPICS) {
  const path = `drafts/${t.slug}.json`;
  const d = JSON.parse(fs.readFileSync(path, "utf8"));
  for (const fw of Object.keys(FRAMEWORKS)) {
    if (/\b(we|our|us)\b/i.test(d[fw].requirement)) jobs.push({ t, path, fw, field: "requirement" });
    if (/\b(we|our|us)\b/i.test(d[fw].asking)) jobs.push({ t, path, fw, field: "asking" });
  }
}
console.log("rewrite jobs", jobs.length);
for (const j of jobs) {
  const d = JSON.parse(fs.readFileSync(j.path, "utf8"));
  const f = FRAMEWORKS[j.fw];
  const cites = j.t.cites[j.fw].map(id => { const c = CITATIONS[id]; return `- ${c.ref}: ${c.title}. ${c.gist}`; }).join("\n");
  const prompt = `Rewrite the paragraph below as neutral guidance for a reader (a vendor answering a security questionnaire). Write in the third person or as advice to "you" (the vendor). Do NOT write as the vendor: never use "we", "our" or "us". Keep the meaning, keep it ${j.field === "asking" ? "60-120" : "90-150"} words, English only, and do not add any citation that is not listed below. Keep existing citations that are listed.
${j.field === "requirement" ? "The paragraph explains what the framework requires." : "The paragraph explains what the questionnaire question is really asking."}
Framework: ${f.full}. Caveat: ${f.caveat}
Question: ${j.t.q}
Allowed citations:
${cites}

Paragraph:
${d[j.fw][j.field]}

Return ONLY JSON: {"text": "..."}`;
  const out = await gem(prompt);
  if (out.text && !/\b(we|our|us)\b/i.test(out.text)) { d[j.fw][j.field] = out.text.trim(); fs.writeFileSync(j.path, JSON.stringify(d, null, 1)); console.log("rewrote", j.t.slug, j.fw, j.field); }
  else console.log("FAILED", j.t.slug, j.fw, j.field);
}
