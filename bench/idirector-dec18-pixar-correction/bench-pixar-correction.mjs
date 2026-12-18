import fs from 'fs';
let pass=0,fail=0; const t=(n,c)=>{c?pass++:fail++;console.log((c?'PASS ':'FAIL ')+n)};
const idx=fs.readFileSync('src/index.html','utf8'), app=fs.readFileSync('src/app-03.js','utf8');
const roles=[...idx.matchAll(/sx-person-role">(\w+)</g)].map(m=>m[1]); const trio=roles.join(',');
t('home order Director<Assistant<Operator', trio==='Director,Assistant,Operator');
t('assistant side orb', idx.includes('sx-orb-side sx-orb-assistant'));
t('office Zoe v4', idx.includes('assets/avatar-zoe-pixar-v4.jpg')&&!idx.includes('avatar-zoe-pixar-v3'));
for(const n of 'elias clara marcus soren priya owen tessa zoe ivy leo aria nova'.split(' ')){
  t(n+' v4 mapped', app.includes(`'${n}-pixar-v4'`));
  const p=`assets-final/avatar-${n}-pixar-v4.jpg`, b=fs.readFileSync(p);
  t(n+' jpg 40-120KB', b[0]===0xff&&b[1]===0xd8&&b.length>40000&&b.length<120000);
}
for(const n of 'director assistant operator maya finn devon'.split(' ')) t(n+' v3 preserved', app.includes(`'${n}-pixar-v3'`));
t('roster chain order', app.includes('chainOrderedTeammates().forEach(member'));
t('chat chain order', app.includes('chainOrderedTeammates().forEach(m =>'));
t('rank Assistant0 Operator1', app.includes('var rank = { Assistant: 0, Operator: 1 }'));
t('counts preserved', idx.includes('17 team seats')&&idx.includes('15 builders'));
t('no v3 for 12 in app', !/(elias|clara|marcus|soren|priya|owen|tessa|zoe|ivy|leo|aria|nova)-pixar-v3/.test(app));

const css=fs.readFileSync('src/css/app.css','utf8'), a5=fs.readFileSync('src/app-05.js','utf8'), web=fs.readFileSync('src/web/js/app.js','utf8');
t('wide track right', css.includes('grid-template-columns:1fr 1fr 1.25fr'));
t('operator center orb kept', idx.includes('sx-orb-center sx-orb-operator')&&idx.includes('sx-orb-side sx-orb-assistant'));
t('normalize fn+calls', (a5.match(/normalizeTeammateOrder/g)||[]).length===3);
t('cache busts', idx.includes('pixar2')&&fs.readFileSync('src/web/index.html','utf8').includes('pixar2'));
const wn=[...web.matchAll(/name: "(\w+)"/g)].slice(0,15).map(m=>m[1]).join(',');
t('web canonical builders', wn==='Finn,Elias,Clara,Marcus,Soren,Maya,Zoe,Devon,Ivy,Leo,Aria,Nova,Priya,Owen,Tessa');

console.log(`\n${pass} pass / ${fail} fail`); process.exit(fail?1:0);
