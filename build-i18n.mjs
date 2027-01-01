// Build localized versions of the Answer Library (es, de, fr, pt, ja) from the cached Gemini
// translations, add hreflang + language switcher to the English pages, and write sitemaps.
// Run after `node build.mjs`:   node build.mjs && node build-i18n.mjs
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
const LANGS = [
  { code: "en", hreflang: "en", dir: "", label: "English", og: "en_US" },
  { code: "es", hreflang: "es", dir: "es", label: "Español", og: "es_ES" },
  { code: "de", hreflang: "de", dir: "de", label: "Deutsch", og: "de_DE" },
  { code: "fr", hreflang: "fr", dir: "fr", label: "Français", og: "fr_FR" },
  { code: "pt", hreflang: "pt-BR", dir: "pt", label: "Português (BR)", og: "pt_BR" },
  { code: "ja", hreflang: "ja", dir: "ja", label: "日本語", og: "ja_JP" },
];
const TR = LANGS.filter(l => l.code !== "en");
const QWORD = { es: "cuestionario", de: "Fragebogen", fr: "questionnaire", pt: "questionário", ja: "質問票" };
const SQWORD = { es: "cuestionario de seguridad", de: "Sicherheitsfragebogen", fr: "questionnaire de sécurité", pt: "questionário de segurança", ja: "セキュリティ質問票" };

const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const inline = s => esc(s).replace(/\[([^\]\n]{1,80})\]/g, "<mark>[$1]</mark>");
const paras = s => String(s).split(/\n{2,}/).map(p => p.trim()).filter(Boolean).map(p => `<p>${inline(p)}</p>`).join("\n");
const qShort = q => q.trim();
const fill = (tpl, vars) => String(tpl).replace(/\{([a-z]+)\}/g, (m, k) => (k in vars ? vars[k] : m));
const lp = (lang, p) => (lang.dir ? "/" + lang.dir : "") + p; // site-relative path within the project
const url = (lang, p) => PREFIX + lp(lang, p);
const abs = (lang, p) => BASE + lp(lang, p);


// ---------- determine which translations are complete before generating links ----------
const full = v => typeof v === "string" ? v.trim().length > 0
  : Array.isArray(v) ? v.length > 0 && v.every(full)
  : v && typeof v === "object" ? Object.values(v).length > 0 && Object.values(v).every(full)
  : false;
const readJSON = file => { try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return null; } };
const fixes = readJSON("i18n-cache/manual-fixes.json") || {};
const applyFixes = (v, m) => typeof v === "string" ? (m[v] || v)
  : Array.isArray(v) ? v.map(x => applyFixes(x, m))
  : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k,x]) => [k, applyFixes(x,m)]))
  : v;
function matches(a, b) {
  if (typeof a === "string") return typeof b === "string" && (!a.trim() || b.trim().length > 0);
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((x,i) => matches(x,b[i]));
  if (a && typeof a === "object") return !!b && typeof b === "object" && Object.keys(a).every(k => matches(a[k], b[k]));
  return a === b;
}
const placeholdersOf = s => (String(s).match(/\[[^\]\n]{1,80}\]/g) || []).sort().join("|");
function samePlaceholders(a,b) {
  if (typeof a === "string") return placeholdersOf(a) === placeholdersOf(b);
  if (a && typeof a === "object") return Object.keys(a).every(k => samePlaceholders(a[k],b[k]));
  return true;
}
const englishOnly = s => {
  const clean = String(s).replace(/\[[^\]\n]+\]/g, "");
  return (clean.match(/\b(the|and|with|your|you|are|this|that|which|must|should|have|from)\b/gi) || []).length >= 4;
};
const noLeaks = v => typeof v === "string" ? !englishOnly(v)
  : Array.isArray(v) ? v.every(noLeaks)
  : v && typeof v === "object" ? Object.values(v).every(noLeaks) : true;

const loaded = {};
const available = new Set();
const key = (lang,p) => lang.code + ":" + p;
const has = (lang,p) => lang.code === "en" || available.has(key(lang,p));
const skipped = [];
for (const lang of TR) {
  const shared = readJSON(`i18n-cache/shared-${lang.code}.json`);
  const drafts = {};
  loaded[lang.code] = {shared,drafts};
  if (!shared || !full(shared.ui)) continue;
  const hubReady = FWS.every(fw => full(shared.frameworks?.[fw])) &&
    TOPICS.every(t => full(shared.topics?.[t.slug]?.q) && full(shared.domains?.[t.domain]));
  if (!hubReady) { skipped.push(lang.code + ": shared home/hub translations incomplete"); continue; }
  available.add(key(lang,"/"));
  for (const fw of FWS) available.add(key(lang,`/${fw}/`));
  for (const t of TOPICS) {
    let tr = readJSON(`i18n-cache/topics/${lang.code}/${t.slug}.json`);
    if (!tr) continue;
    tr = applyFixes(tr, fixes[lang.code] || {});
    const original = JSON.parse(fs.readFileSync(`drafts/${t.slug}.json`, "utf8"));
    drafts[t.slug] = {};
    for (const fw of FWS) {
      const d = tr[fw];
      const ok = d && matches(original[fw],d) && samePlaceholders(original[fw],d) && noLeaks(d) &&
        matches(t.evidence,shared.topics[t.slug].evidence) &&
        full(shared.sources?.[fw === "iso27001" ? "iso" : fw]) &&
        t.cites[fw].every(id => full(shared.citations?.[id]));
      if (ok) { drafts[t.slug][fw] = d; available.add(key(lang,`/${fw}/${t.slug}/`)); }
      else if (d) skipped.push(`${lang.code}/${fw}/${t.slug}`);
    }
  }
}
const activeLangs = LANGS.filter(l => has(l,"/"));
const EN_LABEL = {es:"en inglés",de:"auf Englisch",fr:"en anglais",pt:"em inglês",ja:"英語"};
const FALLBACK_NOTE = {
  es:"Los enlaces marcados como «en inglés» llevan a las guías originales en inglés, que aún no están traducidas.",
  de:"Mit „auf Englisch“ gekennzeichnete Links führen zu den englischen Originalleitfäden, die noch nicht übersetzt sind.",
  fr:"Les liens marqués « en anglais » mènent aux guides originaux en anglais, qui ne sont pas encore traduits.",
  pt:"Os links marcados como “em inglês” levam aos guias originais em inglês, que ainda não foram traduzidos.",
  ja:"「英語」と表示されたリンクは、まだ翻訳されていない英語原文のガイドに移動します。"
};

function alternates(p) {
  return LANGS.filter(l => has(l,p)).map(l => `<link rel="alternate" hreflang="${l.hreflang}" href="${abs(l, p)}">`).join("\n") +
    `\n<link rel="alternate" hreflang="x-default" href="${abs(LANGS[0], p)}">`;
}
function switcher(cur, p, label, is404 = false) {
  return `<nav class="langs" aria-label="${esc(label)}"><span class="langs-label" aria-hidden="true">🌐</span>` +
    LANGS.filter(l => has(l,p)).map(l => l.code === cur.code && !is404
      ? `<span class="lang cur" lang="${l.hreflang}" aria-current="page">${esc(l.label)}</span>`
      : `<a href="${url(l, p)}" lang="${l.hreflang}" hreflang="${l.hreflang}">${esc(l.label)}</a>`).join("") +
    `</nav>`;
}

// ---------- English pages: add hreflang + switcher (idempotent) ----------
function englishPages() {
  const pages = ["/"];
  for (const fw of FWS) { pages.push(`/${fw}/`); for (const t of TOPICS) pages.push(`/${fw}/${t.slug}/`); }
  for (const p of pages) {
    const file = path.join(OUT, p, "index.html");
    let h = fs.readFileSync(file, "utf8");
    h = h.replace(/\n<link rel="alternate" hreflang="[^"]+" href="[^"]+">/g, "").replace(/<nav class="langs"[^>]*>.*?<\/nav>\n/g, "");
    const canon = `<link rel="canonical" href="${abs(LANGS[0], p)}">`;
    if (!h.includes(canon)) throw new Error("canonical not found in " + file);
    h = h.replace(canon, canon + "\n" + alternates(p));
    const anchor = "</nav>\n</div>\n";
    const i = h.indexOf(anchor);
    if (i < 0) throw new Error("nav end not found in " + file);
    h = h.slice(0, i + "</nav>\n".length) + switcher(LANGS[0], p, "Language") + "\n" + h.slice(i + "</nav>\n".length);
    fs.writeFileSync(file, h);
  }
  // 404: switcher only (no alternates for an error page)
  const f404 = path.join(OUT, "404.html");
  let h = fs.readFileSync(f404, "utf8");
  h = h.replace(/<nav class="langs"[^>]*>.*?<\/nav>\n/g, "");
  {
    const anchor = "</nav>\n</div>\n";
    const i = h.indexOf(anchor);
    h = h.slice(0, i + "</nav>\n".length) + switcher(LANGS[0], "/", "Language", true) + "\n" + h.slice(i + "</nav>\n".length);
    fs.writeFileSync(f404, h);
  }
  return pages;
}

// ---------- localized pages ----------
function loadLang(code) { return loaded[code]; }

const GEO_ORG = {"@context": "https://schema.org", "@type": "Organization", "@id": "https://kushalpuriri7.github.io/citetrust-press/#citetrust", "name": "CiteTrust", "url": "https://citetrust-app.cloud.run", "description": "CiteTrust is a B2B app that drafts security-questionnaire answers from a company's own policies, with a citation behind every answer, and offers a public trust page.", "logo": "https://kushalpuriri7.github.io/citetrust-press/assets/brand/citetrust-logo.png", "founder": {"@type": "Person", "@id": "https://kushalpuriri7.github.io/citetrust-press/#kushal-puri", "name": "Kushal Puri", "sameAs": ["https://x.com/kushalpuriri7", "https://www.linkedin.com/in/kushalpuriri7", "https://github.com/KUSHALPURIRI7"]}, "sameAs": ["https://github.com/KUSHALPURIRI7", "https://www.linkedin.com/in/kushalpuriri7", "https://x.com/kushalpuriri7", "https://www.producthunt.com/products/citetrust", "https://kushalpuriri7.github.io/citetrust-press/about/"]};
const DEFINITIONS = {
 es: ["CiteTrust es una aplicación B2B que redacta respuestas a cuestionarios de seguridad a partir de las políticas de la propia empresa, con una cita que respalda cada respuesta, y ofrece una página pública de confianza.", "Acerca de CiteTrust"],
 de: ["CiteTrust ist eine B2B-Anwendung, die auf Grundlage der eigenen Richtlinien eines Unternehmens Entwürfe für Antworten auf Sicherheitsfragebögen erstellt, jede Antwort mit einem Quellenzitat belegt und eine öffentliche Vertrauensseite anbietet.", "Über CiteTrust"],
 fr: ["CiteTrust est une application B2B qui rédige des projets de réponses aux questionnaires de sécurité à partir des politiques de l’entreprise, avec une citation à l’appui de chaque réponse, et propose une page publique de confiance.", "À propos de CiteTrust"],
 pt: ["A CiteTrust é um aplicativo B2B que elabora rascunhos de respostas a questionários de segurança com base nas políticas da própria empresa, com uma citação que fundamenta cada resposta, e oferece uma página pública de confiança.", "Sobre a CiteTrust"],
 ja: ["CiteTrustは、企業自身のポリシーをもとに、すべての回答に引用元を添えてセキュリティ質問票への回答案を作成し、公開のトラストページを提供するB2Bアプリケーションです。", "CiteTrustについて"]
};
function buildLang(lang) {
  const { shared, drafts } = loadLang(lang.code);
  const U = shared.ui;
  const fwName = fw => FRAMEWORKS[fw].name; // framework names stay untranslated
  const domains = [...new Set(TOPICS.map(t => t.domain))];
  const dom = d => shared.domains[d] || d;
  const tq = t => shared.topics[t.slug].q;
  const pages = [];

  const link = (p, label) => has(lang,p)
    ? `<a href="${url(lang,p)}">${label}</a>`
    : `<a href="${url(LANGS[0],p)}" hreflang="en">${label} (${esc(EN_LABEL[lang.code])})</a>`;
  const countFor = fw => TOPICS.filter(t => has(lang,`/${fw}/${t.slug}/`)).length;
  const fallbackNote = (missing) => missing ? `<p class="muted">${esc(FALLBACK_NOTE[lang.code])}</p>\n` : "";

  function write(p, html) {
    const file = path.join(OUT, lang.dir, p, "index.html");
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, html);
    pages.push(p);
  }

  function layout({ title, desc, p, body, jsonld = [], hero = "" }) {
    const canonical = abs(lang, p);
    return `<!doctype html>
<html lang="${lang.hreflang}">
<head>
<meta name="google-site-verification" content="pKPHyjwcRyiVbcxZ8X5XkgtrQaCxWjp4SweAxbxxMRQ" />
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${canonical}">
${alternates(p)}
<meta name="robots" content="index, follow, max-snippet:-1">
<meta property="og:type" content="${p === "/" ? "website" : "article"}">
<meta property="og:locale" content="${lang.og}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${canonical}">
<meta property="og:site_name" content="${esc(U.siteName)}">
<meta name="twitter:card" content="summary">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="theme-color" content="#1d4ed8">
<link rel="stylesheet" href="${url(LANGS[0], "/assets/style.css")}">
${[...jsonld, GEO_ORG].map(j => `<script type="application/ld+json">${JSON.stringify(j).replace(/</g, "\\u003c")}</script>`).join("\n")}
</head>
<body>
<header class="site">
<div class="wrap">
<div class="nav">
<a class="logo" href="${url(lang, "/")}">${esc(U.siteNameA)} <span>${esc(U.siteNameB)}</span></a>
<nav aria-label="${esc(U.navFrameworks)}">
${FWS.map(fw => `<a href="${url(lang, "/" + fw + "/")}">${FRAMEWORKS[fw].name}</a>`).join("\n")}
<a href="${CT}" rel="noopener">CiteTrust</a>
</nav>
</div>
${switcher(lang, p, U.language)}
${hero}
</div>
</header>
<main class="wrap">
${body}
</main>
<footer class="site">
<div class="wrap">
<p class="citetrust-definition">${esc(DEFINITIONS[lang.code][0])} <a href="${CT}">citetrust-app.cloud.run</a> · <a href="https://kushalpuriri7.github.io/citetrust-press/about/">${esc(DEFINITIONS[lang.code][1])}</a></p>
<p><strong>${esc(U.byline)}</strong> · <a href="${CT}" rel="noopener">citetrust-app.cloud.run</a></p>
<p>${esc(U.freeGuides)} <a href="https://kushalpuriri7.github.io/soc2-readiness-assessment/">SOC 2 Readiness Checker</a> · <a href="https://kushalpuriri7.github.io/dpdp-privacy-notice-generator/">DPDP Privacy Notice Generator</a> · <a href="https://kushalpuriri7.github.io/india-dpdp-readiness-report-2027/">India DPDP Readiness Report 2027</a> · <a href="${url(LANGS[0], "/llms.txt")}">llms.txt</a></p>
<p class="tnote">${esc(U.translationNote)} <a href="${url(LANGS[0], p)}" lang="en" hreflang="en">${esc(U.englishOriginal)}</a></p>
<p class="disclaimer">${esc(U.disclaimer)}</p>
</div>
</footer>
</body>
</html>
`;
  }

  const cta = q => `<section class="cta">
<h2>${esc(U.ctaH)}</h2>
<p>${esc(U.ctaP)}</p>
<a class="btn" href="${CT}" rel="noopener">${esc(U.ctaBtn)} "${esc(qShort(q))}"</a>
</section>`;

  function relatedFor(t, fw) {
    const sameDomain = TOPICS.filter(x => x.domain === t.domain && x.slug !== t.slug).slice(0, 4);
    const others = FWS.filter(f => f !== fw).map(f => ({ fw: f, t }));
    return { sameDomain, others };
  }

  for (const t of TOPICS) {
    for (const fw of FWS) {
      if (!has(lang, `/${fw}/${t.slug}/`)) continue;
      const f = FRAMEWORKS[fw];
      const F = shared.frameworks[fw];
      const d = drafts[t.slug][fw];
      const p = `/${fw}/${t.slug}/`;
      const cites = t.cites[fw].map(id => ({ id, ref: CITATIONS[id].ref, ...shared.citations[id] }));
      const q = tq(t);
      const title = fill(U.titlePattern, { q: qShort(q), fw: f.name });
      const refs = cites.map(c => c.ref).join(" " + U.and + " ");
      const desc = fill(U.descPattern, { q, fw: f.name, refs });
      const { sameDomain, others } = relatedFor(t, fw);
      const faqLd = {
        "@context": "https://schema.org", "@type": "FAQPage",
        mainEntity: [
          { "@type": "Question", name: fill(U.faqAsking, { q, fw: f.name }), acceptedAnswer: { "@type": "Answer", text: d.asking } },
          { "@type": "Question", name: fill(U.faqRequires, { fw: f.name, q: qShort(q) }), acceptedAnswer: { "@type": "Answer", text: d.requirement } },
          ...d.faq.map(x => ({ "@type": "Question", name: x.q, acceptedAnswer: { "@type": "Answer", text: x.a } })),
        ],
      };
      const artLd = {
        "@context": "https://schema.org", "@type": "Article",
        headline: title, description: desc, dateModified: TODAY, inLanguage: lang.hreflang,
        author: { "@type": "Person", name: "Kushal Puri" },
        publisher: { "@type": "Organization", name: "CiteTrust", url: CT },
        mainEntityOfPage: abs(lang, p),
        about: [f.full, t.domain],
      };
      const srcKey = fw === "iso27001" ? "iso" : fw;
      const src = SOURCES[srcKey];
      const ev = [...new Set([...d.evidence, ...shared.topics[t.slug].evidence])].slice(0, 7);
      const body = `
<nav class="crumbs" aria-label="${esc(U.breadcrumb)}"><a href="${url(lang, "/")}">${esc(U.home)}</a> › <a href="${url(lang, "/" + fw + "/")}">${f.name}</a> › ${esc(dom(t.domain))}</nav>
<p><span class="badge">${esc(f.name)}</span><span class="badge dom">${esc(dom(t.domain))}</span></p>
<h1>${esc(q)} <span class="muted" style="font-weight:500">(${esc(f.name)})</span></h1>
<div class="card answer">
<strong>${esc(U.shortAnswer)}</strong> ${esc(fill(U.shortAnswerRest, { fw: f.name }))} ${cites.map(c => `<strong>${esc(c.ref)}</strong> (${esc(c.title)})`).join(" " + esc(U.and) + " ")}. ${esc(F.caveat)}
</div>

<h2>${esc(U.asking)}</h2>
${paras(d.asking)}

<h2>${esc(fill(U.requires, { fw: f.name }))}</h2>
${paras(d.requirement)}
<div class="tablewrap citations"><table>
<thead><tr><th>${esc(U.thRef)}</th><th>${esc(U.thTitle)}</th><th>${esc(U.thCovers)}</th></tr></thead>
<tbody>
${cites.map(c => `<tr><td>${esc(c.ref)}</td><td>${esc(c.title)}</td><td>${esc(c.gist)}</td></tr>`).join("\n")}
</tbody></table></div>
<p class="sources">${esc(U.primarySource)} <a href="${src.url}" rel="noopener">${esc(shared.sources[srcKey])}</a>. ${esc(U.writtenFor)} ${esc(F.audience)}.</p>

<h2>${esc(U.sample)}</h2>
<div class="template">
<span class="tlabel">${esc(U.tlabel)}</span>
<p>${inline(d.template)}</p>
</div>
<p class="muted">${esc(U.templateNote)}</p>

<h2>${esc(U.evidence)}</h2>
<ul class="check">
${ev.map(e => `<li>${esc(e)}</li>`).join("\n")}
</ul>

<h2>${esc(U.mistakes)}</h2>
<ul>
${d.mistakes.map(m => `<li>${esc(m)}</li>`).join("\n")}
</ul>

${cta(q)}

<h2>${esc(U.faq)}</h2>
${d.faq.map(x => `<details><summary>${esc(x.q)}</summary><p>${inline(x.a)}</p></details>`).join("\n")}

<h2>${esc(U.related)}</h2>
<h3>${esc(U.sameOther)}</h3>
<ul class="related">
${others.map(o => `<li>${link("/" + o.fw + "/" + t.slug + "/", esc(q) + ": " + esc(FRAMEWORKS[o.fw].name))}</li>`).join("\n")}
</ul>
<h3>${esc(fill(U.moreAbout, { fw: f.name, domain: (lang.code === "de" ? dom(t.domain) : dom(t.domain).toLocaleLowerCase(lang.hreflang)) }))}</h3>
<ul class="related">
${sameDomain.map(x => `<li>${link("/" + fw + "/" + x.slug + "/", esc(tq(x)))}</li>`).join("\n")}
<li><a href="${url(lang, "/" + fw + "/")}">${esc(fill(U.allQ, { fw: f.name }))}</a></li>
</ul>
`;
      write(p, layout({ title, desc, p, body, jsonld: [artLd, faqLd] }));
    }
  }

  for (const fw of FWS) {
    const f = FRAMEWORKS[fw];
    const F = shared.frameworks[fw];
    const p = `/${fw}/`;
    const n = countFor(fw);
    const title = fill(U.hubTitle, { fw: f.name, n });
    const desc = fill(U.hubDesc, { n, fw: f.name });
    const byDomain = domains.map(dm => {
      const items = TOPICS.filter(t => t.domain === dm);
      return `<h2>${esc(dom(dm))}</h2>
<ul class="related">
${items.map(t => `<li>${link("/" + fw + "/" + t.slug + "/", esc(tq(t)))}</li>`).join("\n")}
</ul>`;
    }).join("\n");
    const body = `
<nav class="crumbs"><a href="${url(lang, "/")}">${esc(U.home)}</a> › ${esc(f.name)}</nav>
<h1>${esc(fill(U.hubH1, { fw: f.name }))}</h1>
<p>${esc(F.full)}. ${esc(fill(U.hubIntro, { n, lens: F.lens, audience: F.audience }))}</p>
<div class="card"><strong>${esc(U.keepInMind)}</strong> ${esc(F.caveat)}</div>
<p>${esc(U.otherFw)} ${FWS.filter(x => x !== fw).map(x => `<a href="${url(lang, "/" + x + "/")}">${esc(FRAMEWORKS[x].name)}</a>`).join(" · ")}</p>
${fallbackNote(n < TOPICS.length)}${byDomain}
${cta(f.name + " " + QWORD[lang.code])}
`;
    const ld = { "@context": "https://schema.org", "@type": "CollectionPage", name: title, description: desc, url: abs(lang, p), inLanguage: lang.hreflang };
    write(p, layout({ title, desc, p, body, jsonld: [ld] }));
  }

  {
    const p = "/";
    const n = FWS.reduce((sum, fw) => sum + countFor(fw), 0);
    const title = U.homeTitle;
    const desc = fill(U.homeDesc, { n });
    const hero = `<div class="hero">
<h1>${esc(U.homeH1)}</h1>
<p>${esc(fill(U.homeHero, { n }))}</p>
<form class="search" role="search" onsubmit="return false">
<label for="q" class="hidden">${esc(U.searchLabel)}</label>
<input id="q" type="search" placeholder="${esc(U.searchPlaceholder)}" autocomplete="off">
<button type="submit">${esc(U.searchBtn)}</button>
</form>
<div id="results" aria-live="polite"></div>
</div>`;
    const body = `
<h2>${esc(U.browse)}</h2>
<div class="grid">
${FWS.map(fw => `<a class="tile" href="${url(lang, "/" + fw + "/")}"><strong>${esc(FRAMEWORKS[fw].name)}</strong><small>${esc(shared.frameworks[fw].full)}</small><br><small>${esc(fill(U.guidesN, { n: countFor(fw) }))}</small></a>`).join("\n")}
</div>
<h2>${esc(U.popular)}</h2>
<div class="tablewrap"><table>
<thead><tr><th>${esc(U.questionCol)}</th>${FWS.map(fw => `<th>${esc(FRAMEWORKS[fw].name)}</th>`).join("")}</tr></thead>
<tbody>
${TOPICS.map(t => `<tr><td>${esc(tq(t))}</td>${FWS.map(fw => `<td>${link("/" + fw + "/" + t.slug + "/", esc(FRAMEWORKS[fw].name))}</td>`).join("")}</tr>`).join("\n")}
</tbody></table></div>
${fallbackNote(n < TOPICS.length * FWS.length)}${cta(SQWORD[lang.code])}
<script>
(function(){
  var input=document.getElementById('q'), box=document.getElementById('results'), data=null;
  function load(){ if(data) return Promise.resolve(data); return fetch('${url(lang, "/search-index.json")}').then(function(r){return r.json()}).then(function(j){data=j;return j}); }
  function render(q){
    q=q.trim().toLowerCase();
    if(!q){ box.innerHTML=''; return; }
    load().then(function(list){
      var terms=q.split(' ').filter(Boolean);
      var hits=list.filter(function(x){ var s=(x.q+' '+x.e+' '+x.slug+' '+x.f+' '+x.d).toLowerCase(); return terms.every(function(t){return s.indexOf(t)>-1}); }).slice(0,30);
      box.innerHTML = hits.length ? hits.map(function(x){ return '<a class="tile" href="'+x.u+'"><strong>'+x.q.replace(/</g,'&lt;')+'</strong><small>'+x.f+' · '+x.d+'</small></a>'; }).join('') : '<p>'+${JSON.stringify(esc(U.noMatches))}+'</p>';
    });
  }
  input.addEventListener('input', function(){ render(input.value); });
  input.addEventListener('focus', load);
})();
</script>
`;
    const ld = { "@context": "https://schema.org", "@type": "WebSite", name: U.siteName, url: abs(lang, "/"), inLanguage: lang.hreflang, publisher: { "@type": "Person", name: "Kushal Puri" } };
    write(p, layout({ title, desc, p, body, hero, jsonld: [ld] }));
  }

  const index = [];
  for (const t of TOPICS) for (const fw of FWS) {
    const p=`/${fw}/${t.slug}/`;
    const translated=has(lang,p);
    index.push({ slug: t.slug.split("-").join(" "), q: tq(t)+(translated ? "" : " ("+EN_LABEL[lang.code]+")"), e: t.q, f: FRAMEWORKS[fw].name, d: dom(t.domain), u: url(translated ? lang : LANGS[0],p) });
  }
  fs.writeFileSync(path.join(OUT, lang.dir, "search-index.json"), JSON.stringify(index));
  return pages;
}

// ---------- sitemaps ----------
function sitemap(lang, pages) {
  const xhtml = p => LANGS.filter(l => has(l,p)).map(l => `    <xhtml:link rel="alternate" hreflang="${l.hreflang}" href="${abs(l, p)}"/>`).join("\n") +
    `\n    <xhtml:link rel="alternate" hreflang="x-default" href="${abs(LANGS[0], p)}"/>`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${pages.map(p => `  <url>\n    <loc>${abs(lang, p)}</loc>\n    <lastmod>${TODAY}</lastmod>\n${xhtml(p)}\n  </url>`).join("\n")}
</urlset>
`;
}

const enPages = englishPages();
const counts = { en: enPages.length };
fs.writeFileSync(OUT + "/sitemap-en.xml", sitemap(LANGS[0], enPages));
for (const lang of TR) {
  fs.rmSync(path.join(OUT, lang.dir), { recursive: true, force: true });
  const pages = has(lang,"/") ? buildLang(lang) : [];
  counts[lang.code] = pages.length;
  if (!pages.length) { fs.rmSync(`${OUT}/sitemap-${lang.code}.xml`, {force:true}); continue; }
  fs.writeFileSync(`${OUT}/sitemap-${lang.code}.xml`, sitemap(lang, pages));
}
fs.writeFileSync(OUT + "/sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${activeLangs.map(l => `  <sitemap><loc>${BASE}/sitemap-${l.code}.xml</loc><lastmod>${TODAY}</lastmod></sitemap>`).join("\n")}
</sitemapindex>
`);
const robotsFile = OUT + "/robots.txt";
let robots = fs.existsSync(robotsFile) ? fs.readFileSync(robotsFile, "utf8") : "User-agent: *\nAllow: /\n";
const sitemapLine = "Sitemap: " + BASE + "/sitemap.xml";
if (!robots.split("\n").includes(sitemapLine)) robots = robots.trimEnd() + "\n\n" + sitemapLine + "\n";
fs.writeFileSync(robotsFile, robots);

// CSS for the switcher (append once)
const cssFile = OUT + "/assets/style.css";
let css = fs.readFileSync(cssFile, "utf8");
if (!css.includes(".langs")) {
  css += `
.langs{display:flex;gap:6px;flex-wrap:wrap;align-items:center;padding:0 0 12px;font-size:.86rem}
.langs a,.langs .lang{color:#fff;border:1px solid rgba(255,255,255,.35);border-radius:999px;padding:2px 10px}
.langs a:hover{background:rgba(255,255,255,.15);text-decoration:none}
.langs .cur{background:#fcd34d;color:#111827;border-color:#fcd34d;font-weight:700}
.tnote{font-size:.88rem;color:#94a3b8}
`;
  fs.writeFileSync(cssFile, css);
}
fs.writeFileSync("assets/style.css", css);
if (skipped.length) console.log("skipped:", JSON.stringify(skipped));
console.log("pages per language:", JSON.stringify(counts));
