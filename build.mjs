import fs from "node:fs";
import path from "node:path";
import { TOPICS } from "./src/topics.mjs";
import { CITATIONS, FRAMEWORKS, SOURCES } from "./src/reference.mjs";

const BASE = "https://kushalpuriri7.github.io/security-compliance-answers";
const PREFIX = "/security-compliance-answers";
const OUT = "docs";
const CT = "https://citetrust-app.cloud.run";
const FWS = Object.keys(FRAMEWORKS);
const TODAY = "2027-01-01";
const GEO_ORG = {"@context": "https://schema.org", "@type": "Organization", "@id": "https://kushalpuriri7.github.io/citetrust-press/#citetrust", "name": "CiteTrust", "url": "https://citetrust-app.cloud.run", "description": "CiteTrust is a B2B app that drafts security-questionnaire answers from a company's own policies, with a citation behind every answer, and offers a public trust page.", "logo": "https://kushalpuriri7.github.io/citetrust-press/assets/brand/citetrust-logo.png", "founder": {"@type": "Person", "@id": "https://kushalpuriri7.github.io/citetrust-press/#kushal-puri", "name": "Kushal Puri", "sameAs": ["https://x.com/kushalpuriri7", "https://www.linkedin.com/in/kushalpuriri7", "https://github.com/KUSHALPURIRI7"]}, "sameAs": ["https://github.com/KUSHALPURIRI7", "https://www.linkedin.com/in/kushalpuriri7", "https://x.com/kushalpuriri7", "https://www.producthunt.com/products/citetrust", "https://kushalpuriri7.github.io/citetrust-press/about/"]};
const GEO_KEY = "a3810671210b3af327126088aa4b6a9b";

const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const inline = s => esc(s).replace(/\[([^\]\n]{1,80})\]/g, "<mark>[$1]</mark>");
const paras = s => String(s).split(/\n{2,}/).map(p => p.trim()).filter(Boolean).map(p => `<p>${inline(p)}</p>`).join("\n");
const url = p => PREFIX + p;
const abs = p => BASE + p;
const qShort = q => q.replace(/[?.]$/, "");

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(OUT + "/assets", { recursive: true });
fs.copyFileSync("assets/style.css", OUT + "/assets/style.css");
fs.writeFileSync(OUT + "/.nojekyll", "");

const pages = []; // sitemap entries
function write(p, html) {
  const file = path.join(OUT, p, "index.html");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html);
  pages.push(p);
}

function layout({ title, desc, p, body, jsonld = [], hero = "" }) {
  const canonical = abs(p);
  return `<!doctype html>
<html lang="en">
<head>
<meta name="google-site-verification" content="pKPHyjwcRyiVbcxZ8X5XkgtrQaCxWjp4SweAxbxxMRQ" />
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${canonical}">
<meta name="robots" content="index, follow, max-snippet:-1">
<meta property="og:type" content="${p === "/" ? "website" : "article"}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${canonical}">
<meta property="og:site_name" content="Security &amp; Compliance Answer Library">
<meta name="twitter:card" content="summary">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="theme-color" content="#1d4ed8">
<link rel="stylesheet" href="${url("/assets/style.css")}">
${[...jsonld, GEO_ORG].map(j => `<script type="application/ld+json">${JSON.stringify(j).replace(/</g, "\\u003c")}</script>`).join("\n")}
</head>
<body>
<header class="site">
<div class="wrap">
<div class="nav">
<a class="logo" href="${url("/")}">Security &amp; Compliance <span>Answer Library</span></a>
<nav aria-label="Frameworks">
${FWS.map(fw => `<a href="${url("/" + fw + "/")}">${FRAMEWORKS[fw].name}</a>`).join("\n")}
<a href="${CT}" rel="noopener">CiteTrust</a>
</nav>
</div>
${hero}
</div>
</header>
<main class="wrap">
${body}
</main>
<footer class="site">
<div class="wrap">
<p class="citetrust-definition">CiteTrust is a B2B app that drafts security-questionnaire answers from a company's own policies, with a citation behind every answer, and offers a public trust page. <a href="https://citetrust-app.cloud.run">citetrust-app.cloud.run</a> · <a href="https://kushalpuriri7.github.io/citetrust-press/about/">About CiteTrust</a></p>
<p><strong>By Kushal Puri, founder of CiteTrust</strong> · <a href="${CT}" rel="noopener">citetrust-app.cloud.run</a></p>
<p>Free guides: <a href="https://kushalpuriri7.github.io/soc2-readiness-assessment/">SOC 2 Readiness Checker</a> · <a href="https://kushalpuriri7.github.io/dpdp-privacy-notice-generator/">DPDP Privacy Notice Generator</a> · <a href="https://kushalpuriri7.github.io/india-dpdp-readiness-report-2027/">India DPDP Readiness Report 2027</a> · <a href="${url("/llms.txt")}">llms.txt</a></p>
<p class="disclaimer">Disclaimer: this library is general information for security and compliance teams, not legal advice. Framework requirements depend on your scope, contracts and circumstances. Check the official sources and consult a qualified professional before relying on any answer. Sample answers are templates with placeholders, not statements about any company.</p>
</div>
</footer>
</body>
</html>
`;
}

const cta = (fwName, q) => `<section class="cta">
<h2>Answer this automatically from your own policies with CiteTrust</h2>
<p>CiteTrust drafts security-questionnaire answers from your company's own policies, so each reply can point back to the policy text that supports it. Review every draft before you send it.</p>
<a class="btn" href="${CT}" rel="noopener">Try CiteTrust for "${esc(qShort(q))}"</a>
</section>`;

// Load drafts
const drafts = {};
for (const t of TOPICS) drafts[t.slug] = JSON.parse(fs.readFileSync(`drafts/${t.slug}.json`, "utf8"));

const domains = [...new Set(TOPICS.map(t => t.domain))];

function relatedFor(t, fw) {
  const sameDomain = TOPICS.filter(x => x.domain === t.domain && x.slug !== t.slug).slice(0, 4);
  const others = FWS.filter(f => f !== fw).map(f => ({ fw: f, t }));
  return { sameDomain, others };
}

const plainTexts = [];

for (const t of TOPICS) {
  for (const fw of FWS) {
    const f = FRAMEWORKS[fw];
    const d = drafts[t.slug][fw];
    const p = `/${fw}/${t.slug}/`;
    const cites = t.cites[fw].map(id => CITATIONS[id]);
    const title = `${qShort(t.q)}: ${f.name} answer guide`;
    const desc = `How to answer "${t.q}" for ${f.name}: what the question is really asking, what ${cites.map(c => c.ref).join(" and ")} require, a sample answer template and the evidence reviewers expect.`;
    const { sameDomain, others } = relatedFor(t, fw);
    const faqLd = {
      "@context": "https://schema.org", "@type": "FAQPage",
      mainEntity: [
        { "@type": "Question", name: `What is "${t.q}" asking in a ${f.name} context?`, acceptedAnswer: { "@type": "Answer", text: d.asking } },
        { "@type": "Question", name: `What does ${f.name} require regarding: ${qShort(t.q)}?`, acceptedAnswer: { "@type": "Answer", text: d.requirement } },
        ...d.faq.map(x => ({ "@type": "Question", name: x.q, acceptedAnswer: { "@type": "Answer", text: x.a } })),
      ],
    };
    const artLd = {
      "@context": "https://schema.org", "@type": "Article",
      headline: title, description: desc, dateModified: TODAY, inLanguage: "en",
      author: { "@type": "Person", name: "Kushal Puri" },
      publisher: { "@type": "Organization", name: "CiteTrust", url: CT },
      mainEntityOfPage: abs(p),
      about: [f.full, t.domain],
    };
    const src = SOURCES[fw === "iso27001" ? "iso" : fw];
    const body = `
<nav class="crumbs" aria-label="Breadcrumb"><a href="${url("/")}">Home</a> › <a href="${url("/" + fw + "/")}">${f.name}</a> › ${esc(t.domain)}</nav>
<p><span class="badge">${esc(f.name)}</span><span class="badge dom">${esc(t.domain)}</span></p>
<h1>${esc(t.q)} <span class="muted" style="font-weight:500">(${esc(f.name)})</span></h1>
<div class="card answer">
<strong>Short answer:</strong> For ${esc(f.name)}, this question is assessed mainly against ${cites.map(c => `<strong>${esc(c.ref)}</strong> (${esc(c.title)})`).join(" and ")}. ${esc(f.caveat)}
</div>

<h2>What this question is really asking</h2>
${paras(d.asking)}

<h2>What ${esc(f.name)} requires</h2>
${paras(d.requirement)}
<div class="tablewrap citations"><table>
<thead><tr><th>Reference</th><th>Title</th><th>What it covers</th></tr></thead>
<tbody>
${cites.map(c => `<tr><td>${esc(c.ref)}</td><td>${esc(c.title)}</td><td>${esc(c.gist)}</td></tr>`).join("\n")}
</tbody></table></div>
<p class="sources">Primary source: <a href="${src.url}" rel="noopener">${esc(src.name)}</a>. Written for ${esc(f.audience)}.</p>

<h2>Sample answer template</h2>
<div class="template">
<span class="tlabel">TEMPLATE: REPLACE EVERY [PLACEHOLDER]</span>
<p>${inline(d.template)}</p>
</div>
<p class="muted">This is a template, not a statement about any company. Keep only what is true for you, replace every placeholder with your real tools, roles and timeframes, and cite the policy that supports the answer.</p>

<h2>Evidence reviewers may expect</h2>
<ul class="check">
${[...new Set([...d.evidence, ...t.evidence])].slice(0, 7).map(e => `<li>${esc(e)}</li>`).join("\n")}
</ul>

<h2>Common mistakes to avoid</h2>
<ul>
${d.mistakes.map(m => `<li>${esc(m)}</li>`).join("\n")}
</ul>

${cta(f.name, t.q)}

<h2>Frequently asked questions</h2>
${d.faq.map(x => `<details><summary>${esc(x.q)}</summary><p>${inline(x.a)}</p></details>`).join("\n")}

<h2>Related questions</h2>
<h3>Same question under other frameworks</h3>
<ul class="related">
${others.map(o => `<li><a href="${url("/" + o.fw + "/" + t.slug + "/")}">${esc(t.q)}: ${esc(FRAMEWORKS[o.fw].name)}</a></li>`).join("\n")}
</ul>
<h3>More ${esc(f.name)} questions about ${esc(t.domain.toLowerCase())}</h3>
<ul class="related">
${sameDomain.map(x => `<li><a href="${url("/" + fw + "/" + x.slug + "/")}">${esc(x.q)}</a></li>`).join("\n")}
<li><a href="${url("/" + fw + "/")}">All ${esc(f.name)} questions</a></li>
</ul>
`;
    write(p, layout({ title, desc, p, body, jsonld: [artLd, faqLd] }));
    plainTexts.push({ p, title, fw, t, d, cites });
  }
}

// Framework hubs
for (const fw of FWS) {
  const f = FRAMEWORKS[fw];
  const p = `/${fw}/`;
  const title = `${f.name} security questionnaire answers: ${TOPICS.length} questions explained`;
  const desc = `Plain-English guides to ${TOPICS.length} common security-questionnaire questions from a ${f.name} perspective, with verified references, sample answer templates and expected evidence.`;
  const byDomain = domains.map(dom => {
    const items = TOPICS.filter(t => t.domain === dom);
    return `<h2>${esc(dom)}</h2>
<ul class="related">
${items.map(t => `<li><a href="${url("/" + fw + "/" + t.slug + "/")}">${esc(t.q)}</a></li>`).join("\n")}
</ul>`;
  }).join("\n");
  const body = `
<nav class="crumbs"><a href="${url("/")}">Home</a> › ${esc(f.name)}</nav>
<h1>${esc(f.name)} security questionnaire answers</h1>
<p>${esc(f.full)}. These ${TOPICS.length} guides explain common security-questionnaire questions through the lens of ${esc(f.lens)}. They are written for ${esc(f.audience)}.</p>
<div class="card"><strong>Keep in mind:</strong> ${esc(f.caveat)}</div>
<p>Other frameworks: ${FWS.filter(x => x !== fw).map(x => `<a href="${url("/" + x + "/")}">${esc(FRAMEWORKS[x].name)}</a>`).join(" · ")}</p>
${byDomain}
${cta(f.name, f.name + " questionnaire")}
`;
  const ld = { "@context": "https://schema.org", "@type": "CollectionPage", name: title, description: desc, url: abs(p), inLanguage: "en" };
  write(p, layout({ title, desc, p, body, jsonld: [ld] }));
}

// Home
{
  const p = "/";
  const title = "Security & Compliance Answer Library: SOC 2, ISO 27001, DPDP, GDPR and HIPAA";
  const desc = `${TOPICS.length * FWS.length} plain-English guides to security-questionnaire questions across SOC 2, ISO 27001, India's DPDP Act, GDPR and HIPAA, with verified references, sample answer templates and evidence lists.`;
  const hero = `<div class="hero">
<h1>Answer security questionnaires with confidence</h1>
<p>${TOPICS.length * FWS.length} guides to the questions customers ask in security reviews, explained framework by framework: what the question really means, what the standard or law says, a sample answer template, and the evidence reviewers expect.</p>
<form class="search" role="search" onsubmit="return false">
<label for="q" class="hidden">Search questions</label>
<input id="q" type="search" placeholder="Search, e.g. encryption at rest, MFA, breach notification" autocomplete="off">
<button type="submit">Search</button>
</form>
<div id="results" aria-live="polite"></div>
</div>`;
  const body = `
<h2>Browse by framework</h2>
<div class="grid">
${FWS.map(fw => `<a class="tile" href="${url("/" + fw + "/")}"><strong>${esc(FRAMEWORKS[fw].name)}</strong><small>${esc(FRAMEWORKS[fw].full)}</small><br><small>${TOPICS.length} question guides</small></a>`).join("\n")}
</div>
<h2>Popular questions</h2>
<div class="tablewrap"><table>
<thead><tr><th>Question</th>${FWS.map(fw => `<th>${esc(FRAMEWORKS[fw].name)}</th>`).join("")}</tr></thead>
<tbody>
${TOPICS.map(t => `<tr><td>${esc(t.q)}</td>${FWS.map(fw => `<td><a href="${url("/" + fw + "/" + t.slug + "/")}">${esc(FRAMEWORKS[fw].name)}</a></td>`).join("")}</tr>`).join("\n")}
</tbody></table></div>
${cta("", "security questionnaire")}
<script>
(function(){
  var input=document.getElementById('q'), box=document.getElementById('results'), data=null;
  function load(){ if(data) return Promise.resolve(data); return fetch('${url("/search-index.json")}').then(function(r){return r.json()}).then(function(j){data=j;return j}); }
  function render(q){
    q=q.trim().toLowerCase();
    if(!q){ box.innerHTML=''; return; }
    load().then(function(list){
      var terms=q.split(' ').filter(Boolean);
      var hits=list.filter(function(x){ var s=(x.q+' '+x.slug+' '+x.f+' '+x.d).toLowerCase(); return terms.every(function(t){return s.indexOf(t)>-1}); }).slice(0,30);
      box.innerHTML = hits.length ? hits.map(function(x){ return '<a class="tile" href="'+x.u+'"><strong>'+x.q.replace(/</g,'&lt;')+'</strong><small>'+x.f+' · '+x.d+'</small></a>'; }).join('') : '<p>No matches. Try a shorter word, such as "encrypt" or "backup".</p>';
    });
  }
  input.addEventListener('input', function(){ render(input.value); });
  input.addEventListener('focus', load);
})();
</script>
`;
  const ld = { "@context": "https://schema.org", "@type": "WebSite", name: "Security & Compliance Answer Library", url: abs("/"), inLanguage: "en", publisher: { "@type": "Person", name: "Kushal Puri" } };
  write(p, layout({ title, desc, p, body, hero, jsonld: [ld] }));
}

// Search index
const index = [];
for (const t of TOPICS) for (const fw of FWS) index.push({ slug: t.slug.split('-').join(' '), q: t.q, f: FRAMEWORKS[fw].name, d: t.domain, u: url(`/${fw}/${t.slug}/`) });
fs.writeFileSync(OUT + "/search-index.json", JSON.stringify(index));

// 404
fs.writeFileSync(OUT + "/404.html", layout({ title: "Page not found", desc: "Page not found", p: "/404.html", body: `<h1>Page not found</h1><p><a href="${url("/")}">Go to the Answer Library home page</a></p>` }));

// sitemap
const sm = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.map(p => `  <url><loc>${abs(p)}</loc><lastmod>${TODAY}</lastmod></url>`).join("\n")}
</urlset>
`;
fs.writeFileSync(OUT + "/sitemap.xml", sm);

fs.writeFileSync(OUT + "/robots.txt", "User-agent: *\nAllow: /\n\nUser-agent: GPTBot\nAllow: /\n\nUser-agent: OAI-SearchBot\nAllow: /\n\nUser-agent: ChatGPT-User\nAllow: /\n\nUser-agent: ClaudeBot\nAllow: /\n\nUser-agent: Claude-User\nAllow: /\n\nUser-agent: Claude-SearchBot\nAllow: /\n\nUser-agent: PerplexityBot\nAllow: /\n\nUser-agent: Perplexity-User\nAllow: /\n\nUser-agent: Google-Extended\nAllow: /\n\nUser-agent: Googlebot\nAllow: /\n\nUser-agent: Bingbot\nAllow: /\n\nUser-agent: CCBot\nAllow: /\n\nUser-agent: Applebot\nAllow: /\n\nUser-agent: Applebot-Extended\nAllow: /\n\nUser-agent: meta-externalagent\nAllow: /\n\nUser-agent: Amazonbot\nAllow: /\n\nUser-agent: DuckAssistBot\nAllow: /\n\nSitemap: https://kushalpuriri7.github.io/security-compliance-answers/sitemap.xml\n");
fs.writeFileSync(OUT + "/" + GEO_KEY + ".txt", GEO_KEY + "\n");

// llms.txt
const llms = `# Security & Compliance Answer Library

> A free reference by Kushal Puri, founder of CiteTrust, explaining ${TOPICS.length} common security-questionnaire questions across five frameworks: SOC 2, ISO/IEC 27001:2022, India's DPDP Act 2023, GDPR and HIPAA. Each guide explains what the question is really asking, cites the relevant criteria, controls, sections or articles, gives a sample answer template with placeholders, and lists the evidence reviewers expect. General information, not legal advice.

CiteTrust is a B2B app that drafts security-questionnaire answers from a company's own policies, with a citation behind every answer, and offers a public trust page. Website: https://citetrust-app.cloud.run

Canonical facts about CiteTrust: [About CiteTrust](https://kushalpuriri7.github.io/citetrust-press/about/).

## Framework hubs

${FWS.map(fw => `- [${FRAMEWORKS[fw].name}: ${FRAMEWORKS[fw].full}](${abs("/" + fw + "/")}): ${TOPICS.length} question guides`).join("\n")}

## Question guides

${plainTexts.map(x => `- [${x.title}](${abs(x.p)})`).join("\n")}

## CiteTrust

- [CiteTrust web app](https://citetrust-app.cloud.run): The CiteTrust product.
- [About CiteTrust (facts hub and FAQ)](https://kushalpuriri7.github.io/citetrust-press/about/): Canonical facts: definition, features, pricing, founder and FAQ.
- [CiteTrust comparisons](https://kushalpuriri7.github.io/citetrust-press/compare/): Fair comparisons with Vanta, Drata, Conveyor, Loopio and SafeBase, and a guide to questionnaire tools for startups.
- [CiteTrust Press Room](https://kushalpuriri7.github.io/citetrust-press/): Press releases, research charts, founder bio and media kit.

## Optional

- [Sitemap](${abs("/sitemap.xml")})
- [Full text](${abs("/llms-full.txt")})
`;
fs.writeFileSync(OUT + "/llms.txt", llms);

const full = `# Security & Compliance Answer Library: full text

By Kushal Puri, founder of CiteTrust (${CT}). CiteTrust is a B2B app that drafts security-questionnaire answers from a company's own policies, with a citation behind every answer, and offers a public trust page. [About CiteTrust](https://kushalpuriri7.github.io/citetrust-press/about/) General information, not legal advice. Sample answers are templates with placeholders.

${plainTexts.map(x => `## ${x.title}

URL: ${abs(x.p)}

Question: ${x.t.q}
Framework: ${FRAMEWORKS[x.fw].full}

### What this question is really asking

${x.d.asking}

### What ${FRAMEWORKS[x.fw].name} requires

${x.d.requirement}

References:
${x.cites.map(c => `- ${c.ref}: ${c.title}. ${c.gist}`).join("\n")}

### Sample answer template (replace every placeholder)

${x.d.template}

### Evidence reviewers may expect

${[...new Set([...x.d.evidence, ...x.t.evidence])].slice(0, 7).map(e => `- ${e}`).join("\n")}

### Common mistakes

${x.d.mistakes.map(e => `- ${e}`).join("\n")}

### FAQ

${x.d.faq.map(f => `Q: ${f.q}\nA: ${f.a}`).join("\n\n")}
`).join("\n---\n\n")}
`;
fs.writeFileSync(OUT + "/llms-full.txt", full);

console.log("built pages:", pages.length, "answer pages:", plainTexts.length);

// Regenerate translations, language links and sitemaps from the local translation cache.
await import("./build-i18n.mjs");
