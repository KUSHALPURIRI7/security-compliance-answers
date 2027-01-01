import fs from "node:fs";
import { TOPICS } from "./src/topics.mjs";
import { CITATIONS, FRAMEWORKS } from "./src/reference.mjs";

const KEY = process.env.GEMINI_API_KEY;
const MODEL = "gemini-3.1-flash-lite";
fs.mkdirSync("drafts", { recursive: true });

function prompt(topic) {
  const fwBlocks = Object.entries(FRAMEWORKS).map(([fw, f]) => {
    const cites = topic.cites[fw].map(id => { const c = CITATIONS[id]; return `- ${c.ref}: ${c.title}. ${c.gist}`; }).join("\n");
    return `FRAMEWORK KEY "${fw}" = ${f.full}\nContext: ${f.lens}. Typical reader: ${f.reviewer}.\nCaveat to respect: ${f.caveat}\nVerified citations you may rely on:\n${cites}`;
  }).join("\n\n");
  return `You write accurate, practical guidance for B2B SaaS teams answering customer security questionnaires.

Question from a security questionnaire: "${topic.q}"
Domain: ${topic.domain}
Typical evidence a reviewer asks for: ${topic.evidence.join("; ")}

Write one entry for EACH of the five frameworks below. Each entry must be specific to that framework's angle, terminology and citations, so the five entries read clearly differently. Be precise and honest: if the framework does not explicitly require this exact control, say that it is expected indirectly or as part of a broader requirement, and do not invent requirements.

${fwBlocks}

Rules:
- English only. Plain English. No marketing hype. Do not mention any product, company, user numbers or statistics.
- Do NOT cite any law, article, section, rule, control or criterion number other than the verified citations listed for that framework. Prefer naming the listed citations.
- Do not state deadlines or time limits unless they appear in the listed citation gists.
- Each text field: "asking" 70-120 words; "requirement" 90-150 words; "template" 60-120 words written as the vendor's answer with square-bracket placeholders like [Company name], [tool], [frequency]; "evidence" 4-6 short items; "mistakes" 3 short items; "faq" exactly 2 items with "q" and "a" (answer 30-60 words).
- The template must describe only what is true for that company via placeholders, and must not claim certifications.

Return ONLY JSON of the form:
{"soc2": {"asking": "", "requirement": "", "template": "", "evidence": [""], "mistakes": [""], "faq": [{"q": "", "a": ""}]}, "iso27001": {...}, "dpdp": {...}, "gdpr": {...}, "hipaa": {...}}`;
}

async function call(topic, attempt = 0) {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": KEY },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt(topic) }] }],
      generationConfig: { responseMimeType: "application/json", temperature: 0.6, maxOutputTokens: 8192 },
    }),
  });
  if (!res.ok) {
    if (attempt < 5) { await new Promise(r => setTimeout(r, 3000 * (attempt + 1))); return call(topic, attempt + 1); }
    throw new Error(`HTTP ${res.status} for ${topic.slug}`);
  }
  const data = await res.json();
  const text = data.candidates?.[0]?.content?.parts?.map(p => p.text).join("") ?? "";
  try { return JSON.parse(text); } catch (e) {
    if (attempt < 3) return call(topic, attempt + 1);
    throw new Error("bad json " + topic.slug);
  }
}

const todo = TOPICS.filter(t => !fs.existsSync(`drafts/${t.slug}.json`));
let i = 0, done = 0, failed = [];
async function worker() {
  while (i < todo.length) {
    const t = todo[i++];
    try { const out = await call(t); fs.writeFileSync(`drafts/${t.slug}.json`, JSON.stringify(out, null, 1)); done++; }
    catch (e) { failed.push(t.slug + ": " + e.message); }
  }
}
await Promise.all(Array.from({ length: 6 }, worker));
console.log("generated", done, "failed", failed.length, failed.join(" | "));
