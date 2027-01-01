// Offline check of generated multilingual HTML, internal links, alternates and sitemaps.
// Uses html-validate from /workspace/seo-library-tools when available.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";

const OUT = path.resolve("docs");
const BASE = "https://kushalpuriri7.github.io";
const PREFIX = "/security-compliance-answers";
const errors = [];
const fail = (file, msg) => errors.push(file + ": " + msg);
function walk(dir) {
  return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e => {
    const p=path.join(dir,e.name);
    return e.isDirectory()?walk(p):[p];
  });
}
const files=walk(OUT);
const rel=f=>path.relative(OUT,f).split(path.sep).join("/");
const decode=s=>s.replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&amp;/g,"&");
function attrs(tag) {
  const a={};
  for(const m of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) a[m[1].toLowerCase()]=decode(m[2]??m[3]);
  return a;
}
function tags(html,name=null) {
  const out=[];
  const clean=html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,m=>m.slice(0,m.indexOf(">")+1));
  for(const m of clean.matchAll(/<([a-z][\w-]*)\b[^>]*>/gi))
    if(!name||m[1].toLowerCase()===name) out.push({name:m[1].toLowerCase(),a:attrs(m[0])});
  return out;
}
function pageURL(f) {
  const r=rel(f);
  if(r==="index.html")return BASE+PREFIX+"/";
  if(r.endsWith("/index.html"))return BASE+PREFIX+"/"+r.slice(0,-"index.html".length);
  return BASE+PREFIX+"/"+r;
}
function resolveInternal(link,from) {
  let u;
  try{u=new URL(link,from);}catch{return {error:"invalid URL "+link};}
  if(u.origin!==BASE)return null;
  if(u.pathname===PREFIX || u.pathname.startsWith(PREFIX+"/")) {
    let p=decodeURIComponent(u.pathname.slice(PREFIX.length)).replace(/^\//,"");
    if(!p||p.endsWith("/"))p+="index.html";
    const file=path.join(OUT,p);
    if(!fs.existsSync(file)||!fs.statSync(file).isFile())return {error:"broken internal link "+link};
    return {file,hash:u.hash.slice(1),url:u.origin+u.pathname};
  }
  return null;
}

const htmlFiles=files.filter(f=>f.endsWith(".html"));
const docs=new Map();
for(const f of htmlFiles){
  const h=fs.readFileSync(f,"utf8");
  const ts=tags(h);
  docs.set(f,{h,ts,ids:new Set(ts.map(t=>t.a.id).filter(Boolean)),url:pageURL(f)});
}
let linkCount=0;
function checkLink(link,f,from=pageURL(f)) {
  const r=resolveInternal(link,from);
  if(!r)return null;
  linkCount++;
  if(r.error){fail(rel(f),r.error);return null;}
  if(r.hash && docs.has(r.file) && !docs.get(r.file).ids.has(decodeURIComponent(r.hash)))
    fail(rel(f),"missing anchor "+link);
  return r;
}
const counts={en:0,es:0,de:0,fr:0,pt:0,ja:0};
const langCodes={en:"en",es:"es",de:"de",fr:"fr",pt:"pt-BR",ja:"ja"};
for(const [f,d] of docs){
 const r=rel(f), first=r.split("/")[0];
 const code=["es","de","fr","pt","ja"].includes(first)?first:"en";
 if(r!=="404.html")counts[code]++;
 const html=d.ts.find(t=>t.name==="html");
 if(html?.a.lang!==langCodes[code])fail(r,"wrong lang "+html?.a.lang);
 if(!d.h.startsWith("<!doctype html>"))fail(r,"missing doctype");
 if(!d.h.includes('<meta name="google-site-verification" content="pKPHyjwcRyiVbcxZ8X5XkgtrQaCxWjp4SweAxbxxMRQ" />'))fail(r,"missing Search Console verification");
 for(const t of d.ts){
   for(const a of ["href","src"])if(t.a[a]!==undefined)checkLink(t.a[a],f);
 }
 for(const m of d.h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)){
   try{JSON.parse(m[1]);}catch{fail(r,"invalid JSON-LD");}
 }
 if(!d.h.includes('class="langs"'))fail(r,"missing language switcher");
 if(r!=="404.html"){
   const alts=d.ts.filter(t=>t.name==="link"&&t.a.rel==="alternate"&&t.a.hreflang);
   const langs=alts.map(t=>t.a.hreflang);
   if(new Set(langs).size!==langs.length)fail(r,"duplicate hreflang");
   if(!langs.includes("x-default")||!langs.includes("en"))fail(r,"missing English or x-default");
   const self=alts.find(t=>t.a.hreflang===langCodes[code]);
   if(!self||self.a.href!==d.url)fail(r,"missing self hreflang");
   const suffix=code==="en"?r:r.slice(code.length+1);
   const expected=["en"];
   for(const l of ["es","de","fr","pt","ja"])if(fs.existsSync(path.join(OUT,l,suffix)))expected.push(l);
   const expectedCodes=["x-default",...expected.map(l=>langCodes[l])].sort().join(",");
   if(["x-default",...langs.filter(l=>l!=="x-default")].sort().join(",")!==expectedCodes)
     fail(r,"hreflang set does not match existing pages: "+langs.join(","));
   for(const a of alts){
     const target=resolveInternal(a.a.href,d.url);
     const td=target?.file&&docs.get(target.file);
     if(!td){fail(r,"alternate target missing "+a.a.href);continue;}
     const back=td.ts.filter(t=>t.name==="link"&&t.a.rel==="alternate"&&t.a.hreflang);
     if(!back.some(t=>t.a.href===d.url))fail(r,"nonreciprocal alternate "+a.a.href);
     if(a.a.hreflang!=="x-default"){
       const th=td.ts.find(t=>t.name==="html");
       if(th?.a.lang!==a.a.hreflang)fail(r,"alternate language mismatch "+a.a.href);
     }
   }
 }
 if(code!=="en"){
   const visible=d.h.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,"");
   if(/\bundefined\b|\bNaN\b|\{(?:fw|n|q|refs|domain|lens|audience)\}/.test(visible))fail(r,"unfilled template value");
   if(/\brender\.com\b|\bonrender\b|\bRender\b/.test(d.h))fail(r,"mentions disallowed host");
   const cta=d.h.match(/<section class="cta">[\s\S]*?<\/section>/);
   if(!cta||!cta[0].includes('href="https://citetrust-app.cloud.run"'))fail(r,"missing or incorrect CTA");
 }
}

for(const l of ["","es","de","fr","pt","ja"]){
 const f=path.join(OUT,l,"search-index.json");
 if(!fs.existsSync(f))continue;
 for(const x of JSON.parse(fs.readFileSync(f,"utf8")))checkLink(x.u,f);
}

// Every existing English HTML page must differ only by inserted hreflang and switcher markup.
let englishCompared=0;
try{
 const original=execFileSync("git",["ls-files","docs"],{encoding:"utf8"}).trim().split("\n")
   .filter(f=>f.endsWith(".html")&&!/^docs\/(es|de|fr|pt|ja)\//.test(f));
 for(const f of original){
   const before=execFileSync("git",["show",(process.env.CHECK_BASE || "HEAD")+":"+f],{encoding:"utf8",maxBuffer:10*1024*1024});
   const now=fs.readFileSync(f,"utf8");
   const stripped=now.replace(/\n<link rel="alternate" hreflang="[^"]+" href="[^"]+">/g,"")
     .replace(/<nav class="langs"[^>]*>.*?<\/nav>\n/g,"");
   const strippedBefore=before.replace(/\n<link rel="alternate" hreflang="[^"]+" href="[^"]+">/g,"")
     .replace(/<nav class="langs"[^>]*>.*?<\/nav>\n/g,"");
   if(stripped!==strippedBefore)fail(f,"English page changed beyond hreflang and language switcher");
   englishCompared++;
 }
}catch(e){fail("git",e.message);}

function xmlCheck(f){
 const x=fs.readFileSync(f,"utf8");
 try{execFileSync("xmllint",["--noout",f],{stdio:"pipe"});}
 catch(e){if(e.code!=="ENOENT")fail(rel(f),"invalid XML");}
 return x;
}
const sitemapFile=path.join(OUT,"sitemap.xml");
const index=xmlCheck(sitemapFile);
if(!index.includes("<sitemapindex"))fail("sitemap.xml","expected sitemap index");
const listed=new Set();
for(const m of index.matchAll(/<loc>([^<]+)<\/loc>/g)){
 const r=checkLink(decode(m[1]),sitemapFile);
 if(!r)continue;
 const x=xmlCheck(r.file);
 if(!x.includes("<urlset"))fail(rel(r.file),"expected urlset");
 for(const loc of x.matchAll(/<loc>([^<]+)<\/loc>/g)){
   const u=decode(loc[1]);
   if(listed.has(u))fail(rel(r.file),"duplicate URL "+u);
   listed.add(u);
   checkLink(u,r.file);
 }
 for(const a of tags(x,"xhtml:link"))checkLink(a.a.href,r.file);
}
for(const [f,d] of docs)if(rel(f)!=="404.html"&&!listed.has(d.url))fail(rel(f),"missing from sitemaps");
const robots=fs.readFileSync(path.join(OUT,"robots.txt"),"utf8");
if(!robots.includes("Sitemap: "+BASE+PREFIX+"/sitemap.xml"))fail("robots.txt","missing sitemap");

let validation="html-validate unavailable";
let htmlErrors=0;
try{
 const require=createRequire(process.env.HTML_VALIDATE_BASE || "/workspace/seo-library-tools/package.json");
 const modulePath=require.resolve("html-validate");
 const mod=await import(modulePath);
 const HtmlValidate=mod.HtmlValidate||mod.default?.HtmlValidate;
 const validator=new HtmlValidate({
   extends:["html-validate:standard"],
   rules:{
     "no-inline-style":"off",
     "no-trailing-whitespace":"off",
     "doctype-style":"off",
     "void-style":"off",
     "attribute-boolean-style":"off",
     "no-multiple-empty-lines":"off",
     "long-title":"off",
     "tel-non-breaking":"off",
     "no-redundant-role":"off",
     "prefer-native-element":"off",
     "text-content":"off",
     "element-case":"off"
   }
 });
 const groups={};
 for(const [f,d] of docs){
   const report=await validator.validateString(d.h,rel(f));
   for(const result of report.results)for(const m of result.messages){
     if(m.severity!==2)continue;
     const k=m.ruleId+": "+m.message;
     if(!groups[k])groups[k]={count:0,example:rel(f),english:false,translated:false};
     groups[k].count++;
     if(/^(es|de|fr|pt|ja)\//.test(rel(f)))groups[k].translated=true;else groups[k].english=true;
     htmlErrors++;
   }
 }
 validation=JSON.stringify(groups,null,1);
 if(htmlErrors)fail("html-validate",htmlErrors+" HTML validation errors");
}catch(e){
 if(!["MODULE_NOT_FOUND","ERR_MODULE_NOT_FOUND"].includes(e.code))throw e;
}
console.log(JSON.stringify({pages:counts,htmlFiles:htmlFiles.length,internalLinksChecked:linkCount,sitemapURLs:listed.size,englishCompared,htmlValidation:validation},null,1));
console.log("errors:",errors.length);
for(const e of errors.slice(0,60))console.log(e);
if(errors.length)process.exitCode=1;
