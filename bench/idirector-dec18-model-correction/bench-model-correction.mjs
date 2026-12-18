import fs from 'node:fs';
const root=process.argv[2]||'src';
const read=p=>fs.readFileSync(`${root}/${p}`,'utf8');
let pass=0,fail=0;const fails=[];
const chk=(n,c)=>{if(c)pass++;else{fail++;fails.push(n);}};
const idx=read('index.html'),a3=read('js/app-03.js'),a7=read('js/app-07.js'),a49=read('js/app-49.js'),css=read('css/app.css'),a13=read('js/app-13.js');
const optsOf=id=>{const m=idx.match(new RegExp(`<select id="${id}"[^>]*>([\\s\\S]*?)</select>`));if(!m)return[];return[...m[1].matchAll(/<option value="([^"]*)"([^>]*)>([^<]*)<\/option>/g)].map(x=>({value:x[1],attrs:x[2],text:x[3]}));};
const raw=/(gemini-[\w.-]+|nvidia\/|qwen\/|poolside\/|minimaxai\/|moonshotai\/|z-ai\/|muse-spark-)/;
// Preferred default/order/truth
const pref=optsOf('brain-provider-select');
chk('PREF options NVIDIA,Gemini,Meta last',JSON.stringify(pref.map(o=>o.value))===JSON.stringify(['nvidia','gemini','metamuse']));
chk('PREF NVIDIA selected static',pref[0]?.attrs.includes('selected')&&!pref[1]?.attrs.includes('selected'));
chk('PREF plain labels',pref.every(o=>!raw.test(o.text))&&pref[2]?.text.includes('paid per use'));
chk('PREF truth note id+routing',idx.includes('id="preferred-brain-note"')&&idx.includes('NVIDIA brain is recommended and tried first'));
chk('saved Gemini kept truth label',a3.includes('Gemini backup is your saved choice and was kept. NVIDIA brain is still tried first'));
chk('saved Meta kept truth label',a3.includes('Meta Muse is your saved choice and was kept'));
chk('explicit provenance only setBrainProvider',a3.includes('providerExplicit: true')&&(a3.match(/providerExplicit: true/g)||[]).length===1);
chk('provenance preserved writes',(a3.match(/providerExplicit: .*\? true : undefined/g)||[]).length>=3);
chk('default provider nvidia cfg',a3.includes("provider: 'nvidia', providerExplicit: false")&&a3.includes('function preferredBrainProvider'));
chk('no preferred fallback gemini',!a3.includes("provider || 'gemini'")&&!a3.includes("brain.provider || 'gemini'"));
chk('load provider default nvidia',a3.includes('const provider = preferredBrainProvider(brain);'));
// Meta section last in Brain tab
const brain=idx.slice(idx.indexOf('id="tab-brain"'),idx.indexOf('id="tab-memory"'));
const pos=s=>brain.indexOf(s);
const metaHead=pos('Meta Muse — optional, paid per use (last resort)</h4>');
chk('META section after NVIDIA+Gemini+teammate+health',metaHead>pos('NVIDIA — free via build.nvidia.com</h4>')&&metaHead>pos('API Key (Google Gemini')&&metaHead>pos('Teammate keys')&&metaHead>pos('System Health'));
chk('provider sections NVIDIA before Gemini',pos('NVIDIA — free via build.nvidia.com</h4>')<pos('API Key (Google Gemini'));
chk('META copy own key/not free',brain.includes('Without your key, Meta is not used')&&brain.includes('paid per use'));
chk('glance order NVIDIA Gemini Meta',a3.includes("var line = 'NVIDIA key: '")&&a3.includes("' · Gemini key: '")&&a3.includes("' · Meta Muse key: '")&&a3.indexOf("var line = 'NVIDIA key: '")<a3.indexOf("' · Gemini key: '",a3.indexOf("var line = 'NVIDIA key: '"))&&a3.indexOf("' · Gemini key: '",a3.indexOf("var line = 'NVIDIA key: '"))<a3.indexOf("' · Meta Muse key: '",a3.indexOf("var line = 'NVIDIA key: '")));
chk('FREE_BRAINS NVIDIA Gemini Meta',(()=>{const m=a3.match(/const FREE_BRAINS = \[([\s\S]*?)\n        \];/);if(!m)return false;const p=[...m[1].matchAll(/provider: '(\w+)'/g)].map(x=>x[1]);return JSON.stringify(p)===JSON.stringify(['nvidia','gemini','metamuse']);})());
// Advanced/teammate + new teammate pickers
const nt=optsOf('new-team-model');
chk('new teammate picker 12 options',nt.length===12);
chk('new teammate NVIDIA1-10 Gemini Meta last',nt.slice(0,10).every((o,i)=>o.text===`NVIDIA brain — option ${i+1} (free)`)&&nt[10]?.text==='Gemini backup (free)'&&nt[11]?.text.includes('Meta Muse'));
chk('new teammate plain text raw only value',nt.every(o=>!raw.test(o.text))&&nt.every(o=>raw.test(o.value)));
chk('teammate picker generator NVIDIA Gemini Meta',a3.includes('var opts = NVIDIA_MODELS.map')&&a3.indexOf('NVIDIA_MODELS.map(function (m, i)')<a3.indexOf("'Gemini backup (free)'")&&a3.indexOf("'Gemini backup (free)'")<a3.indexOf("'Meta Muse — optional, paid per use (last resort)'"));
chk('teammate picker plain labels',a3.includes("'NVIDIA brain — option ' + (i + 1) + ' (free)'")&&!a3.includes("'>' + esc(o[0])"));
chk('provider log plain no raw meta',!a3.includes('Meta Muse (muse-spark-1.3)'));
chk('picker aria plain last resort',a3.includes('own-key brain (last resort)')&&!a3.includes('own-key model (last leg only)'));
// Header/operator dot truth
chk('header dot static checking not green',idx.includes('class="sx-dot is-checking" id="header-brain-dot"'));
chk('css dot default slate no pulse',/\.sx-dot \{[^}]*background:#94A3B8; flex:none; \}/.test(css));
chk('css active only green pulse',css.includes('.sx-dot.is-active { background:#34D399; animation:sxPulse'));
chk('css offline red',css.includes('.sx-dot.is-offline { background:#EF4444; }'));
chk('badge syncs header dot state/aria',a7.includes("headerDot.className = 'sx-dot ' + dotState")&&a7.includes("setAttribute('data-brain-state', s.state)")&&a7.includes("setAttribute('aria-label', label)"));
chk('operator dot state sync',a49.includes("st.brain === 'checking' ? 'is-checking' : 'is-offline'")&&!a49.includes("'<span class=\"sx-dot\"></span>' + operator"));
// regression anchors
chk('assignment single source preserved',a3.includes('const SEAT_MODEL_ASSIGNMENT'));
chk('cache remint model2',idx.includes('app-03.js?v=20261218-model3')&&idx.includes('app-13.js?v=20261218-model3')&&idx.includes('app-07.js?v=20261218-model2')&&idx.includes('app-49.js?v=20261218-model2')&&idx.includes('css/app.css?v=20261218-model2'));
chk('legacy seeded provider displays NVIDIA',a3.includes("return (cfg.providerExplicit &&")&&a3.includes("? cfg.provider : 'nvidia'"));
chk('writers no seed provider',a3.includes('provider: getBrainConfig().provider || undefined')&&!a3.includes("provider || 'gemini'"));
chk('buyer logs plain no raw model',!a3.includes('answered.model ||')&&!a3.includes("works (' + model")&&!a3.includes('providerModelLabel(prov, legObj.model)')&&!a3.includes("' (' + legObj.model + ')"));
chk('apitool raw model dev only',a13.includes('data-dev-only="1" id="apitool-model"'));
chk('TokenRouter absent brain surfaces',!idx.includes('TokenRouter')&&!a3.includes('TokenRouter'));
console.log(`bench ${pass} pass / ${fail} fail`);
if(fails.length)console.log('FAIL: '+fails.join(' | '));
process.exit(fail?1:0);
