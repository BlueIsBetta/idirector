import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path';
const root = process.argv[2] || '/tmp/idirector-sim-export';
let pass=0, fail=0; const ok=(n,c)=>{ c?pass++:fail++; console.log((c?'PASS ':'FAIL ')+n); };
const index=fs.readFileSync(path.join(root,'index.html'),'utf8');
const app05=fs.readFileSync(path.join(root,'js/app-05.js'),'utf8');
const app07=fs.readFileSync(path.join(root,'js/app-07.js'),'utf8');
const app11=fs.readFileSync(path.join(root,'js/app-11.js'),'utf8');
const app03=fs.readFileSync(path.join(root,'js/app-03.js'),'utf8');
ok('no fake internal URL', !index.includes('local.idirector.internal'));
ok('no fake workspace path', !index.includes('/workspace/src'));
ok('no fake file sizes', !/14\.2 KB|28\.5 KB|1\.8 KB/.test(index));
ok('plain Preview device label', index.includes('Preview — real dispatches and deliveries') && index.includes('Phone preview — not a connected phone'));
ok('device panels preview banner', app05.includes('Preview — not a connected computer'));
ok('empty deliveries honest', index.includes('No deliveries yet.') && app05.includes('No deliveries yet.'));
ok('device file viewer gated route', app05.includes('openDelivery(id)') && !app05.includes('allow-same-origin') && !app05.includes('.srcdoc = rev.content'));
ok('decisions demo download label', app07.includes('Download (.txt demo)'));
ok('export awaits ready+ensure', app11.includes('await ready') && app11.includes('await ensureSeat'));
ok('export refuses empty', app11.includes('nothing empty was downloaded'));
ok('export demo txt-only gate', app11.includes('Made with iDIRECTOR Demo') && app11.includes('export-demo.txt'));
ok('terminal base never fake success', !app03.includes('Execution successful'));
ok('phone frame responsive', index.includes('w-[min(300px,88vw)]'));
ok('empty surfaces written', app03.includes('Nothing blocked. Good.') && app03.includes('No recurring work yet') && app03.includes('No messages yet in this channel') && app03.includes('No activity yet') && app03.includes('No deliveries yet. When the team finishes'));
ok('chat director label', app05.includes("msg.sender === 'user'"));
ok('open real sandboxed preview', app03.includes("frame.setAttribute('sandbox', 'allow-scripts')") && app03.includes('assembleDelivery'));
ok('download real zip builder', app03.includes('function buildBundleZip') && app03.includes("type: 'application/zip'"));

// ZIP builder extracted from app-03 (real code)
const zipSrc=app03.slice(app03.indexOf('var CRC_TABLE'), app03.indexOf('window.buildBundleZip'));
const zs={console,TextEncoder,Blob}; zs.window=zs; vm.createContext(zs);
vm.runInContext(zipSrc+';this.buildBundleZip=buildBundleZip;',zs);
const zblob=zs.buildBundleZip({manifestText:'{"project":"demo"}\n',files:[{path:'index.html',content:'<h1>Real</h1><script>const y=2;</script>'}]});
const zbuf=Buffer.from(await zblob.arrayBuffer());
ok('zip signature + real code + manifest', zbuf.subarray(0,2).toString()==='PK' && zbuf.includes('const y=2') && zbuf.includes('manifest.json'));

async function runExport(licensed){
  const store={}; const downloads=[];
  const sandbox={
    console, setTimeout, clearTimeout, TextEncoder, TextDecoder, Blob,
    URL:{createObjectURL:b=>{downloads.push(b);return 'blob:x';},revokeObjectURL(){}},
    crypto: globalThis.crypto, navigator:{},
    localStorage:{getItem:k=>store[k]??null,setItem:(k,v)=>store[k]=String(v),removeItem:k=>delete store[k]},
    document:{readyState:'complete',addEventListener(){},getElementById:()=>null,createElement:()=>({click(){},remove(){}}),body:{appendChild(){}}},
    appState:{teammates:[{name:'Finn',role:'Engineer',skills:[]},{name:'Maya',role:'Spec',skills:[]}],
      tasks:[{id:1,title:'Blocked build',brief:'do it',assignee:'Finn',status:'blocked',error:'waiting'}],
      reviews:[{id:2,title:'Finn delivery',author:'Finn',status:'pending',summary:'s',content:'const x=1; // nvapi-ABCDEFGHIJKLMNOP',bundle:{project:'demo',language:'js',entry:'index.html',files:[{path:'index.html',bytes:10,sha256:'abc'}]}}]},
    chatHistories:{}, licenseIsActive:()=>licensed, buildBundleZip:zs.buildBundleZip,
    parseBundle:()=>null,
  };
  sandbox.window=sandbox; sandbox.globalThis=sandbox;
  vm.createContext(sandbox); vm.runInContext(app11, sandbox);
  await sandbox.AgentFS.ready;
  const seat=sandbox.AgentFS.exportSeat('Finn');
  await sandbox.AgentFS.downloadAll();
  return {seat, downloads};
}
const lic=await runExport(true);
ok('exportSeat shape preserved', lic.seat.format==='idirector-agentfs-v1' && !!lic.seat.files['SOUL.md'] && !('work' in lic.seat));
ok('licensed whole-team ZIP downloaded', lic.downloads.length===1 && lic.downloads[0].type==='application/zip');
if(lic.downloads.length){ const buf=Buffer.from(await lic.downloads[0].arrayBuffer()); const txt=buf.toString('utf8');
  ok('zip manifest counts', txt.includes('"format": "idirector-export-v1"') && txt.includes('"blocked": 1'));
  ok('zip includes blocked dispatch', txt.includes('work/blocked.json') && txt.includes('Blocked build'));
  ok('zip includes delivery content', txt.includes('const x=1'));
  ok('zip includes seat files', txt.includes('seats/finn/SOUL.md'));
  ok('zip redacts secret-looking content', !txt.includes('nvapi-ABCDEFGHIJKLMNOP'));
  ok('zip no env contents', !txt.includes('connectors/brain.env') || txt.includes('secret-names.json'));
} else for(const n of ['zip manifest counts','zip includes blocked dispatch','zip includes delivery content','zip includes seat files','zip redacts secret-looking content','zip no env contents']) ok(n,false);
const demo=await runExport(false);
ok('demo export txt downloaded', demo.downloads.length===1 && demo.downloads[0].type==='text/plain');
if(demo.downloads.length){ const txt=await demo.downloads[0].text();
  ok('demo watermark + counts', txt.startsWith('Made with iDIRECTOR Demo') && txt.includes('1 blocked'));
  ok('demo no delivery content', !txt.includes('const x=1'));
} else { ok('demo watermark + counts',false); ok('demo no delivery content',false); }
console.log(`\n${pass} pass / ${fail} fail`);
process.exit(fail?1:0);
