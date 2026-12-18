import fs from 'fs';
const s=fs.readFileSync(process.argv[2],'utf8');
const checks=[['price',s.includes('$14.99 — one time')],['perpetual',/perpetual.*does not expire/i.test(s)],['no-sub',s.includes('not a subscription')],['stripe',s.includes('secure checkout by Stripe')],['email',s.includes('licenses@getidirector.com')],['activate',s.includes('Settings &gt; Brain')],['url',s.includes('https://buy.stripe.com/00w3cx0vm3P84Pdgbagfu01')],['no-expiry-contradiction',!/license expires|renew your license/i.test(s)]];
let f=0; for(const [n,ok] of checks){console.log(n,ok?'PASS':'FAIL'); if(!ok)f++} process.exit(f?1:0)
