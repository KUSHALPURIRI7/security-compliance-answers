import { TOPICS } from './src/topics.mjs';
import { CITATIONS } from './src/reference.mjs';
console.log('topics', TOPICS.length, 'pages', TOPICS.length*5);
const bad=[];
for (const t of TOPICS) for (const [fw, ids] of Object.entries(t.cites)) for (const id of ids) { const c = CITATIONS[id]; if (!c) bad.push(t.slug+' missing '+id); else if (c.fw !== fw) bad.push(t.slug+' wrongfw '+id); }
console.log(bad);
const s=TOPICS.map(t=>t.slug); console.log(s.length, new Set(s).size);
