import fs from 'node:fs';
const root = process.argv[2] || 'repo';
const read = p => fs.readFileSync(`${root}/${p}`, 'utf8');
let pass=0, fail=0; const fails=[];
const chk=(name,cond)=>{ if(cond)pass++; else {fail++; fails.push(name);} };
const idx=read('index.html'), a3=read('js/app-03.js'), a13=read('js/app-13.js'), a11=read('js/app-11.js');
// single source
chk('SEAT_MODEL_ASSIGNMENT defined once in app-03', (a3.match(/const SEAT_MODEL_ASSIGNMENT/g)||[]).length===1);
chk('teammates derive primary from assignment', a3.includes('SEAT_MODEL_ASSIGNMENT.Assistant.primary') && a3.includes('SEAT_MODEL_ASSIGNMENT.Tessa.primary'));
chk('secondary derived from assignment', a3.includes('SEAT_MODEL_ASSIGNMENT[name].secondary') || a3.includes('.secondary'));
chk('no duplicate ASSIGNED table in app-13', !a13.includes("Finn: 'qwen/qwen4-35b-a3b'"));
chk('Operator+Assistant pinned Super VL in assignment', (a3.match(/Assistant: \{ primary: 'nvidia\/nemotron-3\.5-super-vl-120b-a12b'/g)||[]).length===1 && (a3.match(/Operator: \{ primary: 'nvidia\/nemotron-3\.5-super-vl-120b-a12b'/g)||[]).length===1);
chk('17 seats in assignment', ['Assistant','Operator','Finn','Elias','Clara','Marcus','Soren','Maya','Zoe','Devon','Ivy','Leo','Aria','Nova','Priya','Owen','Tessa'].every(n=>new RegExp(`\\b${n}: \\{ primary:`).test(a3)));
// buyer plain labels: no raw IDs in visible index text (option values allowed)
const idxVisible = idx.replace(/value="[^"]*"/g,'').replace(/<!--[\s\S]*?-->/g,'');
chk('index visible: no gemini raw id', !idxVisible.includes('gemini-3.5-flash-lite'));
chk('index visible: no nvidia/ raw id', !/nvidia\/nemotron/.test(idxVisible));
chk('index visible: no qwen/poolside/minimax raw', !/(qwen\/|poolside\/|minimaxai\/|moonshotai\/|z-ai\/)/.test(idxVisible));
chk('index visible: no muse-spark raw', !idxVisible.includes('muse-spark'));
chk('index visible: no DeepSeek/Grok', !/DeepSeek|Grok/.test(idxVisible));
chk('header plain Team brain', idx.includes('id="header-model-display">Team brain<'));
chk('office pills plain NVIDIA brain x4', (idx.match(/office-pill[^>]*>NVIDIA brain</g)||[]).length===4);
chk('office pill no overlap classes', idx.includes('office-pill shrink-0 whitespace-nowrap'));
// roster pill plain + no overlap
chk('roster card min-w-0 + pill shrink-0 whitespace-nowrap', a3.includes('flex-1 min-w-0') && a3.includes('shrink-0 whitespace-nowrap'));
chk('engineLabelFor plain (no providerModelLabel raw)', !a13.includes("label += ' · last answered ' + answered"));
chk('contracts panel plain chain', a13.includes('NVIDIA brain first') && !a13.includes("' · primary ' + esc(c.primaryModel"));
chk('CONTRACT.md plain chain', a11.includes('NVIDIA brain first') && !a11.includes("'- Primary model: ' + (c.primaryModel"));
chk('Brain rows plain chain', a3.includes('Primary NVIDIA brain') && !a3.includes("' · primary ' + esc(m.model)"));
chk('API tools no DeepSeek/Grok options', !a13.includes('DeepSeek (coding)') && !a13.includes('Grok (coding)'));
chk('API tools no vault env names buyer', !a13.includes('DEEPSEEK_API_KEY / XAI_API_KEY'));
chk('Meta demoted copy own-key last', idx.includes('own-key last') || idx.includes('last resort'));
chk('preferred brain copy chain truth', idx.includes('then its backup NVIDIA brain, then the Gemini backup, then an own key last'));
chk('cache remint app-03/11/13', /app-03\.js\?v=20261218-model1/.test(idx) && /app-13\.js\?v=20261218-model1/.test(idx) && /app-11\.js\?v=20261218-model1/.test(idx));
chk('config seed plain brain', a11.includes("brain: 'NVIDIA brain first"));
// routing values preserved
chk('Gemini fallback value preserved', a3.includes("const DEFAULT_MODEL = 'gemini-3.5-flash-lite'"));
chk('NVIDIA models list preserved', a3.includes("'nvidia/nemotron-3.5-super-vl-120b-a12b', 'nvidia/nemotron-3.5-lightning-30b-a3b'"));
console.log(`bench ${pass} pass / ${fail} fail`);
if(fails.length) console.log('FAIL: '+fails.join(' | '));
process.exit(fail?1:0);
