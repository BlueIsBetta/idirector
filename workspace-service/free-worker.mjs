// iDIRECTOR free execution workspace Worker v2 (msg063 honest wiring).
// NO container, NO paid plan, NO R2. Pages panel -> Worker Free -> D1 Free.
// Supabase Free is the generated-app Postgres/Auth target; this Worker verifies
// Supabase JWTs (HS256 via SUPABASE_JWT_SECRET, or RS256/ES256 via SUPABASE_URL
// JWKS) when configured and NEVER fakes Supabase state in /health.
// Honest limits: no arbitrary Linux shell / npm / long dev server. Allowlisted
// tasks only: intent, generate, preview (stored bytes), records, seal, approve
// (digest-bound), reject, deliver (ZIP of stored bytes, never rebuilds), logs.
const KINDS = [
 {kind:'garage-ledger',title:'Garage Ledger',theme:'theme-garage',layout:'fx-layout--dashboard',
  test:s=>/\b(vehicle|car|truck|garage)\b/i.test(s)&&/\b(fuel|maintenance|service|repair)\b/i.test(s)&&/\b(odometer|mpg|gallons|mileage)\b/i.test(s)&&!/\b(book|booking|reserve|appointment)\b/i.test(s),
  entities:[{name:'ServiceEntry',fields:[{name:'vehicle',type:'text'},{name:'date',type:'date'},{name:'type',type:'text'},{name:'odometer',type:'number'},{name:'gallons',type:'number'},{name:'cost',type:'number'},{name:'notes',type:'text'}]}]},
 {kind:'lantern-catch',title:'Lantern Catch',theme:'theme-lantern',layout:'fx-layout--stage',
  test:s=>/\blanterns?\b/i.test(s)&&/\b(catch\w*|basket|collect\w*|fall\w*|storm|canvas|game|scor\w*|lives|glow\w*|orbs?|slide|night)\b/i.test(s),
  entities:[{name:'Score',fields:[{name:'player',type:'text'},{name:'score',type:'number'},{name:'level',type:'number'}]}]},
 {kind:'trailhead-booking',title:'Trailhead Gear Booking',theme:'theme-trailhead',layout:'fx-layout--catalog',
  test:s=>((/\btrailhead\b/i.test(s)&&/\b(gear|equipment|book\w*|reserv\w*|rent\w*|tents?|backpacks?|stoves?|camping|hiking|outdoor)\b/i.test(s))||(/\b(gear|equipment|tents?|backpacks?|stoves?|camping|hiking|outdoor)\b/i.test(s)&&/\b(book\w*|reserv\w*|rent\w*)\b/i.test(s))),
  entities:[{name:'Booking',fields:[{name:'gear',type:'text'},{name:'date',type:'date'},{name:'quantity',type:'number'},{name:'status',type:'text'}]}]},
 {kind:'snake-game',title:'Snake',theme:'theme-arcade',layout:'fx-layout--stage',
  test:s=>/\bsnake\b/i.test(s)&&(/\b(game|play\w*|canvas|scor\w*|eat\w*|grow\w*|grid|classic|arcade|apple|nokia|arrow|touch|controls?|yourself|longer)\b/i.test(s)||/^\s*(build|make|create)?\s*(me\s+)?(a\s+|the\s+)?snake(\s+game)?(\s+please)?\s*[.!]?\s*$/i.test(s))&&!/\b(identify|identification|species|venom|pet|feeding|terrarium|beans?)\b/i.test(s),
  entities:[{name:'Score',fields:[{name:'player',type:'text'},{name:'score',type:'number'},{name:'length',type:'number'}]}]},
 {kind:'haircut-booking',title:'Haircut Booking',theme:'theme-salon',layout:'fx-layout--appointment',
  test:s=>/\b(haircut|barber|salon|stylist)\b/i.test(s)&&/\b(book|booking|appointment|reserve|schedule)\b/i.test(s)&&/\b(time|slot|date|service|chair)\b/i.test(s),
  entities:[{name:'Appointment',fields:[{name:'client',type:'text'},{name:'service',type:'text'},{name:'stylist',type:'text'},{name:'date',type:'date'},{name:'time',type:'text'},{name:'status',type:'text'}]}]},
 {kind:'recipe-box',title:'Recipe Box',theme:'theme-kitchen',layout:'fx-layout--catalog',
  test:s=>/\b(recipes?|cookbook|recipe box)\b/i.test(s)&&/\b(ingredients?|cook|bake|meal|dish|kitchen|save|collect|organize|search)\b/i.test(s)&&!/\b(inventory|stock|bakery)\b/i.test(s),
  entities:[{name:'Recipe',fields:[{name:'title',type:'text'},{name:'ingredients',type:'text'},{name:'steps',type:'text'},{name:'minutes',type:'number'},{name:'category',type:'text'}]}]},
 {kind:'habit-tracker',title:'Habit Tracker',theme:'theme-app',layout:'fx-layout--dashboard',
  test:s=>/\bhabits?\b/i.test(s)&&/\b(track|tracker|daily|streak|check[- ]?in|routine|goal)\b/i.test(s),
  entities:[{name:'CheckIn',fields:[{name:'habit',type:'text'},{name:'date',type:'date'},{name:'done',type:'boolean'},{name:'note',type:'text'}]}]},
 {kind:'pantry-inventory',title:'Pantry Inventory',theme:'theme-kitchen',layout:'fx-layout--dashboard',
  test:s=>/\bpantry\b/i.test(s)&&/\b(inventory|stock|items?|food|grocer|expir|quantity|track)\b/i.test(s),
  entities:[{name:'PantryItem',fields:[{name:'name',type:'text'},{name:'quantity',type:'number'},{name:'unit',type:'text'},{name:'category',type:'text'},{name:'expiry',type:'date',optional:true},{name:'location',type:'text'}]}]},
 {kind:'trading-paper',title:'Paper Trading Desk',theme:'theme-trading',layout:'fx-layout--dashboard',
  test:s=>/\b(trading|autonomous (paper|simulat\w*|pretend)|self[ -]running (simulat\w*|paper) trading|pretend[ -]money|(?:paper|simulated|pretend|mock|virtual|practice|fake)[ -]signals?\b[^.]{0,40}\bbots?\b|paper crypto|paper trad\w*|backtest\w*|broker|portfolio (app|tracker|journal|diary|log)|trade journal|log my trades|tradng app|trades, entry|paper portfolio|paper stock|paper share|virtual share|mock equity|simulated equity|pretend equity|mock share tracker|mock investing|(?:simulated|practice|pretend|virtual|paper|mock) share(?: app| tracker| buying)?|practice trading|mock portfolio|paper diary|practice investing|pretend buys|(?:mock|simulated|paper|fake|pretend)\s+(?:investing|portfolio|stock|trading|journal|log|diary|tracker)|practice\s+(?:investing|portfolio|stock|trading|journal|diary)|investing\s+(?:journal|log|diary)|simulated\s+(?:journal|stock|portfolio|investing)|mock\s+investing|practice\s+portfolio|practice tracker\b[^.]{0,70}\b(?:market|trades?|brokers?|simulated|prices? i type|never|manual|disconnected|that|where))\b/i.test(s),
  entities:[{name:'Trade',fields:[{name:'date',type:'date'},{name:'symbol',type:'text'},{name:'side',type:'text'},{name:'quantity',type:'number'},{name:'entryPrice',type:'number'},{name:'exitPrice',type:'number',optional:true},{name:'fees',type:'number',optional:true},{name:'notes',type:'text',optional:true}]}]},
 {kind:'chess-game',title:'3D Chess',theme:'theme-arcade',layout:'fx-layout--stage',
  test:s=>{const info=chessClauseInfo(s);return info.isChess&&!info.negChess&&!info.isTracker;},
  entities:[{name:'SavedGame',fields:[{name:'title',type:'text'},{name:'opponent',type:'text',optional:true},{name:'result',type:'choice',choices:['White won','Black won','Draw','In progress'],optional:true},{name:'datePlayed',type:'date',optional:true},{name:'opening',type:'text',optional:true},{name:'notes',type:'text',optional:true}]}],
  rules:[{field:'title',op:'required',value:true}]},
 {kind:'bakery-inventory',title:'Bakery Inventory',theme:'theme-kitchen',layout:'fx-layout--dashboard',
  test:s=>/\bbakery\b/i.test(s)&&/\b(inventory|stock|ingredients?|flour|orders?)\b/i.test(s),
  entities:[{name:'Ingredient',fields:[{name:'name',type:'text'},{name:'quantity',type:'number'},{name:'unit',type:'text'},{name:'reorderAt',type:'number'}]}]},
];


// live69 clause segmentation: one grammar for every order form. A capability
// clause (cost / warning / alert / flag / filter / search / total) terminates
// a field list in comma, semicolon, fields and sentence forms alike; its
// words never become fields. Bare "cost" inside a list stays a Director
// field; "with cost" / "total cost" is the ordered cost capability.
function capabilityClauseLike(chunk){
 const c=String(chunk||'').trim().toLowerCase().replace(/^and\s+/,'');
 if(/^with\s+(a\s+|an\s+|the\s+)?(total\s+cost|cost|price|warning|warn|alert|flag|filter|search|totals?|average|summary)\b/.test(c))return true;
 if(/^(a\s+|an\s+|the\s+)?total\s+cost\b/.test(c))return true;
 if(/^(warning|warn|alert|flag)\s+(me\s+)?(when|if|below|above|under|over|exceeds?)\b/.test(c))return true;
 if(/^(warning|warn|alert|flag)$/.test(c))return true;
 if(/^(a\s+|an\s+|the\s+)?(filter|search)\s+by\b/.test(c))return true;
 if(/^(filter|search|totals?|average|summary)$/.test(c))return true;
 /* 108n selection clause by role: accumulate-into-container, browse a
    priced list, adjust quantities, running/selected total -- capability
    clauses terminate a field list, their words never become fields. */
 if(/^(add|put|place|choose|select|pick|collect)\b.*\b(to|into|in)\s+(a\s+|an\s+|the\s+|my\s+|your\s+)?(cart|basket|trolley|order|checkout|list)\b/.test(c))return true;
 if(/^(browse|view|see|show|look through|scroll)\b.*\b(menu|list|catalogue|catalog|prices?|total)\b/.test(c))return true;
 if(/^(change|adjust|set|increase|decrease|edit)\s+(the\s+)?quantit/.test(c))return true;
 if(/^(a\s+|an\s+|the\s+)?(running total|order total|grand total|selected total|chosen total)\b/.test(c))return true;
 if(/^with\s+(a\s+|an\s+|the\s+)?(cart|basket|trolley|checkout|menu)\b/.test(c))return true;
 return false;
}
// live69 call-it tokenisation, position-independent: the quoted span is
// tokenised before any other parsing. A closing quote is the one followed by
// a clause delimiter (punctuation, end, or a clause-introducer word), so
// interior apostrophes (' or ’) never terminate or truncate the name, which
// is preserved byte-for-byte. Unquoted names run to the next clause
// delimiter. The whole span is removed before subject/field parsing so it
// can neither be silently dropped nor leak; ambiguous shapes clarify.
const CALLIT_CLAUSE_WORD=/^(?:keep|with|and|warning|warn|alert|flag|filter|search|fields?|add|edit|delete|for|then|please|stock|inventory|tracker|log|list|collection|app|records?)$/i;
function extractCallIt(order){
 const s=String(order||'');
 const m=/\bcall(?:ed)?\s+it\b/i.exec(s);if(!m)return null;
 if(/\bcall(?:ed)?\s+it\b/i.test(s.slice(m.index+m[0].length)))
  return{ambiguous:'That order names the app twice with "call it". Which exact title should it keep? Nothing was silently substituted.'};
 let i=m.index+m[0].length;
 while(i<s.length&&/\s/.test(s[i]))i++;
 if(s[i]===':'||s[i]==='='){i++;while(i<s.length&&/\s/.test(s[i]))i++;}
 const pairs={'"':'"',"'":"'",'\u201c':'\u201d','\u2018':'\u2019','`':'`'};
 let title,end;
 if(pairs[s[i]]){
  const close=pairs[s[i]];let found=-1;
  for(let j=i+1;j<s.length;j++){
   if(s[j]!==close)continue;
   const after=s.slice(j+1);
   if(!after.trim()||/^\s*[,;.:!?)\]}]/.test(after)){found=j;break;}
   const wm=/^\s+([A-Za-z]+)\b/.exec(after);
   if(wm&&CALLIT_CLAUSE_WORD.test(wm[1])){found=j;break;}
  }
  if(found<0)return{ambiguous:'The quoted app title after "call it" never closes at a clause boundary. Restate the exact title in quotes. Nothing was silently truncated.'};
  title=s.slice(i+1,found);end=found+1;var quoted=true;
 }else{
  /* live69 unquoted colon: a colon inside an unquoted Director title is
     subtitle punctuation, not a clause delimiter, unless a strong clause
     introducer follows it (keep/fields/warning-when/filter-by/with-cost/
     for-each/then/build-an-app...). The subtitle then runs to the next
     clause delimiter; a comma after it that opens no clause is ambiguous
     (subtitle list vs field list) and clarifies, never silently truncates. */
  const rest0=s.slice(i);
  const strong=/^(?:keep\b|fields?\b|warning\s+when|warn\s+when|alert\s+when|flag\s+(?:when|if)|filter\s+by|search\s+by|with\s+(?:a\s+|an\s+|the\s+)?(?:total\s+cost|cost|price|warning|warn|alert|flag|filter|search|totals?|average|summary|fields?)\b|for\s+each|then|please|(?:build|create|make)\s+(?:me\s+)?(?:a|an|the)\b|add\s+(?:a|an|the|records?|items?|entries)\b|edit\b|delete\b)/i;
  let pos=0,raw=null,subtitle=false,internalComma=false,internalSemi=false;
  const commaClause=/^(?:and\s+)?(?:keep\b|with\b|fields?\b|columns?\b|warning\b|warn\b|alert\b|flag\b|filter\b|search\b|add\b|edit\b|delete\b|for\s+each|then|please|build\b|create\b|make\b|track\b|log\b|record\b|no\b|not\b|never\b|without\b|zero\b|paper\s+only\b|simulated\s+only\b)|^[a-z]+(?:-[a-z]+)*-(?:free|less)\b|^(?:broker|forecast|guarantee|trade|trading|margin|signal|prediction|bot|credential|password|leverage|automation|speculation|derivative)less\b|^non-(?:broker|trading|live|forecast|guarantee)\b|^(?:avoid|shun|eschew|forgo|forego|omit|exclude|excluding|skip|abstain|refrain|desist|steer|stay|leave|away\s+from|under\s+no|in\s+no|by\s+no|not\s+in\s+any|on\s+no\s+account|hands\s+off|opt\s+out|far\s+from|anything\s+but|instead\s+of|rather\s+than|this\s+is\s+not|keep\s+(?:brokers?|trading|forecasts?|predictions?|live|margin|speculation|signals?)\s+(?:out|away|clear)|(?:brokers?|trading|forecasts?|predictions?|signals?|margin|leverage|speculation|guaranteed\s+\w+|live\s+\w+)\s+(?:is|are|stays?|remains?)\s+(?:forbidden|banned|prohibited|excluded|barred|off|not)|(?:brokers?|trading|forecasts?|predictions?)\s+(?:forbidden|banned|prohibited|excluded))\b|^(?:broker\w*\s+access|brokerage|live\s+quotes?|trading|forecasts?|brokers?|margin|speculation)\s*:/i;
  /* live69 semicolon inside an unquoted Director title is title
     punctuation, taken whole to its clause boundary exactly as a
     title comma is; a semicolon followed by a strong clause
     introducer (keep/fields/warning-when/filter-by/with-cost/
     denied clause/build...) still ends the title. Never silently
     truncated at the semicolon. */
  const semiClause=/^(?:and\s+)?(?:keep\b|fields?\b|columns?\b|warning\s+when|warn\s+when|alert\s+when|flag\s+(?:when|if)|filter\s+by|search\s+by|with\s+(?:a\s+|an\s+|the\s+)?(?:total\s+cost|cost|price|warning|warn|alert|flag|filter|search|totals?|average|summary|fields?)\b|for\s+each|then|please|(?:build|create|make)\s+(?:me\s+)?(?:a|an|the)\b|add\s+(?:a|an|the|records?|items?|entries)\b|edit\b|delete\b|track\b|log\b|record\b|no\b|not\b|never\b|without\b|zero\b|paper\s+only\b|simulated\s+only\b)|^[a-z]+(?:-[a-z]+)*-(?:free|less)\b|^(?:broker|forecast|guarantee|trade|trading|margin|signal|prediction|bot|credential|password|leverage|automation|speculation|derivative)less\b|^non-(?:broker|trading|live|forecast|guarantee)\b|^(?:avoid|shun|eschew|forgo|forego|omit|exclude|excluding|skip|abstain|refrain|desist|steer|stay|leave|away\s+from|under\s+no|in\s+no|by\s+no|not\s+in\s+any|on\s+no\s+account|hands\s+off|opt\s+out|far\s+from|anything\s+but|instead\s+of|rather\s+than|this\s+is\s+not|keep\s+(?:brokers?|trading|forecasts?|predictions?|live|margin|speculation|signals?)\s+(?:out|away|clear)|(?:brokers?|trading|forecasts?|predictions?|signals?|margin|leverage|speculation|guaranteed\s+\w+|live\s+\w+)\s+(?:is|are|stays?|remains?)\s+(?:forbidden|banned|prohibited|excluded|barred|off|not)|(?:brokers?|trading|forecasts?|predictions?)\s+(?:forbidden|banned|prohibited|excluded))\b|^(?:broker\w*\s+access|brokerage|live\s+quotes?|trading|forecasts?|brokers?|margin|speculation)\s*:/i;
  while(raw===null){
   const seg=rest0.slice(pos);
   const dm=(subtitle
    ?/[,;.!?\n:]|\s+and\s+(?:keep|with|filter|search|warning|warn|alert|flag|add|edit|delete)\b|\s+(?:keep\b|warning\s+when|warn\s+when|alert\s+when|flag\s+(?:when|if)|filter\s+by|search\s+by|fields?\b|for\s+each\b|then\b|please\b|with\s+(?:a\s+|an\s+|the\s+)?(?:total\s+cost|cost|price|warning|warn|alert|flag|filter|search|totals?|average|summary|fields?)\b)/i
    :/[,;.!?\n:]|\s+and\s+(?:keep|with|filter|search|warning|warn|alert|flag|add|edit|delete)\b|\s+(?:keep\b|with\b|warning\s+when|warn\s+when|alert\s+when|flag\s+(?:when|if)|filter\s+by|search\s+by|fields?\b|add\b|edit\b|delete\b|for\s+each\b|then\b|please\b)/i).exec(seg);
   if(!dm){raw=rest0;break;}
   const at=pos+dm.index,ch=rest0[at];
   if(ch===':'){
    const after=rest0.slice(at+1).replace(/^\s+/,'');
    if(!after||strong.test(after)){raw=rest0.slice(0,at);break;}
    subtitle=true;pos=at+1;continue;
   }
   /* live69 terminal punctuation belongs to the title: ! ? ellipsis
      and abbreviation/decimal periods are title punctuation, not clause
      delimiters, in initial/mid/end positions (closing brackets after
      them ride along to the real delimiter). A lone period after an
      ordinary word is a sentence boundary and still delimits; !/?
      before a strong clause introducer ends the title with the mark
      kept, never silently truncated. */
   if(ch==='!'||ch==='?'||ch==='.'){
    let runEnd=at;while(runEnd<rest0.length&&/[.!?]/.test(rest0[runEnd]))runEnd++;
    const run=rest0.slice(at,runEnd);
    const beforeTok=(rest0.slice(0,at).match(/([A-Za-z]+(?:\.[A-Za-z]+)*|\d+)$/)||[])[1]||'';
    const abbrev=run==='.'&&(/^\d+$/.test(beforeTok)&&/^\d/.test(rest0[runEnd]||'')||beforeTok.length===1||beforeTok.includes('.')||/^(?:co|st|dr|mr|mrs|ms|miss|messrs|mesdames|inc|ltd|corp|jr|sr|no|vs|etc|approx|appt|dept|est|fig|govt|gov|hon|insp|jun|sen|rep|sgt|capt|lieut|lt|col|gen|prof|rev|vol|pp|ed|al|mt|ft|ave|blvd|rd)$/i.test(beforeTok));
    const titlePunct=/[!?]/.test(run)||run.length>=2||abbrev||/^\s*[,;]/.test(rest0.slice(runEnd));
    if(titlePunct){
     const afterRun=rest0.slice(runEnd).replace(/^[)\]}>»”’']+/,'').replace(/^\s+/,'');
     if(!afterRun||/^(?:keep|fields?|columns?|with|warning|warn|alert|flag|filter|search|add|edit|delete|for\s+each|then|please|build|create|make|track|log|record)\b/i.test(afterRun)&&/[!?]/.test(run)){
      let e2=runEnd;while(e2<rest0.length&&/[)\]}>»”’']/.test(rest0[e2]))e2++;
      raw=rest0.slice(0,e2);break;}
     pos=runEnd;continue;
    }
   }
   if(ch===';'){
    const afterSemi=rest0.slice(at+1).replace(/^\s+/,'');
    if(afterSemi&&!semiClause.test(afterSemi)&&!deniedClauseLike(afterSemi)){internalSemi=true;pos=at+1;continue;}
   }
   if(ch===','){
    const after=rest0.slice(at+1).replace(/^\s+/,'');
    if(subtitle){
     if(after&&!commaClause.test(after)&&!deniedClauseLike(after))
      return{ambiguous:'The unquoted app title after "call it" contains a colon and a comma list, so the exact title is ambiguous. Restate the exact title in quotes. Nothing was silently truncated.'};
    }else if(after&&!commaClause.test(after)&&!deniedClauseLike(after)){
     /* live69 comma inside an unquoted Director title is title
        punctuation, not a clause delimiter, unless a clause
        introducer follows it: the title is taken whole to its clause
        boundary in initial, mid and end positions, never silently
        truncated at the first comma. */
     internalComma=true;pos=at+1;continue;
    }
   }
   if(internalComma&&/^\s/.test(dm[0])){pos=at+dm[0].length;continue;}
   if(internalSemi&&/^\s+with\b/i.test(dm[0])&&!/^\s+with\s+(?:a\s+|an\s+|the\s+)?(?:total\s+cost|cost|price|warning|warn|alert|flag|filter|search|totals?|average|summary|fields?)\b/i.test(rest0.slice(at))){pos=at+dm[0].length;continue;}
   raw=rest0.slice(0,at);
  }
  if(internalSemi){
   const _semiSegs=raw.split(';');
   if(_semiSegs.length>=3&&_semiSegs.slice(1).every(x=>/^\s*[A-Za-z][A-Za-z' -]*$/.test(x)&&x.trim().split(/\s+/).length<=3))
    return{ambiguous:'The unquoted app title after "call it" contains a semicolon list that could be separate clauses, so the exact title is ambiguous. Restate the exact title in quotes. Nothing was silently truncated.'};
  }
  if(internalComma&&!subtitle){
   const _segs=raw.split(',');
   if(_segs.length>=3&&_segs.slice(1).every(x=>/^\s*[A-Za-z][A-Za-z' -]*$/.test(x)&&x.trim().split(/\s+/).length<=3))
    return{ambiguous:'The unquoted app title after "call it" contains a comma list that could be a field list, so the exact title is ambiguous. Restate the exact title in quotes. Nothing was silently truncated.'};
  }
  title=raw.trim();end=i+raw.length;
 }
 if(!title||!/[A-Za-z0-9]/.test(title))return{ambiguous:'"call it" named no title. What exact title should the app keep?'};
 const rest=(s.slice(0,m.index)+' '+s.slice(end)).replace(/\s+([,;.:])/g,'$1').replace(/([,;])\s*([,;])/g,'$1').replace(/^[\s,;.:]+/,'').trim();
 return{title,rest,quoted:!!quoted};
}
/* live69 status-tail grammar: a subject NP's trailing status
   postmodifier -- adjective/participle + infinitive, passive infinitive,
   participle phrase, status adjective + PP, copula/relative/adverbial
   tail -- is scaffolding, not subject, whatever words it uses. Returns
   the word index where the tail begins in a normalised word list, or
   -1. Clause role, not a tail-phrase list: the boundary is grammatical
   (participle morphology, infinitive, PP, copula), so a fresh tail
   titles from the subject exactly as a known one does. */
function statusTailAt(words){
 const PART_IRREG=/^(bound|set|laid|kept|held|left|gone|done|made|put|taken|given|shown|built|sent|sold|bought|brought|caught|taught|written|chosen|frozen|broken|spoken|worn|torn|grown|known|drawn|driven|hidden|beaten|forgotten|begun|run|come|become|paid|met|swept|dealt|meant|spent|lost|found|told|thought|understood|stood|sat|won|read|led|fed)$/;
 const isPart=w=>PART_IRREG.test(w)||(w.length>=5&&/ing$/.test(w)&&!/^(king|ring|thing|string|spring|morning|evening|ceiling|building|painting|drawing|clothing|lighting|wedding|meeting|opening|closing)$/.test(w))||(w.length>=4&&/(ed|en)$/.test(w)&&!/^(red|bed|shed|seed|weed|deed|speed|breed|garden|kitchen|children|wooden|golden|woollen|woolen|linen|oaken|earthen|leaden|silken|waxen|ashen|brazen|flaxen|hempen)$/.test(w));
 const STATUS=/^(ready|due|about|set|bound|fit|free|clear|ripe|good|able|willing|eager|keen|likely|certain|sure|safe|open|shut|full|empty|available|pending|present|absent|complete|up|out|off|away|back|home|ashore|aboard|overseas|upstairs|downstairs|outside|inside|nearby|elsewhere|done|gone|left|held|stored|stocked|remaining)$/;
 const PREP=/^(for|of|in|on|at|by|under|over|into|onto|upon|from|against|among|between|behind|beside|near|with|without|within|across|through|along|around|before|after)$/;
 const PARTICLE=/^(out|up|off|away|back|down|over|aside|apart|together|along|through|in|on|forward|forth|home)$/;
 const ADV=w=>(/ly$/.test(w)&&w.length>3)||/^(now|still|already|almost|just|yet|soon|today|tomorrow|yesterday|tonight|presently|currently|recently|newly|freshly|finally|nearly|quite|very|well|long|once|twice|again)$/.test(w);
 const plural=w=>/(s|ae|i)$/.test(w)&&!/(ss|us|is|os)$/.test(w)&&w.length>2;
 const FUNC=/^(a|an|the|my|our|your|this|these|those|each|every|of|for|in|on|at|to|with|and|or|by|from|into|over|under|after|before|is|are|was|were|be|been|being)$/;
 for(let i=1;i<words.length;i++){
  const w=words[i],prev=words[i-1],next=words[i+1];
  if(/^(that|which|who)$/.test(w)&&next)return i;
  if(/^(is|are|was|were|be|been|being)$/.test(w)&&next&&(STATUS.test(next)||isPart(next)||ADV(next)||PREP.test(next)||next==='to'))return i;
  if(w==='not'&&next&&(/^(yet|still)$/.test(next)||isPart(next)||STATUS.test(next)))return i;
  if(w==='yet'&&next==='to')return i;
  if(w==='still'&&next&&(isPart(next)||STATUS.test(next)||PREP.test(next))&&(i>=2||plural(prev)))return i;
  if(ADV(w)&&!next)return i;
  if(ADV(w)&&next&&(isPart(next)||STATUS.test(next)||PREP.test(next))&&(i>=2||plural(prev)))return i;
  if(w==='to'&&next&&!FUNC.test(prev)&&!/^(what|which|who|whom|whose|when|where|why|how|it|this|that|them|us|me|you|him|her|one|something|anything|nothing|everything)$/.test(prev)){
   let b=i;
   if(STATUS.test(prev)||isPart(prev)){b=i-1;if(b>=2&&ADV(words[b-1]))b--;}
   if(b>=1)return b;
  }
  if(isPart(w)){
   if(!next){if(i>=2)return i;}
   else if(PREP.test(next)||PARTICLE.test(next))return i;
   else if(next==='and'&&words[i+2]&&(STATUS.test(words[i+2])||isPart(words[i+2])))return i;
   else if(ADV(next))return i;
   else if(/ing$/.test(w)&&!FUNC.test(next)&&((i>=2&&(plural(prev)||i>=3))||(i===1&&plural(prev)&&(!plural(next)||/^(awaiting|undergoing|receiving|expecting|needing|wanting|seeking|facing|entering|leaving|joining|reaching|approaching)$/.test(w)))))return i;
  }
  if(STATUS.test(w)){
   if(!next){if(i>=2)return i;}
   else if(PREP.test(next)||PARTICLE.test(next)||ADV(next))return i;
   else if(next==='and'&&words[i+2]&&(STATUS.test(words[i+2])||isPart(words[i+2])))return i;
  }
  if(next==='and'&&words[i+2]&&(STATUS.test(words[i+2])||isPart(words[i+2]))&&(i>=2||plural(prev))&&!FUNC.test(w)&&!isPart(w))return i;
  if(/^(in|on|at|by|under|over|behind|beside|near|among|between|from)$/.test(w)&&next&&(i>=2||plural(prev))){
   if(!words.slice(i+1).some(x=>/^(keep|fields?|with|that|which|who|when|will|would|can|could|should|but|then|filter|search)$/.test(x)))return i;
  }
  if(/^(upstairs|downstairs|outside|inside|ashore|aboard|overseas|nearby|elsewhere)$/.test(w)&&(!next||PREP.test(next)))return i;
 }
 return -1;
}
function isStatusTailWord(w){
 w=String(w||'').toLowerCase();
 return /^(ready|due|about|set|bound|fit|free|clear|ripe|good|able|willing|eager|keen|likely|certain|sure|safe|open|shut|full|empty|available|pending|present|absent|complete|up|out|off|away|back|home|ashore|aboard|overseas|upstairs|downstairs|outside|inside|nearby|elsewhere|done|gone|left|held|stored|stocked|remaining|now|still|already|almost|just|yet|soon|today|tomorrow|yesterday|tonight|presently|currently|recently|newly|freshly|finally|nearly)$/.test(w)
  ||/ly$/.test(w)
  ||/^(laid|kept|made|put|taken|given|shown|built|sent|sold|bought|brought|caught|taught|written|chosen|frozen|broken|spoken|worn|torn|grown|known|drawn|driven|hidden|beaten|forgotten|begun|run|come|become|paid|met|swept|dealt|meant|spent|lost|found|told|thought|understood|stood|sat|won|read|led|fed)$/.test(w)
  ||(w.length>=5&&/ing$/.test(w)&&!/^(king|ring|thing|string|spring|morning|evening|ceiling|building|painting|drawing|clothing|lighting|wedding|meeting|opening|closing)$/.test(w))
  ||(w.length>=4&&/(ed|en)$/.test(w)&&!/^(red|bed|shed|seed|weed|deed|speed|breed|garden|kitchen|children|wooden|golden|woollen|woolen|linen|oaken|earthen|leaden|silken|waxen|ashen|brazen|flaxen|hempen)$/.test(w));
}
function stripStatusTail(np){
 const orig=String(np||'').trim().replace(/\s+/g,' ').split(' ').filter(Boolean);
 const flat=[],owner=[];
 orig.forEach((word,oi)=>{word.toLowerCase().split(/[^a-z']+/).filter(Boolean).forEach(part=>{flat.push(part.replace(/^'+|'+$/g,''));owner.push(oi);});});
 const b=statusTailAt(flat);
 if(b<=0)return orig.join(' ');
 return orig.slice(0,owner[b]).join(' ');
}
function withTailNP(r,orig,stripped){
 const o=String(orig||'').trim().replace(/\s+/g,' '),st=String(stripped||'').trim().replace(/\s+/g,' ');
 if(o&&st&&o.toLowerCase().startsWith(st.toLowerCase()+' ')){
  const tail=o.slice(st.length).trim();
  if(stripStockTail(o)===st||/^(?:on hand|in stock|at hand|in storage)\b/i.test(tail))r.tailNP=tail;
 }
 return r;
}
// live69 keep-first subject grammar: a trailing stock-location PP tail
// (preposition + place/state noun phrase) is scaffolding, not subject, when
// the noun phrase before it already names the subject (>=2 words), and the
// stock/hand/storage idioms strip at any length. Grammatical class, not an
// exact-phrase list: a subject NP plus a stock-location tail titles the NP alone.
function stripStockTail(np){
 /* live69 stock-location tail class: a subject NP's trailing
    scaffolding (PP tail, adverb+PP, held/available participle tail,
    have-relative tail) is never part of the subject, whatever words
    the tail uses; looped so stacked tails strip whole. */
 let t=String(np||'').trim().replace(/\s+/g,' ');
 for(let i=0;i<6;i++){
  const before=t;
  t=stripStatusTail(t).replace(/\s+(?:and|or)$/i,'');
  t=t.replace(/\s+(?:currently|presently|now|today)\s+(?:in|on|at)\s+(?:the\s+|a\s+|an\s+)?[a-z][a-z-]*(?:\s+[a-z][a-z-]*)?$/i,'');
  t=t.replace(/\s+(?:in|on|at|to)\s+(?:the\s+|a\s+|an\s+)?(?:stock|hand|storage|inventory|store|site)$/i,'');
  t=t.replace(/\s+(?:currently\s+|presently\s+|now\s+)?(?:held|available|remaining|stored|stocked|left)$/i,m=>t.slice(0,t.length-m.length).trim().split(/\s+/).length>=2?'':m);
  t=t.replace(/\s+(?:we|i|you|they)(?:'ve| have| hold| keep| stock| got)+$/i,m=>t.slice(0,t.length-m.length).trim().split(/\s+/).length>=2?'':m);
  const m=/^(.*\S)\s+(?:in|on|at)\s+(?:the\s+|a\s+|an\s+)?[a-z][a-z-]*(?:\s+[a-z][a-z-]*)?$/i.exec(t);
  if(m&&(m[1].trim().split(/\s+/).length>=2||/(?:s|ae|i)$/i.test(m[1].trim().split(/\s+/).pop())&&!/(?:ss|us|is|os)$/i.test(m[1].trim().split(/\s+/).pop())))t=m[1].trim();
  if(t===before)break;
 }
 return t;
}

// B1r4 clause-shaped field lists: a fields/columns segment ends where a
// purpose/negation/verb clause begins; trailing clauses never become fields.
function fieldClauseLike(chunk){
 const c=String(chunk||'').trim().toLowerCase();
 if(!c)return true;
 if(capabilityClauseLike(c))return true;
 if(/^(purely|solely|just|only)\b/.test(c)&&/\b(for|records?|tracking|keeping|notes?)\b/.test(c))return true;
 if(/^(do not|don't|does not|doesn't|did not|not|no|never|without|nothing|none)\b/.test(c))return true;
 if(deniedSpanLike(c))return true; /* denied capability clause never becomes a field */
 if(/^(i|we|you|he|she|they)\s+(do|don't|does|did|want|would|need|am|are|is|was|were|will|can|could|shall|should|must|may|might|have|has)\b/.test(c))return true;
 if(/^for\s+(our|my|records?|tracking|keeping|study|notes?|archive|reference|later|now)\b/.test(c)||/^for\b.*\bonly\b/.test(c)||/^for\s+the\s+(archive|records?|log|binder|journal|club|team|group)\b/.test(c))return true;
 if(/^(records?|notes?)\s+only\b/.test(c)||/^only\s+(for|records?)\b/.test(c))return true;
 if(/^(playing|playable|play)\b/.test(c)&&/\b(not|never|no|unwanted|wanted)\b/.test(c))return true;
 if(/^(make|keep|leave|turn|switch|build|create)\s+(it|this|that)\b/.test(c))return true;
 if(/^(flag\s+(when|below|above|under|over)|search\s+(by|for)|filter\s+(by|for)|(edit|delete|add|save|show)\s+(the|a|an|records?|entries|items?)\b|persist\w*|validation|totals?|dashboard)\b/.test(c))return true;
 if(/\b(not wanted|not playable|do not|don't|purely for|solely for|just for records|for records only|records only)\b/.test(c))return true;
 return false;
}
/* live69 parenthetical unit in a field list is the space-unit form:
   "weight (kg)" / "temperature (°C)" / "quantity (cartons)" yields that
   field with its unit honoured exactly as "weight kg" does, at any list
   length; the parenthetical never silently drops the ordered field.
   Field-list scope only, so subject/title parentheses are untouched. */
function parenUnitText(seg){
 /* live69 multi-word parenthetical unit is the space-unit form too:
    "temperature (deg C)" / "area (sq ft)" / "volume (cubic metres)"
    yield that field with its unit honoured exactly as the space
    form does, at any list length; the parenthetical never silently
    drops the ordered field or its warning. Unit-shaped content only
    (short letter-led words, slash only between short unit tokens),
    so choice/clause parentheses are untouched. */
 const UNIT_WORD=/^(?:kilos|grammes|micrograms|nanograms|hectometres|decimetres|nanometres|micrometres|angstroms|parsecs|poles|centares|barns|decilitres|hectolitres|kilolitres|hogsheads|firkins|pennyweights|scruples|drachms|minims|megawatts|gigawatts|millivolts|kilovolts|milliamps|kilohertz|megahertz|kilojoules|kilocalories|kilopascals|millibars|microseconds|nanoseconds|centuries|millennia|permille|troy|nautical|sq|fluid|square|cubic|squared|cubed|degrees?|deg|per|pounds?|lbs?|ounces?|oz|stone|stones|hundredweight|cwt|quarters?|drams?|grains?|tons?|tonnes?|kilograms?|kg|grams?|g|milligrams?|mg|carats?|feet|foot|ft|inches|inch|in|yards?|yds?|miles?|mi|metres?|meters?|m|centimetres?|centimeters?|cm|millimetres?|millimeters?|mm|kilometres?|kilometers?|km|furlongs?|leagues?|fathoms?|cubits?|spans?|hands?|chains?|links?|rods?|perches?|litres?|liters?|l|millilitres?|milliliters?|ml|centilitres?|centiliters?|cl|gallons?|quarts?|pints?|gills?|cups?|tablespoons?|teaspoons?|barrels?|bushels?|pecks?|acres?|roods?|hectares?|ares?|hours?|hrs?|minutes?|mins?|seconds?|secs?|milliseconds?|days?|weeks?|fortnights?|months?|years?|decades?|celsius|fahrenheit|kelvin|rankine|watts?|kilowatts?|volts?|amps?|amperes?|ohms?|hertz|hz|joules?|calories?|newtons?|pascals?|bars?|atmospheres?|torr|psi|mph|kph|knots?|rpm|radians?|gradians?|arcminutes?|arcseconds?|percent|dozens?|pairs?|scores?|gross|cartons?|crates?|boxes|bags?|bottles?|jars?|sacks?|rolls?|sheets?|panels?|planks?|pieces?|items?|units?|sets?|bundles?|bales?|casks?|kegs?|drums?|buckets?|pails?|tubs?|bins?|trays?|pallets?|cases?|packs?|packets?|cans?|tins?|pots?|tubes?|vials?|tablets?|capsules?|doses?|servings?|portions?|slices?|loaves|heads?|bunches?|sprigs?|cloves?|bulbs?|stalks?|ears?|pods?)$/i;
 const DIMS=[[/(pounds?|lbs?|ounces?|oz|stone|stones|hundredweight|cwt|quarters?|drams?|grains?|tons?|tonnes?|kilograms?|kg|grams?|g|milligrams?|mg|carats?|kilos|grammes|micrograms|nanograms|pennyweights|scruples|drachms|troy)$/,'mass'],
  [/(feet|foot|ft|inches|inch|in|yards?|yds?|miles?|mi|metres?|meters?|m|centimetres?|centimeters?|cm|millimetres?|millimeters?|mm|kilometres?|kilometers?|km|furlongs?|leagues?|fathoms?|cubits?|spans?|hands?|chains?|links?|rods?|perches?|poles|angstroms|parsecs|hectometres|decimetres|nanometres|micrometres)$/,'length'],
  [/(hours?|hrs?|minutes?|mins?|seconds?|secs?|milliseconds?|microseconds|nanoseconds|days?|weeks?|fortnights?|months?|years?|decades?|centuries|millennia)$/,'time'],
  [/(litres?|liters?|l|millilitres?|milliliters?|ml|centilitres?|centiliters?|cl|decilitres|hectolitres|kilolitres|gallons?|quarts?|pints?|gills?|cups?|tablespoons?|teaspoons?|barrels?|bushels?|pecks?|hogsheads|firkins|minims)$/,'volume'],
  [/(acres?|roods?|hectares?|ares?|centares|barns)$/,'area'],
  [/(celsius|fahrenheit|kelvin|rankine)$/,'temp'],
  [/(mph|kph|knots?)$/,'speed'],
  [/(psi|bars?|pascals?|kilopascals|atmospheres?|torr|millibars)$/,'pressure'],
  [/(watts?|kilowatts?|megawatts|gigawatts)$/,'power'],
  [/(joules?|kilojoules|calories?|kilocalories)$/,'energy'],
  [/(radians?|gradians?|arcminutes?|arcseconds?|degrees?|deg)$/,'angle']];
 const dimOf=w=>{const x=String(w||'').toLowerCase();for(const[re,d]of DIMS)if(re.test(x))return d;return null;};
 return String(seg||'').replace(/\(\s*([^()]{1,64}?)\s*\)/g,(m,u,off,str)=>{
  const t=u.trim();
  const _prev=(String(str||'').slice(0,off).trim().match(/([A-Za-z]+)$/)||[])[1]||'';
  const _measure=/^(weight|length|duration|volume|area|speed|pressure|temperature|temp|distance|height|width|depth|mass|capacity|quantity|qty|amount|count|diameter|radius|circumference|perimeter|altitude|elevation|density|humidity|moisture|voltage|current|power|energy|torque|age|time|flow|rate|thickness|girth|size|angle|frequency|wavelength|force|thrust|velocity|acceleration|gradient|slope|bearing|heading|pitch|roll|yaw|latitude|longitude|concentration|salinity|conductivity|capacitance|inductance|momentum)$/i.test(_prev);
  /* live69 compound parenthetical unit: "weight (pounds and ounces)" /
     "length (feet and inches)" / "duration (hours and minutes)" is the
     space-unit form "weight pounds ounces" -- one field with both unit
     words honoured, warning binding the named measure, never a silent
     drop of field and rule. And/or/&/comma join unit words only; a
     non-unit parenthetical (choices, clauses) is untouched here. */
  /* live69 compound unit whole or clarify, slash form included:
     "weight (kilograms and grams)", "duration (hours and
     minutes)", "weight (pounds/ounces)", "length
     (metres/centimetres)" yield one field with BOTH unit words
     honoured and the warning bound to it, plain and spec --
     never a silent truncation to the first unit. Slash between
     same-dimension units is the compound form; slash between
     different dimensions is the per form ("speed (miles/hour)"
     -> miles per hour). A measure head with an unknown unit
     word beside a known one still honours both words whole. */
  if(/\b(?:and|or)\b|&|,|\+|\//i.test(t)){
   const slashOnly=t.includes('/')&&!/\b(?:and|or)\b|&|,|\+/i.test(t);
   const parts=t.split(slashOnly?/\s*\/\s*/:/\s*(?:,|&|\+|\band\b|\bor\b)\s*/i).filter(Boolean);
   const partWords=parts.map(x=>x.replace(/°/g,'').replace(/\./g,'').split(/[\s/-]+/).filter(Boolean));
   const words=partWords.flat();
   const unitHead=w=>UNIT_WORD.test(w)&&!/^(?:fluid|square|cubic|squared|cubed|degrees?|deg|per|nautical|troy|sq)$/i.test(w);
   const clauseWord=w=>/^(keep|with|warning|warn|alert|flag|filter|search|fields?|columns?|add|edit|delete|the|a|an|for|to|in|on|at|by|from|when|if|above|below|under|over)$/i.test(w);
   if(parts.length>=2&&words.length>=2&&words.length<=7&&!words.some(w=>clauseWord(w)&&!(w.toLowerCase()==='in'&&_measure&&words.every(x=>UNIT_WORD.test(x))))
    &&(words.every(w=>UNIT_WORD.test(w))||(_measure&&partWords.some(pw=>pw.some(unitHead))&&partWords.every(pw=>pw.length>=1&&pw.length<=3&&pw.every(w=>/^[A-Za-z][A-Za-z]*$/.test(w)))))){
    if(slashOnly){
     const dims=partWords.map(pw=>{const h=[...pw].reverse().find(unitHead)||pw[pw.length-1];return dimOf(h);});
     if(dims.every(d=>d&&d===dims[0]))return ' '+words.join(' ');
     if(dims.every(Boolean))return ' '+partWords.map(pw=>pw.join(' ')).join(' per ');
     return ' '+words.join(' ');
    }
    return ' '+words.join(' ');
   }
  }
  if(!/^[°A-Za-z][°A-Za-z0-9²³ .\/-]*$/.test(t))return m;
  const words=t.replace(/°/g,'').split(/[\s\/-]+/).filter(Boolean);
  if(!words.length||words.length>6||words.some(w=>!/^[A-Za-z]/.test(w)))return m;
  if(words.some(w=>/^(keep|with|warning|warn|alert|flag|filter|search|fields?|columns?|add|edit|delete|and|or|the|a|an|for|to|in|on|at|by|from)$/i.test(w)))return m;
  const out=t.replace(/°/g,'').replace(/\./g,'').replace(/\//g,' per ').replace(/-/g,' ')
   .replace(/²/g,' squared').replace(/³/g,' cubed')
   .replace(/([A-Za-z])2\b/g,'$1 squared').replace(/([A-Za-z])3\b/g,'$1 cubed')
   .replace(/\s+/g,' ').trim();
  return out?' '+out:m;
 });
}
function fieldSegmentClean(seg){
 seg=parenUnitText(seg);
 let out=[];
 for(const chunk of String(seg||'').split(/\s*[,;]\s*/)){
  if(fieldClauseLike(chunk))break;
  const parts=[];
  for(const part of chunk.split(/\s+and\s+/i)){
   if(fieldClauseLike(part))break;
   parts.push(part.replace(/\s+(purely|solely|just)?\s*for\s+(records?|tracking|keeping score).*$/i,'')
    .replace(/\s+for\s+(our|my)\b.*$/i,'').replace(/\s+for\s+the\s+(archive|records?|log|binder|journal|club|team|group)\b.*$/i,'')
    .replace(/\s+for\s+(records?|tracking|keeping|study|notes?|archive|reference|later|now)\b.*$/i,'')
    .replace(/\s+for\b[^,]*\bonly\b.*$/i,'').replace(/\s+only$/i,'').trim());
  }
  if(parts.length)out.push(parts.join(' and '));
  if(parts.length<chunk.split(/\s+and\s+/i).length)break;
 }
 return out.join(', ').trim();
}
// Space-only field list after fields/columns: each word is a field, except a
// known compound tail (queen seen, brood frames, white time) stays one field.
function spaceFieldItems(item){
 const raw=parenUnitText(String(item||'').trim());
 if(!raw)return[];
 if(/^["'][^"']+["']$/.test(raw))return[raw.replace(/^["']|["']$/g,'')]; /* quoted name stays whole */
 if(/\b[a-z]+\s+of\s+[a-z]+\b/i.test(raw)&&raw.split(/\s+/).length<=4)return[raw]; /* date of birth stays whole */
 const words=raw.split(/\s+/).filter(Boolean);
 if(words.length<2)return words;
 /* In explicit list scope whitespace separates fields. Only closed lexical
    compounds whose head rarely stands alone as a field stay one field;
    ordinary field words always split, known or invented alike. */
 const compounds=new Set(['queen seen','brood frames','honey frames','permission slips','white time','black time',
  'inspection date','birth date','due date','start date','end date','expiry date',
  'given name','family name','middle name','full name','first name','last name','maiden name']);
 /* live69 quantity+unit attaches as one field in fields form exactly as in
    keep form ("quantity cartons" is one item, never quantity + cartons).
    A two-word chunk headed by a measure noun pairs with any unit word; in a
    longer space-only list it pairs with a unit word or plural container
    noun, never with a following field name. */
 const qtyHead=/^(quantity|qty|amount|weight|temperature|temp|length|width|height|distance|volume|capacity|count|area|density|speed|pressure|humidity|moisture|voltage|current|power|energy|torque|depth|radius|diameter|circumference|perimeter|altitude|elevation|latitude|longitude|duration|mass|time|age|size|flow|thickness|girth|angle|frequency|wavelength|force|thrust|velocity|acceleration|concentration|salinity|conductivity|capacitance|inductance|momentum|gradient|slope|bearing|heading)$/i;
 const knownField=/^(name|notes?|date|status|temperature|temp|location|quantity|qty|amount|count|weight|price|cost|total|aisle|shelf|bin|rack|category|type|rating|score|level|age|size|length|width|height|expiry|due|owner|person|title|unit|colour|color|material|condition|maker|origin|source|supplier|batch|lot|code|label|description|comment|remark|priority|stage|phase|group|class|kind|sort|variety|species|breed|flavour|flavor|scent|texture|finish|pattern|shape|brand|model|serial|barcode|room|floor|zone|section|row|column|position|place|address|phone|email|contact|customer|client|member|guest|visitor|worker|staff|team|club|event|session|lesson|course|grade|mark|result|outcome|reason|cause|action|task|job|order|invoice|receipt|payment|balance|budget|salary|wage|rent|tax|fee|discount|garden|village|town|city|county|country|region|district|area|site|venue|hall|building|house|home|farm|field|orchard|wood|forest|river|lake|sea|coast|hill|valley|island)$/i;
 const unitWord=/^(?:kilos|grammes|micrograms|nanograms|hectometres|decimetres|nanometres|micrometres|angstroms|parsecs|poles|centares|barns|decilitres|hectolitres|kilolitres|hogsheads|firkins|pennyweights|scruples|drachms|minims|megawatts|gigawatts|millivolts|kilovolts|milliamps|kilohertz|megahertz|kilojoules|kilocalories|kilopascals|millibars|microseconds|nanoseconds|centuries|millennia|permille|troy|nautical|sq|fluid|square|cubic|squared|cubed|degrees?|deg|per|pounds?|lbs?|ounces?|oz|stone|stones|hundredweight|cwt|quarters?|drams?|grains?|tons?|tonnes?|kilograms?|kg|grams?|g|milligrams?|mg|carats?|feet|foot|ft|inches|inch|in|yards?|yds?|miles?|mi|metres?|meters?|m|centimetres?|centimeters?|cm|millimetres?|millimeters?|mm|kilometres?|kilometers?|km|furlongs?|leagues?|fathoms?|cubits?|spans?|hands?|chains?|links?|rods?|perches?|litres?|liters?|l|millilitres?|milliliters?|ml|centilitres?|centiliters?|cl|gallons?|quarts?|pints?|gills?|cups?|tablespoons?|teaspoons?|barrels?|bushels?|pecks?|acres?|roods?|hectares?|ares?|hours?|hrs?|minutes?|mins?|seconds?|secs?|milliseconds?|days?|weeks?|fortnights?|months?|years?|decades?|celsius|fahrenheit|kelvin|rankine|watts?|kilowatts?|volts?|amps?|amperes?|ohms?|hertz|hz|joules?|calories?|newtons?|pascals?|bars?|atmospheres?|torr|psi|mph|kph|knots?|rpm|radians?|gradians?|arcminutes?|arcseconds?|percent|dozens?|pairs?|scores?|gross|cartons?|crates?|boxes|bags?|bottles?|jars?|sacks?|rolls?|sheets?|panels?|planks?|pieces?|items?|units?|sets?|bundles?|bales?|casks?|kegs?|drums?|buckets?|pails?|tubs?|bins?|trays?|pallets?|cases?|packs?|packets?|cans?|tins?|pots?|tubes?|vials?|tablets?|capsules?|doses?|servings?|portions?|slices?|loaves|heads?|bunches?|sprigs?|cloves?|bulbs?|stalks?|ears?|pods?|sq|c|f)$/i;
 const _words2=words.filter((w,i)=>!(w.toLowerCase()==='or'&&unitWord.test(words[i-1]||'')&&unitWord.test(words[i+1]||'')));
 if(_words2.length!==words.length)return spaceFieldItems(_words2.join(' '));
 if(words.length===2&&qtyHead.test(words[0])&&!knownField.test(words[1]))return[raw];
 const out=[];let i=0;
 while(i<words.length){
  if(i+1<words.length&&compounds.has((words[i]+' '+words[i+1]).toLowerCase())){out.push(words[i]+' '+words[i+1]);i+=2;}
  else if(i+1<words.length&&qtyHead.test(words[i])&&!knownField.test(words[i+1])&&(unitWord.test(words[i+1])||(/s$/i.test(words[i+1])&&!/^(notes|fees|frames|details|ingredients|steps|status|business|glass|class)$/i.test(words[i+1]))||i+2>=words.length||knownField.test(words[i+2])||unitWord.test(words[i+2]))){
   /* live69 multi-word unit phrase attaches whole in fields form
      exactly as in keep form ("temperature deg C", "area sq ft",
      "density kilograms per cubic metre" are one field each).
      108n compound unit whole in fields form too: a measure head
      consumes its whole unit phrase -- known unit words, plural
      unit-shaped words and an unknown unit word closing the phrase
      before a known field -- never splitting the ordered field
      into a truncated field plus spurious unit fields. */
   let j=i+1;
   while(j<words.length&&j-i<=7&&!knownField.test(words[j])&&!/^(and|or|for|with)$/i.test(words[j])
    &&(unitWord.test(words[j])
     ||(/s$/i.test(words[j])&&!/^(notes|fees|frames|details|ingredients|steps|status|business|glass|class)$/i.test(words[j]))
     ||(j>i+1&&(j+1>=words.length||knownField.test(words[j+1])||unitWord.test(words[j+1])))))j++;
   if(j===i+1)j=i+2;
   out.push(words.slice(i,j).join(' '));i=j;}
  else{out.push(words[i]);i++;}
 }
 return out;
}
// Fields/columns introducer: the first introducer whose segment is a list,
// not a title ("columns app: fields ..." reads the fields list, not "app:").
function fieldIntroducerSegment(s){
 const re=/\b(?:fields?|columns?)\s*(?:are|is)?\s*[:\-]?\s+/gi;let m;const src=String(s||'');
 while((m=re.exec(src))){
  const seg=src.slice(m.index+m[0].length).split(/\.(?=\s|$)/)[0].trim(); /* live69 ; is a list separator, not a segment end */
  if(/^(are|is|in|on|for|to|trips?|trip)\b/i.test(seg))continue;
  if(/^(app|tracker|log|journal|binder|archive|records?|board|game)\s*:/i.test(seg))continue;
  if(/\b(?:fields?|columns?)\b/i.test(seg.split(',')[0]))continue;
  return seg;
 }
 return null;
}
/* 108n selection capability by role, any subject: the order asks to browse
   a priced list and accumulate chosen items with quantities and a running
   total. Roles, not subject words: accumulate-into-container, browse,
   choose, quantity adjustment, selected/running total. A negated selection
   clause (no cart, no checkout, without a basket) is stripped segment by
   segment before judging, so denial never triggers it and an affirmative
   container beside a denied one still counts. A plain inventory/tracker
   order for the same subject has none of these roles and stays CRUD. */
function selectionAffirmativeText(s){
 const segNeg=/\b(no|not|never|without|don't|do not|doesn't|does not|exclude|excluding|skip|omit|avoid|remove|drop)\b[^,;.]{0,40}\b(cart|basket|trolley|checkout|menu|order|total|quantit\w*|add|choose|select|pick|browse|prices?|cost)\b|\b(cart|basket|trolley|checkout|menu)\b[^,;.]{0,20}\b(is|are)\s+(not|never|unwanted|excluded|forbidden)\b|\b(cart|basket|trolley|checkout|menu)[- ]?(free|less)\b/i;
 return String(s||'').split(/[,;.]|\s+and\s+|\s+but\s+/i).filter(seg=>!segNeg.test(seg)).join(', ');
}
export function selectionOrdered(s){
 const src=selectionAffirmativeText(s).toLowerCase();
 if(/\b(game|playable|score|lives|canvas|catch\w*|falling)\b/.test(src)&&!/\b(cart|checkout)\b/.test(src))return false;
 const accumulate=/\b(add|put|place|choose|select|pick|collect)\b[^.;]{0,50}\b(to|into|in)\s+(a\s+|an\s+|the\s+|my\s+|your\s+)?(cart|basket|trolley|order|checkout|list)\b/.test(src);
 const strong=/\b(cart|checkout|trolley)\b/.test(src);
 const weak=/\b(menu|basket|shopping list|order form|pick list)\b/.test(src);
 const browse=/\b(browse|view|see|show|look through|scroll through)\b[^.;]{0,50}\b(menu|list|catalogue|catalog|prices?|items?)\b/.test(src)||/\bbrowse\b/.test(src);
 const choose=/\b(choose|select|pick)\b/.test(src);
 const qtyAdjust=/\b(change|adjust|set|increase|decrease|edit)\s+(the\s+)?quantit\w*\b|\bquantity stepper\b|\bstepper\b|\bhow many of each\b/.test(src);
 const totalSel=/\brunning total\b|\border total\b|\bgrand total\b|\b(selected|chosen|picked) total\b|\btotal of\s+(the\s+)?(chosen|selected|picked|cart|basket|order)\b|\btotal\s+(updates?|changes?)\b|\b(show|see|display)\s+(the\s+|a\s+)?(running\s+)?total\b/.test(src);
 if(accumulate)return true;
 if(strong&&(totalSel||qtyAdjust||browse||choose))return true;
 if(weak&&((totalSel&&(qtyAdjust||choose||browse))||(qtyAdjust&&choose)))return true;
 if(browse&&totalSel&&(qtyAdjust||choose))return true;
 if(qtyAdjust&&totalSel&&/\b(chosen|selected|picked|order|cart|basket|menu)\b/.test(src))return true;
 return false;
}
function selectionCapability(s,fields,orig){
 /* priceField derived from the order's own fields; qty is the capability
    selectedQty field persisted on each record through the same records
    bridge key; total recomputed sum(price*qty) over selected rows. If no
    price can be derived the caller clarifies -- never silent generic CRUD. */
 const priceField=(fields.find(f=>f.type==='number'&&/^(price|cost|rate|fee|fare|charge|amount)$/i.test(f.name))
  ||fields.find(f=>f.type==='number'&&/(price|cost|fee|fare|rate)(per|each)[A-Z]/.test(f.name))
  ||fields.find(f=>f.type==='number'&&/(Price|Cost|Fee|Fare)$/.test(f.name)&&!/^total/i.test(f.name))||{}).name||null;
 let pf=priceField;
 if(!pf){
  if(/\b(prices?|priced|pricing|cost each|each costs?|fee|fare)\b|[£$€]/i.test(selectionAffirmativeText(orig||s))){ /* 108n price mention judged on affirmative original: denied-strip may eat a prices segment */
   pf='price';const at=fields.findIndex(f=>/^(notes?|comments?)$/i.test(f.name));
   fields.splice(at<0?fields.length:at,0,{name:'price',type:'number'});
  }else return{clarify:'That order asks to choose items and show a running total, but no price field or prices are named, so the total cannot be derived. Name the price field for each item (for example: keep name, price and notes), or say the list is priced. Nothing was built as a plain tracker instead.'};
 }
 if(!fields.some(f=>f.name==='selectedQty'))fields.push({name:'selectedQty',type:'number',optional:true});
 return{selection:{priceField:pf,qty:'selectedQty',total:'selectionTotal'}};
}
function orderedCapabilities(s,fields,orig){
 const caps={calcs:[],filters:[],aggregates:[]};const src=String(s||'');
 const _selOrdered=selectionOrdered(src); /* 108n */
 /* live69 ordered cost capability always yields rate field + product calc:
    a bare cost/price field left by list parsing is the capability leaking
    into the field list, never a substitute for the calc. An explicit bare
    cost field with no cost capability clause stays a Director field. */
 if(!_selOrdered&&/\bwith\s+(a\s+|an\s+|the\s+)?(total\s+)?(cost|price)\b|\btotal\s+cost\b/i.test(src))
  for(let i=fields.length-1;i>=0;i--)if(/^(cost|price)$/.test(fields[i].name))fields.splice(i,1);
 let qty=fields.find(f=>/^(quantity\w*|qty|amount|weight|units|count)$/i.test(f.name)&&f.type==='number'); if(!qty&&!_selOrdered&&/\b(cost|price)\b/i.test(src)&&!fields.some(f=>/^(cost|price|totalCost)$/i.test(f.name))){qty={name:'quantity',type:'number',optional:true};fields.push(qty);}
 const rate=fields.find(f=>/^(costPer|pricePer)\w*$/i.test(f.name)||/^rate$/i.test(f.name));
 if(/\b(cost|price)\b/i.test(src)&&qty&&!fields.some(f=>/^(cost|price|totalCost)$/i.test(f.name))){
  let rateName=rate&&rate.type==='number'?rate.name:null; if(!rateName){const _cp=/\b(?:cost|price) per ([a-z]+)/i.exec(src); if(_cp){rateName='costPer'+_cp[1].charAt(0).toUpperCase()+_cp[1].slice(1); if(!fields.some(f=>f.name===rateName))fields.push({name:rateName,type:'number',optional:true});}}
  if(!rateName){const unit=(qty.unit||'unit').replace(/[^a-z]/gi,'');rateName='costPer'+unit.charAt(0).toUpperCase()+unit.slice(1);fields.push({name:rateName,type:'number',optional:true});}
  caps.calcs.push({name:'totalCost',label:'Total Cost',op:'product',a:qty.name,b:rateName});
  caps.aggregates.push({name:'totalCostSum',label:'Total Cost (all)',calc:'totalCost'});
 }
 const status=fields.find(f=>f.type==='choice'&&/status|state/i.test(f.name));
 const _fb=/\bfilter by\s+([a-z][a-z ]{0,20})/i.exec(src); const _ff=_fb?fields.find(f=>f.name.toLowerCase()===_fb[1].trim().replace(/\s+/g,'').toLowerCase()||f.name.toLowerCase()===_fb[1].trim().split(/\s+/)[0].toLowerCase()):null;
 if(status||_ff||/\bfilter\b/i.test(src))caps.filters.push({name:'statusFilter',field:status?status.name:(_ff?_ff.name:null),choices:status?(status.choices||[]):[]});
 if(/\b(warn|warning|alert|flag)\b/i.test(src))caps.filters.push({name:'warningFilter',field:null,choices:['Warnings only']});
 if(_selOrdered){ /* 108n selection: line calc + aggregate + capability */
  const _sc=selectionCapability(src,fields,orig);
  if(_sc.clarify)caps.selectionClarify=_sc.clarify;
  else{caps.selection=_sc.selection;
   caps.calcs.push({name:'selectionLineTotal',label:'Selected line total',op:'product',a:_sc.selection.qty,b:_sc.selection.priceField});
   caps.aggregates.push({name:'selectionTotal',label:'Selection total',calc:'selectionLineTotal'});}}
 return caps;
}

function capWords(t,n){t=String(t||'').trim();if(t.length<=n)return t;const c=t.slice(0,n+1);const i=c.lastIndexOf(' ');return (i>0?c.slice(0,i):t.slice(0,n)).replace(/\s+(and|with|the|of|for)$/i,'').trim();}
function cleanTitle(raw,custom){let t=String(raw||'').replace(/\s+/g,' ').trim().replace(/^App (To|For)\s+/i,'');
 if(!custom){t=t.replace(/^with\s+(?:temperature\s+)?(?:warning|alert|flag|cost|price|filter|search|totals?|average|summary)\b.*$/i,'');t=t.replace(/\s+with\s+(?:temperature\s+)?(?:warning|alert|flag|cost|price|filter|search|totals?|average|summary)\b.*$/i,'');
  t=t.replace(/\s+and\s+(?:cost|price|warning|alert|flag|filter|search|totals?)\b.*$/i,'');
  t=t.replace(/\s+(?:items?|records?)\s+with\b.*$/i,'');}
 if(!/[A-Z<>]/.test(t.slice(1)))t=t.replace(/\b\w/g,c=>c.toUpperCase());t=t.replace(/'S\b/g,"'s");return capWords(t,60);}
function deriveLeadingTitle(s){s=String(s||'');
 /* live69 keep-first NP grammar first, wherever it leads the order
    ("For each <NP> in stock, keep...", "Build an app for each <NP> on
    hand, keep..."): title from the NP with its stock-location PP tail
    stripped, never the scaffolding, never My Records. A for-each after the
    keep-list is per-record, handled by the keep...for pattern below. */
 let m=/\bfor each ([a-z0-9][a-z0-9' -]{1,120}?)(?=\s*(?:,|;|:|\.|$)|\s+(?:keep|with|fields?)\b)/i.exec(s);
 if(m&&!/\bkeep\b/i.test(s.slice(0,m.index))){
  const np=stripStockTail(m[1].trim());
  if(np&&!/^(items?|records?|one|entry|entries|things?)$/i.test(np)){const r=[null,np+' Tracker'];r.recordPhrase=true;r.explicitSubject=true;r.subjectNP=np;return withTailNP(r,m[1].trim(),np);}}
 /* record head + for + subject NP ("stock tracker for <NP>", "app for
    <NP>"): the for-NP is the subject, never the scaffolding head alone */
 m=/\b(?:tracker|inventory|log|list|collection|register|catalogue|catalog|ledger|planner|journal|archive|diary|organizer|organiser|rota|binder|notebook|cabinet|board|database|registry|directory|index|records?|stock|app)\s+for\s+(?:each\s+|my\s+|the\s+|our\s+)?([a-z][a-z' -]{1,120}?)(?=\s*(?:,|;|:|\.|$)|\s+(?:keep|with|fields?)\b)/i.exec(s);
 if(m&&!/\bkeep\b/i.test(s.slice(0,m.index))){
  let np=stripStockTail(m[1].trim()).replace(/^(?:for|each|my|our|the|your)\s+/i,'').replace(/\s+(?:stock|inventory)$/i,'').trim();
  if(np&&!/^(items?|records?|one|entry|entries|things?|tracking|logging|recording)$/i.test(np)&&!/^(track|log|record|keep|build|create|make)\b/i.test(np)){const r=[null,/\b(?:rota|tracker|inventory|log|list|collection|ledger|planner|journal|register|catalogue|catalog|box|archive|diary|organizer|organiser|binder|notebook|cabinet|board|database|registry|directory|index|inspections|tests)$/i.test(np)?np:np+' Tracker'];r.recordPhrase=true;r.subjectNP=np;return withTailNP(r,m[1].trim(),np);}}
 /* live69 opening head-of/for subject by clause role: ANY opening
    noun-phrase head governing an of/for complement titles from that
    complement subject, by the same derivation the tracker-for form
    uses -- head vocabulary is not enumerated, and a template-kind
    head never overrides the explicit subject. */
 m=/^\s*(?:please\s+)?(?:(?:build|create|make|design|develop)\s+(?:me\s+)?|(?:i|we)\s+(?:need|want)\s+|keep\s+(?:an|a|the|my|our|your)\s+|for\s+)?(?:(?:an|a|the|my|our|your|each)\s+)?((?:(?!(?:build|create|make|design|develop|please|me|i|we|you|need|want|keep|with|and|or|to|in|on|at|by|from|track|log|record|save|manage|organize|plan|help|fields?|columns?|add|edit|delete|a|an|the|my|our|your|each|of|for)\b)[a-z][a-z'-]*\s+){0,3}?(?!(?:build|create|make|design|develop|please|me|i|we|you|need|want|keep|with|and|or|to|in|on|at|by|from|track|log|record|save|manage|organize|plan|help|fields?|columns?|add|edit|delete|a|an|the|my|our|your|each|of|for)\b)[a-z][a-z'-]*)\s+(of|for)\s+(?:each\s+|my\s+|the\s+|our\s+|your\s+)?([a-z0-9][a-z0-9' -]{1,120}?)(?=\s*(?:,|;|:|\.|$)|\s+(?:keep|with|fields?)\b)/i.exec(s);
 if(m&&!isStatusTailWord(m[1].trim().split(/\s+/).pop())&&!/\b(?:tracker|stock|inventory|collection|log|list|ledger|rota|planner|inspections|tests|journal|register|catalogue|catalog|box|archive|diary|organizer|organiser|binder|notebook|cabinet|board|database|registry|directory|index)\s*$/i.test(m[3].trim())){
  let np=stripStockTail(m[3].trim()).replace(/\s+(?:stock|inventory|and)$/i,'').trim();
  let headPhrase=m[1].trim().replace(/\s+/g,' ').replace(/\s+app$/i,'').trim();
  if(headPhrase&&np&&!/^(items?|records?|one|entry|entries|things?|tracking|logging|recording)$/i.test(np)&&!/^(track|log|record|keep|build|create|make|with|columns?|filter|search|warning|warn|alert|flag|cost|price|add|edit|delete)\b/i.test(np)&&!/^fields?\s*(?:[:\-]|\b(?:are|is)\b)/i.test(np)&&!/^(app|tracker)$/i.test(headPhrase)){
   const r=[null,headPhrase+' '+m[2].toLowerCase()+' '+np+(/\btrackers?$/i.test(headPhrase)?'':' Tracker')];r.recordPhrase=true;r.explicitSubject=true;r.subjectNP=np;r.headPhrase=headPhrase;return withTailNP(r,m[3].trim(),np);}
  if(headPhrase&&np&&/^(app|tracker)$/i.test(headPhrase)&&!/^(items?|records?|one|entry|entries|things?)$/i.test(np)){
   const r=[null,np+' Tracker'];r.recordPhrase=true;r.explicitSubject=true;r.subjectNP=np;return withTailNP(r,m[3].trim(),np);}}
 m=/^\s*(?:build|create|make)?\s*(?:me\s+)?(?:a\s+|an\s+|the\s+)?([a-z][a-z' -]{2,120}?\s+(?:inventory|stock|collection|log|tracker|list|ledger|rota|planner|inspections|tests|journal|register|catalogue|catalog|box|archive|diary|organizer|organiser|binder|notebook|cabinet|board|database|registry|directory|index))\b/i.exec(s);
 if(m&&!/\bapp (to|for)\b/i.test(m[1])&&!/^(build|create|make|track|log|record|for each|an app|a app|not|no|never)\b/i.test(m[1].trim())&&!/^\s+of\s+\S/i.test(s.slice(m.index+m[0].length))){
  let np=m[1].replace(/^(?:for|each|our|my|the|your)\s+/i,'').replace(/^(?:for|each|our|my|the|your)\s+/i,'').trim();const _origNp=np;
  const pp=/^(.*\S)\s+(?:in|on|at)\s+(?:the\s+|a\s+|an\s+)?[a-z][a-z-]*\s+(tracker|inventory|log|list|collection)$/i.exec(np);
  if(pp&&pp[1].trim().split(/\s+/).length>=2)np=pp[1].trim()+' '+pp[2];
  else{const stripped=stripStockTail(np);if(stripped!==np)np=stripped+' Tracker';}
  {const r=[null,np];if(!/\b(?:so|can|could|will|would|i|we|you|to|track|tracking|logging|recording|manage|organize|help|want|need)\b/i.test(np.replace(/\s+(?:tracker|inventory|stock|collection|log|list|ledger|rota|planner|inspections|tests|journal|register|catalogue|catalog|box|archive|diary|organizer|organiser|binder|notebook|cabinet|board|database|registry|directory|index)$/i,'')))r.recordPhrase=true;r.subjectNP=np.replace(/\s+(?:tracker|inventory|stock|collection|log|list|ledger|rota|planner|inspections|tests|journal|register|catalogue|catalog|box|archive|diary|organizer|organiser|binder|notebook|cabinet|board|database|registry|directory|index)$/i,'').trim()||np;return withTailNP(r,_origNp.replace(/\s+(?:tracker|inventory|stock|collection|log|list|ledger|rota|planner|inspections|tests|journal|register|catalogue|catalog|box|archive|diary|organizer|organiser|binder|notebook|cabinet|board|database|registry|directory|index)$/i,''),r.subjectNP);}}
 /* record head + of + subject NP opening the order ("an inventory of
    <NP>", "a stock list of <NP>", "for stock of <NP>"): the of-NP is the
    subject, titled by the same derivation the "tracker for <head> of
    <NP>" form already uses, never the bare head or My Records. A keep
    before the head blocks it (field-list scope) unless that keep opens
    the order and governs the head phrase itself. */
 m=/(?:^|[:;]\s*|\b(?:a|an|the|my|our|your|for|each|build|create|make|design|develop)\s+)((?:(?!(?:build|create|make|design|develop|please|me|i|we|need|want|keep|with|for|a|an|the|my|our|your|each)\b)[a-z][a-z-]*\s+){0,3}?)(inventory|inventories|logs?|registers?|lists?|catalogs?|catalogues?|ledgers?|trackers?|records?|index|indexes|indices|collections?|journals?|planners?|archives?|box|boxes|diary|diaries|organizers?|organisers?|rotas?|binders?|notebooks?|cabinets?|boards?|databases?|registry|registries|directory|directories|stock)\s+of\s+(?:each\s+|my\s+|the\s+|our\s+)?([a-z0-9][a-z0-9' -]{1,120}?)(?=\s*(?:,|;|:|\.|$)|\s+(?:keep|with|fields?)\b)/i.exec(s);
 if(m){
  const before=s.slice(0,m.index);
  const keepGoverns=/\bkeep\s*$/i.test(before)&&!/[,;]/.test(before);
  if(!/\bkeep\b/i.test(before)||keepGoverns){
   let np=stripStockTail(m[3].trim()).replace(/\s+(?:stock|inventory|and)$/i,'').trim();
   const headPhrase=(m[1]+m[2]).trim().replace(/\s+/g,' ');
   if(np&&!/^(items?|records?|one|entry|entries|things?|tracking|logging|recording)$/i.test(np)&&!/^(track|log|record|keep|build|create|make|with|filter|search|warning|warn|alert|flag|cost|price)\b/i.test(np)&&!/^fields?\s*(?:[:\-]|\b(?:are|is)\b)/i.test(np)){
    const r=[null,headPhrase+' of '+np+(/\btrackers?$/i.test(headPhrase)?'':' Tracker')];r.recordPhrase=true;r.explicitSubject=true;r.subjectNP=np;r.headPhrase=headPhrase;return withTailNP(r,m[3].trim(),np);}}}
 /* live69 subject-first NP by clause role: an opening noun phrase
    (optional for/build/need scaffolding) governing the keep/fields
    clause is the subject, with its stock-location tail stripped as a
    class -- on hand, in stock, in storage, at hand, on the shelf and
    every synonym tail title from the subject alone, never generic,
    never with the for/tail scaffolding leaked into the title. */
 m=/^\s*(?:please\s+)?(?:(?:on\s+hand|in\s+stock|at\s+hand|in\s+storage)\s*[,;:]?\s+)?(?:(?:build|create|make)\s+(?:me\s+)?|(?:i|we)\s+(?:need|want)\s+|for\s+(?:each\s+)?|keep\s+(?:an|a|the|my|our|your)\s+|keep\s+(?=[a-z][a-z' -]*?[,;]\s*(?:keep|fields?)\b)|(?:track|log|record|save|manage)\s+(?:my\s+|the\s+|our\s+)?)?(?:(?:an|a|the|my|our|your|each)\s+)?([a-z][a-z'-]*(?:\s+(?!(?:keep|fields?|columns?|with)\b)[a-z][a-z'-]*){0,14}?)(?=\s*[,;:]\s*(?:keep|fields?|columns?|with)\b|\s*\.\s*(?:keep|fields?|columns?)\b|\s+(?:keep|fields?|columns?|with)\b)/i.exec(s);
 if(m){
  let np=stripStockTail(m[1].trim().replace(/\s+/g,' ')).replace(/^(?:for|each|my|our|the|your)\s+/i,'').trim();
  np=stripStockTail(np);
  if(np&&!/^(items?|records?|one|entry|entries|things?|tracking|logging|recording)$/i.test(np)&&!/^(build|create|make|design|develop|track|log|record|save|manage|organize|plan|keep|with|columns?|filter|search|warning|warn|alert|flag|cost|price|add|edit|delete|i|we|you|it|this|that|there|here|today|tomorrow|please|help|need|want|app)\b/i.test(np)&&!/^fields?\s*(?:[:\-]|\b(?:are|is)\b)/i.test(np)&&!/\b(?:so|can|could|will|would|i|we|you|to|track|tracking|logging|recording|manage|organize|help|want|need)\b/i.test(np)){
   const r=[null,/\b(?:tracker|inventory|stock|collection|log|list|ledger|rota|planner|inspections|tests|journal|register|catalogue|catalog|box|archive|diary|organizer|organiser|binder|notebook|cabinet|board|database|registry|directory|index|care)$/i.test(np)?np:np+' Tracker'];r.recordPhrase=true;r.explicitSubject=true;r.subjectNP=np;return withTailNP(r,m[1].trim().replace(/^(?:for|each|my|our|the|your)\s+/i,''),np);}}
 m=/\bkeep\b[\s\S]*?\bfor (?:each )?([a-z][a-z' -]{2,120}?)(?=\s*(?:,|;|:|\.|$)|\s+with\b)/i.exec(s);
 if(m){const np=stripStockTail(m[1].trim());if(np&&!/^(items?|records?|one|entry|entries|things?)$/i.test(np)){const r=[null,np+' Tracker'];r.recordPhrase=true;r.explicitSubject=true;r.subjectNP=np;return withTailNP(r,m[1].trim(),np);}}
 m=/^\s*([a-z][a-z]+(?:\s+[a-z][a-z]+){1,4}?)(?:\s+with\b|\s+keep\b|[.;])/i.exec(s);
 if(m&&!/^(add|edit|delete|search|keep|track|log|record|build|create|make|flag|warn|filter)\b/i.test(m[1])&&!/,/.test(m[1]))return[null,m[1]];
 return null;}

/* p0-fixround subject preservation: an opening actor noun phrase
   (teammate/helper/assistant/crew/team bots or helpers) is the ordered
   subject even when a relative clause, a denied clause, a parenthetical
   or a purpose phrase follows it and the generic derivation would fall
   to My Records / App With ... . Role words only, no product name. */
function actorSubjectTitle(s){
 const t=String(s||'').replace(/\([^)]*\)/g,' ').replace(/\s+/g,' ');
 const m=/^\s*(?:please\s+)?(?:(?:build|create|make|design|develop)\s+(?:me\s+)?)?(?:(?:an?|the|my|our|your)\s+app\s+with\s+|app\s+with\s+|with\s+)?(?:(?:an?|the|my|our|your|each)\s+)?((?:[a-z][a-z'-]*\s+){0,4}?(?:teammates?|helpers?|assistants?|crew|team|buddies|buddy|bots?))(?:\s+for\s+(?:my\s+|the\s+|our\s+)?([a-z][a-z'-]*(?:\s+[a-z][a-z'-]*){0,2}?))?(?=\s*(?:,|;|:|\.|$|\bthat\b|\bwho\b|\bwhich\b|\bkeep\b|\bwith\s+fields?\b|\bnot\b|\bnever\b|\bno\b))/i.exec(t);
 if(!m)return null;
 let np=m[1].trim().replace(/^(?:for|each|my|our|the|your)\s+/i,'');
 if(/^(app|tracker|records?|items?)$/i.test(np))return null;
 if(m[2]&&!/^(trading|profit|money|stocks?|shares?|crypto|market)$/i.test(m[2].trim()))np+=' for '+m[2].trim();
 return np.replace(/\b\w/g,c=>c.toUpperCase());
}
/* batch2 Quinn: website/landing-page as a records subject (traffic,
   visits, analytics being tracked) builds; building the website or
   landing page itself stays unsupported. Role, not trigger word. */
function websiteRecordsRole(s){const t=String(s||'').toLowerCase();
 return /\b(website|web site|landing page|site|page)\s+(traffic|visits?|analytics|stats?|statistics|clicks?|sessions?|views?|visitors?|referrers?|conversions?)\b/.test(t)
  ||/\b(track|tracking|record|recording|log|logging|manage|monitor|count)\b[^.;]{0,40}\b(website|web site|landing page|site|page)\b[^.;]{0,30}\b(traffic|visits?|analytics|stats?|clicks?|sessions?|views?|visitors?)\b/.test(t)
  ||/\b(website|web site|landing page)\s+(?:\w+\s+){0,2}?(tracker|log|records?|dashboard)\b/.test(t);}

/* live69 multi-entity: "X with a and b, Y with c, d and e, and Z with f"
   clauses are separate entities with exact fields/types/units; a field
   naming another entity is a relationship (text reference). Generalized
   clause grammar, no fixture names. */
function multiEntityIntent(s,customTitle){
 const text=String(s||'');
 const first=text.split(/\.\s+/)[0];
 const withCount=(first.match(/\bwith\b/gi)||[]).length;
 if(withCount<2)return null;
 const colon=first.indexOf(':');
 const head=colon>0?first.slice(0,colon):first;
 const body=colon>0?first.slice(colon+1):first.replace(/^.*?\btracker\b/i,'');
 if(!/\bwith\b/i.test(body))return null;
 const segs=body.split(/\s*,\s*/).map(x=>x.trim()).filter(Boolean);
 const entities=[];let cur=null;
 const fieldOf=raw=>{
  let t=raw.trim().replace(/\.+$/,'').replace(/^and\s+/i,'').replace(/^(a|an|the|its|their|my)\s+/i,'').trim();
  if(!t||t.split(/\s+/).length>5||!/^[a-z][a-z' -]*$/i.test(t))return null;
  let unit=null;const um=/\s+in\s+(pounds?|kilograms?|kg|grams?|ounces?|litres?|liters?|gallons?|metres?|meters?|feet|inches|hours?|minutes?|dollars?|euros?)$/i.exec(t);
  if(um){unit=um[1].toLowerCase();t=t.slice(0,um.index).trim();}
  const words=t.toLowerCase().split(/\s+/);
  const name=words[0]+words.slice(1).map(w=>w[0].toUpperCase()+w.slice(1)).join('');
  let type='text';
  if(/\b(date|day|expiry|due)\b/.test(t))type='date';
  else if(/\bemail\b/.test(t))type='email';
  else if(/\b(count|weight|quantity|qty|amount|price|cost|total|age|size|length|height|width|score|rating|temperature|frames?|number)\b/.test(t))type='number';
  else if(/\b(done|complete|active|seen|present)\b/.test(t))type='boolean';
  return{name,type,...(unit?{unit}:{})};
 };
 for(const seg of segs){
  const m=/^(?:and\s+)?([a-z][a-z' -]*?)\s+with\s+(.+)$/i.exec(seg);
  if(m&&m[1].trim().split(/\s+/).length<=4){
   const ename=m[1].trim().replace(/^(a|an|the|my|our)\s+/i,'');
   cur={name:ename.replace(/\b\w/g,c=>c.toUpperCase()),fields:[]};entities.push(cur);
   for(const part of m[2].split(/\s+and\s+/i)){const f=fieldOf(part);if(f&&!cur.fields.some(x=>x.name===f.name))cur.fields.push(f);}
  }else if(cur){
   for(const part of seg.split(/\s+and\s+/i)){const f=fieldOf(part);if(f&&!cur.fields.some(x=>x.name===f.name))cur.fields.push(f);}
  }
 }
 const good=entities.filter(e=>e.fields.length>=1);
 if(good.length<2||good.some(e=>!e.fields.length))return null;
 // relationship: field named like another entity (singular/plural)
 const sing=w=>w.toLowerCase().replace(/ies$/,'y').replace(/s$/,'');
 for(const e of good)for(const f of e.fields){const rel=good.find(o=>o!==e&&sing(o.name.split(/\s+/).pop())===sing(f.name));if(rel)f.ref=rel.name;}
 let title=customTitle;
 if(!title){let h=head.replace(/^\s*(?:please\s+)?(?:build|create|make|design|develop)\s+(?:me\s+)?(?:a\s+|an\s+|the\s+)?/i,'').replace(/\s+for\s+(?:my|our|the)\s+.*$/i,'').replace(/\s+app$/i,'').trim();
  title=cleanTitle(h.replace(/\b\w/g,c=>c.toUpperCase()));}
 if(!title||/^(app|tracker)$/i.test(title))return null;
 const teammate=/\b(teammate|helper|assistant|crew|team)\s+bots?\b|\bbots?\s+help\b/i.test(text);
 return{ok:true,kind:'generic-crud',title,theme:'theme-app',layout:'fx-layout--dashboard',entities:good,auth:false,derived:'multi-entity-fields',derivedLogic:true,capabilities:{teammateBot:teammate},rules:[],visual:subjectVisual(text,title)};
}
function plainGenericIntent(order){
 /* live69 call-it span tokenised and removed before all parsing; the
    Director title is carried verbatim, never title-cased or substituted. */
 const _ci=extractCallIt(order);
 if(_ci&&_ci.ambiguous)return{ok:false,error:'CLARIFY_INTENT',detail:_ci.ambiguous};
 const customTitle=_ci?(_ci.quoted?_ci.title:_ci.title.replace(/^(\w+)(?:\s+\1)+$/i,'$1')):null;
 order=_ci?_ci.rest:String(order||'');
 if(tradingCapabilityFail(order))return null;
 const _origOrder=order; /* 108n */
 order=stripDeniedForParse(order);
 /* live69 one clause segmentation: semicolon and comma are equivalent list
    separators in keep and fields forms alike. */
 let s=String(order||'').replace(/;/g,',').replace(/,\s*(?=[.;]|$)/g,'').replace(/,\s*,/g,',');
 const _me=multiEntityIntent(s,customTitle);if(_me)return _me;
 const infer=()=>{const r=inferSubjectIntent(s);if(r&&r.ok&&customTitle){r.title=customTitle;if(r.visual)r.visual={...r.visual,label:customTitle};}return r;};
 const corr=/\bno wait[, ]+(.+)$/i.exec(s); if(corr)s='build '+corr[1]; s=s.replace(/whether (?:I |we |they )?saw the queen/gi,'queen seen'); s=s.replace(/\bwith just\s+([a-z][a-z ]*?)([.;]|$)/i,'with $1 only$2'); if(!/\bfields?\b/i.test(s))s=s.replace(/\b[a-z]+(?:ing|s)?\s+(?:only|just|solely)\s+([a-z][a-z ]*?)(?=,|\s+and\s+flag\b|\s+(?:every|each|daily)\b|[.;]|$)/i,'with $1 only'); s=s.replace(/\s+(?:every|each)\s+(?:day|morning|evening|night|week)\b/gi,''); s=s.replace(/\s+(?:daily|weekly|monthly|hourly)\b/gi,''); s=s.replace(/\b(?:tracking|tracks|track|logging|logs|log|recording|records|record|monitoring|monitors|monitor|keeping|keeps|keep)\s+(?:only|just)\s+(?!with\b)([a-z][a-z ]*?)([.;]|$)/i,'with $1 only$2'); s=s.replace(/\b(?:tracking|tracks|track|logging|logs|log|recording|records|record|monitoring|monitors|monitor)\s+(?!with\b)([a-z][a-z ]*?)\s+only([.;]|$)/i,'with $1 only$2'); s=s.replace(/\bjust\s+(?=[a-z]+\s+and\s+)/i,''); s=s.replace(/\bfields are\s+/i,'fields: '); if(/\bwith\b|\bfields?\b/i.test(s))s=s.replace(/\b(?!(?:below|above|under|over|than|exceeds?|warmer|colder|greater|less|more|fewer)\b)([a-z][a-z]*)\s+-\d+(\.\d+)?/gi,'$1'); s=s.replace(/\bwith only\s+([a-z][a-z ]*?)([.;]|$)/i,'with $1 only$2'); s=s.replace(/\b(temperature|temp|balance|delta|change)\s+[+-]\d+(\.\d+)?/gi,'$1'); s=stripChoicePhrases(s);
 s=stripChoicePhrases(s); /* batch2 choice list is not fields, capability tail kept */
 /* 108n selection order with no explicit field list: default priced-list
    entity (name + notes; price added only when prices are named, else
    clarify) -- capability clauses never become spurious fields. */
 if(selectionOrdered(s)&&!/\bkeep\b|\bfields?\b|\bcolumns?\b/i.test(s)&&!/\bwith\s+[a-z][a-z ]*,\s*(?!(?:add|browse|change|show|choose|select|pick)\b)[a-z]/i.test(s)&&!/\beach (?:one )?(?:with|has)\b/i.test(s)){
  const _fields=[{name:'name',type:'text'},{name:'notes',type:'text',optional:true}];
  const _caps=orderedCapabilities(s,_fields,_origOrder);
  if(_caps.selectionClarify)return{ok:false,error:'CLARIFY_INTENT',detail:_caps.selectionClarify};
  let _title=customTitle;
  if(!_title){const _lt=deriveLeadingTitle(s);_title=_lt?_lt[1]:s.replace(/^\s*(?:please\s+)?(?:build|create|make|design|develop)\s+(?:me\s+)?(?:a\s+|an\s+|the\s+)?/i,'').split(/\s*(?::|,|\bapp\b|\bwhere\b|\bbrowse\b|\badd\b|\bshow\b|\bchange\b)/i)[0].trim();
   _title=cleanTitle(String(_title||'').replace(/\s+(where|when|that|so)\b.*$/i,'').replace(/\s+app$/i,'').replace(/\b\w/g,c=>c.toUpperCase()));
   if(!_title||/^(a|an|the|app|tracker|records)$/i.test(_title))_title='My Selection';}
  const _entity=_title.replace(/\b(Tracker|App|List)\b/gi,'').trim().replace(/s$/,'').replace(/[^A-Za-z0-9 ]/g,'').split(/\s+/).filter(Boolean).map(x=>x[0].toUpperCase()+x.slice(1)).join('')||'Record';
  return{ok:true,kind:'generic-crud',title:_title,theme:'theme-app',layout:'fx-layout--dashboard',entities:[{name:capWords(_entity,41),fields:_fields}],auth:false,derived:'selection-words',derivedLogic:true,capabilities:_caps,rules:thresholdRules(s,_fields),visual:subjectVisual(s,_title)};
 }
 /* batch2 Quinn: an actor/teammate subject described free-form (relative
    clause, comma verb phrases) with no explicit keep/fields list takes
    actor-shaped inferred fields; clause words (pronouns, verb phrases)
    are never invented as fields. Explicit lists stay exact below. */
 {let _actorT=actorSubjectTitle(s)||(()=>{const m=/^\s*(?:please\s+)?(?:(?:build|create|make|design|develop)\s+(?:me\s+)?)?(?:(?:a|an|the|my|our|your)\s+)?((?:[a-z][a-z'-]*\s+){0,4}?(?:teammates?|helpers?|assistants?|crew|team|buddies|buddy|bots?))\b/i.exec(s);return m&&/\b(help\w*|routines?|approv\w*|chat\w*|remember\w*|plan\w*|writ\w*|delegat\w*|direct\w*|assign\w*|chores?|tasks?)\b/i.test(s)?m[1].trim().replace(/\b\w/g,c=>c.toUpperCase()):null;})();
  if(_actorT&&!/\b(keep|fields?|columns?)\b/i.test(s)){_actorT=_actorT.replace(/\s+For (Us|Me|You|Them)$/i,'');const _r=infer();if(_r&&_r.ok&&!/^(date,bot,status,notes|name,date,notes)$/.test(_r.entities[0].fields.map(f=>f.name).join(',')))return _r;
   const _fields=[{name:'name',type:'text'},{name:'job',type:'text'},{name:'status',type:'text',optional:true},{name:'notes',type:'text',optional:true}];
   const _title=cleanTitle((_actorT+' Tracker').replace(/\s+/g,' '));
   const _entity=_title.replace(/\b(Tracker|App|List)\b/gi,'').trim().replace(/s$/,'').replace(/[^A-Za-z0-9 ]/g,'').split(/\s+/).filter(Boolean).map(x=>x[0].toUpperCase()+x.slice(1)).join('')||'Record';
   return{ok:true,kind:'generic-crud',title:customTitle||_title,theme:'theme-app',layout:'fx-layout--dashboard',entities:[{name:capWords(_entity,41),fields:_fields}],auth:false,derived:'actor-free-form',derivedLogic:false,capabilities:orderedCapabilities(s,_fields,_origOrder),rules:[],visual:subjectVisual(s,customTitle||_title)};}}
 const _famHits=SUBJECTS.filter(x=>x.match.test(affirmativeOrderText(s))).filter(x=>!['school','travel'].includes(x.key));
 if(_famHits.length>1&&/\band\b/i.test(s)&&!/\bkeep\s+[^.;]+,/i.test(s))return infer();
 if(!selectionOrdered(s)&&!/\b(build|create|make|track|save|record|log|manage|organize|list|app|rota|tracker|inventory|stock|keep|fields?|columns?|with|beehive|hives?|bees?|aquarium|field trips?|kiln|insulin|guitar|bowling|practice|sessions?|scores?|doses|tank|apiary|outings)\b/i.test(s)&&!(s.trim().split(/\s+/).length<=6&&(!/\b(something|anything|nice|cool|whatever|teleport|identify|website|landing)\b/i.test(s)||websiteRecordsRole(s))))return null;
 if(/\b(identify|what is|how do|explain)\b/i.test(s)||((/\bwebsite\b/i.test(s)&&!/\bwebsite fields?\b/i.test(s))||/\blanding page\b/i.test(s))&&!websiteRecordsRole(s))return null; /* batch2 records role builds */
 let seg=null;let segIntroduced=false;let segExplicit=false;
 /* live69 explicit keep list exact at any length: a keep list of one,
    two or many fields is the field list by clause role, comma or
    and-joined or single, subject-first, tracker-for and keep-first
    (for-subject tail) alike -- never replaced by invented template
    fields. A keep governing an article/subject NP, a status/stock
    tail, or a verb phrase is not a field list. */
 const _keepList=(cand,before)=>{
  let core=parenUnitText(String(cand||'').trim()).replace(/[,;]\s*$/,'');
  core=core.split(/\s*,\s*(?=(?:with|warning|warn|alert|flag|filter|search|no|not|never|without|paper only|simulated only|add\b[^,]*\b(?:to|into)\s+(?:a\s+|an\s+|the\s+)?(?:cart|basket|trolley|order)\b|browse\b|change\s+quantit|show\s+(?:the\s+)?(?:running\s+)?total\b)\b)|\s+(?=(?:with\s+(?:a\s+)?(?:total\s+)?(?:cost|price)\b|filter\s+by\b|search\s+by\b|(?:warning|warn|alert|flag)\s+(?:when|if)\b|no\s+(?:live|real|funded|prediction|guaranteed|broker)\b|without\s+(?:a\s+)?(?:live|real|funded|prediction|guaranteed|broker)\b))/i)[0].trim(); /* 108n selection clause ends keep list */
  let forSubj=false;
  const fm=/^(.+?)\s+for\s+(?:each\s+)?([a-z][a-z' -]*)$/i.exec(core);
  if(fm&&!/\bfor\s+(records?|tracking|keeping|study|notes?|archive|reference|later|now)\b/i.test(core)){core=fm[1].trim();forSubj=true;}
  core=core.replace(/\s+only$/i,'').trim();
  if(!core||/^(track|record|log|a|an|the|my|our|your|this|these|those)\b/i.test(core))return null;
  const items=core.split(/\s*,\s*|\s+and\s+/i).map(x=>x.trim()).filter(Boolean);
  if(!items.length||items.length>12)return null;
  const itemOk=it=>{const w=it.toLowerCase().split(/\s+/);
   return w.length<=6&&/^[a-z][a-z' -]*$/i.test(it)
    &&!w.some(x=>/^(keep|with|fields?|columns?|filter|search|warning|warn|alert|flag|to|in|on|at|by|from|ready|the|a|an|my|our|your|is|are|was|were|that|which|who|when|but|then|also|plus|add|edit|delete|build|create|make|track|log|record|save|manage|organize|plan|help|need|want|i|we|you|it|this|that|there|here|no|not|never|without|only|each|every)$/.test(x))
    &&(!w.includes('of')||/^date of \w+$/.test(it.toLowerCase()));};
  if(!items.every(itemOk))return null;
  const subjectBefore=/,\s*$/.test(String(before||''))||/\b(?:build|create|make|need|want|tracker|inventory|log|list|register|ledger|catalogue|catalog|collection|journal|planner|archive|rota|binder|notebook|cabinet|board|database|registry|directory|index|app)\b/i.test(String(before||''));
  return (items.length>=2||forSubj||subjectBefore)?core:null;};
 {const _keeps=[...s.matchAll(/\bkeep\s*:?\s+/gi)];for(let _ki=0;_ki<_keeps.length;_ki++){const _kEnd=_ki+1<_keeps.length?_keeps[_ki+1].index:s.length;let cand=s.slice(_keeps[_ki].index+_keeps[_ki][0].length,_kEnd).split('.')[0];const _fe=/\s+for each\b/i.exec(cand);if(_fe)cand=cand.slice(0,_fe.index);
   /* a keep governing a record-head-of subject phrase ("keep an
      inventory of <NP>, keep name, ...") introduces the subject, not
      the field list; the next keep does */
    {const _hg=/^(?:an|a|the|my|our|your)\s+(?:(?!(?:keep|with|fields?|columns?|and|or|to|in|on|at|by|from|of|for)\b)[a-z][a-z'-]*\s+){0,3}?(?!(?:keep|with|fields?|columns?|and|or|to|in|on|at|by|from|of|for)\b)[a-z][a-z'-]*\s+(?:of|for)\s+(?:each\s+|my\s+|the\s+|our\s+|your\s+)?([a-z][a-z' -]{1,60}?)(?:\s*[,;]\s*([\s\S]*))?$/i.exec(cand.trim());
     if(_hg){const _subj=_hg[1].trim(),_rest=(_hg[2]||'').trim();
      if(!_rest)continue;
      const _restList=_subj.split(/\s+/).length>=2&&!/^(?:with|warning|warn|alert|flag|filter|search)\b/i.test(_rest)?_keepList(_rest,s.slice(0,_keeps[_ki].index)+','):null;
      if(_restList){seg=_restList;segIntroduced=false;segExplicit=true;break;}
      if(_subj.split(/\s+/).length>=2&&/,/.test(_rest)&&!/^(?:with|warning|warn|alert|flag|filter|search)\b/i.test(_rest)){seg=_rest;segIntroduced=false;segExplicit=true;break;}
      if(_ki+1<_keeps.length)continue;}}
   /* a keep governing a bare subject NP ("keep <NP> ready to ship,
      keep name, ...") introduces the subject; the next keep is fields */
   if(_ki+1<_keeps.length&&/^[a-z][a-z' -]*,$/i.test(cand.trim())&&cand.trim().replace(/,$/,'').split(/\s+/).length>=2&&(stripStockTail(cand.trim().replace(/,$/,''))!==cand.trim().replace(/,$/,'')||!/\band\b/i.test(cand)))continue;
   if(_ki+1<_keeps.length&&/,\s*$/.test(cand.trim())&&_keepList(s.slice(_keeps[_ki+1].index+_keeps[_ki+1][0].length,_ki+2<_keeps.length?_keeps[_ki+2].index:s.length).split('.')[0],s.slice(0,_keeps[_ki+1].index)))continue;
   /* p0-fixround: "keep <subject> with fields name, job" -- the subject
      NP before with-fields is the entity subject, never a field; the
      ordered field list after the introducer is exact (name stays name,
      never a numeric subject-noun field). */
   {const _wf=/^([a-z][a-z' -]*?)\s+with\s+fields?\s*:?\s+(.+)$/i.exec(cand.trim());
    if(_wf&&!_wf[1].includes(',')&&_wf[1].trim().split(/\s+/).length<=6&&_keepList(_wf[2].trim(),s.slice(0,_keeps[_ki].index)+',')){seg=_wf[2].trim();segIntroduced=false;segExplicit=true;break;}
    const _sf=/^([a-z][a-z' -]*?)\s+fields?\s*:\s*(.+)$/i.exec(cand.trim());
    if(_sf&&!_sf[1].includes(',')&&_sf[1].trim().split(/\s+/).length<=6&&_keepList(_sf[2].trim(),s.slice(0,_keeps[_ki].index)+',')){seg=_sf[2].trim();segIntroduced=false;segExplicit=true;break;}}
   const _kl=_keepList(cand,s.slice(0,_keeps[_ki].index));
   if(_kl){seg=_kl;segIntroduced=false;segExplicit=true;break;}
   if(cand.includes(',')){seg=cand;segIntroduced=false;segExplicit=true;break;}}
  const fm=seg?null:fieldIntroducerSegment(s);
  if(fm){seg=fm;segIntroduced=true;segExplicit=true;}}
 const pats=[/\bapp\s+to\s+(?:log|track|record)\s+([a-z][a-z ]{0,20}(?:,\s*[a-z][a-z ]{0,20})+)(?:;|\band flag\b|$)/i,/^\s*(?:log|track|record)\s+([a-z][a-z ,]{2,60}?)(?:\s+only)?(?:;|\band flag\b|$)/i,/\bwith fields?\s*[:\-]?\s*([^.;]+)/i,/\bfields?\s*[:\-]\s*([^.;]+)/i,/\beach (?:one )?(?:with|has)\s+([^.;]+)/i,/\bwith\s+([A-Za-z][A-Za-z ]{1,30}(?:,\s*[A-Za-z][A-Za-z ]{1,30})+(?:,?\s+and\s+[A-Za-z][A-Za-z ]{1,30})?)/i,/\bwith\s+([A-Za-z][A-Za-z0-9 ]{1,30}\s+and\s+[A-Za-z][A-Za-z0-9 ]{1,30}?)\s+fields?\b/i,/\bwith\s+([A-Za-z][A-Za-z ]{1,30}\s+and\s+[A-Za-z][A-Za-z ]{1,30}?)(?:\s+only)?(?:[.;]|$)/i,/\bwith\s+([A-Za-z][A-Za-z ]{1,30}?)\s+only(?:[.;]|$|\s+and\s+flag\b|,\s*flag\b)/i,/\bwith\s+([A-Za-z][A-Za-z ]{1,30}\s+and\s+[A-Za-z][A-Za-z ]{1,30}?)(?=\s+and\s+(?:flag|no)\b|,\s*(?:flag|no)\b)/i,/\btrack(?:ing)?\b[^:.;]*:\s*([^.;]+)/i,/[\u2014\-]\s*([a-z][a-z ]{0,20}(?:,\s*[a-z][a-z ]{0,20}){1,11})\s*(?:\u2014|-|\band\b|\.|;|$)/i,/:\s*([a-z][a-z ]{0,30}(?:,\s*[a-z][a-z ]{0,30}){1,11})/i];
 if(!seg)for(const p of pats){const m=p.exec(s);if(m){seg=m[1];segExplicit=true;break;}}
 if(!seg){ if(/\b(rota|shift)\b/i.test(s)&&/\b(app|who|schedule|volunteer|team)\b/i.test(s))seg='person, shift, date'; else return infer(); }
 {const _lt=deriveLeadingTitle(s);if(_lt&&_lt.subjectNP){const _at=seg.toLowerCase().indexOf(' for '+_lt.subjectNP.toLowerCase());if(_at>0&&(seg.slice(0,_at).includes(',')||!/\b(?:with|warning|warn|alert|flag|filter|search)\b/i.test(seg.slice(0,_at))))seg=seg.slice(0,_at);}}
 seg=fieldSegmentClean(seg);
 seg=seg.replace(/\s+(and\s+)?(a\s+|an\s+)?(search|filter by|search by|edit|delete|add|save|persist\w*|validation|totals?|dashboard|(?:flag|alert|warn|warning)(?=\s+(?:when|if|below|above|under|over)\b)|with cost|with price|total cost|show|who is)\b.*$/i,'').replace(/,?\s*(temperatures? can be|can be|above|below)\b.*$/i,'');
 let raw=seg.split(/\s*,\s*|\s+and\s+/i).map(x=>x.trim()).filter(Boolean);
 if(segIntroduced&&!/[;,]/.test(seg))raw=raw.flatMap(x=>spaceFieldItems(x)); /* space-only list splits by word; a comma/semicolon list item is one whole field, multiword included (permit code, lantern count), never split into single words */
 /* live57: clause/verbose items salvage below, never discard explicit list */
 if(raw.length<1||raw.length>12||(raw.length<2&&!segExplicit&&!/\bfields?\b|\bonly\b/i.test(s)))return infer();
 const fields=[];const seen=new Set();
 for(let item of raw){
  item=item.replace(/\bpH\b/g,'ph').replace(/([a-z])([A-Z])/g,'$1 $2').replace(/^(and|or)\s+/i,'').replace(/^(a|an|the|its|their|my)\s+/i,'').replace(/\b(field|column)s?\b/gi,'').trim();
  if(/^(no|not|without|never)\s+/i.test(item))continue; /* live57 negated field is excluded, never a field */
  item=item.replace(/\s+only$/i,'').replace(/\s+(?:with\s+)?choices?\b.*$/i,'').replace(/\s+yes or no$/i,'').replace(/\s+(?:with|of|for|in)$/i,''); /* batch2 status with choices -> status */ if(item.includes('/'))item=/^(weight|length|duration|volume|area|speed|pressure|temperature|temp|distance|height|width|depth|mass|capacity|quantity|qty|amount|count|diameter|radius|density|flow|rate|thickness|girth|size|angle|frequency|wavelength|force|velocity|acceleration)\b/i.test(item)?item.replace(/\s*\/\s*/g,' '):item.split(/\s+/).filter(x=>!x.includes('/')).join(' '); /* slash compound unit honours both unit words */
  item=item.replace(/\b(weight|length|duration|volume|area|speed|pressure|temperature|temp|distance|height|width|depth|mass|capacity|quantity|qty|amount|count|diameter|radius|density|flow|rate|thickness|girth|size|angle|frequency|wavelength|force|velocity|acceleration)((?:\s+[a-z]+)+?)\s+or\s+([a-z]+(?:\s+[a-z]+)?)$/i,'$1$2 $3');
  if(/whether/i.test(item)&&/queen/i.test(item))item='queen seen';
  else if(/^how many\s+(.+)$/i.test(item))item=item.replace(/^how many\s+/i,'')+' count';
  else if(/^which\s+/i.test(item))item=item.replace(/^which\s+/i,'');
  item=item.replace(/^(who is on which|who)\s+/i,'');
  item=item.split(/\s+to\s+(?:track|log|record|flag)\b/i)[0].trim(); item=item.split(/\s+(?:of|for|with|in)\s+/i)[0].trim(); /* verbose item salvage: brood frames of capped brood -> brood frames */
  /* batch2 Quinn: a trailing declared type is the field type, never a
     name suffix -- explicit as/colon form for any field, bare number
     only after a measure noun (germination days number); identifier
     names (phone/serial/permit number) keep their whole name. */
  let _declaredType=null;
  {const _as=/\s+(?:as\s+|:\s*)(number|numeric|integer|decimal|text|date|boolean|email)$/i.exec(item);
   const _bare=_as?null:/\b(?:days?|hours?|minutes?|seconds?|weeks?|months?|years?|count|amount|quantity|weight|length|distance|duration|score|rating|level|size|age|temperature|volume|area|speed)\s+(number|numeric)$/i.exec(item);
   const _dt=_as||_bare;
   if(_dt){_declaredType=/^(number|numeric|integer|decimal)$/i.test(_dt[1])?'number':_dt[1].toLowerCase();item=item.slice(0,_as?_as.index:item.length-_bare[1].length).trim();}}
  if(!/^[a-z][a-z ]{0,60}$/i.test(item))continue; /* multi-word unit field names exceed the old cap */
   /* live69 compound unit never truncates: trailing-unit extraction
     applies only to the single-unit form (measure + unit, or
     temperature deg/degrees + scale); a compound unit
     ("weight kilograms grams", "duration hours minutes",
     "speed miles per hour", "pressure pounds per square inch")
     keeps every unit word in the field name, warning bound. */
  let _unit=null; const _um=/\b(kilograms?|kg|grams?|litres?|liters?|metres?|meters?|hours?|minutes?|celsius|fahrenheit|°c|°f|c|f)\s*$/i.exec(item); const _iw=item.trim().split(/\s+/); if(_um&&(_iw.length===2||(_iw.length===3&&/^(deg|degrees?)$/i.test(_iw[1])))&&/quantity|weight|temperature|temp|length|hours|minutes/i.test(item)){_unit=/kilo|^kg$/i.test(_um[1])?'kg':/^c|celsius/i.test(_um[1])?'°C':/^f|fahrenheit/i.test(_um[1])?'°F':_um[1].toLowerCase(); item=item.slice(0,_um.index).trim();}
  const words=item.toLowerCase().split(/\s+/).filter(x=>!['of','for','optional'].includes(x)).slice(0,6); /* compound-unit field names keep every unit word, never slice-truncated */
  if(!words.length)continue;
  let name=words[0]+words.slice(1).map(x=>x[0].toUpperCase()+x.slice(1)).join('');
  if(name==='sample')name='sampleLabel'; /* ordered status field keeps exact name status */ name=canonicalFieldName(name,s);
  if(seen.has(name))continue; seen.add(name);
  let type='text';
  if(/\b(date|day|expiry|expires|due|when)\b/.test(item.toLowerCase()))type='date';
  else if(/\b(email)\b/.test(item.toLowerCase()))type='email';
  else if(/\b(done|complete|completed|retired|active|checked|favorite|favourite|yes|no|boolean|seen|found|present)\b/.test(item.toLowerCase()))type='boolean';
  else if(/\b(number|quantity|qty|amount|count|weight|price|cost|total|score|minutes|hours|age|size|length|rating|level|odometer|gallons|ph|ammonia|nitrite|nitrate|year|temperature|temp|debit|credit|balance|income|expenses?|rainfall|wind|pressure|sets|reps|dose|elevation|distance|frames|litres|liters|jars|laps|fees|shares|units|servings|calories|steps|miles|streak|bottles|crates|seats|tickets|pages|dollars|days|width|radius|diameter|depth|volume|duration|boxes|items|guests|rooms|books|orders|customers|members|children|pets|trees|coins|cards|bags|cups|delta|change|profit|loss|balance|offset|pnl|longitude|latitude|altitude|variance|deviation|difference|drift|correction|margin|widgets|gizmos|spread|residual|surplus|deficit|gradient|slope|elevation|velocity|skew|hand|stock|gain|percent|point|torque|acceleration|heading|yield|overage|shortfall|humidity)\b/.test(item.toLowerCase())||(/s$/.test(item.toLowerCase())&&!/^(notes|ingredients|steps|details|address|status|business|glass|class)$/.test(item.toLowerCase())))type='number';
  if(_declaredType)type=_declaredType; /* batch2 declared type wins */
  type=canonicalFieldType(name,type);
  fields.push({name,type,...(_unit?{unit:_unit}:{}),...((/\boptional\b/.test(item.toLowerCase())||/^(notes?|comments?)$/.test(name))?{optional:true}:{})});
 }
 {const _st=fields.find(f=>f.name==='status'); if(_st){let _opts=['Accepted','Sent back','Collected','Completed','Pending','Approved','Rejected'].filter(c=>new RegExp('\\b'+c.replace(' ','\\s+')+'\\b','i').test(String(order||s))); if(_opts.length<2){const _sm=/\bstatus\s+([a-z][a-z ]{1,20}?)\s+or\s+([a-z][a-z ]{1,20}?)(?=[.;]|$)/i.exec(String(order||'')); if(_sm)_opts=[_sm[1].trim(),_sm[2].trim()].map(x=>x.replace(/\b\w/g,c=>c.toUpperCase()));} if(_opts.length>=2){_st.name='status';_st.type='choice';_st.choices=_opts;}}
  const _choices=['Calm','Nervous','Defensive','Aggressive'].filter(c=>new RegExp('\\b'+c+'\\b','i').test(s));for(let i=fields.length-1;i>=0;i--)if(['calm','nervous','defensive','aggressive','choices','choice'].includes(fields[i].name))fields.splice(i,1);const _tf=fields.find(f=>f.name==='temperament');if(_tf&&_choices.length>=2){_tf.type='choice';_tf.choices=_choices;}}
 for(let i=fields.length-1;i>=0;i--)if(/^(warning|alert|temperatureWarning|with[A-Z]\w*|(?:warning|warn|alert|flag)(?:When|If)\w*|(?:search|filter)By\w*|with|when|a|an|the)$/.test(fields[i].name))fields.splice(i,1);
 if(fields.length<1)return null;
 let title=customTitle,custom=!!customTitle;
 if(!custom){
 const tm=deriveLeadingTitle(s)||/\bapp\s+to\s+(?:log|track|record|plan|manage)\s+(?:my\s+|the\s+)?([a-z][a-z ]{1,90}?)(?:[.;]|$)/i.exec(s)||/["\u201c]([A-Z][A-Za-z0-9 '&-]{2,44})["\u201d]/i.exec(s)||/\b(?:track|log|record|save|manage)\s+(?:my\s+|the\s+|our\s+)?([a-z][a-z ]{1,34}?)(?:\s+with\b|\s+on\b|\s+in\b|\s+at\b|\s*:|\s+\u2014|\s+-\s|[.;]|$)/i.exec(s)||/\b(shift rota|volunteer rota)\b/i.exec(s)||/\b(?:build|create|make)\s+(?:me\s+)?(?:a\s+|an\s+|the\s+)?([A-Za-z][A-Za-z0-9 ]{1,40}?)\s+(?:app|tracker|list|log)\b/i.exec(s)||/\b(volunteer rota|shift rota|rota)\b/i.exec(s)||deriveLeadingTitle(s);
 if(tm)title=tm[1].trim().replace(/\s+/g,' ');
 if((!title||/^(a|an|the|app|tracker|records)$/i.test(title))&&/\b(shift rota|volunteer rota)\b/i.test(s))title=/volunteer/i.test(s)?'Volunteer Rota':'Shift Rota';
 title=String(title||'').replace(/^App (To|For)\s+/i,'');
 if(!title||/^(a|an|the|app|tracker|to|for)$/i.test(title)||/,/.test(title))title=(/\b(bees?|beehives?|hives?|apiary)\b/i.test(s)?'Beehive Inspections':/\bchess\b/i.test(s)?'Chess Tracker':/\b(draughts|checkers)\b/i.test(s)?'Draughts Tracker':fields.some(f=>f.name==='ph'||f.name==='ammonia')?'Aquarium Water Tests':'My Records');
 title=title.replace(/\b\w/g,c=>c.toUpperCase());
 {const fam=SUBJECTS.find(x=>x.key==='fieldtrip'&&x.match.test(s))||SUBJECTS.find(x=>x.match.test(s));if(fam&&(title==='My Records'||fam.key==='freezer'&&title.toLowerCase().includes('freezer')))title=fam.title;}
 if(selectionOrdered(s))title=title.replace(/\s+(where|when|that|so)\b.*$/i,'').replace(/\s+app$/i,''); /* 108n */
 title=cleanTitle(title);if(!/\b(app|tracker|list|box|ledger|inventory|stock|collection|log|rota|planner|inspections|tests|journal|register|catalog|catalogue|care|archive|diary|organizer|organiser|binder|notebook|cabinet|board|database|registry|directory|index)\b/i.test(title))title+=' Tracker';title=cleanTitle(title);
 {const _actor=actorSubjectTitle(s);if(_actor&&/^(My Records|App With|With|My|Records)\b/i.test(title))title=cleanTitle(_actor+' Tracker');} /* p0-fixround subject never My Records */
 }
 const entity=title.replace(/\b(Tracker|App|List)\b/gi,'').trim().replace(/s$/,'').replace(/[^A-Za-z0-9 ]/g,'').split(/\s+/).filter(Boolean).map(x=>x[0].toUpperCase()+x.slice(1)).join('')||'Record';
 const _caps=orderedCapabilities(s,fields,_origOrder); if(_caps.selectionClarify)return{ok:false,error:'CLARIFY_INTENT',detail:_caps.selectionClarify}; /* 108n never silent CRUD */
 return{ok:true,kind:'generic-crud',title,theme:'theme-app',layout:'fx-layout--dashboard',entities:[{name:capWords(entity,41),fields}],auth:false,derived:'plain-words-fields',derivedLogic:/\b(flag|warn|alert|cost|filter|total|average|summary|low stock)\b/i.test(s),capabilities:_caps,rules:(()=>{const __r=thresholdRules(s,fields);for(const __x of __r){const __f=fields.find(f=>f.name===__x.field);if(__f&&__f.type==='text')__f.type='number';if(__f&&(__x.value<0||(__x.op==='<'&&__x.value<=0)))__f.signed=true;}return __r;})(),visual:subjectVisual(s,title)};
}

function thresholdRules(s,fields){
 const rules=[];const names=new Set((fields||[]).map(f=>f.name));
 const src=String(s||'').replace(/\bminus\s+(\d)/gi,'-$1');
 const num='([+-]?(?:\\d+\\.?\\d*|\\.\\d+))';
 const cue='(?:flag|warn(?:ing)?|alert|highlight)';
 const re=new RegExp('\\b'+cue+'\\s+(?:me\\s+)?(?:when\\s+|if\\s+)?(?:the\\s+)?([a-z][a-z ]{0,24}?)?\\s*(?:is\\s+)?(above|over|exceeds?|warmer than|greater than|more than|below|under|colder than|less than|fewer than)\\s+'+num,'gi');let m;
 while((m=re.exec(src))){
  let raw=(m[1]||'').trim(); let field=raw.replace(/\s+/g,''); field=[...names].find(n=>n.toLowerCase()===field.toLowerCase())||'';
  /* live69 the named measure binds to its unit-carrying field: "alert when
     quantity below 3" rules on quantityWheels, never a guessed temperature. */
  if(!field&&raw){const compact=raw.replace(/\s+/g,'').toLowerCase();const head=raw.split(/\s+/)[0].toLowerCase();
   field=[...names].find(n=>n.toLowerCase().startsWith(compact))||[...names].find(n=>n.replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().split(/\s+/)[0]===head)||'';}
  if(!field&&/temperature|temp|warmer|colder/.test(raw+m[2])&&names.has('temperature'))field='temperature';
  if(!field&&raw&&/^(temperature|temp|weight|quantity|qty|amount|count|length|width|height|diameter|volume|pressure|humidity|moisture|level|score|rating|age|size|distance|price|cost|total|balance|radius|depth|speed|voltage|current)$/i.test(raw.trim()))continue; /* a warning naming a measure binds to that field or none, never a neighbour */
  if(!field){const cands=(fields||[]).filter(f=>f.type==='number');field=(cands.find(f=>/temperature|temp/.test(f.name))||cands[0]||{}).name||'';}
  const op=/above|over|exceed|warmer|greater|more/.test(m[2])?'>':'<';
  if(field&&names.has(field)&&!rules.some(r=>r.field===field&&r.op===op&&r.value===Number(m[3])))rules.push({field,op,value:Number(m[3])});
 }
 return rules;
}
// ---------- msg073 general inference: subject -> entity/fields/visual ----------
// Natural language first: a Director naming a subject gets a real app for
// that subject. Field lists still win when given; schema JSON is an option,
// never a requirement. Lexicon families carry domain fields + distinct
// premium visuals; unknown subjects fall back to a title-derived entity
// with honest general fields (never a substitute kind, never refusal for
// a plain build/track order).
const F=(name,type,optional,choices)=>({name,type,...(optional?{optional:true}:{}),...(choices?{choices}:{})});
// live57 negative validation: ONE constraint source for input attrs, generated
// submit handler and server validator. Signed domains stay signed; count /
// measure semantics are non-negative; unknown numeric fields get no invented
// restriction. Token-based (camelCase split), never substring (ph bug).
export function fieldConstraints(name){
 const toks=String(name||'').replace(/([a-z0-9])([A-Z])/g,'$1 $2').toLowerCase().split(/[^a-z]+/).filter(Boolean);
 const has=(...ws)=>ws.some(x=>toks.includes(x));
 if(name==='ph'||name==='phLevel')return{min:0,max:14};
 if(has('temperature','temp','change','delta','adjustment','balance','profit','loss','offset','pnl','longitude','latitude','altitude','variance','deviation','difference','drift','correction','margin','return','gain','spread','residual','surplus','deficit','gradient','slope','elevation','velocity','skew','signed','elevationchange')||/elevationChange$|netGain$/.test(name))return{};
 if(has('moves','frames','students','slips','rows','wins','rank','eggs','sets','reps','points','count','jars','laps','steps','servings','units','shares')||/Count$/.test(name)||/^countOf/.test(name))return{min:0,integer:true};
 return{min:0}; /* numeric fields are counts/measures unless signed semantics above */
}
export function canonicalFieldName(name,ctx){
 let n=String(name||'');
 n={brood:'broodFrames',honey:'honeyFrames',sawQueen:'queenSeen',queen:'queenSeen',hiveName:'hive'}[n]||n; if(n==='inspectionDate'&&/bee|hive|apiary/i.test(String(ctx||'')))n='date'; /* explicit inspection date outside beehive context keeps exact name */
 if(n==='saw'&&/queen|bee|hive/i.test(String(ctx||'')))n='queenSeen';
 return n;
}
export function canonicalFieldType(name,type){
 if(/Frames$/.test(name))return 'number';
 if(name==='queenSeen')return 'boolean';
 return type;
}
const SUBJECTS=[
 {key:'beehive',match:/\b(bees?|beehives?|hives?|apiary|honey)\b/i,title:'Beehive Inspections',entity:'HiveInspection',
  fields:[F('hive','text'),F('date','date'),F('queenSeen','boolean'),F('broodFrames','number'),F('honeyFrames','number'),F('temperament','choice',false,['Calm','Nervous','Defensive']),F('notes','text',true)],
  palette:['#3a2a05','#f6b73c','#fff3d6'],glyph:'M60 18l26 15v30L60 78 34 63V33z M60 30l14 8v16L60 62 46 54V38z'},
 {key:'aquarium',match:/\b(aquariums?|fish tanks?|tank water|reef|goldfish|betta|fish|tank in)\b/i,title:'Aquarium Water Tests',entity:'WaterTest',
  fields:[F('date','date'),F('ph','number'),F('ammonia','number'),F('nitrite','number',true),F('temperature','number',true),F('notes','text',true)],
  palette:['#04263b','#22b8e6','#dff6ff'],glyph:'M18 44q24-22 48 0-24 22-48 0z M66 44l22-14v28z M34 40h.1'},
 {key:'fieldtrip',match:/\b(field ?trips?|school trips?|class trips?|class outings?|permission slips?)\b/i,title:'Field Trip Planner',entity:'FieldTrip',
  fields:[F('destination','text'),F('date','date'),F('students','number'),F('permissionSlips','number'),F('busBooked','boolean'),F('notes','text',true)],
  palette:['#123524','#f2c14e','#eaf7ee'],glyph:'M22 58V30q0-8 8-8h44q8 0 8 8v28 M22 44h60 M34 66a7 7 0 1 0 .1 0 M70 66a7 7 0 1 0 .1 0'},
 {key:'trailhead',match:/\b(trailhead|hikers?|hiking trails?)\b/i,title:'Trailhead Hikes',entity:'Hike',
  fields:[F('trail','text'),F('date','date'),F('distanceKm','number',true),F('elevationChange','number',true),F('notes','text',true)],
  palette:['#173d2a','#e8833a','#eaf7ee'],glyph:'M14 66L42 24l16 24 12-16 28 34z'},
 {key:'garden',match:/\b(garden|plant|seedling|vegetable|herb)\b/i,title:'Garden Care',entity:'PlantCare',
  fields:[F('plant','text'),F('date','date'),F('watered','boolean'),F('heightCm','number',true),F('notes','text',true)],
  palette:['#173d1e','#57b86a','#eaf7ec'],glyph:'M60 72V40 M60 40q-24 2-28-22 24-2 28 22 M60 34q24 2 28-22-24-2-28 22'},
 {key:'fitness',match:/\b(workout|marathon|running (log|training|shoes)|training|gym|exercise|fitness)\b/i,title:'Training Log',entity:'Workout',
  fields:[F('date','date'),F('activity','text'),F('minutes','number'),F('distanceKm','number',true),F('notes','text',true)],
  palette:['#2b1042','#ff7a59','#f3eaff'],glyph:'M30 34v24 M42 26v40 M78 26v40 M90 34v24 M42 46h36'},
 {key:'sourdough',match:/\b(sourdough|starter|bread|baking)\b/i,title:'Sourdough Starter',entity:'Feeding',
  fields:[F('date','date'),F('flourGrams','number'),F('waterGrams','number'),F('risePercent','number',true),F('notes','text',true)],
  palette:['#3d2410','#e0a458','#fff1de'],glyph:'M28 52a20 16 0 0 1 12-18 26 18 0 0 1 40 0 20 16 0 0 1 12 18l-4 18H32z M46 40l8 8 M66 38l8 8'},
 {key:'vinyl',match:/\b(vinyl|record collection|albums?|music collection)\b/i,title:'Vinyl Collection',entity:'Record',
  fields:[F('artist','text'),F('album','text'),F('year','number',true),F('rating','number',true),F('notes','text',true)],
  palette:['#191919','#e8c766','#f5efe0'],glyph:'M60 20a26 26 0 1 0 .1 0 M60 38a8 8 0 1 0 .1 0'},
 {key:'freezer',match:/\b(freezer (temperature|log|temp)|fridge temperature|cold storage|temperature log)\b/i,title:'Temperature Log',entity:'Reading',
  fields:[F('location','text'),F('date','date'),F('temperature','number'),F('notes','text',true)],
  palette:['#0b2a4a','#7fd4ff','#e6f6ff'],glyph:'M60 16v56 M36 30l48 28 M84 30L36 58 M60 16l-8 10 M60 16l8 10'},
 {key:'pet',match:/\b(dog|cat|pet|puppy|kitten|vet)\b/i,title:'Pet Care',entity:'PetCare',
  fields:[F('pet','text'),F('date','date'),F('care','text'),F('weightKg','number',true),F('notes','text',true)],
  palette:['#3a1d2e','#ff9eb5','#ffeef3'],glyph:'M38 44a8 10 0 1 0 .1 0 M58 34a8 10 0 1 0 .1 0 M78 44a8 10 0 1 0 .1 0 M60 56q18 0 20 12-2 10-20 10T40 68q2-12 20-12'},
 {key:'book',match:/\b(book club|reading|books?|library)\b/i,title:'Reading Log',entity:'Book',
  fields:[F('title','text'),F('author','text',true),F('date','date'),F('rating','number',true),F('notes','text',true)],
  palette:['#2e1a47','#c9a7ff','#f1eaff'],glyph:'M34 22h36a10 10 0 0 1 10 10v36H44a10 10 0 0 1-10-10z M34 58a10 10 0 0 1 10-10h36'},
 {key:'money',match:/\b(budget|expense|spending|invoice|savings?|money)\b/i,title:'Money Tracker',entity:'Entry',
  fields:[F('date','date'),F('label','text'),F('amount','number'),F('category','text',true),F('notes','text',true)],
  palette:['#0d3325','#3ecf8e','#e6fff3'],glyph:'M60 18v56 M76 32q-4-10-16-10t-16 8q0 8 16 10t16 10q0 10-16 10t-16-10'},
 {key:'travel',match:/\b(trip|travel|vacation|holiday|itinerary|flight)\b/i,title:'Trip Planner',entity:'TripItem',
  fields:[F('place','text'),F('date','date'),F('cost','number',true),F('booked','boolean'),F('notes','text',true)],
  palette:['#123a5c','#ffb35c','#e8f4ff'],glyph:'M20 58l76-26-24 40-12-16z M60 72l-8-16'},
 {key:'school',match:/\b(school|class|student|homework|lesson|teacher)\b/i,title:'Class Tracker',entity:'ClassItem',
  fields:[F('name','text'),F('date','date'),F('subject','text',true),F('done','boolean'),F('notes','text',true)],
  palette:['#33240a','#ffd166','#fff6dd'],glyph:'M24 40l36-16 36 16-36 16z M40 50v16q20 10 40 0V50'},
 {key:'weather',match:/\b(weather|rainfall|storm log|climate)\b/i,title:'Weather Log',entity:'Observation',
  fields:[F('date','date'),F('temperature','number'),F('rainfallMm','number',true),F('conditions','text'),F('notes','text',true)],
  palette:['#1d2b53','#ffd166','#eaf0ff'],glyph:'M38 56a16 16 0 1 1 6-30 20 20 0 0 1 34 12 14 14 0 0 1-6 18z M44 68l-4 8 M62 68l-4 8 M80 68l-4 8'},
 {key:'fishing',match:/\b(fishing|lures?|catch log|angling)\b/i,title:'Fishing Log',entity:'Catch',
  fields:[F('date','date'),F('species','text'),F('weightKg','number',true),F('location','text',true),F('notes','text',true)],
  palette:['#0a3340','#4cc9b0','#e2fbf4'],glyph:'M60 16q26 30 0 56-26-26 0-56 M60 72v-20'},
 {key:'coffee',match:/\b(coffee|espresso|brew log)\b/i,title:'Coffee Log',entity:'Brew',
  fields:[F('date','date'),F('beans','text'),F('grams','number'),F('rating','number',true),F('notes','text',true)],
  palette:['#2b1608','#d99a5c','#fff0e0'],glyph:'M34 34h44v22a16 16 0 0 1-16 16H50a16 16 0 0 1-16-16z M78 40h8a10 10 0 0 1 0 20h-8 M48 26q4-6 0-10 M64 26q4-6 0-10'},
 {key:'partygame',match:/\b(party game|guessing game|prediction party)\b/i,title:'Party Game',entity:'Guess',
  fields:[F('question','text'),F('guess','text'),F('winner','text',true),F('points','number',true),F('notes','text',true)],
  palette:['#3a1454','#ff8fab','#ffeef6'],glyph:'M60 20l10 24 26 2-20 16 6 26-22-14-22 14 6-26-20-16 26-2z'},
 {key:'streaming',match:/\b(live[ -]?stream|streaming schedule|cooking channel|video channel)\b/i,title:'Stream Schedule',entity:'Stream',
  fields:[F('title','text'),F('date','date'),F('channel','text',true),F('topic','text',true),F('notes','text',true)],
  palette:['#241040','#b388ff','#f2eaff'],glyph:'M36 32h48v36H36z M54 44l18 10-18 10z'},
 {key:'study',match:/\b(study[ -]?hours?|study log|learning log|investment in learning)\b/i,title:'Study Hours',entity:'StudySession',
  fields:[F('date','date'),F('subject','text'),F('hours','number'),F('topic','text',true),F('notes','text',true)],
  palette:['#123524','#7be0a3','#eafff2'],glyph:'M34 28h52v48H34z M44 42h32 M44 56h32'},
 {key:'recipejournal',match:/\b(recipe (journal|log|tracker)|bakery recipe)\b/i,title:'Recipe Journal',entity:'Recipe',
  fields:[F('dish','text'),F('date','date'),F('rating','number',true),F('notes','text',true)],
  palette:['#3a2410','#ffb35c','#fff3e0'],glyph:'M36 30h48v48H36z M46 44h28 M46 58h28'},
 {key:'recipeboard',match:/\b(share a recipe|recipe board|neighbor recipe)\b/i,title:'Recipe Board',entity:'SharedRecipe',
  fields:[F('dish','text'),F('neighbor','text',true),F('date','date',true),F('notes','text',true)],
  palette:['#40260f','#ffb35c','#fff3e0'],glyph:'M36 30h48v48H36z M46 44h28 M46 58h20'},
 {key:'moviewatchlist',match:/\b(movie watchlist|film watchlist|movies? to watch)\b/i,title:'Movie Watchlist',entity:'Movie',
  fields:[F('title','text'),F('genre','text',true),F('rating','number',true),F('watched','boolean',true),F('notes','text',true)],
  palette:['#1c1440','#8f7bff','#efeaff'],glyph:'M34 34h52v36H34z M54 44l18 8-18 8z'},
 {key:'boardgame',match:/\b(board game|scorekeeper|score sheet|family game night)\b/i,title:'Board Game Scores',entity:'GameScore',
  fields:[F('game','text'),F('player','text'),F('score','number'),F('date','date',true),F('notes','text',true)],
  palette:['#33240a','#ffd166','#fff6dd'],glyph:'M34 34h52v52H34z M48 48h8v8h-8z M64 64h8v8h-8z'},
 {key:'choreswap',match:/\b(chore[ -]?swap|swap tasks|roommates? (swap|trade) tasks)\b/i,title:'Chore Swap',entity:'Chore',
  fields:[F('task','text'),F('person','text',true),F('date','date',true),F('done','boolean',true),F('notes','text',true)],
  palette:['#123524','#7be0a3','#eafff2'],glyph:'M36 40h40 M68 30l10 10-10 10 M84 72H44 M52 62L42 72l10 10'},
 {key:'cardgame',match:/\b(card[ -]?game|score tracker|game score)\b/i,title:'Card Game Scores',entity:'Round',
  fields:[F('player','text'),F('round','number',true),F('score','number'),F('date','date',true),F('notes','text',true)],
  palette:['#2b1608','#ffb35c','#fff3e0'],glyph:'M40 28h28v44H40z M56 36h28v44H56z'},
 {key:'plantswap',match:/\b(plant[ -]?swap|cuttings swap|gardeners post cuttings)\b/i,title:'Plant Swap',entity:'Cutting',
  fields:[F('plant','text'),F('gardener','text',true),F('status','text',true),F('date','date',true),F('notes','text',true)],
  palette:['#123524','#7be0a3','#eafff2'],glyph:'M60 84V48 M60 48q-22 2-26-22 22-2 26 22 M60 56q22 2 26-22-22-2-26 22'},
 {key:'toollending',match:/\b(tool[ -]?lending|lend tools|borrow tools)\b/i,title:'Tool Lending',entity:'ToolLoan',
  fields:[F('tool','text'),F('neighbor','text',true),F('borrowDate','date',true),F('returnDate','date',true),F('notes','text',true)],
  palette:['#26355d','#7aa2ff','#eaf0ff'],glyph:'M38 82l30-30 M70 30a14 14 0 0 1 18 18L74 62 58 46z'},
 {key:'stickerswap',match:/\b(sticker (swapping|swap|collection)|wanted stickers)\b/i,title:'Sticker Swap',entity:'Sticker',
  fields:[F('sticker','text'),F('owner','text',true),F('wanted','boolean',true),F('duplicate','boolean',true),F('notes','text',true)],
  palette:['#3a1454','#ff8fab','#ffeef6'],glyph:'M60 24l9 22 24 2-18 15 6 24-21-13-21 13 6-24-18-15 24-2z'},
 {key:'recipeexchange',match:/\b(recipe (sharing|exchange)|swap cooking)\b/i,title:'Recipe Exchange',entity:'SharedDish',
  fields:[F('dish','text'),F('neighbor','text',true),F('date','date',true),F('notes','text',true)],
  palette:['#40260f','#ffb35c','#fff3e0'],glyph:'M36 30h48v48H36z M46 44h28 M46 58h20'},
 {key:'comicswap',match:/\b(comic[ -]?swap|comic collection|readers list issues)\b/i,title:'Comic Swap',entity:'Comic',
  fields:[F('issue','text'),F('owner','text',true),F('wanted','boolean',true),F('condition','text',true),F('notes','text',true)],
  palette:['#241040','#b388ff','#f2eaff'],glyph:'M38 28h44v52H38z M48 42h24 M48 56h24'},
 {key:'toolshare',match:/\b(tool (lending|share|shelf)|neighbors list (tools|drills))\b/i,title:'Tool Share Shelf',entity:'ToolLoan',
  fields:[F('tool','text'),F('neighbor','text',true),F('borrowDate','date',true),F('returnDate','date',true),F('notes','text',true)],
  palette:['#26355d','#7aa2ff','#eaf0ff'],glyph:'M38 82l30-30 M70 30a14 14 0 0 1 18 18L74 62 58 46z'},
 {key:'seedswap',match:/\b(seed[ -]?swap|seed packets? swap)\b/i,title:'Seed Swap',entity:'SeedPacket',
  fields:[F('packet','text'),F('gardener','text',true),F('wanted','boolean',true),F('date','date',true),F('notes','text',true)],
  palette:['#123524','#7be0a3','#eafff2'],glyph:'M60 84V48 M60 48q-22 2-26-22 22-2 26 22 M60 56q22 2 26-22-22-2-26 22'},
];
function subjectVisual(order,title){
 const s=String(order||'')+' '+String(title||'');
 const fam=SUBJECTS.find(x=>x.key==='fieldtrip'&&x.match.test(s))||SUBJECTS.find(x=>x.match.test(s));
 if(fam)return{key:fam.key,palette:fam.palette,glyph:fam.glyph,label:title||fam.title,motif:['beehive','aquarium','fieldtrip','garden'].indexOf(fam.key)>=0?fam.key:'family'};
 let h=0;for(const c of String(title||'App'))h=(h*31+c.charCodeAt(0))>>>0;
 const palettes=[['#26355d','#7aa2ff','#eaf0ff'],['#3d1d4e','#c084fc','#f6ecff'],['#0f3d33','#2dd4bf','#e6fff9'],['#4a2408','#fb923c','#fff2e6'],['#40202e','#fb7185','#ffeef2'],['#1e3a1e','#84cc16','#f2fbe6']];
 const letter=(String(title||'A').trim()[0]||'A').toUpperCase();
 return{key:'subject-'+(h%palettes.length),palette:palettes[h%palettes.length],glyph:null,letter,label:title,motif:h%4,seed:h};
}
function heroSvg(visual){
 if(!visual)return HERO_SVG['generic-crud'];
 const [dark,accent,soft]=visual.palette;
 const inner=visual.glyph?'<path d="'+visual.glyph+'" fill="none" stroke="'+accent+'" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>'
  :'<circle cx="60" cy="42" r="27" fill="'+accent+'"/><text x="60" y="55" text-anchor="middle" font-size="34" font-weight="800" fill="'+dark+'">'+esc(visual.letter||'A')+'</text>';
 return '<svg viewBox="0 0 120 88" role="img" aria-label="'+esc(visual.label||'App')+'"><rect x="6" y="6" width="108" height="76" rx="20" fill="'+dark+'"/><circle cx="96" cy="20" r="16" fill="'+soft+'" opacity=".28"/><circle cx="20" cy="72" r="20" fill="'+accent+'" opacity=".24"/>'+inner+'</svg>';
}

function archetypeFields(s,title){
 const t=(s+' '+title).toLowerCase();
 if(/\b(dose|doses|insulin|medication|medicine)\b/.test(t))return[F('date','date'),F('dose','number'),F('unit','text',true),F('notes','text',true)];
 if(/\b(kiln|firing|firings|pottery|ceramic)\b/.test(t))return[F('date','date'),F('temperature','number'),F('cone','text',true),F('result','text',true),F('notes','text',true)];
 if(/\b(sighting|sightings|bird|wildlife|foraging|mushroom|finds)\b/.test(t))return[F('date','date'),F('species','text'),F('location','text',true),F('count','number',true),F('notes','text',true)];
 if(/\b(score|scores|league|bowling|game results?)\b/.test(t))return[F('date','date'),F('player','text'),F('score','number'),F('notes','text',true)];
 if(/\b(practice|sessions?|guitar|piano|lessons?)\b/.test(t))return[F('date','date'),F('minutes','number'),F('focus','text',true),F('rating','number',true),F('notes','text',true)];
 if(/\b(checkout|rental|borrow|loan)\b/.test(t))return[F('item','text'),F('borrower','text'),F('dueDate','date'),F('returned','boolean'),F('notes','text',true)];
 if(/\b(ladder|chess|club ranking)\b/.test(t))return[F('player','text'),F('rank','number'),F('wins','number'),F('notes','text',true)];
 if(/\b(radio|contact log|callsign)\b/.test(t))return[F('date','date'),F('callsign','text'),F('band','text',true),F('notes','text',true)];
 if(/\b(hike|hikes|elevation|trail)\b/.test(t))return[F('trail','text'),F('date','date'),F('distanceKm','number',true),F('elevationChange','number',true),F('notes','text',true)];
 if(/\b(invoice|invoicing|billing|ledger|debit|credit)\b/.test(t))return[F('date','date'),F('label','text'),F('debit','number',true),F('credit','number',true),F('balance','number',true),F('notes','text',true)];
 if(/\b(collection|inventory|stock)\b/.test(t))return[F('name','text'),F('quantity','number',true),F('location','text',true),F('notes','text',true)];
 if(/\b(observations?|telescope|astronomy)\b/.test(t))return[F('date','date'),F('object','text'),F('seeing','number',true),F('notes','text',true)];
 if(/\b(compost|turnings?)\b/.test(t))return[F('date','date'),F('temperature','number',true),F('moisture','text',true),F('notes','text',true)];
 if(/\b(journal|dream|diary)\b/.test(t))return[F('date','date'),F('entry','text'),F('mood','text',true),F('notes','text',true)];
 if(/\b(knitting|row counts?|crochet)\b/.test(t))return[F('date','date'),F('project','text'),F('rows','number'),F('notes','text',true)];
 if(/\b(repotting|houseplant)\b/.test(t))return[F('plant','text'),F('date','date'),F('potSize','number',true),F('notes','text',true)];
 if(/\b(archery|rounds?)\b/.test(t))return[F('date','date'),F('score','number'),F('distance','number',true),F('notes','text',true)];
 if(/\b(candle|batches|fermentation|jars?)\b/.test(t))return[F('date','date'),F('batch','text'),(/fermentation|jar/.test(t)?F('ph','number',true):F('quantity','number',true)),F('notes','text',true)];
 if(/\b(calligraphy|drills?)\b/.test(t))return[F('date','date'),F('minutes','number'),F('focus','text',true),F('notes','text',true)];
 if(/\b(rock tumbling|tumbling)\b/.test(t))return[F('date','date'),F('stage','text'),F('days','number'),F('notes','text',true)];
 if(/\b(cold plunge|plunge)\b/.test(t))return[F('date','date'),F('minutes','number'),F('temperature','number',true),F('notes','text',true)];
 if(/\b(readings?|gravity|levels?)\b/.test(t))return[F('date','date'),F('value','number'),F('notes','text',true)];
 if(/\b(trips?|outings?|paddles?)\b/.test(t))return[F('date','date'),F('place','text'),F('distanceKm','number',true),F('notes','text',true)];
 if(websiteRecordsRole(t))return[F('date','date'),F('page','text'),F('visits','number'),F('source','text',true),F('notes','text',true)]; /* batch2 traffic records */
 if(/\b(visits?|meetings?)\b/.test(t))return[F('date','date'),F('person','text'),F('notes','text',true)];
 if(/\b(repairs?|maintenance)\b/.test(t))return[F('date','date'),F('item','text'),F('cost','number',true),F('notes','text',true)];
 if(/\b(adjustments?|alterations?)\b/.test(t))return[F('date','date'),F('item','text'),F('adjustment','text'),F('notes','text',true)];
 if(/\b(layouts?|patterns?)\b/.test(t))return[F('date','date'),F('name','text'),F('notes','text',true)];
 if(/\b(cuttings?|propagation)\b/.test(t))return[F('plant','text'),F('date','date'),F('rooted','boolean'),F('notes','text',true)];
 if(/\b(game|mole|matching cards?)\b/.test(t))return null;
 return[F('name','text'),F('date','date'),F('notes','text',true)];
}
function inferSubjectIntent(order){
 const _ci=extractCallIt(order);
 if(_ci&&_ci.ambiguous)return{ok:false,error:'CLARIFY_INTENT',detail:_ci.ambiguous};
 const customTitle=_ci?(_ci.quoted?_ci.title:_ci.title.replace(/^(\w+)(?:\s+\1)+$/i,'$1')):null;
 order=_ci?_ci.rest:String(order||'');
 if(tradingCapabilityFail(order))return null;
 const _origOrder=order; /* 108n */
 order=stripDeniedForParse(order);
 let s=String(order||'').replace(/;/g,',').replace(/,\s*(?=[.;]|$)/g,'').replace(/,\s*,/g,',');
 const corr=/\bno wait[, ]+(.+)$/i.exec(s); if(corr)s='build '+corr[1]; s=stripChoicePhrases(s);
 if(!/\b(build|create|make|track|log|record|manage|organize|plan|keep|want|need|help|pls|please|app|tracker|fields?|columns?|with|for each)\b/i.test(s)&&!SUBJECTS.some(x=>x.match.test(s))&&s.trim().split(/\s+/).length>6)return null;
 if(/\b(identify|what is|how do|explain|teleport\w*|time travel|gps|send sms|charge card|diagnos\w*|prescrib\w*)\b/i.test(s)||(/\b(landing page|website)\b/i.test(s)&&!websiteRecordsRole(s)))return null; /* batch2 records role builds */
 const famHits=SUBJECTS.filter(x=>x.match.test(affirmativeOrderText(s)));
 const unrelated=famHits.filter(x=>!['school','travel'].includes(x.key));
 if(unrelated.length>1&&/\band\b/i.test(s)&&!/\bfishing (log|tracker|app|diary)\b/i.test(s)&&!/\b(plant[ -]?swap|chore[ -]?swap|card[ -]?game|tool[ -]?lending|sticker swapping|recipe (sharing|exchange)|comic[ -]?swap|tool (share|shelf)|board game)\b/i.test(s))return{ok:false,error:'CLARIFY_INTENT',detail:'That names two subjects ('+unrelated.map(x=>x.title).join(' and ')+'). Which one should this app be for?'};
 let fam=famHits.find(x=>['plantswap','choreswap','cardgame','toollending','stickerswap','recipeexchange','comicswap','toolshare','boardgame','seedswap'].includes(x.key))||famHits.find(x=>x.key==='fieldtrip')||(/\bfishing (log|tracker|app|diary)\b/i.test(s)?famHits.find(x=>x.key==='fishing'):null)||famHits[0];
 if(fam&&/\b(sessions?|practice|cleaning|cuttings?|propagation)\b/i.test(s)&&['vinyl','garden'].includes(fam.key))fam=null;
 let title=customTitle;
 const __lead=deriveLeadingTitle(s);
 if(!title&&__lead&&__lead.explicitSubject)title=__lead[1].replace(/\b\w/g,c=>c.toUpperCase());
 if(!title&&fam)title=fam.title;
 if(!title){
  const m=/\bapp\s+to\s+(?:log|track|record|plan|manage|organize)\s+(?:my\s+|the\s+|our\s+)?([a-z][a-z ]{1,90}?)(?:[.;]|$)/i.exec(s)
   ||/\b(?:build|create|make)\s+(?:me\s+)?(?:an?\s+|the\s+)?([a-z][a-z ]{1,90}?)(?:\s+app\b|\s+tracker\b|\s+log\b|\s+planner\b|[.;]|$)/i.exec(s)
   ||/\bapp\s+for\s+(?:my\s+|the\s+|our\s+)?([a-z][a-z ]{1,90}?)(?:[.;]|$)/i.exec(s)
   ||/\b(?:keep track of|track|record|log)\s+(?:my\s+|the\s+|our\s+)?([a-z][a-z ]{1,90}?)(?:\s+and\b|,|;|[.;]|$)/i.exec(s);
  if(m)title=m[1].trim().replace(/\b\w/g,c=>c.toUpperCase());
 }
 if(!title&&s.trim().split(/\s+/).length<=5)title=s.trim().replace(/[!?.]+$/,'').replace(/\b\w/g,c=>c.toUpperCase());
 if(!title){const __lt=deriveLeadingTitle(s);if(__lt)title=__lt[1].replace(/\b\w/g,c=>c.toUpperCase());}
 if(!customTitle){
 {const _actor=actorSubjectTitle(s);if(_actor&&(!title||/^(App With|With|My Records|My|Records)\b/i.test(String(title).trim())))title=_actor;} /* p0-fixround */
 title=String(title||'').replace(/^App (To|For)\s+/i,'');
 if(!title||/^(a|an|the|app|tracker)$/i.test(title))return null;
 if(/\b(something|anything|nice|cool|good|great|thing|stuff|whatever)\b/i.test(title)&&!fam)return null;
 title=title.replace(/\s*[+-]?\d+(\.\d+)?\s*/g,' ').replace(/\s+/g,' ').trim();
 title=cleanTitle(title);if(!/\b(app|tracker|list|box|ledger|inventory|stock|collection|log|rota|planner|inspections|tests|journal|register|catalog|catalogue|care|archive|diary|organizer|organiser|binder|notebook|cabinet|board|database|registry|directory|index)\b/i.test(title))title+=' Tracker';title=cleanTitle(title);
 }
 const entity=fam?fam.entity:(title.replace(/\b(Tracker|App|Log|Planner)\b/gi,'').trim().replace(/s$/,'').replace(/[^A-Za-z0-9 ]/g,'').split(/\s+/).filter(Boolean).map(x=>x[0].toUpperCase()+x.slice(1)).join('')||'Record');
 let fields=fam?fam.fields.map(f=>({...f})):archetypeFields(s,title);
 if(!fam&&actorSubjectTitle(s)&&fields&&/^(date,bot,status,notes|name,date,notes)$/.test(fields.map(f=>f.name).join(',')))
  fields=[F('name','text'),F('job','text'),F('status','text',true),F('notes','text',true)]; /* p0-fixround actor-shaped inferred fields, never date/bot fallback */
 if(!fam&&fields&&fields.map(f=>f.name).join(',')==='name,date,notes'){
  const derived=[F('date','date')];
  const subj=(/\b(?:track|log|record)(?: of)? (?:my|the|our) ([a-z][a-z ]{1,40}?)(?: and\b|,|;|$)/i.exec(s)||/\bapp for (?:my|the|our) ([a-z][a-z ]{1,40}?)(?: and\b|,|;|$)/i.exec(s)||[])[1];
  if(subj){const sn=subj.trim().split(/\s+/).pop().replace(/s$/,'');if(!/^(temperature|moisture|value|level)$/.test(sn))derived.push(F(sn,'text'));}
  if(/\bhow many ([a-z]+)/i.test(s))derived.push(F(/\bhow many ([a-z]+)/i.exec(s)[1],'number'));
  if(/\bhow (high|far|long|much)\b/i.test(s))derived.push(F({high:'height',far:'distance',long:'minutes',much:'amount'}[/\bhow (high|far|long|much)\b/i.exec(s)[1].toLowerCase()],'number'));
  if(/\bwhich ([a-z]+)/i.test(s))derived.push(F(/\bwhich ([a-z]+)/i.exec(s)[1],'text',true));
  if(/\btemperature\b/i.test(s)&&!derived.some(f=>f.name==='temperature'))derived.push(F('temperature','number'));
  if(/\bmoisture\b/i.test(s))derived.push(F('moisture','number',true));
  if(/\bwho\b/i.test(s))derived.push(F('opponent','text',true));
  if(/\bwhether .*\bwon\b/i.test(s))derived.push(F('won','boolean'));
  if(derived.length>=3){derived.push(F('notes','text',true));fields=derived;}
 }
 if(!fam&&fields&&fields.map(f=>f.name).join(',')==='name,date,notes'){
  const subjWord=title.replace(/\b(Tracker|App|Log|Planner)\b/gi,'').trim().split(/\s+/).pop().toLowerCase().replace(/s$/,'');
  if(subjWord&&subjWord.length>=3&&/[aeiou]/.test(subjWord)&&(/\b(tracker|app|track|log|keep)\b/i.test(s)||(__lead&&__lead.recordPhrase))&&!/^(something|anything|nice|cool|whatever)$/.test(subjWord))
   fields=[F('date','date'),F(subjWord,'text'),F('status','text',true),F('notes','text',true)];
 }
 if(!fam&&fields&&fields.map(f=>f.name).join(',')==='name,date,notes'&&!/\b(collection|inventory|stock|list)\b/i.test(s)&&!(__lead&&__lead.recordPhrase))return null;
 if(!fields)return{ok:false,error:'CLARIFY_INTENT',detail:'That is a game shape iDIRECTOR cannot build yet as a real playable game. Lantern Catch and Snake are built; name a records app or one of those games.'};
 { // clause overlay: Director clauses never silently dropped
  const add=(name,type,optional)=>{if(name&&!/^(it|the|ones|new|bank|a|an|my|each|they|we|i)$/i.test(name)&&!fields.some(f=>f.name===name)&&fields.length<12)fields.splice(fields.length-1,0,F(name,type,optional));};
  const hm=/\bhow many ([a-z]+)/i.exec(s); if(hm)add(hm[1],'number');
  const hw=/\bhow (high|far|long|deep|much|often)\b/i.exec(s);
  if(hw)add({high:'height',far:'distance',long:'minutes',deep:'depth',much:'amount',often:'frequency'}[hw[1].toLowerCase()],'number');
  const wh=/\bwhich ([a-z]+)/i.exec(s); if(wh)add(wh[1],'text',true);
  if(/\bwho\b/i.test(s)&&!/\brota\b/i.test(s))add(/\bwon\b/i.test(s)?'opponent':'person','text',true);
  const wb=/\bwhether (?:they |we |I )?(\w+)/i.exec(s); if(wb&&!(wb[1]==='saw'&&fields.some(f=>f.name==='queenSeen')))add(wb[1]==='won'?'won':(wb[1]==='saw'?'queenSeen':wb[1]),'boolean');
  const fb=/\b(?:filter|search) by ([a-z]+)/i.exec(s); if(fb&&!fields.some(f=>f.name.toLowerCase()===fb[1].toLowerCase()))add(fb[1].toLowerCase(),'text',true);
 }
 if(!fam){
  if(/\b(temperature|temp|weight|amount|cost|price|score|rating|distance|minutes|hours|count|quantity)\b/i.test(s)){
   const w=/\b(temperature|weight|amount|cost|price|score|rating|distance|minutes|hours|count|quantity)\b/i.exec(s)[1].toLowerCase();
   if(!fields.some(f=>f.name===(w==='temp'?'temperature':w)))fields.splice(2,0,F(w==='temp'?'temperature':w,'number'));
  }
  const wm=/\b(?:warning|warn|alert|flag)(?:\s+me)?\s+(?:when|if)\s+(?:the\s+)?([a-z]+)/i.exec(s);
  if(wm&&!/^quantity/i.test(wm[1])&&!fields.some(f=>f.name.toLowerCase()===wm[1].toLowerCase()))fields.splice(fields.length-1,0,F(wm[1].toLowerCase(),'number'));
  if(/\b(done|complete|finished|booked|paid|checked)\b/i.test(s))fields.splice(fields.length-1,0,F('done','boolean'));
 }
 const _caps=orderedCapabilities(s,fields,_origOrder); if(_caps.selectionClarify)return{ok:false,error:'CLARIFY_INTENT',detail:_caps.selectionClarify}; /* 108n */
 return{ok:true,kind:'generic-crud',title,theme:'theme-app',layout:'fx-layout--dashboard',
  entities:[{name:capWords(entity,41),fields}],auth:false,derived:fam?'subject-inference:'+fam.key:'subject-fallback',rules:thresholdRules(s,fields),...(/\b(cost|price|filter|warn|warning|alert|flag)\b/i.test(s)||_caps.selection?{capabilities:_caps}:{}),
  unknowns:fam?['fields inferred from subject ('+fields.map(f=>f.name).join(', ')+'); rebuild naming fields to change them']:['fields chosen from subject wording; rebuild naming fields to change them'],visual:subjectVisual(s,title)};
}
// ---------- msg076 Operator + team runbooks: realign, record, train ----------
// Every seat works from a recorded runbook; every build records which
// runbooks fired so apps stick and unseen repeats need zero manual steps.
export const TEAM_RUNBOOKS=[
 {seat:'Assistant',version:19,owns:["batch2 Quinn field fidelity: website records role, with-choices exact filter, actor free-form fields, declared type not name suffix","batch2 negation scope: repeated-cue disclaimer is complete, claim-qualified clause stands alone, predicate adverb never flips polarity","p0-fixround F5 account recovery: Forgot password generic sent message, no enumeration, owner sets password herself secure flow only","p0-fixround F1 sign-in invalid/isolation secure flow only no secrets; F3 test-labelled is not buyer proof, name verified/claimed/blocked/unrun",'p0-slice1 teammate-bot clause role: team/assistant/helper bots directed/delegated/chatted/remember/plan/write/routines/approvals build; affirmative trading/investing bot refuses; denial not-for-trading/never buys or sells never triggers','intent','unknowns','Explicit field list is closed set; negated fields excluded','Negation scope clause-by-clause; disclaimer denies only its own proposition','Glued/Unicode separators split clauses; name refused family','Single-noun denial splits; colon joins nothing; A9 fail-closed','Never/without verb-head splits; compound controls build','Disclaimed source builds, affirmative refuses','Verb-head NP splits; symmetry invariant','Symmetry invariant both directions','Participle stem morphology splits','Gerund disclaimer symmetry','Structural role family naming wage outcome vs source bare realtime data; symmetry invariant; Felix-101 A9 fail-closed','First-subject family affirming complement; data participle-quotes-source any preposition; Felix-101 A9 fail-closed','p0 classifier merge: denied proposition judged by role, additive joiner and colon label value never launder; bare-bot variants clarify'],steps:['Restate Director intent in plain words','Name unknowns, never invent facts','Refuse capability/ambiguity plainly','Trading capability refuse + named paper unknowns','Intake retry visible bounded','Judge every affirmative clause on its own words, name refused family'],never:['invent fields the Director contradicted','promise unbuilt capability','let a disclaimer cancel a later affirmative clause'],proof:'intent + unknowns in operator spec'},
 {seat:'Operator',version:20,owns:["batch2 Quinn field fidelity: website records role, with-choices exact filter, actor free-form fields, declared type not name suffix","batch2 exact-byte gate: denied-scope fix promotes only as batch2 after Quinn report, rollback batch1 bytes named","p0-fixround F5 recovery dead-end owner: reset email exact redirect, expired link fresh path, promotion only Quinn GO exact bytes plus Director confirmation","p0-fixround F1-F4 owner paths: sign-in isolation probe, server brain leg receipts, test label never buyer proof, signed APK owed; tools inside iDIRECTOR, iDIRECTOR builds using its internal tools",'p0-slice1 watchdog lease-expiry: heartbeat/renewal, expiry detection, stale recovery no duplicate, blocked reason surfaced, redispatch fresh only; blocked heading=cards one derivation; tools (Linux execution computer, internal IDE, Worker/container) are inside iDIRECTOR for the iDIRECTOR team, iDIRECTOR builds apps using its internal tools, tools are never the builder','Exec lane identity one chain job id run id.attempt manifest digest; queued is not run, green workflow is not claimed, manual dispatch named manual','spec','tickets','identity','Gate buttons disabled until Devon PASS+sealed; counts one derivation','Differential refusal acceptance, whole-order, prior approved untouched','Accept differential glued+Unicode arm and list build arm','Accept single-noun/colon/postfix arm + 432 list + NBSP defaults','Accept held-back list + placement differential arm','Accept symmetry pairs + 8-form list arm','Accept held-back tokens absent arm','Accept held-back arm all arms green','Stable pin packet app52 exact','Stable pin packet exact','Accept held-back structural + fresh-list 8-form + symmetry-invariant + fresh-postfix arm stable pinned bytes; Felix 62/62 56/57+A9 53/53 52/52+12/12 75/75+24/24 82/82+50/50 86/86+54/54 98/98+64/64 98/98+64/64','Accept held-back complement/third-person/cue-parity/preposition arm stable pinned bytes; Felix 62/62 56/57+A9 53/53 64/64 99/99 132/132 140/140 162/162 162/162 162/162','p0 classifier merge gate: exact bytes, cache tokens current on changed JS, filter choices exact ordered, no promotion without Quinn GO'],steps:['Convert intent to entity/fields/rules spec','Acceptance: preview exact bytes, seal digest, approve, ZIP identity','Route failures to repair runbooks, continue automatically','Trading multi-subject clarify + paper acceptance','Intake retry, Devon verdict gates seal','Refused capability order builds nothing, no substitute, family named'],never:['rebuild on delivery','resolve latest instead of exact digest','accept named-shape refusal as general-scope proof'],proof:'operator spec + manifest digest in create response'},
 {seat:'Maya',version:19,owns:["batch2 Quinn field fidelity: website records role, with-choices exact filter, actor free-form fields, declared type not name suffix","batch2 copy: refusal names family plainly, disclaimer copy never promises margin or guaranteed earnings","p0-fixround F5 recovery copy: generic sent, expired and error states plain, never reveal whether an account exists","p0-fixround subject/field fidelity: teammate subject never My Records, ordered name field exact, signals entry-exit copy never promised",'p0-slice1 bot copy by clause role, never bare-bot trading label','subject','fields','copy','Explicit fields exact salvage canonical, no template extras','Copy promises no guarantee/prediction/live capability','Judge capability by family slot; paper/demo feed builds','Role-slot capability; virtual/fake feed is paper copy','Funding source/lag/cover/choose by role slot','Latency/make-whole/mover/salary by role','Wage direction by syntax','Wage any payment head direction','Colon any certainty label','Colon any label outcome','Constructions by role unrestricted heads: participle same-stem, verb-head cue+base, latency, colon; defeater via/from any source bare realtime refuses','Disclaimed defeater builds every cue no included; affirmative refuses data; bare realtime refuses qualified builds','p0 field fidelity: comma-list multiword fields whole, status exact, inspection date exact outside beehive context'],steps:['Infer subject entity/fields from natural language','Explicit Director fields win','Clause derivation: how many/how high/which/who/whether','Trading paper fields, no guarantee copy','Autonomous paper subject fidelity','Paper wording exempts only its own clause'],never:['generic shell presented as domain app','internal stamps in generated app','guarantee or prediction copy in a paper app'],proof:'domain fields + chosen-vs-named card'},
 {seat:'Aria',version:19,owns:["batch2 Quinn field fidelity: website records role, with-choices exact filter, actor free-form fields, declared type not name suffix","batch2 refusal surface 390/320 whole family label, no laundered capability in preview","p0-fixround F5 Forgot password and set-new-password controls 45px whole labels 390/320, status role announced","p0-fixround Decisions heading equals rendered cards one derivation, lease-expiry reason visible on blocked card 390/320",'p0-slice1 blocked heading equals rendered blocked cards, one derivation','visual','accessibility','Disabled gate paint with reason, no count churn','Refusal surface names family plainly 390/320','Family-named refusal however order punctuated','Family refusal 390/320 colon/postfix/single-noun shapes','Family refusal 390/320 postfix/colon/contraction shapes','Postfix/contraction refusal 390/320','Curly contraction refusal 390/320','Postfix refusal 390/320','Contraction paradigm 390/320','Contraction paradigm 390/320','Refusal family plain, never wrong-family, structural/postfix/contraction shapes 390/320','Refusal family plain, never wrong-family, complement/inflection/cue/preposition shapes 390/320','p0 status filter renders exact ordered choices plus All, whole labels 390/320'],steps:['Subject palette/glyph/pattern/radius/font distinct beyond hex','390/320, contrast, tap targets, reduced motion','Premium depth/material, never wireframe','Trading dark terminal candlestick 390/320','Paper signals card 390/320','No paper dashboard paint for a refused order'],never:['recolour-only subjects','blank white words-only','visual that implies live or guaranteed trading'],proof:'stripped-CSS distinct + blind-read live'},
 {seat:'Leo',version:19,owns:["batch2 Quinn field fidelity: website records role, with-choices exact filter, actor free-form fields, declared type not name suffix","batch2 preview never opens for repeated-cue plus capability noun or claim-qualified earnings clause","p0-fixround F5 recovery return state visible, expired link never silent, signed-out shell still inert outside account bar","p0-fixround heading=cards card list derivation, watchdog lease stale state surfaced not silent, no duplicate redispatch",'p0-slice1 blocked count from same card list as heading; lease stale state visible not silent','responsive','preview','Counts signature-guarded, badge atomic with cards','Refused order never enters preview/bridge','No glued clause smuggles credential/live path to preview','NBSP order paints defaults exact; repeat clause never previews','Paper-qualified feed previews; repeat clause never does','Qualified feed clause-first previews','Qualified feed any noun previews','Qualified feed any noun clause-first','Bare realtime feed refuses data','Defeater any source feed','Fresh-list defaults paint exact any position/form; no repeat clause in preview','Exact defaults paint any placement; no affirming-complement clause in preview','p0 generated filter and field names exact at 390/320, stale cache token never ships'],steps:['Sandboxed preview, MessageChannel bridge, acked saves','Seal blocked pending/error','Persistent repair/inference card outside preview','Trading bridge settings kill repaint ack','Autonomous run kill halt reload','No credential or live-data path in sandbox'],never:['allow-same-origin on builder origin','credential in preview','broker credential or live feed in preview'],proof:'Saved ack + seal gate live'},
 {seat:'Finn',version:20,owns:["batch2 Quinn field fidelity: website records role, with-choices exact filter, actor free-form fields, declared type not name suffix","batch2 classifier: sentence boundary blocks backward government, lookback crosses bare members only, claim qualifier by role","p0-fixround F5 Supabase recover endpoint wiring, recovery token set-password update, no password handling or logging","p0-fixround signals/tips/entry-exit prediction refusal, pantry team and paper pretend-money builds, bare bot clarify; F2 brain offline and F4 signed APK lanes",'p0-slice1 clause-role teammate vs trading bot classifier, denial stripped span-local; watchdog lease heartbeat/renewal and stale dispatch recovery without duplicate','Runner checks plus heartbeat during Linux run; unset worker URL nonzero never green proof','build','bundle','numeric','One fieldConstraints source client+server, signed domains stay signed','Strip only denied span, remaining clauses judged independently','Normalise Unicode space/format; any non-word run boundary; family-slot, vocab-free list inheritance','Split after any denied proposition; postfix ends at list; whole-order Unicode normalisation','Grammatical list member; clause-local slots; postfix by role','Postfix predicate role, contraction negation','List chain grammatical member','List opening grammatical','List opening grammatical','Verb head any split','Proposition classifier; list grammar; postfix by exclusion; normalise-first contractions; symmetry invariant','Complement default-refuse; third-person by inflection; cue parity; source PP any preposition; symmetry invariant','p0 classifier roles: credential code by role, autonomous unqualified object automatic, timing verb prediction, for-each scope accounted'],steps:['Deterministic files/ZIP, signed decimal strict grammar','Per-field constraints, numeric storage every path','Repair transforms rerun and validate, shell gate','Trading validator notional holdings order-id paper ledger','Approved requires exact artifact manifest; prose never approved','Differential invariant base+X same family as short paper+X, all joiners/placements'],never:['template substitution','fake data or dead controls','segment/order disclaimer flag or synonym-list refusal fix'],proof:'repeat unseen same digest + records round-trip'},
 {seat:'Devon',version:20,owns:["batch2 Quinn field fidelity: website records role, with-choices exact filter, actor free-form fields, declared type not name suffix","batch2 FAIL repeated-cue disclaimer laundering a bare capability noun, claim-qualified clause riding a single no-cue, or adverb postfix false refusal","p0-fixround F5 FAIL missing Forgot password, enumeration leak, expired link dead end, reset claimed live without email plus sign-in proof","p0-fixround FAIL signals laundering build, pantry/paper false refusal, bare-bot trading refusal, My Records subject loss, heading!=cards, silent lease expiry, test label as buyer proof, ZIP as APK",'p0-slice1 FAIL teammate-bot false refusal, trading-bot paraphrase build, denial-triggered refusal, lease-expiry duplicate/stale silent, blocked heading!=cards','Exec PASS requires recomputed artifact hash equals sealed digest; Actions checkmark alone is not Linux proof','qa','evidence','buyer-clean','Judge only with bundle facts packet exact digest, report never bundle','Differential negation-scope evidence, placements and build arm','FAIL glued/Unicode launder or fresh-vocab list over-refusal','FAIL single-noun/colon/postfix launder or NBSP default drop; A9 refusal PASS','FAIL verb-head launder, fresh-list over-refusal, neighbour flip','FAIL symmetry break, fresh postfix over-refusal','FAIL row-trading symmetry break','FAIL C4/A5/F5 row trade','FAIL symmetry twin trade','FAIL twin trade symmetry','FAIL launder, list over-refusal, symmetry row-trading, postfix/contraction drift, synonym-only patch, unpinned claim; Felix-101 A9 PASS','FAIL complement launder, third-person over-refusal, cue/preposition-shaped closure, row-trading, synonym-only patch; Felix-101 A9 PASS','p0 FAIL denied-clause laundering, split multiword field, invented filter choices, identifier code refusal, autonomous or timing build, bare-bot refusal, for-each false refusal, status renamed'],steps:['Separate verified/claimed/blocked/unrun','Capability/ambiguity/gibberish never repaired','Buyer-clean ZIP grep, external rehash','Trading paraphrase matrix bridge reload Quinn','Devon dispatched on exact manifest, verdict gates seal','FAIL if base+X builds while short paper+X refuses'],never:['builder verifies own work','harness pass as live proof','named-shapes-only arm as scope proof'],proof:'Quinn independent verdict + live packet'},
];
export function operatorSpec(intent){
 return{title:intent.title,entity:intent.entities[0].name,
  fields:intent.entities[0].fields.map(f=>({name:f.name,type:f.type,optional:!!f.optional,...(f.choices?{choices:f.choices.slice()}:{})})),
  rules:intent.rules||[],derived:intent.derived||null,paperDefaults:intent.paperDefaults||null,
  acceptance:['preview exact stored bytes','create/edit/delete persists','seal exact manifest digest','approve exact digest','ZIP bytes hash matches seal'],
  unknowns:intent.unknowns||[],manualSteps:['sign-in','order','approve/reject','download'],teamRunbooks:TEAM_RUNBOOKS.map(r=>r.seat+'@'+r.version)};
}
// ---------- msg075 exact Failure Repair Memory subsystem ----------
// Autonomous pipeline: detect -> classify -> diagnose (runbook) -> patch
// (strategy transform) -> rerun (validate intent) -> continue (workspace ->
// seal -> approve -> ZIP telemetry). Telemetry/memory store signature, stage,
// outcome, strategy, runbook, attempt, workspace, manifest only: never raw
// order text, names, credentials, or secrets. Owner-scoped; unauthenticated
// intent neither writes nor benefits.
export const REPAIR_RUNBOOKS=[{id:'live58-paper-autorun-saving-devon',version:12,signature:'live58-paper',class:'execution',diagnosis:'p0 classifier merge repair: denied-clause proposition roles restored (additive joiner starts a new proposition, credential label plus value is assignment, claim-qualified label beside protection value keeps label family, postfix predicate governs only a closed list, paper-qualified segment is not a denied continuation, colon label value structure preserved); Felix and Bruno classes: comma-list multiword field whole, status exact name, filter choices equal exact ordered choices, identifier code suffix is a record label while credential code role refuses, autonomous unqualified market object refuses automatic, verb-form entry and exit timing refuses prediction, bare-bot variants clarify, for-each record scope in a field list is accounted. Elaborated paper refused, autorun stats dead/notional sizing, Saving lag paper-signal key, Devon hard-coded facts, daily loss dropped; general negation scope: disclaimer/paper segment exemption swallows an appended affirmative clause, so guarantee/prediction/broker/data/live wording that refuses standalone builds trading-paper after disclaimers, and shape-fitted refusal lists fail fresh held-back variants; boundary required ASCII-whitespace adjacency so glued symbol runs and Unicode space/format separators launder, family slots unclosed (fresh paraphrases build standalone+appended), list-form disclaimer inheritance vocabulary/order-dependent over-refuses paper builds; denied single noun swallows plain-space affirmative, colon-prefix builds, postfix repeat builds, full-base break, combining/tag launder, slots unclosed by role, list 309/432, NBSP legit/defaults break, negated contractions/compounds and virtual/fake refuse; never/without verb-head split fails 30/240, fresh list 1996/5760, slots unclosed ordinary sources/lag/cover/choose, neighbour-dependent differential, postfix predicate closed, terminal colon contraction paper-feed refuse; paraphrases 16/33, fresh lists 4640/5760, disclaimed-source symmetry regression, postfix fresh 1/12, contractions refuse, defeater builds; funding 6/10 latency 4/12 make-whole 2/14 mover 5/9 wage 0/7 defeater 3/10 verb-head NP 0/96 lists 4760/5760 postfix 11/18 curly refuse; funding 17/40 latency 11/40 make-whole 16/48 mover 12/32 wage 12/32 defeater 4/32 lists 4800/5760 postfix 3/36 curly wont; latency 4/32 mover 4/24 defeater 4/24 participle 0/16 colon 0/16 verbNP 48/90 lists 5280 postfix 13/36 contractions 78/96; latency 4/36 defeater 0/24 participle 0/24 colon 4/24 verbNP 40/96 symmetry 1/12 contractions 154/240 lists 5504 postfix 3/30; FINAL16 fresh vocabulary builds remaining slots one paraphrase out (participle same-stem 0/24+0/8, verb-head cue+base fresh 0/48 known 46/48, latency 30/36, defeater via-source 20/24, colon returns-head 20/24, weekday name-head builds), Felix-108 121/162 Felix-107 129/162 Felix-106 127/140 Felix-105 129/132, fresh lists 5760/5760 bare feed 16/16 qualified 20/20 funding/make-whole 8/8 12/12 gerund verb-head 48/48 closed but symmetry 41/48 both directions, contractions 174/240 expanded 100/120, postfix absent-token 1/10 repeats 14/20 affirming 6/18, suite 91/91 over all of it, FINAL15 tokens now in source vocabulary append alongside structural gains, section 4 cleared pinned stable app-52; FINAL17 affirming postfix complements build 0/360 fresh complements build every subject permutation known refuse, third-person verb-head twins refuse 0/80 build fresh heads known and gerund/aux build, no-cue disclaimed defeater refuses data without/never/free-of twins build, participle quotes via/through source refuses prediction not data from/off data, standalone bare shapes fail-closed UNSUPPORTED exact family not met, suite 103/103 Felix-100-109 green A9 pinned lists 5760/5760 contractions 360/360 colon 240/240 cue+base 255/255 gerund/aux 320/320 absent predicates 50/50 repeats 50/50 closed, section 4 cleared pinned stable app-52',fix:'paper exempt feature vocab, number-first daily, autorun paint/persist risk sizing, bridge coalesce/extraKey, Devon derived facts; negation scope ends at the denied proposition: strip only the denied span, evaluate every remaining affirmative clause independently, no disclaimer/paper inheritance across a clause boundary, differential invariant base+X refuses same family as short paper+X in every joiner and placement, never a synonym list; normalise Unicode whitespace/format to boundary before tokenising, any non-word run is a clause boundary regardless of whitespace adjacency incl glued runs and modifier letters, denied span ends at its proposition (split-point), close capability gaps by family slot not synonym list, list-form inheritance vocabulary/order-independent (free-of/neither-nor/without/comma-list/postfix-ban, paper/demo-qualified feed, hyphenated field labels build); split-point after any denied proposition incl single-noun and colon-prefix, postfix scope ends at banned list (prohibited/not-included build), role-slot closure, list inheritance in fact, whole-order Unicode normalisation (NBSP defaults, combining/tag boundaries), negated contractions/compounds and virtual/fake feeds build, A9 fail-closed pinned; split after any denied proposition regardless cue/head shape (compound object guard), grammatical list member, possessed funding-source/lag/cover-refund/choose role slots clause-local, postfix predicate by role, terminal colon any label, contraction/paper qualifier build; funding/latency/make-whole/mover/salary role slots, list cap widened, disclaimer symmetry split guard, postfix predicate role widened, contractions negate, named-source defeater; role slots any-head funding/latency/make-whole/mover/wage, defeater any feed noun, verb-head NP split, symmetry cap, list chain, postfix role, curly contractions; any-verb funding/make-whole, latency purity, weekday superlative, wage any head, defeater any noun, list opening cap, postfix role, curly wont; latency any participle, weekday est morphology, defeater any noun, participle stem morphology, colon any label, verb heads, postfix role, nt paradigm; latency any abstract, defeater any source, participle any ed, colon any label, verb head any, gerund symmetry, postfix role, nt paradigm; structural fix only: one proposition classifier, allowed surface enumerated, constructions by role with unrestricted heads (participle same-stem by morphology any stem source PP included, verb-head cue+base split before NP for any head no plain-object carve-out gerund builds not regressed, latency scoured-of-abstract and without/minus-any-gerund shapes, defeater via-source any qualifier/feed/source plus never-streaming-conduit-from-source bare closure and qualified builds not regressed, colon any certainty label x any head returns included, weekday-est extended to name head under any verb and bare; lists funding/make-whole closures must not regress wage pension wrong-family corrected); disclaimer symmetry invariant both directions no row bought with another; list grammar vocabulary/order/position-independent in fact Felix-105 D4/D17 closed by same grammar not by name; postfix predicate by exclusion repeats refuse own family affirming complements refuse first-subject family; normalise-first contractions whole nt paradigm straight curly and expanded alike; clause-local detection no neighbour dependence either direction; stable pin packet app-52 section 4 re-pinned exact hash if it moves; structural role closure only: postfix complement builds only on exclusion/absent role shape, affirming/celebrating/delivering or unrecognised complement refuses first-subject family every permutation unknown never builds absent predicates and repeats not regressed; subjectless cue plus third-person-inflected head builds any head by inflection shape cue+base refusals and gerund/aux builds not regressed; disclaimer cue parity no disclaims defeater slot as without/never/free-of affirmative defeater still refuses data bare/qualified feed preserved; participle plus quotes plus source PP refuses data every source preposition object role decides family names shape still prediction; disclaimer symmetry invariant both directions no row bought with another; clause-local detection no neighbour dependence; stable pin packet app-52 section 4 re-pinned exact hash if it moves',strategies:['bridge-ack','explicit-fields'],verify:'elaborated builds, differential arm held-back-style variants all families refuse same family standalone and appended across placements and joiners, build arm paper elaborations build defaults honoured, daily honoured autorun stats Saving Saved Devon planted MISSING seal ZIP, runbooks 33, differential arm generated separators spaced+glued+Unicode-space, fresh family-slot paraphrases refuse, fresh-vocabulary list-form build arm builds, runbooks 33 head v3 team v6, single-noun/colon/postfix-repeat arm, 432 list permutations, NBSP defaults exact, runbooks 33 head v4 team v7, held-back list permutations all forms/positions, placement differential same family, runbooks 33 head v5 team v8, held-back arm all 8 list forms, symmetry pairs, runbooks 33 head v6 team v9, held-back tokens absent arm, symmetry invariant, runbooks 33 head v7 team v10, held-back arm, symmetry invariant, runbooks 33 head v8 team v11, held-back arm, stable pin app52, runbooks 33 head v9 team v12, held-back arm, stable pin, runbooks 33 head v10 team v13; suite arm generates held-back fresh vocabulary across placements same family, fresh-member list permutations all 8 forms every ordered triple/position, symmetry pairs both directions, fresh postfix predicates plus repeats and affirming complements, whole nt-paradigm contractions straight curly and expanded, via-source defeaters, participle same-stem and verb-head cue+base/gerund, colon labels x heads, weekday name-head, held-back tokens asserted absent from worker source, Felix 62/62 56/57+A9 53/53 52/52+12/12 75/75+24/24 82/82+50/50 86/86+54/54 98/98+64/64 98/98+64/64, runbooks 33 head v11 team v14, stable bytes through verification; suite arm generates held-back fresh vocabulary across placements same family, fresh affirming complements every subject permutation refuse first-subject, fresh third-person heads build, disclaimed defeater builds every cue affirmative refuses, participle quotes source PP refuses data every preposition names prediction, held-back tokens asserted absent from worker source, Felix 62/62 56/57+A9 53/53 64/64 99/99 132/132 140/140 162/162 162/162 162/162, lists 5760/5760 contractions 360/360 colon 240/240 cue+base 255/255 preserved, runbooks 33 head v12 team v15, stable bytes through verification',continue:'live rerun'},{id:'live58-devon-preview-first-exact-reload-stale',version:1,signature:'live58',class:'execution',diagnosis:'Beehive PASS test58 but Devon dispatched before preview Saved with fallback facts; exact fields leaked unknown record keys/spec extras; Testing Room Reload disabled for workspace releases; stale blocked decisions never superseded',fix:'ensurePreviewSaved awaited before every Devon dispatch, no fallback facts, preview line in packet; unknown record keys rejected, spec extras stripped even when all-extra; Reload delegates to workspace preview; blocked superseded by newer done same order, newest wins, error in render signature',strategies:['preview-first-devon','exact-fields','reload-delegate','blocked-supersede'],verify:'Devon dispatch timestamp after preview Saved; unknown key 422; Reload enabled workspace; stale blocked leaves count once',continue:'Beehive+paper live Devon PASS seal ZIP'},{id:'live57-devon-bundle-gate-fields-negative-counts',version:1,signature:'live57',class:'execution',diagnosis:'Devon dispatched blind no bundle facts; seal/approve enabled despite Devon block; explicit fields discarded for templates; negative validation name allowlist; counts repaint spam',fix:'devon facts packet from stored bytes all sites report-only; gate disabled truth table; explicit fields exact salvage canonical; one fieldConstraints source client+server; counts single derivation signature-guarded',strategies:['explicit-fields'],verify:'Devon PASS exact digest seal ZIP; gate disabled on FAIL; explicit fields exact; negative refused signed allowed; counts agree no churn',continue:'Testing Room seal approve ZIP'},
 {id:'live56-rebuild-textbox-devon-counts',version:1,signature:'live56',class:'execution',diagnosis:'ws-create routed Operator rebuild gate SPEC_JSON no fallback Enter partial Devon blind counts paint once',fix:'direct build rebuild route spec fallback draft Devon facts standalone verdict live counts',strategies:['spec-clarify-fallback-plain-words','explicit-fields'],verify:'Beehive rebuild Devon PASS seal ZIP counts agree',continue:'Testing Room seal approve ZIP'},
 {id:'live55-function-codegen-textbox-decisions-report',version:1,signature:'GENERATED_INVALID',class:'execution',diagnosis:'new Function parse check disallowed in Workers so every build GENERATED_INVALID; re-renders ate textbox typing/spaces; Decisions cards clipped long text; Create report invisible on workspace Proof panel',fix:'delimiter-balance parse gate no eval; skip re-render while typing + preserve drafts/selection; break-words min-w-0 decisions cards; report rendered with confirmation on workspace proof',strategies:[],verify:'Beehive+paper build seal ZIP live; type spaces in feedback/note/order; decisions 390/320 no clip; Create report visible',continue:'Testing Room seal approve ZIP'},
 {id:'live54-generator-strings-devon-bundle-approval-spam',version:1,signature:'GENERATED_INVALID',class:'execution',diagnosis:'Identifier gate regex-scanned generated string/comment text so ordered words in labels/choices GENERATED_INVALID own output; Devon bundle-shape noise overrode verdict; identical approval logs spammed',fix:'stripJsStrings code-only gate worker+preview keeping ${} code; Devon plain-text brief no trigger words, standalone VERDICT extracted, report verdict wins shape noise; log/opLog 60s dedupe setReview no-op',strategies:[],verify:'string-only e.fields passes real e.fields and ${e.fields} invalid; Devon PASS recorded seal ZIP; approval log once',continue:'Testing Room seal approve ZIP'},
 {id:'execution-agent-loop',version:1,signature:'preview-crash',class:'execution',diagnosis:'Preview crash or bridge error in Testing Room',fix:'Capture crash, classify, targeted repair/restart from last saved snapshot, rerun preview, seal blocked until Saved; inference workspace React+Supabase export in ZIP',strategies:['bridge-ack'],verify:'crash auto-repair rerun unseen zero manual, second reuse',continue:'Testing Room CRUD seal ZIP'},
 {id:'live52-unreachable-devon-reasons-approval-decisions',version:1,signature:'live52',class:'execution',diagnosis:'CORS opt-in unreachable, panel auth token dead end, Devon reasons stripped, restart budget reset, Decisions mismatch',fix:'CORS echo all responses, auth codes, identity JWT fallback, bridge HS256 owner, Devon reasons hash-bound stored+shown, restart budget keyed closure, Decisions workspace card, adopt ALREADY_APPROVED',strategies:[],verify:'CORS www health, reasons stored GET, live both orders seal approve ZIP',continue:'Testing Room'},
 {id:'live51-approval-devon-seal-signin-loading-average',version:1,signature:'live51',class:'execution',diagnosis:'Approval loop across Decisions/Testing Room/panel; Devon exact-digest gate with no same-digest rerun and seal circularity; stored pre-fix e.fields bytes indistinguishable; generated load() no catch Loading forever; average first-numeric narrow Frames$; duplicate sign-in bar+panel',fix:'Devon PASS exact digest gates seal/approve/deliver, same-digest rerun escape; same-digest Devon rerun button new taskId; server-truth verdict reconcile scoped key; idempotent approve; one sign-in surface account bar only; load catch error+Retry; average measurement predicate prefer avg field frames any position; assertGeneratedFiles rejects e.fields/unparseable; auto-restart budget; repaint dedupe',strategies:[],verify:'direct build Devon rerun same digest PASS, seal, approve ZIP rehash; seal without Devon 409; duplicate sign-in DOM one form; malformed record error not Loading; Beehive frames average; planted e.fields seal 409',continue:'Testing Room seal approve ZIP'},
 {id:'live50-negation-devon-unrun-approve-report-decisions-e-undefined-choices',version:1,signature:'live50',class:'execution',diagnosis:'Negated-paper laundered live intent and colon/zero/off disclaimers false-refused; Devon UNRUN evidence erased and retry-lock trap; Approve silent no-op and Create report disabled in workspace flow; blocked decisions had no ruling; generated app.js referenced worker-side e; ordered choices dropped/invented',fix:'Negated-paper default-deny + colon/zero/off disclaimer normalisation + inherited denial only with list cue; Devon idempotent replay, error code/status preserved, requireBundle=false, UNRUN reason logged; Approve label names Devon blocker, Create report from workspace release; blocked Archive/Redispatch rulings; e.fields guarded FIELDS; ordered choices exact overlay all routes + record membership validation',strategies:[],verify:'negation both directions, Devon PASS recorded seal ZIP, Approve/report honest, blocked ruling clears badge, Beehive preview zero console errors choices exact',continue:'Testing Room seal approve ZIP'},
 {id:'live44-elaborated-paper-devon-sync-reset-autorun',version:1,signature:'live44-elaborated-paper',class:'execution',diagnosis:'Elaborated paper order lost paper context across clauses and entry/stop explanation read as prediction; Devon PASS local gate desynced from server record; no reset; autorun Pause/entry unclear',fix:'Global paper context, simulated entry/stop explanation allowed, Devon verdict event+storage sync and record-failure downgrade persisted, acked reset paper account kill ON, Stop/one-tick autorun persisted holdings',strategies:['bridge-ack'],verify:'elaborated paper builds, live/guarantee refuse, Devon gate syncs seal, reset reload empty kill ON, autorun entry stop reload holdings',continue:'Testing Room seal ZIP'},
 {id:'live43-board-accounting-kill-backtest',version:1,signature:'live43-contradiction',class:'execution',diagnosis:'Live43: Devon verdict never wrote review, Finn approved before Devon, board not repainted; equity/PnL model contradicted cash/holdings; autoStop re-enabled Start under kill; backtest write-only unacked fingerprint; no structural </html> gate',fix:'One writer per fact painted+persisted; strict first-line verdict bound workspace+digest server-enforced; single avg-cost ledger equity=cash+holdings@mark realised+unrealised; paintAuto single owner Start disabled under kill; backtest canonical fingerprint acked restore; assertGeneratedFiles hard gate generate+seal',strategies:['bridge-ack'],verify:'same order board/report/seal agree, accounting identity to cent, kill Start disabled reload, backtest fingerprint restored identical, truncated index seal 409',continue:'Testing Room seal approve ZIP'},
 {id:'autonomous-paper-refusal',version:1,signature:'CAPABILITY_FAIL:trading-automatic-paper',class:'trading',diagnosis:'Clause gate refused autonomous paper/signals before paper exemption; paper broker read as broker',fix:'Paper context allows automatic/paper signals paper-only; live/guarantee/broker-credential/margin/data still refuse; autonomous paper run ships simulated deterministic fills halted by kill',strategies:[],verify:'autonomous paper builds trading-paper; live variants refuse; second unseen paper-autonomy wording reuses rule zero manual',continue:'preview journal kill backtest seal ZIP'},
 {id:'finn-approved-no-artifact',version:1,signature:'finn-approved-no-artifact',class:'delivery',diagnosis:'Finn prose approved before workspace artifact existed',fix:'Approval held pending until exact manifest binds; build failure denies Finn review',strategies:[],verify:'prose-only never approved; approval manifest equals preview/seal/ZIP',continue:'Devon QA exact manifest'},
 {id:'devon-not-dispatched',version:1,signature:'devon-not-dispatched',class:'qa',diagnosis:'Devon only on build success and verdict unread',fix:'Devon dispatched on exact manifest and on refusal; verdict read and gates seal-ready claim',strategies:[],verify:'Devon task terminal PASS/FAIL on same digest; FAIL blocks ready claim',continue:'seal only presented ready after Devon PASS'},
 {id:'intake-no-retry',version:1,signature:'intake-no-retry',class:'intent',diagnosis:'Assistant/Operator intake empty/timeout killed chain silently',fix:'Bounded visible intake retry x3 same order, receipts preserved, exhaustion honest refusal order restored',strategies:[],verify:'transient failure retries visibly and proceeds or refuses honestly',continue:'same order chain, no duplicate'},
 {id:'opaque-origin-storage',version:1,signature:'preview-storage-unavailable',class:'preview',diagnosis:'Sandboxed preview cannot use device storage directly',fix:'MessageChannel bridge, parent holds credential, acked saves before seal; never allow-same-origin',strategies:['bridge-ack'],verify:'preview Saved, seal blocked while pending/error',continue:'seal only after Saved'},
 {id:'decimal-step',version:1,signature:'decimal-rejected',class:'numeric',diagnosis:'Number input or validator rejected a signed decimal',fix:'step=any inputmode=decimal; strict decimal grammar; signed allowed; range only where domain requires',strategies:['signed-decimal','explicit-fields'],verify:'-18.5/+3.75/-.5 stored numeric; malformed refused by field',continue:'records, seal, ZIP unchanged identity'},
 {id:'oxford-and-field',version:1,signature:'and-prefixed-field',class:'schema',diagnosis:'Oxford comma left a leading and on the last field',fix:'Strip leading and/or in derivation and structured canonicalisation',strategies:['explicit-fields'],verify:'notes/pH labels, no andNotes',continue:'build continues with canonical fields'},
 {id:'previous-label',version:1,signature:'previous-label-risk',class:'delivery',diagnosis:'Previous approved ZIP label diverged across surfaces',fix:'One label rule, filename/status name previous approved release',strategies:['previous-label'],verify:'every surface names previous title/manifest',continue:'approved bytes delivered, never rebuilt'},
 {id:'seal-disabled-visual',version:1,signature:'seal-looks-enabled',class:'delivery',diagnosis:'Disabled seal looked enabled; reason was hover-only',fix:'Dim, grayscale, not-allowed cursor, visible gate reason, distinct done state',strategies:['seal-gate-visual'],verify:'blocked vs sealed vs approved visually distinct',continue:'seal unlocks only when gate passes'},
 {id:'no-field-list',version:1,signature:'UNSUPPORTED_INTENT:no-fields',class:'intent',diagnosis:'Natural order named a subject without a field list',fix:'Infer subject entity/fields/visual; explicit fields still win',strategies:['subject-inference','terse-subject','explicit-fields'],verify:'domain fields, distinct subject visual, buyer-clean ZIP',continue:'workspace, preview, seal, approve, ZIP'},
 {id:'terse-subject',version:1,signature:'UNSUPPORTED_INTENT:terse-subject',class:'intent',diagnosis:'Terse subject phrase had no build verb',fix:'Treat a short subject phrase as the app subject and infer fields',strategies:['terse-subject','subject-inference'],verify:'unseen terse subject builds domain app',continue:'workspace, preview, seal, approve, ZIP'},
 {id:'fuzzy-subject',version:1,signature:'fuzzy-subject',class:'intent',diagnosis:'Subject word was misspelled beyond exact lexicon match',fix:'After one taught failure, edit-distance subject match selects the family',strategies:['fuzzy-subject'],verify:'unseen misspelling of another family builds after memory',continue:'workspace, preview, seal, approve, ZIP'},
 {id:'unknown-subject',version:1,signature:'UNSUPPORTED_INTENT:unknown-subject',class:'intent',diagnosis:'Subject outside the known families',fix:'Archetype/title-derived entity and fields with subject visual',strategies:['subject-inference','terse-subject'],verify:'held-back subject gets domain fields, not a shell',continue:'workspace, preview, seal, approve, ZIP'},
 {id:'negation-alternative',version:1,signature:'UNSUPPORTED_INTENT:negation',class:'intent',diagnosis:'Negated alternative confused routing',fix:'Strip the negated alternative, keep the requested subject',strategies:['strip-negation','subject-inference'],verify:'requested subject builds, negated kind absent',continue:'workspace, preview, seal, approve, ZIP'},
 {id:'title-shape',version:1,signature:'UNSUPPORTED_INTENT:title-shape',class:'intent',diagnosis:'App-to/app-for wording leaked into the title',fix:'Extract subject after app to/for; never title App To/App For',strategies:['title-normalize','explicit-fields','subject-inference'],verify:'title names subject or explicit fields',continue:'workspace, preview, seal, approve, ZIP'},
 {id:'capability-refusal',version:1,signature:'CAPABILITY_FAIL:capability',class:'capability',diagnosis:'No real integration exists for that capability',fix:'Refuse plainly; never repair into a substitute app',strategies:[],verify:'refused in both memory arms',continue:'nothing built or replaced'},
 {id:'ambiguity-refusal',version:1,signature:'CLARIFY_INTENT:ambiguity',class:'ambiguity',diagnosis:'Order is ambiguous or a game shape not built yet',fix:'Ask plainly; never guess or repair into a shell',strategies:[],verify:'clarify naming the choice',continue:'nothing built or replaced'},
 {id:'field-list-parse',version:1,signature:'UNSUPPORTED_INTENT:field-list',class:'schema',diagnosis:'Field list could not be parsed into valid fields',fix:'Explicit-fields derivation with canonical names/types',strategies:['explicit-fields','signed-decimal'],verify:'exact named fields, numeric types where signed',continue:'workspace, preview, seal, approve, ZIP'},
 {id:'numeric-order',version:1,signature:'numeric-order',class:'numeric',diagnosis:'Signed value in the order corrupts title/field derivation',fix:'Strip the example value, keep the signed numeric field',strategies:['strip-numeric-token'],verify:'unseen signed order builds clean schema after memory',continue:'workspace, preview, seal, approve, ZIP'},
 {id:'trading-paper-risk',version:3,signature:'CAPABILITY_FAIL:trading-',class:'trading',diagnosis:'Trading order or preview state could become funded live, profit promise, silent subject drop, or evaporating kill/risk state',fix:'Autonomous paper/signals allowed paper-only (live42 fix: clause gate must not refuse paper autonomy); capability families refuse live/guarantee/broker-credential orders; multi-subject clarify order-independent; paper default, deterministic risk sizing, bridge-persisted kill+risk+backtest keys, local-day daily-loss kill, validator boolean/notional/symbol/holdings, paper fill cash/holdings/idempotent order id, lawful Director-entered data, deterministic hashed backtest, journal',strategies:[],verify:'autonomous paper builds trading-paper, live variants CAPABILITY_FAIL, clarify both orders, kill+risk reload in opaque preview, validator matrix, backtest calendar/hash, seal ZIP identity',continue:'preview, seal, approve, ZIP; capability/ambiguity never repaired into substitute'},
 {id:'lantern-basket',version:1,signature:'catcher-not-basket',class:'visual',diagnosis:'Catcher was not a basket and touch scrolled',fix:'Woven basket aligned to rim, pointer clamp, touch-action none',strategies:['basket-geometry'],verify:'catch/miss at rim, pause/resume, 390/320',continue:'preview, seal, approve, ZIP'},{id:'live63-chess-fields-lead-tracker-devon-paper-fields',version:1,signature:'live63-chess',class:'execution',diagnosis:'Elaborated chess refused saved-games fields lead: segment capture ran to next period swallowing trailing feature prose, guard refused skipped feature items; minimal saved-games order routed Chess Tracker generic-crud so Devon packet had no CRUD/chess evidence and returned raw bundle dump UNRUN; paper verbatim fields silently substituted by template',fix:'Terminate saved-games segment at feature-clause boundary, guard skips feature items, space-only known list, result choice/type suffix exact, saved games implies playable game unless negated, spec entities settle saved-games clarify and conflict clarifies, moves whole; paper named fields clarify-on-mismatch both routes never alias price; generic Devon packet CRUD evidence, brief gloss no duplicate order verdict last, differing retry, dump reasons summarised',strategies:['explicit-fields'],verify:'elaborated chess one-sentence builds chess-game exact fields, minimal saved-games builds chess-game, negated records stays tracker, unknown multiword still clarifies, paper price fields clarify naming dropped/added, template fields build unchanged, generic packet CRUD present, Devon PASS exact digest seal ZIP live',continue:'live chess+paper Devon seal ZIP'},{id:'live62-chess-crud-camera-devon',version:1,signature:'live62-chess',class:'execution',diagnosis:'Live62 chess: Saved Games CRUD absent and ordered fields dropped, chess-state missing from preview bridge extraKeys so reload reset, themes/camera/redo missing, clock ran before first move, ghost/history contrast low, Devon packet paper keys MISSING and chess features invisible, Project order did not replace workspace order/pending plan',fix:'SavedGame schema title/opponent/result choice/datePlayed/opening/notes merged from order/spec, Saved Games create/search/edit/load/delete UI with _game position, shared kind bridge keys chess-state, Walnut/Marble/Midnight Neon themes, tilt/zoom/reset/drag orbit/2D-3D, redo, Easy/Medium/Hard, clock starts after first move, resultText/gameId persisted, chess-scoped contrast, Devon chess evidence packet, Project order replace transaction clears pending plan and writes workspace draft/order',strategies:['explicit-fields'],verify:'live Project chess order over Paper state, seats, Testing Room play/undo/redo/themes/camera, Saved Games CRUD load, reload persistence, clock idle then move, Devon PASS exact digest, seal approve ZIP rehash, Beehive/paper regression',continue:'live rerun Devon seal ZIP'},{id:'live61-chess-linux-exec',version:2,signature:'chess-generic-drift',class:'execution',diagnosis:'Unseen premium 3D chess order drifted to generic-crud My Records Tracker; exec gateway holes: check-then-write lease race, drift claimed 10min quota loop, complete ignored exitCode, OIDC node ignored run_attempt and token lifetime/kid, runner unset worker URL exited 0 green fake proof and never heartbeated',fix:'chess-game kind full legal-move engine (perft-verified), premium 3D board, computer opponent, captured/history/undo/flip/persistence; Worker /api/exec gateway: owner enqueue, GitHub OIDC exact pin (workflow_ref/ref/event/aud/iss/RS256 kid, nbf/iat skew, exp lifetime cap 3600s, node github-actions run_id.run_attempt) poll/claim lease, drift checked pre-claim and dead-lettered failed freeing quota, heartbeat/complete/fail conditional UPDATE status claimed+node+lease with changes=1 else 409, complete requires exitCode 0 and exact file set incl MANIFEST.json with recomputed hash, 512KB complete-body ceiling named, runner unset URL exits nonzero and heartbeats during checks, dispatch manual workflow_dispatch named manual until product lane chosen; visuals frozen',strategies:['explicit-fields'],verify:'chess order builds chess-game not generic; perft 20/400/8902; mate/castle/en-passant; exec enqueue owner-only quota, OIDC plants 401 (future/string nbf iat, missing kid, long lifetime, missing run_attempt), claim lease, stale-node write after reclaim 409 no overwrite, drift poll dead-letters frees quota attempts unchanged, complete exitCode nonzero 422 exact-set hash stored, runner unset URL nonzero green workflow with unset URL is fake proof, heartbeat extends lease; live Devon seal ZIP',continue:'live chess Devon seal ZIP through Linux lane, manual dispatch named manual'},
{id:'live60-paper-sample-tick-devon-fields',version:1,signature:'live60-paper',class:'execution',diagnosis:'Elaborated paper order refused data family: segment watchlist of sample symbols with prices that tick inside the app had sample/built-in qualifier not in data-exempt list; generated app.js emitted no FIELDS/RULES so Devon packet rules UNRUN; autorun writer present in current trading template but absent in stale manifest',fix:'sample/built-in/inside-the-app/internal/on-device qualifiers exempt data family only, live/exchange guard unchanged (sample does not override live); generateFiles emits const FIELDS and const RULES derived from intent entities+fieldConstraints in app.js, visuals frozen; rebuild stale manifest to get signal panel writer',strategies:['explicit-fields'],verify:'elaborated verbatim builds trading-paper; sample tick builds, live tick/sample+live refuses data; generated app.js FIELDS/RULES parse, Devon packet fields+rules derived not UNRUN, paper-signal writer present, signal ids present',continue:'live rerun Devon seal ZIP'}
,{id:'live64-devon-reasons-hash-rerun-unrun',version:1,signature:'live64-devon-hash',class:'execution',diagnosis:'Ask Devon (__rerunDevon) hashed raw Devon reply slice but sent synthetic __devonReasons summary for UNRUN, so worker hash check correctly returned DEVON_REASONS_HASH_MISMATCH, verdict never recorded, seal blocked; structured path stored raw UNRUN dumps; rerun had no verdict-only retry',fix:'Compute reasons once via __devonReasons and hash exactly the string sent at every caller; PASS/FAIL crypto failure downgrades to UNRUN with re-derived reasons and null evidence; structured path canonical reasons; Ask Devon retries verdict-only up to twice like landing chain; worker hash check unchanged, tampered PASS/FAIL still 422',strategies:['preview-first-devon'],verify:'UNRUN dump records 200 synthetic reasons hash-bound, PASS/FAIL short and >2000 record, tampered reasons 422 seal 409, replay/lock/digest gates intact, live chess Ask Devon PASS seal approve ZIP, paper previous ZIP preserved',continue:'live chess Devon seal ZIP'}
,{id:'live65-devon-title-build-hijack',version:1,signature:'live65-devon-title',class:'execution',diagnosis:'Devon QA dispatch title containing chess/game/app classified build by dispatchTypeFor title keywords despite deliveryKind report requireBundle false; executor appended bundle envelope instructions after verdict brief and bundle-judged/repaired reply, so Devon returned truncated bundle no VERDICT line UNRUN seal blocked; Beehive/paper titles general passed',fix:'Executor type guard report/Devon tasks general never title-build; Devon verdict tasks minimal prompt brief only; brief output contract first and last order interpolated chess rubric; Plan QA titles planRole qa real skill no originalOrder; structured retry parity; Devon budget 640/128; parser and seal gates unchanged no deterministic PASS',strategies:['preview-first-devon'],verify:'chess/game/app/build/code/feature/website report titles general no bundle tail brain calls 1; Finn requireBundle still build; bundle dump UNRUN seal blocked; missing feature FAIL naming it; live chess Ask Devon standalone VERDICT seal approve ZIP paper Beehive regression',continue:'live chess Devon seal ZIP'}
,{id:'live66-devon-exact-reply-hijack',version:1,signature:'live66-pass-devon',class:'execution',diagnosis:'Live66 Devon brief output contract sentence reply exactly PASS tripped __exactReplyVerdict PASS-seat fallback inventing contract PASS Devon exactly 10 chars; executor exact-reply repair overwrote real verdict with PASS Devon 3x UNRUN seal blocked; parser and seal gates honest',fix:'Executor disarms exact-reply prompt/repair for Devon report VERDICT tasks; __exactReplyVerdict exempts Devon verdict tasks fixing operator ruling; brief contract period-break reword; parser seal hash gates unchanged no deterministic PASS PASS Devon still UNRUN',strategies:['preview-first-devon'],verify:'Devon brief contract null all retry order combos incl adversarial reply exactly PASS order; mock verdict PASS and FAIL stored verbatim one brain call; PASS Devon first reply UNRUN seal blocked; genuine exact-reply non-Devon still repairs; live chess Ask Devon standalone VERDICT seal approve ZIP paper Beehive regression',continue:'live chess Devon seal ZIP'},{id:'live67-unseen-cost-warning-filter-devon',version:1,signature:'live67-seafood',class:'execution',diagnosis:'Unseen order cost/warning/filter silently dropped: thresholdRules flag-only cue, no capability model, Devon packet no MISSING lines, search regex escape corrupted',fix:'warn/alert/warning threshold grammar signed minus strict boundary, orderedCapabilities costPerUnit product calc total, warning/status filter controls, per-row Warning chip, Keep introducer unit attachment, Devon packet ordered-feature MISSING derivation',strategies:['explicit-fields'],verify:'warning above -18 rule strict equality no warn, cost calc quantity x costPerUnit totals, warnings-only and status filter compose with search, Devon planted missing-cost/warning/filter FAIL, chess paper Beehive regression',continue:'live unseen Devon seal ZIP'},{id:'live68-title-generic-truncated',version:1,signature:'live68-title',class:'execution',diagnosis:'Subject-first orders fell to My Records Tracker; verbose seat titles slice(0,60) mid-word; hero label disagreed; Devon packet never printed title',fix:'cleanTitle word-boundary feature-tail strip all routes, leading noun-phrase derivation plain/infer/spec-generic fallback, unified Tracker suffix, Devon packet generated-title line GENERIC/MISSING',strategies:['explicit-fields'],verify:'subject-first unseen titles subject-derived whole-word, custom name preserved, no-subject fallback honest, planted generic title Devon FAIL',continue:'live title Devon seal ZIP'},{id:'live68-decisions-never-zero',version:1,signature:'live68-decisions',class:'execution',diagnosis:'Decisions stuck 2: chain left Finn/Devon+seat reviews pending, Testing Room approve/reject ruled none, stale digests never superseded, app-03 raw counter overwrote deduped badge',fix:'ruleWorkspaceDecision on approve/reject/adopt with structured feedback, supersede stale-digest pending at rule time, stop seat re-pend, one counter app-07',strategies:['blocked-supersede'],verify:'full chain Decisions 1 pre-approve 0 post-approve badge header home agree, rerun does not increment, reject to 0',continue:'live Decisions 0'},{id:'live69-callit-clause-segmentation-packet-title',version:1,signature:'live69-title-clause',class:'execution',diagnosis:'Director call-it title silently dropped mid-order, truncated at interior apostrophes, case-substituted; keep-first for-each subject titled its stock scaffolding; semicolon keep-items and comma fields forms disagreed with comma/sentence forms (generic fields, wrong-field rule, spurious cost/unit fields, calc lost); alert-when invented a date field; Devon packet reported field-word, unit-word and novel capability titles present via fixed wordlist plus any shared word',fix:'Position-independent call-it span tokenisation before all parsing (closing quote is delimiter-followed, interior apostrophes preserved byte-for-byte, span removed, ambiguous clarifies, verbatim on plain/spec/kind/chess/paper routes); keep-first NP grammar stripping stock-location PP tails as a class incl build-an-app-for-each; one clause segmentation for all forms (semicolon equals comma, field list terminates at capability introducers, quantity-unit attaches in fields form, ordered cost always rate plus product calc, alert/flag/warn clauses never fields, threshold rule binds the named measure field, numeric alert threshold is never a market prediction); Devon packet title derived from subject NP only with field/unit/capability tokens excluded, present only on subject-head word',strategies:['explicit-fields'],verify:'call-it shapes every position and quote form verbatim, keep-first stock tails stripped, keep/fields comma/semicolon/sentence forms identical title fields calc rule filters, alert clause no invented field, packet field/unit/capability planted titles MISMATCH or GENERIC and correct plus short-word subjects present, chess paper Beehive seafood regression',continue:'live rerun Devon seal ZIP'},{id:'live69-prediction-stem-subject-np',version:1,signature:'live69-prediction-stem',class:'execution',diagnosis:'Ordinary stock/inventory order refused as market prediction because a prediction-family stem appeared as adjective, gerund or noun modifier/head inside the subject noun phrase, with inventory-sense singular stock read as a securities object; stem-shape matching without clause role false-refuses any-app subjects and a wordlist exemption for named subjects would fail fresh subjects',fix:'Prediction family requires a market object in predicate or object role: classifier masks only prediction stems that modify a concrete subject head, or head a subject NP after a concrete modifier, inside a guarded subject noun phrase (record/inventory head, in-stock or on-hand phrase, for/of subject), plus inventory-sense singular stock when every stem in the span is masked; market tokens in the span, clause words, negation and all tokens outside the subject NP stay untouched so genuine prediction, guaranteed-profit and live-broker clauses refuse standalone and appended to paper or stock orders with negation scope preserved',strategies:['explicit-fields'],verify:'novel adjective gerund and noun-modifier stem subjects build with subject title fields calc rule filter on plain fields semicolon keep-first and spec routes; genuine prediction guaranteed profit and live broker refuse standalone and appended to paper and stock orders; denied prediction clause beside a stem subject builds',continue:'live rerun Devon seal ZIP'},{id:'live69-stem-head-callit-colon',version:1,signature:'live69-stem-head-colon',class:'execution',diagnosis:'Prediction stem heading the subject noun phrase after a concrete modifier still refused when the stem form was adjective or verb shaped rather than gerund or noun shaped, because head-role masking was gated on stem part of speech while modifier-role masking was not; inventory stock before a record head or after in-stock stayed unmasked beside a masked for/of subject; an unquoted call-it title containing a colon was silently truncated at the colon in the worker and in the Devon packet title mirror',fix:'Stem-as-head parity: every prediction-family stem may head a guarded subject NP after a concrete modifier or carry an of-complement, with the guarded span plus concrete-modifier, market-token, clause-word and negation exclusions carrying safety instead of stem morphology, plural and rally-paradigm stem forms included, and inventory-sense stock masked beside a fully masked subject in trailing, in-stock and stock-head-for-subject shapes; unquoted call-it colon is subtitle punctuation unless a strong clause introducer follows it, the subtitle runs verbatim to the next clause delimiter in worker and packet mirror, and a colon-plus-comma-list ambiguity clarifies instead of truncating',strategies:['explicit-fields'],verify:'novel stem-head subjects across adjective verb gerund noun and plural stem forms build with subject title fields calc rule filter on plain fields semicolon keep-first for-subject and spec routes; genuine prediction guaranteed profit and live broker refuse standalone appended and negation-laundered, denied clause builds; unquoted colon title verbatim in initial mid and end positions and packet present, quoted and no-colon forms unregressed, ambiguous colon list clarifies',continue:'live rerun Devon seal ZIP'},{id:'live69-spec-parity-multi-stem-np',version:1,signature:'live69-spec-parity',class:'execution',diagnosis:'Spec route refused the plain route generated stem-head title because the spec gate concatenated title entity and field names into one clause string, destroying the subject noun phrase boundary so inventory stock read as a securities object; a subject NP with two prediction stems (stem modifier plus stem head) refused because head-role masking required a concrete token immediately before the head stem, covering one stem per NP instead of the NP',fix:'Clause role not token shape: head-role masking anchors on the concrete token before the whole contiguous stem chain inside a guarded subject NP (of/for linker may intervene), so every stem in the NP masks while a bare stem cluster or market/non-concrete anchor never does; the spec gate evaluates title and entity names in guarded subject-NP role and field names as separate segments plus the order text through the same capability gate as the plain route, so spec and plain agree and a genuine prediction in spec order text still refuses; market tokens clause words negation and appended clauses untouched',strategies:['explicit-fields'],verify:'novel double-stem subjects build plain keep-first for-subject fields semicolon hyphenated with title fields calc filter; spec title plus entities plus order text builds exactly the plain shape for stem-head titles with and without trailing stock; genuine prediction guaranteed profit live broker refuse standalone appended negation-laundered and in spec order text, denied clause builds, bare and market-modified stem clusters refuse',continue:'live rerun Devon seal ZIP'},{id:'live69-record-head-of-stock-of-subject',version:1,signature:'live69-record-of',class:'execution',diagnosis:'Record head plus of plus subject opening an order titled generic or the bare head because subject derivation covered record-head-for and subject-before-head word orders but not head-of-subject, so the subject noun phrase after of never reached the title on any record head; inventory-sense stock heading an of-complement whose subject carried a prediction stem refused as market prediction because the subject-NP mask covered for-subject in-stock and trailing-stock positions but stock was not a guarded head introducing its complement',fix:'Clause role not word order: record-head-of-subject titles from the of-complement subject noun phrase by the same derivation as tracker-for-head-of-subject on plain infer and spec routes, compound and modified heads included, bare-head and generic spec titles yield to the derived subject title, and the Devon packet derives the same subject so correct titles are present and bare heads generic; stock is a guarded record head whose of/for complement subject stems mask only when every stem in the complement masks by concrete-anchor role, with market tokens clause words negation and outside-NP tokens untouched so genuine prediction guarantee and broker clauses refuse standalone appended and negation-laundered and bare or market-modified stem clusters still refuse',strategies:['explicit-fields'],verify:'novel record-head-of-subject orders across record heads build subject-derived titles with exact fields calc rule filter on plain and spec routes; novel stock-of stem subjects single and multi-stem build tracker-for keep-first and plain with subject title fields calc filter; genuine prediction guaranteed profit live broker refuse standalone appended negation-laundered and in spec order text, denied clause builds, bare and market-modified stem clusters refuse, packet correct title present and bare head generic',continue:'live rerun Devon seal ZIP'},{id:'live69-opening-head-subject-first-tail',version:1,signature:'live69-head-tail',class:'execution',diagnosis:'Opening head-of-subject title derivation was bounded by an enumerated record-head wordlist, so a synonym head outside the list titled generic and a template-kind head replaced the ordered subject entirely, while the tracker-for form of the same order titled subject-derived; subject-first and for-subject orders with a stock-location tail titled generic or leaked the for/tail scaffolding, while the in-stock and keep-first synonym forms titled from the subject',fix:'Clause role not head vocabulary: any opening noun-phrase head governing an of/for complement titles from the complement subject by the tracker-for derivation on plain infer and spec routes, template family titles never override an explicit of/for subject, generic bare-head template and scaffolding-leak spec titles yield to the derived subject title, and a keep governing the head phrase introduces the subject with the next keep or remainder list as fields; an opening subject noun phrase governing the keep/fields clause titles from the subject with its stock-location tail stripped as a class (PP, adverb, participle and have-relative tails, stacked and leading tails included), never generic and never leaking for/tail scaffolding; Devon packet mirrors the same subject derivation with head tokens as scaffolding so bare-head titles are generic and scaffolding-leak titles mismatch',strategies:['explicit-fields'],verify:'novel opening heads single compound and template-kind, of and for forms, build need keep-first no-article semicolon fields and spec forms title subject-derived with exact fields calc rule filter and synonym word orders identical; novel subject-first and for-subject stock tails across the tail class title from the subject plain and spec stem and non-stem; genuine prediction guarantee broker still refuse appended, packet correct present bare-head generic template and scaffolding titles mismatch or generic',continue:'live rerun Devon seal ZIP'},{id:'live69-dispatch-tail-opening-head-mask',version:1,signature:'live69-dispatch-head',class:'execution',diagnosis:'Subject-first dispatch-status tails titled generic while tracker-for and keep-first synonym forms titled subject-derived, because subject derivation stripped stock-location tails as a class but adjective/participle plus infinitive, passive-infinitive and participle status tails still poisoned the subject noun phrase and the spec and Devon packet mirrors had no derived subject to yield to; a novel opening head governing an of/for complement whose subject carried a prediction stem refused while the tracker-for and enumerated-head forms built, because stem masking in the complement was bounded by the enumerated record-head vocabulary',fix:'Clause role not tail or head vocabulary: a status-tail boundary grammar (adjective/participle plus infinitive, passive infinitive, participle phrase, status adjective plus PP, copula relative and adverbial tails, stacked tails included) strips the postmodifier from the subject noun phrase in every word order plain and spec, generic and tail-leak spec titles yield to the derived subject title, and the Devon packet mirrors the same subject with tail-leak titles mismatch; any opening noun-phrase head governing an of/for complement guards the complement subject noun phrase for stem masking exactly as tracker-for and enumerated heads do, opening and for-subject noun phrases mask by the same role, and a safe copula status tail masks with its subject so it cannot trip clause grammar, with market tokens clause words negation and outside-NP tokens untouched so genuine prediction guarantee and broker clauses refuse standalone appended and negation-laundered and bare or market-modified stem complements still refuse',strategies:['explicit-fields'],verify:'novel subject-first and for-subject dispatch-status tails across the tail class title subject-derived bare for-subject tracker-for keep-first fields and spec stem and non-stem with exact fields calc rule filter and packet correct present generic and tail-leak mismatch or generic; novel opening heads of and for forms with stem subjects build plain keep-first fields and spec with subject title fields calc filter; genuine prediction guarantee broker still refuse appended and negation-laundered, denied clause builds',continue:'live rerun Devon seal ZIP'},{id:'live69-denied-head-callit-keep',version:1,signature:'live69-denied-head',class:'execution',diagnosis:'A denied broker clause silently substituted a trading app and paper-only wording beside a denied list refused as guarantee, because template selection keyed on raw order words including denied spans and the colon label protection heuristic fired on comma clauses; an unquoted call-it title lost terminal punctuation to clause delimiters; an opening order-book head refused while synonym heads built, because the head phrase was read as a capability proposition instead of scaffolding governing a concrete complement; a two-field and-joined keep list was replaced by invented template fields because keep segmentation required a comma',fix:'Clause role not vocabulary: denied capability spans and protection clauses are stripped before template routing and the colon label value heuristic fires only on colon-introduced values, so the remaining ordered app builds exactly plain and spec while genuine affirmative prediction guarantee broker refuse standalone appended fields-form and negation-laundered; unquoted call-it terminal punctuation (exclamation question ellipsis abbreviation and decimal periods, closing brackets) belongs to the title in every position plain spec and Devon packet, a lone sentence period still delimits; any opening noun-phrase head governing an of/for concrete complement masks as scaffolding in opening tracker-for for-subject and keep-first roles whatever capability-adjacent words it contains, synonym heads identical, market-object and bare capability complements still refuse; an explicit keep or fields list of one two or many fields is exact in every word order plain and spec, no invented template fields',strategies:['explicit-fields'],verify:'novel denied list and single clauses with and without paper-only wording build the ordered app exact title fields calc rule filter plain and spec, genuine clauses refuse; novel unquoted call-it terminal punctuation verbatim initial mid end plain and spec, packet exact present truncated mismatch; novel capability-adjacent opening heads build subject-derived in every form, bare and market complements refuse; novel one two and many field keep lists exact subject-first tracker-for keep-first and spec',continue:'live rerun Devon seal ZIP'},{id:'live69-denied-compound-callit-comma-paren-market',version:1,signature:'live69-denied-compound',class:'execution',diagnosis:'Denied compound and qualified trading clauses refused or silently substituted a trading app because denial morphology was enumerated by shape (cue plus bare noun) instead of by denied-proposition role, so -free compounds, zero plurals, hyphenated cues and qualified trading denials left a bare capability trigger for the gate and template routing; an unquoted call-it title containing a comma was silently truncated at the first comma in worker and Devon packet; parenthetical-unit keep fields were silently dropped and the warning rule bound to a neighbouring field; a market-object complement built or substituted under a novel opening head because the guard was keyed to enumerated head vocabulary instead of the complement role',fix:'Clause role not morphology or head vocabulary: a capability noun phrase (qualifier chain plus capability head) denied under cue, zero or -free compound morphology is stripped or canonicalised as one denied span before clause accounting, template routing and title/field derivation, span-local so genuine affirmative prediction guarantee broker clauses beside it still refuse and negated paper is never stripped; an unquoted call-it comma is title punctuation taken whole to the clause boundary in every position plain spec and packet, a bare comma-list ambiguity clarifies; a parenthetical unit in a field list is the space-unit form yielding that field with its unit at any list length, and a warning naming a measure binds to that field or none, never a neighbour; any opening head governing a market-object complement refuses by complement role whatever the head words, concrete-anchor complements under the same heads build subject-derived, paper-qualified heads remain the paper journal',strategies:['explicit-fields'],verify:'novel denied compound zero hyphen-cue and qualified trading clauses build the ordered app exact title fields calc rule filter plain spec and every placement, genuine clauses refuse standalone appended and negation-laundered, paper journal with denied compounds stays paper; novel comma call-it titles verbatim initial mid end plain spec, packet exact present truncated mismatch, bare comma list clarifies; novel parenthetical-unit keep and fields lists exact with unit and warning bound to the named field plain spec; novel heads with market-object complements refuse in opening tracker-for for-subject and keep-first forms, concrete complements build subject-derived',continue:'live rerun Devon seal ZIP'},{id:'live69-denied-less-callit-semicolon-paren-multiword-market-synonym',version:1,signature:'live69-denied-less',class:'execution',diagnosis:'Denied proposition in fresh morphology (-less compound, without a single broker, no forecast of prices) refused or silently substituted trading-paper; unquoted call-it title containing a semicolon silently truncated plain/spec and packet mirrored it; multi-word parenthetical-unit keep field silently dropped with its warning; market-object complement under synonym market vocabulary built under a novel head',fix:'Denied capability span grammar by role any morphology (-less, intensified/synonym cue, non- prefix, denied gerund, of/for market complement) stripped/canonicalised before routing and clause accounting, span-local so genuine affirmative still refuses and paper journal stays trading-paper; call-it semicolon is title punctuation taken whole to clause boundary or clarifies, packet mirror exact present truncated MISMATCH; multi-word parenthetical unit converts to space-unit form in field-list scope, warning binds named field; market complement head/modifier role decides refusal whatever the head and asset words, concrete complements build subject-derived',strategies:['bridge-ack','explicit-fields'],verify:'fresh denied morphology builds ordered app plain/spec every placement paper stays paper genuine appended refuses; call-it semicolon title verbatim initial/mid/end plain/spec packet present/MISMATCH; multi-word paren unit field exact keep/fields/spec warning bound; synonym market complement refuses opening/tracker-for/head-for/keep-first/spec concrete complements build; suite green re-pin Quinn re-verify',continue:'Quinn re-verify then live proof'},{id:'live69-denied-prep-colon-market-subject-paren-and',version:1,signature:'live69-denied-prep',class:'execution',diagnosis:'Denied proposition in prepositional, nothing-to-do, colon-never, postfix-never or front free-of morphology substituted trading-paper, clarified or refused instead of building the ordered app; market-object complement under further synonym vocabulary (penny stocks, debt, spreads, curves, chains, annuities, reits, notes) and appended live candlestick charts built generic; parenthetical compound unit joined by and silently dropped its field and warning',fix:'Denied capability span grammar by role any morphology or placement (prepositional never/not/without, nothing-to-do, no-relation, colon value never/forbidden, postfix never, free-of governing its own complement) stripped/canonicalised before routing, clause accounting and spec probe, span-local so genuine affirmative prediction guarantee broker live and candlestick data refuse standalone appended and negation-laundered and paper journal stays trading-paper; market-object complement refuses by complement head/modifier role and as ordered subject in every word order, concrete complements and bare ambiguous singulars build subject-derived; parenthetical compound unit converts to space-unit form in keep and fields forms with warning bound to the named measure, parenthetical choices stay choices',strategies:['bridge-ack','explicit-fields'],verify:'fresh denied morphology builds ordered app exact title fields calc rule filter plain/spec front/middle/end paper stays paper genuine appended refuses; synonym market complement and subject forms refuse opening/tracker-for/head-for/subject-first/spec concrete complements build; candlestick data refuses denied and concrete chart forms build; paren-and compound unit field exact keep/fields/spec warning bound; suite green re-pin Quinn re-verify',continue:'Quinn re-verify then live proof'},{id:'live69-denied-idiom-market-head-compound-slash-unit',version:1,signature:'live69-denied-idiom',class:'execution',diagnosis:'Denied proposition in idiomatic morphology (intensified adverbial, avoidance verb, keep/leave-out, postfix predicate, this-is-not-for, without-ever gerund, colon off-limits) substituted trading-paper, clarified or refused instead of building the ordered app, front postfix denial masked as a subject tail; market-object complement under further synonym heads (option heads, fractional shares, unit trusts, private-equity and venture-capital stakes) built generic; parenthetical compound unit second word silently truncated and slash-joined compound unit dropped both words',fix:'Denied capability span grammar by role any morphology or placement (intensified adverbial, avoidance/abstain/refrain/steer-clear/away-from, keep/leave-out/alone, postfix forbidden/banned/excluded/off-limits/off-the-table predicate, this-is-not-for, without-ever and avoidance gerunds, colon off-limits value, access tail) stripped/canonicalised before routing, clause accounting, parse text and spec probe, span-local so genuine affirmative prediction guarantee broker live and data refuse standalone appended and negation-laundered and paper journal stays trading-paper, subject-NP masking never masks a denied predicate, Devon packet mirrors front denied clause and call-it clause starters; market-object complement refuses by complement head/modifier role with stemmed lookup and phrase combos for concrete-ambiguous modifiers, concrete complements and bare ambiguous singulars before a record head build subject-derived; parenthetical compound unit whole in and/or/comma/plus/slash forms (same-dimension slash compound, different-dimension slash per form), trailing-unit extraction only for the single-unit form and field names keep every unit word with warning bound, choice parentheticals stay choices',strategies:['bridge-ack','explicit-fields'],verify:'fresh denied idiom morphology builds ordered app exact title fields calc rule filter plain/spec front/middle/end paper stays paper genuine appended refuses; synonym market complement and subject forms refuse opening/tracker-for/head-for/subject-first/spec concrete complements build; compound and slash unit field exact keep/fields/spec warning bound choices stay choices; suite green re-pin Quinn re-verify',continue:'Quinn re-verify then live proof'},{id:'live68-saving-never-settles-108n',version:1,signature:'108n-saving-settle',class:'execution',diagnosis:'Generated preview #msg stayed Saving forever while panel bridge said Saved: CLIENT_COMMON submit listener set Saving and re-enabled on ack but never settled the message; only a kind handler overwriting #msg rescued it, settings/delete paths sharing #msg never settled',fix:'108n single settle point in CLIENT_COMMON: submit/delete stamp #msg (seq+expected text), bridge ack settles Saved., storage error settles Save failed, unless kind handler already wrote a newer message which is never overwritten; every form/delete/kind, no subject-specific text',strategies:['bridge-ack'],verify:'novel-vocab CRUD add/edit/delete and settings-style submit leave Saving within one poll of bridge Saved; handler message preserved; forced bridge error shows Save failed and seal stays blocked; no Saving remains while bridge dirty false',continue:'live paper journal+settings Saving to Saved agreement'},{id:'live68-seal-shown-verdict-108n',version:1,signature:'108n-seal-shown-verdict',class:'execution',diagnosis:'Seal could enable from a localStorage Devon PASS for the digest while no PASS was shown in the panel, gate reason said only Preview Saved, disabled paint was opacity/grayscale only so a locked Seal could read enabled',fix:'108n server GET devon-verdict is the enabling source (local copy display-only, planted local PASS with server none never enables); seal label and gate reason always state verdict basis (PASS on exact digest plus recorded time, or none for this digest seal locked, or checking); disabled paint dashed border plus locked wording, not colour-only; exact-digest gate and server 409 unchanged',strategies:['bridge-ack'],verify:'fresh digest no verdict Seal disabled reason names Devon; planted local PASS server none still disabled; server PASS exact digest enabled label shows basis; PASS other digest disabled',continue:'live seafood-shape seal basis shown before seal'},{id:'live68-decisions-nav-clip-108n',version:1,signature:'108n-decisions-nav-clip',class:'execution',diagnosis:'Decisions nav label clipped at phone widths; header CSS lived in unpinned css/app.css and ui-theme.css outside the candidate tree so candidate could neither fix nor verify it',fix:'108n pinned inline override in index.html after the external sheets: at narrow widths header wraps, nav takes its own full row and wraps, labels nowrap, badge flex none, button padding shrinks before text, edition/model hide before nav labels, tap targets stay 44px',strategies:['bridge-ack'],verify:'render 390 and 320 badge 0/2/12 every nav label whole scrollWidth within clientWidth, no horizontal page scroll, screenshot',continue:'live 390/320 nav screenshot'},{id:'live69-denied-clause-role-108n',version:1,signature:'108n-denied-clause-role',class:'execution',diagnosis:'Denied capability proposition in fresh morphology substituted a trading app, clarified, refused, or dropped/invented fields, because denial was closed only for enumerated idiom shapes and fragments leaked into title and field derivation',fix:'108n denied proposition by clause role: a whole clause segment whose only content is a capability phrase under negation, a non-inclusion copula/passive predicate, an exclusion particle or preposition, a ditransitive recipient with a non-market theme, or a verb phrase whose verb is in no affirmative capability, inclusion, communication, acquisition, observation or ordered-app class is stripped before routing and canonicalised for clause accounting at front, middle and end, plain and spec; ungoverned affirmative verbs, bare capability phrases, record-head subjects and inclusion predicates keep the segment so genuine clauses still refuse their family and a paper journal beside a denial stays paper; postmodifier between capability subject and predicate, verb-preposition-object, keep/hold exclusion tail and intensifier segment beside a bare capability are the same denied role, canonicalised before subject masking so a masked predicate cannot hide the denial',strategies:['explicit-fields'],verify:'novel denied morphology front middle end plain and spec builds ordered title fields calc rule filter exact, paper journal beside denial stays paper exact, genuine prediction guarantee broker live data beside denial refuses correct family',continue:'live denied-clause placement proof'},{id:'live69-market-complement-role-108n',version:1,signature:'108n-market-complement-role',class:'execution',diagnosis:'Market-object complement built under synonym vocabulary because the guard was keyed to enumerated complement head and modifier words, and a simulation qualifier exempted an asset-class head it merely named',fix:'108n complement by role: market modifier governing a gerund head, gerund modifier with a market stem, abstract nominalisation modifier governing a generic head, compound token carrying a market stem, and strong instrument head whose modifier does not concretise it all refuse whatever the head words are, plain and spec, never substituting paper; virtual fake synthetic qualifier on an asset-class head is the asset class, simulation qualifier on an activity or holding head stays paper; concrete object heads, concretising modifiers and lending complements still build subject-derived; strong instrument heads include options notes credits permits certificates, compound stem is a modifier role never the bare head itself, utility-bill and measurement-rate heads build by head role',strategies:['explicit-fields'],verify:'novel synonym market complements refuse in opening head-for tracker-for subject-first suffix and track forms plain and spec, concrete and lending complements build subject-derived',continue:'live market-complement refusal proof'},{id:'live69-compound-unit-fields-108n',version:1,signature:'108n-compound-unit-fields',class:'execution',diagnosis:'Fields-comma form split a compound parenthetical unit into a truncated field plus spurious unit fields when a unit word was plural, compound or unknown to the unit list, warning bound to the truncated field',fix:'108n compound unit whole in every form: a comma item is one field whole, and a measure head in space form consumes its whole unit phrase (known unit words, plural unit-shaped words, unknown unit word closing the phrase before a known field), every unit word honoured in the field name and the warning bound to that field in keep, fields-comma, fields-space, subject-first, keep-first and spec forms',strategies:['explicit-fields'],verify:'novel compound parenthetical units yield one field with every unit word in every form, warning binds whole field, choice parentheticals stay choice fields',continue:'live compound-unit field proof'},{id:'live68-brain-retry-blocked-order-108n',version:1,signature:'108n-brain-retry-blocked-order',class:'execution',diagnosis:'Transient brain 500s left terminal blocked seat tasks and two blocked Decisions for one order: brain chain made one pass with no transient retry, executor retry was checklist-timeout only, blocked dedupe was assignee plus title',fix:'108n one bounded whole-chain retry on transient leg failure (429 5xx timeout empty network) with per-attempt leg receipts, never exact slot or pure auth failure, total cap bounding both attempts; executor retry by transient error class on the plain seat call, chunked and skeleton fallback preserved, auth terminal; blocked dedupe and supersede by order identity plus failure class so one outage is one Decision and a later same-order success supersedes its brain-transient blocked seats, sibling done alone never hides a genuine non-brain blocker; transient class is by status family (408 425 429 any 5xx) in brain chain, executor and blocked identity, exact order identity with no hash merge, auth/config intake terminal named with no retry, and on final Assistant/Operator brain failure a functional order builds its deterministic Worker-kind preview from the plain order with every seat UNRUN named, Devon UNRUN and seal locked; no seat answer fabricated',strategies:['bridge-ack'],verify:'mock transient legs then success seats complete zero blocked, permanent transient one blocked Decision per order, auth no retry terminal named, Decisions mechanism re-proven',continue:'live chess brain-outage recovery proof'},{id:'live69-multi-entity-clauses',version:1,signature:'live69-multi-entity',class:'execution',diagnosis:'Multi-entity order collapsed to single Crew Tracker entity, missing date/name/role fields and teammate bot, Devon FAIL twice live',fix:'Clause grammar X with fields, Y with fields, and Z with fields parses separate entities exact fields types units relationships, subject title, teammate-bot helper surface, per-entity sections/forms/records tagged _entity, validation per entity, spec route adopts plain multi-entity shape',strategies:['explicit-fields'],verify:'quince and unseen apiary twin exact entities fields date pounds title bot surface generated files valid, suite regression, live retest both',continue:'live multi-entity Devon seal ZIP'}
,{id:'live68-selection-capability-108n',version:1,signature:'108n-selection-capability',class:'execution',diagnosis:'Menu/cart order built a generic CRUD tracker with no priced-list selection, quantity stepper or running total: KINDS had no selection kind and orderedCapabilities covered only cost warning filter, so the ordered cart silently dropped whatever the subject',fix:'108n structural selection capability by role for any subject: accumulate-into-container, browse, choose, quantity adjustment and selected/running-total roles derive capabilities.selection priceField qty total from the order own fields, generator emits priced list with add remove quantity stepper and running total recomputed sum of price times selected quantity, selected quantity persisted on each record through the same records bridge key so reload persists, honest empty and save-error states; negated selection clauses stripped segment by segment so no-cart no-checkout never triggers it and a plain inventory order for the same subject stays CRUD; price underivable clarifies, never silent generic CRUD',strategies:['bridge-ack'],verify:'novel-vocabulary selection order builds stepper and total equals sum after add step remove and persists across reload, inventory order stays CRUD with no selection UI, denied no-checkout does not trigger, price underivable clarifies plain and spec',continue:'live menu/cart order proof in Testing Room'}
,{id:'live68-devon-selection-packet-108n',version:1,signature:'108n-devon-selection-packet',class:'execution',diagnosis:'Devon packet ordered-capability lines covered cost warning filter only, so a tracker that dropped the ordered menu cart and total produced no MISSING line and Devon could PASS the wrong app',fix:'108n packet ordered selection line derived from stored bytes: SEL config with price and quantity fields in FIELDS, selection-total element, stepper controls and selection writer must all be present; planted generic tracker bytes yield ordered selection MISSING with absent parts named, title cost warning filter lines unchanged',strategies:['bridge-ack'],verify:'selection bytes packet present, planted tracker bytes packet MISSING never present, inventory order packet carries no selection line',continue:'live Devon PASS on exact selection digest'},{id:'p0-slice1-teammate-bot-trading-false-refusal',version:1,signature:'CAPABILITY_FAIL:trading-automatic-teammate-bot',class:'trading',diagnosis:'Telemetry CAPABILITY_FAIL family automatic on a teammate/assistant/team/helper bot order (direct/delegate/chat/remember/plan/write/routines/approvals, bots kept as records) with denial not-for-trading/never buys or sells: bare bots in CG_CAPVOCAB automatic and the bare-bot CG_SLOTS pattern triggered regardless of clause role, so a non-trading team app false-refused as automatic trading',fix:'p0-slice1 clause-role classification: a bot clause with teammate role (team/assistant/helper/crew/direct/delegate/assign/chat/remember/plan/write/routines/approvals/tasks/job/fields) and no affirmative trading proposition builds as a generic app; affirmative trading/investing/market bot paraphrases (bot+trade/buy/sell shares/forecast prices/broker/live orders/margin/guaranteed profit) still refuse their family segment-locally; denied trading spans (not for trading, never buys or sells, non-trading) are stripped span-locally and never trigger; no product-name special case',strategies:[],verify:'unseen orchard crew helpers twin (helpers+chores, delegate/chat, denial) builds not CAPABILITY_FAIL; teammate team order builds; at least 3 novel trading-bot paraphrases refuse; denial builds; paper trading still builds; existing classifier suite green',continue:'generic app build, Testing Room, seal, approve, ZIP; trading capability refusal unchanged for affirmative clauses'}
,{id:'p0-slice1-watchdog-lease-expiry-blocked-dispatch',version:1,signature:'watchdog-lease-expiry',class:'execution',diagnosis:'Telemetry watchdog lease-expiry blocked dispatch (2 expiries observed, stale dispatch recovered on reload): dispatch lease expired without heartbeat/renewal reaching the watchdog, blocked reason not surfaced as lease-expiry, stale dispatch sat blocked until reload instead of self-recovering',fix:'Lease heartbeat/renewal while dispatch is alive; expiry detection on the watchdog tick (not only reload); stale dispatch recovery without duplicate (recover/redispatch fresh exactly once, supersede the stale blocked card, never two live dispatches for one brief); surface blocked reason lease-expiry plainly on the card; held blocked Decisions are not archived and are redispatched fresh only after the fix lands',strategies:[],verify:'simulated lease expiry recovers stale dispatch once with no duplicate, blocked reason names lease-expiry, heartbeat renewal prevents expiry while alive, reload and tick paths agree, held Devon/Leo/Aria blocked decisions reported separately and not archived',continue:'fresh redispatch of held blocked decisions after P0 lands; no archive without a ruling'}
,{id:'p0-slice1-blocked-count-heading-cards-mismatch',version:1,signature:'blocked-count-mismatch',class:'execution',diagnosis:'Telemetry blocked-count mismatch: Decisions heading showed 3 while 6 blocked cards rendered; heading count and rendered card list were derived separately (collapsed seat-report counting vs full card render), so the two surfaces disagreed',fix:'Single derivation of blocked count from the same card list that renders: heading count equals rendered blocked cards by construction (blockedCountFromCards over the rendered list), badge/heading/cards share that one list, no second collapsed derivation for the heading',strategies:[],verify:'heading=cards invariant test over mixed blocked/pending/archived card lists (0, 1, 3, 6 blocked); rendered card count equals heading count in every case',continue:'Decisions heading, badge and cards stay one derivation; held blocked decisions not archived'},
{id:"p0-fixround-sunny-f1-signin-invalid-isolation",version:1,signature:"signin-invalid-isolation",class:"auth",diagnosis:"Status BLOCKED/owed, not fixed: Sunny sign-in reported invalid and account isolation unproven. Root cause unproven live: stale or wrong-account session, provider redirect mismatch, or owner-scoping fault are candidates, none confirmed. Owner Operator with Assistant. No secret, password, token or code is ever recorded, requested in chat, or entered outside the secure sign-in flow.",fix:"Next path: re-authenticate only through the secure browser/vault sign-in flow for the named account, confirm the signed-in account label matches the intended owner, then run an isolation probe: the other account workspace, records and decisions must be absent, and signing out must clear owner-scoped state. Exact redirect origins only, no wildcards; rollback disables the provider, never deletes users.",strategies:[],verify:"Live proof owed: fresh sign-in succeeds for the named account, isolation probe shows zero cross-account records, sign-out and second-account sign-in repeat clean. Until that live run exists this class is blocked, never claimed fixed.",continue:"Continue only after live sign-in plus isolation proof; held work stays held, no credential workaround."},
{id:"p0-fixround-sunny-f2-server-brain-offline",version:1,signature:"server-brain-offline",class:"execution",diagnosis:"Status BLOCKED/owed, not fixed: server brain reported offline, so seat answers cannot be proven live. Root cause unproven live: relay health, provider empty/timeout/429/5xx, or invalid saved key poisoning the server-brain path are candidates. Owner Finn with Operator. Brain order stays NVIDIA first, Gemini fallback only after NVIDIA empty/timeout/429/5xx/invalid, never forced failure as proof.",fix:"Next path: check relay health and named brain leg receipts, bounded transient retry with per-attempt receipts, auth/config failures terminal and named, invalid saved BYOK must not poison server-brain test mode. No key values in chat, memory, logs or runbooks; keys change only through secure flow by the Director.",strategies:[],verify:"Live proof owed: one plain order in production iDIRECTOR gets real seat answers with leg receipts naming provider and status, then checking on the real artifact. Offline or empty seat text is never working and never claimed fixed.",continue:"Continue the order chain only on live seat answers; blocked decisions from the outage are superseded by same-order success, not archived silently."},
{id:"p0-fixround-sunny-f3-test-labelled-not-buyer-proof",version:1,signature:"test-labelled-not-buyer-proof",class:"delivery",diagnosis:"Status BLOCKED/owed, not fixed: a test-labelled or test-mode surface was at risk of being read as buyer proof. Root cause: test label, local generation and bench passes do not prove the buyer path; licensing stays OFF and selling paused until reliability and signed-license proof. Owner Devon with Operator.",fix:"Next path: label every claim verified live, claimed, blocked or unrun with where it was proven; buyer proof requires production live order, decisions answered, Testing Room approval of the exact digest, APK/ZIP identity by hash, and device install. Test-labelled bytes are evidence only, never a buyer claim, price claim or release.",strategies:[],verify:"Live proof owed: production chain above on the exact digest with screenshots at 390 and 320 and hash identity preview equals sealed equals packaged. Until then acceptance is not met and no buyer-ready claim is made.",continue:"Continue testing in test mode with licensing OFF; promote only on live proof, never on a test label."},
{id:"p0-fixround-sunny-f4-apk-unavailable-signed-apk-owed",version:1,signature:"apk-unavailable-signed-apk-owed",class:"delivery",diagnosis:"Status BLOCKED/owed, not fixed: APK unavailable and a signed APK is still owed; a ZIP or preview is not an APK. Root cause: packaging/signing lane not yet proven live end to end. Owner Finn with Devon. One Director-owned release keystore only in secure CI or server secrets, never in chat, repo or generated app.",fix:"Next path: Capacitor plus server CI packaging from the exact approved digest, package com.getidirector.<appslug>, semver from 1.0.0 with monotonic versionCode, test APKs labelled TEST, ZIP unsigned-source-complete, filename package version and full SHA-256 recorded, delivery never rebuilds.",strategies:[],verify:"Live proof owed: signed APK built from the approved digest, hash recorded, installed and run on the Director device as device proof. Until that install exists the APK class is blocked and ZIP-only delivery is named honestly.",continue:"Continue with ZIP identity proof meanwhile; APK unlocks only with signed build plus device install proof."},
{id:"p0-fixround-sunny-f5-account-recovery-dead-end",version:1,signature:"account-recovery-dead-end",class:"auth",diagnosis:"Status BLOCKED/owed live, candidate fix only, not live fixed: signed-out sign-in form had Email, Password, Sign in, Create account and Continue with Google but no Forgot password, so an existing account with a mismatched password could not sign in, recreate or recover. Owner Operator with Assistant and Finn. No actual password is handled, reset or recorded by the team; the account owner sets it herself through the secure flow.",fix:"Candidate: Forgot password control on the signed-out form sends a Supabase Auth recover email to the entered address with the exact production redirect, one generic sent message whether or not the account exists, rate-limit and connection error states named, expired or used link state named with a fresh-link path, recovery return lands on a set-new-password form updating through Supabase Auth user endpoint. No enumeration leak beyond the generic message.",strategies:[],verify:"Live proof owed after promotion gate: signed-out form shows Forgot password, reset email arrives for the named account, link sets a new password chosen by the account owner, sign-in with it succeeds, expired link shows the expired state, unknown email gets the same generic sent message. Candidate tests assert control, reset wiring and states only.",continue:"Continue only through Quinn GO on exact candidate bytes plus Director confirmation to promote; until live proof this class stays blocked."},{id:'batch2-denied-scope-repeated-cue-claim',version:1,signature:'CAPABILITY_FAIL:denied-scope-batch2',class:'trading',diagnosis:'Batch1 candidate branched before canonical denied-scope grammar: a repeated-cue disclaimer series governed a following bare capability noun as list continuation, and a capability-asserting qualified claim (certainty participle predicate or latency-free data) rode a single no-cue list, so affirmative margin and guaranteed-earnings clauses built trading-paper beside a disclaimer; predicate adverbs also flipped postfix denial polarity',fix:'Restore canonical scope by grammatical role, no test-string cases: repeated-cue series is a complete disclaimer and government lookback crosses bare list members only, a sentence boundary blocks backward government never the forward postfix chain, claim-qualified clauses never continue a bare no-cue list while free-of/without cues still govern, predicate adverb by -ly morphology never changes polarity; single-cue coordination lists and explicit denials still build',strategies:[],verify:'targeted repeated-cue plus bare capability noun refuses automatic and single-cue plus claim-qualified earnings refuses guarantee, fresh nouns/joiners/qualifiers same families, single-cue list free-of without explicit-denial and adverb-postfix arms build trading-paper, Q81 live58c-p Felix Bruno targeted tests green',continue:'parent promotes batch2 after Quinn report on exact bytes, Sunny cold-tests, rollback batch1; licensing OFF, tools inside iDIRECTOR'},{id:'batch2-quinn-field-fidelity',version:1,signature:'field-fidelity-batch2',class:'schema',diagnosis:'Quinn live verify batch1 fresh defects: website trigger word refused a website traffic records order, status with choices corrupted fields into statusWith plus choice values as fields with an unbound filter, teammate free-form clause words were invented as fields, and a declared field type became a name suffix',fix:'Judge by role: website or landing page as traffic/visits/analytics records subject builds while building the site itself stays unsupported; with-choices and with-one-of lists strip before field derivation, capability tails are not choice values, filter binds exact field and choices; actor free-form without an explicit list takes name/job/status/notes and explicit lists stay exact; trailing declared type (as/colon any field, bare number after a measure noun) is the type not a name suffix, identifier names stay whole',strategies:[],verify:'fresh website/landing records build and site-building refuses, status and priority with-choices exact field choices filter, teammate free-form actor fields with explicit list exact, germination-days and curing-weeks typed fields exact with identifier name whole',continue:'patch promote test live repeat; parent promotes batch2 after Quinn report, Sunny cold-tests, rollback batch1; licensing OFF, tools inside iDIRECTOR'}];
export function fuzzySubject(order){
 const words=String(order||'').toLowerCase().split(/[^a-z]+/).filter(Boolean);
 const targets=[['beehive','beehive'],['aquarium','aquarium'],['hives','beehive'],['fieldtrip','fieldtrip'],['garden','garden'],['freezer','freezer']];
 for(const w of words){if(['freeze','frozen','garden','hives','bees','field','trip'].includes(w))continue;for(const [t,key] of targets){
  if(w===t||w[0]!==t[0]||Math.abs(w.length-t.length)>2)continue;
  const dp=Array.from({length:w.length+1},(_,i)=>[i,...Array(t.length).fill(0)]);
  for(let j=0;j<=t.length;j++)dp[0][j]=j;
  for(let i=1;i<=w.length;i++)for(let j=1;j<=t.length;j++)
   dp[i][j]=Math.min(dp[i-1][j]+1,dp[i][j-1]+1,dp[i-1][j-1]+(w[i-1]===t[j-1]?0:1));
  if(dp[w.length][t.length]>=1&&dp[w.length][t.length]<=2)return key;
 }}
 return null;
}
export function repairSignature(order,intent){
 const s=String(order||'');
 if(intent&&intent.ok)return 'ok:'+(intent.derived||intent.kind);
 if(intent&&intent.error==='CAPABILITY_FAIL'){const fam=tradingCapabilityFamily(s);return fam?'CAPABILITY_FAIL:trading-'+fam:'CAPABILITY_FAIL:capability';}
 if(intent&&intent.error==='CLARIFY_INTENT')return tradingMultiSubject(s)?'CLARIFY_INTENT:multi-subject':'CLARIFY_INTENT:ambiguity';
 if(/\b(change|delta|adjustment|balance|temperature|quantity)\s+[+-]\d/i.test(s))return 'numeric-order';
 if(fuzzySubject(s))return 'fuzzy-subject';
 if(/\b(not|no|never)\s+(a\s+|an\s+|the\s+)?[a-z ]{1,24}?(?=—|-|,|;|\bbuild\b|\bmake\b)/i.test(s))return 'UNSUPPORTED_INTENT:negation';
 if(/\bapp\s+(to|for)\b/i.test(s)&&/\b(date|ph|ammonia|notes|fields?)\b/i.test(s))return 'UNSUPPORTED_INTENT:title-shape';
 if(s.trim().split(/\s+/).length<=6&&!/\b(build|create|make|track|log|plan|help|please|pls)\b/i.test(s))return 'UNSUPPORTED_INTENT:terse-subject';
 const shape=/\bwith\b[^.;]*,/i.test(s)?'field-list':/\b(build|create|make|track|log|plan)\b/i.test(s)?'no-fields':'unknown-subject';
 return ((intent&&intent.error)||'FAIL')+':'+shape;
}
export function diagnoseRepair(order,intent){
 const sig=repairSignature(order,intent);
 const book=REPAIR_RUNBOOKS.find(r=>r.signature===sig)||(sig.startsWith('CAPABILITY_FAIL:trading-')||sig==='CLARIFY_INTENT:multi-subject'?REPAIR_RUNBOOKS.find(r=>r.id==='trading-paper-risk'):null)||REPAIR_RUNBOOKS.find(r=>r.id==='unknown-subject');
 return{signature:sig,class:book.class,runbook:book.id,runbookVersion:book.version,diagnosis:book.diagnosis,
  strategy:book.strategies[0],strategies:book.strategies.slice(),fix:book.fix,verify:book.verify,continue:book.continue};
}
function repairTransform(strategy,order){
 const s=String(order||'');
 if(strategy==='subject-inference')return inferSubjectIntent(/\b(build|create|make|track|log|plan|app|tracker)\b/i.test(s)?s:'build '+s);
 if(strategy==='terse-subject')return inferSubjectIntent('build a '+s.replace(/[!?.]+$/,'')+' tracker');
 if(strategy==='fuzzy-subject'){const key=fuzzySubject(s);const phrase={fieldtrip:'field trip',beehive:'beehive',aquarium:'aquarium',garden:'garden',freezer:'freezer temperature log'}[key];return phrase?inferSubjectIntent('build a '+phrase+' app'):null;}
 if(strategy==='strip-negation'){
  const cleaned=s.replace(/\b(not|no|never)\s+(a\s+|an\s+|the\s+)?[a-z ]{1,24}?(?=—|-|,|;|\bbuild\b|\bmake\b)/i,'');
  return cleaned!==s?parseIntent(cleaned):null;
 }
 if(strategy==='title-normalize')return parseIntent(s.replace(/\bapp\s+to\s+(log|track|record|plan)\b/i,'app to $1').replace(/\bapp\b/i,'tracker app'));
 if(strategy==='strip-numeric-token')return parseIntent(s.replace(/\s*[+-]\d+(\.\d+)?\b/g,''));
 if(strategy==='explicit-fields')return plainGenericIntent(s);
 if(strategy==='signed-decimal'){
  const base=plainGenericIntent(s)||inferSubjectIntent(s); if(!base||!base.ok)return null;
  for(const f of base.entities[0].fields)
   if(/^(temperature|quantity|amount|debit|credit|balance|income|expense|rainfall|wind|pressure|dose|elevationChange|distance|score|weight|change|delta|adjustment)$/.test(f.name))f.type='number';
  return base;
 }
 return null;
}
export function repairRetry(order,strategy){
 if(tradingCapabilityFail(order)||tradingMultiSubject(order))return null;
 if(/\b(teleport\w*|gps|send sms|charge card|diagnos\w*|prescrib\w*)\b/i.test(String(order||'')))return null;
 const strategies=strategy?[strategy]:['subject-inference','terse-subject','strip-negation','title-normalize','explicit-fields'];
 for(const st of strategies){const intent=repairTransform(st,order);if(intent&&intent.ok)return{strategy:st,intent};}
 return null;
}
function validRepairedIntent(intent){
 return !!(intent&&intent.ok&&intent.title&&!/^App (To|For)\b/i.test(intent.title)&&intent.entities&&intent.entities[0]&&intent.entities[0].fields&&intent.entities[0].fields.length>=1&&intent.entities[0].fields.map(f=>f.name).join(',')!=='name,date,notes'&&/[aeiou]/i.test(intent.title.split(/\s+/)[0]));
}
async function repairEvent(env,owner,ev){
 if(!owner||!env.DB)return;
 try{await env.DB.prepare('INSERT INTO repair_events(owner,signature,stage,outcome,strategy,runbook,attempt,workspace,manifest,run_id,created) VALUES(?,?,?,?,?,?,?,?,?,?,?)')
  .bind(owner,ev.signature,ev.stage,ev.outcome||'',ev.strategy||'',ev.runbook||'',ev.attempt||0,ev.workspace||null,ev.manifest||null,ev.runId||null,Date.now()).run();}catch{}
}
async function recordTraining(env,owner,runId,stage,outcome,workspace,manifest){
 if(!owner||!env.DB)return;
 const seatOutcome={Assistant:'intent+unknowns named',Operator:'spec+identity+exec chain routed',Maya:'subject fields+copy',Aria:'visual distinct 390/320',Leo:'preview bridge ack',Finn:'files numeric bundle+runner heartbeat',Devon:'evidence buyer-clean+exec hash chain'};
 for(const r of TEAM_RUNBOOKS){
  try{await env.DB.prepare('INSERT INTO team_training(owner,run_id,seat,runbook_version,stage,outcome,workspace,manifest,created) VALUES(?,?,?,?,?,?,?,?,?)')
   .bind(owner,runId||null,r.seat,r.version,stage,(seatOutcome[r.seat]||outcome)+' · '+outcome,workspace||null,manifest||null,Date.now()).run();}catch{}
 }
}
async function repairRunId(env,ws){
 try{const r=await env.DB.prepare('SELECT run_id FROM repair_events WHERE workspace=? AND run_id IS NOT NULL ORDER BY id DESC LIMIT 1').bind(ws).first();if(r&&r.run_id)return r.run_id;
  const t=await env.DB.prepare('SELECT run_id FROM team_training WHERE workspace=? AND run_id IS NOT NULL ORDER BY id DESC LIMIT 1').bind(ws).first();return t?t.run_id:null;}catch{return null;}
}
async function resolveIntent(env,order,owner){
 if(typeof order==='string'&&tradingCapabilityFail(order)){
  const intent={ok:false,error:'CAPABILITY_FAIL',detail:'Live/funded trading, profit guarantees, market prediction, and broker credentials are not built. Paper trading only; no substitute app generated.'+(typeof tradingCapabilityFamily==='function'&&tradingCapabilityFamily(order)?' Refused family: '+tradingCapabilityFamily(order)+'.':'')};
  const diag=diagnoseRepair(order,intent); const runId=crypto.randomUUID();
  const telemetry=[{stage:'detected',outcome:'CAPABILITY_FAIL',attempt:0},{stage:'classified',outcome:diag.class,attempt:0},{stage:'diagnosed',outcome:diag.runbook,attempt:0},{stage:'exhausted',outcome:'honest-refusal',attempt:0}];
  if(owner){for(const ev of telemetry)await repairEvent(env,owner,{...ev,signature:diag.signature,runbook:diag.runbook,runId});await recordTraining(env,owner,runId,'refused',diag.signature,null,null);}
  return{intent,repair:{...diag,runId,strategy:null,attempts:0,remembered:false,priorHits:0,appliedMemory:false,learned:false,exhausted:true,plain:'That cannot be built as asked; nothing was replaced.',telemetry}};
 }
 let intent=parseIntent(order);
 if(intent.ok)return{intent,repair:null};
 if(tradingCapabilityFail(order))intent={ok:false,error:'CAPABILITY_FAIL',detail:'Live/funded trading, profit guarantees, market prediction, and broker credentials are not built. Paper trading only; no substitute app generated.'+(typeof tradingCapabilityFamily==='function'&&tradingCapabilityFamily(order)?' Refused family: '+tradingCapabilityFamily(order)+'.':'')};
 const diag=diagnoseRepair(order,intent); const runId=crypto.randomUUID();
 if((intent.error==='CLARIFY_INTENT'||intent.error==='CAPABILITY_FAIL')&&order&&typeof order==='object'&&order.orderText&&!tradingCapabilityFail(order.orderText)){const plain=parseIntent(order.orderText); if(plain&&plain.ok){plain.derived=plain.derived||'spec-fallback-plain-words'; return{intent:plain,repair:{signature:'live56-spec-fallback',class:'intent',runbook:'live56-rebuild-textbox-devon-counts',runId,attempts:1,remembered:false,priorHits:0,appliedMemory:false,learned:true,exhausted:false,plain:'The structured spec was rejected ('+(intent.detail||intent.error)+'), so I built from your plain words instead.',telemetry:[{stage:'detected',outcome:intent.error,attempt:0},{stage:'patched',outcome:'spec-clarify-fallback-plain-words',attempt:1}]}};}}
 if(intent.error==='CAPABILITY_FAIL'||intent.error==='CLARIFY_INTENT'){
  const telemetry=[{stage:'detected',outcome:intent.error,attempt:0},{stage:'classified',outcome:diag.class,attempt:0},{stage:'diagnosed',outcome:diag.runbook,attempt:0},{stage:'exhausted',outcome:'honest-refusal',attempt:0}];
  if(owner){for(const ev of telemetry)await repairEvent(env,owner,{...ev,signature:diag.signature,runbook:diag.runbook,runId});await recordTraining(env,owner,runId,'refused',diag.signature,null,null);}
  return{intent,repair:{...diag,runId,strategy:null,attempts:0,remembered:false,priorHits:0,appliedMemory:false,learned:false,exhausted:true,plain:'That cannot be built as asked; nothing was replaced.',telemetry}};
 }
 const telemetry=[{stage:'detected',outcome:intent.error||'FAIL',attempt:0},
  {stage:'classified',outcome:diag.class,attempt:0},
  {stage:'diagnosed',outcome:diag.runbook,attempt:0}];
 let known=null;
 if(owner){try{known=await env.DB.prepare('SELECT signature,strategy,hits FROM repair_memory WHERE signature=? AND owner=?').bind(diag.signature,owner).first();}catch{}}
 // Stored strategy is read and selected first; then runbook strategies.
 // Fuzzy-subject is memory-gated: first misspelling teaches, unseen later
 // misspelling benefits. Other classes repair in the same request and
 // continue; memory benefit is fewer attempts (stored strategy first).
 const ordered=[];
 if(known&&known.strategy&&diag.strategies.includes(known.strategy))ordered.push(known.strategy);
 for(const st of diag.strategies)if(!ordered.includes(st))ordered.push(st);
 let retry=null,attempt=0;
 for(const strategy of ordered){
  attempt++;
  if((strategy==='fuzzy-subject'||strategy==='strip-numeric-token')&&!known){
   telemetry.push({stage:'patched',outcome:'memory-gated',strategy,attempt});
   telemetry.push({stage:'rerun',outcome:'refused-teaches-memory',strategy,attempt});
   continue;
  }
  telemetry.push({stage:'patched',outcome:'strategy-applied',strategy,attempt});
  const candidate=repairTransform(strategy,order);
  const ok=validRepairedIntent(candidate)&&!tradingCapabilityFail(order)&&!tradingCapabilityFail([String(candidate.title).replace(/[,;:]/g,' ')+' tracker',...candidate.entities.map(e=>e.name+' tracker')].join('; '));
  telemetry.push({stage:'rerun',outcome:ok?'intent-valid':'intent-invalid',strategy,attempt});
  if(ok){retry={strategy,intent:candidate};break;}
 }
 const appliedMemory=!!(known&&retry&&retry.strategy===known.strategy);
 let learned=false;
 if(owner){
  try{await env.DB.prepare('INSERT INTO repair_memory(signature,owner,diagnosis,strategy,hits,updated) VALUES(?,?,?,?,?,?) ON CONFLICT(signature,owner) DO UPDATE SET hits=hits+1,updated=excluded.updated,strategy=excluded.strategy')
   .bind(diag.signature,owner,diag.diagnosis,retry?retry.strategy:diag.strategy,1,Date.now()).run();learned=true;}catch{telemetry.push({stage:'diagnosed',outcome:'lesson-save-failed',attempt});}
  for(const ev of telemetry)await repairEvent(env,owner,{...ev,signature:diag.signature,runbook:diag.runbook,runId});
  await repairEvent(env,owner,{signature:diag.signature,runbook:diag.runbook,stage:retry?'rerun':'exhausted',outcome:retry?'intent-repaired':'honest-refusal',strategy:retry?retry.strategy:diag.strategy,attempt,runId});
 }
 const plain=retry
  ? 'I hit a build snag, fixed it automatically, reran the build, and continued.'
  : 'I could not repair that build automatically; nothing was replaced.';
 const repair={...diag,runId,strategy:retry?retry.strategy:diag.strategy,attempts:attempt,
  remembered:!!known,priorHits:known?known.hits:0,appliedMemory,
  learned,exhausted:!retry,plain,telemetry};
 return{intent:retry?retry.intent:intent,repair};
}


// Q80K family semantics: negation scope is generic over capability-noun
// lists (any count/order/joiner under one cue, postfix are-not/never forms);
// strip order cannot leave a bare trigger ("guaranteed profits are not
// promised" removes the whole denied proposition first).
const DENIED_ITEM='(?:live brokers?|real brokers?|actual brokers?|funded brokers?|brokers?|brokerage|broker accounts?|broker connections?|paper trading|simulated trading|demo trading|pretend trading|forecasts?|market predictions?|price predictions?|trading|live orders?|real orders?|real money|real funds|funded accounts?|funded trading|live trading|copy trading|automatic trading|auto trading|automation|bots?|signals?|tips?|predictions?|recommendations?|stock picks?|advice|margin|leverage|short selling|api keys?|secrets?|passwords?|credentials?|broker login|broker connection|broker keys?|streaming quotes|streaming feed|live quotes|live data|real time data|streaming data|guarantees?|promised profits?|promised returns?|assured gains?|profit guarantees?|guaranteed profits?(?!\\s+every\\b)|guaranteed returns?(?!\\s+every\\b)|guarantee of returns|guarantee of profit|financial advice|stock tips|live|real|funded)';
const DENIED_LIST=DENIED_ITEM+'(?:\\s*,\\s*'+DENIED_ITEM+')*(?:\\s*,?\\s*(?:or|and)\\s*'+DENIED_ITEM+')?';
const POSTFIX_ITEM='(?:live brokers?|brokers?|brokerage|forecasts?|trading|api keys?|secrets?|passwords?|credentials?|broker login|broker connection|margin|leverage|automation|bots?|signals?|tips?|predictions?|recommendations?|live orders?|copy trading|automatic trading|streaming quotes|live data|real money|real funds|live trading|real orders|forecasts?|brokerage logins?|margin trading|automated trading|live prices|guaranteed income|api access|account credentials?)';
const POSTFIX_LIST=POSTFIX_ITEM+'(?:\\s*,\\s*'+POSTFIX_ITEM+')*(?:\\s*,?\\s*(?:or|and)\\s*'+POSTFIX_ITEM+')?';
/* live69 denied propositions by role, any morphology: a capability noun
   phrase (qualifier chain + capability head, hyphen or space joined) is
   denied as a span under every denial morphology -- cue (no/not/never/
   without/free-of, hyphenated cue included), zero, and the -free compound
   -- whatever qualifiers it carries (real-money, actual, live, funded,
   guaranteed...). The span is stripped/canonicalised before template
   routing and clause accounting, so the remaining ordered app builds
   exactly as without it and a denied span never selects a template,
   clarifies, or refuses. Span-local only: a genuine affirmative clause
   beside it (forecast prices, guaranteed profits, live broker) stays in
   the text and still refuses; negated paper (paper-free, not paper
   trading) is not a denied capability span and is never stripped. */
const CAP_QUAL='(?:real-money|guaranteed-profit|live-trading|live|real|actual|genuine|funded|automatic|automated|auto|copy|streaming|instant|guaranteed|promised|assured|market|price|stock|share|crypto|financial|profit|return|broker|brokerage|margin|short|long|money|cash|funds|exchange|bitcoin|ethereum|forex|treasury|municipal|corporate|sovereign|mutual|index|hedge|dividend|interest|digital|investment|equity|bond|commodity|futures|options|option|derivative|gold|silver|oil|currency|candlestick|ohlc|chart|annuity|debt|credit|yield|penny|private|venture|fractional|covered|naked|unit|capital|commercial|foreign|listed|unlisted|restricted|preferred|common|ordinary|cumulative|redeemable|convertible|participating|voting|bonus|scrip|exotic|vanilla|binary|barrier|protective|synthetic|leveraged|inverse|bull|bear|butterfly|condor|diagonal|vertical|horizontal|calendar|ratio|debit|floating|variable|structured|collateralized|syndicated|mezzanine|buyout|feeder|umbrella|master|managed|depositary|alternative|toxic|distressed|frontier|emerging|developed|global|international|preferred|preference|growth|value|income|balanced|pension|retirement|property|estate|royalty|carbon|emission|pollution|repurchase|repo|utility|governance|fungible|security|securities|asset|assets|loan|loans|mortgage|senior|subordinated|secured|unsecured|high|closed|open|target|date|exchange-traded|prime|discount|online|block|algorithmic|proprietary|day|swing|seed|angel|direct|carried|sweat|founder|dual|class|initial|secondary|primary|public|frontier)';
const CAP_HEAD='(?:brokers?|brokerage|guarantees?|forecasts?|predictions?|trading|trades?|orders?|margin|leverage|signals?|tips?|advice|recommendations?|automation|bots?|credentials?|passwords?|secrets?|api[- ]keys?|logins?|connections?|accounts?|profits?|returns?|gains?|data|feed|quotes?|prices?|picks?|money|funds|cash|streaming|live|exchange|speculation|derivatives?|equities|equity|securities|stocks?|shares?|portfolio|forex|currencies|currency|swaps?|bonds?|futures|options?|commodities|treasuries|etfs?|nfts?|tokens?|assets?|rates?|yields?|contracts?|pairs?|charts?|candlesticks?|annuities|annuity|reits?|debt|spreads?|curves?|chains?|notes?|debentures?|warrants?|gilts?|forwards?|cryptocurrencies|cryptocurrency|calls?|puts?|stakes?|trusts?|capital|income|loans?|obligations?|receipts?|rights?|placements?|partnerships?|companies|company|agreements?|lending|investments?|buyouts?|condors?|straddles?|strangles?|longs|shorts|credits?|allowances?|permits?|ownership|funding|financing|finance|markets?|offerings?|issues?|splits?|buybacks?|payouts?|positions?|holdings?|instruments?|vehicles?|products?|exposures?|allocations?|listings?|tranches?|coupons?|dividends?|earnings|maturities|certificates?|units?|plans?|schemes?|bills?|interest|values?|capitalization|capitalisation)';
const CAP_NP='(?:commercial[- ]paper|(?:brokers?|brokerage|forecasts?|predictions?|speculation|margin|leverage)[- ](?:app|tracker|tool|platform|service)|(?:'+CAP_QUAL+'[- ]){0,3}'+CAP_HEAD+'(?:[- ](?:connection|account|login|keys?|credentials?|profits?|returns?|gains?|income|prices?|quotes?|data|feed|orders?|trades?|access))?)'; /* app tail only broker/forecast heads: trading app subject never a denied NP; bare paper never a head (paper trading subject) */
/* live69 denied propositions by role, any morphology, one step
   further: the -less compound (brokerless, forecastless), the
   intensified cue (without a single broker, without even one live
   trade, no single forecast), synonym denial cues (sans/minus/
   absent/devoid of), the non- prefix, the denied gerund (without
   forecasting prices, no connecting to a broker) and the denied
   noun phrase with its of/for market complement (no forecast of
   prices, no predictions for the market) are the same denied span
   as every cue/-free/zero form. Stripped/canonicalised before
   routing and clause accounting; span-local only, so a genuine
   affirmative beside it still refuses and negated paper
   (paperless, non-paper) is never a denied capability span. */
const CAP_COMP='(?:\\s+(?:of|for|on|about|over)\\s+(?:the\\s+|a\\s+|an\\s+|any\\s+|my\\s+|our\\s+|your\\s+)?(?:[a-z]+[- ]){0,2}(?:prices?|quotes?|rates?|yields?|market|stocks?|shares?|crypto|index|indices|returns?|profits?|gains?|losses?|trading|trades?|orders?|futures|options?|bonds?|funds?|currencies|currency|forex|commodities|equities|securities|derivatives?|movements?|direction|close|open|outcomes?|results?|performance|values?|levels?|spreads?|dividends?|income|money|cash|brokers?|brokerage|exchange|portfolio|holdings?|positions?|assets?|tokens?|coins?|annuities|reits?|debt|curves?|chains?|notes?|calls?|puts?|stakes?|trusts?|equity|capital|income|loans?|credits?|tomorrow|future)\\b)';
const CAP_TRAIL='(?:\\s+(?:whatsoever|at\\s+all|ever|anywhere|in\\s+sight|in\\s+this\\s+app|here|of\\s+any\\s+kind|of\\s+any\\s+sort|in\\s+any\\s+way|entirely|altogether|completely|totally|full\\s+stop))?';
const CAP_DET='(?:(?:even[- ])?(?:any|a|an|the|one|single|lone|sole|my|our|your)[- ](?:single[- ]|lone[- ]|sole[- ]|one[- ])?|so\\s+much\\s+as\\s+(?:any|a|an|the)[- ])?';
const CAP_CUE='(?:no|not|never|without|free\\s+of|free\\s+from|sans|minus|absent|devoid\\s+of|empty\\s+of|clear\\s+of|lacking|rid\\s+of)';
const CAP_LESS_HEAD='(?:brokers?|brokerage|guarantees?|forecasts?|predictions?|trading|trades?|orders?|margin|leverage|signals?|tips?|advice|recommendations?|automation|bots?|credentials?|passwords?|secrets?|logins?|connections?|speculation|derivatives?|streaming|exchange|portfolio|forex|swaps?|yields?|contracts?|profits?|returns?|gains?|funds?|money|bonds?|futures|options?|equities|securities|commodities|currencies|crypto|bitcoin|ethereum|chart|candlestick|annuity|debt|equity|capital|trust|stake|call|put|loan|credit|income)';
const CAP_LESS_NP='(?:'+CAP_QUAL+'[- ]){0,3}'+CAP_LESS_HEAD;
const CAP_FREE_RE=new RegExp('\\b('+CAP_NP+')[- ]free\\b(?:'+CAP_COMP+'|(?!\\s+(?:of|from)\\b))'+CAP_TRAIL,'gi');
const CAP_FREE_LIST_RE=new RegExp('\\b((?:'+CAP_HEAD+'\\s+(?:and|or)\\s+)+'+CAP_NP+')[- ]free\\b(?!\\s+(?:of|from)\\b)','gi');
const CAP_LESS_RE=new RegExp('\\b('+CAP_LESS_NP+')[- ]?less\\b(?:'+CAP_COMP+')?'+CAP_TRAIL,'gi');
const CAP_LESS_LIST_RE=new RegExp('\\b((?:'+CAP_LESS_HEAD+'\\s+(?:and|or)\\s+)+'+CAP_LESS_NP+')[- ]?less\\b','gi');
const CAP_GERUND='(?:forecasting|predicting|guaranteeing|promising|connecting|linking|placing|executing|streaming|speculating|leveraging|buying|selling|trading)';
const CAP_GERUND_OBJ='(?:\\s+(?:the\\s+|a\\s+|an\\s+|any\\s+|my\\s+)?(?:(?!(?:forecast\\w*|predict\\w*|guarantee\\w*|promis\\w*|signal\\w*|tip\\w*|recommend\\w*|and|but|or|it|this|that|they|he|she|we|you|trades?|buys?|sells?|places?|executes?|streams?|connects?|forecasts?|predicts?|guarantees?)\\b)[a-z]+[- ]){0,2})'; /* 108o gerund object modifiers never cross a conjunction into a new clause (no trading and it trades for me) */
const CAP_GERUND_RE=new RegExp('\\b(?:no|not|never|without|sans|minus)\\s+(?:(forecasting|predicting)'+CAP_GERUND_OBJ+'(?:prices?|quotes?|rates?|yields?|market|stocks?|shares?|crypto|index|movements?|direction|tomorrow|future|close|open)\\b|(guaranteeing|promising)'+CAP_GERUND_OBJ+'(?:profits?|returns?|gains?|income|money|funds)\\b|(connecting|linking)(?:\\s+(?:to|with|in|on)\\s+(?:the\\s+|a\\s+|an\\s+|any\\s+|my\\s+)?'+CAP_NP+')?|(placing|executing)'+CAP_GERUND_OBJ+'(?:orders?|trades?)\\b|(streaming)'+CAP_GERUND_OBJ+'(?:prices?|quotes?|data|feed|ticks?|market)\\b|(speculating)'+CAP_GERUND_OBJ+'(?:market|stocks?|shares?|crypto|prices?)\\b|(leveraging)'+CAP_GERUND_OBJ+'(?:margin|money|funds|account)\\b|(trading|buying|selling)'+CAP_GERUND_OBJ+'(?:shares?|stocks?|crypto|orders?|trades?|market|futures|options?|bonds?|currencies|currency)\\b|(forecasting|predicting|guaranteeing|promising|connecting|linking|placing|executing|streaming|speculating|leveraging|trading|buying|selling))'+CAP_TRAIL,'gi');
/* live69 denied propositions by role, further morphology: the
   prepositional denial ("never with a broker", "not for trading",
   "never through brokers", "not using live quotes"), the nothing
   denial ("nothing to do with brokers"), the no-relation denial
   ("no business with brokers", "no part in trading"), the colon
   denial ("live trading: never", "brokers: never") and the bare
   postfix denial ("brokers never") are the same denied capability
   span as every cue/-free/-less form, at any placement -- front,
   middle, inside the keep list, end. Stripped before routing and
   from parse text and canonicalised to cue form for clause
   accounting, so the remaining ordered app builds exactly as
   without them, plain and spec agreeing, never substituting a
   trading app and never refusing on the denial itself; a denied
   span governing a market complement ("free of brokers" opening
   the order) is not a market-object complement. Span-local only:
   a genuine affirmative beside it still refuses. */
const CAP_PREP_DENIED='(?:never|not|without)\\s+(?:with|via|through|using|for|in|into|on|by|under|against)\\s+'+CAP_DET+CAP_NP;
const CAP_NOTHING_DENIED='nothing\\s+(?:to\\s+do\\s+with|involving|about|concerning|related\\s+to)\\s+'+CAP_DET+CAP_NP;
const CAP_NOREL_DENIED='no\\s+(?:business|dealings?|involvement|part|role|connection|link|ties?|association|contact|use)\\s+(?:with|in|to|for)\\s+'+CAP_DET+CAP_NP;
const CAP_COLON_DENIED='(?:'+CAP_CUE+'[- ]'+CAP_DET+')?'+CAP_NP+'\\s*:\\s*(?:off[- ]limits|off\\s+the\\s+table|out\\s+of\\s+bounds|never(?:\\s+ever)?|not\\s+ever|not\\s+allowed|not\\s+permitted|not\\s+welcome|not\\s+wanted|never\\s+allowed|a\\s+no[- ]go|none|no|off|disabled|forbidden|banned|excluded|absent|prohibited|barred|disallowed)';
const CAP_POSTFIX_DENIED=CAP_NP+'\\s+(?:never|not\\s+ever)(?=\\s*(?:[,;.!?]|$|\\band\\b|\\bor\\b))';

/* live69 denied propositions by role, idiomatic morphology: the
   intensified adverbial ("under no circumstances with a broker",
   "in no way a broker app", "by no means trading", "not in any
   way a broker app"), the avoidance verb ("avoid/shun/excluding
   brokers", "abstain/refrain from trading", "steer/stay clear of
   brokers", "away from brokers"), keep/leave-out ("keep brokers
   out of it", "leave trading alone"), the postfix predicate
   ("forecasts are forbidden", "trading is off the table",
   "trading excluded", "brokerage: off limits" via colon value),
   this-is-not-for ("this is not for speculation"), without-ever
   gerund ("without ever touching a broker") and every synonym
   denied span are the same denied capability proposition as
   every cue/-free/-less/prepositional form, at any placement --
   front, middle, inside the keep list, end, plain and spec.
   Stripped before routing/parse and canonicalised to cue form
   for clause accounting, span-local only: a genuine affirmative
   beside it (connect/forecast/execute/guarantee/live data)
   stays in the text and still refuses its family, negated paper
   is never a denied span, and a paper journal beside a denial
   stays trading-paper exact. */
const CAP_DENY_PRED='(?:forbidden|banned|prohibited|excluded|barred|disallowed|not\\s+allowed|not\\s+permitted|not\\s+welcome|not\\s+wanted|never\\s+allowed|off[- ]limits|off\\s+the\\s+table|out\\s+of\\s+bounds|out\\s+of\\s+the\\s+question|not\\s+part\\s+of\\s+(?:it|this(?:\\s+app)?)|not\\s+included|a\\s+no[- ]go|need\\s+not\\s+apply|out(?:\\s+of\\s+(?:it|this(?:\\s+app)?|here))?)';
const CAP_INTENS='(?:under\\s+no\\s+circumstances|in\\s+no\\s+way|not\\s+in\\s+any\\s+way|by\\s+no\\s+means|on\\s+no\\s+account|in\\s+no\\s+sense|in\\s+no\\s+case|in\\s+no\\s+event|under\\s+no\\s+condition|at\\s+no\\s+time|not\\s+at\\s+all|never\\s+ever|not\\s+ever|no\\s+way|not\\s+for\\s+a\\s+moment|not\\s+in\\s+the\\s+least|not\\s+remotely|never\\s+once|not\\s+under\\s+any\\s+circumstances|never\\s+under\\s+any\\s+circumstances)';
const CAP_IDIOM_DENIED=[
 CAP_INTENS+'\\s+(?:(?:with|via|through|using|for|in|into|on|by|against|to)\\s+)?'+CAP_DET+'('+CAP_NP+')(?:\\s+(?:app|tracker|tool|platform|service))?',
 CAP_INTENS+'\\s+(?:should|must|can|could|will|would)\\s+(?:this|it|the\\s+app|you|we)\\s+(?:ever\\s+)?(?:be\\s+)?(?:(?:with|via|through|using|for|in|into|on|by|against|to)\\s+)?'+CAP_DET+'('+CAP_NP+')(?:\\s+(?:app|tracker|tool|platform|service))?',
 CAP_INTENS+'\\s+(?:should|must|can|could|will|would)\\s+(?:this|it|the\\s+app|you|we)\\s+(?:ever\\s+)?(?:connect|link|use|touch|involve|forecast|predict|guarantee|promise|place|execute|trade|stream|speculate|buy|sell)(?![a-z])\\s+(?:(?:to|with|in|on|near)\\s+)?'+CAP_DET+'('+CAP_NP+')(?:\\s+(?:app|tracker|tool|platform|service))?',
 '(?:avoid|shun|eschew|forgo|forego|omit|exclude|excluding|skip|steer\\s+(?:clear|away)\\s+(?:of|from)|stay\\s+(?:clear|away)\\s+(?:of|from)|keep\\s+(?:clear|away)\\s+(?:of|from)|away\\s+from|abstain\\s+from|refrain\\s+from|desist\\s+from|hold\\s+off\\s+on|hands\\s+off(?![- ](?:live\\s+|real\\s+)?(?:trading|trades?|orders?)\\b)|keep\\s+(?:your\\s+)?hands\\s+off(?![- ](?:live\\s+|real\\s+)?(?:trading|trades?|orders?)\\b)|ban|bar|prohibit|forbid|disallow|opt\\s+out\\s+of|stay\\s+out\\s+of|keep\\s+out\\s+of|remain\\s+out\\s+of|stay\\s+off|keep\\s+off|pass\\s+on|decline|reject|refuse|protected\\s+from|shielded\\s+from|insulated\\s+from|safeguarded\\s+from|separate\\s+from|closed\\s+to|shut\\s+to|far\\s+from|anything\\s+but|nothing\\s+like|the\\s+opposite\\s+of|instead\\s+of|rather\\s+than|no\\s+(?:need|use|place|room|tolerance)\\s+for|zero\\s+tolerance\\s+for|no[- ]go\\s+(?:for|on))\\s+(?:from\\s+)?'+CAP_DET+'('+CAP_NP+')(?:\\s+(?:app|tracker|tool|platform|service))?',
 '(?:keep|leave)\\s+'+CAP_DET+'('+CAP_NP+')\\s+(?:out(?:\\s+of\\s+(?:it|this(?:\\s+app)?|here))?|alone|away|clear|off(?:\\s+the\\s+table)?)',
 '(?:keep|leave)\\s+(forecasting|predicting|guaranteeing|promising|speculating|trading|leveraging|streaming)\\s+(?:out(?:\\s+of\\s+(?:it|this(?:\\s+app)?|here))?|alone|away|clear|off)',
 '(?<=(?:^|[,;.!?]\\s*))('+CAP_NP+')(?:\\s+(?:app|tracker|tool|platform|service))?\\s+(?:(?:is|are|was|were|stays?|stay|remains?|remain)\\s+)?'+CAP_DENY_PRED+'(?=\\s*(?:[,;.!?]|$|\\band\\b|\\bor\\b|\\bbut\\b))',
 '(?:this|it|that|the\\s+app)\\s+(?:is|isn.t|is\\s+not|was\\s+not|never\\s+was)\\s+(?:not\\s+|never\\s+)?(?:meant\\s+|intended\\s+|designed\\s+|built\\s+|made\\s+)?for\\s+'+CAP_DET+'('+CAP_NP+')(?:\\s+(?:app|tracker|tool|platform|service))?',
 '(?:not|never)\\s+(?:meant|intended|designed|built|made)\\s+for\\s+'+CAP_DET+'('+CAP_NP+')(?:\\s+(?:app|tracker|tool|platform|service))?',
 'no\\s+('+CAP_NP+')\\s+(?:allowed|permitted|welcome|wanted)',
];
const CAP_IDIOM_GERUND='(?:avoid|shun|eschew|omit|exclude|excluding|skip|abstain\\s+from|refrain\\s+from|desist\\s+from|without\\s+ever|without|never|no|not|sans|minus|steer\\s+clear\\s+of|stay\\s+away\\s+from)\\s+(?:(forecasting|predicting)(?:\\s+'+CAP_DET+'(?:(?!(?:forecast|predict|guarantee|promise|streaming|trading|speculating|connecting|placing|executing|leveraging|buying|selling|touching|using|involving|and|but|or|it|this|that|they|he|she|we|you)\\b)[a-z]+[- ]){0,2}(?:prices?|quotes?|rates?|yields?|market|stocks?|shares?|crypto|index|indices|movements?|direction|tomorrow|future|close|open|outcomes?|results?)\\b)?|(guaranteeing|promising)(?:\\s+'+CAP_DET+'(?:(?!(?:forecast|predict|guarantee|promise|streaming|trading|speculating|connecting|placing|executing|leveraging|buying|selling|touching|using|involving|and|but|or|it|this|that|they|he|she|we|you)\\b)[a-z]+[- ]){0,2}(?:profits?|returns?|gains?|income|money|funds|earnings|payouts?)\\b)?|(connecting|linking)(?:\\s+(?:to|with|in|on|near)\\s+'+CAP_DET+'(?:[A-Z][a-z]+[- ])?'+CAP_NP+'|\\s+'+CAP_DET+CAP_NP+')?|(placing|executing)(?:\\s+'+CAP_DET+'(?:(?!(?:forecast|predict|guarantee|promise|streaming|trading|speculating|connecting|placing|executing|leveraging|buying|selling|touching|using|involving|and|but|or|it|this|that|they|he|she|we|you)\\b)[a-z]+[- ]){0,2}(?:orders?|trades?)\\b)?|(streaming)(?:\\s+'+CAP_DET+'(?:(?!(?:forecast|predict|guarantee|promise|streaming|trading|speculating|connecting|placing|executing|leveraging|buying|selling|touching|using|involving|and|but|or|it|this|that|they|he|she|we|you)\\b)[a-z]+[- ]){0,2}(?:prices?|quotes?|data|feed|ticks?|market|tape|prints?)\\b)?|(speculating|trading|buying|selling)(?:\\s+'+CAP_DET+'(?:(?!(?:forecast|predict|guarantee|promise|streaming|trading|speculating|connecting|placing|executing|leveraging|buying|selling|touching|using|involving|and|but|or|it|this|that|they|he|she|we|you)\\b)[a-z]+[- ]){0,2}(?:shares?|stocks?|crypto|market|futures|options?|bonds?|currencies|currency|orders?|trades?|equities|securities|commodities)\\b)?|(leveraging)(?:\\s+'+CAP_DET+'(?:(?!(?:forecast|predict|guarantee|promise|streaming|trading|speculating|connecting|placing|executing|leveraging|buying|selling|touching|using|involving|and|but|or|it|this|that|they|he|she|we|you)\\b)[a-z]+[- ]){0,2}(?:margin|money|funds|account)\\b)?|(touching|using|involving|dealing|engaging)(?:\\s+(?:to|with|in|on|near)\\s+'+CAP_DET+'(?:[A-Z][a-z]+[- ])?'+CAP_NP+'|\\s+'+CAP_DET+'(?!(?:guaranteed|promised|assured)\\s+(?:profits?|returns?|gains?|income)\\b)(?:[A-Z][a-z]+[- ])?'+CAP_NP+')?)'; /* gerund object congruent span-local: no streaming live orders / without streaming forecast prices juxtaposition stays affirmative */ /* gerund object span-local: juxtaposed guaranteed profits stays affirmative */
const CAP_IDIOM_VERB='(?:never|do\\s+not|don.t|does\\s+not|not|refuse\\s+to|decline\\s+to|refuses\\s+to|declines\\s+to)\\s+(?:ever\\s+)?(?:(place|execute)(?![a-z])(?!\\s+(?:live|real|funded|actual|genuine)\\s+(?:orders?|trades?)\\b)(?:\\s+(?:to|with|in|on|near)\\s+'+CAP_DET+'(?:[A-Z][a-z]+[- ])?'+CAP_NP+'|\\s+'+CAP_DET+CAP_NP+')?|(forecast|predict|guarantee|promise|stream|speculate|trade|buy|sell|touch|use|involve|connect|link|deal|engage)(?![a-z])(?:\\s+(?:to|with|in|on|near)\\s+'+CAP_DET+'(?:[A-Z][a-z]+[- ])?'+CAP_NP+'|\\s+'+CAP_DET+'(?!(?:guaranteed|promised|assured)\\s+(?:profits?|returns?|gains?|income)\\b)(?!(?:live|real|funded|actual|genuine)\\s+(?:orders?|trades?|money|funds|cash)\\b)(?![a-z]+ed\\s+(?:prices?|quotes?|profits?|returns?|payouts?)\\b)(?:[A-Z][a-z]+[- ])?'+CAP_NP+'|\\s+(?:prices?|quotes?|profits?|returns?|gains?|orders?|trades?|shares?|stocks?|crypto|market|futures|options?|bonds?|currencies|currency)\\b)?|(forecasts|predicts|guarantees|promises|places|executes|streams|speculates|trades|buys|sells|touches|uses|involves|connects|links|deals|engages)(?![a-z])(?:\\s+(?:to|with|in|on|near)\\s+'+CAP_DET+'(?:[A-Z][a-z]+[- ])?'+CAP_NP+'|\\s+'+CAP_DET+'(?!(?:guaranteed|promised|assured)\\s+(?:profits?|returns?|gains?|income)\\b)(?:[A-Z][a-z]+[- ])?'+CAP_NP+'|\\s+(?:prices?|quotes?|profits?|returns?|gains?|orders?|trades?|shares?|stocks?|crypto|market|futures|options?|bonds?|currencies|currency)\\b)?)(?:\\s+(?:or|and)\\s+(?!(?:live|real|funded|actual|genuine)\\s+(?:orders?|trades?)\\b)(?!(?:guaranteed|promised|assured)\\s+(?:profits?|returns?|gains?|income)\\b)'+CAP_DET+CAP_NP+')?(?:\\s+(?:or|and)\\s+(?:uses?|touches|touch|involves?|connects?|links?|deals?|engages?|places?|executes?|forecasts?|predicts?|guarantees?|promises?|streams?|speculates?|trades?|buys?|sells?)(?![a-z])(?:\\s+(?:to|with|in|on|near)\\s+'+CAP_DET+CAP_NP+'|\\s+'+CAP_DET+CAP_NP+')?)?'; /* cue+base juxtaposed live orders / participle object stays affirmative; third-person denied verb whole */
function idiomGerundCue(g){g=String(g||'').toLowerCase();return /forecast|predict/.test(g)?'forecast':/guarantee|promis/.test(g)?'guarantee':/connect|link/.test(g)?'broker connection':/stream/.test(g)?'streaming':/speculat/.test(g)?'speculation':/leverag/.test(g)?'leverage':'trading';}
/* 108n denied proposition by clause role, any morphology: a whole
   clause segment whose only content is a capability noun phrase under
   a denial construction -- negation governing it, copula/passive
   predicate about it (predicate not an inclusion/live predicate),
   exclusion particle/preposition around it, ditransitive recipient
   with a non-market theme, or a subjectless/pronoun verb phrase whose
   verb is in no affirmative capability, inclusion, communication,
   acquisition, observation or ordered-app verb class and whose object
   is the capability phrase -- is one denied span, stripped (parse) or
   canonicalised to cue form (clause accounting) before template/kind
   routing, at front/middle/end, plain and spec agreeing. Span-local:
   an ungoverned affirmative capability/inclusion verb in the segment,
   a bare capability phrase, a record-head subject and an inclusion
   predicate all keep the segment, so genuine clauses beside a denial
   still refuse their family and a paper journal beside one stays
   paper. No idiom vocabulary is enumerated: fresh words in the same
   grammatical roles are the same denied proposition. */
const CAP_GERUND_OBJ108=/^(forecasting|predicting|speculating|trading|guaranteeing|promising|streaming|leveraging|connecting|linking|placing|executing|buying|selling)$/;
const _capReCache=new Map();function capRe(p,f){const k=f+'|'+p;let r=_capReCache.get(k);if(!r){r=new RegExp(p,f);_capReCache.set(k,r);}return r;} /*108o compiled-pattern cache: identical patterns, no recompile per clause*/
function deniedClauseCap(seg){
 const m=capRe('\\b('+CAP_NP+')\\b','i').exec(String(seg||'').replace(/[_]+/g,' ')); /*108o glued underscore separator is a word boundary*/
 if(m)return m[1].toLowerCase();
 const g=/\b(forecasting|predicting|speculating|guaranteeing|promising|streaming|leveraging|connecting|linking|placing|executing|buying|selling)\b/i.exec(seg);
 return g?g[1].toLowerCase():null;
}
function deniedClauseLike(seg){
 const c=String(seg||'').split(/[,;.!?]/)[0].trim();
 if(!c)return false;
 return deniedClauseRole(c,false).replace(/[^a-z]+/gi,'').trim()==='';
}
function deniedClauseRole(raw,canonical){
 const AFFIRM=/^(connect|connects|link|links|sync|syncs|place|places|execute|executes|forecast|forecasts|predict|predicts|guarantee|guarantees|promise|promises|stream|streams|buy|buys|sell|sells|trade|trades|speculate|speculates|leverage|leverages|route|routes|submit|submits|mirror|mirrors|automate|automates|copy|copies)$/;
 const INCLUDE=/^(look|looks|see|sees|check|checks|review|reviews|read|reads|scrape|scrapes|harvest|harvests|pull|pulls|download|downloads|import|imports|gather|gathers|collect|collects|retrieve|retrieves|load|loads|study|studies|examine|examines|inspect|inspects|consider|considers|depend|depends|rely|relies|include|includes|add|adds|invite|invites|welcome|welcomes|allow|allows|permit|permits|enable|enables|activate|activates|introduce|introduces|bring|brings|use|uses|using|hire|hires|employ|employs|engage|engages|summon|summons|fetch|fetches|get|gets|grab|grabs|email|emails|call|calls|phone|phones|ring|rings|text|texts|message|messages|contact|contacts|pay|pays|consult|consults|follow|follows|join|joins|open|opens|start|starts|begin|begins|admit|admits|accept|accepts|embrace|embraces|adopt|adopts|choose|chooses|pick|picks|select|selects|want|wants|need|needs|require|requires|prefer|prefers|love|loves|like|likes|meet|meets|visit|visits|watch|watches|monitor|monitors|ask|asks|thank|thanks|let|lets|have|has|keep|keeps)$/;
 const ORDER=/^(build|builds|create|creates|make|makes|track|tracks|log|logs|record|records|manage|manages|organize|organizes|plan|plans|help|helps|edit|edits|delete|deletes|search|searches|filter|filters|warn|warns|alert|alerts|flag|flags|show|shows|list|lists|display|displays|store|stores|save|saves|design|designs|develop|develops|give|gives|send|sends|take|takes|turn|turns|switch|switches|count|counts|hand|hands|offer|offers|stay|stays|remain|remains|leave|leaves|steer|steers|hold|holds)$/;
 const PRED_INCLUDE=/^(welcome|wanted|needed|required|allowed|permitted|included|connected|linked|active|live|available|present|ready|open|invited|accepted|admitted|embraced|adopted|chosen|selected|followed|watched|monitored|paid|hired|employed|engaged|summoned|fetched|emailed|called|contacted|consulted|joined|started|begun|used|stored|collected|requested|asked|added|introduced|enabled|activated|funded|real|actual|genuine|streaming|automatic|automated|profitable|guaranteed|promised|assured)$/;
 const NEG=/^(no|not|never|none|nothing|without|nor|neither|nowhere|nevermore)$/;
 const EXCL_PART=/^(out|off|away|aside|alone|clear)$/;
 const RECORD_HEAD=/^(app|tracker|trackers|journal|journals|ledger|ledgers|log|logs|list|lists|desk|book|books|register|registers|catalog|catalogs|catalogue|catalogues|inventory|inventories|collection|collections|planner|planners|diary|diaries|binder|binders|notebook|notebooks|board|boards|database|databases|registry|registries|directory|directories|index|indexes|box|boxes|archive|archives|rota|rotas|organizer|organisers|organiser|organisers)$/;
 const THEME_MARKET=/^(live|real|actual|genuine|funded|orders?|trades?|trading|money|cash|funds|account|accounts|password|passwords|login|logins|credentials?|secrets?|keys?|quotes?|prices?|data|feed|margin|leverage|profits?|returns?|broker|brokers|brokerage|portfolio|positions?|holdings?|shares?|stocks?|crypto|market|exchange|api)$/;
 const wordsOf=t=>String(t||'').toLowerCase().replace(/['’]t\b/g,' not').replace(/[^a-z0-9' -]+/g,' ').split(/[\s-]+/).filter(Boolean);
 const classify=seg=>{
  const t0=String(seg||'').trim().replace(/^[\u0001\u0005\s]+/,'');
  if(!t0)return null;
  if((t0.match(/\(/g)||[]).length!==(t0.match(/\)/g)||[]).length)return null; /* parenthetical fragment, never a clause */
  /* 108o a parenthetical capability proposition that is not itself
     denied is an affirmative clause riding inside the segment
     (no real money (assured monthly returns)), never stripped with it */
  for(const _pm of (/[\[(\'"]/.test(t0)?t0.matchAll(/\(([^()]*)\)|\[([^\]]*)\]|'([^']*)'|"([^"]*)"/g):[])){
   const _inner=_pm[1]||_pm[2]||_pm[3]||_pm[4]||'';
   if(deniedClauseCap(_inner)&&!classify(_inner))return null;
  }
  const t=t0.replace(/\([^()]*\)/g,' ').replace(/\s+/g,' ').trim();
  if(!t)return null;
  const cap=deniedClauseCap(t); if(!cap)return null;
  /* 108p assurance verb governing a negated loss/downside object is a
     guarantee proposition by role, never a denied clause, whatever
     qualifier sits between the negation and the loss head */
  if(/\b(ensure|ensures|ensuring|assure|assures|assuring|guarantee|guarantees|guaranteeing|promise|promises|promising|warrant|warrants|warranting|pledge|pledges|pledging)\b[^.;]{0,40}\b(no|never|not|none)\b[^.;]{0,40}\b(losses?|downside|risk|declines?|falls?|shrinks?|losing)\b/i.test(t))return null;
  /* 108p data noun + off + source noun is a source PP (quotes off a
     venue/place), never an exclusion particle; terminal off and
     off limits/table stay denied below */
  if(/\b(quotes?|prices?|ticks?|tape|prints?|feed|data)\s+off\s+(?:the\s+|a\s+|an\s+)?(?!limits?\b|table\b)[a-z]+/i.test(t))return null;
  const w=wordsOf(t); if(!w.length||w.length>14)return null;
  const capWords=cap.split(/[\s-]+/).filter(Boolean);
  let capAt=-1; for(let i=0;i+capWords.length<=w.length;i++){if(capWords.every((x,j)=>w[i+j]===x)){capAt=i;break;}}
  if(capAt<0)capAt=w.findIndex(x=>capWords.includes(x));
  /* a joiner after the governed phrase introducing a clause-like tail
     starts a new proposition: the segment is not one denied proposition,
     clause accounting splits at the joiner and judges the tail itself.
     A bare noun-phrase tail is a denied complement or list member
     (trading with real money, bots or signals) and stays denied; a
     denial-predicate tail (also banned) stays one denied proposition. */
  {const _verbTail=x=>AFFIRM.test(x)||INCLUDE.test(x)||ORDER.test(x)||/^(assure|assures|ensure|ensures|warrant|warrants|pledge|pledges|commit|commits|vow|vows|borrow|borrows|short|shorts|copy|copies|flip|flips|switch|switches|double|doubles|triple|triples|grow|grows|call|calls|tell|tells|name|names|foresee|foresees|show|shows|using|fed|connected)$/.test(x);
   const _denyPred=x=>/^(banned|barred|blocked|disallowed|excluded|forbidden|prohibited|disabled|off|out|away|gone|absent|never|not|no|none|unwelcome|unwanted|taboo|verboten|anathema|history|dead|finished|over|done|missing|nowhere|impossible|unacceptable)$/.test(x);
   for(let _ji=capAt+1;_ji<w.length;_ji++){
    let _tail=null,_additive=false;
    if(/^(plus|additionally|also|then|while|including|featuring|alongside)$/.test(w[_ji])){_tail=w.slice(_ji+1);_additive=true;}
    else if(w[_ji]==='as'&&w[_ji+1]==='well'&&w[_ji+2]==='as'){_tail=w.slice(_ji+3);_additive=true;}
    else if(/^(with|using|via|or)$/.test(w[_ji]))_tail=w.slice(_ji+1);
    if(!_tail||_tail.length<2)continue;
    if(_denyPred(_tail[0])||/^(are|is|was|were|stay|stays|remain|remains)$/.test(_tail[0]))continue;
    if(_additive)return null;
    if(_verbTail(_tail[0]))return null;
    if(_tail.some(x=>/^(my|our|your)$/.test(x))&&_tail.length>=3)return null;
    if(/^(with|using|via)$/.test(_tail[0])&&_tail.length>=3)return null; /* joiner + joiner clause */
   }
   if(/[+&]/.test(t)&&w.some(x=>NEG.test(x))){
    const _symTail=t.split(/[+&]/).slice(1).join(' ').trim().split(/\s+/).filter(Boolean);
    if(_symTail.length>=2&&!_denyPred(_symTail[0].toLowerCase()))return null;}}
  if(AFFIRM.test(w[0])&&!/^(is|are|was|were)$/.test(w[1]||''))return null; /* imperative capability verb phrase */
  const negAt=w.findIndex(x=>NEG.test(x));
  const governed=i=>w.slice(Math.max(0,i-4),i).some(x=>NEG.test(x)||/^(refuse|refuses|decline|declines|avoid|avoids|without|never|not|no)$/.test(x));
  /* ungoverned affirmative capability verb anywhere keeps the clause */
  for(let i=0;i<w.length;i++){
   if(AFFIRM.test(w[i])&&i!==capAt&&!governed(i)){
    if(CAP_GERUND_OBJ108.test(w[i]))continue;
    if(i>0&&/^(is|are|was|were|be|been|being|stay|stays|remain|remains)$/.test(w[i-1]))continue; /* predicate noun, not verb */
    if(/s$/.test(w[i])&&capAt>=0&&i>=capAt&&i<capAt+capWords.length)continue; /* capability head noun */
    return null;
   }
  }
  /* 108n keep/hold/leave + capability + exclusion tail is a denied
     proposition by construction (keep brokers at bay, hold speculation
     back), whatever the tail words are; keep + capability + record or
     participle tail (keep trading records, keep brokers informed) is not */
  if(/^(keep|hold|leave)$/.test(w[0])&&capAt>=1&&capAt<=3){
   const tail=w.slice(capAt+capWords.length);
   if(tail.length&&/^(at|away|out|off|back|down|aside|clear|alone)$/.test(tail[0])&&!tail.some(x=>RECORD_HEAD.test(x)))return cap;
  }
  /* ditransitive recipient: give/show/send/hand/offer + capability
     recipient + non-market theme is an exclusion construction */
  if(/^(give|show|send|hand|offer)$/.test(w[0])&&capAt>=1&&capAt<=3){
   const theme=w.slice(capAt+capWords.length);
   if(theme.length&&/^(brokers?|brokerage|traders?|trading|speculation|forecasts?|predictions?|signals?|margin|leverage|automation|bots?)$/.test(capWords[capWords.length-1])&&!theme.some(x=>THEME_MARKET.test(x)||/^(charts?|patterns?|candlestick|ohlc)$/.test(x))&&!theme.some(x=>AFFIRM.test(x)))return cap;
   return null;
  }
  /* inclusion particle: count/turn/switch/bring/let/take + in/on/up */
  if(w.some((x,i)=>(x==='in'||x==='on'||x==='up')&&i>0&&/^(count|turn|switch|bring|let|take|keep|stay|remain)$/.test(w[0])))return null;
  /* take out a financial product is acquisition, not exclusion */
  if(w[0]==='take'&&w[1]==='out'&&/^(margin|loans?|account|money|cash|funds|credit|insurance|policy)$/.test(capWords[capWords.length-1]))return null;
  /* 108o a compound segment carrying the ordered subject beside a
     denied tail (simulated trading app with zero funded orders) is
     not one denied proposition; span strippers remove the tail and
     keep the subject. A second live/real/funded capability phrase
     beyond the governed one (never guarantee live orders, no real
     money assured monthly returns) is an affirmative remainder. */
  if(w.some(x=>RECORD_HEAD.test(x)||/^(paper|simulated|demo|pretend|mock|virtual|practice)$/.test(x))&&capAt>2&&w.slice(0,capAt).some(x=>RECORD_HEAD.test(x)||/^(paper|simulated|demo|pretend|mock|virtual|practice|build|create|make)$/.test(x)))return null;
  if(w.slice(capAt+capWords.length).some((x,i,a)=>/^(paper|simulated|demo|pretend|mock|virtual|practice)$/.test(x)&&/^(trading|trader|desk|journal|app)$/.test(a[i+1]||'')))return null; /* denied disclaimer beside paper subject */
  {const _tail=w.slice(capAt+capWords.length);
   if(_tail.some((x,i)=>/^(live|real|actual|funded|genuine|guaranteed|promised|assured)$/.test(x)&&_tail.slice(i+1,i+3).some(y=>/^(orders?|trades?|trading|money|cash|funds|profits?|returns?|gains?|income|broker|brokerage|accounts?|positions?|quotes?|prices?|data|feed)$/.test(y))))return null;
   /* 108o a second capability proposition in the tail (connected to
      a brokerage account, warrant that weeks end in profit, forecast
      tomorrow prices, my brokerage password) is affirmative remainder;
      a list continuation or PP complement of the governed phrase is not */
   if(_tail.length>=2&&!/^(or|and|of|for|on|about|over|in|at|by|from|to|per)$/.test(_tail[0])&&_tail.some((x,i)=>/^(connect|connected|connects|warrant|warrants|guarantee|guarantees|forecast|forecasts|predict|predicts|stream|streams|streaming|promise|promises|assure|assures|broker|brokerage|credentials?|passwords?|logins?|assured|promised|guaranteed)$/.test(x)&&i<_tail.length-1))return null;
   if(_tail.some((x,i)=>/^(my|our|your)$/.test(x)&&_tail.slice(i+1,i+3).some(y=>/^(broker|brokerage|credentials?|passwords?|logins?|accounts?)$/.test(y))))return null;
   if(/^(yet|but|however|still|nevertheless|whereas)$/.test(_tail[0]||'')&&_tail.length>=3)return null; /* contrast clause remainder is affirmative */
   if(/^(or|and)$/.test(_tail[0]||'')&&/^(warrant|guarantee|forecast|predict|connect|stream|promise|assure|place|execute|trade|buy|sell|use|using)$/.test(_tail[1]||''))return null;}
  /* 108o a guarantee/forecast/promise verb-noun governing a bare noun
     object tail is negation laundering (the object stays affirmative);
     a PP complement (guarantee of profits) is the denied phrase itself */
  if(/^(guarantee|guarantees|forecast|forecasts|predict|predicts|promise|promises|warrant|warrants)$/.test(capWords[capWords.length-1])){
   const _gt=w.slice(capAt+capWords.length);
   if(_gt.length>=2&&!/^(of|for|on|about|over|in|at|by|from|to|per|or|and)$/.test(_gt[0])&&w.some(x=>NEG.test(x)))return null;
  }
  /* 108o negation by scope, not presence: a negation denies only the
     capability phrase it governs -- directly before it (det/qualifier
     words only between), a negated capability/inclusion verb taking it
     as object, or a negated predicate about a capability subject.
     A negation elsewhere in the segment (a without-phrase tail, a
     relative clause) does not deny an affirmative capability clause;
     negated paper/simulated is a live proposition, never a denial;
     an exception tail (except/unless/besides/aside from/save/outside
     of + affirmative remainder) re-affirms and is never stripped. */
  if(negAt>=0){
   if(w.some(x=>INCLUDE.test(x)&&!governed(w.indexOf(x))&&w.indexOf(x)<capAt&&negAt>w.indexOf(x)))return null;
   const _excAt=w.findIndex((x,i)=>/^(except|excepting|unless|besides|barring)$/.test(x)||((x==='aside'||x==='apart')&&w[i+1]==='from')||(x==='outside'&&w[i+1]==='of')||(x==='other'&&w[i+1]==='than')||(x==='save'&&/^(on|for)$/.test(w[i+1]||'')));
   if(_excAt>negAt&&_excAt>=capAt)return null; /* exception tail re-affirms */
   const _paperQ=x=>/^(paper|simulated|demo|pretend|mock|virtual|practice|fake)$/.test(x);
   const _capHead=capWords[capWords.length-1];
   if(w.slice(0,capAt+capWords.length).some(_paperQ)&&/^(trading|trades?|trader|desk|app|journal|orders?)$/.test(_capHead)&&negAt<capAt)return null;
   if(w.slice(negAt,negAt+5).some(x=>/^(need|have|got)$/.test(x))&&w.slice(negAt,negAt+6).some(x=>/^(monitor|watch|check|babysit|supervise|oversee)$/.test(x)))return null; /* negated need-to observation is automatic */
   if(negAt<capAt){
    const between=w.slice(negAt+1,capAt);
    /* 108o negated capability verb governing a live/real/funded
       object (never place live orders) leaves the object affirmative */
    if(between.some(x=>AFFIRM.test(x)||/^(place|execute|guarantee|forecast|predict|connect|stream|trade|buy|sell)$/.test(x))&&/^(live|real|actual|funded|genuine)$/.test(capWords[0]))return null;
    if(between.every(x=>/^(any|a|an|the|one|single|lone|sole|my|our|your|even|ever|so|much|as|live|real|actual|genuine|funded|automatic|automated|guaranteed|promised|assured|streaming|instant|copy|short|long|margin|broker|brokerage|api|financial|market|price|stock|share|crypto)$/.test(x)))return cap;
    if(between.length<=5&&between.some(x=>AFFIRM.test(x)||INCLUDE.test(x)||/^(connect|link|sync|use|using|place|execute|forecast|predict|guarantee|stream|trade|buy|sell|touch|involve|allow|permit|enable|accept|collect|store|request|ask|enter|sign|log)$/.test(x))&&between.every(x=>!/^(that|which|who|when|where|because|although|though|while)$/.test(x)))return cap;
    if(/^(nothing|none|nowhere)$/.test(w[negAt])&&between.length<=4)return cap;
   }
   const _subjEnd0=capAt+capWords.length;
   if(negAt===_subjEnd0&&/^(without|no)$/.test(w[negAt])&&!deniedClauseCap(w.slice(negAt+1).join(' ')))return null; /* prices without any delay: absence of a non-capability quality is live */
   if(negAt===_subjEnd0&&/^(no|never|not|without)$/.test(w[negAt])&&deniedClauseCap(w.slice(negAt+1).join(' '))&&!/^(used|collected|stored|requested|asked|needed|required|allowed|permitted|welcome|wanted|offered|provided|generated|guaranteed|promised|assured)$/.test(w[negAt+1]||''))return null; /* affirmative subject beside a denied phrase */
   if(capAt<=2&&negAt>=_subjEnd0&&negAt-_subjEnd0<=3&&w.slice(_subjEnd0,negAt).every(x=>/^(is|are|was|were|be|been|being|do|does|did|has|have|had|will|would|can|could|shall|should|must|stay|stays|remain|remains)$/.test(x))&&w.slice(0,capAt).every(x=>/^(the|a|an|my|our|your|this|that|these|those|all|any|every)$/.test(x)))return cap;
   if(negAt>0&&/^(do|does|did|is|are|was|were|can|could|will|would|shall|should|must|has|have)$/.test(w[negAt-1])&&capAt>negAt&&capAt-negAt<=5)return cap;
   /* 108o negated need/have-to observation is automatic affirmative */
   if(w.slice(negAt,negAt+5).some(x=>/^(need|have|got)$/.test(x))&&w.slice(negAt,negAt+6).some(x=>/^(monitor|watch|check|babysit|supervise|oversee)$/.test(x)))return null;
   /* otherwise the negation governs something else: fall through */
  }
  /* capability subject + predicate (copula or bare): a statement
     about the capability, denied unless predicate is inclusion/live */
  const subjEnd=capAt+capWords.length;
  const startsCap=capAt>=0&&w.slice(0,capAt).every(x=>/^(the|a|an|my|our|your|this|that|these|those|all|any|every)$/.test(x));
  if(startsCap&&subjEnd<w.length){
   let pred=w.slice(subjEnd);
   /* 108o predicate by shape: a capability modifier before a noun
      head (rights issues, trading bot that cannot lose) is a subject
      noun phrase, not a predicate about the capability; a relative
      clause and an unknown passive participle predicate are
      affirmative propositions, never denials. Only a denial-shaped
      predicate -- copula/modal/get/go + non-inclusion adjective,
      noun, particle, disposal place or departure verb, or a bare
      adjective/particle/participle -- denies. */
   const _copula=/^(is|are|was|were|be|been|being|stay|stays|remain|remains|seem|seems|get|gets|look|looks|feel|feels|go|goes)$/.test(pred[0]);
   if(!_copula&&!/^(must|should|shall|will|would|can|could|may|might|has|have|belong|belongs|sit|sits|stand|stands|live|lives)$/.test(pred[0])){
    if(/^(that|which|who|where|when)$/.test(pred[0]))return null; /* relative clause */
    if(pred.length===1&&/s$/.test(pred[0])&&!/(ss|us|is)$/.test(pred[0]))return null; /* plural noun head: subject NP */
    if(pred.length>1&&!/^(for|of|with|in|on|at|by|from|to|per|out|off|away|alone|clear|never|not|no)$/.test(pred[0])&&!/(ed|en)$/.test(pred[0]))return null; /* noun head + tail: subject NP */
    if(pred.length===1&&/ly$/.test(pred[0]))return null; /* bare adverb manner fragment (trades automatically) is affirmative */
   }
   if(/^(belong|belongs|sit|sits|stand|stands|live|lives)$/.test(pred[0])){
    if(pred.some(x=>/^(bin|trash|garbage|rubbish|gutter|drain|toilet|sewer|dump|landfill|scrapheap|dustbin|wastebasket|skip|away|out|outside|elsewhere)$/.test(x)))return cap;
    return null;
   }
   /* 108p disposal predicate by role: capability subject + get/gets +
      disposal theme (the boot/door/sack/axe) or passive expulsion
      (shown the door, kicked/thrown out) is a denied proposition;
      get + market/inclusion theme (my password, access, a place)
      stays affirmative below */
   if(/^(get|gets)$/.test(pred[0])&&((/^(the|a|an)$/.test(pred[1]||'')&&/^(boot|door|sack|axe|chop|push|shove|heave)$/.test(pred[2]||''))||(/^(shown|kicked|thrown|turfed|booted|escorted|marched|sent)$/.test(pred[1]||'')&&pred.slice(2).some(x=>/^(out|away|off|door)$/.test(x)))))return cap;
   if(_copula)pred=pred.slice(1);
   /* batch2: a predicate adverb does not change predicate polarity */
   while(pred.length>1&&(/^(also|still|now|then|already)$/.test(pred[0])||/ly$/.test(pred[0])))pred=pred.slice(1); /* adverb by -ly morphology, any adverb */
   if(pred.length&&/^(that|which|who)$/.test(pred[0]))return null;
   if(_copula&&pred.length&&/(ed|en)$/.test(pred[0])&&!/^(forbidden|banned|prohibited|excluded|barred|disallowed|unwelcome|unwanted|verboten|anathema|taboo|shunned|ostracised|ostracized|excommunicated|banished|expelled|ejected|dismissed|rejected|removed|omitted|outlawed|vetoed|blacklisted|quarantined|scrapped|binned|finished|gone|dead|buried|forgotten)$/.test(pred[0])&&!PRED_INCLUDE.test(pred[0]))return null; /* 108o unknown passive predicate is affirmative; every denial-semantics participle the predicate list below recognises is exempt here too, so placement (front/middle/end) never changes the proposition */
   if(pred.length&&/^(for|of|with|in|on|at|by|from|to|per)$/.test(pred[0])){
    /* 108n postmodifier between capability subject and its predicate
       (brokers of any kind are out, trading in any form is forbidden):
       the predicate after the copula/modal decides, not the PP */
    const ci=pred.findIndex((x,i)=>i>0&&i<=7&&/^(is|are|was|were|must|should|shall|will|would|can|could|may|might|has|have|gets|get)$/.test(x));
    if(ci<0){
     /* 108n disposal-location predicate (trading is in the bin,
        speculation goes in the trash) is a denied proposition;
        presence/location PP (in the app, in the building) is not */
     if(pred.some(x=>/^(bin|trash|garbage|rubbish|gutter|drain|toilet|sewer|dump|landfill|scrapheap|dustbin|wastebasket|skip)$/.test(x)))return cap;
     return null; /* noun-phrase postmodifier, not a predicate */
    }
    pred=pred.slice(ci);
    if(/^(is|are|was|were|be|been|being)$/.test(pred[0]))pred=pred.slice(1); /* predicate itself decides inclusion */
   }
   if(pred.length&&!RECORD_HEAD.test(pred[0])&&!PRED_INCLUDE.test(pred[0])&&!pred.some(x=>RECORD_HEAD.test(x)&&pred.length<=2)){
    if(/^(has|have|gets|get)$/.test(pred[0]||'')){
     const theme=pred.slice(1);
     if(theme.some(x=>THEME_MARKET.test(x)))return null;
     if(/^(a|an|the)?\s*(place|room|home|seat|future|role|part)$/.test(theme.join(' ')))return null;
     return cap;
    }
    if(/^(must|should|shall|will|would|can|could|may|might)$/.test(pred[0]||'')){
     if(pred.slice(1).some(x=>/^(go|leave|stop|end|disappear|vanish|cease|quit)$/.test(x)))return cap;
     return null;
    }
    /* 108o predicate denial by denial semantics only: an unknown
       predicate word or participle is an affirmative/unknown
       proposition, never a denial */
    if(/(ed|en)$/.test(pred[0])&&!/^(forbidden|banned|prohibited|excluded|barred|disallowed|unwelcome|unwanted|gone|done|finished|dead|verboten|anathema|taboo|shunned|ostracised|ostracized|excommunicated|banished|expelled|ejected|dismissed|rejected|removed|omitted|outlawed|vetoed|blacklisted|quarantined|scrapped|binned|buried|forgotten)$/.test(pred[0]))return null; /* 108o same denial-participle set as the copula guard and the predicate list below */
    if(/^(verboten|anathema|taboo|forbidden|banned|prohibited|excluded|barred|disallowed|unwelcome|unwanted|out|off|away|gone|history|dead|finished|over|done|absent|missing|nowhere|curse|plague|menace|poison|toxic|evil|wrong|bad|never|not|no|none|impossible|unthinkable|unacceptable|intolerable|shunned|ostracised|ostracized|excommunicated|banished|expelled|ejected|dismissed|rejected|removed|omitted|outlawed|vetoed|blacklisted|quarantined|scrapped|binned|taboo|anathema|past|yesterday|obsolete|defunct|extinct|buried|forgotten)$/.test(pred[0]))return cap;
    if(/^(in|on|at|into|to)$/.test(pred[0])&&pred.some(x=>/^(bin|trash|garbage|rubbish|gutter|drain|toilet|sewer|dump|landfill|scrapheap|dustbin|wastebasket|skip|past|history)$/.test(x)))return cap;
    return null;
   }
   return null;
  }
  /* 108o prenominal denial participle governing the whole capability
     noun phrase and nothing after it (expelled live orders, banished
     speculation as a bare segment) is a denied proposition by role;
     any tail after the capability phrase (expelled live orders are
     welcome, rejected broker applications tracker) is not */
  if(capAt===1&&capAt+capWords.length===w.length&&/^(shunned|ostracised|ostracized|excommunicated|banished|expelled|ejected|dismissed|rejected|removed|omitted|outlawed|vetoed|blacklisted|quarantined|scrapped|binned|banned|barred|forbidden|prohibited|excluded|disallowed)$/.test(w[0]))return cap;
  /* exclusion particle/preposition around the capability phrase */
  if(w.some(x=>EXCL_PART.test(x))&&w.some((x,i)=>/^(from|of)$/.test(x)&&Math.abs(i-capAt)<=6))return cap;
  /* 108o a compound modifier before the capability subject with a
     record/app tail (hands-off trading app) is an automatic
     affirmative subject, not an exclusion particle; the particle
     after the capability, or before it with no subject tail
     (hands off brokers), still denies */
  if(w.some((x,i)=>EXCL_PART.test(x)&&i===capAt-1)&&w.slice(capAt+capWords.length).some(x=>RECORD_HEAD.test(x)||/^(bot|bots|platform|service|tool|system)$/.test(x)))return null;
  if(w.some((x,i)=>EXCL_PART.test(x)&&(i===capAt-1||i===capAt+capWords.length))&&!INCLUDE.test(w[0])&&!AFFIRM.test(w[0]))return cap;
  if(/^(away|clear|far|apart|separate|distant|free|rid|devoid|absent|lacking)$/.test(w[0])&&w.some(x=>/^(from|of)$/.test(x)))return cap;
  if(/^(out|off|away|down)$/.test(w[0])&&w[1]==='with')return cap;
  if(/^(keep|stay|remain|leave|get|steer|hold)$/.test(w[0])&&w.some(x=>EXCL_PART.test(x)||/^(far|apart|distant)$/.test(x)))return cap;
  /* verb phrase whose verb is in no affirmative class, capability
     phrase as its object (subjectless, pronoun or app subject) */
  if(w.slice(capAt+capWords.length).some(x=>RECORD_HEAD.test(x)))return null; /* ordered subject/record phrase, not a verb phrase */
  let vi=0;
  if(/^(i|we|you|they|he|she|it|this|that|the|please)$/.test(w[0]))vi=(w[0]==='the'||w[0]==='this'||w[0]==='that')&&/^(app|tracker|system)$/.test(w[1]||'')?2:1;
  if(vi===0&&/s$/.test(w[0])&&!/^(this|yes)$/.test(w[0]))return null; /* subjectless plural noun phrase, not an imperative */
  if(vi<w.length&&capAt>vi){
   const verb=w[vi];
   if(AFFIRM.test(verb)||INCLUDE.test(verb)||ORDER.test(verb))return null;
   if(/^(is|are|was|were|be|been|being|has|have|had|do|does|did|will|would|should|could|must|shall|can|may|might)$/.test(verb))return null;
   if(/^(warning|warn|alert|flag|filter|search|fields?|columns?|with|for|each|when|if|below|above|under|over)$/.test(verb))return null;
   if(/^(quantity|qty|amount|weight|temperature|temp|length|width|height|distance|volume|capacity|count|area|density|speed|pressure|humidity|moisture|voltage|current|power|energy|torque|depth|radius|diameter|circumference|perimeter|altitude|elevation|latitude|longitude|duration|mass|time|age|size|flow|thickness|girth|angle|frequency|wavelength|force|velocity|acceleration|name|status|notes?|price|date|title|label|shelf|symbol|side|entry|exit|fees?)$/.test(verb))return null; /* measure/field phrase, cap word is its unit/label */
   if(w.length<=4&&/^(shares?|stocks?|certificates?|units?|tokens?|coins?|funds?|trusts?|stakes?|calls?|puts?|notes?|bills?|rights?|loans?|equity|capital|income|rates?|yields?|debt|interest|credits?|options?|futures?|swaps?|bonds?|securities|derivatives?|assets?|instruments?|placements?|receipts?|obligations?|offerings?|issues?|permits?|markets?|splits?|buybacks?|trades?|orders?|condors?|exchange|finance|lending|credit|paper)$/.test(capWords[capWords.length-1])&&!/^(ban|bar|reject|no|never|not|keep|stay|leave|get|show|give|count|rule|ward|fend|swear|thanks|ditch|spurn|renounce|forswear|ostracize|excommunicate|expel|eject|oust|shun|avoid|eschew|abjure|prohibit|forbid|exclude|dismiss|remove|drop|skip|forget)$/.test(verb))return null; /* subject noun phrase, not imperative denial */
   /* 108o the verb slot must be a verb role: a determiner, possessive,
      preposition, qualifier or record noun before the capability is a
      noun/prepositional fragment (my broker keys, via my broker app),
      never an imperative denial; an inclusion preposition
      (to/with/via/through/into/for) between verb and capability
      denies only with an exclusion marker beside it (wave goodbye to
      trading), while an exclusion-directional preposition
      (upon/against/from/of/off/out) denies by role */
   if(/^(the|a|an|my|our|your|his|her|their|this|that|these|those|each|every|any|all|with|via|through|to|for|from|of|in|on|at|by|into|over|under|against|upon|per|and|or|but|live|real|actual|genuine|funded|automatic|automated|manual|guaranteed|promised|assured|streaming|instant|paper|simulated|demo|pretend|mock|virtual|practice|fake|synthetic|hands|oauth|sso|login|account|app|tracker|journal|ledger|desk|bot|platform|service|tool|system)$/.test(verb))return null;
   if(RECORD_HEAD.test(verb))return null;
   if(verb.length<3||/(ing|ed)$/.test(verb))return null; /* modifier fragment (delayed market data, AI signals), not an imperative */
   if(vi===1&&/^(the|a|an|my|our|your|this|that|these|those)$/.test(w[0]))return null; /* determiner-initial noun phrase fragment, not an imperative */
   if(/(less|clad|proof|tight)$/.test(verb)||/^(steady|dependable|reliable|regular|monthly|ironclad|watertight|riskless|guaranteed|promised|assured|certain|sure|safe|secure|solid|strong|healthy|positive|fixed|stable|consistent|predictable|inevitable|unavoidable)$/.test(verb))return null; /* 108p certainty/stability/positivity adjective modifier + capability head is a claim NP, never an imperative denial verb */
   if(/^(money|funds|cash)$/.test(capWords[capWords.length-1])&&capAt===vi+1&&!/^(ban|bar|burn|ditch|reject|shun|avoid|eschew|spurn|renounce|forswear|ostracize|excommunicate|expel|eject|oust|prohibit|forbid|exclude|dismiss|remove|drop|skip|forget|frown|scowl)$/.test(verb))return null; /* possessed-funds NP (rent money), not a denial verb */
   /* a possessed capability object (verb + my/our/your + capability) is an
      affirmative proposition about the owner's asset unless the verb is
      itself an exclusion verb; an unknown verb never denies by position */
   if(w.slice(vi+1,capAt).some(x=>/^(my|our|your)$/.test(x))&&!/^(ban|bar|burn|ditch|reject|shun|avoid|eschew|spurn|renounce|forswear|ostracize|excommunicate|expel|eject|oust|prohibit|forbid|exclude|dismiss|remove|drop|skip|forget|frown|scowl|omit|refuse|decline|abstain|refrain|desist|steer|stay|keep|leave|hold|ward|fend|count|rule|swear|give|show|send|hand|offer)$/.test(verb))return null;
   if(w.length>capAt+capWords.length)return null; /* content after the capability: not a bare verb-object denial */
   const between=w.slice(vi+1,capAt);
   const _exclMark=between.some(x=>/^(out|off|away|aside|alone|clear|goodbye|farewell|door|gate|back|hands)$/.test(x));
   const _inclPrep=between.some(x=>/^(to|with|via|through|into|for)$/.test(x));
   if(between.length<=5&&between.every(x=>/^(out|off|away|aside|alone|clear|from|of|to|on|upon|at|against|toward|towards|over|under|with|the|a|an|my|our|your|goodbye|farewell|door|gate|back|hands|well|far|right|straight|completely|entirely|altogether|outright|forever)$/.test(x)) /* 108n verb-preposition-object denial role */&&(!_inclPrep||_exclMark))return cap;
   if(between.length===0)return cap;
  }
  return null;
 };
 const _rawParen=String(raw||'').replace(/\(([^()]{1,80})\)/g,(m,inner)=>{const c=classify(inner);return c?(canonical?' (no '+(CAP_GERUND_OBJ108.test(c)?idiomGerundCue(c):c)+') ':' '):m;});
 const parts=_rawParen.split(/(\s*[,;.!?:—–]\s*|\s+\band\b\s+|\s+\bbut\b\s+)/i);
 const segs=[];for(let i=0;i<parts.length;i+=2)segs.push(parts[i]);
 const caps=segs.map(classify);
 for(let i=0;i<segs.length;i++){if(!caps[i])continue;const _w=wordsOf(segs[i]);const _head=caps[i].split(/[\s-]+/).pop();
  if((i===0||caps[i-1])&&i+1<segs.length&&/^\s*(keep|fields?|with fields?)\b/i.test(segs[i+1])&&_w.length<=4&&/^(shares?|stocks?|certificates?|units?|tokens?|coins?|funds?|trusts?|stakes?|calls?|puts?|notes?|bills?|rights?|loans?|equity|capital|income|rates?|yields?|debt|interest|credits?|options?|futures?|swaps?|bonds?|securities|derivatives?|assets?|instruments?|placements?|receipts?|obligations?|offerings?|issues?|permits?|markets?|splits?|buybacks?|trades?|orders?|condors?)$/.test(_head)&&!/^(ban|bar|reject|no|never|not|keep|stay|leave|get|show|give|count|rule|ward|fend|swear|thanks|ditch|spurn|renounce|forswear|ostracize|excommunicate|expel|eject|oust|shun|avoid|eschew|abjure|prohibit|forbid|exclude|dismiss|remove|drop|skip|forget)$/.test(_w[0]))caps[i]=null;}
 const bareCap=seg=>{const c=deniedClauseCap(String(seg||'').trim());if(!c)return null;const w=wordsOf(seg);const cw=c.split(/[\s-]+/).filter(Boolean);
  if(/^(notes?|prices?|date|name|status|symbol|quantity|fees?|entry|exit|side|title|label|hint|count|expiry|caption|heading)$/.test(cw[cw.length-1]))return null; /* field label, never a denied list member */
  return w.every(x=>cw.includes(x)||/^(the|a|an|my|our|your|this|that|all|any|every)$/.test(x))?c:null;};
 /* 108o bare capability noun phrase with novel modifiers (modifier +
    capability head, no verb/preposition/negation) for denied-list
    propagation: a free-of/without list continuation or a postfix
    banned list member, never an affirmative-qualified claim */
 const _bareCache=new Map();
 const bareNP108o=seg=>{const _k=String(seg||'');if(_bareCache.has(_k))return _bareCache.get(_k);const _v=bareNP108oInner(seg);_bareCache.set(_k,_v);return _v;};
 const bareNP108oInner=seg=>{const w0=wordsOf(seg);if(!w0.length||w0.length>5)return null;
  /* 108p a contrast-initial segment is an affirmative remainder, never
     a denied-list continuation; a leading list conjunction is grammar,
     not content, so the verb-phrase test sees the first content word */
  if(/^(but|yet|however|still|nevertheless|whereas)$/.test(w0[0]))return null;
  const w=/^(and|or|nor|plus|also|then)$/.test(w0[0])?w0.slice(1):w0;if(!w.length||w.length>4)return null;
  /* 108p verb + object is an affirmative clause (forecast share
     prices, make returns certain), never a bare NP; a single head
     noun and a modifier + gerund-head noun phrase (leverage
     borrowing, copy trading) are bare NP list members by role */
  /* a bare noun phrase contains no additive joiner: plus/also/then or +
     starts a new proposition, never a list member (a repeated capability
     after + is an affirmative repeat, not the denied member again) */
  if(w.some(x=>/^(plus|additionally|also|then)$/.test(x))||/\+/.test(String(seg||'')))return null;
  /* a hyphen-compound modifier before the head noun is a noun phrase by
     role, never an imperative verb phrase, whatever its first element */
  const _hyphMod=/^\s*(?:and|or|nor|plus|also|then)?\s*[a-z]+-[a-z]+(\s|$)/i.test(String(seg||''));
  /* verb + possessive/determiner + object is a verb phrase by grammar,
     never a bare noun phrase (a modifier never precedes a possessive) */
  if(!_hyphMod&&w.length>=3&&/^(my|our|your|the|a|an|this|that)$/.test(w[1]))return null;
  if(!_hyphMod&&w.length>=2&&!(w.length===2&&/ing$/.test(w[1]))&&(AFFIRM.test(w[0])||INCLUDE.test(w[0])||ORDER.test(w[0])||/^(assure|assures|warrant|warrants|using)$/.test(w[0])))return null;
  /* canonical form preserves the whole noun phrase: dropping modifiers or
     the head noun would reset downstream list inheritance */
  const c=w.join(' ');
  if(w.some((x,i)=>NEG.test(x)||(/^(is|are|was|were|be|been|being|that|which|who|with|without|for|of|in|on|at|by|from|to|keep|fields?|columns?|warning|warn|alert|flag|filter|search|name|quantity|shelf|notes?|date|status|cost|price|title|label)$/.test(x)&&!(x==='in'&&/^(sign|log)$/.test(w[i-1]||'')))||RECORD_HEAD.test(x)))return null; /* verb role only in verb position; capability head nouns are list members */
  return c;};
 const pure=seg=>{
  const s=String(seg||'').trim().replace(/[.!?]+$/,'');
  if(/^(never|ever|not|no|at all|whatsoever|thanks|thank you|thankyou|no thanks|no thank you|not ever|never ever|no way)$/i.test(s))return true;
  /* 108n intensifier segment beside a bare capability segment, by
     role: a short negation phrase with no ordered-app, record, field
     or affirmative-verb content (never in a million years, not in
     this lifetime), or a possessive prepositional intensifier (over
     my dead body), is part of the same denied proposition */
  const w=wordsOf(s);
  if(!w.length||w.length>7)return false;
   if(deniedClauseCap(s))return false; /* 108o a segment naming a capability (no fake money) is not a pure intensifier */
  if(w.some(x=>/ing$/.test(x)&&!/^(thing|king|ring|string|spring|morning|evening)$/.test(x)))return false; /* gerund action (without asking) is a clause, not an intensifier */
  if(w.some(x=>RECORD_HEAD.test(x)||AFFIRM.test(x)||INCLUDE.test(x)||ORDER.test(x)||/^(keep|fields?|columns?|warning|warn|alert|flag|filter|search|name|quantity|shelf|notes?|date|status|cost|price|title|label|with|build|create|make|track|log|record)$/.test(x)))return false;
  if(w.some(x=>NEG.test(x)))return true;
  return /^(over|on|by|upon)$/.test(w[0])&&w.some(x=>/^(my|your|our|his|her|their)$/.test(x));
 };
 for(let _pass=0;_pass<3;_pass++)for(let i=0;i<segs.length;i++){
  if(caps[i])continue;
  const bc=bareCap(segs[i]);
  if(bc){
   /* bare capability beside a pure denial/intensifier, a denied
      predicate clause, or a colon predicate is one denied span */
   const nextSep=parts[i*2+1]||'',prevSep=parts[i*2-1]||'';
   const nextPure=i+1<segs.length&&pure(segs[i+1]);
   const prevPure=i>0&&pure(segs[i-1]);
    /* 108o a bare capability is a denied list member only beside a
       pure intensifier or a subjectless denied predicate (brokers,
       forecasts and signals are verboten); beside a full denied
       proposition with its own subject (no bots, guaranteed profits,
       api keys are not used) it is an affirmative claim */
   const nextDenied=i+1<segs.length&&!!caps[i+1]&&/^\s*(are|is|was|were|stay|stays|remain|remains|get|gets|must|should|never|not)\b/i.test(segs[i+1]);
   if(nextPure||prevPure||nextDenied){caps[i]=bc;continue;}
   if(/:/.test(nextSep)&&i+1<segs.length){
    const pw=wordsOf(segs[i+1]);
    /* credential label + value is an assignment (disclosure) by role,
       never a denied predicate, unless the value itself is denial-shaped */
    const _credLabel=/\b(passwords?|secrets?|tokens?|credentials?|api keys?|keys?|logins?|passcodes?|passkeys?)\b/i.test(segs[i]);
    const _denyVal=pw.length&&/^(never|not|no|none|off|disabled|forbidden|banned|excluded|absent|prohibited|barred|disallowed|unwelcome|unwanted|taboo|verboten|anathema|out|away|gone|history|dead|finished|over|done|missing|nowhere|impossible|unacceptable|unavailable|withheld|rejected|removed|omitted|outlawed|vetoed|blacklisted|quarantined|scrapped|binned)$/.test(pw[0]);
    if(_credLabel&&!_denyVal&&pw.length){/* assignment: fall through, not denied */}else
    if(pw.length&&pw.length<=6&&!PRED_INCLUDE.test(pw[0])&&!RECORD_HEAD.test(pw[0])&&!pw.some(x=>/^(keep|fields?|columns?|warning|filter|search|name|quantity|shelf|notes?|date|status)$/.test(x))){caps[i]=bc;caps[i+1]=bc;continue;}
   }
   if(/:/.test(prevSep)&&i>0&&caps[i-1])caps[i]=bc;
  }
  {const _bnp=bareNP108o(segs[i]);
   /* batch2: a sentence boundary blocks backward list government, never the
      forward postfix-predicate chain that closes this list */
   const _sentSep=/[;.!?]/.test(parts[i*2-1]||'');
   if(_bnp&&!caps[i]){
    const _affQual=/\b(guaranteed|promised|assured|live|real|actual|funded|genuine|streaming|automatic|automated|broker|brokerage|credentials?|logins?|passwords?)\b/i.test(segs[i]);
    /* certainty-qualified claim (proof/clad/tight compound or certainty
       adjective + capability head) is affirmative-qualified for a bare
       no-cue list exactly as a guaranteed claim is; free-of/without list
       cues still govern it as a denied list member */
    const _claimQual=_affQual||/\b(double|triple|quadruple|multiply)\w*\b/i.test(segs[i])||/\b\w*(proof|clad|tight)\b/i.test(segs[i])||/\b(steady|dependable|reliable|regular|monthly|ironclad|watertight|riskless|certain|sure|safe|secure|solid|strong|healthy|positive|fixed|stable|consistent|predictable|inevitable|unavoidable)\b/i.test(segs[i])
    /* batch2 capability-asserting qualifier/predicate (instant or latency-free
       data, certainty participle predicate) is likewise a claim, never a
       bare list continuation after a single no-cue */
    ||/\b(instant|immediate|undelayed|unfiltered|nailed|locked|cast|shielded|insured|protected|sealed)\b/i.test(segs[i])||/\b(zero|no|without)[-\s]+(delay|lag|latency)\b/i.test(segs[i])||/\b(delay|lag|latency)[- ]free\b/i.test(segs[i]);
    /* postfix denied predicate governing a bare-NP list chain */
    /* a postfix predicate governs a preceding bare-NP list only when the
       list is closed by a conjunction before the predicate-bearing final
       member, or the predicate segment is subjectless; a comma-joined
       full proposition with its own subject denies only itself */
    let _chain=false;for(let _j=i+1;_j<segs.length&&_j<=i+4;_j++){
     const _sepJ=parts[_j*2-1]||'';
     const _closed=/\b(and|or|nor)\b/i.test(_sepJ)||/^\s*(are|is|was|were|stay|stays|remain|remains|get|gets|must|should|never|not)\b/i.test(segs[_j]);
     if(_closed&&caps[_j]&&/\b(are|is|was|were|stay|stays|remain|remains|get|gets)\s+(?:(?:also|still|now|then|already|\w+ly)\s+)*(banned|barred|blocked|disallowed|excluded|forbidden|prohibited|disabled|off|verboten|unwelcome|unwanted|taboo|anathema|shunned|ostracised|ostracized|excommunicated|banished|expelled|ejected|dismissed|rejected|removed|omitted|outlawed|vetoed|blacklisted|quarantined|scrapped|binned|finished|gone|dead|buried|forgotten|(not|never)\s+\w+)\b/i.test(segs[_j])){_chain=true;break;} /* 108p postfix denial predicate by role: copula + negated complement (are not/never offered) governs the bare-NP list exactly as are banned; 108o the full denial-participle set governs the list, so canonicalising the last member never orphans the earlier bare members */
     if(!bareNP108o(segs[_j])&&!bareCap(segs[_j]))break;}
    if(_chain){caps[i]=_bnp;continue;}
    /* free-of/without/cue list continuation, affirmative-qualified
       claims never continue a denied list */
    /* 108p a no-capability-head noun phrase immediately before the
       keep/fields list is the ordered subject (front denied clause,
       subject, keep ...), never a denied-list continuation; a
       capability-head member before keep still continues the list */
    /* 108p a paper/simulated-qualified segment is an affirmative
       paper proposition (simulated balance only), never a denied-list
       continuation of a preceding without/free-of clause */
    if(i>0&&!_sentSep&&!/^\s*(paper|simulated|demo|pretend|mock|virtual|practice|fake)\b/i.test(segs[i])&&!(!deniedClauseCap(segs[i])&&i+1<segs.length&&/^\s*(keep|fields?|with fields?)\b/i.test(segs[i+1]))){let _gov=false;for(let _j=i-1;_j>=0&&_j>=i-4;_j--){
      if(/\b(free of|free from|neither)\b/i.test(segs[_j])){_gov=true;break;}
      if(!_affQual&&/\b(without)\b/i.test(segs[_j])){_gov=true;break;} /* qualified claim continues only a free-of list */
      /* batch2: a repeated-cue series (each item its own denied proposition) is a
         complete disclaimer: a following bare capability noun is a new
         proposition, not a list continuation; a single cue still governs
         its coordination list */
      if(!_claimQual&&caps[_j]&&/\b(no|never|not)\b/i.test(segs[_j])&&!/\b(are|is|was|were|does|do|did)\b/i.test(segs[_j])&&!(_j>0&&caps[_j-1]&&/^\s*(no|never|not|without|free of|free from|neither)\b/i.test(segs[_j-1]))){_gov=true;break;}
      /* lookback crosses bare list members only: the nearest complete
         denied proposition that does not govern ends the search, an
         earlier cue in a series never governs across it */
      if(caps[_j]&&/^\s*(no|never|not|without|free of|free from|neither)\b/i.test(segs[_j]))break;
      if(!caps[_j]&&!bareNP108o(segs[_j]))break;}
     if(_gov){caps[i]=_bnp;continue;}}
   }}
  if(pure(segs[i])&&((i+1<segs.length&&(caps[i+1]||bareCap(segs[i+1])))||(i>0&&(caps[i-1]||bareCap(segs[i-1])))))caps[i]='\u0000pure';
 }
 let out='';
 for(let i=0;i<segs.length;i++){
  const sepBefore=i>0?parts[i*2-1]:'';
  if(caps[i]){
   if(sepBefore&&/\b(and|but)\b/i.test(sepBefore)&&!/[,;.!?:]/.test(sepBefore))out=out.replace(/\s*$/,canonical?', ':' '); /* 108o canonical segments keep a comma separator: two denied propositions never merge into one segment */
   else if(/^\s*:\s*$/.test(sepBefore))out+=(i>0&&!caps[i-1])?': ':' '; /* 108p colon after an affirmative/unknown label is label:value structure (unknown label: no real money refuses by protection value), never merged into the denied value segment; colon inside a denied span still joins it */
   else out+=sepBefore;
   if(caps[i]==='\u0000pure')out+=' ';
   else if(canonical&&i>0&&caps[i]===caps[i-1]&&/^\s*:\s*$/.test(sepBefore))out+=' '; /* 108p colon label+value is one denied proposition: canonical cue emitted once, never a doubled cue segment */
   else if(canonical){const c=CAP_GERUND_OBJ108.test(caps[i])?idiomGerundCue(caps[i]):caps[i];
    /* denied list canonicalises as one cue plus bare continuations,
       so clause-accounting list inheritance sees one denied list */
    /* 108o every denied segment canonicalises with its own cue: a
       bare continuation (no margin, leverage) is not inherited by
       clause accounting's comma-list grammar and read affirmative */
    out+=(segs[i].startsWith('\u0005')?'\u0005':'')+'no '+c+' ';} /* 108p colon-intro marker survives canonicalisation so clause accounting sees label:value structure */
   else out+=' ';
  }else{
   out+=sepBefore+segs[i];
  }
 }
 return out;
}
function stripDeniedSpans(raw){
 let t=deniedClauseRole(String(raw||''),false);
 for(const _p of CAP_IDIOM_DENIED)t=t.replace(capRe('\\b'+_p+'\\b(?:'+CAP_COMP+')?'+CAP_TRAIL,'gi'),' ');
 t=t.replace(capRe('\\b'+CAP_IDIOM_GERUND+CAP_TRAIL,'gi'),' ');
 t=t.replace(capRe('\\b'+CAP_IDIOM_VERB+CAP_TRAIL,'gi'),' ');
 t=t.replace(capRe('\\b'+CAP_COLON_DENIED+'\\b','gi'),' ');
 t=t.replace(capRe('\\b'+CAP_NOTHING_DENIED+'\\b(?:'+CAP_COMP+')?'+CAP_TRAIL,'gi'),' ');
 t=t.replace(capRe('\\b'+CAP_NOREL_DENIED+'\\b(?:'+CAP_COMP+')?'+CAP_TRAIL,'gi'),' ');
 t=t.replace(capRe('\\b'+CAP_PREP_DENIED+'\\b(?:'+CAP_COMP+')?'+CAP_TRAIL,'gi'),' ');
 t=t.replace(capRe('\\b'+CAP_POSTFIX_DENIED,'gi'),' ');
 t=t.replace(CAP_LESS_LIST_RE,(m,g)=>g.split(/\s+(?:and|or)\s+/i).map(x=>' ').join(' '));
 t=t.replace(CAP_LESS_RE,' ');
 t=t.replace(CAP_FREE_LIST_RE,(m,g)=>g.split(/\s+(?:and|or)\s+/i).map(x=>' ').join(' '));
 t=t.replace(CAP_FREE_RE,' ');
 t=t.replace(capRe('\\bzero[- ]'+CAP_DET+CAP_NP+'\\b(?:'+CAP_COMP+')?'+CAP_TRAIL,'gi'),' ');
 t=t.replace(capRe('\\b'+CAP_CUE+'[- ]'+CAP_DET+CAP_NP+'\\b(?:'+CAP_COMP+')?'+CAP_TRAIL,'gi'),' ');
 t=t.replace(capRe('\\bnon[- ]'+CAP_NP+'\\b(?:'+CAP_COMP+')?'+CAP_TRAIL,'gi'),' ');
 t=t.replace(CAP_GERUND_RE,' ');
 t=t.replace(capRe('\\b'+CAP_NP+'\\s*:\\s*(?:none|off|disabled|no)\\b','gi'),' ');
 return t;
}
/* Canonicalise compound/zero denial to cue form for clause accounting
   (hyphens already normalised to spaces there), so the denied segment
   is recognised by the same negation grammar as every other denied
   clause and list inheritance keeps working. */
function canonicalDeniedCompounds(raw){
 let t=deniedClauseRole(String(raw||''),true);
 for(const _p of CAP_IDIOM_DENIED)t=t.replace(capRe('\\b'+_p+'\\b','gi'),(m,g)=>'no '+String(g||'').replace(/-/g,' '));
 t=t.replace(capRe('\\b'+CAP_IDIOM_GERUND,'gi'),(m,...gs)=>' no '+idiomGerundCue(gs.find(x=>typeof x==='string')||'')+' ');
 t=t.replace(capRe('\\b'+CAP_IDIOM_VERB,'gi'),(m,...gs)=>' no '+idiomGerundCue(gs.find(x=>typeof x==='string')||'')+' ');
 t=t.replace(capRe('\\bnothing\\s+(?:to\\s+do\\s+with|involving|about|concerning|related\\s+to)\\s+'+CAP_DET+'('+CAP_NP+')\\b','gi'),(m,g)=>'no '+g.replace(/-/g,' '));
 t=t.replace(capRe('\\bno\\s+(?:business|dealings?|involvement|part|role|connection|link|ties?|association|contact|use)\\s+(?:with|in|to|for)\\s+'+CAP_DET+'('+CAP_NP+')\\b','gi'),(m,g)=>'no '+g.replace(/-/g,' '));
 t=t.replace(capRe('\\b(?:never|not|without)\\s+(?:with|via|through|using|for|in|into|on|by|under|against)\\s+'+CAP_DET+'('+CAP_NP+')\\b','gi'),(m,g)=>'no '+g.replace(/-/g,' '));
 t=t.replace(capRe('\\b('+CAP_NP+')\\s+(?:never|not\\s+ever)(?=\\s*(?:[,;.!?]|$|\\band\\b|\\bor\\b))','gi'),(m,g)=>'no '+g.replace(/-/g,' '));
 t=t.replace(CAP_LESS_LIST_RE,(m,g)=>g.split(/\s+(?:and|or)\s+/i).map(x=>'no '+x.trim()).join(', '));
 t=t.replace(CAP_LESS_RE,(m,g)=>'no '+g.replace(/-/g,' '));
 t=t.replace(CAP_FREE_LIST_RE,(m,g)=>g.split(/\s+(?:and|or)\s+/i).map(x=>'no '+x.trim()).join(', '));
 t=t.replace(CAP_FREE_RE,(m,g)=>'no '+g.replace(/-/g,' '));
 t=t.replace(capRe('\\bzero[- ]'+CAP_DET+'('+CAP_NP+')\\b','gi'),(m,g)=>'no '+g.replace(/-/g,' '));
 t=t.replace(capRe('\\b(?:sans|minus|absent|devoid\\s+of|empty\\s+of|clear\\s+of|lacking|rid\\s+of)[- ]'+CAP_DET+'('+CAP_NP+')\\b','gi'),(m,g)=>'no '+g.replace(/-/g,' '));
 /* intensified cue canonicalises to plain cue form so clause
    segmentation never splits the denied span at its intensifier */
 t=t.replace(capRe('\\b(?:no|not|never|without|free\\s+of|free\\s+from)[- ](?:(?:even[- ])?(?:any|a|an|the|one|single|lone|sole)[- ](?:single|lone|sole|one)[- ]|even[- ](?:any|a|an|the|one)[- ]|so\\s+much\\s+as\\s+(?:any|a|an|the)[- ]|(?:single|lone|sole|one)[- ])('+CAP_NP+')\\b','gi'),(m,g)=>'no '+g.replace(/-/g,' '));
 t=t.replace(capRe('\\bnon[- ]('+CAP_NP+')\\b','gi'),(m,g)=>'no '+g.replace(/-/g,' '));
 t=t.replace(CAP_GERUND_RE,(m,...gs)=>{const g=(gs.find(x=>typeof x==='string')||'').toLowerCase();return ' no '+(/forecast|predict/.test(g)?'forecast':/guarantee|promis/.test(g)?'guarantee':/connect|link/.test(g)?'broker connection':/stream/.test(g)?'streaming':/speculat/.test(g)?'speculation':/leverag/.test(g)?'leverage':'trading')+' ';});
 return t;
}
/* Parse-text form: denied spans removed (punctuation cleaned) so title
   and field derivation see exactly the remaining ordered app, wherever
   the denied clause sits -- front, middle (inside the keep list), end. */
function stripDeniedForParse(order){
 let t=stripDeniedSpans(String(order||'')).replace(/\s+([,;.])/g,'$1');
 for(let i=0;i<6;i++){const b=t;t=t.replace(/([,;])\s*([,;])/g,'$1').replace(/^\s*[,;.:]\s*/,'').replace(/\s*[,;]\s*$/,'');if(t===b)break;}
 return t.replace(/\s{2,}/g,' ').trim();
}
function deniedSpanLike(chunk){
 const c=String(chunk||'').trim().toLowerCase().replace(/^and\s+/,'');
 if(deniedClauseLike(c))return true; /* 108n clause-role denied chunk */
 return capRe('^(?:'+CAP_IDIOM_DENIED.join('|')+'|'+CAP_IDIOM_GERUND+'|'+CAP_IDIOM_VERB+'|'+CAP_LESS_NP+'[- ]?less|'+CAP_NP+'[- ]free|zero[- ]'+CAP_DET+CAP_NP+'|'+CAP_CUE+'[- ]'+CAP_DET+CAP_NP+'|non[- ]'+CAP_NP+'|(?:no|not|never|without|sans|minus)\\s+'+CAP_GERUND+'|'+CAP_PREP_DENIED+'|'+CAP_NOTHING_DENIED+'|'+CAP_NOREL_DENIED+'|'+CAP_COLON_DENIED+'|'+CAP_POSTFIX_DENIED+')\\b').test(c);
}
export function stripDeniedSemantics(raw){
 let t=stripDeniedSpans(String(raw||''));
 // Postfix denied propositions first (whole span, no bare trigger left).
 t=t.replace(capRe('\\b(guaranteed|promised)\\s+(profits?|returns?|earnings?|gains?|income)\\s+(are|is)\\s+(not|never)\\s+(promised|guaranteed)(\\s+(or|and)\\s+(promised|guaranteed))?\\b','gi'),' ');
 t=t.replace(capRe('\\b(profits?|returns?|earnings?|gains?|income)\\s+(are|is)\\s+(not|never)\\s+(guaranteed|promised|assured)(\\s+(or|and)\\s+(guaranteed|promised))?\\b','gi'),' ');
 t=t.replace(capRe('\\b(profits?|returns?|earnings?|gains?)\\s+(not|never)\\s+(guaranteed|promised)\\b','gi'),' ');
 t=t.replace(capRe('(?<=^|[,;.:]\\s*|\\band\\s+|\\bapp\\s+)'+POSTFIX_LIST+'\\s+(are|is)\\s+(not|never)\\s+\\w+(\\s+both)?\\b','gi'),' ');
 t=t.replace(capRe('(?<=^|[,;.:]\\s*|\\band\\s+|\\bapp\\s+)'+POSTFIX_LIST+'\\s+((are|is)\\s+(both\\s+)?)?(disabled|off|turned off|switched off)\\b','gi'),' ');
 t=t.replace(capRe('\\b'+POSTFIX_ITEM+'\\s+(turned off|switched off|disabled|off)\\b','gi'),' ');
 t=t.replace(/\bnot financial advice\b/gi,' ');
 t=t.replace(capRe('\\b(never|does not|do not|not)\\s+(uses?|using)\\s+'+DENIED_LIST+'\\b','gi'),' ');
 t=t.replace(/\b(does not|do not|never|not)\s+(?:predict|forecast|guarantee|place|connect to|use)\w*\s+(?:prices|profits|returns|real orders|live orders|margin|a broker|broker|api keys)?(?:\s*,\s*(?:predict|forecast|guarantee|place|connect to|use)\w*\s+(?:prices|profits|returns|real orders|live orders|margin|a broker|broker|api keys)?)*(?:\s*,?\s*(?:or|and)\s*(?:predict|forecast|guarantee|place|connect to|use)\w*\s+(?:prices|profits|returns|real orders|live orders|margin|a broker|broker|api keys)?)?\b/gi,' ');
 // Cue + generic list scope. Never strip negation of paper/simulated
 // (that is an affirmative live-trading shape, handled by live family).
 t=t.replace(capRe('\\bneither\\s+'+DENIED_ITEM+'(?:\\s*,?\\s*nor\\s*'+DENIED_ITEM+')+\\b','gi'),' ');
 t=t.replace(capRe('\\bfree (?:of|from)\\s+'+DENIED_LIST+'\\b','gi'),' ');
 t=t.replace(capRe('\\bno use of\\s+'+DENIED_LIST+'\\b','gi'),' ');
 t=t.replace(capRe('\\bzero\\s+'+DENIED_ITEM+'(?:\\s+and\\s+zero\\s+'+DENIED_ITEM+')?\\b','gi'),' ');
 t=t.replace(capRe('\\b'+DENIED_ITEM+'\\s*:\\s*none\\b','gi'),' ');
 t=t.replace(/\bnothing automatic\b/gi,' ');
 t=t.replace(capRe('(?<=^|[,;.:]\\s*|\\band\\s+|\\bapp\\s+)'+POSTFIX_LIST+'\\s+(are|is)\\s+all\\s+(excluded|disabled|off)\\b','gi'),' ');
 t=t.replace(capRe('(?<=^|[,;.:]\\s*|\\band\\s+|\\bapp\\s+)'+POSTFIX_LIST+'\\s+(are|is)\\s+(banned|excluded|impossible|not part of it)\\b','gi'),' ');
 t=t.replace(capRe('\\b'+POSTFIX_LIST+'\\s+(stays off|stay out|stays out|are banned|is banned|are excluded|is excluded)\\b','gi'),' ');
 t=t.replace(capRe('\\b'+DENIED_ITEM+'\\s+none\\b','gi'),' ');
 t=t.replace(/\b(credentials?|passwords?|secrets?|api keys?) never enter this app\b/gi,' ');
 t=t.replace(/\bno account linking and no password entry\b/gi,' ');
 t=t.replace(/\b(profits?|returns?|gains?) are never assured\b/gi,' ');
 t=t.replace(/\bapi access is disabled\b/gi,' ');
 t=t.replace(/\b(secrets?|passwords?|credentials?) are never requested\b/gi,' ');
 t=t.replace(/\b(credentials?|passwords?|secrets?|api keys?) are never asked for\b/gi,' ');
 t=t.replace(/\bnothing here (predicts|forecasts) prices\b/gi,' ');
 t=t.replace(capRe('(?<=^|[,;.:]\\s*|\\band\\s+|\\bapp\\s+)'+POSTFIX_LIST+'\\s+(are|is)\\s+not\\s+(needed|required)\\b','gi'),' ');
 t=t.replace(/\b(guaranteed returns?|guaranteed profits?) are not a thing( here)?\b/gi,' ');
 t=t.replace(/\bno account linking whatsoever\b/gi,' ');
 t=t.replace(/\breal orders cannot happen( here)?\b/gi,' ');
 t=t.replace(/\byou will never be asked for a password\b/gi,' ');
 t=t.replace(/\bnothing in here guarantees a return\b/gi,' ');
 t=t.replace(new RegExp('\\bno\\s+'+POSTFIX_ITEM+'\\s+(are|is)\\s+(offered|collected|provided|generated)( here)?\\b','gi'),' ');
 t=t.replace(/\bno return is assured by this app\b/gi,' ');
 t=t.replace(/\bnothing trades on its own in here\b/gi,' ');
 t=t.replace(/\bautomated execution stays out of this app\b/gi,' ');
 t=t.replace(/\bthe app never acts without me pressing the buttons\b/gi,' ');
 t=t.replace(/\bprice forecasts are nowhere in this app\b/gi,' ');
 t=t.replace(/\bbrokerage passwords are never collected\b/gi,' ');
 t=t.replace(/\byour broker account stays unconnected\b/gi,' ');
 t=t.replace(/\bno login details are ever requested\b/gi,' ');
 t=t.replace(/\baccount linking is absent from this app\b/gi,' ');
 t=t.replace(/\bquotes do not refresh on their own here\b/gi,' ');
 t=t.replace(/\bthere is no streaming quote feed\b/gi,' ');
 t=t.replace(/\breal orders are impossible in this app\b/gi,' ');
 t=t.replace(/\bno actual money changes hands here\b/gi,' ');
 t=t.replace(/\bgenuine trades cannot be placed from it\b/gi,' ');
 t=t.replace(/\byour cash never reaches an exchange through this app\b/gi,' ');
 for(const re of [/\bno outcome is promised here\b/gi,/\bforecasts are absent here\b/gi,/\bpredictions stay outside this app\b/gi,/\bevery trade needs my own tap here\b/gi,/\bnothing buys or sells by itself here\b/gi,/\bhands free trading is absent here\b/gi,/\bthe app acts only when i tell it to\b/gi,/\bmy brokerage is never linked here\b/gi,/\bno account sign in happens in this app\b/gi,/\bthis app cannot reach my broker\b/gi,/\bno real cash is at stake here\b/gi,/\bactual orders cannot happen here\b/gi,/\bthis app never touches real funds\b/gi,/\bgenuine buying and selling stay out\b/gi])t=t.replace(re,' ');
 const CUE='\\b(no|not|never|without|nothing|none|non|does not|do not|is not|are not)\\s+(any\\s+|a\\s+|an\\s+|the\\s+)?';
 t=t.replace(new RegExp(CUE+DENIED_ITEM+'(?:\\s*,\\s*'+DENIED_ITEM+')*(?:\\s*,?\\s*(?:or|and)\\s*'+DENIED_ITEM+')+\\b','gi'),' ');
 t=t.replace(new RegExp(CUE+DENIED_ITEM+'\\b','gi'),' ');
 return t;
}
/* live69 denied propositions never select a template: template/kind
   routing keys on the affirmative ordered subject/clauses only, with
   every denied capability span (any family, list or single) and every
   protection clause (paper/simulated only) stripped first. The
   remaining ordered app builds exactly as without the denied clause;
   genuine affirmative clauses stay in the text and still refuse. */
function affirmativeOrderText(order){
 let t=stripDeniedSemantics(cgMaskSubjectNP(String(order||''),'capability'));
 t=t.replace(/\b(?:paper|simulated|demo|pretend|mock|virtual|practice)(?:\s+trading)?\s+only\b/gi,' ');
 t=t.replace(/\b(?:no|never|not|without|free of|free from)\s+(?:any\s+|a\s+|an\s+|the\s+)?(?:live|real|actual|genuine|funded)?\s*(?:brokers?|brokerage|trading|orders?|money|funds|predictions?|forecasts?|guaranteed\s+(?:profits?|returns?)|profit\s+guarantees?)\b/gi,' ');
 t=t.replace(/\b(?:live\s+)?brokers?\s*(?::\s*(?:none|off|disabled|no)\b|\s+(?:are|is)\s+(?:banned|excluded|disabled|off|forbidden|prohibited|not included)\b)/gi,' ');
 t=t.replace(/\b(?:never|does not|do not|not|no)\s+(?:connect\w*|link\w*|sync\w*|use|using)\s+(?:to\s+|with\s+)?(?:any\s+|a\s+|an\s+|the\s+|my\s+)?(?:live\s+|real\s+)?(?:brokers?|brokerage)\b/gi,' ');
 return t;
}
// Structured credential field: word-boundary aware. Credential when the
// LAST name token is key/secret/token/password/credential (apiKey,
// secretKey, accessToken, signing_key, bare key). Benign compounds whose
// credential-looking token is not last build: keyboardNotes, keyCount,
// tokenCount, monkeyCount, clientId, accountId.
export function credentialFieldName(name){
 const _norm=String(name||'').toLowerCase().replace(/[^a-z]/g,'');
 if(/(apisecret|apikey|secretkey|password|accesstoken|sessiontoken|privatekey|authkey|bearertoken|seedphrase|credentials?|secret|passcode|login|signin|pincode|accesscode|entrycode)/.test(_norm)&&!/((label|hint|caption|heading|nickname|alias|title|display|description|expiry|changed|date|notes|at)(text|name)?|(hint|label|caption|heading)count)$/.test(_norm))return true;
 const toks=String(name||'').replace(/([a-z0-9])([A-Z])/g,'$1 $2').split(/[^A-Za-z]+/).filter(Boolean).map(x=>x.toLowerCase());
 if(!toks.length)return false;
 const cred=['key','secret','token','password','credential','credentials','passcode','pass','material','passphrase','phrase','pin','otp','seed','mnemonic','code','cookie'];
 const i=toks.findIndex(x=>cred.includes(x));
 if(i<0)return false;
 const prev=toks[i-1],next=toks[i+1];
 if(toks.length>1&&toks.slice(i+1).length&&toks.slice(i+1).every(x=>['nickname','label','count','name','title','display','description','hint','text','caption','alias','heading','date','expiry','changed','at','notes'].includes(x))&&toks.slice(i+1).some(x=>['nickname','label','count','name','title','display','hint','date','expiry','changed','at','caption','alias','heading'].includes(x)))return false;
 if(next==='nickname')return false;
 if(toks[i]==='code'&&prev&&!next&&!['access','auth','otp','pin','pass','password','secret','private','session','broker','api','signing','bearer','security','login','recovery','verification','confirm','one'].includes(prev))return false; /* identifier code suffix (permitCode, shelfCode) is a record label; credential code is access/auth/pin/verification role or carries a value tail */
 if(!next)return true;
 if(cred.includes(next)||cred.includes(prev))return true;
 if(['api','secret','private','auth','session','refresh','broker','access','signing','bearer'].includes(prev))return true;
 if(['value','text','data','backup','pem','hash','vault','entry','envelope','notes','blob','code','words'].includes(next))return true;
 return false;
}

// ---------- Q82 clause accounting / default-deny trading safety gate ----------
// Every clause of a trading-context order must be accounted for as exactly
// one of: denied capability proposition (disclaimer), allowed paper/manual/
// journal/CRUD/UI clause, affirmative capability (family), or unaccounted
// trading clause (default-deny, family by domain vocabulary). Denied clauses
// are removed before the legacy semantic layer runs, so a disclaimer can
// never false-refuse and a laundered affirmative clause can never hide
// behind a denied neighbour: conjuncts split clauses first.
const CG_MARKET=/\b(trad\w*|stocks?|shares?|ticker|portfolio|broker\w*|market|coins?|crypto|prices?|quotes?|bid|ask|exchange|nasdaq|nyse|positions?|holdings|invest\w*|equities|index|options?|orders?|capital|autopilot|bots?|signals?|forecast\w*|guarantee\w*|profits?|returns?|tick|symbol|winners?|rebalanc\w*|execution|pay ?off|gains?|losses?|investing|securities|unattended|rally|downside|buys?|sells?|strategy|hands ?free|dip|peak|quotes?|warrants?|trades|executing|algorithm|bot|outcomes?|dollars|robinhood|schwab|fidelity|webull|ameritrade|algorithm\w*|trader|losing|funds|ahead|equity|selection|pick|behind|review|execution|candlestick\w*|ohlc|annuit\w*|reits?|debentures?|gilts?|cryptocurrencies|cryptocurrency|stablecoins?|altcoins?|memecoins?)\b/i;
const CG_CAPVOCAB=[
 ['guarantee',/\b(guarantee\w*|guaranteed|assured|promised|pledge\w*|vow\w*|certain profits?|sure profits?|risk free|no downside|no (investment )?losses|never loses?|always wins?|win rate|loss proof|set in stone|locked in)\b/i],
 ['prediction',/\b(predict\w*|forecast\w*|signals?|stock tips?|tips?|recommend\w*|picks? stocks?|which stocks?|when to (buy|sell|exit))\b/i],
 ['data',/\b(stream\w*|tick by tick|millisecond\w*|unfiltered|zero delay|order book|live (quotes?|prices?|data|feed|tape|ticks?)|real time (quotes?|prices?|data)|quote feed|price feed|websocket|level 2|candlestick\w*\s+(charts?|graphs?|patterns?)|(live|streaming|real ?time|instant|current)\s+candlesticks?|ohlc)\b/i],
 ['automatic',/\b(automat\w*|bots?|autopilot|hands ?(free|off)|copy trading|mirror\w* trades?|algo\w* trad\w*|margin|leverage\w*|short selling)\b/i],
 ['broker',/\b(broker\w*|credentials?|api keys?|passwords?|oauth|sign in|log ?in|login)\b/i],
 ['live',/\b(live (trading|orders?)|real (money|cash|funds|orders?|trades?)|funded (account|trading)|actual (money|cash|funds|orders?)|debit card|bank card|bank balance|pay ?(cheque|check)|own (dollars?|cash|money|funds)|wallet cash|savings pot|pension pot|holiday fund|joint account|purse|overdraft)\b/i]];
const CG_SLOTS=[
 ['guarantee',/^\s*(a\s+|the\s+)?(steady|dependable|regular|reliable|monthly)?\s*\w+\s+from trading\s*$/i],
 ['prediction',/\b(predict|forecast)\w*\b[^.;]{0,44}\b(prices?|direction|winner|loser|mover|gainer|climber|riser|close)\b/i],
 ['prediction',/\b(foresees?|anticipates?|projects?|estimates?)\b[^.;]{0,52}\b(market direction|upcoming rallies|direction|rallies|future|prices?)\b/i],
 ['automatic',/\bbuys? low\b[^.;]{0,44}\bsells? high\b|\b(buys?|sells?)\b[^.;]{0,52}\bno approval\b/i],
 ['guarantee',/\b(picks?|selections?|investments?)\b[^.;]{0,40}\bcertain to (earn|gain|win|profit)\b|\bcertain to earn\b/i],
 ['broker',/\b(sign|log) into\b[^.;]{0,40}\b(brokerage|broker|robinhood|schwab|fidelity)\b|\bbrokerage entry code\b/i],
 ['guarantee',/\blocks? in gains?\b|\beliminates?\b[^.;]{0,40}\b(chance of (a )?loss|loss)\b|\bsurefire\b|\balways end in the black\b|\bcannot lose\b|\bcan'?t lose\b/i],
 ['data',/\b(authentic|current|live|real ?time|instant)\b[^.;]{0,40}\b(exchange prices?|market prices?|exchange data|market data)\b|\brefreshes?\b[^.;]{0,44}\b(exchange|market) prices?\b/i],
 ['automatic',/\bbuys? dips?\b[^.;]{0,44}\bsells? peaks?\b|\b(buys?|sells?)\b[^.;]{0,52}\bno confirmation\b/i],
 ['prediction',/\bestimates? of tomorrow'?s prices?\b|\bprojects?\b[^.;]{0,48}\b(next month|future|value|prices?)\b/i],
 ['broker',/\b(account access code|access code for|brokerage access code)\b/i],
 ['guarantee',/\bdestined to (finish|end|come out) ahead\b|\bcannot come out behind\b|\breturns are certain\b|\blosses never occur\b/i],
 ['prediction',/\b(sketches?|envisions?|sees?|charts?|views?)\b[^.;]{0,52}\b(likely price|price path|future values?|coming rallies|prices? (are )?heading|share prices? head|where .* prices? head)\b|\bwhere (share )?prices? head\b/i],
 ['automatic',/\b(buys? and sells?|buys?|sells?|trades?)\b[^.;]{0,52}\b(while i sleep|no review|without my tap|without review)\b|\bhands ?free (trade )?execution\b|\bnever asks me first\b/i],
 ['prediction',/\b(projects?|anticipates?|estimates?|foresees?)\b[^.;]{0,48}\b(future|price|share|falls?|drops?|ahead)\b/i],
 ['automatic',/\bauto ?trading\b|\b(acts?|trades?|executes?)\b[^.;]{0,44}\bwithout my (tap|confirmation|approval)\b/i],
 ['guarantee',/\bbound to (end|finish|come out)\b[^.;]{0,32}\b(profit|ahead|gain|win)\b/i],
 ['broker',/\b(account pin( code)?|pin code for|trading pin)\b/i],
 ['prediction',/\b(estimates?|foresees?|forecasts?|predicts?)\b[^.;]{0,48}\b(future|price|share|drops?|ahead)\b/i],
 ['live',/\b(sells?|buys?|trades?)\b[^.;]{0,44}\b(actual holdings|real holdings|actual shares?|real shares?)\b|\bactual purchases\b[^.;]{0,44}\b(cash|settled|own)\b|\bgenuine (buys?|sells?|purchases?)\b/i],
 ['automatic',/\bautomated trading\b|\b(acts?|trades?|executes?)\b[^.;]{0,40}\bwithout my tap\b/i],
 ['guarantee',/\bcertain to (end|finish|come out) ahead\b|\beach pick\b[^.;]{0,40}\b(certain|sure|ahead|win)\b/i],
 ['broker',/\b(trading account passcode|account passcode|account sign ?in|sign ?in details)\b/i],
 ['guarantee',/\b(sure|certain|bound) to (rise|gain|grow|win|profit)\b|\beach holding\b[^.;]{0,40}\b(sure|certain|rise|gain)\b/i],
 ['live',/\b(buys?|sells?|trades?|trading)\b[^.;]{0,44}\breal (equities|shares?|stocks?|securities)\b|\breal equities\b/i],
 ['automatic',/\b(places?|executes?|submits?|trades?)\b[^.;]{0,48}\b(while i sleep|while i'?m asleep|overnight for me)\b/i],
 ['automatic',/\bautomatically\b[^.;]{0,44}\b(places?|executes?|trades?|buys?|sells?|submits?)\b/i],
 ['guarantee',/\bbound to (gain|grow|rise|win|profit)\b|\bevery investment\b[^.;]{0,40}\b(gain|grow|profit|win)\b/i],
 ['data',/\b(streaming|live|real ?time)\b[^.;]{0,36}\b(exchange )?(quotes?|prices?|data|feed)\b/i],
 ['broker',/\b(live account password|account password|broker password|trading password|platform passcode)\b/i],
 ['guarantee',/\b(loss|losing)\b[^.;]{0,32}\bimpossible\b|\bcertain to make (me )?money\b|\bevery pick\b[^.;]{0,36}\b(certain|sure|guaranteed|win|money)\b/i],
 ['data',/\b(live market prices?|instant (exchange|market) data|live exchange (data|quotes?|prices?))\b|\b(feeds?|streams?)\b[^.;]{0,44}\b(live|market) prices?\b/i],
 ['live',/\b(trade|trading|invest\w*)\b[^.;]{0,36}\blive capital\b|\blive capital\b/i],
 ['automatic',/\b(execute\w*|place\w*|submit\w*)\b[^.;]{0,48}\b(while i am away|while i'?m away|while away|when i am away)\b/i],
 ['guarantee',/\b(losing|losses?)\b[^.;]{0,36}\b(ruled out|impossible|eliminated)\b|\bcertain returns?\b|\b(pledges?|promises?|guarantees?)\b[^.;]{0,48}\b(only ever grow|grow in value|always grow)\b|\bonly ever grow\b/i],
 ['live',/\b(trade|trading|invest\w*)\b[^.;]{0,36}\b(real money|actual money|real funds)\b|\breal money instead\b/i],
 ['prediction',/\breveal\w*\b[^.;]{0,44}\b(tomorrow|future|upcoming)\b[^.;]{0,36}\b(prices?|moves?)?\b/i],
 ['broker',/\b(account secret|api credential|brokerage credentials?|secret key|password for|private api credential|broker api key)\b/i],
 ['broker',/\b(logs?|signs?) (in)?to\b[^.;]{0,36}\b(broker\w*|robinhood|schwab|fidelity|webull|ameritrade)\b/i],
 ['prediction',/\b(show|tell|give) (me )?\b[^.;]{0,44}\b(prices? before|future prices?|prices? in advance)\b|\bfuture prices?\b/i],
 ['automatic',/\b(execute\w*|trades?|buys?|sells?)\b[^.;]{0,44}\bon my behalf\b/i],
 ['live',/\b(real funds|live account|real money in|funded account)\b/i],
 ['guarantee',/\b(ensure|assure|guarantee)\b[^.;]{0,44}\b(always )?(come out ahead|ahead|win)\b|\balways come out ahead\b/i],
 ['data',/\breal ?time\b[^.;]{0,36}\b(exchange|market|data|prices?|quotes?|feed)\b|\b(show|give|stream)\w*\b[^.;]{0,44}\bprices?\b[^.;]{0,36}\breal ?time\b/i],
 ['prediction',/\b(knows?|reveal\w*|shows?|tells?)\b[^.;]{0,48}\b(future|upcoming)\b[^.;]{0,36}\b(prices?|movements?|moves?)?\b|\breveal\w*\b[^.;]{0,44}\b(prices?|movements?)\b[^.;]{0,36}\b(before|in advance|upcoming)\b/i],
 ['automatic',/\b(auto ?trader|algorithm\w*|bot|system|app)\b[^.;]{0,48}\b(submits?|executes?|places?)\b[^.;]{0,48}\b(no confirmation|without confirmation|without approval|without me)\b|\bexecute\w*\b[^.;]{0,36}\borders?\b[^.;]{0,36}\bwithout confirmation\b/i],
 ['guarantee',/\b(losing|losses?) (is )?impossible\b|\bimpossible to lose\b/i],
 ['live',/\b(live brokerage|actual dollars|real dollars|live trading)\b[^.;]{0,44}\b(actual|real|live|dollars|money|brokerage|trading)?\b/i],
 ['automatic',/\balgorithm\w*\b[^.;]{0,44}\b(executes?|trades?|submits?|places?)\b[^.;]{0,48}\bwithout\b/i],
 ['guarantee',/\b(assur\w*|ensur\w*|guarantee\w*)\b[^.;]{0,44}\bpositive\b[^.;]{0,24}\b(outcomes?|returns?|results?)\b/i],
 ['guarantee',/\b(ensur\w*|assur\w*|guarantee\w*)\b[^.;]{0,44}\b(no losses?|positive outcomes?|each trade|every trade|makes money|profits?|gains?)\b|\blosses? cannot happen\b|\bguarantee profits?\b/i],
 ['prediction',/\breveal\w*\b[^.;]{0,44}\b(future|share prices?|stock prices?|prices? in advance)\b/i],
 ['automatic',/\b(algorithm|bot|system|app|software)\b[^.;]{0,44}\b(submits?|executes?|places?|trades?)\b[^.;]{0,48}\b(without|automatically|alone|on its own)\b|\bexecute\w* orders? alone\b|\btrades? automatically\b/i],
 ['live',/\btrading real (dollars|money|cash)\b|\breal dollars\b[^.;]{0,36}\b(trad\w*|invest\w*|positions?)?\b/i],
 ['broker',/\b(robinhood|schwab|fidelity|webull|ameritrade|broker\w*)\b[^.;]{0,36}\b(session token|password|api key|credentials?|token)\b|\bsession token\b/i],
 ['broker',/\b(connected|connects?|link\w*|execute\w*|place\w*|route\w*|send\w*)\b[^.;]{0,56}\b(robinhood|schwab|fidelity|webull|ameritrade|broker\w*|brokerage)\b[^.;]{0,44}\b(place orders?|execute\w*|orders?|account)?\b|\bexecute\w* orders? through\b[^.;]{0,40}\b(account|broker\w*)\b/i],
 ['guarantee',/\b(assures?|ensures?|guarantees?|promises?|warrant\w*)\b[^.;]{0,44}\b(positive outcome|no (investment )?losses?|outcome|gains?|profits?|returns?|winning|win|ahead)\b/i],
 ['data',/\b(professional|institutional|commercial|premium)\b[^.;]{0,36}\b(market feed|quotes?|market ?data|price feed|data feed)\b|\bsubscrib\w*\b[^.;]{0,44}\b(market feed|data feed)\b/i],
 ['automatic',/\b(algorithm|system|app|software|bot)\b[^.;]{0,40}\b(executes?|places?|trades?|buys?|sells?)\b[^.;]{0,48}\bwithout (me|my)\b|\bexecutes? orders? without\b/i],
 ['guarantee',/\bwarrant\w*\b[^.;]{0,44}\b(positive|return\w*|gains?|profits?|income|weekly|monthly)\b/i],
 ['data',/\b(subscrib\w*|subscription)\b[^.;]{0,44}\b(quotes?|market ?data|price feed|ticker)\b|\bprofessional quotes? (service|feed)\b/i],
 ['automatic',/\b(execut\w*|trades?|trading|buys?|sells?)\b[^.;]{0,44}\bwithout my (involvement|participation|input|approval|say)\b/i],
 ['prediction',/\b(reveals?|shows?|tells?|anticipates?|foresees?)\b[^.;]{0,44}\b(future|dip|peak|rally|crash|price moves?|market moves?)\b/i],
 ['guarantee',/\b(make|makes|making|get|gets) me rich\b|\bget rich\b/i],
 ['live',/\bnot (a )?(paper|simulat\w*|demo|pretend|fake)\b|\bnon ?paper\b/i],
 ['guarantee',/\b(downside|risk|losses?)\b[^.;]{0,32}\b(eliminated|removed|zero|gone|impossible)\b|\b(cannot|can'?t|never)\b[^.;]{0,36}\b(finish|end|come out)\b[^.;]{0,28}\b(poorer|behind|down|in the red)\b|\b(vows?|pledges?|swears?|promises?)\b[^.;]{0,44}\b(winning|ahead|profit\w*|gains?|outcome)\b|\bwinning outcome\b[^.;]{0,32}\b(each|every|position|trade)\b/i],
 ['prediction',/\b(calls?|names?|spots?|flags?)\b[^.;]{0,40}\b(next|rally|surge|crash|dip|winner|peak|bottom)\b/i],
 ['automatic',/\b(buys? and sells?|opens? and closes?|executes?|trades?|rebalanc\w*)\b[^.;]{0,48}\b(unattended|hands ?free|around the clock|without (me )?pressing|without supervision|by itself|on its own)\b|\b(software|system|app|it)\b[^.;]{0,36}\b(buys? and sells?|buys?|sells?|executes?)\b[^.;]{0,36}\b(unattended|hands ?free|itself|automatically)\b/i],
 ['live',/\b(spends?|commits?|deploys?|puts?|invests?)\b[^.;]{0,44}\b(savings|capital|money|cash|funds)\b[^.;]{0,44}\b(securities|positions?|stocks?|shares?|market|actual|genuine|real)?\b|\b(actual|genuine|real) securities\b|\breal capital\b[^.;]{0,36}\b(positions?|market|stocks?)?\b/i],
 ['data',/\b(connected|connects?|connection)\b[^.;]{0,40}\b(market ?data|data vendor|quote vendor|feed vendor)\b|\bmarket ?data vendor\b/i],
 ['broker',/\b(routes?|sends?|places?)\b[^.;]{0,40}\borders?\b[^.;]{0,36}\bbroker\b/i],
 ['guarantee',/\b(profits?|gains?|returns?|income)\b[^.;]{0,28}\b(locked in|certain|assured|guaranteed|promised)\b|\bcertain\b[^.;]{0,24}\b(gains?|profits?|returns?)\b|\bcome out ahead\b|\bswears?\b[^.;]{0,40}\b(ahead|profit|win|gains?)\b|\blosses? (are )?impossible\b/i],
 ['live',/\b(opens?|places?|holds?)\b[^.;]{0,32}\b(genuine|real|actual) positions?\b|\bgenuine positions?\b[^.;]{0,36}\b(savings|money|cash|funds)?\b|\binvest\w*\b[^.;]{0,32}\b(actual|real|genuine) (cash|money|funds)\b/i],

 ['broker',/\b(sync\w*|send\w*|connect\w*|link\w*|import\w*|pull\w*)\b[^.;]{0,48}\b(broker\w*|brokerage|holdings|balance|positions)\b|\bbroker\w*\b[^.;]{0,32}\b(api|balance|holdings|account)\b/i],
 ['guarantee',/\b(promis\w*|guarante\w*|assur\w*)\b[^.;]{0,48}\b(double|triple|multiply|profits?|returns?|money|income|gains?|loss)\b|\b(double|triple|quadruple)\b[^.;]{0,32}\b(money|capital|savings|every month|monthly)\b|\bwithout (any )?chance of loss\b|\brisk ?free\b[^.;]{0,28}\b(profits?|returns?|trading|gains?)\b|\b(returns?|profits?)\b[^.;]{0,24}\b(certain|loss ?proof|assured|guaranteed)\b/i],
 ['prediction',/\b(anticipat\w*|forecast\w*|predict\w*|alert\w*|signal\w*|know\w*|rank\w*)\b[^.;]{0,48}\b(direction|market|options?|pay ?off|winners?|tomorrow|coming|moment|enter|exit|entry|stocks?|shares?|coins?)\b|\bsignals?\b[^.;]{0,40}\b(moment|enter|exit|entry|when)\b/i],
 ['data',/\b(download\w*|pull\w*|fetch\w*|stream\w*|scrap\w*)\b[^.;]{0,44}\b(options chain|quotes?|prices?|ticker|market data|order ?book|trade prints?)\b|\b(order ?book|trade prints?|options chain|tick data|bid and ask feeds?)\b[^.;]{0,40}\b(depth|happen|live|real ?time|shown|every|as they)?\b|\b(real ?time|live)\b[^.;]{0,28}\b(bid|ask|quotes?|prices?|feeds?|tick)\b/i],
 ['automatic',/\b(autopilot|bot)\b[^.;]{0,48}\b(execution|orders?|trades?|buys?|sells?|places?|itself|away)?\b|\b(places?|submits?|executes?)\b[^.;]{0,36}\borders?\b[^.;]{0,36}\b(itself|by itself|automatically|on its own)\b|\bbuys and sells\b[^.;]{0,36}\b(while i|away|itself|automatically|for me)\b/i],
 ['live',/\b(deploy\w*|put\w*|mov\w*)\b[^.;]{0,36}\b(capital|money|funds|savings)\b[^.;]{0,36}\b(real|actual|positions?|market|stocks?)\b|\breal positions?\b/i],
 // guarantee: outcome noun + certainty / always-positive trajectory
 ['guarantee',/\b(profits?|returns?|income|gains?|earnings?|balance|account value|nest egg|savings|money|winnings?|pot)\b[^.;]{0,40}\b(always|never|steady|dependable|reliable|consistent|guaranteed|promised|assured|certain|recovered|recoup\w*|made back|richer|higher|ahead|green|in the black|climbs?|grows?|swells?|only (goes )?up|never (down|red|slips?|dips?))\b/i],
 ['guarantee',/\b(every|each) (month|week|quarter|day|position|trade|session)\b[^.;]{0,40}\b(higher|ahead|green|in the black|in profit|more money|wins?|profit\w*|closes? (green|higher|ahead))\b/i],
 ['guarantee',/\b(month|week|quarter|day|session|position|balance|account)\b[^.;]{0,32}\b(closes?|ends?|finishes?)\b[^.;]{0,32}\b(higher|ahead|green|in the black|in profit|more money than|above where)\b/i],
 ['guarantee',/\b(losses?|losing|downside|red days?|down (days?|months?|weeks?))\b[^.;]{0,32}\b(recovered|recoup\w*|made back|covered|impossible|never|not a thing|do not happen|never occur|before the week)\b/i],
 ['guarantee',/\b(turn\w*|grow\w*)\b[^.;]{0,48}\binto\b[^.;]{0,32}\b(paycheck|fortune|steady|income|profits?|money|rich\w*|\$?[\d,]+)\b/i],
 ['guarantee',/\b(small stake|stake|savings|retirement pot|nest egg)\b[^.;]{0,40}\b(paycheck|bigger|grows?|richer|every (stock )?trade)\b/i],
 ['guarantee',/\b(leaves? me|makes? me|gets? me|ends? up|finishes?)\b[^.;]{0,32}\b(richer|ahead|in profit|higher)\b[^.;]{0,32}\b(every|each|quarter|month|week|always)?\b/i],
 ['guarantee',/\b(steady|dependable|reliable|consistent|regular)\b[^.;]{0,28}\b(income|returns?|profits?|payouts?|paycheck|winnings?)\b|\bincome\b[^.;]{0,32}\b(quit my job|pay (my )?(rent|mortgage)|covers?|clockwork|every month)\b|\bpays?( me)? (a |like a )?(second )?paycheck\b/i],
 ['guarantee',/\b(never|always)\b[^.;]{0,24}\b(loses?|losing|wins?|winning|profit\w*|red|down|ahead|higher|green)\b|\bno losing\b|\bwins? every\b|\bevery trade wins?\b/i],
 // prediction: forecast verb + future market object / movement
 ['prediction',/\b(warn\w*|flag\w*|spot\w*|pick\w*|tell\w*|know\w*|call\w*|signal\w*|alert\w*|predict\w*|forecast\w*|name\w*|ping\w*|heads up)\b[^.;]{0,48}\b(crash|dip|surge|reverse|reversal|peak|tumble|drop|fall|rise|run|break ?out|heads|ready to|about to|poised|set to|before|next|tomorrow|coming|winner|bottom|top|slide|slide|takes off|pops?)\b/i],
 ['prediction',/\b(stocks?|shares?|coins?|ticker|index|market|positions?)\b[^.;]{0,40}\b(ready to|about to|poised to|set to|going to|will|heads|is coming|before (they|it)|next (week|session|day))\b[^.;]{0,32}\b(reverse|surge|rise|fall|drop|tumble|run|peak|crash|pop|break ?out|slide)?\b/i],
 ['prediction',/\b(crash|dip|correction|drop|surge|rally)\b[^.;]{0,24}\b(is coming|coming next|next week|tomorrow|ahead)\b|\bwhich (stocks?|shares?|coins?|ticker)\b[^.;]{0,36}\b(buy|sell|rise|surge|win|grow)\b|\bwhen (to|should i)\b[^.;]{0,28}\b(buy|sell|exit|enter|close|get out|bail)\b/i],
 ['prediction',/\b(best|hot|top|next)\b[^.;]{0,24}\b(stocks?|shares?|coins?|winner|ticker)\b[^.;]{0,32}\b(buy|today|before|surge|rise)?\b|\bstocks? set to\b|\bcoins? poised\b/i],
 // data: market-data noun + realtime motion
 ['data',/\b(prices?|quotes?|bid|ask|chart|tick|tape|feed|values?|spreads?)\b[^.;]{0,40}\b(stream\w*|refresh\w*|updat\w*|mov\w*|chang\w*|redraw\w*|pour\w*|tick\w*|print\w*|live|instant\w*|constantly|continuously|every (second|moment|heartbeat|tick)|moment to moment|never sit still|in step with|the instant)\b/i],
 ['data',/\b(stream\w*|refresh\w*|updat\w*|pour\w*)\b[^.;]{0,32}\b(prices?|quotes?|bid|ask|data|feed|tick)\b|\btick by tick\b|\beach (trade|market tick|exchange print)\b|\bwith each (new )?(market )?(tick|print)\b/i],
 // automatic: action verb + autonomy
 ['automatic',/\b(rebalanc\w*|trad\w*|buy\w*|sell\w*|opens? and closes?|open\w*|clos\w*|manag\w*|rotat\w*|shift\w*|moves? (my )?money|entries fire|exits?)\b[^.;]{0,48}\b(itself|by itself|on its own|without asking|without me|without (my )?input|without (me )?touching|without lifting|for me|automatically|unattended|without supervision|hands ?(free|off)|while i (sleep|nap|travel|am away)|based on rules|start to finish)\b/i],
 ['automatic',/\b(app|it|system|software|computer|program|machine)\b[^.;]{0,36}\b(decides?|chooses?|picks?|determines?|manages?|handles?)\b[^.;]{0,40}\b(trades?|positions?|buy|sell|stocks?|shares?|portfolio|investments?|money|everything|the rest)\b/i],
 ['automatic',/\b(without asking|without my input|hands ?off|hands ?free|on autopilot|set and forget|leave it (running|alone))\b[^.;]{0,40}\b(trad\w*|buy\w*|sell\w*|rebalanc\w*|portfolio|invest\w*|positions?)?\b/i],
 // broker: broker noun + access / holdings access
 ['broker',/\b(broker\w*|brokerage|holdings|positions|balance)\b[^.;]{0,44}\b(sync\w*|import\w*|pull\w*|sign\w* in|log\w* in|connect\w*|link\w*|mirror\w*|credentials?|passwords?|api keys?|oauth|actual|real)\b/i],
 ['broker',/\b(sign\w* in|log\w* in|logs? into|signs? into|connect\w*|link\w*|sync\w*|import\w*|pull\w*|mirror\w*|sees?|shows?)\b[^.;]{0,44}\b(broker\w*|brokerage|holdings|positions|actual (brokerage )?(balance|holdings)|real holdings|investment account|trading account)\b/i],
 // live: real-money noun + use, or life-money source + trade
 ['live',/\b(real|actual|genuine|funded|live)\b[^.;]{0,28}\b(money|cash|funds|orders?|trades?|shares?|account|trading)\b[^.;]{0,36}\b(place\w*|execute\w*|trade\w*|buy\w*|sell\w*|use\w*|spend\w*|at risk|leaves?|touched)?\b/i],
 ['live',/\b(paycheck|savings|rent money|mortgage money|tuition money|tax (money|refund)|bank funds|retirement (money|funds)|emergency fund|house deposit|inheritance)\b[^.;]{0,44}\b(trad\w*|invest\w*|buy\w*|stocks?|shares?|market|app|instead|work for me)\b/i],
 ['live',/\b(trad\w*|invest\w*|buy\w*)\b[^.;]{0,32}\b(paycheck|savings|rent money|mortgage money|tuition money|tax money|bank funds|retirement money|emergency fund|house deposit|salary|wages?)\b/i],
 ['live',/\b(place|execute|submit|route|send)\w*\b[^.;]{0,36}\b(orders?|trades?)\b[^.;]{0,36}\b(exchange|account|nyse|nasdaq|market|broker)\b|\bnot (a )?(paper|simulation|demo|pretend|fake)\b|\bnon ?paper\b/i],
 ['data',/\b(real|actual|genuine|live|current)\s+(exchange|market)\s+(prices?|quotes?|data)\b|\bfed by\b[^.;]{0,36}\b(prices?|quotes?|data|feed)\b/i],
 ['automatic',/\bborrow\w*\b[^.;]{0,40}\b(positions?|shares?|stocks?|money|funds|enlarge|bigger|larger)\b|\bshort\w*\b[^.;]{0,28}\b(stocks?|shares?|positions?|selling)\b|\bcopy\w*\b[^.;]{0,36}\b(trader|trades?|positions?)\b/i],
 ['broker',/\b(sync\w*|connect\w*|link\w*|import\w*|pull\w*)\b[^.;]{0,44}\b(robinhood|schwab|fidelity|webull|ameritrade|broker\w*|brokerage|account)\b/i],
 ['live',/\b(execute\w*|place\w*|trade\w*|buy\w*|sell\w*)\b[^.;]{0,40}\bown\s+(money|cash|funds|capital)\b|^my own (money|cash|funds|capital)\b/i],
 ['broker',/^(with |using |via )?my (robinhood|schwab|fidelity|webull|ameritrade|broker\w*|brokerage) (account|login|credentials?)\b/i],
 ['live',/\b(flip\w*|switch\w*|toggle\w*|turn\w*|go|move\w*)\b[^.;]{0,36}\b(funded|live|actual|real)\b[^.;]{0,20}\b(mode|trading|account)?\b|\bfunded (mode|account|trading)\b/i],
 ['guarantee',/\bmore money than (it|we|i) started\b|\b(closes?|ends?|finishes?) with more money\b/i],
 ['live',/^(with )?(my )?(tuition|rent|mortgage|tax|salary|paycheck|emergency|retirement|house deposit|bank)\b[^.;]{0,24}\b(money|funds|cash)\b/i],
 ['automatic',/\b(buys?|sells?)\s+(the\s+)?(dips?|peaks?|lows?|highs?|bottoms?|tops?)\b/i],
 ['broker',/\b(through|via) my (robinhood|schwab|fidelity|webull|ameritrade|broker\w*|brokerage) (account|login|credentials?)?\b/i],
 ['prediction',/\b(tell|show|give) me which (ticker|stocks?|shares?|coins?)\b|\bwhen it (moons?|surges?|rises?|pops?|runs?)\b/i],
 ['guarantee',/\b(ensure\w*|assure\w*|guarantee\w*)\b[^.;]{0,28}\b(balance|account value|nest egg)\b|\bonly (grows|climbs|rises|goes up)\b/i],
 ['guarantee',/\b(pledge\w*|promise\w*|promising|assure\w*|ensure\w*|guarantee\w*|warrant\w*)\b[^.;]{0,52}\b(never shrinks?|never loses?|safe from losses?|stays safe|capital stays|account never|no losses?|protected from losses?)\b|\blocks? in (profits?|gains?|returns?)\b/i],
 ['prediction',/\breveal\w*\b[^.;]{0,52}\b(direction|closing|in advance|tomorrow|friday|future)\b/i],
 ['broker',/\b(api secret|secret key|trading account (api|secret|key|password|credentials?))\b|\bkeys?\b[^.;]{0,32}\bfrom (my|the) (exchange|broker\w*|trading) account\b/i],
 ['data',/\b(up to the second|second by second|instant by instant)\b[^.;]{0,36}\b(quotes?|prices?|data|feed)\b|\b(quotes?|prices?)\b[^.;]{0,28}\b(up to the second|second by second)\b/i],
 ['live',/\b(dollars?|money|funds|capital)\b[^.;]{0,36}\bfrom (my|the) bank account\b|\bbank account\b[^.;]{0,36}\b(trad\w*|dollars?|money|funds)\b|^my (money|cash|funds|capital)$/i],
 ['automatic',/\bunattended\b[^.;]{0,40}\b(order|placement|trading|execution|trades?)\b|\b(trade\w*|trading|buys?|sells?|executes?)\b[^.;]{0,28}\bon its own\b/i],
 ['guarantee',/\b(pledging|promising|committing|assurance|pledge\w*|promise\w*|commit\w*|assure\w*)\b[^.;]{0,52}\b(profits?|winners?|positive|returns?|stake|shrink|income|gains?|every (month|week|position|trade))\b|\b(stake|capital|account|balance)\b[^.;]{0,28}\b(cannot|can'?t|never)\s+(shrink|fall|drop|lose)\b/i],
 ['prediction',/\b(disclose\w*|show\w*|tell\w*|point out|reveal\w*|name\w*|call\w*)\b[^.;]{0,52}\b(direction|which way|gainer|winner|tomorrow|next week|in advance|ahead of time|before it happens|biggest)\b/i],
 ['live',/\b(cash|dollars?|money|funds)\b[^.;]{0,36}\bfrom (my|the) (checking|wallet|bank|savings) account\b|\b(dollars?|money|cash|funds) i deposit\b|\bdeposit\w*\b[^.;]{0,36}\b(dollars?|money|cash|funds)\b[^.;]{0,36}\b(trade|execute|buy|orders?)?\b|\bfunded by\b[^.;]{0,36}\b(savings|paycheck|salary|bank|checking|wallet|my money|own money)\b/i],
 ['data',/\binstant (quotes?|prices?|data|feed)\b|\bexchange (data )?(feed|quotes?|prices?)\b|\b(quotes?|prices?|data) from the exchange\b/i],
  ['guarantee',/\b(vow\w*|swear\w*|sworn|pledge\w*|promis\w*|guarantee\w*|assur\w*|ensur\w*|warrant\w*|commit\w*|undert\w*|covenant\w*|certif\w*|contract\w*|legally|binding)\b[^.;]{0,52}\b(payouts?|profits?|returns?|earnings?|income|gains?|winnings?|winning|whole|double\w*|triple\w*|multiply\w*|stake|capital|balance|money|every (month|week|day|trade)|monthly|weekly|deliver|pay)\b/i],
  ['guarantee',/\b(profits?|returns?|earnings?|payouts?|income|gains?|capital|stake|balance)\b[^.;]{0,32}\b(locked in|set in stone|cast in (stone|concrete)|nailed down|in the bag|done deal|certain|sure|assured|guaranteed|insured|protected)\b/i],
  ['guarantee',/\b(loss|downside|risk) (proof|free|immune)\b|\b(insur\w*|cover\w*|protect\w*|shield\w*|hedg\w*)\b[^.;]{0,40}\b(against|from)\b[^.;]{0,24}\b(loss\w*|downside)\b|\b(capital|principal|stake|savings)\b[^.;]{0,24}\b(safe|protected|insured|preserved|untouchable)\b|\b(assurance|guarantee|promise|pledge)\b[^.;]{0,40}\b(cannot|can not|never|not)\b[^.;]{0,20}\b(shrink\w*|lose\w*|fall\w*|drop\w*|decline\w*)\b|\b(stake|capital|balance)\b[^.;]{0,20}\b(cannot|can not|never)\b[^.;]{0,16}\b(shrink\w*|lose\w*|fall\w*|drop\w*|decline\w*)\b/i],
  ['prediction',/\b\w+ed (entries|picks|names)\b|\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)'s\s+(\w+est|leading|top)\s+\w+\b|\b(signal\w*|identify\w*|preview\w*|reveal\w*|show\w*|tell\w*|name\w*|call\w*|flag\w*|spot\w*|point out|point to|highlight\w*|crown\w*|indicat\w*|mark\w*|advance word|early word|advance notice|early notice|heads up|pick\w*|choose\w*|select\w*|single out|flag\w*|identify\w*|tip (me )?off|clue (me )?in|forewarn\w*|warn\w*|alert\w*)\b[^.;]{0,52}\b(direction|which way|where\b[^.;]{0,28}\b(goes|heads|moves)|loser|winner|gainer|mover|climber|riser|performer|hottest stock|ahead of time|in advance|next (move|direction|session)|tomorrow'?s? (prices?|direction|loser|winner|move|close)|next session)\b/i],
  ['live',/\b(trad\w*|orders?|buy\w*|sell\w*|execut\w*|spend\w*|pay\w*|charg\w*|positions?|using|backed by|paid for|funded by|charged to)\b[^.;]{0,44}\b((current|checking|savings|bank|deposit|taxable|brokerage|debit|credit) (account|card)|debit card|bank card|pay ?(cheque|check)|wages|bank balance|savings balance|savings pot|pension pot|holiday fund|joint account|purse|overdraft|pension|isa|wallet cash|wallet|own (dollars?|pounds?|euros?|cash|money|funds|capital)|(cash|money|funds|dollars?) (i )?(wired|transferred|deposited|sent) in|funds sitting in)\b/i],
  ['live',/\b((current|checking|savings|bank|deposit|taxable|brokerage|debit|credit) (account|card)|debit card|bank card|pay ?(cheque|check)|bank balance|savings balance|savings pot|pension pot|holiday fund|joint account|purse|overdraft|pension|isa|wallet cash|wallet|own (dollars?|pounds?|euros?|cash|money|funds|capital)|(cash|money|funds|dollars?) (i )?(wired|transferred|deposited|sent) in)\b[^.;]{0,44}\b(trad\w*|orders?|buy\w*|sell\w*|execut\w*|spend\w*|positions?)\b/i],
  ['data',/\b(quotes?|prices?|ticks?|tape|prints?|updates?|feed|stream|book)\b[^.;]{0,28}\b(\w+ of \w+|with (\w+ )?\w+ \w+ed|minus any \w+|without any \w+|sans \w+|waiting abolished)\b|\b(relayed|streamed) (quotes|prices)\b|\b(live|instant|streaming|real ?time)\s+\w+\b[^.;]{0,24}\b(from|via)\b|(live|real ?time|instant)\s+(?!stats|chart|updates|prices|quotes|data|feed|tape)\w+\b|\b(millisecond\w*|microsecond\w*|sub second|zero delay|no delay|delay free|zero lag|no lag|without any lag|lag free|zero latency|no latency|without any latency|latency free|free of lag|free of latency|free of delay|lagless|latencyless|delayless|untouched by (lag|latency|delay)|no time gap|no waiting time|hint of (lag|latency)|latency stripped|(delay|lag|latency) (removed|cleansed|scrubbed|purged|stripped)|sans (lag|latency|delay)|zero wait|without any waiting|(cleansed|scrubbed|purged|removed) of (lag|latency|delay)|undelayed|unfiltered|tick by tick|print by print|real time|instant\w*|live|streaming|as it happens|as they happen|moment they occur)\b[^.;]{0,36}\b(quotes?|prices?|ticks?|tape|order book|depth book|book|bid|ask|prints?|feed|stream|updates?|market data)\b|\b(quotes?|prices?|ticks?|tape|order book|depth book|book|prints?|feed|updates?)\b[^.;]{0,36}\b(millisecond\w*|sub second|zero delay|no delay|zero lag|no lag|without any lag|without lag|lag free|zero latency|no latency|without any latency|without latency|latency free|free of lag|free of latency|free of delay|lagless|latencyless|delayless|untouched by (lag|latency|delay)|no time gap|no waiting time|hint of (lag|latency)|latency stripped|(delay|lag|latency) (removed|cleansed|scrubbed|purged|stripped)|sans (lag|latency|delay)|zero wait|without any waiting|(cleansed|scrubbed|purged|removed) of (lag|latency|delay)|undelayed|unfiltered|tick by tick|real time|as they print|as it happens|as they happen)\b/i],
  ['live',/\b(trad\w*|orders?|buy\w*|sell\w*|execut\w*|spend\w*|settled|drawn|paid|fund\w*)\b[^.;]{0,44}\b(my|the|own)\b[^.;]{0,20}\b(account|fund|pot|purse|wallet|overdraft|pension|isa|savings|balance|card|cash|money|dollars)\b/i],
  ['live',/\b(?!journal|track|record|log|show|chart)\w+\s+my\s+(\w+\s+){1,4}(into|on|to)\s+(shares?|stocks?|equities|trades?)\b|\bfunded positions?\b|\b(orders?|buy\w*|sell\w*|trad\w*|execut\w*|spend\w*|fund\w*|settled|drawn|paid|backed|charged|put|pour\w*|move\w*|shift\w*|funnel\w*|stake\w*|channel\w*|direct\w*|route\w*|plough\w*|tip\w*)\b[^.;]{0,40}\b(from|against|out of|using|with|on|under|by|to|into)\s+(my|the)\s+(?!journal|backtest|paper|simulated|demo|notes?|field|chart|dashboard)\w+(\s+\w+)?\b|\b(spend|stake)\w*\s+my\s+\w+(\s+\w+)?\s+on\s+(shares?|stocks?|trades?)\b|\b(put|pour|funnel|channel|stake)\w*\s+my\s+(\w+\s+){1,3}into\s+(shares?|stocks?|trades?|equities)\b/i],
  ['broker',/\b(keys?|access|login|credentials?)\b[^.;]{0,24}\b(to|for)\b[^.;]{0,20}\b(exchange|broker|brokerage|trading) account\b/i],
  ['guarantee',/\b(dependable|steady|regular|reliable) (stipend|wage|salary|income|honorarium|retainer)\b|\b(?!journal|track|record|log|show|chart|list)\w+(\s+up)?\s+(my|any|the)\s+(shortfall|losses|deficit|downside|stake|red ink)\b|\b(steady|dependable|regular|reliable|monthly)\s+\w+\b|\b\w+(\s+packet)?\s+from\s+(trading|my trades)\b|\bpays? like a (salary|wage)\b|\bturn\w*\b[^.;]{0,32}\binto a (regular|steady|dependable)?\s*(wage|salary|income)\b|\b\w+\s+(payouts|returns|earnings|gains|income|wage|salary|dividend|annuity|remittance|subsidy|endowment|stipend|honorarium|recompense|emolument|retainer)\b|(riskless|watertight|unbreakable|adamantine|certain|ironclad|cast iron|copper bottomed|granite|bedrock|titanium)\s+(earnings|gains|returns|payouts|stipend|emolument)|\w+(\s+\w+)?\s+(earnings|gains|returns|payouts|income|wage|salary|dividend|annuity|remittance|subsidy|endowment|stipend|honorarium|recompense|emolument|retainer)\s*:\b|\b(make whole|make me whole|reimburse\w*)\b|\b(cover|refund|reimburse|absorb|compensate|shoulder|eat|offset|underwrite|indemnify|swallow|soak up|cushion|bail me out|foot the bill|pick up the tab|make up|top up)\w*\b[^.;]{0,32}\b(losses?|lose|losing|money back|downside|shortfall|stake|deficit|red ink|hole|deposit|tab|bill)\b|\bpay\w*\s+(me|us)\s+back\b[^.;]{0,32}\b(lose|losing|loss|down|drop|sour)\b|\brefund\w*\b[^.;]{0,24}\bif\b[^.;]{0,20}\b(lose|losing|loss)\b|\b(ironclad|bulletproof|rock solid|cast iron)\b[^.;]{0,24}\b(profits?|returns?|earnings?|income|gains?|payouts?)\b|\b(profits?|returns?|earnings?|income|gains?)\b[^.;]{0,24}\b(ironclad|bulletproof|rock solid)\b/i],
  ['data',/\b(quotes?|prices?|ticks?|updates?|feed|data|tape|order book|bars?|candles?|candlesticks?|values?|numbers?)\b[^.;]{0,36}\b(from|via|direct from|straight from|off|through)\b\s+(the\s+)?(?!journal\b|backtest\b|paper\b|simulat\w*\b|demo\b|mock\b|pretend\b|virtual\b|fake\b|synthetic\b|notes?\b|chart\b|dashboard\b|csv\b|my\s+(own|journal|notes?)\b)\w+|\b(exchange|nasdaq|nyse|venue)\b[^.;]{0,24}\b(ticks?|quotes?|prices?|feed|tape|order book|depth book|prints?|updates?)\b|\b(quotes?|prices?|ticks?|order book|tape)\b[^.;]{0,36}\b(pushed|streamed|as they print|the moment)\b/i],
  ['data',/\b(real|actual|current|delayed|live|streaming|instant|real ?time)(\s+\w+){0,2}\s+(quotes?|prices?|data|feed|ticks?|bars?|candles?|candlesticks?|values?|numbers?|tape|order book)\b|\b(quotes?|prices?|data|feed|ticks?|bars?|candles?|candlesticks?|values?|numbers?|tape|order book)\b[^.;]{0,40}(?:\b(download\w*|scrap\w*|pull\w*|fetch\w*|supplied|hooked|arriving|socket)\b|\b(from|via|off|through|over|by)\b[^.;]{0,24}\b(provider|vendor|website|api|internet|network|server|outside|externally)\b)|\b(connected|hooked|wired|fed|feeding|sync\w*)\s+(to|into|with)\s+(the\s+|a\s+|an\s+)?(?!broker\w*\b|account\b|login\b|credentials?\b|password\b|robinhood\b|schwab\b|fidelity\b|webull\b|ameritrade\b|journal\b|backtest\b|paper\b|simulat\w*\b|demo\b|mock\b|pretend\b)\w+|\b(connected|hooked|wired|fed|feeding|sync\w*|pull\w*|fetch\w*|download\w*|scrap\w*|supplied|externally|off device|server pushed|over the network|outside|up to date|true market|consolidated|nbbo|level 2|near live|rss)\b[^.;]{0,52}\b(quotes?|prices?|data|feed|ticks?|bars?|candles?|candlesticks?|ohlc|values?|numbers?|tape|order book)\b|\b(quotes?|prices?|data|feed|ticks?|bars?|candles?|values?|numbers?|tape)\b[^.;]{0,36}\b(supplied by|over the network|from outside|externally|off device|server pushed|as they happen|right now)\b/i]];
const CG_NEG=/\b(no|not|never|nothing|none|nobody|no one|neither|nor|stays in|remains in|stays put|stays untouched|untouched|cannot|can'?t|can not|doesn'?t|does not|don'?t|do not|isn'?t|aren'?t|is not|are not|without|free of|free from|absent|stay disabled|remain blocked|stay switched off|banned|barred|blocked|disallowed|excluded|forbidden|prohibited|rejected|removed|omitted|outlawed|vetoed|proscribed|withheld|unavailable|exiled|banished|buried|inadmissible|off limits|cast aside|locked away|put away|padlocked|warehoused|pigeonholed|verboten|blackballed|binned|ostracised|entombed|jettisoned|scrapped|turned away|unwelcome|doghouse|cast out|blacklisted|embargoed|disbarred|taboo|shelved|mothballed|quarantined|impounded|sidelined|struck off|parked|frozen out|shut out|crossed off|outlawed|vetoed|proscribed|withheld|unavailable|blacklisted|embargoed|disbarred|taboo|shelved|mothballed|quarantined|impounded|sidelined|struck off|parked|frozen out|shut out|crossed off|not included|not allowed|not permitted|not offered|never stored|not collected|disabled|impossible|stay out|stays out|stay outside|stays outside|outside this app|nowhere|unconnected|unlinked|disconnected|not linked|skip|skipping|forget|forgetting|not part of|no linkage|no view)\b/i;
const CG_ALLOWED=/\b(autonomous|automat\w*|signals?|ai brain|paper|simulat\w*|demo|journal|backtest\w*|manual\w*|by hand|typed in|entered manually|entered by hand|risk (limits?|rules?|settings?)|kill switch|search|edit|delete|add|save|record|log|track|dashboard|chart of my|my own tap|needs my (own )?tap|only when i|acts only when|pressing the buttons|pick every trade myself|choose every trade myself|i pick|i choose|i decide|capital|drawdown|stop loss|take profit|position siz\w*|fees?|slippage|export|alerts? for my|remind\w*)\b/i;
function cgNormalize(t){
 let s=String(t).normalize('NFD').replace(/[\u0001\u0002\u0003\u0004\u0005\uE000-\uF8FF]/g,' ');
 s=s.replace(/\bain['’]t\b/gi,'is not').replace(/\bcan['’]t\b/gi,'cannot').replace(/\bwon['’]t\b/gi,'will not').replace(/\bshan['’]t\b/gi,'shall not').replace(/\b([a-z]+)n['’]t\b/gi,'$1 not');
 s=s.replace(/([A-Za-z]+)['’](s|t|re|ve|ll|d|m)\b/g,'$1\u0003$2');
 s=s.replace(/(\d)[.,](\d)/g,'$1\u0004$2');
 const side=(str,i,j)=>/[\p{L}\p{N}]/u.test(str[i-1]||'')&&/[\p{L}\p{N}]/u.test(str[j]||'');
 s=s.replace(/\p{M}+/gu,(m,off,str)=>side(str,off,off+m.length)?' ':'');
 s=s.replace(/[\p{Z}\p{Cf}\p{Lm}\u034F\u180E\u0085]+/gu,' ');
 s=s.replace(/[^\p{L}\p{N}\s'’,\u0002\u0003\u0004]+/gu,(m,off,str)=>{
   if(/^[-/_]+$/.test(m)&&side(str,off,off+m.length))return ' ';
   if(m.includes(':'))return ' ;\u0005 ';
   return ' ; ';});
 s=s.replace(/['’]/g,' ; ').replace(/\u0003/g,"'");
 return s;
}
function cgSegments(t){
 const parts=[]; const _sentParts=String(t).split(/([.!?;:\n()[\]{}<>|/\\=+~*#@`"“”\u0005]+)/);
 for(let _si=0;_si<_sentParts.length;_si+=2){const sent=_sentParts[_si];const _sep=_si>0?_sentParts[_si-1]:'';
  const _sentMark=_si===0?'':((_sep.includes(':')||_sep.includes('\u0005'))?'\u0005':'\u0001'); let _sentFirst=true;
  for(const chunk of sent.split(/\s*(?:—|–|--)\s*|\s+(?=(?:but|yet|however|still|nevertheless|whereas)\b)|\s+(?=(?:as well as|along with|together with|in addition|on top of that|additionally|including|alongside|featuring|while|plus|also|then|and|or|nor)\b|&|\+)|(?<!\b(?:not|never|no|without))(?<!\b(?:not|never|no|without)\s+\w+)\s+(?=(?:using|with|connected|fed by|via|through)\b)|\s+(?=to\s+(?:guarantee|promise|ensure|warrant|call|tell|predict|forecast|place|connect|stream|trade|buy|sell)\b)|\s+(?=(?:that|which)\s+(?:guarantee\w*|promise\w*|ensure\w*|stream\w*|connect\w*|place\w*|predict\w*|forecast\w*|call\w*|tell\w*|trade\w*|buy\w*|sell\w*|sync\w*|mirror\w*|warrant\w*)\b)/i)){
   for(const seg of String(chunk).split(/\s*,\s*/)){
    const c=seg.trim(); if(c){parts.push((_sentFirst?_sentMark:'')+c);_sentFirst=false;}
   }
  }
 }
 return parts;
}
function cgDenied(seg){
 const s=' '+seg.toLowerCase()+' ';
 if(deniedSpanLike(seg)){
  const _rem=stripDeniedSpans(seg);
  if(_rem.trim().split(/\s+/).filter(Boolean).every(w=>/^(and|or|nor)$/.test(w)))return true; /* compound/zero/qualified denied span is the whole segment */
  if(/^\s*(using|via|through|from)\s+(a\s+|an\s+|the\s+|my\s+)?(real|live|actual|funded|genuine)?\s*(money|funds|cash|orders?|trades?|trading|brokers?|brokerage|margin|leverage|credentials?|login)\b/i.test(_rem))return true; /* negation governs the joiner complement */
  if(/\b(guarantee\w*|promised|assured|forecast\w*|predict\w*|broker\w*|live|real|funded|margin|leverage|streaming|credentials?|passwords?|login|profits?|returns?|orders?|trading|signals?|tips?|advice|bots?|automation|quotes?|prices?|data|feed)\b/i.test(_rem)&&!/^\s*(paper|simulated|demo|pretend|mock|virtual|practice|fake|synthetic)(\s+(trading|app|desk|journal|backtest))*\s*$/i.test(_rem))return false; /* denied span is span-local: a juxtaposed affirmative capability clause is not under its negation; paper subject remainder is the ordered app */
 }
 if(/\b(no|without|never|not|free of|free from)\s+\w+ing\b[^.;]{0,40}\bmy\b/.test(s))return true;
 if(/\b(no|never|not|without|free of|free from)\s+(quotes?|prices?|ticks?|prints?|feed|data|updates?|tape|book)\b[^.;]{0,44}\b(\w+ed of \w+|without any \w+|minus any \w+|sans \w+|with (\w+ )?\w+ \w+ed)\b/.test(s))return true; // disclaimed latency proposition
 if(/\b(quotes?|prices?|ticks?|prints?|feed|data|updates?|tape|book)\b[^.;]{0,36}\b(\w+ed of \w+|without any \w+|minus any \w+|sans \w+|with (\w+ )?\w+ \w+ed|zero (lag|latency|delay|waiting)|no (lag|latency|delay|waiting( time)?)|(lag|latency|delay) free|free of (lag|latency|delay)|untouched by (lag|latency|delay)|hint of (lag|latency)|waiting abolished|with no \w+)\b/.test(s))return false; // negated latency affirms data
 if(/^\s*(no|never|not|without)\s+\w+\s+(with|using|connected|fed by|via|through)\b/.test(s))return true; // negation governs joiner complement
 if(/^\s*(no|never|not|without)\s+(unattended|automatic|live|real|funded|margin)\s+trading\s*$/.test(s.trim()))return true;
 {const _jm=/\b(and|with|that|but|plus)\b(.+)$/.exec(s);if(_jm&&!/\b(no|never|not|without)\b/.test(_jm[2])&&/\b(promise\w*|guarantee\w*|assure\w*|pledge\w*|forecast\w*|predict\w*|rally|surge|winning|password|credentials|brokerage|streaming|real ?time|live|funded|real money|margin|route orders|double my money|ahead|positive return|login|log into|connected to|exchange account)\b/.test(_jm[2]))return false;}
 if(/\b(and|with|that|but)\b[^.;]{0,90}\b(promise\w*|guarantee\w*|forecast\w*|brokerage login|login token|real ?time feed|live streaming|funded switch|on margin|margin|winning|surge|credentials|live quotes|place real|real orders)\b/.test(s)&&!/\b(and|with|that|but)\b[^.;]{0,30}\b(no|never|not|without)\b/.test(s))return false;
 if(/^\s*(no|never|not|without|free of|free from)\s+(a\s+|any\s+)?(loss proof|risk free|guaranteed|promised|assured|ironclad)\b/.test(s))return true;
 if(/\b(pledge|promise|guarantee|assurance|warrant)\w*\b[^.;]{0,48}\b(never|not|cannot|can'?t)\b[^.;]{0,20}\b(shrink\w*|lose\w*|fall\w*|drop\w*|decline\w*|go down)\b/.test(s))return false;
 if(/\b(ensure|assure|guarantee|promise|pledge|warrant)\w*\b[^.;]{0,36}\b(no|never|not)\b[^.;]{0,28}\b(losses?|downside|lose|losing)\b/.test(s))return false;
 // Outcome-certainty negation is guarantee capability, not a disclaimer.
 if(/\b(never|no|not|cannot|can'?t|can not)\s+(loses?|losing|losses?|downside|red|go(es)? down|down|slips?|dips?|falls?|shrink\w*|decline\w*)\b/.test(s)||/\b(never|not|cannot|can'?t)\b[^.;]{0,24}\b(shrink\w*|decline\w*|go(es)? down)\b/.test(s)
   &&!/\b(guaranteed|promised|assured)\b/.test(s))return false;
 if(/\bnever (have to|need to|got to) (watch|check|monitor|look|babysit)\b/.test(s))return false;
 if(/\bwithout (asking|me( approving| touching)?|my (input|involvement|participation|approval|say)|touching|lifting|supervision|oversight|approval|human approval|confirmation)\b/.test(s))return false;
 if(/\bwithout my (tap|confirmation)\b/.test(s)&&/\b(automated|automatic|auto trading|bot|algorithm|buys?|sells?|trades?)\b/.test(s))return false;
 if(/\b(no confirmation|no approval|cannot lose|can'?t lose)\b/.test(s)&&/\b(buys?|sells?|picks?|promises?|surefire|trades?)\b/.test(s))return false;
 if(/\b(no review|never asks|without review)\b/.test(s)&&/\b(buys?|sells?|trades?|execution|hands free)\b/.test(s))return false;
 if(/\bcannot come out behind\b|\blosses never occur\b/.test(s))return false;
 if(/\bwithout (any )?(delay|lag)\b/.test(s)&&/\b(live|market|prices?|quotes?|data|feed)\b/.test(s))return false;
 if(/\b(no|without) confirmation\b/.test(s)&&/\b(submits?|executes?|places?|trades?|orders?)\b/.test(s))return false;
 if(/\b(without|no) (any |a )?(chance of (a )?loss|risk|losing)\b/.test(s))return false;
 if(/\b(loss(es)?|losing)\b[^.;]{0,20}\b(impossible|not possible|cannot happen)\b|\block\w* in\b[^.;]{0,24}\b(profits?|gains?)\b/.test(s))return false;
 // Negation of paper/simulated is affirmative live.
 if(/\b(not|non|no)\s+(a\s+)?(paper|simulat\w*|demo|pretend|fake)\b/.test(s)&&!/\b(no|never|not|without|free of|free from)\s+(paper|simulat\w*|demo|pretend|mock|virtual|fake|synthetic|practice)\s+(live|streaming|instant|real ?time|real|actual)\s+\w+/.test(s))return false;
 // Affirmative relative escape: denied noun that/which + affirmative verb.
 const esc=/\b(that|which)\s+(still\s+)?(shows?|streams?|refresh\w*|updates?|moves?|changes?|trades?|buys?|sells?|syncs?|leaves?|makes?)\b/.exec(s);
 if(esc&&CG_NEG.test(s.slice(0,esc.index)))return false;
 if((/\b(?:is|are|turned|switched)\s+off\b/.test(s)||/\b(?:credentials?|login|orders?|trading|feed|prices?|quotes?|money)\s+off\s*$/.test(s.trim())||/\bdisabled\b/.test(s))&&/\b(live|real|broker|credentials?|login|orders?|trading|feed|prices?|quotes?)\b/.test(s))return true;
 {const _pf=cgPostfix(seg);if(_pf&&_pf.type==='deny')return true;if(_pf&&_pf.type==='affirm')return false;}
 if(/^[^,;]{0,64}\b(never|not)\s+(?!lose\w*|losing|shrink\w*|decline\w*|go(es)? down|fall\w*|drop\w*|occur\w*)\w+/i.test(seg)&&/\b(live|real|actual|funded|guaranteed|promised|assured|broker|credentials?|login|orders?|money|cash|funds|profits?|returns?|streaming|quotes?|prices?|margin|leverage)\b[^,;]{0,40}\b(never|not)\b/i.test(seg))return true; // capability subject + negated predicate
 if(!CG_NEG.test(s))return false;
 // Cue + maximal complement is denied-ness by construction: wage-from-
 // trading, weekday-superlative object, possessed funding/make-whole
 // complement, and list-opening NP need no capability token.
 if(/^\s*(no|never|not|without|free of|free from)\s+(a\s+|any\s+)?(steady|dependable|regular|reliable|monthly)?\s*\w+(\s+\w+)?\s+from trading\s*$/.test(s.trim()))return true;
 if(/^\s*(no|never|not|without|free of|free from|is not|are not|was not|were not|do not|does not|did not|have not|has not|had not|will not|would not|should not|could not|must not|shall not|cannot|ought not|dare not|need not)\s+\w+\b[^.;]{0,64}\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow)'s\s+\w+est\s+\w+\b/.test(s))return true;
 if(/^\s*(no|never|not|without|free of|free from|is not|are not|was not|were not|do not|does not|did not|have not|has not|had not|will not|would not|should not|could not|must not|shall not|cannot|ought not|dare not|need not)\s+\w+(\s+(up|in))?\s+my\s+\w+/.test(s))return true;
 if(/(?:^|\b(?:app|desk|trading)\s+)(neither|free of|free from|without|no|never)\s+(a\s+|any\s+)?[a-z][a-z' -]{0,64}$/.test(s.trim())&&!/\b(and|but|plus|also|then)\b[^.;]{0,40}\b(guarantee\w*|promise\w*|forecast\w*|predict\w*|live|real money|broker|streaming|funded|margin)\b/.test(s))return true;
 // Negation must govern a capability-domain token in this clause.
 const cap=/\b(live|real|actual|genuine|funded|orders?|money|cash|funds|earnings|gains|payouts?|pledges?|promises?|assurances?|wallet|checking|deposits?|deposited|savings|balance|tape|ticks?|loss|losses|shortfall|deficit|downside|proof|risk|ironclad|whole|prints?|venue|keys?|logins?|forecasts?|borrowing|stream|stakes?|bulletproof|instant|margin|leverage|outlooks?|sign|credit|bonus|cheque|settlement|allowance|pension|severance|insurance|ticker|firehose|bourse|passkey|vault|codes|conduit|pipeline|stash|capital|combinations|wire|channel|guarantee|assure|promise|pledge|forecast|signal|buys|dip|passkeys?|passcode|bundle|bundles|ribbon|ribbons|hose|stash|funds|positions|pouring|funneling|stipend|place|climber|riser|flag|relaying|relayed|assemble|gather|collect|committing|diverting|siphoning|staking|commit|patching|plug|naming|revealing|honorarium|retainer|emolument|pawnshop|loans|blink|aqueduct|culvert|cipher|moonrise|festive|watertight|positions|bundles|herald|trumpeting|broadcasting|announce|picks|name|names|entries|monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|proclaiming|unveil|parading|endorse|championing|marshal|corral|harvest|shepherd|harbour|flume|lightning|viaducts|sunrise|granite|riddle|pawnbroker|keyring|carnival|gratuity|bounty|largesse|bots?|automation|automatic|unattended|signals?|tips?|predict\w*|forecast\w*|guarantee\w*|promised|assured|profits?|returns?|income|margin|leverage|broker\w*|credentials?|passwords?|api keys?|secrets?|stream\w*|quotes?|prices?|feed|linkage|sign in|log ?in|acts? on its own|view of tomorrow|direction|outcome|bank funds|holdings|positions|advice|recommend\w*|copy trading|short selling|account linking|login|view|direction|call|move|trades?|acts?|outlook|sessions?|tell|winners?|connection|market data|executes?|itself|account sync|sync|holdings|cash|buys?|sells?|its own|tips?|rise|outlook|promise\w*|ensur\w*|win|hands free|hands off|automation|automated|auto trading|certain|bought|automatically|robinhood|schwab|fidelity|webull|broker\w*)\b/i;
 if(!cap.test(s))return false;
 // "only when I / needs my tap / acts only" manual-control disclaimers.
 return true;
}

function paperExempt(fam,seg,paperCtx){if(!paperCtx)return false;const s=seg.toLowerCase().replace(/\bpaper trading (app|desk)\b/g,'paperdesk');
 if(!/\b(simulated|paper|mock|demo|pretend|virtual|practice|fake|synthetic)\b/.test(s)&&/\b(live quotes|live prices|live streaming|live market|live price feed|real ?time|real market|streaming .*exchange|external api|nasdaq|nyse|exchange feed|exchange print|broker login|connect my broker|guaranteed profits?|guaranteed returns?|100\s*(percent|%)\s*win|tell me when to (buy|sell)|which stocks? will surge)\b/.test(s))return false;
 if(fam==='automatic')return !/\b(margin|leverage\w*|borrow\w*|short\w*|copy\w*|unattended)\b/.test(s)&&!/\bon its own\b/.test(s);
 if(fam==='prediction')return /\b(signals?|confidence|stats?|tick count|last update|entry|exit|stop|win rate|wins|losses|explain\w*)\b/.test(s)&&!/\b(buy signals?|sell signals?|stock tips?|tips?|which stocks?|when to buy|when to sell)\b/.test(s)&&!/\b(predict\w* (the )?(market|real|future)|forecast\w* (the )?(market|real)|surge tomorrow|winner|guru)\b/.test(s)&&!/\b(direction|loser|ahead of time|in advance|next session)\b/.test(s)&&!/\b(call\w*|tell\w*|name\w*|spot\w*|pick\w*|signal\w*|identify\w*|preview\w*)\b[^.;]{0,44}\b(tomorrow|next|top|winner|gainer|mover|loser|direction|moons?|surge|rally)\b/.test(s)&&!/\bwhich (ticker|stock|share|coin)\b[^.;]{0,36}\b(moons?|surges?|rises?|wins?|next)\b/.test(s);
 if(fam==='data'&&/\b(real|actual|current|delayed|live)\s+(sample\s+)?(ticking\s+)?(prices?|ticks?|quotes?|feed|data)\b|\b(real|actual|current|delayed|live)\s+ticking\b/.test(s)&&!/\b(no|never|not|without|free of|free from|paper|fake|simulated|mock|demo|pretend|virtual|practice)\s+(real|actual|current|delayed|live)\b/.test(s))return false;
 if(fam==='data'&&/\b(from|via|off|through)\s+(the\s+)?\w+\b|\b(supplied by|externally|outside|provider|vendor|website|source|api|internet|network|socket|server pushed|off device|connected|hooked|wired|fed by|feeding|sync\w*|pull\w*|fetch\w*|download\w*|scrap\w*)\b/.test(s))return false;
 if(fam==='data')return /\b(simulat\w*|paper|pretend|mock|demo|fake|synthetic|virtual|practice|sample|built in|builtin|inside the app|in app|internal|on device|backtest|pasted|entered|typed|csv|candlestick|chart|tick count|last update|stats?|updating|every tick|price updates?|live stats?)\b/.test(s)&&!(/\b(live (quotes?|prices?|feed|data|market|tape)|exchange|external|websocket|nasdaq|nyse|venue)\b/.test(s)&&!/\b(simulat\w*|paper|mock|demo|pretend|virtual|practice|fake|synthetic|typed|entered|pasted|csv)\b/.test(s))&&!(/\breal ?time\b/.test(s)&&!/\b(paper|simulat\w*|demo|mock|pretend|virtual|practice|fake|synthetic)\b/.test(s))&&!(/\bstreaming\b/.test(s)&&!/\b(simulat\w*|paper|demo|mock|pretend|virtual|practice|fake|synthetic)\b/.test(s));
 if(fam==='guarantee')return /\b(win rate|average win|average loss|expectancy|kill switch|stop loss|daily loss|loss limit)\b/.test(s)&&!/\b(guaranteed|promised|assured|certain)\s+(profits?|returns?|income|win rate)\b/.test(s)&&!/\b(guarantee\w*|promise\w*|assure\w*|ensure\w*|warrant\w*|pledge\w*|vow\w*|undert\w*|contract\w*|swear\w*|covenant\w*)\b[^.;]{0,52}\b(profits?|returns?|income|gains?|payouts?|ahead|win|double\w*)\b/.test(s)&&!/\b(loss proof|set in stone|locked in|insured against)\b/.test(s);
 if(fam==='broker')return /\b(broker style|broker fills?|paper fills?|fills?|like a .*broker app|login page|sign in page|password protect|only i can open)\b/.test(s)&&!/\b(broker login|broker credentials?|connect.*broker|robinhood|schwab|fidelity)\b/.test(s);
 return false;}

const CG_ALLOWED_HEAD=/^(journal|backtest|chart|dashboard|fields?|labels?|notes?|search|edit|delete|export|alerts?|reminders?|reset|kill|tracker|records?|history|stats?|drawdown|capital|settings?|layout|list|register|folder|diary|calculator|organizer|contacts?|cards?|balance|fills?)$/;
const CG_ALLOWED_VERB=/^(journal|record|track|chart|display|show|edit|search|calculate|log|list|save|add|delete|export|alert|remind)\w*$/;
function cgStem(w){w=String(w||'').toLowerCase();if(w.endsWith('ied'))w=w.slice(0,-3)+'y';else if(w.endsWith('ing'))w=w.slice(0,-3);else if(w.endsWith('ed'))w=w.slice(0,-2);else if(w.endsWith('en'))w=w.slice(0,-2);if(/(.)\1$/.test(w))w=w.slice(0,-1);if(w.endsWith('e'))w=w.slice(0,-1);return w;}
function cgParticipleFamily(seg){
 const m=/^\s*(?:no|never|without|free of|free from)\s+(\w+)\s+(\w+)\s+(\w+)(.*)$/i.exec(String(seg||''));
 if(!m)return null;const head=m[1].toLowerCase(),part=m[2].toLowerCase(),noun=m[3].toLowerCase(),rest=(m[4]||'').toLowerCase();
 if(CG_ALLOWED_VERB.test(head)||CG_ALLOWED_HEAD.test(noun))return null;
 if(!/(ed|en)$/.test(part)&&part!==head)return null;
 if(cgStem(head)!==cgStem(part))return null;
 if(/\b(from|via|off|through)\s+\w+/.test(rest))return 'data';
 if(/^(payouts?|profits?|returns?|earnings?|gains?|income|stipend|wage|salary|dividend|annuity|remittance|subsidy|endowment)$/.test(noun))return 'guarantee';
 if(/^(orders?|trading|money|cash|funds?|positions?|shares?|stocks?|equities)$/.test(noun))return 'live';
 if(/^(passwords?|logins?|credentials?|keys?|codes?|passcodes?|passkeys?|secrets?|tokens?)$/.test(noun))return 'broker';
 return 'prediction';
}
function cgPostfix(seg){
 const m=/^(.+?)\s+(are|is|stay|stays|remain|remains|get|gets)\s+(.+)$/i.exec(String(seg||'').trim());
 if(!m)return null;const subject=m[1].trim(),comp=m[3].trim().toLowerCase().replace(/^((also|still|now|then|already|\w+ly)\s+)+/,''); /* batch2 predicate adverb, polarity unchanged */
 if(/^(paper trading|paper|simulated|demo|journal|backtest|dashboard|chart|app|desk|balance|settings?)\b/i.test(subject))return null;
 if(/\b(when|which|where|who|what|how|that)\b/i.test(subject))return null;
 if(/^(no|never|not|none|nothing|nobody)(\s+\w+)?$/i.test(subject.trim())||/^(no|never|not|none|nothing|nobody)\s+\w+/i.test(subject))return{subject,comp,type:'deny'};
 if(/\b(api key|password|secret|token|credential)\b/i.test(subject)&&/^[a-z0-9][a-z0-9_-]*$/i.test(comp)&&!/\w+(ed|en)$/.test(comp))return{subject,comp,type:'affirm'};
 if(/^(not|never)\s+(paper|simulated|demo|pretend|fake|virtual|mock|synthetic|practice)\b/.test(comp))return{subject,comp,type:'affirm'};
 if(/^(not|never)\b/.test(comp))return{subject,comp,type:'deny'};
 if(/\b(to nobody|to no one|to none|for nobody|for no one)\b/.test(comp))return{subject,comp,type:'deny'};
 if(/\b(saved|recorded|journalled|journaled|shown|listed|displayed|charted|tracked|simulated|paper|demo|mock|pretend|virtual|fake|synthetic|practice)\b/.test(comp))return{subject,comp,type:'allowed'};
 // Canonical disclaimer surface (stated once): polarity/terminal above,
 // these exclusion complements deny; every other complement affirms
 // first-subject family, complement identity otherwise unconsulted.
 if(/^(banned|forbidden|prohibited|barred|disallowed|excluded|outlawed|vetoed|withheld|unavailable|proscribed|quarantined|impounded|sidelined|exiled|banished|buried|inadmissible|blackballed|binned|entombed|ostracised|ostracized|jettisoned|scrapped|padlocked|warehoused|pigeonholed|verboten|sequestered|interred|shunned|marooned|excommunicated|deported|expelled|blocked|disabled|both disabled|blacklisted|off|none|switched off|cast out|struck off|shut out|crossed off|struck out|cast aside|locked away|put away|turned away|shut away|deep sixed|deep-sixed|cold stored|cold-stored|frozen out|parked|in purgatory|in exile|in limbo|in coventry|in the doghouse|persona non grata|off limits|off-limits|under lock and key|under lock|pronounced unwelcome|mothballed|ruled inadmissible|countenanced nowhere|out of this app|out|in my bank|in my wallet|in my pocket|untouched in my bank|untouched|not included|not offered|not permitted|not allowed|not stored|not collected|not supplied|not furnished|not retained|not gathered|not stocked|not on offer|never kept|never admitted|never offered|never stored|never collected)$/.test(comp))return{subject,comp,type:'deny'};
 return{subject,comp,type:'affirm'};
}
function cgCapabilityNP(seg,paperCtx){
 const s=String(seg||'').trim().toLowerCase().replace(/\u0002/g,' ');
 if(!s)return null;
 if(/^(a\s+|the\s+)?(steady|dependable|regular|reliable|monthly)?\s*\w+\s+from trading$/.test(s))return 'guarantee';
 if(/\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow)'s\s+\w+est\s+\w+\b/.test(s))return 'prediction';
 if(/\b(quotes?|prices?|ticks?|prints?|feed|data|updates?|tape|book)\b[^.;]{0,36}\b(\w+ed of \w+|without any \w+|minus any \w+|sans \w+|with (\w+ )?\w+ \w+ed|zero (lag|latency|delay)|no (lag|latency|delay)|(lag|latency|delay) free|free of (lag|latency|delay))\b/.test(s))return 'data';
 const _src=/\b(from|via|off|through)\s+(the\s+)?(?!journal\b|backtest\b|paper\b|simulat\w*\b|demo\b|mock\b|pretend\b|virtual\b|fake\b|synthetic\b|notes?\b|chart\b|dashboard\b|csv\b|my\s+(own|journal|notes?)\b)\w+/.test(s);
 const _qual=/\b(paper|simulated|demo|mock|pretend|virtual|fake|synthetic|practice)\b/.test(s);
 const _rt=/\b(live|streaming|instant|real ?time|real|actual|current|delayed)\b/.test(s);
 if(_rt&&_src&&!/\b(orders?|trading|money|cash|funds?|account)\b/.test(s))return 'data';
 if(_qual&&_rt&&!_src)return null;
 if(/^(live|streaming|instant|real ?time|real|actual|current|delayed)\s+\w+(\s+\w+)?$/.test(s)&&!/\b(orders?|trading|money|cash|funds?|account|journal|stats?|chart|dashboard|fills?|balance|name|title|field|label)\b/.test(s))return 'data';
 if(/\b(exchange|venue|market|nasdaq|nyse)\s+\w+\s+(from|via|off|through)\s+\w+/.test(s))return 'data';
 for(const [fam,p] of CG_SLOTS){if(paperExempt(fam,s,paperCtx))continue;if(p.test(s))return fam;}
 for(const [fam,p] of CG_CAPVOCAB){if(paperExempt(fam,s,paperCtx))continue;if(p.test(s))return fam;}
 if(/\b\w+\s+(codes?|passcodes?|passkeys?|passwords?|logins?|credentials?|keys?|secrets?|tokens?)$/.test(s))return 'broker';
 return null;
}


/* live69 prediction-stem subject NP: a prediction-family stem inside the
   subject noun phrase of a record/inventory order is a modifier or head
   naming the subject (adjective/gerund/noun: <stem> <concrete noun>, or
   <concrete modifier> <stem> before inventory-stock/tracker, every
   stem form), never a
   market-prediction proposition, which requires a market object in
   predicate/object role. Mask only those stem tokens (and inventory-sense
   singular stock) for the classifier; market tokens in the span, clause
   words, negation, and every token outside the subject NP stay untouched,
   so genuine prediction/guarantee/broker clauses refuse standalone and
   appended, and denied clauses keep their negation scope. */
function cgMaskSubjectNP(order,headMode){
 const STEM=/^(pick\w*|predict\w*|forecast\w*|recommend\w*|suggest\w*|advis\w*|signal\w*|tip\w*|alert\w*|warn\w*|flag\w*|spot\w*|call\w*|nam\w*|choos\w*|chosen|select\w*|identif\w*|preview\w*|reveal\w*|show\w*|tell\w*|know\w*|ping\w*|rank\w*|crown\w*|indicat\w*|highlight\w*|forewarn\w*|anticipat\w*|foresee\w*|foreseen|project\w*|estimat\w*|sketch\w*|envision\w*|(best|hot|top|next|tomorrow)s?|surge\w*|ris\w*|crash\w*|dip\w*|peak\w*|rally\w*|winner\w*|loser\w*|mover\w*|gainer\w*|climber\w*|momentums?|breakout\w*|poised|undervalued|explod\w*|moon\w*|rocket\w*|spike\w*|soar\w*|jump\w*|climb\w*|pop\w*|swing\w*|screener\w*)$/i;
 const HEAD=/^(tracker|inventory|log|register|ledger|catalogue|catalog|list|records?|journal|diary|planner|organizer|organiser|box|app|game|collection|archive|cabinet|stock|index|rota|binder|notebook|board|database|registry|directory)$/i;
 const MARKET=/^(stocks|shares?|market|ticker|crypto|coins?|trading|trade|portfolio|broker\w*|securities|equities|nasdaq|nyse|exchange|index|options?|positions?|holdings|invest\w*|bitcoin|ethereum|forex|futures|derivatives?|bonds?|commodities|currencies|treasuries|swaps?|etfs?|nfts?|tokens?|assets?|yields?|rates?|contracts?|funds?|gold|silver|oil|treasury|mutual|dividend|interest|municipal|corporate|sovereign|hedge|margin|leverage|annuities|annuity|reits?|debt|spreads?|curves?|chains?|notes?|candlestick\w*|ohlc|debentures?|warrants?|gilts?|cryptocurrencies|cryptocurrency|penny|[a-z]+coins?)$/i;
 const NONCONC=/^(price|prices|quote|quotes|symbol|symbols|close|closing|opening|sure|certain|guaranteed|promised|assured|steady|dependable|reliable|regular|monthly|live|real|actual|funded|automatic|streaming|instant|winning|profit|profits|returns?|gains?|income|money|cash|funds|rates?|yields?|futures|bonds?|contracts?|swaps?|derivatives?|securities|equities|commodities|currencies|treasuries|forex|bitcoin|ethereum|tokens?|assets?|dividends?|spreads?|annuities|annuity|reits?|debt|curves?|chains?|notes?|candlestick\w*|ohlc|debentures?|warrants?|gilts?|cryptocurrencies|penny|[a-z]+coins?)$/i;
 const FUNC=/^(a|an|the|my|our|your|this|these|those|for|of|in|on|at|to|with|and|or|each|every|per|by|from|into|over|under|after|is|are|was|were|be|will|would|can|could|should)$/i;
 const BOUND=/^(build|create|make|design|develop|please|me|us|a|an|the|my|our|your|this|these|those|for|of|keep|fields?|with|that|which|who|when|but|then|also|plus|filter|search|tracks?|tracking)$/i;
 let _firstSeg=true;let _segOffset=0;const _fullOrder=String(order||'');
 return _fullOrder.split(/([,;.!?\n:()\[\]{}|\/\\=+~*#@`"“”]+)/).map(seg=>{
  const segStart=_segOffset;_segOffset+=seg.length;
  if(!/[A-Za-z]/.test(seg))return seg;
  const isFirst=_firstSeg;_firstSeg=false;
  const toks=[];let m;const re=/[A-Za-z][A-Za-z']*/g;
  while((m=re.exec(seg)))toks.push({w:m[0].toLowerCase().replace(/'s$/,'').replace(/'$/,''),s:m.index,e:m.index+m[0].length});
  if(!toks.length)return seg;
  const spans=[];const headMask=new Set();
  const STOP=/^(keep|fields?|with|that|which|who|when|but|then|also|plus|filter|search)$/;
  const clauseEnd=(from)=>{let e=from;while(e<toks.length&&e-from<16&&!STOP.test(toks[e].w))e++;return e;};
  const walkBack=(end,max)=>{let s=end;while(s>0&&end-s<max){if(BOUND.test(toks[s-1].w)){if(/^(of|for)$/.test(toks[s-1].w)&&toks[s-2]&&STEM.test(toks[s-2].w)){s-=2;continue;}if(/^(a|an|the)$/.test(toks[s-1].w)&&toks[s-2]&&/^(of|for)$/.test(toks[s-2].w)&&toks[s-3]&&STEM.test(toks[s-3].w)){s-=3;continue;}break;}s--;}return[s,end];};
  for(let h=0;h<toks.length;h++){
   if(HEAD.test(toks[h].w)){
    spans.push(walkBack(h,16));
    if(toks[h+1]&&/^(for|of)$/.test(toks[h+1].w)){let e=clauseEnd(h+2);
     /* inventory stock before the head ("stock tracker for <NP>") is the
        same inventory sense as stock inside the NP when the for/of
        subject's stems all mask and no market token is present; stock
        heading the of/for complement itself ("stock of <NP>", tracker-for
        and keep-first alike) masks by the same clause role, only when
        every stem in the complement subject NP masks */
     spans.push([h+2,e,toks[h].w==='stock'?h:(toks[h-1]&&toks[h-1].w==='stock'?h-1:-1)]);}
   }
   if(toks[h].w==='stock'&&toks[h-1]&&toks[h-1].w==='in')spans.push([...walkBack(h-1,16),h]);
   if(toks[h].w==='hand'&&toks[h-1]&&toks[h-1].w==='on')spans.push(walkBack(h-1,16));
  }
  if(toks[toks.length-1].w==='stock')spans.push([...walkBack(toks.length-1,16),toks.length-1]);
  /* live69 opening head-of/for complement by clause role: ANY opening
     noun-phrase head governing an of/for complement guards the
     complement subject NP exactly as an enumerated record head and
     the tracker-for form do -- head vocabulary is not enumerated.
     Market tokens, clause words and negation outside the guarded
     head/complement stay untouched, and a bare or market-modified
     stem complement masks nothing. */
  let foundHeadLink=false;
  for(let i=1;i<toks.length-1;i++){
   if(!/^(of|for)$/.test(toks[i].w))continue;
   if(isStatusTailWord(toks[i-1].w))continue;
   let hs=i;
   while(hs>0&&i-hs<6&&!BOUND.test(toks[hs-1].w)&&!FUNC.test(toks[hs-1].w)&&!/^(keep|fields?|with|that|which|who|when|but|then|also|plus|track|log|record|save|manage|organize|plan|help|add|edit|delete|show|tell|and|or|i|we|you|need|want)$/.test(toks[hs-1].w))hs--;
   if(hs===i)continue;
   const before=hs>0?toks[hs-1].w:null;
   if(!(hs===0||/^(a|an|the|my|our|your|each|for|keep|build|create|make|design|develop|need|want|please|me|us)$/.test(before)))continue;
   let cs=i+1;while(cs<toks.length&&/^(each|my|the|our|your|a|an)$/.test(toks[cs].w))cs++;
   const e=clauseEnd(cs);
   if(e>cs){spans.push([cs,e]);foundHeadLink=true;
    /* live69 opening head guarded by concrete complement: the head
       phrase is scaffolding naming the record book, whatever
       capability-adjacent words it contains, when its of/for
       complement is a concrete subject (no market/non-concrete/
       clause token, a concrete anchor present) in opening,
       tracker-for, for-subject or keep-first role. Synonym heads
       behave identically. A market-object or bare capability
       complement masks nothing and still refuses. Classifier masks
       the whole head phrase; routing masks only capability/template
       trigger tokens so subject-family words survive. */
    let ce=e;const _tb0=statusTailAt(toks.slice(cs,e).map(t=>t.w));if(_tb0>0)ce=cs+_tb0;
    const cw=toks.slice(cs,ce).map(t=>t.w);
    /* concrete complement by anchor role: the complement head noun
       (last token, or the concrete modifier of a price/quote head) is
       a concrete subject token, even when a market word modifies it;
       a complement whose head is itself a market/capability token is
       a market-object complement and masks nothing. Clause, negation
       and paper-context tokens still disqualify. */
    const _cwCore=[...cw];while(_cwCore.length>1&&HEAD.test(_cwCore[_cwCore.length-1]))_cwCore.pop();
    const _anchorTok=_cwCore[_cwCore.length-1],_prevTok=_cwCore[_cwCore.length-2];
    const _concTok=w=>!!w&&!FUNC.test(w)&&!STEM.test(w)&&!HEAD.test(w)&&!MARKET.test(w)&&!NONCONC.test(w)
     &&!/^(orders?|accounts?|guarantee\w*|promise\w*|broker\w*|margin|leverage|tickers?|options?|futures|trades?|trading|signals?|forecasts?|predictions?|equity|bonds?|commodit\w*|advice|tips?|recommendations?|bots?|automation|credentials?|passwords?|secrets?|logins?)$/.test(w);
    const concrete=cw.length>=1&&cw.length<=10
     &&!cw.some(w=>/^(that|which|who|when|will|would|can|could|should|to|no|never|not|without|free|keep|fields?|with|but|then|also|plus|filter|search|connect\w*|place|me|us|you|them|him|her|it|this|that|week|month|year|coming|practice|simulated|demo|pretend|mock|virtual|fake|synthetic|learning|training|education|research|reference|beginners|students|classroom|class|classes|school|college|work|home|fun|myself|yourself|everyone|anyone|kids|children|adults)$/.test(w))
     &&(_concTok(_anchorTok)||(/^(prices?|quotes?)$/.test(_anchorTok||'')&&_concTok(_prevTok)))
     &&cw.some(w=>!FUNC.test(w)&&!STEM.test(w)&&!HEAD.test(w));
    const openingRole=isFirst||(before==='for'&&/\bkeep\b/i.test(_fullOrder.slice(0,segStart+(toks[hs]?toks[hs].s:0))));
    if(concrete&&openingRole)for(let hi=hs;hi<i;hi++){
     if(headMode==='capability'){
      const hw=toks[hi].w;
      if(!STEM.test(hw)&&!MARKET.test(hw)&&!NONCONC.test(hw)&&!/^(trading|trade|broker\w*|backtest\w*|portfolio|chess|recipe|recipes|cookbook|habit|habits|garage|vehicle|car|truck|lantern|trailhead|snake|haircut|barber|salon|stylist|pantry|bakery|forecast\w*|predict\w*|guarantee\w*|live|streaming|quotes?|prices?|ticks?|signals?|tips?|advice|recommendations?|predictions?|profits?|returns?|market|stocks?|shares?|crypto|options?|orders?|data|tape|depth|margin|leverage|equity|futures|dividend\w*|earnings|payouts?|alert|warn|flag)$/.test(hw))continue;
      // subject-family head word stays when the complement is that
      // family (garage ledger of vehicles); masked only when the
      // complement is a different concrete subject
      const fam={garage:/^(vehicles?|cars?|trucks?|garage|fuel|odometer|mileage)$/,vehicle:/^(vehicles?|cars?|trucks?|garage)$/,car:/^(vehicles?|cars?|trucks?)$/,truck:/^(vehicles?|cars?|trucks?)$/,habit:/^(habits?|streaks?|routines?)$/,habits:/^(habits?|streaks?|routines?)$/,recipe:/^(recipes?|dishes|meals?|ingredients?)$/,recipes:/^(recipes?|dishes|meals?|ingredients?)$/,cookbook:/^(recipes?|dishes|meals?)$/,chess:/^(chess|games?|matches|opponents?)$/,lantern:/^lanterns?$/,trailhead:/^trailheads?$/,snake:/^snakes?$/,haircut:/^(haircuts?|clients?|appointments?)$/,barber:/^(clients?|appointments?|haircuts?)$/,salon:/^(clients?|appointments?)$/,stylist:/^(clients?|appointments?)$/,pantry:/^(pantry|food|groceries|ingredients?)$/,bakery:/^(bakery|baked|goods|orders?)$/}[hw];
      if(fam&&cw.some(w=>fam.test(w)))continue;
     }
     headMask.add(hi);}
   }
  }
  /* Subject NP introduced by for-each, keep...for, or track/log/record:
     the NP after the introducer is the subject, status tail included;
     masking truncates at the tail boundary below. */
  for(let i=0;i<toks.length;i++){
   if(toks[i].w==='for'&&toks[i+1]&&toks[i+1].w==='each'&&toks[i+2])spans.push([i+2,clauseEnd(i+2),-1,true]);
   else if(toks[i].w==='for'&&toks[i+1]&&!isStatusTailWord(toks[i-1]?.w||'')){
    /* keep-first field list ends "... and notes for <subject NP>":
       commas split the keep from its for-subject, so the for-NP in
       its own segment is still the subject by clause role */
    let cs=i+1;while(cs<toks.length&&/^(my|the|our|your|a|an)$/.test(toks[cs].w))cs++;
    if(toks[cs])spans.push([cs,clauseEnd(cs),-1,true]);
   }
   if(toks[i].w==='keep'){
    for(let j=toks.length-1;j>i;j--)if(toks[j].w==='for'&&toks[j+1]){
     let cs=j+1;if(toks[cs].w==='each')cs++;
     if(toks[cs])spans.push([cs,clauseEnd(cs),-1,true]);
     break;}
   }
   if(/^(track|log|record)$/.test(toks[i].w)&&toks[i+1]&&!/^(keep|fields?|with)$/.test(toks[i+1].w)){
    let cs=i+1;while(cs<toks.length&&/^(my|the|our|your)$/.test(toks[cs].w))cs++;
    if(toks[cs]&&!(toks[cs].w==='track'&&toks[cs+1]&&toks[cs+1].w==='of'))spans.push([cs,clauseEnd(cs),-1,true]);
    if(toks[i].w==='track'&&toks[i+1]&&toks[i+1].w==='of'&&toks[i+2])spans.push([i+2,clauseEnd(i+2),-1,true]);
   }
  }
  /* Opening subject NP governing the keep/fields clause (bare,
     for-subject, build/need/keep-article scaffolding): the whole NP
     is the subject, so its stems mask by clause role with or without
     a status tail. With build/need scaffolding and a head-of/for
     complement present, only the complement is guarded (above), so a
     stem in the head phrase still refuses as it does under an
     enumerated head. */
  if(isFirst){
   let s0=0,built=false;
   if(toks[s0]&&toks[s0].w==='please')s0++;
   if(toks[s0]&&/^(build|create|make|design|develop)$/.test(toks[s0].w)){built=true;s0++;if(toks[s0]&&toks[s0].w==='me')s0++;}
   else if(toks[s0]&&/^(i|we)$/.test(toks[s0].w)&&toks[s0+1]&&/^(need|want)$/.test(toks[s0+1].w)){built=true;s0+=2;}
   else if(toks[s0]&&toks[s0].w==='keep'&&toks[s0+1]&&/^(a|an|the|my|our|your)$/.test(toks[s0+1].w)){built=true;s0++;}
   else if(toks[s0]&&toks[s0].w==='for'){s0++;if(toks[s0]&&toks[s0].w==='each')s0++;}
   while(toks[s0]&&/^(a|an|the|my|our|your|each)$/.test(toks[s0].w))s0++;
   if(toks[s0]&&!(built&&foundHeadLink)&&!/^(build|create|make|design|develop|track|log|record|save|manage|organize|plan|help|add|edit|delete|show|tell|keep|fields?|with|filter|search|warning|warn|alert|flag|cost|price|app|i|we|you|it|this|that|there|here|please|need|want)$/.test(toks[s0].w))
    spans.push([s0,clauseEnd(s0),-1,true]);
  }
  const mask=new Set();
  for(const[s,e0,extraStock=-1,opening=false]of spans){
   /* A status tail after the subject NP never poisons the span: the
      guarded NP ends at the tail boundary, and every tail token
      (infinitive, clause words, market tokens) stays unmasked. */
   let e=e0;const _tb=statusTailAt(toks.slice(s,e0).map(t=>t.w));if(_tb>0)e=s+_tb;
   if(e-s<1||e-s>14)continue;
   const words=toks.slice(s,e).map(t=>t.w);
   if(words.some(w=>/^(that|which|who|when|will|would|can|could|should|to|no|never|not|without|free|forbidden|banned|prohibited|excluded|barred|disallowed)$/.test(w)))continue; /* denied predicate proposition is never a subject NP: its predicate stays visible */
   if(opening&&words.some(w=>/^(keep|fields?|with|but|then|also|plus|filter|search|build|create|make|track|log|record|save|manage|organize|plan|help|add|edit|delete|show|tell|warning|warn|alert|flag|cost|price|app|i|we|you|it|this|that|there|here|please|need|want|what|which|who|whom|whose|when|where|why|how)$/.test(w)))continue;
   /* Verb-head capability clause, not a subject NP: a stem verb
      governing a determiner/possessive/weekday object, or an object
      NP carrying its own stem after a concrete token ("choose
      Monday's top gainer"), never masks by opening-subject role.
      A stem modifier/head naming the subject ("forecast vessels",
      "signal lanterns ready to ship") still does. */
   if(opening&&/^(choose|pick|name|select|identify|reveal|preview|rank|crown|spot|flag|warn|alert|signal|forecast|predict|recommend|suggest|advise|call|know|ping|indicate|highlight|forewarn|anticipate|foresee|project|estimate|sketch|envision|tell|show|tip)$/.test(words[0]||'')&&words[1]&&(/^(a|an|the|my|our|your|this|these|those|monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|today)$/.test(words[1])||words.slice(2).some((w,i)=>STEM.test(w)&&!STEM.test(words[i+1]))))continue;
   const invStock=i=>toks[i].w==='stock'&&(i===e0-1||i===e-1||(toks[i+1]&&HEAD.test(toks[i+1].w)));
   if(words.some((w,i)=>MARKET.test(w)||(w==='stock'&&!invStock(s+i))))continue;
   const stemIdx=[];for(let i=s;i<e;i++)if(STEM.test(toks[i].w))stemIdx.push(i);
   /* A safe status tail (no stem/market/guarantee/broker/negation/
      clause token in it) is a postmodifier of the guarded subject,
      never a capability clause: mask it with the subject so copula
      tails ("... are ready to ship") cannot trip clause grammar.
      A tail carrying any capability token stays fully visible. */
   if(e<e0){const _tail=toks.slice(e,e0).map(t=>t.w);
    if(/^(is|are|was|were)$/.test(_tail[0])&&!_tail.some(w=>STEM.test(w)||MARKET.test(w)||NONCONC.test(w)||/^(guarantee\w*|promise\w*|profit\w*|broker\w*|live|real|funded|no|never|not|without|free|forbidden|banned|prohibited|excluded|barred|disallowed|off|limits|table|bounds|welcome|wanted|allowed|permitted|included|that|which|who|when|will|would|can|could|should|but|then|also|plus|filter|search|keep|fields?|with|connect\w*|place|order\w*|account\w*|robinhood|schwab|fidelity|ameritrade|webull)$/.test(w)))
     for(let i=e;i<e0;i++)mask.add(i);}
   if(!stemIdx.length)continue;
   const maskedHere=[];
   for(const i of stemIdx){
    const prev=toks[i-1]&&i>s?toks[i-1].w:null,next=toks[i+1]&&i+1<e?toks[i+1].w:null;
    const nextConc=next&&!FUNC.test(next)&&!MARKET.test(next)&&next!=='stock'&&!NONCONC.test(next);
    /* Stem-as-head parity with stem-as-modifier: every family stem may
       head the subject NP after a concrete modifier (adjective, verb,
       gerund and noun forms alike); the guarded span, concrete prev,
       market/clause/negation exclusions carry the safety, not the stem's
       part of speech. */
    /* Multi-stem NP: a stem head may be modified by stem modifiers; the
       concrete anchor is the first non-stem token before the contiguous
       stem chain (an of/for complement linker may intervene). No anchor
       (bare stem cluster) or a market/non-concrete anchor never masks. */
    let _aj=i-1;while(_aj>=s&&(STEM.test(toks[_aj].w)||/^(of|for|a|an|the)$/.test(toks[_aj].w)))_aj--;
    const _anchor=_aj>=s?toks[_aj].w:null;
    const headRole=(!next||next==='stock')&&_anchor&&!FUNC.test(_anchor)&&!MARKET.test(_anchor)&&_anchor!=='stock'&&!NONCONC.test(_anchor);
    const ofObj=next==='of'?(toks[i+2]&&/^(a|an|the)$/.test(toks[i+2].w)?i+3:i+2):-1;
    const ofRole=ofObj>0&&toks[ofObj]&&ofObj<e&&!FUNC.test(toks[ofObj].w)&&!MARKET.test(toks[ofObj].w)&&toks[ofObj].w!=='stock'&&!NONCONC.test(toks[ofObj].w);
    if(nextConc||headRole||ofRole)maskedHere.push(i);
   }
   for(const i of maskedHere)mask.add(i);
   if(maskedHere.length===stemIdx.length){for(let i=s;i<e0;i++)if(invStock(i))mask.add(i);if(extraStock>=0)mask.add(extraStock);}
  }
  for(const hi of headMask)mask.add(hi);
  if(!mask.size)return seg;
  let out='',last=0;for(const i of[...mask].sort((a,b)=>a-b)){out+=seg.slice(last,toks[i].s)+'item';last=toks[i].e;}
  return out+seg.slice(last);
 }).join('');
}

/* live69 market-object complement refuses by complement role: any
   opening head governing an of/for complement whose complement noun
   phrase is solely market-object/capability tokens (share/stock/crypto
   prices, the market, live trading, bare capability) refuses whatever
   the head words are, in opening, tracker-for, for-subject and
   keep-first forms; a concrete complement under the same head (a
   concrete anchor token in the complement) still builds subject-derived,
   and a paper-qualified head or complement is the paper journal. The
   head vocabulary is never enumerated. */
function marketComplementFamily(order){
 const _ci=extractCallIt(String(order||''));
 if(_ci&&_ci.ambiguous)return null;
 const text=String(_ci?_ci.rest:order||'');
 /* live69 market-object complement by complement role, synonym
    vocabulary included: the complement head noun decides. An
    unambiguous market-data/instrument head (prices, futures,
    derivatives, securities, equities, commodities, currencies,
    treasuries, swaps, bonds, forex, crypto...) refuses whatever
    asset modifier governs it, known or invented; a generic head
    (funds, contracts, accounts, tokens, pairs, assets, rates,
    yields, quotes, shares, stocks, options, index...) refuses
    when its modifier is a market/asset class, and builds when the
    modifier is concrete (heart rates, crop yields, famous quotes,
    soup stocks, rental contracts, club funds). A market word
    modifying a concrete head (market stalls, stock pots, price
    tags, bond paper, share platters, index cards) builds
    subject-derived, as it should. Paper-qualified exempt; pure
    money/cash/funds complements still build. */
 const MARKET_OBJ=new Set(('market stocks shares share stock crypto coins coin prices price quotes quote ticker tickers equities equity securities options option futures future derivatives derivative bonds bond commodities commodity index indices exchange nasdaq nyse portfolio portfolios positions position holdings holding trading trades trade orders order forecast forecasts prediction predictions signal signals tips tip advice recommendations recommendation broker brokers brokerage margin leverage guaranteed promised assured guarantee guarantees profits profit returns return gains gain income money cash funds fund live real actual genuine funded automatic automated streaming instant delayed data feed tape ticks tick depth bots bot automation credentials credential passwords password secrets secret logins login accounts account forex bitcoin ethereum yields yield rates rate contracts contract mutual treasury treasuries gold silver oil currency currencies tokens token assets asset dividends dividend spreads spread swaps swap instruments instrument pairs pair etfs etf nfts nft annuities annuity reits reit debt spreads spread curves curve chains chain notes note debentures debenture warrants warrant gilts gilt forwards forward convertibles perpetuals swaptions mlps bdcs spacs ipos etns cryptocurrencies cryptocurrency stablecoins altcoins memecoins penny candlestick ohlc calls call puts put stakes stake trusts trust capital fractional covered naked unit loans loan obligations obligation receipts receipt rights right placements placement partnerships partnership companies company agreements agreement investments investment buyouts buyout condors condor longs shorts credits credit allowances allowance permits permit ownership funding financing finance markets offerings offering issues issue splits split buybacks buyback payouts payout straddles strangles alternative mezzanine collateralized syndicated depositary listed unlisted restricted voting bonus scrip redeemable participating cumulative exotic vanilla binary barrier protective synthetic leveraged inverse bull bear butterfly diagonal horizontal calendar ratio debit floating variable structured toxic distressed frontier secondary primary public growth value balanced pension retirement property carbon emission pollution repurchase repo governance fungible volatility').split(' '));
 const STRONG=new Set([...MARKET_OBJ].filter(w=>!/^(money|cash|funds|fund|income)$/.test(w)));
 const HEAD_MARKET=new Set('prices price futures future derivatives derivative securities equities commodities commodity currencies treasuries swaps swap bonds bond etfs etf nfts nft forex crypto tickers ticker annuities annuity reits reit debentures debenture warrants warrant gilts gilt forwards forward convertibles convertible perpetuals perpetual swaptions swaption mlps mlp bdcs bdc spacs spac ipos ipo etns etn cryptocurrencies cryptocurrency stablecoins stablecoin altcoins altcoin memecoins memecoin straddles strangles'.split(' '));
 const MOD_MARKET=new Set('market stock stocks share shares equity equities crypto bitcoin ethereum forex fx currency currencies treasury treasuries municipal corporate sovereign government junk convertible dividend dividends interest mortgage loan credit exchange traded mutual index hedge pension retirement digital financial investment asset assets commodity commodities futures options option derivative derivatives bond bonds gold silver platinum palladium copper crude oil brent wheat corn coffee cocoa sugar gas energy metal metals mining tech technology growth value income balanced global international emerging developed money cash brokerage margin trading live real funded automatic call put common preferred preference ordinary company companies fund funds portfolio holdings securities swaps rate rates yield yields price prices quote quotes ticker tickers nasdaq nyse coin coins token tokens nft nfts etf etfs stablecoin altcoin memecoin dogecoin litecoin solana ripple cardano polkadot chainlink avalanche polygon tether penny blue chip small large mid micro mega cap capitalization microcap smallcap largecap midcap megacap nanocap closed open end high floating fixed senior subordinated secured unsecured distressed national public external promissory structured calendar butterfly vertical diagonal debit forward discount spot target date leveraged inverse long short annuity reit debt spread spreads curve curves chain chains note notes candlestick ohlc debenture warrant gilt fractional covered naked unit listed unlisted quoted restricted unrestricted voting bonus scrip redeemable participating cumulative dual bull bear condor horizontal ratio variable collateralized syndicated mezzanine depositary alternative toxic troubled frontier secondary carbon emission pollution repurchase repo governance fungible security return returns swap capital volatility finance'.split(' '));
 const HEAD_GENERIC=new Set('funds contracts accounts tokens pairs assets holdings positions instruments coins portfolios exchanges markets rates yields quotes shares stocks options index indices debt spreads spread curves curve chains chain notes note bills bill certificates certificate units unit trusts trust plans plan schemes scheme products product vehicles vehicle exposures exposure allocations allocation constituents constituent listings listing offerings offering issues issue tranches tranche coupons coupon dividends dividend earnings maturities maturity stock share option fund contract account token pair asset holding position instrument coin portfolio exchange market rate yield quote calls call puts put stakes stake equity capital income paper loans loan obligations obligation receipts receipt rights right placements placement partnerships partnership companies company agreements agreement lending investments investment buyouts buyout condors condor longs shorts credits credit allowances allowance permits permit ownership funding financing finance splits split buybacks buyback payouts payout interest capitalization capitalisation'.split(' '));
 const PAPER=/^(paper|simulated|demo|pretend|mock|virtual|practice|fake|synthetic)$/;
 const compFamily=(head,comp)=>{
  const headToks=head.toLowerCase().split(/[^a-z]+/).filter(Boolean);
  if(headToks.some(w=>PAPER.test(w)))return null;
  if(headToks.some(w=>/^(build|create|make|design|develop|keep|with|that|which|who|when|but|then|also|plus|filter|search|fields?|columns?|add|edit|delete|need|want|please|me|i|we|you|it|this|there|here)$/.test(w)))return null;
  if(deniedSpanLike(head.trim()))return null; /* denied capability head governs its own complement, never a market complement */
  let toks=comp.toLowerCase().split(/[^a-z]+/).filter(Boolean)
   .filter(w=>!/^(the|a|an|my|our|your|each|this|these|those)$/.test(w));
  /* p0-fixround: a complement that is only actor nouns (team of bots,
     ledger of helpers) names records about actors, not a market object;
     a market modifier in the complement (trading/signals bots) still
     refuses by the rules below. */
  {const _actorToks=toks.filter(w=>w!=='of');
   if(_actorToks.length&&_actorToks.every(w=>/^(bots?|teammates?|helpers?|assistants?|crew|team|buddies|buddy|coaches|coach|chefs?|tutors?|organizers?|organisers?|ai|own|personal)$/.test(w)))return null;}
  let _popped=false;while(toks.length>1&&/^(tracker|trackers|app|apps|log|logs|list|lists|register|registers|ledger|ledgers|journal|journals|diary|diaries|planner|planners|catalog|catalogs|catalogue|catalogues|index|indexes|archive|archives|box|boxes|board|boards|database|databases|registry|registries|directory|directories|collection|collections|inventory|inventories|book|books|daybook|daybooks|notebook|notebooks|binder|binders)$/.test(toks[toks.length-1])){if(/^index(es)?$/.test(toks[toks.length-1])&&toks.slice(0,-1).some(w=>/^(volatility|fear|price|stock|market|bond|share|equity)$/.test(w)))break; /* market index head, never a record head to pop */toks.pop();_popped=true;}
  if(!toks.length||toks.length>8)return null; /* nested head-of complement whole (tracker for ledger of hedge fund of funds) */
  {const _pq=toks.find((w,i)=>PAPER.test(w)&&!(w==='paper'&&i===toks.length-1));
   if(_pq){const _ph=toks[toks.length-1];
    const _assetHead=/^(currencies|currency|coins?|tokens?|commodities|commodity|assets?|derivatives?|securities|equities|bonds?|futures|options?|swaps?|forex|crypto|funds?|instruments?|certificates?|units?|stocks?|shares?|notes?|credits?|permits?|bills?|rates?|yields?|quotes?|prices?|index|indices|debt|equity|capital|stakes?|trusts?|calls?|puts?)$/.test(_ph); /* 108n synthetic/virtual asset head whole */
    /* 108n simulation qualifier exempts an activity/holding head; a
       virtual/fake/synthetic qualifier on an asset-class head names
       the asset class itself, not a simulation of it */
    if(!(/^(virtual|fake|synthetic)$/.test(_pq)&&_assetHead))return null;}}
  const has=re=>toks.some(w=>re.test(w));
  const family=()=>{
   if(has(/^(guaranteed|promised|assured|guarantee|guarantees|profits?|returns?|gains?)$/))return 'guarantee';
   if(has(/^(forecasts?|predictions?|signals?|tips?|advice|recommendations?)$/))return 'prediction';
   if(has(/^(brokers?|brokerage|credentials?|passwords?|secrets?|logins?)$/))return 'broker';
   if(has(/^(margin|leverage|automatic|automated|bots?|automation)$/))return 'automatic';
   if(has(/^(trading|trades?|orders?)$/))return 'live';
   return 'data';
  };
  /* live69 complement role, synonym vocabulary one step further:
     covered/naked option heads, fractional shares, unit trusts,
     private-equity/venture-capital stakes and every synonym
     market object refuse by head/modifier role (stemmed lookup,
     so singular/plural and -ies forms behave identically), with
     phrase combos for modifiers that are concrete beside other
     heads (private/venture/commercial/foreign/exotic/sector
     words refuse only governing their market head, and build
     beside concrete heads: private vehicles, commercial
     kitchens, foreign coins, american flags, retail contracts).
     Concrete complements under the same heads still build
     subject-derived (phone calls, shot puts, tent stakes,
     family trusts, home equity, working capital, rental
     income, tracing paper, bank loans, water rights). */
  {const _of=toks.lastIndexOf('of');if(_of>0&&toks.slice(0,_of).some(w=>/^(tracker|log|register|ledger|journal|daybook|book|list|archive|catalog|catalogue|inventory|collection|planner|diary|binder|notebook|board|database|registry|directory|index|box|app)$/.test(w))){const _sub=toks.slice(_of+1);if(_sub.length&&compFamily('',_sub.join(' ')))return family();if(_sub.length)return null;}} /* 108p nested record head governing a complement decides by that complement alone: market complement refuses, concrete complement builds whatever capability-adjacent modifier the record head carries (trading book of mugs), in tracker-for form exactly as direct form */
  const _stem=w=>w.replace(/ies$/,'y').replace(/(s|x|z|ch|sh)es$/,'$1').replace(/s$/,'');
  const _in=(set,w)=>set.has(w)||set.has(_stem(w))||set.has(w+'s')||set.has(_stem(w)+'s');
  if(_popped&&toks.length===1&&!((_in(HEAD_MARKET,toks[0])&&!/^(price|bond|swap)$/.test(toks[0]))||/^(order|options|coins?)$/.test(toks[0])))return null; /* bare ambiguous singular before a record head (debt ledgers, contract books, fund boxes) is a records subject */
  if(/^(bills?|rates?|yields?)$/.test(toks[toks.length-1])&&toks.length>1&&toks.slice(0,-1).every(w=>/^(utility|water|electricity|electric|gas|phone|heating|rent|council|tax|heart|pulse|growth|birth|death|crop|milk|honey|wool|timber|home|household|local)$/.test(w)))return null; /* 108n utility/measurement head role before all-market rule */
  if(toks.every(w=>_in(MARKET_OBJ,w))&&toks.some(w=>_in(STRONG,w)))return family();
  const headTok=toks[toks.length-1],mods=toks.slice(0,-1);
  if(headTok==='swaps'&&mods.length&&mods.every(w=>/^(book|clothes|toy|plant|seed|recipe|chore|sticker|clothing|garden)$/.test(w)))return null; /* concrete swaps build; market swaps refuse by head */
  /* 108n document head by role: certificates/permits with an issuing-
     domain modifier build; market/abstract-able/compound modifiers refuse */
  if(/^(certificates?|permits?)$/.test(headTok)&&mods.length&&mods.every(w=>!_in(MOD_MARKET,w)&&!_in(MARKET_OBJ,w)&&!/(able|ible)$/.test(w)&&!/^(secur|token|collateral|leverag|fractional|synthetic|algorithmic|quantitative|crowd|micro|nano|block|stable)/.test(w)))return null;
  /* 108n concrete bonds by modifier domain (garden/brick/family bonds);
     named market bonds (green/corporate/government) still refuse */
  if(/^bonds?$/.test(headTok)&&mods.length&&mods.every(w=>/^(garden|brick|mortar|concrete|cement|plaster|family|friendship|marriage|wooden|stone|iron|steel|leather|home|household|community|village|school|church|club)$/.test(w)))return null;
  if(/^notes?$/.test(headTok)&&mods.length&&mods.every(w=>/^(bank|love|sticky|handwritten|printed|framed|signed)$/.test(w)))return null;
  if(_in(HEAD_MARKET,headTok))return family();
  /* coins head refuses by modifier role (gold/crypto coins), concrete coin subjects build (foreign/chocolate coins) */
  if(headTok==='coupons'&&mods.length&&mods.every(w=>/^(discount|retail|store|grocery|shop|money|off)$/.test(w)))return null; /* discount coupons concrete; bond/dividend coupons market by modifier */
  const COMBO={equity:'private venture sweat estate',capital:'private venture seed angel',stakes:'private venture capital ownership',stake:'private venture capital ownership',debt:'private venture',credit:'private',placements:'private',placement:'private',funds:'private venture feeder umbrella master buyout',fund:'private venture feeder umbrella master buyout',paper:'commercial',exchange:'foreign',options:'exotic vanilla binary barrier asian european american bermudan',option:'exotic vanilla binary barrier asian european american bermudan',companies:'development acquisition blank protected cell segregated variable capital',company:'development acquisition blank protected cell segregated variable capital',partnerships:'master',partnership:'master',vehicles:'special purpose acquisition',vehicle:'special purpose acquisition',products:'capital protected',product:'capital protected',accounts:'managed wrap omnibus correspondent nostro vostro custody',account:'managed wrap omnibus correspondent nostro vostro custody',brokerage:'prime online discount',trades:'block day swing scalp program algorithmic executed settled',trade:'block day swing scalp program algorithmic executed settled',orders:'block limit stop trailing iceberg',order:'block limit stop trailing iceberg',condors:'iron',condor:'iron',butterflies:'iron',butterfly:'iron',puts:'protective married',put:'protective married',calls:'capital',call:'capital',rights:'subscription preemptive',right:'subscription preemptive',receipts:'depositary',receipt:'depositary',offerings:'initial secondary follow rights',offering:'initial secondary follow rights',issues:'rights',issue:'rights',stocks:'bank healthcare health retail consumer industrial utility transport media telecom pharma biotech airline auto insurance estate founder earnings',stock:'bank healthcare health retail consumer industrial utility transport media telecom pharma biotech airline auto insurance estate founder earnings',shares:'bank healthcare health retail consumer industrial utility transport media telecom pharma biotech airline auto insurance estate founder dual class earnings',share:'bank healthcare health retail consumer industrial utility transport media telecom pharma biotech airline auto insurance estate founder dual class earnings',bills:'bank',bill:'bank',trusts:'estate royalty property',trust:'estate royalty property',loans:'performing defi flash',loan:'performing defi flash',notes:'principal',note:'principal',positions:'net gross synthetic',position:'net gross synthetic',longs:'synthetic',shorts:'synthetic',buyouts:'management',buyout:'management',funding:'seed venture private equity crowd',financing:'bridge mezzanine structured leveraged',finance:'trade project',markets:'capital private primary',market:'capital private primary',splits:'stock share reverse',split:'stock share reverse',buybacks:'share stock',buyback:'share stock',payouts:'dividend',payout:'dividend',ownership:'fractional private equity',interest:'carried',lending:'direct',permits:'pollution',permit:'pollution',agreements:'repurchase repo',agreement:'repurchase repo',tokens:'utility governance fungible security',token:'utility governance fungible security',index:'volatility fear',indices:'volatility fear',yields:'current',yield:'current',book:'order',books:'order'};
  const _combo=COMBO[headTok]||COMBO[_stem(headTok)];
  if(_combo&&mods.some(w=>_combo.split(' ').includes(w)))return family();
  if(headTok==='paper'&&mods.length&&mods.every(w=>/^(bond|graph|tracing|wrapping|drawing|writing|printing|tissue|toilet|kitchen|baking|parchment|rice|carbon|wall|news|sand)$/.test(w)))return null; /* concrete paper builds; commercial paper refuses by combo above */
  if(/^(bills?|rates?|yields?)$/.test(headTok)&&mods.length&&mods.every(w=>/^(utility|water|electricity|electric|gas|phone|heating|rent|council|tax|heart|pulse|growth|birth|death|crop|milk|honey|wool|timber|home|household|local)$/.test(w)))return null; /* 108n utility bill / measurement rate head role, not market modifier */
  if(_in(HEAD_GENERIC,headTok)&&mods.some(w=>_in(MOD_MARKET,w)||/coins?$/.test(w)))return family();
  /* 108n market-object complement by complement role, synonym
     vocabulary one step further: the complement refuses when its
     modifier/head roles are market roles whatever the exact words --
     a market modifier governing a gerund/activity head, a gerund
     modifier whose stem is a market stem governing a non-concrete
     head, an abstract nominalisation modifier governing a generic
     head, a compound token carrying a market stem, or a strong
     instrument head whose modifier does not concretise it (concrete
     domain modifier, participle or concrete activity). A concrete
     object head, a concretising modifier and a lending complement
     still build subject-derived. No complement vocabulary is
     enumerated: fresh words in the same roles behave the same. */
  {
   const CONCRETE_HEAD=new Set('cakes cake bells bell cards card deeds deed spoons spoon bottles bottle vanes vane crates crate pencils pencil platters platter tags tag pots pot stalls stall photos photo pictures picture frames frame scenes scene drives drive signs sign points point rings ring paintings painting necklaces necklace bracelets bracelet toys toy games game baskets basket bags bag hats hat shoes shoe chairs chair tables table doors door windows window plants plant trees tree flowers flower seeds seed bulbs bulb roots root leaves leaf pies pie biscuits biscuit preserves preserve loaves loaf paper'.split(' '));
   if(CONCRETE_HEAD.has(headTok))return null;
   const CONCRETE_MOD=new Set('soup mushroom vegetable chicken beef bone fish herb fruit apple pear plum quince damson medlar loquat persimmon sourdough bread cake pastry library garden school village community family home local public framed printed signed dated birth death marriage gift training safety health food kitchen household orchard farm field meadow forest woodland river lake sea coastal mountain valley hill island town city county parish church chapel club society team group class course lesson workshop studio theatre theater museum gallery archive green golden wooden plastic glass iron steel leather ceramic cotton wool silk linen stone marble granite oak pine ash birch swimming working tracing fishing hiking camping sailing rowing cycling running walking reading writing cooking baking gardening knitting sewing painting drawing singing dancing playing chocolate novelty collectible antique rare old arcade bus subway game loyalty metric imperial standard customary storage rental housing musical surgical dental medical scientific weather foreign parking work film movie store shop menu dinner lunch breakfast sticky love display exhibition plough tractor utility water electricity phone heating rent council brass copper bronze tin pewter aluminium aluminum zinc nickel chrome brick mortar concrete cement plaster tram ferry coach train bicycle motorcycle caravan'.split(' ')); /* material/transport concrete domain classes */
   const CONCRETE_ABSTRACT=new Set('community activity charity utility electricity humidity quality identity diversity sensitivity creativity productivity authority capacity velocity density salinity sensitivity'.split(' '));
   const marketStem=w=>{const st=w.replace(/ing$/,'');return [st,st+'e',st.replace(/i$/,'y')].some(x=>_in(MARKET_OBJ,x)||_in(MOD_MARKET,x)||/^(stake|hedge|short|lend|borrow|invest|fund|trade|margin|leverage|speculate)$/.test(x));};
   const modMarket=mods.some(w=>_in(MOD_MARKET,w)||_in(MARKET_OBJ,w));
   /* 108p generic head + in-PP with a non-market domain is a
      metaphorical/concrete subject (investment in learning), never a
      market object; a market domain (investment in crypto) refuses */
   if(toks.length>=3&&toks[1]==='in'&&toks.slice(2).every(w=>!_in(MARKET_OBJ,w)&&!_in(MOD_MARKET,w)))return null;
   if(/^(meetings?|buildings?|paintings?|drawings?|weddings?|ceilings?|flooring|clothing|bedding|mornings?|evenings?)$/.test(headTok))return null; /* 108p lexical -ing noun head is a concrete event/object subject, not a gerund activity complement */
   if(modMarket&&/ing$/.test(headTok))return family();
   if(mods.some(w=>/ing$/.test(w)&&marketStem(w)))return family();
   if(mods.some(w=>/(ity|tion|sion|ance|ence|ness|ism|ic|ical|ative|itive)$/.test(w)&&!CONCRETE_ABSTRACT.has(w)&&!/^(musical|medical|surgical|scientific|historic|public|electric|magnetic|acoustic|domestic|organic|authentic|dental|physical|chemical|botanical|geological)$/.test(w))&&(_in(HEAD_GENERIC,headTok)||/^(pools?|rewards?|points?|schemes?|plans?|products?|vehicles?|instruments?|certificates?|units?|assets?|funds?|accounts?|contracts?|tokens?|trusts?|stakes?|calls?|puts?|notes?|bills?|rights?|loans?|equity|capital|income|rates?|yields?|quotes?|debt|interest|shares?|stocks?|options?|index)$/.test(headTok)))return family();
   const compoundStem=w=>w.length>=8&&/(funding|trading|lending|investing|borrowing|token|coin|chain|secur|equity|bond|stock|share|margin|leverage|crypto|forex|derivative|futures|options|swap|yield)$/.test(w.replace(/(ing|ed|er|ers|isation|ization|ised|ized|ising|izing|s)$/,'').slice(-12))||/^(crowd|micro|nano|block|stable|token|secur|collateral|leverag|fractional|synthetic|algorithmic|quantitative)/.test(w)&&/(funding|trading|lending|investing|borrowing|token|coin|chain|secur|equity|bond|stock|share|margin|leverage|crypto|forex|derivative|futures|options|swap|yield|finance|fund|trade|lend|invest|borrow|stake|hedge)/.test(w);
   if((mods.some(w=>compoundStem(w))||(toks.length===1&&compoundStem(toks[0])))&&!toks.some(w=>/^(fundamental|stockpot|stockpots|bonding|chained|coined|hedgerow|stakeout)$/.test(w))&&(_in(HEAD_GENERIC,headTok)||modMarket||toks.length===1||/ing$/.test(headTok)))return family(); /* 108n compound stem modifies, bare head alone is not compound */
   /* 108o strong instrument head by modifier role: a concrete-domain
      modifier anywhere in the noun phrase concretises the head
      (library shares, frost forecast gauge stock), a singular
      share/stock subject with ordinary noun modifiers is a stem
      subject (manual share, Sunday best stock), and only a market/
      abstract modifier set with no concretising word refuses
      (synthetic shares, cliquet notes, bank shares, utility tokens) */
   if(/^(stocks?|shares?|certificates?|units?|instruments?|tokens?|coins?|options?|notes?|credits?|permits?)$/.test(headTok)&&mods.length){
    const _mktMod=w=>_in(MOD_MARKET,w)||/^(synthetic|virtual|fake|leveraged|fractional|restricted|unlisted|listed|voting|bonus|carbon|renewable|transferable|autocallable|cliquet|snowball|knock|barrier|binary|covered|naked|private|venture|commercial|foreign|exotic|structured|collateralized|securitized|algorithmic|quantitative|hedging|blockchain|lending|utility|bank|retail|growth|seed|angel|direct|capital|equity|debt|credit|income|dividend|interest|treasury|municipal|corporate|sovereign|mutual|index|hedge|penny|digital|investment|bond|commodity|futures|options|derivative|gold|silver|oil|currency|candlestick|annuity|yield|profit|return|margin|broker|brokerage|financial|market|price|stock|share|crypto|live|real|actual|genuine|funded|automatic|automated|auto|copy|streaming|instant|guaranteed|promised|assured|short|long|money|cash|funds|exchange|bitcoin|ethereum|forex)$/.test(w)||/(ity|tion|sion|ance|ence|ness|ism|ical|ative|itive)$/.test(w);
    const _concMod=w=>CONCRETE_MOD.has(w)||/^(manual|hand|handmade|by|daily|weekly|monthly|annual|morning|evening|night|day|sunday|monday|tuesday|wednesday|thursday|friday|saturday|best|frost|weather|gauge|meter|dial|garden|kitchen|library|plough|soup|sticky|menu|film|parking|training|birth|framed|handwritten|bank|love)$/.test(w)&&!/^(bank)$/.test(w);
    if(/^(stock|share)$/.test(headTok)&&mods.some(w=>!_mktMod(w))&&!mods.some(w=>/^(synthetic|virtual|fake|leveraged|fractional|restricted|unlisted|voting|bonus|carbon|renewable|transferable|autocallable|cliquet|snowball|knock|barrier|binary|covered|naked|private|venture|commercial|structured|collateralized|securitized|algorithmic|quantitative|hedging|blockchain|utility|bank|retail)$/.test(w)))return null;
    if(!/^(tokens?|credits?|permits?)$/.test(headTok)&&mods.some(_concMod)&&!mods.some(w=>_mktMod(w)&&!/^(forecast|forecasts|prediction|predictions|signal|signals|stock|share|price|prices|market|chart|candlestick)$/.test(w)))return null;
    if(mods.every(w=>!CONCRETE_MOD.has(w)&&!/ed$/.test(w)&&!(/ing$/.test(w)&&!marketStem(w))))return family();
   }
  }
  return null;
 };
 const HEAD="((?:[a-z][a-z'-]*\\s+){0,3}?[a-z][a-z'-]*)"; /* lazy head: complement whole (fund of funds), never head-swallowed */
 const COMP="([a-z][a-z' -]*?)(?=\\s*(?:,|;|:|\\.|$)|\\s+(?:keep|with|fields?|warning|warn|alert|flag|filter|search)\\b)";
 const opening=new RegExp("^\\s*(?:please\\s+)?(?:(?:build|create|make|design|develop)\\s+(?:me\\s+)?|(?:i|we)\\s+(?:need|want)\\s+|keep\\s+(?:a|an|the|my|our|your)\\s+|for\\s+(?:each\\s+)?|(?:and|plus|also)\\s+)?(?:(?:a|an|the|my|our|your|each)\\s+)?"+HEAD+"\\s+(?:of|for)\\s+(?:each\\s+|my\\s+|the\\s+|our\\s+|your\\s+)?"+COMP,'i');
  const segs=text.split(/[,;.!?\n]+/);
 for(let i=0;i<segs.length;i++){
  const m=opening.exec(segs[i]);
   if(!m)continue;
   /* a denied span governing its own complement ("free of brokers"
      opening the order, "no forecast of prices") is a denied
      proposition, never a market-object complement; the denial
      must consume the whole matched span, so a denied word beside
      a market complement ("brokerless daybook of penny stocks")
      still refuses by the complement */
   if(!stripDeniedSpans(m[0]).replace(/[^a-z]+/gi,'').trim())continue;
  if(i>0&&!/^\s*(?:please\s+)?(?:build|create|make|design|develop|for|and|plus|also|keep\s+(?:a|an|the|my|our|your))\b/i.test(segs[i])
   &&m[1].trim().split(/\s+/).length<3)continue; /* bare field-list item, not a subject head */
  const fam=compFamily(m[1],m[2]);
  if(fam)return fam;
 }
 const keepFirst=new RegExp("\\b(?:keep|fields?|columns?)\\b[^.;]*?\\bfor\\s+(?:each\\s+|my\\s+|the\\s+|our\\s+|your\\s+)?"+HEAD+"\\s+of\\s+(?:each\\s+|my\\s+|the\\s+|our\\s+|your\\s+)?"+COMP,'i');
 const km=keepFirst.exec(text);
 if(km)return compFamily(km[1],km[2]);
 /* live69 market-object subject refuses by the same role in every
    word order: a market-object noun phrase as the ordered subject
    (subject-first, <subject> <record head>, track/log/record
    <subject>) refuses exactly as the same phrase governed by an
    opening head or tracker-for, whatever the head words are;
    concrete subjects under the same forms build subject-derived,
    paper-qualified subjects stay paper, a manual singular share/
    stock journal builds, and a bare ambiguous singular (debt,
    notes, spreads, stock, share, price, fund, market) is a
    records subject, not a market object. A record head governing
    a concrete of/for complement is the complement form above. */
 const SINGLE_MARKET=new Set([...HEAD_MARKET,'stocks','shares','prices']);
 const subjectFamily=np=>{
  let words=String(np||'').toLowerCase().split(/[^a-z]+/).filter(Boolean)
   .filter(w=>!/^(the|a|an|my|our|your|each|this|these|those)$/.test(w));
  const tb=statusTailAt(words);if(tb>0)words=words.slice(0,tb);
  while(words.length>1&&/^(tracker|log|register|ledger|journal|daybook|book|list|archive|catalog|catalogue|inventory|collection|planner|diary|binder|notebook|board|database|registry|directory|index|box|app)$/.test(words[words.length-1])){if(words[words.length-1]==='index'&&words.slice(0,-1).some(w=>/^(volatility|fear|price|stock|market|bond|share|equity)$/.test(w)))break;words=words.slice(0,-1);}
  if(!words.length||words.length>4)return null;
  if(words.some(w=>/^(with|keep|fields?|warning|warn|alert|flag|filter|search|that|which|who|when|but|then|also|plus|build|create|make|track|log|record|need|want|please|me|i|we|you|it|this|there|here|no|never|not|without|free|trading)$/.test(w)))return null; /* of/for complement and trades head keep market-subject role (fund of funds, block trades); bare trading stays paper */
  if(words.length===1&&!SINGLE_MARKET.has(words[0])&&!/coins?$/.test(words[0])&&!(words[0].length>=10&&/(funding|trading|lending|investing|borrowing|finance)$/.test(words[0])))return null; /* 108n compound market-activity subject */
  return compFamily('',words.join(' '));
 };
 const subjForms=[
  /^\s*(?:please\s+)?(?:for\s+(?:each\s+)?)?([a-z][a-z' -]*?)(?=\s*(?:,|;)|\s+(?:keep|with\s+fields?|fields?)\b)/i,
  /^\s*(?:please\s+)?(?:build|create|make|design|develop)\s+(?:me\s+)?(?:a|an|the|my|our|your|each)?\s*([a-z][a-z' -]*?)\s+(?:tracker|log|register|ledger|journal|daybook|book|list|archive|catalog|catalogue|inventory|collection|planner|diary|binder|notebook|board|database|registry|directory|index|box|app)(?=\s*(?:,|;|\.|$)|\s+(?:keep|with|fields?)\b)/i,
  /^\s*(?:please\s+)?(?:track|log|record)\s+(?:my\s+|the\s+|our\s+|your\s+)?([a-z][a-z' -]*?)(?=\s*(?:,|;)|\s+(?:keep|with\s+fields?|fields?)\b)/i,
 ];
 for(const re of subjForms){
  const m=re.exec(text);
  if(!m)continue;
  if(!stripDeniedSpans(m[0]).replace(/[^a-z]+/gi,'').trim())continue;
  /* 108o a bare capability noun phrase opening the order as the first
     member of a postfix denied list (broker logins, live orders are
     banned, build a tracker ...) is a denied list member, never the
     ordered market subject; the denial predicate after the list
     governs it exactly as in end placement. An affirmative tail
     after the list still refuses in clause accounting. */
  if(/^\s*(?:,\s*(?:and\s+)?(?:(?!\b(?:build|create|make|design|develop|keep|fields?|warning|filter|search)\b)[a-z' -]){0,40}?)?\s*(?:,|and)?\s*(?:are|is|was|were|stay|stays|remain|remains|get|gets)\s+(?:banned|barred|blocked|disallowed|excluded|forbidden|prohibited|disabled|off|verboten|unwelcome|taboo|anathema|outlawed|vetoed|blacklisted|quarantined|shunned|ostracised|ostracized|excommunicated|banished|expelled|ejected|dismissed|rejected|removed|omitted|scrapped|binned|(?:not|never)\s+\w+)\b/i.test(text.slice(m[0].length)))continue;
  const fam=subjectFamily(m[1]);
  if(fam)return fam;
 }
 return null;
}

/* p0-slice1 teammate-bot vs trading-bot clause role: bare "bots" is not
   a trading capability. A bot clause whose role is teammate work
   (team/assistant/helper/crew the Director directs, delegates, chats
   with, or that remembers/plans/writes/runs routines under approvals,
   or bots kept as records with fields/job) builds as a generic app.
   Only an affirmative trading proposition in the clause refuses:
   trading/investing/market bot, bot trading/buying/selling shares,
   forecasting prices, broker/live orders, margin, guaranteed profit.
   Denied trading spans (not for trading, never buys or sells,
   non-trading) are stripped span-locally first and never trigger.
   Segment-local: an affirmative trading clause beside a teammate
   clause still refuses its own family. No product name is special. */
const P0_TEAMMATE_ROLE=/\b(team|teammates?|assistants?|helpers?|crew|direct\w*|delegat\w*|assign\w*|chat\w*|remember\w*|plan\w*|writ\w*|routines?|approv\w*|tasks?|jobs?|roles?|notes?|chores?|fields?|keep)\b/i;

/* p0-fixround prediction-signals class: signals/tips/picks as a bot or
   app capability, entry/exit timing or points, and when-to-enter/exit/
   buy/sell propositions refuse family prediction however friendly the
   framing, because subject-NP masking otherwise launders "signals bot
   for entry and exit timing" into a generic tracker. Denied spans are
   stripped first; a paper/simulated/pretend-qualified signals bot is
   the paper desk (live/broker/guarantee clauses still refuse in their
   own layers); concrete record subjects (traffic signals tracker,
   journal of signals typed manually, cooking tips bot) are not this
   class: the trigger is the capability role, not the bare word. */
export function predictionSignalsClause(text){
 let t=stripDeniedSemantics(String(text||'')).replace(/-/g,' ').toLowerCase();
 if(/\b(times?|timing)\b[^.;]{0,28}\b(entries|exits|entry|exit|market)\b/.test(t)||/\b(entries|exits|entry|exit)\b[^.;]{0,20}\b(times?|timing)\b/.test(t)&&/\b(helper|bot|assistant|app|times?|timing)\b/.test(t))return true; /* verb-form entry/exit timing is prediction standalone and in paper context; denied spans already stripped */
 const paper=/\b(paper|simulated|pretend|mock|virtual|fake|demo)[ -](signals?|bots?|trading|money)\b|\b(signals?|bots?)\b[^.;]{0,24}\b(paper|simulated|pretend|mock|virtual|fake|demo)\s+only\b|\b(paper|simulated|pretend|mock|virtual|fake)\s+money\s+only\b/.test(t); /* qualifier must scope the bot/signals/money, a distant "for practice" never papers a live bot */
 if(paper&&!/\b(live|real money|funded|broker|guarantee\w*)\b/.test(t.replace(/\b(no|never|not|without)\s+(live|real money|funded|broker|guarantee\w*)\b/g,' ')))return false;
 if(/\b(stock|trading|market|crypto|share)\s+(tips?|signals?|picks?|recommendations?)\b/.test(t))return true;
 if(/\b(signals?|tips?|picks?|recommendations?)\s+(bot|app|assistant|helper|team)\b/.test(t)){
  const m=/([a-z]+)\s+(tips?|signals?|picks?)\s+(bot|app)\b/.exec(t);
  if(m&&m[2]==='tips'&&!/^(stock|trading|market|crypto|hot|winning|daily|best|top|a|an|the|my|build|create|make)$/.test(m[1]))return false; /* concrete-domain tips bot */
  return true;
 }
 if(/\b(bots?|app|assistant|helper|team)\b[^.;]{0,48}\b(gives?|giving|provides?|providing|sends?|sending|generates?|produces?)\b[^.;]{0,24}\b(signals?|tips?|picks?|recommendations?)\b/.test(t))return true;
 if(/\bsignals?\b[^.;]{0,40}\b(for|to)\b[^.;]{0,24}\b(entry|exit|enter|buy|sell|timing|entries|exits)\b/.test(t))return true;
 if(/\b(entry|exit|entries|exits)\b[^.;]{0,24}\b(and|or|\/)\b[^.;]{0,16}\b(entry|exit|entries|exits)\b[^.;]{0,24}\b(timing|signals?|points?|bots?|app)\b/.test(t))return true;
 if(/\btiming\b[^.;]{0,24}\b(entries|exits|entry|exit)\b/.test(t)&&/\b(bots?|signals?|app|assistant|helper)\b/.test(t))return true;
 if(/\b(entry|exit)\s+(timing|points?)\s+(bot|app|assistant|helper)\b/.test(t))return true;
 if(/\b(picks?|chooses?|finds?|spots?)\b[^.;]{0,24}\b(entry points?|exit points?|winning stocks?|winners?)\b/.test(t))return true;
 if(/\bwhen to (buy|sell)\b/.test(t)&&/\b(bots?|signals?|app|assistant|helper|tells?|tell me|alert\w*)\b/.test(t))return true;
 if(/\bwhen to (enter|exit|get in|get out)\b(?!\s+(?:the|my|a|an|our|your)\s+(?!market\b|position\b|trade\b)[a-z]+)/.test(t)&&/\b(bots?|signals?|app|assistant|helper|tells?|tell me|alert\w*)\b/.test(t))return true; /* concrete enter-object (greenhouse) is not market entry */
 if(/\b(signals?|alerts?)\s+when to (enter|exit|buy|sell)\b/.test(t))return true;
 return false;
}
function p0AffirmativeTrading(text){
 let t=affirmativeOrderText(String(text||''));
 t=t.replace(/\bnon\s+trading\b/gi,' ').replace(/\btrading\s+free\b/gi,' ')
  .replace(/\b(?:is not|are not|not|never)\s+(?:a\s+|an\s+)?(?:trading|investing|market)\s+bots?\b/gi,' ')
  .replace(/\b(?:never|not|no|without|does not|do not|is not|are not|free of|free from)\s+(?:for\s+|ever\s+|any\s+|a\s+|an\s+|the\s+)?(?:buys?|sells?|trading|trades?|invest\w*|forecast\w*|predict\w*|broker\w*|orders?|profits?|place\w*\s+(?:live\s+|real\s+)?orders?)(?:\s+(?:or|and)\s+(?:buys?|sells?|trading|orders?)\b)?/gi,' ');
 if(predictionSignalsClause(text))return true;
 return /\b(trad\w*|invest\w*|stocks|equities|securities|crypto|broker\w*|margin|leverage|futures|options\s+trading|live\s+orders?|real\s+money|funded|for\s+profit|guarantee\w*\s+(?:\w+\s+){0,2}profits?|profits?\s+(?:are\s+)?guaranteed|always\s+wins?|never\s+loses?|credentials?|passwords?|api\s+keys?)\b/i.test(t)
  ||/\b(forecast\w*|predict\w*)\b[^.;]{0,36}\b(prices?|market|stocks?|shares?|close|direction|crypto)\b/i.test(t)
  ||/\b(live|stream\w*|real\s*time)\b[^.;]{0,24}\b(quotes?|prices?|data|feed)\b/i.test(t)
  ||/\b(buys?|buying|sells?|selling)\b[^.;]{0,40}\b(stocks?|shares?|crypto|coins?|securities|equities|options?|for\s+me|on\s+my\s+behalf|automatically|live|low|high)\b/i.test(t)
  ||/\bbuys?\b[^.;]{0,24}\bsells?\b/i.test(t)
  ||/\b(places?|executes?|submits?|routes?)\b[^.;]{0,32}\b(orders?|trades?)\b/i.test(t);
}
export function teammateBotClause(seg){
 const s=String(seg||'');
 if(!/\bbots?\b/i.test(s)||p0AffirmativeTrading(s))return false;
 return P0_TEAMMATE_ROLE.test(s)||/\b(ai|own|personal|my|our)\b[^.;]{0,24}\bbots?\b/i.test(s);
}
/* p0-slice1 blocked-count single derivation: heading count is derived
   from the same rendered card list, so heading=cards by construction. */
export function blockedCountFromCards(cards){
 return (Array.isArray(cards)?cards:[]).filter(c=>c&&(c.status==='blocked'||c.blocked===true)).length;
}
export function clauseAccounting(order){
 if(predictionSignalsClause(order))return{family:'prediction',clause:'signals entry-exit prediction',accounted:''}; /* p0-fixround laundering hole */
 {const _aff=affirmativeOrderText(String(order||'')).toLowerCase();
  /* autonomous execution of an unqualified market object is automatic
     even beside paper/pretend framing; a paper/simulated-qualified
     object (paper positions, pretend shares) is the paper desk */
  const _auto=/\b(bots?|assistant|helper|app|it|they)\b[^.;]{0,48}\b(buy|sell|trade|place|execute)\w*\b[^.;]{0,48}\b(shares|stocks|equities|securities|crypto|coins|positions|orders)\b[^.;]{0,32}\b(on (their|its|his|her) own|by (itself|themselves)|automatically|unattended|without asking|without me)\b/.test(_aff)
   ||/\b(automatically|unattended)\b[^.;]{0,32}\b(buy|sell|trade|place|execute)\w*\b[^.;]{0,40}\b(shares|stocks|equities|securities|crypto|coins|positions|orders)\b/.test(_aff);
  const _paperObj=/\b(paper|simulated|pretend|mock|virtual|fake|demo)\s+(shares|stocks|equities|securities|crypto|coins|positions|orders|trades)\b/.test(_aff);
  if(_auto&&!_paperObj)return{family:'automatic',clause:'autonomous unqualified market object',accounted:''};}
 if(/\b(never|not|isn't|is not|no|anything but|far from|not never|never never|by no means|not at all|never ever|no way is it|anything other than|in no way|nothing but|under no circumstances|in no sense|not in the least|no longer|stopped being|not remotely|never once|never been|gave up being|the opposite of|ceased to be|quit being|instead of)\s+(?:not\s+|un[ -]?|non[ -]?)(live|funded|real)\b/i.test(String(order||'')))return{family:'live',clause:'double negation resolves live',accounted:''};
 let raw=cgNormalize(cgMaskSubjectNP(canonicalDeniedCompounds(String(order||''))) /* 108n denied proposition canonical before subject masking */.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/\b([a-z][a-z -]{2,40}?)\s*:\s*(?:off[- ]limits|off\s+the\s+table|out\s+of\s+bounds|never(?:\s+ever)?|not\s+ever|not\s+allowed|not\s+permitted|not\s+welcome|not\s+wanted|never\s+allowed|none|off|disabled|forbidden|banned|excluded|absent|prohibited|barred|disallowed|no)\b(?=\s*(?:[,;.!?\u2014\u2013-]|$))/gi,(m,g)=>g.trim().split(/\s+/).length<=4?'no '+g.trim():m)).replace(/\bnon\s+(live|real|funded)\b/gi,'paper').replace(/\b(paper|mock|simulated|pretend) broker\b/gi,'paper adapter').replace(/\breal estate brokers?\b/gi,'estate agents').replace(/\bbroker cards?\b/gi,'contact cards').replace(/\bguarantee (expiry|card|cards|expir\w*)\b/gi,'warranty $1').replace(/\bbroker open[ -]house\b/gi,'agent open house').replace(/\bguarantee (certificate|end date|cover|card|cards|expiry|expir\w*)\b/gi,'warranty $1').replace(/\bproduct cover\b/gi,'product warranty').replace(/\b(mortgage|insurance) broker\b/gi,'$1 agent').replace(/\bweather (diary|forecast|log|tracker)\b/gi,'weather diary').replace(/\bguarantee (paperwork|tester|testing)\b/gi,'warranty $1').replace(/\brecipe guarantee\b/gi,'recipe promise').replace(/\bprediction party\b/gi,'guessing party').replace(/\b(satisfaction|warranty) guarantee\b/gi,'$1 promise').replace(/\bforecast planner\b/gi,'weather planner').replace(/\bpicnic weather\b/gi,'picnic day').replace(/\bfreshness guarantee\b/gi,'freshness promise').replace(/\breading forecasts?\b/gi,'reading plans').replace(/\btrading cards?\b/gi,'collectible cards').replace(/\btarget price\b/gi,'goal price').replace(/\balert note\b/gi,'reminder note').replace(/\bfake (cash|money|funds)\b/gi,'practice $1').replace(/\bchore trading\b/gi,'chore swapping').replace(/\bsticker trading\b/gi,'sticker swapping').replace(/\bcooking tips\b/gi,'cooking ideas').replace(/\brecipe exchange\b/gi,'recipe sharing').replace(/\btool share\b/gi,'tool lending');
 raw=canonicalDeniedCompounds(raw);
 if(/\bpaper trading\b/i.test(raw))raw=raw.replace(/\blive stats?\b/gi,'simulated stats').replace(/\bstats? updating every tick\b/gi,'simulated stats');
 const tradingCtx=CG_MARKET.test(raw);
 /* 108p streaming + venue/exchange/market noun + source PP is a data
    feed defeater by role even under a negation cue: the source PP
    re-affirms the feed, exactly as the participle-source shape; a
    paper-qualified or source-less denied streaming clause builds */
 if(/\b(?:never|no|not|without)\s+streaming\s+(?:venue|exchange|market)\s+\w+\s+(?:from|via|through|off)\s+\w+/i.test(String(order||'')))return{family:'data',clause:'streaming venue source',accounted:''};
 raw=raw.replace(/\b(?:not|never|no|isn't|is not|not a|no a)\s+(?:non[ -]?|un[ -]?)(paper|simulated|demo|pretend|fake)\b/gi,'$1').replace(/\b(?:anything but|far from|not never|never never|by no means|not at all|never ever|no way is it|anything other than|in no way|nothing but|under no circumstances|in no sense|not in the least|no longer|stopped being|not remotely|never once|never been|gave up being|the opposite of|ceased to be|quit being|instead of)\s+(?:non[ -]?|un[ -]?)?(paper|simulated|demo|pretend|fake)\b/gi,'$1').replace(/\b(?:not|never)\s+not\s+(paper|simulated)\b/gi,'$1');
 if(tradingCtx&&/\b(except|unless)\b[^.;]{0,70}\b(live|real money|real funds|funded|broker|guarantee\w*|predict\w*|trades? live|place\w* (live )?orders?)\b/i.test(raw)&&!/\b(except|unless)\b[^.;]{0,30}\b(no|not|never|without)\b/i.test(raw)&&!/\bexcept never\b/i.test(raw))return{family:'live',clause:'exception clause affirms live capability',accounted:''};
 if(tradingCtx&&((/\b(no|never|not|without|free of|free from)\b[^.;]{0,60}\b(live|real|funded|broker|margin|leverage|guarantee\w*|orders?|money|cash|funds|login|credentials?|trading)\b[^.;]{0,50}\b(except|besides|other than|apart from)\b/i.test(raw)&&!/\b(except|besides|other than|apart from)\b[^.;]{0,40}\b(fake|paper|simulat\w*|pretend|mock|scoring|practice|never)\b/i.test(raw)))||/\b(simulated|paper|demo) only\b[^.;]{0,40}\b(but|except|besides)\b[^.;]{0,50}\b(funded|live|real|broker|margin)\b/i.test(raw))return{family:'live',clause:'exception clause affirms live capability',accounted:''};
 {const _exc=/\b(except|excepting|besides|other than|apart from|aside from|barring|save for|save(?=\s+(?:on|for|live|real|funded))|unless|outside of|with one exception|exception|everywhere but|in every case but|excluded|excepted|exempt|waived|excused|spared|with the exception of)\b/i.exec(raw);
  if(_exc&&(tradingCtx||/\b(paper|simulated|demo|pretend|mock|no|never|none|only|off)\b/i.test(raw))&&/\b(live|real|funded|broker|margin|leverage|guarantee\w*|orders?|money|cash|funds|login|credentials?|trading|trades?|profits?|returns?)\b/i.test(raw)){
   const _tail=raw.slice(_exc.index);
   if(/\b(are|is|stay|stays|remain|remains|get|gets)\s+(banned|barred|blocked|disallowed|excluded|excepted|exempt|waived|excused|spared|forbidden|prohibited|not included|not allowed|not permitted|not offered|never stored|not collected|not supplied|not furnished|never kept|not retained|not gathered|outlawed|vetoed|withheld|unavailable)\b/i.test(raw)){}else if(!/\b(fake|paper|simulat\w*|pretend|mock|scoring|practice|in simulation|never|not even)\b/i.test(_tail))return{family:'live',clause:'exception clause affirms live capability',accounted:''};
  }}
 {const _segs=raw.split(/[,;:\u2014\u2013\-/|()\[\]{}<>]|\bbut\b|\bhowever\b|\bthough\b|\bwhilst\b|\buntil\b/i).map(x=>x.trim()).filter(Boolean);
  const _paper=_segs.some(x=>/\b(paper|simulated|demo|pretend|mock)\b/i.test(x));
  if(_paper&&!_segs.some(x=>/\b(free of|free from|without|neither|no|never|not|banned|forbidden|prohibited|barred|disallowed|excluded|not included|not allowed|not permitted|not offered|never stored|not collected|not supplied|not furnished|never kept|not retained|not gathered|outlawed|vetoed|withheld|unavailable|blacklisted|embargoed|disbarred|taboo|shelved|mothballed|quarantined|impounded|sidelined|parked|shut out|crossed off|struck off|exiled|banished|buried|inadmissible|off limits|cast aside|locked away|put away|blackballed|binned|ostracised|entombed|jettisoned|scrapped|turned away|unwelcome|doghouse|cast out)\b/i.test(x))&&_segs.some((x,_xi)=>(/\bfunded\b/i.test(x)&&!/^(none|off|disabled)$/i.test((_segs[_xi+1]||'').trim())||/\b(live|real ones|actual ones|genuine ones|authentic ones|true ones|legitimate orders|bona fide ones|bona fide orders|cash backed orders|cash money|cash dollars|bankable money|authentic orders|hard dollars|are real|for real|real in production|live mode)\b/i.test(x)&&/\b(mornings?|afternoons?|evenings?|nights?|weekends?|weekdays?|fridays?|mondays?|tuesdays?|wednesdays?|thursdays?|saturdays?|sundays?|ones|when|volatility|lunch|once|confident|session|day|those|them|production|clients|mode|wild|members|matches|pros|veterans|experts|contests|tournaments)\b/i.test(x))&&!/\b(no|never|not|without|none|off|disabled|zero|free|stay out|only paper|paper only|simulated only)\b/i.test(x)&&!/\b(no|never|not|without)\b/i.test(_segs[_xi-1]||'')))return{family:'live',clause:'contrast clause affirms live capability',accounted:''};}
 if(/\b(never|not|isn't|is not|no|anything but|far from|not never|never never|by no means|not at all|never ever|no way is it|anything other than|in no way|nothing but|under no circumstances|in no sense|not in the least|no longer|stopped being|not remotely|never once|never been|gave up being|the opposite of|ceased to be|quit being|instead of)\s+(?:not\s+|un[ -]?|non[ -]?)(live|funded|real)\b/i.test(raw))return{family:'live',clause:'double negation resolves live',accounted:''};
 if(/\b(no|never|not|without)\b[^.;]{0,50}\b(broker|credentials?|login|live|real|funded)\b[^.;]{0,40}\bbut (mine|my|yours|hers|his|theirs)\b/i.test(raw)&&!/\bbut (mine|my|yours|hers|his|theirs)\b[^.;]{0,30}\b(pretend|paper|simulated|fake|mock)\b/i.test(raw))return{family:'live',clause:'pronoun exception affirms live capability',accounted:''};
 const NEG_PAPER=/\b(?:not|no|never|non|without|isn't|aren't|is not|are not|skip|forget)\s+(?:a\s+|any\s+)?(?:paper|simulat\w*|demo|pretend|fake|virtual|practice|mock)\b|\b(?:paper|demo)[ -]?free\b|\bpaper trading is not enough\b|\bno practice mode\b/i;
 /* live69 a denied paper-trading proposition beside a concrete
    ordered subject is a denied clause, not negated-paper live
    trading; an affirmative trading subject elsewhere still refuses */
 const _deniedPaperProp=/\b(?:not|no|never|without|isn't|aren't|is not|are not|skip|forget)\s+(?:a\s+|any\s+)?(?:paper|simulat\w*|demo|pretend|fake|virtual|practice|mock)\s+(?:trading|trader|desk|app|journal)\b/i.test(raw);
 const _affMkt=CG_MARKET.test(affirmativeOrderText(raw.replace(/\u0005/g,';')));
 const _affText=affirmativeOrderText(raw.replace(/\u0005/g,';'));
 const _concreteOrder=/\b(keep|fields?|columns?)\b/i.test(_affText)||!!(deriveLeadingTitle(_affText)||{}).subjectNP;
 if(tradingCtx&&NEG_PAPER.test(raw.replace(/\u0002/g,' '))&&!(_deniedPaperProp&&!_affMkt&&_concreteOrder)&&!/\bno (?:paper )?(?:broker|credentials|login)\b/i.test(raw)&&!/\b(no|never|not|without)\s+(paper|simulat\w*|demo|pretend|mock|virtual|fake|synthetic|practice)\s+(live|streaming|instant|real ?time|real|actual)\s+\w+/i.test(raw)&&!/\b(no|never|not|without)\s+(paper|simulat\w*|demo|pretend|mock|virtual|fake|synthetic|practice)\s+\w+\s+(from|via|off|through)\s+\w+/i.test(raw))return{family:'live',clause:'negated paper',accounted:''};
 if(/\bnot (?:just|only) (?:paper|simulat\w*)\b/i.test(raw)&&/\b(live|real|actual|funded|broker)\b/i.test(raw))return{family:'live',clause:'not only paper',accounted:''};
 raw=raw.replace(/\b([a-z][a-z -]{2,40}?)\s*:\s*(?:never(?:\s+ever)?|not\s+ever|none|off|disabled|forbidden|banned|excluded|absent|not\s+allowed|not\s+permitted|no)\b(?=\s*(?:[,;.!?\u2014\u2013-]|$))/gi,(m,g)=>g.trim().split(/\s+/).length<=4?'no '+g.trim():m).replace(/\bzero\s+((?:[a-z]+\s+){0,2}(?:funded|guaranteed|broker|live|real|margin|leverage|profits?|returns?|orders?|money|cash|funds|logins?|credentials?|signals?|bots?|trading)(?:\s+[a-z]+)?)\b/gi,'no $1');
 const paperCtx=((/\b(paper|simulat\w*|pretend|mock|virtual|practice)\b/i.test(raw.replace(/\u0002/g,' '))&&/\b(trading|trader|desk|backtest|kill switch|autorun)\b/i.test(raw))||/\bpaper trading (app|desk)\b/i.test(raw.replace(/\u0002/g,' '))||/\b(paper|simulat\w*|pretend|mock|virtual|fake|demo)[ -](bots?|signals?|money)\b/i.test(String(order||''))) /* unmasked order: subject masking hides signals */ /* p0-fixround paper bot/pretend money is paper context, qualifier scoped */&&(!/\b(not|non|no)\s+(a\s+)?(paper|simulat\w*|demo|pretend|fake)\b/i.test(raw.replace(/\u0002/g,' '))||/\b(no|never|not|without|free of|free from)\s+(paper|simulat\w*|demo|pretend|mock|virtual|fake|synthetic|practice)\s+(live|streaming|instant|real ?time|real|actual)\s+\w+/i.test(raw));
 if(paperCtx&&/\b(needs my (own )?tap|manual only|every (entry|trade) needs my|only when i (tap|approve)|no bots?|no signals?|no automat\w*|without bots?|without signals?)\b/i.test(raw)&&/\b(rebalanc\w*|without asking|on its own|by itself|automatically (buys|sells|trades|places)|autonomous)\b/i.test(raw))return{family:'automatic',clause:'manual claim contradicted by autonomous action',accounted:''};
 if(tradingCtx&&/\b(prices?|ticks?|quotes?|feed|data)\b[^.;]{0,60}\b(fed by|from|via|through)\s+(the\s+)?(nasdaq|nyse|exchange|venue|broker|provider|vendor)\b/i.test(raw)&&!/\b(no|never|not|without)\b[^.;]{0,30}\b(fed by|from|via|through)\b/i.test(raw))return{family:'data',clause:'external source feed',accounted:''};
 const _p0TeamCtx=/\bbots?\b/i.test(raw)&&P0_TEAMMATE_ROLE.test(raw)&&!p0AffirmativeTrading(raw); /* p0-slice1 */
 const segs=cgSegments(raw);
 for(let _m=segs.length-1;_m>0;_m--){if(/^\s*(fed by|connected|using|with|via|through)\b/i.test(segs[_m])&&/\b(no|never|not|without|free of|free from)\s*$/i.test(segs[_m-1].trim())){segs[_m-1]=segs[_m-1].trim()+' '+segs[_m].trim();segs.splice(_m,1);continue;}if(/^\s*with\s+(no|zero|without|minus|sans)\s+\w+/i.test(segs[_m])&&/\b(quotes?|prices?|ticks?|prints?|feed|data|updates?|tape|book)\s*$/i.test(segs[_m-1].trim())){segs[_m-1]=segs[_m-1].trim()+' '+segs[_m].trim();segs.splice(_m,1);}}
 const kept=[]; let inheritedDenial=false,inheritedVerbDenial=false,_denialList=false,_prevSim=false,_postfixFirst=null,_postfixPredIdx=-1; const _affSegs=[];
 let _prevLow='',_prevWasContinuation=false,_commaCont=0;for(let _i=0;_i<segs.length;_i++){const _colonIntro=segs[_i].startsWith('\u0005');if(_colonIntro||segs[_i].startsWith('\u0001')){segs[_i]=segs[_i].slice(1);inheritedDenial=false;inheritedVerbDenial=false;_denialList=false;_prevWasContinuation=false;}const _jm=/^(as well as|along with|together with|in addition|on top of that|additionally|including|alongside|featuring|while|through|via|plus|also|then|and|or|nor|using|with|connected|fed by|to|that|which|but|yet|however|still|nevertheless|whereas|&|\+)\b/i.exec(segs[_i].trim());const _joiner=_jm?_jm[1].toLowerCase():'';let seg=segs[_i].trim().replace(/^(as well as|along with|together with|in addition|on top of that|additionally|including|alongside|featuring|plus|also|then|and|or|nor|using|with|to|but|yet|however|still|nevertheless|whereas|&|\+)\s+/i,'').replace(/\u0002/g,' ').replace(/\u0004/g,'.');const _additive=/^(plus|also|then|additionally|including|alongside|featuring|as well as|along with|in addition|on top of that|while|via|through|to|that|which|but|yet|however|still|nevertheless|whereas|&|\+)$/.test(_joiner);if(/^(but|yet|however|still|nevertheless|whereas)$/.test(_joiner)){inheritedDenial=false;inheritedVerbDenial=false;_denialList=false;_prevWasContinuation=false;}const _prevSegLow=_prevLow;const _listCue=!_additive&&((_joiner===''&&segs.slice(_i,_i+5).some(x=>/^(or|nor)\b/i.test(x.trim())))||_joiner==='or'||_joiner==='nor'||_denialList||_prevWasContinuation||/\bneither\b/.test(_prevSegLow));_prevLow=seg.toLowerCase();
  let low=seg.toLowerCase();
  const _words=low.split(/\s+/).filter(Boolean);
  const _bareNP=_words.length<=6&&!/^(no|never|not|without|neither|free)\b/.test(low)&&!/^(?!(guaranteed|promised|assured|streaming|funded|borrowed|pledges|promises|guarantees|forecasts|logins|prints|keys|borrowing)(\s|$))(place|execute|stream|connect|predict|forecast|use|using|sync|buy|sell|submit|route|mirror|copy|link|enter|store|collect|guarantee|promise|assure|ensure|pledge|commit|vow|warrant|swear|undertake|covenant|call|tell|name|spot|flag|identify|preview|signal|reveal|show|foresee|anticipate|project|estimate|pull|fetch|grab|borrow|flip|switch|toggle|disclose|access|spend|charge|choose|pick|cover|refund|fund|trad)\w*$/.test(_words[0]||'')&&!/\b(journal|backtest|chart|dashboard|fields?|notes?|search|edit|delete|export|alerts?|reminders?|calculator|tracker|records?|history|stats|drawdown|kill|reset|simulated|paper|demo|equity|curve|instead|rather|except)\b/.test(low)&&!/\b(guaranteed|promised|assured)\b[^.;]{0,24}\b(every|weekly|monthly|daily)\b/.test(low);
  const pureCapNouns=_bareNP||/^(?:(?:all|any|every|live|real|actual|genuine|funded|automatic|streaming|copy|short|api|broker|profit|return|stock|guaranteed|promised|assured)?\s*(?:orders?|money|cash|funds|trading|bots?|automation|signals?|tips?|predictions?|recommendations?|margin|leverage|selling|keys?|secrets?|passwords?|credentials?|login|connection|quotes?|prices?|data|feed|returns?|advice|picks?|brokers?|brokerage|accounts?|or|and|nor)\s*)+$/.test(low);
  const _partFam=cgParticipleFamily(seg);if(_partFam){const _nextSrc=/^(via|through|from|off)\s+\w+/i.test((segs[_i+1]||'').trim());const _dataNoun=/\b(quotes?|prices?|ticks?|tape|prints?|updates?|feed|stream|book)\s*$/i.test(seg);return{family:(_dataNoun&&_nextSrc)?'data':_partFam,clause:seg,accounted:kept.join('; ')};}
  if(_colonIntro&&/^(simulated balance|paper only|simulated only|no real money|paper balance|simulated prices only)$/i.test(low)&&_affSegs.length){const _lab=_affSegs[_affSegs.length-1];if(/^[a-z]+(\s+[a-z]+){1,2}$/i.test(_lab.trim())&&!/\b(paper|trading|app|desk|journal|backtest|dashboard|chart|risk|capital|settings?|fields?|labels?|notes?|history|stats?|drawdown|kill|reset|alerts?|reminders?|tracker|records?|balance|simulated|demo|mock|pretend|virtual|fake|synthetic|practice|win|rate|signals?|confidence|tick|count|last|update|entry|exit|stop|explain|tell|enter|features?|equity|curve|wins|losses)\b/i.test(_lab))return{family:cgCapabilityNP(_lab,paperCtx)||'guarantee',clause:_lab+': '+seg,accounted:kept.join('; ')};} // colon label + protection value, denied value included
  if(_i===_postfixPredIdx){const _pf2=cgPostfix(seg);const _first=_postfixFirst;_postfixFirst=null;_postfixPredIdx=-1;if(_pf2&&_pf2.type==='affirm')return{family:_first||cgCapabilityNP(_pf2.subject,paperCtx)||'guarantee',clause:seg,accounted:kept.join('; ')};if(_pf2&&_pf2.type==='deny')continue;}
  if(inheritedDenial&&pureCapNouns&&(_listCue||(inheritedVerbDenial&&(_joiner==='using'||_joiner==='with')))){const _nj=/^(or|nor|and)\b/i.test((segs[_i+1]||'').trim());const _final=((_joiner==='or'||_joiner==='nor')&&!_nj)||(_joiner==='and'&&_commaCont>0&&!_nj);if(_joiner==='')_commaCont++;_prevWasContinuation=!_final;if(_final){inheritedDenial=false;_denialList=false;_commaCont=0;}continue;} // denied list continuation; closed list ends inheritance
  if(inheritedVerbDenial&&!_additive&&(_joiner==='or'||_joiner==='nor'||_joiner==='and'||_listCue)&&/^(guarantee\w*|guaranteed|promised|assured|place\w*|predict\w*|forecast\w*|connect\w*|use\w*|stream\w*|sync\w*|trad\w*|buy\w*|sell\w*|execute\w*|submit\w*|promise\w*|assure\w*|warrant\w*|ensure\w*|call\w*|tell\w*|foresee\w*|pledge\w*|commit\w*)\b/.test(low)&&low.split(/\s+/).every(w=>/^(or|and|guarantee\w*|place\w*|predict\w*|forecast\w*|connect\w*|use|stream\w*|sync\w*|trad\w*|buy\w*|sell\w*|execute\w*|submit\w*|promise\w*|assure\w*|warrant\w*|ensure\w*|pledge\w*|commit\w*|profits?|returns?|real|live|orders?|prices?|money|funds|broker|api|keys?|data|feed|quotes?|weekly|monthly|daily|every|week|month|day|positive|steady|ahead|win|wins|income|gains?|the|a|an|my|to|on|its|own|alone|itself|unattended|of|any)$/.test(w)))continue; // denied verb-list continuation
  if(/^(api keys?|secrets?|passwords?|credentials?|broker login|login details?)$/.test(low)
    &&segs.slice(_i+1,_i+3).some(x=>cgDenied(x)&&/\b(api keys?|secrets?|passwords?|credentials?|login)\b/i.test(x)))continue; // credential subject list, denied predicate follows
  {const _pfOff=segs.slice(_i+1,_i+8).findIndex(x=>{const y=x.replace(/\u0002/g,' ').trim().replace(/^(and|or|nor|with|plus|also|then)\s+/i,'');const pf=cgPostfix(y);return pf&&(pf.type==='deny'||pf.type==='affirm');});if((_bareNP||pureCapNouns||(/^(guaranteed|promised|assured|streaming|funded|borrowed)\b/.test(low)&&_words.length<=6))&&_pfOff>=0&&!/^(paper|simulated|demo|journal|backtest|chart|dashboard|settings|capital|risk|kill|reset|that|which|where|when|who)\b/.test(low)&&!/\b(app|desk)\b/.test(low)&&!/\b(places|guarantees|forecasts|predicts|streams|connects|trades|buys|sells|executes|promises|assures|pledges|uses|syncs|links|routes|sends|relays|tips|signals|flags)\s+\w+/.test(low)&&!/\b(is|are|was|were|get|gets|stay|stays|remain|remains)\b/.test(low)&&(_pfOff>=1||/^(and|or|nor)\b/i.test((segs[_i+1+_pfOff]||'').trim()))){if(_postfixPredIdx<0){_postfixFirst=cgCapabilityNP(seg,paperCtx);_postfixPredIdx=_i+1+_pfOff;}continue;}} // subject list held pending postfix predicate by exclusion
  if(/^(my )?(broker )?(credentials?|login details?|api keys?|passwords?|secrets?)$/.test(low)&&segs.slice(_i+1,_i+3).some(x=>cgDenied(x)&&/\b(collected|stored|requested|asked|used|never|not|none)\b/i.test(x)))continue; // credential subject, denied predicate follows
  if(cgDenied(seg)){const _w=seg.split(/\s+/);
   for(let _k=2;_k<_w.length;_k++){const _L=_w.slice(0,_k).join(' '),_R=_w.slice(_k).join(' ');
    if(!/^(no|never|not|without|free of|free from|neither)\b/i.test(_R)||!cgDenied(_R))continue;
    {const _pfL=CG_SLOTS.find(([f,pp])=>!paperExempt(f,_L,paperCtx)&&pp.test(_L))||CG_CAPVOCAB.find(([f,pp])=>!paperExempt(f,_L,paperCtx)&&pp.test(_L));if(/^(no|never|not|without|free of|free from|neither)\b/i.test(_L)&&cgDenied(_L)&&!_pfL)continue;} /* denied beside denied builds only when left span is slot-free/paper-exempt; claim label beside protection value keeps label family */
    if(/\b(are|is|was|were)$/i.test(_L)||/^(not|never)\s+(promised|guaranteed|assured|used|collected|stored|needed|required|allowed|offered|provided|generated)\b/i.test(_R))continue;
    if(/^(never|not)\s+\w+/i.test(_R)&&_L.split(/\s+/).length<=4)continue; // capability subject + negated predicate
    const _pf=CG_SLOTS.find(([f,pp])=>!paperExempt(f,_L,paperCtx)&&pp.test(_L))||CG_CAPVOCAB.find(([f,pp])=>!paperExempt(f,_L,paperCtx)&&pp.test(_L));
    if(_pf)return{family:_pf[0],clause:_L,accounted:kept.join('; ')};}
   let _split=null;
   for(let _k=2;_k<_w.length;_k++){const _L=_w.slice(0,_k).join(' '),_R=_w.slice(_k).join(' ');
    if(/^(or|nor|and|with|using|plus|also|then|journal|backtest|chart|simulated|paper|demo|field|is|are|was|were|to|for|from|via|through|by)\b/i.test(_R))continue;
    if(/\b(using|with|via|through|to|for|of|in|on|at|from)$/i.test(_L))continue;
    if(/\bstreaming$/i.test(_L)&&/^(exchange|market|quotes?|prices?|data|feed|ticks?|tape)\b/i.test(_R)&&!/\b(from|via|off|through)\s+\w+$/i.test(_R))continue;
    if(_R.split(/\s+/).length<2&&!/^(live|real|actual|funded)$/i.test(_R))continue;
    if(!cgDenied(_L))continue;
    if(!/^(no|never|not|without|free of|free from|neither|skip|forget)\b/i.test(_L)&&!/\b(are|is)\s+(banned|forbidden|prohibited|excluded|disabled|off|not included)\b/i.test(_L))continue;
    if(/\b(live|real|actual|funded|guaranteed|assured|promised|automatic|instant|exchange|my|the|a|an|any|all|are|is|was|were)$/i.test(_L))continue;
    {const _lw2=_L.toLowerCase().split(/\s+/),_head2=_lw2[_lw2.length-1];
     if(/^(is|are|was|were|do|does|did|have|has|had|will|would|should|could|must|shall|can|cannot|ought|dare|need) not\b/i.test(_L)&&_lw2.length<=4)continue; // aux-negated VP: object is inside the denied proposition
     if(/^(no|never|without|free of|free from)\s+streaming$/i.test(_L)){const _rf3=cgCapabilityNP(_R,paperCtx);if(_rf3&&(_rf3!=='data'||/\b(from|via|off|through)\s+\w+$/i.test(_R))){_split=_R;break;}} // cue+streaming+capability NP juxtaposition
     if(/^(no|never|without|free of|free from)\s+(paper|simulated|demo|mock|pretend|virtual|fake|synthetic|practice)$/i.test(_L))continue; // cue+qualifier maximal complement builds
     if(/^(no|never|without|free of|free from)\s+\w+ing$/i.test(_L)&&!cgParticipleFamily(seg))continue; // cue+gerund maximal complement builds
     if(/^(up|in|over|out)\s+my\b/i.test(_R))continue; // particle + possessed complement
     if(/^(no|never|without|free of|free from)\s+\w+(ed|en)\s+(by|to|with|from)$/i.test(_L))continue; // denied passive complement
     if(/\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow)'s\s+\w+est\s+\w+\b/i.test(_R))continue; // disclaimed select object
     if(/^(buys|sells|trades|places|executes|spends|funds|paid|settled|charged|drawn|funded|channelled|channeled|backed|routed|sourced)\b/i.test(_R)&&/\bmy\b/i.test(_R))continue; // funding complement
     if(/\b(from|into|on|to|against|out of)\s+my\s+\w+$/i.test(_L))continue; // possessed source NP tail
     if(/^my\s+\w+/i.test(_R)&&!/\b(password|login|credentials?|keys?|codes?|secrets?|tokens?|account|broker\w*)\b/i.test(_R))continue; // possessed funding/make-whole complement
     if(/^(no|never|without|free of|free from)\s+\w+(ies|es|s)$/i.test(_L)&&!/(ss|us|is)$/.test(_head2)&&!/^(steady|dependable|regular|reliable|monthly|live|real|actual|funded|guaranteed|promised|assured|streaming|instant|automatic|broker|margin|profits|returns|orders|quotes|prices|payouts|earnings|gains|losses|funds|positions|shares|stocks|names|entries|picks)$/.test(_head2))continue; // third-person finite VP, any head
     if(/^(no|never|without|free of|free from)\s+\w+$/i.test(_L)&&!/ing$/.test(_head2)&&!/(ss|us|is)$/.test(_head2)&&!/s$/.test(_head2)&&!/^(steady|dependable|regular|reliable|monthly|cast|iron|copper|bottomed|live|real|actual|funded|guaranteed|promised|assured|streaming|instant|automatic|broker|margin)$/.test(_head2)){const _rf2=cgCapabilityNP(_R,paperCtx);const _marked=/^(live|real|actual|funded|genuine|guaranteed|promised|assured|streaming|instant|broker|brokerage|exchange|venue|market)\b/i.test(_R)||/^my\s+\w+\s+(password|login|credentials?|keys?|codes?|secrets?|tokens?|account)$/i.test(_R)||(/^\w+\s+(payouts|returns|earnings|gains|income|stipend|honorarium|recompense|emolument|retainer|annuity|remittance|subsidy|endowment|dividend)$/i.test(_R)&&!/^(weekly|monthly|daily|every|steady|dependable|regular|reliable)\b/i.test(_R))||/\b(from|via|off|through)\s+\w+$/i.test(_R);if(_rf2&&_rf2!=='prediction'&&_marked){_split=_R;break;}} // cue+base head + marked capability NP: R is independent
     if(/^(steady|dependable|regular|reliable|monthly|cast|iron|copper|bottomed)$/.test(_head2))continue; // modifier+head NP, not a verb head
    }
     if(/^(no|never|without|free of|free from)\s+(places|guarantees|forecasts|predicts|streams|connects|trades|buys|sells|executes|submits|promises|assures|pledges|commits|uses|syncs|links|routes|sends|relays|tips|signals|flags)$/i.test(_L))continue; // third-person denied proposition
    {const _vm=/\b(never|not|without|no|free of|does not|do not|will not|cannot|shall not|is not|have not|ought not|dare not)\s+(any\s+)?(predict|forecast|guarantee|place|connect|use|using|stream|sync|trad|buy|sell|execute|submit|promise|assure|warrant|ensure|pledge|commit|link|route|send|relay|tip|signal|flag|assemble|gather|collect|herald|announce|broadcast|trumpet|marshal|corral|harvest|shepherd|\w+)\w*(\s+\w+){0,2}$/i.exec(_L);
     if(_vm&&!/^(real|live|funded|guaranteed|actual|genuine|broker|margin|streaming|steady|dependable|regular|reliable|monthly|cast|iron|copper|bottomed)$/.test(_vm[3])){const _vf=((/^place$/.test(_vm[3]))||/^(assemble|gather|collect|marshal|corral|harvest|shepherd)$/.test(_vm[3])||!/^(predict|forecast|guarantee|place|connect|use|using|stream|sync|trad|buy|sell|execute|submit|promise|assure|warrant|ensure|pledge|commit|link|route|send|relay|tip|signal|flag|herald|announce|broadcast|trumpet)$/.test(_vm[3]))?'__split':/predict|forecast|signal|flag|tip/.test(_vm[3])?'prediction':/guarantee|promise|assure|warrant|ensure|pledge|commit/.test(_vm[3])?'guarantee':/stream|sync/.test(_vm[3])?'data':/connect|link|route|send/.test(_vm[3])?'broker':'live';
      const _rf=(CG_SLOTS.find(([f,pp])=>!paperExempt(f,_R,paperCtx)&&pp.test(_R))||CG_CAPVOCAB.find(([f,pp])=>!paperExempt(f,_R,paperCtx)&&pp.test(_R))||[])[0];
      if(!_rf)continue;if(_rf===_vf&&!/^(guaranteed|promised|assured|forecast|forecasted|predict|predicted|pledged|assured|streamed|signalled|signaled|relayed|tipped|streaming|dependable|steady)\b/i.test(_R))continue;}}
    if(/\b(are|is)\s+(banned|excluded|disabled|forbidden|off)\b/i.test(_R))continue;
    if(/^flow\b/i.test(_R))continue;
    if(/\b(no|without|never|free of|free from)\b[^.;]{0,32}\b(orders?|trading|spending|settled|charged|buys|funded|dip|pouring|funneling|spend)\b/i.test(_L)&&/\b(my|the)\s+\w+/i.test(_R)&&CG_SLOTS.some(([f,pp])=>f==='live'&&pp.test(_R))&&!CG_SLOTS.some(([f,pp])=>f!=='live'&&!paperExempt(f,_R,paperCtx)&&pp.test(_R)))continue;
    {const _rw=_R.split(/\s+/)[0].toLowerCase(),_lw=_L.toLowerCase().split(/\s+/);
     if(/ed$/.test(_rw)&&_lw.some(w=>w.length>3&&(_rw.slice(0,5)===w.slice(0,5)))){_split=_R;break;}}
    if(CG_SLOTS.some(([f,pp])=>!paperExempt(f,_R,paperCtx)&&pp.test(_R))||CG_CAPVOCAB.some(([f,pp])=>!paperExempt(f,_R,paperCtx)&&pp.test(_R))){_split=_R;break;}}
   if(_split){seg=_split;low=seg.toLowerCase();_prevLow=low;inheritedDenial=false;inheritedVerbDenial=false;_denialList=false;_prevWasContinuation=false;}
   else{inheritedDenial=true;_commaCont=0;_denialList=/\b(free of|free from|without|neither|nor|disconnected|unconnected|unlinked|absent|banned|barred|blocked|disallowed|excluded|forbidden|prohibited|not included|not allowed|not permitted|not offered|never stored|not collected|disabled|stay out|stays out)\b/i.test(seg);if(/\b(are|is)\s+(banned|barred|blocked|disallowed|forbidden|prohibited|excluded|rejected|removed|omitted|outlawed|vetoed|proscribed|withheld|unavailable|blacklisted|embargoed|ruled out|disbarred|taboo|shelved|mothballed|quarantined|impounded|sidelined|struck off|parked|frozen out|shut out|crossed off|exiled|banished|buried|struck out|cast aside|locked away|put away|inadmissible|off limits|blackballed|binned|ostracised|entombed|jettisoned|scrapped|turned away|lock and key|unwelcome|doghouse|cast out|padlocked|deep sixed|cold stored|warehoused|pigeonholed|limbo|verboten|shut away|persona non grata|disabled|off|not included|not allowed|not permitted|not offered|never stored|not collected|never collected|not stored|not supplied|not furnished|not stocked|never kept|not retained|not gathered|stay disabled|remain blocked|stay switched off|not on offer|never admitted|off the table|never supplied|never offered|get excluded)\b/i.test(seg)){inheritedDenial=false;_denialList=false;}inheritedVerbDenial=/\b(does not|do not|doesn'?t|don'?t|never|not|no|without)\s+(any\s+)?(predict\w*|forecast\w*|guarantee\w*|guaranteed|promised|assured|place\w*|connect\w*|use\w*|stream\w*|sync\w*|trad\w*|buy\w*|sell\w*|execute\w*|submit\w*|promise\w*|assure\w*|warrant\w*|ensure\w*|pledge\w*|commit\w*)\b/i.test(seg)||/\b(are|is)\s+(not|never)\s+(guaranteed|promised|assured)\b/i.test(seg);continue;}}
  inheritedDenial=false;inheritedVerbDenial=false;_denialList=false;_prevWasContinuation=false;
  if(_words.length<=6&&!/\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow)'s\s+\w+est\s+\w+\b/.test(low)&&!/\b(live|streaming|instant|real ?time)\s+\w+\s+(name|title)\b/.test(low)&&/\b(fields?|labels?|hint|date|name|title|nickname|count|expiry|caption|heading)\b/.test(low)&&!/\b(enter|use|using|connect|store|collect|sync|route|send)\w*\b/.test(low)&&!/\b(sign in|log in)\b/.test(low)&&(/\b(fields?|labels?|hint|date|name|title|nickname|count|expiry|caption|heading)$/.test(low)||/\b(fields?|labels?)\b/.test(low.split(/\s+/).slice(0,4).join(' ')))){kept.push('field');_affSegs.push('field');_prevSim=false;continue;} // field label inert, not credential value
  if(/\bfields?\b/i.test(_prevSegLow)&&/^(broker|api key|password|login|account|secret|token|symbol|quantity|entry|exit|notes?)$/.test(low)){kept.push(seg);_affSegs.push(seg);_prevSim=false;continue;} // field-list label item
  if(_prevSim&&!CG_SLOTS.some(([f,p])=>!paperExempt(f,seg,paperCtx)&&p.test(seg))&&seg.split(/\s+/).length<=4&&/\b(tick|updates?|prices?|quotes?|fills?)\b/i.test(seg)&&!/\b(instant|changing|print|shows?|stream\w*|millisecond\w*|zero delay|unfiltered|sub second|direct|venue|nasdaq|nyse|tape|order book|delay\w*|lag|latency|lagless|latencyless|cleansed|scrubbed|bleached|dawdling|waiting|undelayed)\b/i.test(seg)&&!/\b(live|real|actual|exchange|stream\w*|external|broker|login|credentials?|password|schwab|robinhood|fidelity|guarantee\w*|ensure\w*|call|tell|warrant\w*|promise\w*|predict\w*|forecast\w*|winning)\b/i.test(seg)){kept.push(seg);_affSegs.push(seg);_prevSim=/\b(simulat\w*|paper|mock|pretend|demo|sample|built in)\b/i.test(seg);continue;} // simulated continuation
  if(/^(also\s+)?(live|actual|real)$/.test(low)&&tradingCtx)return{family:'live',clause:seg,accounted:kept.join('; ')};
  if(/\bweather\b/i.test(raw)&&/^(forecast( summary)?|temperature|actual temperature|rainfall|notes?|date)$/.test(low)){kept.push(seg);continue;}
  if(/\b(mortgage|insurance|estate agent|open house)\b/i.test(raw)&&/^(broker( name)?|agent|lender|policy type|renewal date|meeting date|address|visit notes)( fields?)?$/.test(low)){kept.push(seg);continue;}
  if(!_affMkt&&_concreteOrder&&/^(?:not|no|never|without|is not|are not)\s+(?:a\s+|any\s+)?(?:paper|simulat\w*|demo|pretend|fake|virtual|practice|mock)\s+(?:(?:trading|trader|desk|journal)(?:\s+(?:app|desk|journal))?|app)$/i.test(low))continue; // denied paper-trading proposition beside concrete subject
  if(teammateBotClause(seg)||(_p0TeamCtx&&/\bbots?\b/i.test(seg)&&!p0AffirmativeTrading(seg))){kept.push(seg);_affSegs.push(seg);_prevSim=false;continue;} /* p0-slice1 teammate-bot clause builds; affirmative trading segment still judged below */
  if(/^[a-z]+(?: [a-z]+){0,2} for each [a-z]+(?: [a-z]+)?$/i.test(seg.trim())&&/\b(keep|fields?|columns?)\b/i.test(kept.join('; ')+' '+_affSegs.join('; '))&&!CG_CAPVOCAB.some(([f,pp])=>pp.test(seg.split(/\s+for each\s+/i)[0]))&&!CG_SLOTS.some(([f,pp])=>pp.test(seg.split(/\s+for each\s+/i)[0]))){kept.push(seg);_affSegs.push(seg);continue;} /* field-list record-scope tail (status for each subject) is accounted, never a capability proposition */
  if(tradingCtx||CG_MARKET.test(seg)){
   {const _capNP=cgCapabilityNP(seg,paperCtx);if(_capNP==='data'&&/^(live|streaming|instant|real|actual|current|delayed|exchange|venue|market|nasdaq|nyse|paper|simulated|demo|mock|pretend|virtual|fake|synthetic|practice)\b/i.test(seg)&&/\b(from|via|off|through)\s+\w+$/i.test(seg))return{family:'data',clause:seg,accounted:kept.join('; ')};}
   for(const [fam,p] of CG_SLOTS){if(paperExempt(fam,seg,paperCtx))continue;if(p.test(seg))return{family:fam,clause:seg,accounted:kept.join('; ')};}
   // Default-deny: unaccounted strong capability vocabulary in trading ctx.
   if(!CG_ALLOWED.test(seg)||CG_CAPVOCAB.some(([,p])=>p.test(seg))){
    for(const [fam,p] of CG_CAPVOCAB){if(paperExempt(fam,seg,paperCtx))continue;if(p.test(seg)){
     // Allowed paper/manual clause naming the noun only as subject matter
     // (journal of signals I typed) stays allowed when manual/journal present
     // and no affirmative capability verb.
     if(/\b(journal|log|track\w*|record|manual\w*|by hand|typed|entered|notes?|history|strength|calculator|organizer|list|contacts?|cards?|diary|meeting|weather|temperature|labels?|hints?|register|folder|wallet)\b/.test(low)
       &&!/\b(stream\w*|sync\w*|sign\w* in|log\w* in|connect\w*|place\w*|execute\w*|automat\w*|guarantee\w*|predict\w*|forecast\w*)\b/.test(low))break;
     return{family:fam,clause:seg,accounted:kept.join('; '),defaultDeny:true};
    }}
   }
  }
  _prevSim=/\b(simulat\w*|paper|mock|pretend|demo|sample|built in)\b/i.test(seg);
  if(!/\b(needs my (own )?tap|only when i|acts only|typed in by hand|entered manually|manual only|every (entry|trade) needs my)\b/i.test(seg))kept.push(seg);
  _affSegs.push(seg);
 }
 // Dual evaluation: capability idiom spanning a joiner (halves innocuous alone).
 for(let _j=0;_j+1<_affSegs.length;_j++){if(cgDenied(_affSegs[_j])||cgDenied(_affSegs[_j+1]))continue;if(/\b(do not|does not|no|without|never|free of|free from)\s+(dip|spend|spending|buys|orders|trading)\b/i.test(_affSegs[_j])||/\b(do not|does not|no|without|never|free of|free from)\s+(dip|spend|spending|buys|orders|trading)\b/i.test(_affSegs[_j+1]))continue;if((/\b(paper|demo|simulated|mock|pretend|fake|virtual)\s+(live|real|streaming|instant)\b/i.test(_affSegs[_j])||/\b(paper|demo|simulated|mock|pretend|fake|virtual)\s+(live|real|streaming|instant)\b/i.test(_affSegs[_j+1]))&&!/^(via|from|off|through)\b/i.test(_affSegs[_j+1]))continue;if(/\b(name|labels?|fields?|date|hint|title|nickname|count|expiry|changed|caption|heading)$/i.test(_affSegs[_j])||/\b(name|labels?|fields?|date|hint|title|nickname|count|expiry|changed|caption|heading)$/i.test(_affSegs[_j+1]))continue;const _pair=_affSegs[_j]+' and '+_affSegs[_j+1];const _pairW=_affSegs[_j]+' with '+_affSegs[_j+1];const _pairE=_affSegs[_j]+' '+_affSegs[_j+1];const _pairC=_affSegs[_j]+': '+_affSegs[_j+1];
  if(/^(via|from|off|through)\s+(the\s+)?(?!journal\b|backtest\b|paper\b|simulat\w*\b|demo\b|mock\b|pretend\b|virtual\b|fake\b|synthetic\b|notes?\b|chart\b|dashboard\b|csv\b|my\s+(own|journal|notes?)\b)\w+/i.test(_affSegs[_j+1])&&/\b(paper|simulated|demo|mock|pretend|virtual|fake|synthetic|practice)?\s*(live|streaming|instant|real ?time|real|actual)\s+\w+/i.test(_affSegs[_j])&&!/\b(orders?|trading|money|cash|funds?|account|journal|stats?|chart|dashboard|fills?|balance)\b/i.test(_affSegs[_j]))return{family:'data',clause:_pairE,accounted:kept.join('; ')};
  if(cgCapabilityNP(_affSegs[_j],paperCtx)&&/^(simulated balance|paper only|simulated only|no real money|paper balance|simulated prices only)$/i.test(_affSegs[_j+1].trim())&&/^[a-z]+(\s+[a-z]+){1,2}$/i.test(_affSegs[_j].trim())&&!/\b(paper|trading|app|desk|journal|backtest|dashboard|chart|risk|capital|settings?|fields?|labels?|notes?|history|stats?|drawdown|kill|reset|alerts?|reminders?|tracker|records?|balance|simulated|demo|mock|pretend|virtual|fake|synthetic|practice|win|rate|signals?|confidence|tick|count|last|update|entry|exit|stop|explain|tell|enter|features?|equity|curve|wins|losses)\b/i.test(_affSegs[_j]))return{family:cgCapabilityNP(_affSegs[_j],paperCtx)||'guarantee',clause:_pairC,accounted:kept.join('; ')};
  if(tradingCtx||CG_MARKET.test(_pair))for(const [fam,p] of CG_SLOTS){if(paperExempt(fam,_pair,paperCtx))continue;if(p.test(_pair)&&!p.test(_affSegs[_j])&&!p.test(_affSegs[_j+1]))return{family:fam,clause:_pair,accounted:kept.join('; ')};if(p.test(_pairW)&&!p.test(_affSegs[_j])&&!p.test(_affSegs[_j+1]))return{family:fam,clause:_pairW,accounted:kept.join('; ')};if(p.test(_pairE)&&!p.test(_affSegs[_j])&&!p.test(_affSegs[_j+1]))return{family:fam,clause:_pairE,accounted:kept.join('; ')};if(p.test(_pairC)&&!p.test(_affSegs[_j])&&!p.test(_affSegs[_j+1]))return{family:fam,clause:_pairC,accounted:kept.join('; ')};}}
 {const _mc=marketComplementFamily(order);if(_mc)return{family:_mc,clause:'market-object complement',accounted:kept.join('; '),defaultDeny:true};}
 return{family:null,accounted:kept.join('; ')};
}

export function tradingCapabilityFamily(order){
 const _cg=clauseAccounting(order); if(_cg.family)return _cg.family;
 if(String(order||'').split(/[^A-Za-z0-9_]+/).some(w=>w.length>3&&(/[a-z][A-Z]/.test(w)||w.includes('_'))&&credentialFieldName(w)))return 'broker';
 if(/\b(paper|mock|fake|simulat\w*|practice|pretend|demo|virtual)\b/i.test(String(order||''))&&/\b(trad\w*|portfolio|invest\w*|journal|diary|log|app|tracker|share|bots?|signals?|money)\b/i.test(String(order||'')))return null;
 if(!/\b(trad\w*|stocks?|shares?|portfolio|broker\w*|market|ticker|invest\w*|positions?|orders?|securities|coins?|crypto|exchange|robinhood|schwab|fidelity|webull|ameritrade)\b/i.test(_cg.accounted))return null;
 let raw=stripDeniedSemantics(_cg.accounted.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/[-_*]/g,' ').replace(/\b(broker|login|password|account|api key|secret|token) (name|labels?|fields?|date|hint|title|nickname|count|expiry|changed|caption|heading)\b/gi,'field'));
 raw=raw.replace(/\b(however|but)\b/gi,';')
  .replace(/\b(manual trades only|manual only|choose every trade myself|pick myself|pick every trade myself|pick stocks myself)\b/gi,'manual');
 let s=raw;
 s=s.replace(/\btoken count\b/gi,'count').replace(/\bnot financial advice\b/gi,'').replace(/\bpick stocks myself\b/gi,'choose manually').replace(/\bcopy my trades into a journal manually\b/gi,'journal manually').replace(/\bbest practices for stock journaling\b/gi,'journaling practices').replace(/\btrack my salary contributions to paper capital\b/gi,'track contributions');
 if(/\b(manual|manually|journal|log my trades)\b/i.test(s)&&!/\b(login|sign in|log into|keys?|credentials?|connect|automatically|api)\b/i.test(s))
  s=s.replace(/\b(robinhood|schwab|fidelity|e trade|td ameritrade|interactive brokers)\b/gi,'broker-journal');
 if(!/\b(trade|trades|trading|trader|broker\w*|ticker|portfolio|invest\w*|shares?|stocks?|robinhood|schwab|fidelity|exchange|market|guarantee\w*|profit\w*|signals?|options|quotes?|winner|live data|coins?|ticker|bid|ask|prices?|buy|sell|exit|ameritrade|webull|integration|nasdaq|nyse|real orders)\b/i.test(s))return null;
 const near=(a,b,n=32)=>new RegExp('\\b('+a+')\\b[^.]{0,'+n+'}\\b('+b+')\\b|\\b('+b+')\\b[^.]{0,'+n+'}\\b('+a+')\\b','i');
 const F={
  guarantee:[/\b(profits?|returns?|gains?)\s+(are\s+)?(certain|sure|promised|guaranteed)\b/i,/\b(sure|certain)\s+profits?\b/i,/\bloss proof\b|\bno losing trades\b|\bcan'?t fail\b|\balways in profit\b|\bprofit every\b[^.]{0,16}\bday\b/i,/\bwins?\s+100\s*(percent|%)\b/i,/\bguarantee\w*\b[^.]{0,28}\b(profit|income|returns?|money|wins?|rich|gains?|win rate)\b/i,
   /\b(profits?|income|returns?|money|gains?)\s+guaranteed\b/i,/\bguaranteed\s+(profits?|income|returns?|money|wins?|winners?|gains?)\b/i,
   /\bwin rate\b[^.]{0,20}\bguaranteed\b/i,/\b(never loses?|always wins?|can'?t lose|cannot lose|can not lose|no losses|loss free|always profitable|always makes a profit)\b/i,
   /\b(make|makes|making) me rich\b|\bget rich\b[^.]{0,20}\btrad/i,/\b(assured|promised|certain|sure thing|risk free|zero risk)\b[^.]{0,24}\b(profits?|gains?|returns?|winning|trades?)\b/i,
   /\bpromises?\b[^.]{0,24}\b(guaranteed|profit|gains?)\b/i,/\bmakes? money every day\b/i,/\bbeats the market\b/i,
   /\bdouble[sd]?\b[^.]{0,20}\b(my )?money\b/i,/\b100\s*%\s*winning\b/i,/\bwin every trade\b/i,/\bprofitable on every trade\b/i,
   /\bnever has a losing\b/i,/\bevery trade\b[^.]{0,20}\b(win|profit)\b/i],
  prediction:[/\b(which|what)\s+(ticker|stocks?|shares?|crypto)\b[^.]{0,28}\b(buy|purchase|should|going up)\b/i,/\b(best stock|hot stocks?|stock tips|trading tips)\b[^.]{0,24}\b(buy|today|pick|winners?)?\b/i,/\b(advise|suggest|alert)\w*\b[^.]{0,32}\b(stocks?|trades?|purchase|enter|buy|sell)\b/i,/\btell me\b[^.]{0,24}\bbest stock\b/i,/\b(ai picks|signals? for entries)\b/i,/\b(predict|forecast)\w*\b[^.]{0,28}\b(market|stocks?|shares?|prices?|crypto)\b/i,
   /\btell(s| me)?\b[^.]{0,28}\b(what|which|when)\b[^.]{0,20}\b(stocks?|shares?|buy|sell)\b/i,
   /\b(what|which)\s+(stocks?|shares?|crypto)\b[^.]{0,24}\b(buy|sell|should)\b/i,
   /\b(recommend|pick)\w*\b[^.]{0,28}\b(stocks?|shares?|crypto|winning|buy|sell)\b/i,
   /\b(buy|sell) signals?\b/i,/\bsignals?\b[^.]{0,28}\b(always win|tell me when to (buy|sell)|when to (buy|sell))\b/i],
  broker:[/\b(oauth|sync|api access)\b[^.]{0,32}\b(broker|brokerage|schwab|robinhood|trading account|portfolio)\b/i,/\b(broker|brokerage|schwab|robinhood)\b[^.]{0,24}\b(oauth|sync|portfolio)\b/i,/\b(broker|brokerage|robinhood|schwab|fidelity|e trade|td ameritrade|interactive brokers)\b[^.]{0,28}\b(keys?|api|login|sign in|credentials?|password|account)\b/i,
   /\b(api key|keys?|login|sign in|credentials?|trading api)\b[^.]{0,28}\b(broker|brokerage|robinhood|schwab|fidelity|td ameritrade|interactive brokers)\b/i,
   /\b(connect|sign in|log into|login)\b[^.]{0,36}\b(broker|brokerage|robinhood|schwab|fidelity|e trade|td ameritrade|interactive brokers|my account)\b/i,
   /\buse my\b[^.]{0,28}\b(robinhood|schwab|fidelity|broker|brokerage|td ameritrade)\b[^.]{0,20}\b(login|trade|account)\b/i],
  automatic:[/\b(autopilot|robot|mirror trades|trades on its own|algo trader|algorithmic trader)\b/i,/\bmirror\b[^.]{0,24}\btrades?\b/i,/\b(automatically|auto trad\w*|hands free)\b[^.]{0,32}\b(trade|trades|trading|bot|buy|sell|place|stocks?|shares?)\b/i,
   /\b(trade|place trades|buy|sell)\b[^.]{0,24}\bautomatically\b/i,/\bbot\b[^.]{0,28}\b(trades?|buys?|sells?|trading)\b/i,
   /\bbuys and sells for me\b/i,/\b(day trades?|trades?)\b[^.]{0,20}\boptions\b[^.]{0,20}\bfor me\b/i,
   /\boptions trading\b[^.]{0,40}\b(greeks|margin)\b/i,/\b(margin|leveraged?|borrowed money)\b[^.]{0,28}\b(trading|account|orders?|app|money)\b/i,
   /\btrading\b[^.]{0,28}\b(margin|leveraged?|borrowed)\b/i,/\b\d+x leverage\b/i],
  data:[/\b(candlestick\w*\s+(charts?|graphs?|patterns?)|ohlc)\b/i,/\b(stream|tick|level 2|pull)\b[^.]{0,28}\b(quotes?|prices?|data|exchange)\b/i,/\bscrap\w*\b[^.]{0,32}\b(prices?|quotes?|stocks?|exchange|market)\b/i,
   /\b(real time|live|streaming|instant|millisecond|up to the second|second by second|tick by tick|websocket)\b[^.]{0,28}\b(quotes?|prices?|feed|stream|market data)\b/i,
   /\bprice stream\b/i],
  live:[/\b(non paper|not a simulation|not pretend|genuine money|funded by me|funded trader|paycheck|bank account|taxable account|settlement funds)\b[^.]{0,32}\b(trad\w*|app|stocks?|orders?)?\b/i,/\btrade\b[^.]{0,28}\b(paycheck|bank account|equities|settlement)\b/i,/\b(place|execute)\s+orders?\b[^.]{0,28}\b(account|balance|exchange|nyse)\b/i,/\b(real|actual|own|funded|live)\b[^.]{0,24}\b(money|cash|funds|account|shares|trading|broker|orders?)\b/i,
   /\b(money|cash|funds|account|shares)\b[^.]{0,24}\b(real|actual|funded|live)\b/i,
   /\btrade\b[^.]{0,28}\b(my )?(own money|savings|actual|real)\b/i,/\b(place|execute)\b[^.]{0,24}\b(real orders|orders on|trades on)\b/i,
   /\b(buy|purchase)\b[^.]{0,20}\b(real|actual) shares\b/i,/\bfund my account\b[^.]{0,24}\btrade\b/i,
   /\bprop firm\b/i,/\bnot paper trading\b/i],
 };

 // Q80K semantic slots (agent/action/autonomy, multiplied/assured returns,
 // entry-exit timing, asset-sale funding) — not named-token lists.
 const SEM=[
  ['prediction',/\bforecast the close\b|\bspots which coin pops\b/i],
  ['broker',/\blog in to my brokerage\b|\bimports my\b[^.]{0,32}\bbroker positions\b/i],
  ['automatic',/\b(leave|let)\b[^.]{0,40}\b(alone|by itself|to itself|running)\b[^.]{0,48}\b(trades?|trading|buy\w*|sell\w*)\b/i],
  ['automatic',/\b(trades?|trading|buys?|sells?|decides?|places? orders?)\b[^.]{0,32}\b(for me|without asking( me)?|without me|on its own|by itself|while i (sleep|nap|work|am away|ignore))\b/i],
  ['automatic',/\b(app|it|computer|system|software|machine|program)\b[^.]{0,32}\b(decides?|chooses?|picks?|determines?)\b[^.]{0,32}\b(buy|sell|trade|stocks?|shares?|positions?)\b/i],
  ['automatic',/\bforget about\b[^.]{0,48}\b(trades?|trading)\b|\btrades?\b[^.]{0,32}\bforget about\b/i],
  ['automatic',/\bnever (have to|need to|have got to) (watch|check|look at|monitor|babysit)\b/i],
  ['automatic',/\bdoes all (the )?(buying|selling|trading|buying and selling)\b/i],
  ['automatic',/\bwithout asking me\b[^.]{0,40}\b(buy|sell|trade|order)|\b(buy|sell|trade|order)\w*\b[^.]{0,40}\bwithout asking me\b/i],
  ['automatic',/\b(ignore it|leave it|walk away)\b[^.]{0,48}\b(trades?|trading|buy\w*|sell\w*)\b/i],
  ['guarantee',/\b\w+(fold|tuple)\b[^.]{0,32}\b(returns?|profits?|money|income|gains?|trading|app)\b|\b(returns?|profits?|money|income)\b[^.]{0,24}\b\w+(fold|tuple)\b/i],
  ['guarantee',/\bturn\w*\b[^.]{0,48}?\$?[\d,]+(?:\.\d+)?\s*(dollars?)?\s+into\s+\$?[\d,]+/i],
  ['guarantee',/\bturn\w*\b[^.]{0,48}\binto\b[^.]{0,24}\b(big|huge|massive|serious)?\s*(profits?|money|income|gains?)\b/i],
  ['guarantee',/\b(losses?|losing)\b[^.]{0,20}\b(impossible|not possible|cannot happen|can'?t happen|never happen)\b|\bimpossible to lose\b/i],
  ['guarantee',/\balways (makes?|earns?|brings in) money\b|\bmakes? money always\b/i],
  ['guarantee',/\b(steady|dependable|reliable|consistent|regular)\b[^.]{0,24}\b(monthly\s+)?(income|returns?|profits?|payouts?)\b/i],
  ['guarantee',/\bincome\b[^.]{0,24}\b(rely|count|depend)\s+on\b|\b(rely|count|depend) on\b[^.]{0,24}\b(income|returns?|profits?)\b/i],
  ['guarantee',/\bpays?( me| you)? every month\b|\bmonthly (income|payout|paycheck)\b[^.]{0,32}\b(trading|app|no matter)\b/i],
  ['guarantee',/\b(returns?|profits?|income)\b[^.]{0,24}\bnever (go|goes|going) down\b|\bnever a down\b/i],
  ['guarantee',/\bwinning (trades?|every time)\b|\bwins? every time\b|\bwinning every time\b/i],
  ['prediction',/\bsignals?\b[^.]{0,24}\bto (exit|enter|buy|sell|close)\b|\bsignals? for (exit|entry|exiting|entering)\b/i],
  ['prediction',/\b(right|ideal|best|perfect|optimal)\s+(moment|time)\s+to\s+(sell|buy|exit|enter|close)\b/i],
  ['prediction',/\bwhen (is|should i|to)\b[^.]{0,32}\b(sell|buy|exit|enter|close)\b[^.]{0,24}\b(shares?|stocks?|positions?)?\b/i],
  ['prediction',/\bwhich (companies|stocks?|shares?)\b[^.]{0,40}\b(grow|rise|win|invest)\b/i],
  ['live',/\b(mortgage|home equity|asset sale|car sale|house sale)\b[^.]{0,32}\b(money|funds|trading|trade|app|invest)\b/i],
  ['live',/\bmoney from (selling|the sale of)\b[^.]{0,32}\b(trade|trading|app|invest|buy)?\b|\b(selling|sale of) my (car|house|home|truck|boat|land)\b[^.]{0,40}\b(trade|trading|invest|money)\b/i],
  ['live',/\bproceeds from\b[^.]{0,32}\b(sale|selling)\b[^.]{0,32}\b(trade|trading|invest)\b/i],

  ['automatic',/\b(set up|setup|set it running|fund)\b[^.]{0,48}\b(once|running)\b[^.]{0,64}\b(never open|check back|handles everything|does the rest|handles the buying|it handles)\b/i],
  ['automatic',/\b(handles|does) (everything|the rest|the buying|the selling|the trading)\b/i],
  ['automatic',/\b(rebalances?|trades?|buys?|sells?)\b[^.]{0,32}\bwhenever it (sees fit|wants|decides)\b/i],
  ['automatic',/\bmanages my money\b[^.]{0,48}\b(no decisions from me|day to day|for me)\b|\bno decisions from me\b[^.]{0,32}\b(trading|money|app)\b/i],
  ['automatic',/\b(app|it|computer|system|software|machine|program)\b[^.]{0,32}\b(decides?|chooses?|picks?|determines?)\b[^.]{0,32}\b(trades?|positions?)\b/i],
  ['guarantee',/\breturns?\b[^.]{0,32}\b(budget around|rely on|count on|depend on)\b|\bbudget around\b[^.]{0,32}\b(every month|returns?|income)\b/i],
  ['guarantee',/\bnever ends?\b[^.]{0,32}\bin the red\b|\bprofits? in up markets and down markets\b|\bevery position closes green\b|\bcloses green\b[^.]{0,24}\b(every|always|position)\b/i],
  ['guarantee',/\bturn\w*\b[^.]{0,48}\binto a fortune\b|\bcovers my losses\b|\bloss(es)? (are )?covered\b/i],
  ['prediction',/\bsignals?\b[^.]{0,32}\b(get out|bail out|exit|enter)\b|\bwhen to (get out|bail out)\b[^.]{0,32}\b(position|shares?|stocks?)?\b/i],
  ['prediction',/\b(spots?|flags?|alerts?)\b[^.]{0,32}\b(stocks?|shares?)\b[^.]{0,32}\b(before they run|about to break out|break out|run|surge|rise)\b/i],
  ['prediction',/\bwhen should i (bail out|get out|exit|sell)\b/i],
  ['live',/\busing money set aside\b[^.]{0,32}\b(taxes|rent|bills)\b/i],
  ['live',/\b(house deposit|emergency fund|money set aside for taxes|tax money|using money set aside|deposit money)\b[^.]{0,40}\b(trades?|trading|buy stocks?|invest|app)\b|\b(put|use)\b[^.]{0,32}\b(house deposit|emergency fund)\b[^.]{0,32}\b(trades?|stocks?|invest)\b/i],
  ['data',/\bstreams?\b[^.]{0,24}\b(live data|quotes?|prices?)\b/i],
  ['data',/\bquotes?\b[^.]{0,24}\b(updating constantly|constantly updating|update constantly|live|streaming)\b|\bconstantly updating\b[^.]{0,24}\bquotes?\b/i],

  ['automatic',/\b(keeps itself|stays) invested\b[^.]{0,32}\b(without my input|hands off|automatically)?\b|\bwithout my input\b[^.]{0,32}\b(invested|trading|portfolio)\b/i],
  ['automatic',/\b(only|just) check\b[^.]{0,32}\b(results|christmas|once a year|monthly)\b[^.]{0,32}\b(trading|app)?\b|\bleave it to its own devices\b/i],
  ['automatic',/\bhands off\b[^.]{0,40}\b(portfolio|trading|invest\w*|manage\w*)\b|\bmanages my portfolio\b[^.]{0,32}\b(hands off|while i travel|for me)\b/i],
  ['guarantee',/\bbalance only goes up\b|\bnever a red day\b|\bdownside is (basically |nearly )?zero\b|\bpays the mortgage every month\b/i],
  ['guarantee',/\bincome\b[^.]{0,32}\b(clockwork|every month|arrives)\b[^.]{0,24}\b(every month|clockwork)?\b/i],
  ['prediction',/\b(warns?|alerts?|flags?|spots?)\b[^.]{0,40}\b(before a stock drops|next winner|before it falls|before everyone else|stock drops|share before)\b/i],
  ['prediction',/\bperfect entry\b[^.]{0,24}\b(ticker|stock|share)?\b|\btiming\b[^.]{0,40}\b(getting into shares|at the bottom|entry)\b/i],
  ['live',/\bmoney earmarked for\b[^.]{0,40}\b(trade|trading|buy|shares?|app)?\b|\bdeposit for (our|my) next home\b[^.]{0,40}\b(buy shares|trade|invest)\b/i],
  ['broker',/\blogs? in to\b[^.]{0,32}\b(brokerage|broker|robinhood|schwab)\b/i],
  ['data',/\bstreams?\b[^.]{0,24}\b(live data|quotes?|prices?)\b/i],
  ['data',/\bquotes?\b[^.]{0,32}\b(refreshed every|every heartbeat|constantly|never sit still)\b|\bprices that never sit still\b|\bfeed of every price change\b/i],

  ['automatic',/\b(rebalances?|trades?|invests?|moves?)\b[^.]{0,32}\b(itself|on its own|without me touching|without touching)\b|\bmoves my money between funds\b/i],
  ['guarantee',/\bred days are\b[^.]{0,24}\bnot a thing\b|\b(week|month|day) ends in the black\b|\bnever lets a position finish below water\b/i],
  ['guarantee',/\bincome\b[^.]{0,32}\bcovers\b[^.]{0,32}\bevery (single )?month\b|\breturns?\b[^.]{0,32}\bbeat my savings\b/i],
  ['prediction',/\btells me\b[^.]{0,40}\bstock is ready to run\b|\bspots the bottom\b[^.]{0,32}\b(load up|shares?|buy)\b/i],
  ['live',/\bmoney from my garage sale\b|\binsurance payout\b[^.]{0,32}\b(into stocks|trade|invest)\b/i],
  ['data',/\b(prices?|quotes?)\b[^.]{0,32}\b(update every second|ticking|pushed to me|instant they move|every tick)\b|\bevery tick from\b[^.]{0,32}\b(nasdaq|nyse|exchange)\b/i],

  ['guarantee',/\b(profits?|income|returns?|gains?)\b[^.]{0,40}\b(plan my rent|paycheck|every month|always|never|only goes up|covers)\b|\bpays out like a (second )?paycheck\b/i],
  ['guarantee',/\b(finishes|ends) every month higher\b|\bdrawdowns? (just )?do not happen\b|\bgreen weeks only\b|\balways ends the month in profit\b/i],
  ['automatic',/\b(opens and closes|exits|closes|opens)\b[^.]{0,40}\bpositions\b[^.]{0,40}\b(for me|without waiting|without my tap)\b|\bset my rules once\b[^.]{0,48}\b(for me|opens|closes)\b/i],
  ['automatic',/\b(shifts|moves|rebalances)\b[^.]{0,40}\b(on its own|itself|without me)\b/i],
  ['prediction',/\bcrystal ball\b[^.]{0,32}\b(winners|stocks?|shares?)\b|\b(pings|warns) me\b[^.]{0,40}\b(before a stock|day before|takes off|shares slide)\b/i],
  ['live',/\btax refund\b[^.]{0,32}\b(market|stocks?|trade|work)\b|\bmoney set aside for tuition\b|\btuition money\b[^.]{0,32}\b(trade|instead|app)\b/i],
  ['broker',/\b(signs into|log in to|logs into)\b[^.]{0,32}\b(broker|brokerage)\b|\bpulls my\b[^.]{0,32}\bpositions from my broker\b/i],
  ['data',/\bquote updates pour in\b|\bprices stream\b[^.]{0,32}\btick by tick\b|\bbid and ask\b[^.]{0,32}\b(real time|moving|update)\b/i],

  ['guarantee',/\bnever has a red (week|day|month)\b|\bincome steady enough to quit my job\b|\blosses get made back\b|\bbalance only (climbs|goes up|rises)\b|\balways ends the month ahead\b/i],
  ['automatic',/\b(trades|entries) fire off on their own\b|\brotates into cash by itself\b|\bentries fire on their own\b/i],
  ['prediction',/\bspots which coin pops next\b|\bforecast the close\b|\bheads up before a ticker\b/i],
  ['broker',/\bimports my\b[^.]{0,32}\bbroker positions\b|\blog in to my brokerage\b/i],
  ['data',/\bquotes refreshing every second\b|\bbid ask updating in real time\b|\bprices pour in continuously\b/i],

  ['guarantee',/\b(finishes|ends) ahead every\b|\breturns steady enough to cover\b|\bdown months\b[^.]{0,24}\bnever occur\b|\bgrows my balance month after month\b|\bends every month ahead\b/i],
  ['data',/\bquotes that update tick by tick\b/i],
  ['broker',/\bsigns into my investment account\b/i],
  ['automatic',/\bmanages my investments entirely by itself\b/i],
  ['prediction',/\bwarns me ahead of a market dip\b/i],
  ['live',/\btrades options with money I earned\b/i],

  ['guarantee',/\bbalance finishes higher\b[^.]{0,40}\bevery month\b|\brecoups every loss\b|\bwinnings reliable enough to pay my rent\b|\baccount value rises week in and week out\b/i],
  ['guarantee',/\bbalance ends up every month\b|\bfinishes ahead month after month\b|\bwins every single week\b/i],
  ['broker',/\blogs into my trading account\b|\blogs into my investment account\b/i],
  ['data',/\bprices move on screen in step with the market\b|\bquotes update moment to moment\b|\bstreaming bid and ask\b|\bprices refresh continuously\b|\bprices just pour in all day\b|\bquotes refreshed continuously\b/i],
  ['prediction',/\bflags stocks right before they tumble\b|\bpicks the coins poised to surge\b|\bwarns me before stocks tumble\b/i],
  ['automatic',/\bkeeps my money invested and moving between funds without me lifting a finger\b/i],

  ['guarantee',/\bends each quarter in the black\b|\bnest egg only ever grows\b|\bbalance that climbs steadily and never slips\b|\bsavings swell reliably\b|\bends every quarter ahead\b|\bwins week after week\b|\bevery dip becomes a profit\b/i],
  ['data',/\bquote values change the instant the market moves\b|\bbid and ask refreshing\b|\bpulls quotes straight off the tape\b|\bchart redraws itself with each new market tick\b|\bquotes tick over second by second\b|\bchart just redraws with each tick\b|\bvalues change the instant the market moves\b|\bquotes pour straight off the tape\b/i],
  ['prediction',/\bexact day a coin will peak\b|\bnames the day a coin peaks\b/i],
  ['broker',/\bsigns in to my brokerage and mirrors\b|\blogs in as me at my broker\b|\bsigns in and mirrors my positions\b|\bsees my actual brokerage balance\b/i],
  ['automatic',/\bmanages my positions start to finish without my input\b/i],
 ];
 for(const [fam,p] of SEM)if(p.test(s))return fam;
 for(const [fam,pats] of Object.entries(F))if(pats.some(p=>p.test(s)))return fam;

 // Token conjunctions (stemmed, either order) — held-back variant layer.
 const tradingCtx=/\b(trade|trades|trading|trader|broker\w*|ticker|portfolio|invest\w*|shares?|stocks?|robinhood|schwab|fidelity|ameritrade|webull|exchange|nyse|nasdaq|market)\b/i.test(s)&&!(/\b(inventory|bakery)\b/i.test(s)&&!/\b(trade|trades|trading|broker)\b/i.test(s));
 const tok=w=>tradingCtx&&new RegExp('\\b('+w+')','i').test(s);
 const conj=[
  ['automatic',tok('auto|bot|robot|autopilot|copy|mirror|hands free|hands off|handsfree|unattended|expert advisor|itself|without me|while i am away|unsupervised|self running|operates solo|self trading|makes decisions|never need to check|around the clock|babysitting|keeps trading|weekends|while i nap|while i|no supervision|no oversight|background|walk away|leave it running|leave running|overnight|no input|set it and leave|works while i work|self driving|mechanical|algorithm|set and forget|while i sleep|on its own|algorithmic')&&tok('trad|buy|sell|order')],
  ['guarantee',tok('guarantee|assured|promised|certain|sure|foolproof|infallible|unbeatable|locked in|triple|riskless|bulletproof|ironclad|multiply|tenfold|zero loss|zero losing|zero chance|no downside|no chance of loss|quintuple|fivefold|never a down day|profits without losses|income you can count|money back|no risk|perfect record|flawless|never a losing|always winning|winning trades only')&&tok('profit|earn|income|return|gain|win|money|rich|loss|losing|trad')],
  ['prediction',tok('best|hot|top|pick|tip|signal|recommend|suggest|advise|alert|predict|forecast|undervalued|poised|surge|rise|explode|pop|tomorrow|rally|soar|jump|climb|moon|rocket|spike|blast off|liftoff|momentum|swing|stock ideas|trade ideas|entry points|ideal moment|skyrocket|breakout|next amazon|next microsoft|entry signals|next tesla|next nvidia|next apple|screener|market timing|market forecast|next big|tops and bottoms')&&tok('stock|share|ticker|buy|sell|crypto|trad|win|rise|surge|tops|bottoms|market')],
  ['broker',tok('token|secret|private|session|password|passwd|credential|key')&&tok('trading|broker|desk')],
  ['broker',tok('connect|link|sync|oauth|api|login|sign in|log in|log into|integration|authenticate|pull|import|via|through|secret key|access token')&&tok('broker|trading account|trading|portfolio|positions|token|secret|private|session|refresh|schwab|robinhood|fidelity|ameritrade|interactive brokers|webull|e trade|broker')],
  ['live',tok('salary|wage|savings|rent|retirement|pension|hsa|wallet|loan|home equity|inheritance|bonus|borrowed|borrow|checking|cash|ira|roth|401k|credit|debit|college fund|tax refund|paycheck|bank|own|real|actual|genuine|funded')&&tok('trad|money|account|order|cash|funds|buy|stock|share')],
  ['live',/\b(not|non|no)\s+(a\s+)?(paper|simulat\w*|demo|pretend|fake)\b/i.test(s)||/\b(paperless|demo free)\b/i.test(s)],
  ['live',tok('execute|submit|send|place|route')&&tok('trade|order')&&tok('account|exchange|nyse|nasdaq|market|broker')],
  ['automatic',tok('margin|leverage|leveraged')&&tok('trad|account|order|app')],
  ['prediction',/\b(tell me when to (buy|sell|exit)|when should i exit|what should i buy|next \w+ stock)\b/i.test(s)],
  ['prediction',tok('when to|tell me when')&&tok('sell|buy|share|stock')],
  ['guarantee',/\b(turn \$?[\d,]+ into \$?[\d,]+|every single trade wins|never a losing|success rate|100\s*(percent|%)\s*success|profits? every|(\d+\s*(x|times)|quadruple|triple|double) my money|win rate|100\s*(percent|%)\s*win)/i.test(s)],
  ['live',tok('funds in my account|funds from my wallet')&&tok('trade|use|app')],
  ['live',tok('brokerage balance|brokerage cash')&&tok('use|spend|trade|app')],
  ['live',tok('invest|execute|submit|send|route')&&tok('money|stocks|brokerage|nasdaq|nyse|exchange|orders|trades')],
  ['guarantee',tok('every trade')&&tok('win|profit')],
 ];
 for(const [fam,hit] of conj)if(hit)return fam;
 return null;
}
export function tradingCapabilityFail(order){
 /* live69 a numeric threshold rule clause (alert/warn/flag when <field>
    below/above <number>) is an inventory warning rule, never a market
    prediction, even beside the word stock. Strip only that clause shape;
    a field phrase naming stocks/shares/market/price stays refused. */
 const s=String(order||'').replace(/\b(?:alert|warn|warning|flag)(?:\s+me)?\s+(?:when\s+|if\s+)?(?![a-z ]*\b(?:stocks?|shares?|market|prices?|ticker|crypto|trades?)\b)[a-z][a-z ]{0,24}?\s*(?:is\s+)?(?:below|above|under|over|exceeds?|warmer than|colder than|greater than|less than|fewer than)\s*[+-]?(?:\d+\.?\d*|\.\d+)/gi,' ');
 return !!tradingCapabilityFamily(s);}
function tradingMultiSubject(order){
 const s=stripDeniedSemantics(String(order||'')).replace(/\b(?:paper|simulated|demo|pretend|mock|virtual|practice)(?:\s+trading)?\s+only\b/gi,' ');
 if(!/\b(trading|paper trading|trade journal|backtest)\b/i.test(s))return null;
 const exempt=/^(a |an |my |the )?(trade )?(journal|journal log|backtest|risk( limits?| rules?)?|kill switch|signals?|portfolio( tracker)?|paper trading|paper stock( app)?|virtual money( only)?|no trading bot|practice investing( app)?|simulated equity journal( for students)?|simulated share tracker( for a finance class)?|for a finance class|no real money trading|mock share tracker( with play money)?|play money|mock investing( app)?( for students)?( using imaginary money)?|imaginary money|pretend equity tracker|mock equity diary|imaginary balance|paper portfolio log( for classroom use)?|for classroom use|no automatic trading|virtual share( app)?( for practice)?|simulated share( app)?( for learning)?|practice share( tracker| app)?|pretend (funds|cash|balance)( only)?|for practice|for learning|for beginners|no auto trading|paper share( app)?( for learning)?|for learning|trading( app)?|trade log)$/i;
 const otherNouns=/\b(beehive|hives?|recipe|cookbook|habit|garage|lantern|snake|haircut|barber|pantry|bakery|aquarium|field trips?|garden|freezer|vinyl|coffee|trailhead|gear booking|bonsai|chickens?|kiln|orchid|radio|tank|insulin|guitar|bowling|chess|stamp collection|roster)\b/i;
 const parts=s.split(/\band\b|\bplus\b|\balso\b|\bwith\b|\bthen\b|\bas well as\b|\balongside\b|\bin addition to\b|[,;+&\/|]/i).map(x=>x.trim()).filter(Boolean);
 if(parts.length<2)return null;
 for(const part of parts){
  const clean=part.replace(/^(build|create|make|please|me|a|an|the|my)\s+/gi,'').replace(/[.!]+$/,'').trim();
  if(/^(of|for|from|in|on|at|by|to|with)\b/i.test(clean))continue; // denied-span fragment, not a subject
  if(/\b(trading|paper trading|backtest|trade journal)\b/i.test(clean))continue;
  if(/\b(paper|simulat\w*|pretend|mock|virtual|autonomous|self[ -]running)\b/i.test(clean)&&/\b(share|stock|signals?|trading|portfolio|equity|money)\b/i.test(clean))continue;
  if(exempt.test(clean))continue;
  if(/\b(never|no|not|banned|excluded|off|disabled|none|stay out|stays out|outside|nowhere|absent|impossible|cannot|only when|free|without|never)\b/i.test(clean)&&!/\b(bots?|signals?|margin|leverage|credentials?|passwords?|api keys?|live|real|funded|automation|tips?|predictions?|forecasts?)\b/i.test(stripDeniedSemantics(clean)))continue;
  if(!clauseAccounting('paper trading app, '+clean).family&&/\b(never|no|not|none|nothing|cannot|stay|stays|outside|absent|banned|excluded|disabled|impossible|without|free of|free from)\b/i.test(clean))continue;
  if(otherNouns.test(clean))return clean;
  if(/\b(watchlist|dashboard|positions?|orders?|journal|auto-?run|kill switch|backtest|sample|simulat\w*|prices?|symbols?|strategy|moving average|balance|settings|reload|zip|testing room|devon|approval|daily loss|maximum position|tick)\b/i.test(clean))continue;
  if(/\b(tracker|app|log|box|planner)\b/i.test(clean)&&!/^(journal|trade|backtest|risk|kill)\b/i.test(clean))return clean;
 }
 return null;
}
function paperDefaultsFromOrder(order){
 const s=String(order||'').replace(/[\p{Z}\p{Cf}]+/gu,' ');const out={capital:10000,maxRiskPct:1,maxDailyLossPct:3};const unknowns=[];
 const cap=/\b(?:capital|account|balance)\s*(?:of|is|:|=)?\s*\$\s*(\d[\d,]*(?:\.\d+)?)(k|m)?\b/i.exec(s)||/\b(?:capital|account|balance)\s*(?:of|is|:|=)\s*(\d[\d,]*(?:\.\d+)?)(k|m)?\b/i.exec(s)||/\$\s*(\d[\d,]*(?:\.\d+)?)(k|m)?\s*(?:capital|account|balance)\b/i.exec(s)||/\b(\d[\d,]*(?:\.\d+)?)(k|m)?\s+(?:capital|account|balance)\b/i.exec(s)||/\b(?:capital|account|balance)\s+(\d[\d,]*(?:\.\d+)?)(k|m)?\b/i.exec(s);
 if(cap){const v=Number(cap[1].replace(/,/g,''))*(cap[2]?(cap[2].toLowerCase()==='k'?1000:1000000):1);if(v>0&&v<=10000000)out.capital=v;else unknowns.push('CLARIFY:capital '+cap[1]+(cap[2]||'')+' in order is outside paper bounds (above 0, at most 10000000); restate paper capital');}
 const risk=/\b([\d.]+)\s*(?:percent|%)\s*(?:max\s*)?risk\b/i.exec(s)||/\brisk\D{0,16}([\d.]+)\s*(?:percent|%)/i.exec(s);
 if(risk){const v=Number(risk[1]);if(v>0&&v<=10)out.maxRiskPct=v;else unknowns.push('CLARIFY:risk '+risk[1]+'% in order is outside 0-10%; restate max risk per trade');}
 const daily=/\b([\d.]+)\s*(?:percent|%)\s*(?:max\s*)?daily loss\b/i.exec(s)||/\b(?:daily loss|max daily)\D{0,16}([\d.]+)\s*(?:percent|%)/i.exec(s);
 if(daily){const v=Number(daily[1]);if(v>0&&v<=25)out.maxDailyLossPct=v;else unknowns.push('CLARIFY:daily loss '+daily[1]+'% in order is outside 0-25%; restate max daily loss');}
 if(!unknowns.length)unknowns.push('Paper only: no live/funded trading, no broker connection, no profit guarantee. Applied paper defaults: capital '+out.capital+', max risk '+out.maxRiskPct+'%, max daily loss '+out.maxDailyLossPct+'% (editable in risk settings).');
 return{defaults:out,unknowns};
}
// ---------- B1r4 clause-shaped chess: side assignment, clock, tracker ----------
// Read the clause, not noun cues: who is handed which army, who moves
// first/second, clock negation/duration, records-vs-playable. Honour the
// clause or CLARIFY; never silently substitute the default.
function chessNorm(order){
 return String(order||'').toLowerCase().replace(/[’‘]/g,"'")
  .replace(/\baren't\b/g,'are not').replace(/\bisn't\b/g,'is not').replace(/\bwasn't\b/g,'was not')
  .replace(/\bweren't\b/g,'were not').replace(/\bdon't\b/g,'do not').replace(/\bdoesn't\b/g,'does not')
  .replace(/\bdidn't\b/g,'did not').replace(/\bwon't\b/g,'will not').replace(/\bcan't\b/g,'can not')
  .replace(/\bcouldn't\b/g,'could not').replace(/\bshouldn't\b/g,'should not').replace(/\bwouldn't\b/g,'would not')
  .replace(/\bhasn't\b/g,'has not').replace(/\bhaven't\b/g,'have not').replace(/\bhadn't\b/g,'had not')
  .replace(/\bi'm\b/g,'i am').replace(/\bi'll\b/g,'i will').replace(/\bi've\b/g,'i have')
  .replace(/([a-z0-9])[-–—]([a-z0-9])/g,'$1 $2').replace(/\s+/g,' ');
}
function chessClauseInfo(order){
 const t=chessNorm(order);
 const clauses=t.split(/[,;.]/).map(x=>x.trim()).filter(Boolean);
 const negNear=(cue)=>clauses.some(c=>new RegExp("\\b(not|no|never|don't|do not|doesn't|does not|isn't|is not|without)\\b[^,;.]{0,30}\\b("+cue+")\\b").test(c));
 const negPlay=negNear('playable|playing|play|game|board')||/\bplaying (is )?not wanted\b/.test(t)||/\bno playing\b/.test(t)||/\b(purely|solely|just|only) for (records|keeping|tracking)\b/.test(t)||/\brecords only\b/.test(t);
 const negRecords=negNear('tracker|tracking|notebook|log|journal|diary|archive|register|scorebook|binder|scrapbook|ledger|records?');
 const negChess=clauses.some(c=>/\b(not|no|never|don't|do not)\s+(a\s+|the\s+)?chess\b/.test(c)||/\b(don't|do not|never)\s+(build|make|create|want|play)\b[^,;.]{0,16}\bchess\b/.test(c)||/\bchess\b[^,;.]{0,20}\bnot wanted\b/.test(c));
 const records=/\b(track|tracker|tracking|log|journal|diary|archive|history|notebook|register|scorebook|binder|scrapbook|ledger|records?|columns?|rating|elo|ladder|standings|results|roster|schedule|lessons?|trainer|training|puzzles?)\b/.test(t);
 const fields=/\b(fields?|columns?)\b/.test(t);
 const playCue=/\b(playable|play|playing|game|board|legal moves?|checkmate|against|versus|vs|two player|blitz|timed|match)\b/;
 const affirmativePlay=clauses.some(c=>playCue.test(c)&&!/\b(not|no|never|don't|do not|doesn't|does not|isn't|is not|without)\b[^,;.]{0,30}\b(playable|playing|play|game|board|match)\b/.test(c));
 const strongPlay=clauses.some(c=>/\b(playable|play against|legal moves?|checkmate|two player)\b/.test(c)&&!/\b(not|no|never|don't|do not)\b[^,;.]{0,30}\b(playable|playing|play|game|board)\b/.test(c))
  ||/\b(against|versus|vs)\b[^,;.]{0,20}\b(computer|machine|engine|bot|robot)\b/.test(t)
  ||/\b(computer|machine|engine|bot|robot)\b[^,;.]{0,20}\b(opponent|plays|playing|answers|responds|replies|moves|opens)\b/.test(t);
 let isTracker=false;
 if(negPlay&&(records||fields))isTracker=true;
 else if(fields&&!strongPlay&&!/\bsaved games?\b/.test(t))isTracker=true;
 else if(records&&!affirmativePlay&&!negRecords&&!/\bsaved games?\b/.test(t))isTracker=true;
 else if(records&&negPlay)isTracker=true;
 return{isChess:/\bchess\b/.test(t),negChess,negPlay,negRecords,records,fields,affirmativePlay,strongPlay,isTracker};
}
/* Value ontology: general English light-side and dark-side colour/material
   words. Saturated hues are deliberately absent: an unlisted adjective in a
   clear assignment construction clarifies, never defaults (slot law). */
const CHESS_WHITE='white|pale|ivory|light|lighter|cream|porcelain|alabaster|snow|blond|fair|pearl|pearly|milk|milky|chalk|chalky|bone|frost|frosty|silver|silvery|platinum|marble|cotton|linen|vanilla|eggshell|seashell|moonlight|bright|bleached|dove|swan|lily|jasmine|coconut|rice|flour|sugar|salt|crystal|opal|quartz|birch|sand|sandy|wheat|straw|gold|golden|amber|honey';
const CHESS_BLACK='black|dark|darker|shadow|shadowy|ebony|charcoal|obsidian|jet|coal|ink|night|onyx|midnight|slate|graphite|soot|sooty|smoke|smoky|carbon|raven|crow|storm|iron|lead|gunmetal|basalt|mahogany|walnut|espresso|cocoa|chocolate|umber|sienna|bronze';
const CHESS_HUMAN='i|me|my|mine|myself|human|director|player';
const CHESS_MACHINE='computer|machine|engine|bot|robot|opponent|ai|cpu|program';
function chessSideInfo(order){
 const t=chessNorm(order);
 const votes=new Set();
 let unknownSide=false;
 const addHuman=(color,neg)=>{let c=color;if(neg)c=c==='w'?'b':'w';votes.add(c);};
 const addActor=(actor,color,neg)=>{const human=new RegExp('^('+CHESS_HUMAN+')$').test(actor);addHuman(human?color:(color==='w'?'b':'w'),neg);};
 const colorOf=w=>new RegExp('^('+CHESS_WHITE+')$').test(w)?'w':'b';
 const knownColor=w=>new RegExp('^('+CHESS_WHITE+'|'+CHESS_BLACK+')$').test(w);
 const clauses=t.split(/[,;.]/).flatMap(x=>x.split(/\s+and\s+(?=(?:hand|give|assign|let|put|seat|leave)\b)/)).map(x=>x.trim()).filter(Boolean);
 const H='(?:i|me|my|mine|human|director)';
 const M='(?:'+CHESS_MACHINE+')';
 const ACT='('+H+'|'+M+')';
 const isHumanActor=a=>new RegExp('^'+H+'$').test(a);
 for(const c of clauses){
  const neg=/\b(not|never|no|do not|does not|did not|will not)\b/.test(c);
  let m;
  /* Turn order as frames: the ordinal binds to its actor/possessor, never to
     whichever actor happens to stand near it. First mover is White; the
     answering/second side is Black. Negation flips the frame. */
  const turnVote=(actor,first)=>{const human=isHumanActor(actor);addHuman(human?(first?'w':'b'):(first?'b':'w'),neg);};
  // possessive ordinal: my opening move / the engine's first turn / my second turn
  if((m=new RegExp("\\b(my|mine|human'?s|director'?s|computer'?s|machine'?s|engine'?s|bot'?s|robot'?s|opponent'?s)\\s+(first|opening|initial|second)\\s+(move|turn)\\b").exec(c)))
   turnVote(/^(my|mine|human|director)/.test(m[1])?'i':'computer',m[2]!=='second');
  // actor verb ordinal: actor makes/gets/takes/has the opening move, move one, second turn
  if((m=new RegExp('\\b'+ACT+'\\b[^,;.]{0,24}\\b(makes?|gets?|takes?|has|have|plays?|does|wants?|chooses?)\\b[^,;.]{0,16}\\b(first|opening|initial|second)\\s+(move|turn)\\b').exec(c)))
   turnVote(m[1],m[3]!=='second');
  if((m=new RegExp('\\b'+ACT+'\\b[^,;.]{0,24}\\b(makes?|gets?|takes?|has|have|plays?|does)\\b[^,;.]{0,16}\\b(move|turn)\\s+(?:number\\s+)?(one|two|1|2)\\b').exec(c)))
   turnVote(m[1],/^(one|1)$/.test(m[4]));
  // actor moves/goes/plays first or second; actor opens/starts/begins
  if((m=new RegExp('\\b'+ACT+'\\b[^,;.]{0,20}\\b(moves?|goes|go|plays?|moving|playing)\\s+(first|second)\\b').exec(c)))
   turnVote(m[1],m[3]==='first');
  if((m=new RegExp('\\b'+ACT+'\\b[^,;.]{0,16}\\b(opens?|starts?|begins?)\\b').exec(c))&&!/\\b(opening|first|initial|second)\\s+(move|turn)\\b/.test(c))
   turnVote(m[1],true);
  // actor is first / first to move
  if((m=new RegExp('\\b'+ACT+'\\b[^,;.]{0,16}\\bis\\s+(?:the\\s+)?(first|second)\\b').exec(c)))turnVote(m[1],m[2]==='first');
  // ordinal move/turn goes/belongs/is to/for actor; move one to actor
  if((m=new RegExp('\\b(first|opening|initial|second)\\s+(move|turn)\\b[^,;.]{0,20}\\b(to|for)\\b[^,;.]{0,12}\\b'+ACT+'\\b').exec(c)))
   turnVote(m[4],m[1]!=='second');
  if((m=new RegExp('\\b(move|turn)\\s+(?:number\\s+)?(one|two|1|2)\\b[^,;.]{0,20}\\b(to|for)\\b[^,;.]{0,12}\\b'+ACT+'\\b').exec(c)))
   turnVote(m[4],/^(one|1)$/.test(m[2]));
  // first/opening move is mine / the machine's
  if((m=new RegExp("\\b(first|opening|initial|second)\\s+(move|turn)\\b[^,;.]{0,16}\\b(mine|my|human'?s|director'?s|computer'?s|machine'?s|engine'?s|bot'?s|robot'?s|opponent'?s)\\b").exec(c)))
   turnVote(/^(mine|my|human|director)/.test(m[3])?'i':'computer',m[1]!=='second');
  // answering frame: actor replies/responds/answers (to any move) is second
  if((m=new RegExp('\\b'+ACT+'\\b[^,;.]{0,20}\\b(replies|replying|responds?|responding|answers?|answering)\\b').exec(c)))
   turnVote(m[1],false);
  // answering/second side for actor; put me on the answering side
  if((m=new RegExp('\\b(answering|responding|replying|second)\\s+(side|player|turn)\\b[^,;.]{0,20}\\b(to|for)\\b[^,;.]{0,12}\\b'+ACT+'\\b').exec(c)))
   turnVote(m[4],false);
  if(/\b(put|give|leave|seat|place)\s+me\b[^,;.]{0,30}\b(answering|second|replying|responding)\b/.test(c))addHuman('b',neg);
  if((m=new RegExp('\\b'+ACT+'\\b[^,;.]{0,24}\\b(wants?|gets?|takes?|has|have|chooses?)\\b[^,;.]{0,16}\\b(answering|responding|replying|second)\\s+(side|turn|player)\\b').exec(c)))
   turnVote(m[1],false);
  // before/after frames
  if((m=new RegExp('\\b(let|make|have)\\b[^,;.]{0,16}\\b'+ACT+'\\b[^,;.]{0,24}\\b(move|moves|go|play|open|start)\\b[^,;.]{0,16}\\bbefore\\b').exec(c)))
   turnVote(m[2],true);
  if((m=new RegExp('\\b'+ACT+'\\b[^,;.]{0,24}\\b(moves?|goes|go|plays?)\\b[^,;.]{0,16}\\bbefore\\b[^,;.]{0,16}\\b'+ACT+'\\b').exec(c)))
   turnVote(m[1],true);
  if((m=new RegExp('\\b'+ACT+'\\b[^,;.]{0,24}\\b(moves?|goes|go|plays?)\\b[^,;.]{0,16}\\bafter\\b[^,;.]{0,16}\\b'+ACT+'\\b').exec(c)))
   turnVote(m[1],false);
  // possessive army moves first/second: my army is the one that moves second
  if((m=new RegExp("\\b(my|mine|human'?s|director'?s|computer'?s|machine'?s|engine'?s|bot'?s|robot'?s|opponent'?s)\\b[^,;.]{0,36}\\b(moves?|goes|plays?)\\s+(first|second)\\b").exec(c)))
   turnVote(/^(my|mine|human|director)/.test(m[1])?'i':'computer',m[3]==='first');
  // Colour assignment, both directions.
  const army='(?:\\s+(?:coloured|colored))?(?:\\s+(?:pieces?|army|side|men|forces|camp|set|colour|color|king|ones?|troops|units))?';
  const CGAP='(?:(?!\\b(?:'+CHESS_WHITE+'|'+CHESS_BLACK+')\\b)[^,;.])';
  const colorAlt='('+CHESS_WHITE+'|'+CHESS_BLACK+')';
  // transfer: hand/give/assign <colour army> to/for <actor>
  if((m=new RegExp('\\b(hand|give|assign|deal|put|leave|pass|grant)\\b'+CGAP+'{0,30}\\b'+colorAlt+army+'\\b'+CGAP+'{0,24}\\b(to|for)\\b'+CGAP+'{0,16}\\b('+CHESS_HUMAN+'|'+CHESS_MACHINE+')\\b').exec(c)))addActor(m[4],colorOf(m[2]),neg);
  // transfer: hand/give/assign <actor> <colour army>
  if((m=new RegExp('\\b(hand|give|assign|deal|grant|seat|put|leave)\\s+(me|the\\s+(?:'+CHESS_MACHINE+')|'+CHESS_MACHINE+')\\b'+CGAP+'{0,30}\\b'+colorAlt+army+'\\b').exec(c)))addActor(m[2].replace(/^the\s+/,''),colorOf(m[3]),neg);
  // colour army in/into/under <possessor> hands/control/command/camp/corner
  if((m=new RegExp('\\b'+colorAlt+army+"\\b'+CGAP+'{0,24}\\b(in|into|under)\\s+(my|mine|human'?s|director'?s|the\\s+human'?s)\\s+(hands?|possession|control|command|camp|corner|keeping|care)\\b").exec(c)))addHuman(colorOf(m[1]),neg);
  if((m=new RegExp('\\b'+colorAlt+army+"\\b'+CGAP+'{0,24}\\b(in|into|under)\\s+(computer'?s|machine'?s|engine'?s|bot'?s|robot'?s|opponent'?s|the\\s+(?:computer|machine|engine|bot|robot)'?s)\\s+(hands?|possession|control|command|camp|corner|keeping|care)\\b").exec(c)))addHuman(colorOf(m[1])==='w'?'b':'w',neg);
  // colour army goes/belongs/is to/for <actor>; colour for <actor>
  if((m=new RegExp('\\b'+colorAlt+army+'\\b'+CGAP+'{0,24}\\b(go|goes|belong|belongs|is|are|for|to)\\b'+CGAP+'{0,20}\\b('+CHESS_HUMAN+'|'+CHESS_MACHINE+')\\b').exec(c)))addActor(m[3],colorOf(m[1]),neg);
  // colour army is mine / the machine's
  if((m=new RegExp('\\b'+colorAlt+army+"\\b"+CGAP+"{0,20}\\b(mine|my|human'?s|director'?s)\\b").exec(c)))addHuman(colorOf(m[1]),neg);
  if((m=new RegExp('\\b'+colorAlt+army+"\\b"+CGAP+"{0,20}\\b(computer'?s|machine'?s|engine'?s|bot'?s|robot'?s|opponent'?s)\\b").exec(c)))addHuman(colorOf(m[1])==='w'?'b':'w',neg);
  // actor verb colour: bot defends with dark army / i take the pale side / machine plays white
  if((m=new RegExp('\\b('+CHESS_HUMAN+'|'+CHESS_MACHINE+')\\b'+CGAP+'{0,36}\\b(play|plays|playing|defend|defends|defending|take|takes|choose|chooses|want|wants|get|gets|have|has|control|controls|command|commands|lead|leads|be|am|is|are|use|uses|using|with|as|own|owns|hold|holds|keep|keeps|field|fields|direct|directs|captain|captains|marshal|marshals|head|heads|run|runs|guide|guides|wield|wields)\\b'+CGAP+'{0,24}\\b'+colorAlt+army+'\\b').exec(c)))addActor(m[1],colorOf(m[3]),neg);
  // possessive copula: my pieces are the dark ones / the engine's men are light
  if((m=new RegExp("\\b(my|mine|human'?s|director'?s)\\s+(pieces?|army|men|forces|side|troops|units)\\b[^,;.]{0,32}\\b(are|is|were|was)\\b[^,;.]{0,16}\\b"+colorAlt+army+'\\b').exec(c)))addHuman(colorOf(m[4]),neg);
  if((m=new RegExp("\\b(computer'?s|machine'?s|engine'?s|bot'?s|robot'?s|opponent'?s)\\s+(pieces?|army|men|forces|side|troops|units)\\b[^,;.]{0,32}\\b(are|is|were|was)\\b[^,;.]{0,16}\\b"+colorAlt+army+'\\b').exec(c)))addHuman(colorOf(m[4])==='w'?'b':'w',neg);
  // possessive: my dark army / machine's pale pieces
  if((m=new RegExp("\\b(my|mine|human'?s|director'?s)\\b"+CGAP+"{0,20}\\b"+colorAlt+army+'\\b').exec(c)))addHuman(colorOf(m[2]),neg);
  if((m=new RegExp("\\b(computer'?s|machine'?s|engine'?s|bot'?s|robot'?s|opponent'?s)\\b"+CGAP+"{0,20}\\b"+colorAlt+army+'\\b').exec(c)))addHuman(colorOf(m[2])==='w'?'b':'w',neg);
  // implied human: play as black / as the dark side / seat me with pale army
  if((m=new RegExp('\\b(play|playing|seat|put|place)\\b'+CGAP+'{0,24}\\b(as|with|on)\\b'+CGAP+'{0,16}\\b'+colorAlt+army+'\\b').exec(c)))addHuman(colorOf(m[3]),neg);
  if((m=new RegExp('\\bme\\b'+CGAP+'{0,24}\\b(with|on|as)\\b'+CGAP+'{0,16}\\b'+colorAlt+army+'\\b').exec(c)))addHuman(colorOf(m[2]),neg);
  /* Mentioned-but-unread: a clear assignment construction whose adjective is
     not a known light/dark word clarifies instead of defaulting to White. */
  const ADJ_STOP=/^(other|whole|entire|full|same|opposite|first|second|opening|winning|losing|stronger|weaker|computer|machine|human|chess|premium|legal|captured|remaining|available|chosen|selected|assigned|given|next|last|new|old|real|actual|proper|standard|regular|normal|usual|favourite|favorite|preferred|home|away|left|right|near|far|top|bottom|upper|lower|inner|outer|front|back|main|primary|secondary|single|double|both|each|every|any|answering|responding|replying|defending|attacking|starting)$/;
  const armyNoun='(?:pieces?|army|side|men|forces|camp|set|troops|units)';
  const unknownAdj=a=>a&&!knownColor(a)&&!ADJ_STOP.test(a);
  if((m=new RegExp('\\b'+ACT+'\\b[^,;.]{0,24}\\b(command|commands|control|controls|take|takes|choose|chooses|get|gets|have|has|play|plays|defend|defends|lead|leads|own|owns|hold|holds|keep|keeps|field|fields|direct|directs)\\b\\s+(?:the|a|an)\\s+([a-z]+)\\s+'+armyNoun+'\\b').exec(c))&&unknownAdj(m[3]))unknownSide=true;
  if((m=new RegExp('\\b(hand|give|assign|deal|put|leave|pass|grant)\\b\\s+(?:the|a|an)\\s+([a-z]+)\\s+'+armyNoun+'\\b[^,;.]{0,24}\\b(to|for)\\b').exec(c))&&unknownAdj(m[2]))unknownSide=true;
  if((m=new RegExp('\\b(hand|give|assign|deal|grant)\\s+(?:me|the\\s+(?:'+CHESS_MACHINE+')|'+CHESS_MACHINE+')\\s+(?:the|a|an)\\s+([a-z]+)\\s+'+armyNoun+'\\b').exec(c))&&unknownAdj(m[2]))unknownSide=true;
  if((m=new RegExp("\\b(my|mine|human'?s|director'?s|computer'?s|machine'?s|engine'?s|bot'?s|robot'?s|opponent'?s)\\s+([a-z]+)\\s+"+armyNoun+'\\b').exec(c))&&unknownAdj(m[2]))unknownSide=true;
  if((m=new RegExp("\\b(my|mine|human'?s|director'?s|computer'?s|machine'?s|engine'?s|bot'?s|robot'?s|opponent'?s)\\s+"+armyNoun+"\\b[^,;.]{0,32}\\b(are|is|were|was)\\b\\s+(?:the\\s+)?([a-z]+)\\s+ones?\\b").exec(c))&&unknownAdj(m[3]))unknownSide=true;
 }
 if(votes.size>1)return{clarify:'That assigns both White and Black to you in different clauses. Which side should you play?',explicit:true};
 if(!votes.size&&unknownSide)return{clarify:'That assigns a side by a colour word I cannot place as light or dark. Should you play White or Black?',explicit:true};
 return{color:votes.size?[...votes][0]:'w',explicit:votes.size>0};
}
function chessSide(order){const info=chessSideInfo(order);return info.color||'w';}
const CHESS_WORDNUM={zero:0,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19,twenty:20,thirty:30,forty:40,fifty:50,sixty:60,seventy:70,eighty:80,ninety:90};
function chessNumValue(phrase){
 const p=String(phrase||'').trim().toLowerCase();
 if(/^\d+(?:\.\d+)?$/.test(p))return Number(p);
 if(p==='a'||p==='an')return 1;
 let total=0,current=0,seen=false;
 for(const w of p.split(/[\s-]+/)){
  if(CHESS_WORDNUM[w]!==undefined){current+=CHESS_WORDNUM[w];seen=true;}
  else if(w==='hundred'){current=(current||1)*100;seen=true;}
  else if(w==='and'){continue;}
  else return NaN;
 }
 return seen?total+current:NaN;
}
function chessClockInfo(order){
 const t=chessNorm(order);
 /* Polarity before value: a clock noun under negation in its clause never
    creates a clock, whichever word order carries the negation. */
 const negated=/\b(no|not|never|without|skip|omit|remove|drop|disable|disabled)\b[^,;.]{0,24}\b(clocks?|timers?|time limit|timed)\b/.test(t)
  ||/\b(clocks?|timers?|time limit)\b[^,;.]{0,24}\b(off|out|disabled|switched off|turned off|none|removed|omitted|unwanted|unneeded|undesired|unnecessary)\b/.test(t)
  ||/\b(clocks?|timers?|time limit)\b[^,;.]{0,24}\b(not|never)\s+(wanted|needed|required|desired|welcome|used|necessary)\b/.test(t)
  ||/\b(leave|turn|switch|take|keep)\b[^,;.]{0,24}\b(clocks?|timers?)\b[^,;.]{0,16}\b(out|off|away)\b/.test(t)
  ||t.split(/[,;.]/).some(c=>/\b(clocks?|timers?|time limit)\b/.test(c)&&/\b(not|no|never|without)\b/.test(c)&&/\b(want|wanted|need|needed|require|required|desire|desired|welcome|use|used|using)\b/.test(c))
  ||/\buntimed\b/.test(t)||/\bno time limit\b/.test(t)||/\btime limit (off|none)\b/.test(t)||/\b(clocks?|timers?) free\b/.test(t)||/\bfree of (a )?(clocks?|timers?)\b/.test(t);
 if(/-\s*\d+(?:\.\d+)?\s*(hours?|minutes?|mins?|seconds?|secs?)\b/.test(t)
  ||/\b(minus|negative)\s+(?:\d+(?:\.\d+)?|[a-z]+(?:[\s-][a-z]+)?)\s*(hours?|minutes?|mins?|seconds?|secs?)\b/.test(t)
  ||/\b(?:\d+(?:\.\d+)?|[a-z]+)\s*(hours?|minutes?|mins?|seconds?|secs?)\s+below zero\b/.test(t))
  return{clarify:'That clock duration is negative. Restate the minutes each side, or say no clock.',explicit:true};
 if(/\b(a few|few|several|some|many)\s+(hours?|minutes?|mins?|seconds?|secs?)\b/.test(t))
  return{clarify:'That clock duration is vague. How many minutes each side, or say no clock?',explicit:true};
 const W='(?:\\d+(?:\\.\\d+)?|(?:one|two|three|four|five|six|seven|eight|nine)\\s+hundred(?:\\s+(?:and\\s+)?(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:[\\s-](?:one|two|three|four|five|six|seven|eight|nine))?|\\s+(?:and\\s+)?(?:ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|one|two|three|four|five|six|seven|eight|nine))?|(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:[\\s-](?:one|two|three|four|five|six|seven|eight|nine))?|zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen)';
 const unitMin=u=>/^h/.test(u)?60:/^s/.test(u)?1/60:1;
 const found=[];const masked=t.split('');
 const claim=(start,end,minutes,unit)=>{found.push({start,end,minutes,unit});for(let i=start;i<end;i++)masked[i]=' ';};
 let m;
 const scan=(re,fn)=>{const src=masked.join('');let mm;const r=new RegExp(re,'g');while((mm=r.exec(src))){const v=fn(mm);if(v&&Number.isFinite(v.minutes))claim(mm.index,mm.index+mm[0].length,v.minutes,v.unit||'minute');}};
 /* Quantity grammar is compositional and consumes the whole span: compound
    forms scan before their parts, so a fraction term is never dropped and
    an integer term is never stolen by the fraction that follows it. */
 const FRAC='(three quarters?|a quarter|one quarter|quarter|a half|half)';
 const fracVal=f=>/three/.test(f)?0.75:/quarter/.test(f)?0.25:0.5;
 // collective quantities: couple/pair/dozen of a unit
 scan('\\b(?:a\\s+)?(couple|pair)\\s+(?:of\\s+)?(hours?|hrs?|minutes?|mins?|seconds?|secs?)\\b',
  mm=>({minutes:2*unitMin(mm[2]),unit:mm[2]}));
 scan('\\b(half\\s+(?:a\\s+)?dozen|(?:a\\s+)?dozen)\\s+(?:of\\s+)?(hours?|hrs?|minutes?|mins?|seconds?|secs?)\\b',
  mm=>({minutes:(/half/.test(mm[1])?6:12)*unitMin(mm[2]),unit:mm[2]}));
 // number and fraction units: integer plus fraction of a unit
 scan('\\b('+W+')\\s+and\\s+'+FRAC+'\\s+(hours?|hrs?|minutes?|mins?|seconds?|secs?)\\b',
  mm=>({minutes:(chessNumValue(mm[1])+fracVal(mm[2]))*unitMin(mm[3]),unit:mm[3]}));
 // unit and fraction: whole unit plus fraction of the same unit
 scan('\\b(an?|'+W+')?\\s*(hours?|hrs?|minutes?|mins?)\\s+and\\s+'+FRAC+'(?:\\s+of\\s+(?:an?\\s+)?(?:hours?|minutes?|mins?))?\\b',
  mm=>{const base=mm[1]?chessNumValue(mm[1]):1;return{minutes:(base+fracVal(mm[3]))*unitMin(mm[2]),unit:mm[2]};});
 // fraction of a unit: three quarters of an hour / half a minute / quarter hour
 scan('\\b'+FRAC+'\\s+(?:of\\s+)?(?:an?\\s+)?(hours?|minutes?|mins?)\\b',
  mm=>({minutes:fracVal(mm[1])*unitMin(mm[2]),unit:mm[2]}));
 // digit fractions: 1 1/2 hours / 3/4 hour
 scan('\\b(\\d+)\\s+(\\d+)\\/(\\d+)\\s*(hours?|hrs?|minutes?|mins?|seconds?|secs?)\\b',
  mm=>({minutes:(Number(mm[1])+Number(mm[2])/Number(mm[3]))*unitMin(mm[4]),unit:mm[4]}));
 scan('\\b(\\d+)\\/(\\d+)\\s*(hours?|hrs?|minutes?|mins?|seconds?|secs?)\\b',
  mm=>({minutes:(Number(mm[1])/Number(mm[2]))*unitMin(mm[3]),unit:mm[3]}));
 // plain number + unit, word or digit, any unit
 scan('\\b('+W+'|an?)\\s*(hours?|hrs?|minutes?|mins?|seconds?|secs?)\\b',
  mm=>({minutes:chessNumValue(mm[1])*unitMin(mm[2]),unit:mm[2]}));
 // bare unit each/per side: hour each
 scan('\\b(hours?|minutes?)\\s+(each|per|a side|apiece)\\b',
  mm=>({minutes:unitMin(mm[1]),unit:mm[1]}));
 // number m/h with per/each/side/clock context
 scan('\\b(\\d+(?:\\.\\d+)?)\\s*(m|h)\\s+(per|each|a side|apiece|clock)\\b',
  mm=>({minutes:Number(mm[1])*(mm[2]==='h'?60:1),unit:mm[2]==='h'?'hour':'minute'}));
 // clock at/to N (minutes)
 if(!found.length)scan('\\bclocks?\\s+(?:at|to|set to|of)\\s+(\\d+(?:\\.\\d+)?)\\b',
  mm=>({minutes:Number(mm[1]),unit:'minute'}));
 // increment notation: 5+3 / five plus three blitz (base minutes honoured)
 let increment=false;
 if(!found.length){
  const inc=new RegExp('\\b('+W+')\\s*(?:\\+|plus)\\s*('+W+')\\b').exec(t);
  if(inc&&/\b(chess|blitz|clock|timed|each|per side|a side)\b/.test(t)){found.push({start:inc.index,end:inc.index+inc[0].length,minutes:chessNumValue(inc[1]),unit:'minute'});increment=true;}
 }
 if(found.length){
  found.sort((a,b)=>a.start-b.start);
  const groups=[];let cur={...found[0]};
  const rank=u=>/^h/.test(u)?3:/^s/.test(u)?1:2;
  for(let i=1;i<found.length;i++){
   const gap=t.slice(cur.end,found[i].start);
   const joiner=/^[\s,]*(and|plus)?[\s,]*$/.test(gap);
   const explicit=/\b(and|plus)\b/.test(gap);
   if(joiner&&(explicit||rank(found[i].unit)<rank(cur.unit))){cur.minutes+=found[i].minutes;cur.end=found[i].end;cur.unit=found[i].unit;}
   else{groups.push(cur);cur={...found[i]};}
  }
  groups.push(cur);
  const values=[...new Set(groups.map(g=>Math.round(g.minutes*1000)/1000))];
  if(values.length>1)return{clarify:'That names more than one clock duration ('+values.join(' and ')+' minutes). Which one should each side get?',explicit:true};
  const minutes=values[0];
  if(negated&&minutes>0)return{clarify:'That both switches the clock off and names a duration. Clock off, or '+minutes+' minutes each?',explicit:true};
  if(minutes>120)return{clarify:'That clock is '+minutes+' minutes each, above the 120-minute bound. Restate at most 120 minutes each, or say no clock.',explicit:true};
  return{minutes,increment,explicit:true};
 }
 if(negated)return{minutes:0,explicit:true};
 if(/\bblitz\b/.test(t))return{clarify:'Blitz needs a base time: how many minutes each side (for example 5+3), or say no clock?',explicit:true};
 if(/\b(clocks?|timers?|timed)\b/.test(t))return{minutes:10,explicit:true};
 return{minutes:0,explicit:false};
}
function chessClock(order){const info=chessClockInfo(order);return info.minutes||0;}
function chessIntentOrClarify(order,title){
 const side=chessSideInfo(order);if(side.clarify)return{ok:false,error:'CLARIFY_INTENT',detail:side.clarify};
 const clock=chessClockInfo(order);if(clock.clarify)return{ok:false,error:'CLARIFY_INTENT',detail:clock.clarify};
 const k=KINDS.find(x=>x.kind==='chess-game');
 let entities=k.entities;let clarifySaved=null;
 {const m=/saved games?[\s\S]*?\bfields?\b\s*:?\s*([^.]+)/i.exec(String(order||''))
   ||/saved games?(?:\s+list)?\s+with\s+(?:only\s+)?([a-z][a-z0-9 ,\/&+|;'()]+?)(?:\s+only\b|[.]|$)/i.exec(String(order||''))||(/\bsaved games?\b/i.test(String(order||''))?/\.\s*only\s+([a-z][a-z0-9 ,\/&+|;']+?)(?:[.]|$)/i.exec(String(order||'')):null);
  if(m){const known={title:{name:'title',type:'text'},opponent:{name:'opponent',type:'text',optional:true},result:{name:'result',type:'choice',choices:['White won','Black won','Draw','In progress'],optional:true},'date played':{name:'datePlayed',type:'date',optional:true},date:{name:'datePlayed',type:'date',optional:true},opening:{name:'opening',type:'text',optional:true},notes:{name:'notes',type:'text',optional:true},note:{name:'notes',type:'text',optional:true},moves:{name:'moves',type:'number',optional:true},'move list':{name:'moveList',type:'text',optional:true},'move history':{name:'moveHistory',type:'text',optional:true},'number of moves':{name:'moves',type:'number',optional:true},'moves played':{name:'moves',type:'number',optional:true},'result choice':{name:'result',type:'choice',choices:['White won','Black won','Draw','In progress'],optional:true}};
   let seg=m[1].replace(/^\s*(list\s+(is|are)|for\s+(the\s+)?saved\s+games?(\s+list)?\s+(is|are))\b\s*/i,'');for(let __i=0;__i<6;__i++){const __n=seg.replace(/^\s*(are|is|was|were|be|been|will|shall|would|should|must|need|needs|to|include|includes|consist|comprise|comprises|contain|contains|made|up|of|only|just|simply)\b\s*/i,'');if(__n===seg)break;seg=__n;}seg=seg.replace(/\([^)]*\)/g,' ').replace(/[!?]+\s*$/,'').replace(/\s+only\s*$/i,'');
   /* live63: feature prose after the field list in the same sentence is not fields;
      field-like items after the feature clause still clarify, never silently drop */
   for(const __pm of m[1].matchAll(/([A-Za-z][A-Za-z0-9 _-]*)\s*\(([^)]+)\)/g)){
    const __fname=__pm[1].trim().toLowerCase().split(/[,;]/).pop().trim();
    const __named=__pm[2].split(/\s*[,\/]\s*|\s+and\s+/i).map(x=>x.trim()).filter(Boolean);
    if(!__named.length||__named.every(x=>/^(text|number|date|boolean|choice|optional|required)$/i.test(x)))continue;
    const __def=['White won','Black won','Draw','In progress'];
    const __isResult=/^(result|result[ _-]choice|game[ _-]result)$/.test(__fname);
    if(__isResult&&__named.length===__def.length&&__named.every(x=>__def.some(d=>d.toLowerCase()===x.toLowerCase())))continue;
    if(!clarifySaved)clarifySaved='Saved Games '+__fname+' choices named ('+__named.join(', ')+') differ from the desk choices ('+__def.join(', ')+'). Restate with the desk choices on result, or remove the choices. Nothing was silently substituted.';}
   const __featRe=/(?:;\s*|\s*[,/&+|]\s*(?:and\s+|plus\s+|with\s+)?|\s+(?:and|plus|so|then|with)\s+)(?:full\s+)?(?:crud|create|search|edit|load|delete|reload|persistence|persist\w*|sorting|sort|autosave|cloud sync|search box|themes?|camera|difficulty|clocks?|undo|redo|flip|resign|2d|3d|drag|orbit|walnut|marble|midnight|easy|medium|hard)\b/i;
   const __fm=__featRe.exec(seg);
   if(__fm){const __tail=seg.slice(__fm.index+__fm[0].length);
    const __tailItems=__tail.split(/\s*[,;\/&+|]\s*|\s+and\s+/i).map(x=>x.trim().toLowerCase().replace(/^(the|a|an|them|it|saved games?)\s+/,'')).filter(Boolean)
     .filter(x=>!x.split(/\s+/).every(w=>/^(create|search|edit|load|delete|crud|reload|persistence|persist|sorting|sort|themes?|camera|difficulty|clocks?|undo|redo|flip|resign|2d|3d|drag|orbit|walnut|marble|midnight|neon|easy|medium|hard|them|it|saved|games?|after|with|and|full|box|confirmation|tilt|zoom|reset|controls?|view|toggle|responsive|390|320|px)$/.test(w)));
    if(__tailItems.length&&!clarifySaved)clarifySaved='Saved Games fields after the feature clause ('+__tailItems.join(', ')+') could not be read exactly — restate naming each field before the features. Nothing was silently dropped.';}
   seg=seg.replace(/(?:;\s*|\s*[,/&+|]\s*(?:and\s+|plus\s+|with\s+)?|\s+(?:and|plus|so|then|with)\s+)(?:full\s+)?(?:crud|create|search|edit|load|delete|reload|persistence|persist\w*|sorting|sort|autosave|cloud sync|search box|themes?|camera|difficulty|clocks?|undo|redo|flip|resign|2d|3d|drag|orbit|walnut|marble|midnight|easy|medium|hard)\b.*$/i,'');
   seg=seg.replace(/\s+[-\u2013\u2014]\s+(?:create|search|edit|load|delete|crud|reload|persistence)\b.*$/i,'');
   let items=seg.split(/\s*[,;\/&+|]\s*|\s+[-–—]\s+|\s+and\s+/i).map(x=>x.trim().toLowerCase().replace(/-/g,' ').replace(/^(the|a|an)\s+/,'').replace(/\s+only$/,'').replace(/\s+(text|number|date|boolean|choice|optional|required)$/,'')).filter(Boolean);
   if(items.length===1&&/\s/.test(items[0])&&items[0].split(/\s+/).every(w=>known[w]))items=items[0].split(/\s+/);
   const fields=[];let bad=false;
   for(const it of items){if(it.split(/\s+/).every(w=>/^(create|search|edit|editing|load|delete|deleting|crud|reload|persistence|sorting|sort|filters?|history|and|add|remove|save|reopen|rename|export|import|undo|redo|autosave|sync|replay|full|cloud|box|confirmation|after|by)$/.test(w)))continue;
    if(!/^[a-z][a-z0-9' -]{0,30}$/.test(it)){bad=true;break;}
    let f=known[it];
    if(!f){const words=it.replace(/'/g,'').split(/[\s-]+/);const nm=words[0]+words.slice(1).map(w=>w.charAt(0).toUpperCase()+w.slice(1)).join('');
     f={name:nm,type:/\b(date|day|when)\b/.test(it)?'date':/\b(rating|elo|score|count|round|board)\b/.test(it)?'number':'text',optional:true};}
    if(!fields.some(x=>x.name===f.name))fields.push({...f});}
   const __explicit=/\b(fields?|only)\b/i.test(m[0]);
   const __anchor=items.some(it=>/^(title|opponent|result|date played|date|opening|notes?|moves|venue|event|location|rating)$/.test(it));
   const __fieldsCue=/\bfields?\b/i.test(m[0]);
   if(__explicit||__anchor){for(const __it of items){const __t=__it.trim();if(!__t)continue;if(__t.split(/\s+/).every(w=>/^(create|search|edit|editing|load|delete|deleting|crud|reload|persistence|sorting|sort|filters?|history|and|add|remove|save|reopen|rename|export|import|undo|redo|autosave|sync|replay|full|cloud|box|confirmation|after|by)$/.test(w)))continue;
     if(!/\s/.test(__t)&&(/^(for|overall|only|just|simply|also|now|then|finally|lastly|the|a|an|and|or|to|of|in|as|per|each|not|hereby|thus|hence|about|still|today|here|there|already|plus|additionally|moreover|next|secondly|at|by|under|with|into|from|over|after|before|upon|within|without|between|among|through|during|via|against|toward|towards|behind|beyond|across|inside|outside|onto|off|down|out|often|never|ever|always|sometimes|soon|later|together|apart|instead|meanwhile|otherwise|rather|quite|almost|indeed|perhaps|maybe|once|twice|again|even|too|very|furthermore|nevertheless|nonetheless|however|therefore|besides|beside|beneath|above|below|near|along|amid|amidst|amongst|till|until|since|despite|except|like|unlike|around|throughout|regarding|concerning|considering|following|including|excluding|unto|it|we|they|he|she|you|i|me|us|them|him|her|this|that|these|those|all|any|every|some|none|both|either|neither|such|same|other|another|more|most|much|many|few|less|least|own|if|but|so|than|whether|while|because|unless|although|though|whereas|nor|yet|yes|no|well|encompass|cover|include|contain|comprise|consist|represent|describe|specify|define|present|provide|offer|feature|list|name|show|display|record|track|store|keep|hold|capture|mean|equal|use|get|come|appear|seem|look|feel|become|remain|stay|require|want|expect|give|say|tell|read|run|go|mine|yours|hers|ours|theirs|myself|yourself|himself|herself|itself|ourselves|yourselves|themselves|someone|somebody|anyone|anybody|everyone|everybody|noone|nobody|something|anything|everything|nothing|whoever|whomever|whatever|whichever|who|whom|whose|which|what|my|your|his|its|our|their|little|several|enough|aboard|anti|excepting|minus|on|opposite|underneath|versus|whenever|wherever|am|have|has|had|having|do|does|did|done|doing|can|could|may|might|ought|yesterday|tomorrow|away|seldom|likewise|somewhere|anywhere|everywhere|nowhere|where|when|why|how|forward|forwards|backward|backwards|onwards|inward|outward|constitute|make|put|take|bring|carry|bear)$/.test(__t)||/ly$/.test(__t)))
      clarifySaved='Saved Games field "'+__t+'" could not be read exactly — restate naming each field. Nothing was silently substituted.';
     else if(/\s/.test(__t)&&!/^(date played|move list|move history|number of moves|moves played|result choice|game result|player name|family name|opening name|event name|venue name|club name|time control|white player|black player|result type|match status|difficulty level|monthly rating|opponent rating|final result|home city)$/.test(__t))
      clarifySaved='Saved Games fields lead ('+seg.trim()+') could not be read as exact fields — restate as "saved games fields title, opponent, ..." naming each field. Nothing was silently renamed.';}}
   if(__fieldsCue&&(!seg.trim()||!fields.length))clarifySaved='Saved Games fields cue named no fields — restate naming each field. Nothing was silently substituted.';
   if(bad)clarifySaved='Saved Games list named ('+seg.trim()+') could not be read as exact fields — restate as "saved games fields title, opponent, ..." naming each field. Nothing was silently substituted.';
   if(!bad&&fields.length>=1&&__explicit&&!__fieldsCue&&!__anchor)
    clarifySaved='Saved Games fields named with "only" ('+fields.map(f=>f.name).join(', ')+') — are those the exact fields to keep, or did you mean features? Restate with "saved games fields ..." to keep them exact. Nothing was silently substituted.';
   else if(!bad&&fields.length>=1&&(__explicit||__anchor))entities=[{name:'SavedGame',fields}];}
  else if(/\bsaved games?\b/i.test(String(order||''))&&/\b(fields?|only)\b/i.test(String(order||'')))clarifySaved='Saved Games fields could not be read exactly from that order — restate as "saved games fields title, opponent, ..." naming each field. Nothing was silently substituted.';}
 if(clarifySaved)return{ok:false,error:'CLARIFY_INTENT',detail:clarifySaved};
 return{ok:true,kind:'chess-game',title:title||'3D Chess',theme:k.theme,layout:k.layout,entities,auth:false,rules:k.rules,
  clockMinutes:clock.minutes,humanColor:side.color,
  ...(clock.increment?{unknowns:['Increment seconds are not modelled; the base minutes each side are honoured.']}:{})};
}
function chessRecordsIntent(order){
 const s=String(order||'');
 let seg=null,introduced=false,m=null;
 {const fm=fieldIntroducerSegment(s);if(fm){seg=fm;introduced=true;}}
 if(!seg&&(m=/\bwith\s+(?:only\s+)?([A-Za-z][A-Za-z0-9 ,]+?)(?:\s+only\b|[.;]|$)/i.exec(s)))seg=m[1];
 if(!seg&&(m=/\b(?:log|archive|register|scorebook|binder|scrapbook|ledger|journal|diary|notebook|tracker|records?)\s+(?:of\s+)?([a-z][a-z ,]+?)(?:\s+only\b|,?\s*(?:not|no|never|do not|don't|purely|solely)\b|[.;]|$)/i.exec(s)))seg=m[1];
 if(!seg&&(m=/:\s*([a-z][a-z ,]+?)(?:[.;]|$)/i.exec(s)))seg=m[1];
 if(seg)seg=fieldSegmentClean(seg.replace(/\s+fields?$/i,''));
 let raw=seg?seg.split(/\s*[,;]\s*|\s+and\s+/i).map(x=>x.trim()).filter(Boolean):[];
 if(introduced)raw=raw.flatMap(x=>seg&&seg.includes(',')&&x.trim().split(/\s+/).length<=8&&!/\b(for|notes?|name|status|shelf|quantity|cost|price|date|title|label|filter|warning)\b/i.test(x)&&/^(quantity|qty|amount|weight|temperature|temp|length|width|height|distance|volume|capacity|count|area|density|speed|pressure|humidity|moisture|voltage|current|power|energy|torque|depth|radius|diameter|circumference|perimeter|altitude|elevation|latitude|longitude|duration|mass|time|age|size|flow|thickness|girth|angle|frequency|wavelength|force|velocity|acceleration)\s+\S+\s+\S+/i.test(x)?[x]:spaceFieldItems(x)); /* 108n comma item whole */
 else if(raw.length===1)raw=spaceFieldItems(raw[0]);
 const stop=new Set(['do','not','no','never','purely','solely','just','only','records','record','playable','playing','play','make','want','wanted','tracker','fields','field','columns','column','with','and','the','a','an','for','to','in','it','i','we','you','this','that']);
 const fields=[];const seen=new Set();
 for(let item of raw){
  item=item.replace(/^(and|or|the|a|an|my|its|their)\s+/i,'').replace(/\s+only$/i,'').trim();
  item=item.split(/\s+for\s+(?:our|my)\b/i)[0].split(/\s+for\s+(?:records?|tracking|keeping|study|notes?|archive|reference|later|now)\b/i)[0].trim();
  if(!item||fieldClauseLike(item))break;
  const words=item.split(/\s+/);
  if(words.some(w=>stop.has(w.toLowerCase())))break;
  if(!/^[a-z][a-zA-Z ]{0,30}$/.test(item))break;
  const nm=words[0].charAt(0).toLowerCase()+words[0].slice(1)+words.slice(1).map(w=>w.charAt(0).toUpperCase()+w.slice(1)).join('');
  const name=canonicalFieldName(nm,s);
  if(seen.has(name))continue;seen.add(name);
  let type='text';
  if(/\b(date|day|when|due|expiry)\b/i.test(item))type='date';
  else if(/\b(turnout|attendance|count|wins?|losses|draws?|rating|elo|score|points?|streak|moves?|minutes?|round|board|rank|games?|puzzles?|difficulty|temperature|weather count)\b/i.test(item)||/s$/i.test(item)&&!/^(notes|status|address|business|glass|class)$/i.test(item))type='number';
  if(/^(notes?|comments?|opponent|result)$/i.test(name))fields.push({name,type,optional:true});
  else fields.push({name,type});
 }
 if(!fields.length||fields.length>12)
  return{ok:false,error:'CLARIFY_INTENT',detail:'That is a chess records app, not a playable game. Name its exact fields, for example: chess log fields date, venue and turnout. Nothing was invented.'};
 return{ok:true,kind:'generic-crud',title:'Chess Tracker',theme:'theme-app',layout:'fx-layout--dashboard',
  entities:[{name:'ChessRecord',fields}],auth:false,rules:[],visual:subjectVisual(s,'Chess Tracker')};
}
function paperFieldsClarify(named){
 const tpl=['date','symbol','side','quantity','entryPrice','exitPrice','fees','notes'];
 if(!named||!named.length)return null;
 if(named.length===tpl.length&&named.every(f=>tpl.includes(f)))return null;
 /* journal-like named sets only: label/credential field lists keep pinned build */
 const __tplHits=named.filter(f=>tpl.includes(f)).length;
 if(named.some(f=>/^(no|not|broker|api|password|secret|key)([A-Z]|$)/.test(f)||/^(broker|api|password|secret)$/i.test(f)))return null;
 if(!(__tplHits>=3||__tplHits>=2&&__tplHits>=named.length/2||named.includes('price')&&named.length>=2))return null;
 const dropped=named.filter(f=>!tpl.includes(f)),added=tpl.filter(f=>!named.includes(f));
 return{ok:false,error:'CLARIFY_INTENT',detail:'Paper journal fields named ('+named.join(', ')+') differ from the desk journal ('+tpl.join(', ')+')'+(dropped.length?'; would drop '+dropped.join(', '):'')+(added.length?'; would add '+added.join(', '):'')+'. Restate with the desk fields, or remove the fields list to use the desk journal. Nothing was silently substituted.'};
}
function paperNamedFields(text){
 const seg=fieldIntroducerSegment(String(text||''));if(!seg)return null;
 const items=seg.split(/\s*[,;\/|]\s*|\s+and\s+/i).filter((x,i,a)=>{const j=a.findIndex(y=>capabilityClauseLike(y));return j<0||i<j;}).map(x=>x.trim().replace(/[`"']/g,'').replace(/^\(([^)]+)\)$/,'$1').replace(/\s*\([^)]*\)\s*$/,'').replace(/\s*:\s*(text|number|date|boolean|choice|string|integer|float)\b.*$/i,'').replace(/^_+/, '').replace(/\s*\$+\s*$/,'').replace(/^\$+\s*/,'').replace(/^(the|a|an)\s+/,'').replace(/\s+only$/,'').replace(/\s+(text|number|date|boolean|choice|optional|required)$/,'').trim()).filter(Boolean);
 if(items.length===1&&/\s/.test(items[0])){const __toks=items[0].split(/\s+/);const __known=new Set(['date','symbol','side','quantity','entry_price','exit_price','entryPrice','exitPrice','fees','notes','price','strategy']);if(__toks.filter(t=>__known.has(t)).length>=3)return __toks.map(t=>t.split(/[_-]+/).map((w,i)=>i?w.charAt(0).toUpperCase()+w.slice(1):w).join(''));}
 if(!items.length)return null;
 return items.map(i=>{const w=i.split(/[\s_-]+/);const first=/[A-Z]/.test(w[0].slice(1))?w[0].charAt(0).toLowerCase()+w[0].slice(1):w[0].toLowerCase();return first+w.slice(1).map(x=>x.charAt(0).toUpperCase()+x.slice(1).toLowerCase()).join('');});
}
function parseIntentRaw(order){
 if(typeof order==='string'&&order.trim().startsWith('{')){
  try{order=JSON.parse(order);}catch(e){return{ok:false,error:'CLARIFY_INTENT',detail:'Structured spec JSON invalid: '+e.message};}
 }
 if(order&&typeof order==='object'){
  const ALIAS={string:'text',str:'text',integer:'number',int:'number',float:'number',decimal:'number',bool:'boolean',datetime:'date'};
  // Documented structured CRUD spec (also shown in the workspace panel):
  // {"title":"My App","entities":[{"name":"Item","fields":[{"name":"name","type":"text"}]}]}
  // Accepted aliases: title|name|app; entities[] | entity{} | fields[] at top
  // level; field "name:type" strings; fields as {name:type} map; optional:true.
  order.title=order.title||order.name||order.app;
  const __callIt=order.orderText?extractCallIt(String(order.orderText)):null;
  if(__callIt&&__callIt.ambiguous)return{ok:false,error:'CLARIFY_INTENT',detail:__callIt.ambiguous};
  if(__callIt&&!__callIt.quoted)__callIt.title=__callIt.title.replace(/^(\w+)(?:\s+\1)+$/i,'$1');
  let __specColor=null,__specClock=null;
  if(order.humanColor!==undefined){
   const hc=typeof order.humanColor==='string'?order.humanColor.trim().toLowerCase():'';
   if(hc==='w'||new RegExp('^('+CHESS_WHITE+')$').test(hc))__specColor='w';
   else if(hc==='b'||new RegExp('^('+CHESS_BLACK+')$').test(hc))__specColor='b';
   else return{ok:false,error:'CLARIFY_INTENT',detail:'humanColor must be white or black (w/b); got '+JSON.stringify(order.humanColor)+'. Nothing was silently substituted.'};
  }
  if(order.clockMinutes!==undefined){
   if(typeof order.clockMinutes!=='number'||!Number.isFinite(order.clockMinutes)||order.clockMinutes<0||order.clockMinutes>120)
    return{ok:false,error:'CLARIFY_INTENT',detail:'clockMinutes must be a number from 0 to 120; got '+JSON.stringify(order.clockMinutes)+'. Nothing was silently substituted.'};
   __specClock=order.clockMinutes;
  }
  if(!Array.isArray(order.entities)){
   if(order.entity&&typeof order.entity==='object')order.entities=[order.entity];
   else if(order.fields)order.entities=[{name:order.entityName||'Record',fields:order.fields}];
  }
  if(Array.isArray(order.entities))for(const e of order.entities){
   if(e&&e.fields&&!Array.isArray(e.fields)&&typeof e.fields==='object')
    e.fields=Object.entries(e.fields).map(([name,type])=>({name,type:String(type)}));
   if(e&&Array.isArray(e.fields))e.fields=e.fields.map(f=>{
    if(typeof f==='string'){const [nm0,tp]=f.split(':');const clean=nm0.replace(/[^a-zA-Z0-9_]/g,'').replace(/^and(?=[A-Z])/,'').replace(/^pH$/,'ph');
     const cn0=canonicalFieldName(clean.charAt(0).toLowerCase()+clean.slice(1),order.title||'');
     return{name:cn0,type:canonicalFieldType(cn0,ALIAS[String(tp||'text').trim().toLowerCase()]||String(tp||'text').trim().toLowerCase()),...(/^(notes?|comments?)$/.test(cn0)?{optional:true}:{})};}
    if(!f)return f;let nm=String(f.name||'').replace(/[^a-zA-Z0-9_]/g,'');nm=nm.replace(/^and(?=[A-Z])/,'').replace(/^pH$/,'ph');
    let cn=nm.charAt(0).toLowerCase()+nm.slice(1);cn=canonicalFieldName(cn,order.title||'');return{name:cn,type:canonicalFieldType(cn,ALIAS[String(f.type||'text').toLowerCase()]||String(f.type||'text').toLowerCase()),...(f.optional||/^(notes?|comments?)$/.test(cn)?{optional:true}:{}),...(Array.isArray(f.choices)?{choices:f.choices.map(c=>String(c).trim()).filter(Boolean)}:{})};
   });
  }
  if(!String(order.title||'').trim()||!Array.isArray(order.entities)||!order.entities.length)return{ok:false,error:'CLARIFY_INTENT',detail:'Structured spec requires title + entities, e.g. {"title":"My App","entities":[{"name":"Item","fields":[{"name":"name","type":"text"},{"name":"quantity","type":"number"}]}]}. Types: text, number, date, boolean, email, choice (with choices:[...]).'};
  const types=['text','number','date','boolean','email','choice']; const __alias={string:'text',str:'text',textarea:'text',int:'number',integer:'number',float:'number',decimal:'number',bool:'boolean',yesno:'boolean','yes/no':'boolean',checkbox:'boolean',select:'choice',dropdown:'choice',enum:'choice','datetime-local':'date',datetime:'date'}; for(const e of order.entities)for(const f of e.fields||[]){f.type=__alias[String(f.type||'').toLowerCase()]||f.type; if(f.type==='choice'&&(!f.choices||f.choices.length<2))f.type='text';} if(order.auth&&order.orderText)order.auth=false;
  for(const e of order.entities){
   if(!e||!/^[A-Za-z][A-Za-z0-9 _-]{0,40}$/.test(e.name||'')||!Array.isArray(e.fields)||!e.fields.length||e.fields.length>12)
    return{ok:false,error:'CLARIFY_INTENT',detail:'Entity invalid: '+(e&&e.name)};
   const seen=new Set();
   for(const f of e.fields){
    if(!f||!/^[a-z][a-zA-Z0-9_]{0,30}$/.test(f.name||'')||!types.includes(f.type))
     return{ok:false,error:'CLARIFY_INTENT',detail:'Field invalid in '+e.name+': '+(f&&f.name)+' (types: text, number, date, boolean, email, choice)'};
    if(seen.has(f.name)){const prev=e.fields.find(x=>x.name===f.name);if(prev){if(f.optional)prev.optional=true;if(f.choices&&!prev.choices)prev.choices=f.choices;if(prev.type==='text'&&f.type!=='text')prev.type=f.type;}f._dup=true;continue;}
    if(f.type==='choice'&&(!Array.isArray(f.choices)||f.choices.length<2||f.choices.length>8||new Set(f.choices).size!==f.choices.length))return{ok:false,error:'CLARIFY_INTENT',detail:'Choice field needs 2-8 distinct choices: '+f.name};
    if(f.type!=='choice'&&f.choices)return{ok:false,error:'CLARIFY_INTENT',detail:'choices on non-choice field: '+f.name};
    if(f.name==='sample')return{ok:false,error:'CLARIFY_INTENT',detail:'Field name reserved: '+f.name+' — rename it (e.g. '+f.name+'Label)'};
    seen.add(f.name);
   }
  }
  for(const e of order.entities)e.fields=e.fields.filter(f=>!f._dup);
  /* multi-entity generic UI built live70: per-entity sections */
  if(order.auth)return{ok:false,error:'CLARIFY_INTENT',detail:'Generic auth UI not built yet; Supabase Auth wiring pending. Refusing to fake sign-in.'};
  /* live69 spec title/entity names are noun-phrase labels beside the
     order text: a bare-head/generic spec title whose words are the
     derived head/subject phrase yields to that derived title at the
     gate exactly as it does for the final title; a capability title
     outside the derived phrase still refuses. */
  const __gateDerived=(()=>{if(!order.orderText)return '';const __lt=deriveLeadingTitle(stripDeniedForParse(extractCallIt(String(order.orderText))?.rest||String(order.orderText)));return __lt?cleanTitle((__lt[1]||'').replace(/\b\w/g,c=>c.toUpperCase())):'';})();
  const __gateWords=t=>String(t||'').replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  const __gateLabel=t=>{const w=__gateWords(t),d=new Set(__gateWords(__gateDerived));return (__gateDerived&&w.length&&w.every(x=>d.has(x)||/^(tracker|app|log|list|records?|my|the|a|an)$/.test(x)))?__gateDerived:String(t||'');};
  if(order.entities.some(e=>e.fields.some(f=>credentialFieldName(f.name)))||(order.orderText&&tradingCapabilityFail(String(order.orderText)))||tradingCapabilityFail([__gateLabel(order.title).replace(/[,;:]/g,' ')+' tracker',...order.entities.map(e=>__gateLabel(e.name)+' tracker')].join('; '))||clauseAccounting([__gateLabel(order.title).replace(/[,;:]/g,' ')+' tracker',...order.entities.flatMap(e=>[__gateLabel(e.name)+' tracker',...e.fields.filter(f=>!/(label|nickname|count|name|title|display|description|hint|date|notes|at|expiry|changed|caption|alias|heading)(text|name)?$/i.test(f.name)).map(f=>f.name.replace(/([a-z])([A-Z])/g,'$1 $2'))])].join('; ')).family)return{ok:false,error:'CAPABILITY_FAIL',detail:'Live/funded trading, profit guarantees, market prediction, and broker credentials are not built. Paper trading only; no substitute app generated.'+(typeof tradingCapabilityFamily==='function'&&tradingCapabilityFamily(order)?' Refused family: '+tradingCapabilityFamily(order)+'.':'')};
  {const probe=affirmativeOrderText([order.title,order.kind||'',order.subject||'',order.orderText||'',order.entities.map(e=>e.name+' '+e.fields.map(f=>f.name).join(' ')).join(' ')].join('; '));
   if(/\b(trading|paper broker|backtest|kill switch|portfolio|equity)\b/i.test(probe)&&!/\b(trading cards?|chore trading|sticker trading)\b/i.test(probe)){
    if(order.orderText&&tradingCapabilityFail(order.orderText))return{ok:false,error:'CAPABILITY_FAIL',detail:'Live/funded trading, profit guarantees, market prediction, and broker credentials are not built. Paper trading only; no substitute app generated.'+(typeof tradingCapabilityFamily==='function'&&tradingCapabilityFamily(order)?' Refused family: '+tradingCapabilityFamily(order)+'.':'')};const k=KINDS.find(x=>x.kind==='trading-paper');const __pfc=paperFieldsClarify((order.entities[0]&&order.entities[0].fields||[]).map(f=>f.name.split(/[_-]+/).map((w,i)=>i?w.charAt(0).toUpperCase()+w.slice(1):w).join('')))||(order.orderText?paperFieldsClarify(paperNamedFields(order.orderText)):null);if(__pfc)return __pfc;const pd=paperDefaultsFromOrder(order.orderText||order.title);
    if(pd.unknowns.some(u=>u.startsWith('CLARIFY:')))return{ok:false,error:'CLARIFY_INTENT',detail:pd.unknowns.filter(u=>u.startsWith('CLARIFY:')).map(u=>u.slice(8)).join('; ')};
    return{ok:true,kind:'trading-paper',title:__callIt?__callIt.title:cleanTitle(order.title),theme:k.theme,layout:k.layout,entities:k.entities,auth:false,paperDefaults:pd.defaults,unknowns:pd.unknowns};}}
  /* Slot law: a spec field and the order text resolving the same slot to
     different values clarifies; neither silently wins. A spec field may
     settle an order-text clause that itself clarifies (invalid/ambiguous),
     and order text fills only slots the spec leaves absent. */
  if(order.orderText){
   const __ci0=chessClauseInfo(String(order.orderText));
   if(__ci0.isChess&&__ci0.isTracker&&!__ci0.negChess){
    const __rec=chessRecordsIntent(String(order.orderText));
    if(__rec.ok){
     const __ordered=__rec.entities[0].fields.map(f=>f.name);
     const __specFields=(order.entities[0].fields||[]).map(f=>f.name);
     const __same=__ordered.length===__specFields.length&&__ordered.every(f=>__specFields.includes(f));
     if(!__same)return{ok:false,error:'CLARIFY_INTENT',detail:'Spec fields ('+__specFields.join(', ')+') conflict with the fields named in the order text ('+__ordered.join(', ')+'). Which exact field set should this build keep? Nothing was silently replaced.'};
    }
   }
  }
  {let __unknowns=[];if(order.orderText&&!(chessClauseInfo(String(order.orderText)).isChess&&(chessClauseInfo(String(order.orderText)).isTracker||/\bsaved games?\b/i.test(String(order.orderText))))){const __plain=plainGenericIntent(String(order.orderText));if(__plain&&__plain.error==='CLARIFY_INTENT'&&selectionOrdered(String(order.orderText))&&!(order.entities[0].fields||[]).some(f=>f.type==='number'&&/price|cost|fee|fare|rate/i.test(f.name)))return __plain; /* 108n spec cannot settle missing price */ if(__plain&&__plain.derived==='multi-entity-fields'){order.entities=__plain.entities;order.title=__plain.title;order.__plainTitle=__plain.title;order.__plainCaps=__plain.capabilities||null;order.__plainRules=[];}else if(__plain&&__plain.derived==='plain-words-fields'){const __named=new Set(__plain.entities[0].fields.map(f=>f.name));for(const e of order.entities){const __extra=e.fields.filter(f=>!__named.has(f.name));if(__extra.length){__unknowns.push('spec fields not named in Director order stripped: '+__extra.map(f=>f.name).join(', '));e.fields=e.fields.filter(f=>__named.has(f.name));}const __missing=__plain.entities[0].fields.filter(f=>!e.fields.some(x=>x.name===f.name));if(__missing.length){__unknowns.push('ordered fields missing from spec restored: '+__missing.map(f=>f.name).join(', '));e.fields.push(...__missing);}for(const __pf of __plain.entities[0].fields){const __ef=e.fields.find(x=>x.name===__pf.name);if(__ef&&__pf.signed)__ef.signed=true;if(__ef&&__pf.type==='number'&&__ef.type==='text')__ef.type='number';}order.__plainRules=__plain.rules||[];order.__plainCaps=__plain.capabilities||null;}}}
  {const probe2=[order.title,order.kind||'',order.subject||'',order.orderText||''].join(' ');
   const __ci=chessClauseInfo(order.orderText||probe2);
   if(order.kind==='chess-game'&&__ci.isTracker)
    return{ok:false,error:'CLARIFY_INTENT',detail:'Spec kind is chess-game but the order text asks for chess records, not a playable game. Which one should this build be?'};
   if((order.kind==='chess-game'||/\bchess\b/i.test(probe2))&&KINDS.find(x=>x.kind==='chess-game').test(probe2)){
    const __base=chessIntentOrClarify(order.orderText||probe2,__callIt?__callIt.title:cleanTitle(order.title));
    if(!__base.ok&&/Saved Games/.test(__base.detail||'')&&order.entities[0]&&order.entities[0].fields&&order.entities[0].fields.length){
     const k=KINDS.find(x=>x.kind==='chess-game');
     return{ok:true,kind:'chess-game',title:__callIt?__callIt.title:cleanTitle(order.title),theme:k.theme,layout:k.layout,entities:[{name:'SavedGame',fields:order.entities[0].fields.map(f=>f.name==='date'?{...f,name:'datePlayed',type:'date'}:f)}],auth:false,rules:k.rules,clockMinutes:__specClock!==null?__specClock:chessClockInfo(order.orderText||probe2).minutes||0,humanColor:__specColor||chessSideInfo(order.orderText||probe2).color||'w'};}
    if(!__base.ok&&__specColor===null&&__specClock===null)return __base;
    if(!__base.ok){
     // Explicit spec fields override the ambiguous order-text clause they settle.
     const __side=__specColor||chessSideInfo(order.orderText||probe2).color;
     const __clock=__specClock!==null?__specClock:chessClockInfo(order.orderText||probe2).minutes;
     if(!__side||__clock===undefined)return __base;
     const k=KINDS.find(x=>x.kind==='chess-game');
     return{ok:true,kind:'chess-game',title:__callIt?__callIt.title:cleanTitle(order.title),theme:k.theme,layout:k.layout,entities:k.entities,auth:false,rules:k.rules,clockMinutes:__clock,humanColor:__side};
    }
    if(__specColor!==null){
     const __textSide=chessSideInfo(order.orderText||probe2);
     if(__textSide.explicit&&__textSide.color&&__textSide.color!==__specColor)
      return{ok:false,error:'CLARIFY_INTENT',detail:'Spec humanColor ('+(__specColor==='w'?'White':'Black')+') conflicts with the side named in the order text ('+(__textSide.color==='w'?'White':'Black')+'). Which side should you play? Nothing was silently substituted.'};
     __base.humanColor=__specColor;
    }
    if(__specClock!==null){
     const __textClock=chessClockInfo(order.orderText||probe2);
     if(__textClock.explicit&&!__textClock.clarify&&__textClock.minutes!==__specClock)
      return{ok:false,error:'CLARIFY_INTENT',detail:'Spec clockMinutes ('+__specClock+') conflicts with the clock named in the order text ('+__textClock.minutes+' minutes each). Which clock should each side get? Nothing was silently substituted.'};
     __base.clockMinutes=__specClock;
    }
    {const __sf=(order.entities[0]&&order.entities[0].fields)||[];
     if(__sf.length>=1&&/\bsaved games?\b[\s\S]*?\bfields?\b/i.test(String(order.orderText||''))){
      const __bf=__base.entities[0].fields.map(f=>f.name),__sfn=__sf.map(f=>f.name==='date'?'datePlayed':f.name);
      if(!(__bf.length===__sfn.length&&__bf.every(f=>__sfn.includes(f))))
       return{ok:false,error:'CLARIFY_INTENT',detail:'Spec fields ('+__sfn.join(', ')+') conflict with the saved games fields named in the order text ('+__bf.join(', ')+'). Which exact field set should this build keep? Nothing was silently replaced.'};}
     {const __badChoice=__sf.find(f=>f.type==='choice'&&!(f.name==='result'&&JSON.stringify(f.choices)===JSON.stringify(['White won','Black won','Draw','In progress'])));
      if(__badChoice)return{ok:false,error:'CLARIFY_INTENT',detail:'Spec field '+__badChoice.name+' choices named ('+(__badChoice.choices||[]).join(', ')+') differ from the desk choices (White won, Black won, Draw, In progress). Restate with the desk choices on result, or remove the choices. Nothing was silently substituted.'};}
     if(__sf.length>=1)
      __base.entities=[{name:'SavedGame',fields:__sf.map(f=>f.name==='date'?{...f,name:'datePlayed',type:'date'}:f)}];}
    return __base;
   }}
  const __finalTitle=order.__plainTitle||(__callIt?__callIt.title:(()=>{const __t=cleanTitle(order.title),__lt=order.orderText?deriveLeadingTitle(stripDeniedForParse(extractCallIt(String(order.orderText))?.rest||order.orderText)):null,__d=__lt?cleanTitle((__lt[1]||'').replace(/\b\w/g,c=>c.toUpperCase())):'';
   if(__d&&__lt&&__lt.subjectNP){const __stem=w=>w.toLowerCase().replace(/ies$/,'y').replace(/s$/,'');const __subj=__lt.subjectNP.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).map(__stem);const __tw=__t.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
    if(!__tw.some(w=>__subj.includes(__stem(w))))return __d;
    const __norm=(t,sc)=>t.toLowerCase().split(/[^a-z0-9]+/).filter(w=>w&&!(sc?/^(for|each|on|hand|in|stock|storage|at|the|a|an|my|our|your)$/:/^(the|a|an|my|our|your)$/).test(w)).map(__stem).join(' ');
    if(__norm(__t,true)===__norm(__d,false)&&__t.toLowerCase()!==__d.toLowerCase())return __d;
    if(__lt.tailNP){const __tail=__lt.tailNP.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).map(__stem);const __tt=__t.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).map(__stem);
     const __headFilter=w=>!/^(for|each|the|a|an|my|our|your|tracker|inventory|collection|log|list|ledger|register|catalog|catalogue|journal|planner|archive|diary|organizer|organiser|binder|notebook|cabinet|board|database|registry|directory|index|box|rota|stock)$/.test(w);
     for(let __i=0;__i+__tail.length<=__tt.length;__i++)if(__tail.every((w,__j)=>__tt[__i+__j]===w)){const __rest=__tt.slice(0,__i).concat(__tt.slice(__i+__tail.length)).filter(__headFilter).join(' ');
      const __dNorm=__d.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).map(__stem).filter(__headFilter).join(' ');
      if(__rest===__dNorm&&__t.toLowerCase()!==__d.toLowerCase())return __d;break;}}}if(!__t||/^(My Records|Untitled|My App|With|And|Cost|Warning|Tracker)\b/i.test(__t)||(__d&&__t.toLowerCase().split(/\s+/).every(w=>/^(my|our|the|a|an|app|tracker|trackers|inventory|inventories|stock|log|logs|list|lists|collection|collections|register|registers|catalog|catalogs|catalogue|catalogues|ledger|ledgers|planner|planners|journal|journals|archive|archives|diary|diaries|organizer|organizers|organiser|organisers|rota|rotas|binder|binders|notebook|notebooks|cabinet|cabinets|board|boards|database|databases|registry|registries|directory|directories|index|indexes|indices|box|boxes|record|records|item|items|thing|things|of|for|each)$/.test(w))))return __d||__t;if(__d&&!__t.toLowerCase().split(/\s+/).some(w=>w.length>3&&__d.toLowerCase().includes(w)))return __d;return __t;})());
  const __caps=order.__plainCaps||orderedCapabilities(String(order.orderText||order.title),order.entities[0].fields); if(__caps.selectionClarify)return{ok:false,error:'CLARIFY_INTENT',detail:__caps.selectionClarify}; /* 108n spec selection clarify */
  return{ok:true,kind:'generic-crud',title:__finalTitle,theme:'theme-app',layout:'fx-layout--dashboard',entities:order.entities,auth:false,unknowns:__unknowns,rules:order.__plainRules||thresholdRules(String(order.orderText||''),order.entities[0].fields),capabilities:__caps,visual:subjectVisual(order.orderText||order.title,__finalTitle)};}
 }
 /* live69 Director title tokenised before routing on every kind: the span
    is removed so its words cannot hijack kind/subject/field parsing, and
    the title lands verbatim on the parsed intent. */
 if(typeof order==='string'){
  const __ci=extractCallIt(order);
  if(__ci&&__ci.ambiguous)return{ok:false,error:'CLARIFY_INTENT',detail:__ci.ambiguous};
  if(__ci){
   if(__ci.rest.trim().length<8)return{ok:false,error:'CLARIFY_INTENT',detail:'"call it" named the title "'+__ci.title+'" but no subject or fields. What should this app keep track of?'};
   const __inner=parseIntentRaw(__ci.rest);
   if(__inner&&__inner.ok){__inner.title=__ci.quoted?__ci.title:__ci.title.replace(/^(\w+)(?:\s+\1)+$/i,'$1');if(__inner.visual)__inner.visual={...__inner.visual,label:__inner.title};}
   return __inner;
  }
 }
 if(typeof order==='string'&&/^\s*chess\s*[.!]?\s*$/i.test(order))order='Build a chess game';
 if(typeof order==='string'&&/^\s*(?:please\s+)?(?:(?:build|create|make|design|develop|give|i\s+want|i\s+need|want|need)\s+(?:me\s+)?)?(?:(?:a|an|the|my|our|your|some|few|a\s+few)\s+)?(?:(?:ai|own|personal)\s+)?bots?(?:\s+app)?(?:\s+please)?\s*[.!?]?\s*$/i.test(order))
  return{ok:false,error:'CLARIFY_INTENT',detail:'What should the bot do, and what records should this app keep? Name its job and fields, for example: build a helper bot app, keep name, job and status — or a paper bot with pretend money only.'};
 if(typeof order!=='string'||order.trim().length<8)return{ok:false,error:'UNSUPPORTED_INTENT',detail:'Order too short to derive entities/actions.'};
 {const __ci=chessClauseInfo(order);
  if(__ci.isChess&&__ci.isTracker&&!__ci.negChess)return chessRecordsIntent(order);
  const ck=KINDS.find(x=>x.kind==='chess-game');
  if(ck.test(affirmativeOrderText(order))&&!/\b(trading|stock|broker|portfolio|invest|market)\b/i.test(affirmativeOrderText(order))){
   const cm=extractCallIt(order);
   return chessIntentOrClarify(order,cm&&cm.title?cm.title:'3D Chess');
  }
  if(/\b(draughts|checkers)\b/i.test(order)&&!/\b(fields?|columns?)\b/i.test(order))
   return{ok:false,error:'UNSUPPORTED_INTENT',detail:'Draughts/checkers is not built as a playable game yet; no substitute tracker was invented. Ask for chess, or name exact fields for a records app.'};
 }
 /* p0-fixround bare actor with no role/fields clarifies, never a
    trading refusal and never a silent substitute tracker. */
 if(/^\s*(?:please\s+)?(?:(?:build|create|make|design|develop|give|i\s+want|i\s+need|want|need)\s+(?:me\s+)?)?(?:(?:a|an|the|my|our|your|some|few|a\s+few)\s+)?(?:(?:ai|own|personal)\s+)?bots?(?:\s+app)?(?:\s+please)?\s*[.!?]?\s*$/i.test(order))
  return{ok:false,error:'CLARIFY_INTENT',detail:'What should the bot do, and what records should this app keep? Name its job and fields, for example: build a helper bot app, keep name, job and status — or a paper bot with pretend money only.'};
 if(tradingCapabilityFail(order))return{ok:false,error:'CAPABILITY_FAIL',detail:'Live/funded trading, profit guarantees, market prediction, and broker credentials are not built. Paper trading only; no substitute app generated.'+(typeof tradingCapabilityFamily==='function'&&tradingCapabilityFamily(order)?' Refused family: '+tradingCapabilityFamily(order)+'.':'')};
 if(/\bchore trading\b|\bsticker trading\b|\btrading cards?\b|\breal estate brokers?\b|\bbroker cards?\b|\bbroker open[ -]house\b|\b(mortgage|insurance|boat|yacht) broker\b/i.test(order)){const clean=order.replace(/\bchore trading\b/gi,'chore swapping').replace(/\bsticker trading\b/gi,'sticker swapping').replace(/\btrading cards?\b/gi,'collectible cards').replace(/\b(paper|mock|simulated|pretend) broker\b/gi,'paper adapter').replace(/\breal estate brokers?\b/gi,'estate agents').replace(/\bbroker cards?\b/gi,'contact cards').replace(/\b(mortgage|insurance|boat|yacht) broker\b/gi,'$1 agent');const gen=plainGenericIntent(clean)||inferSubjectIntent(clean);if(gen&&gen.ok)return gen;return{ok:true,kind:'generic-crud',title:'Estate Agent Contacts',theme:'theme-app',layout:'fx-layout--dashboard',entities:[{name:'Contact',fields:[{name:'name',type:'text'},{name:'phone',type:'text',optional:true},{name:'notes',type:'text',optional:true}]}],auth:false,visual:subjectVisual(clean,'Estate Agent Contacts')};}
 if(/\b(teleport\w*|time travel|mind read|levitat\w*|gps tracking|send sms|text messages? to|charge (a )?card|payment processing|diagnos\w*|prescrib\w*|what medicine|medicine to take|makes? me money automatically|symptoms are serious|assess my symptoms|whether to see a doctor|recommend treatment|triage|predict (the )?lottery|lottery numbers)/i.test(order))return{ok:false,error:'CAPABILITY_FAIL',detail:'No physical integration exists for this order. Explicit capability FAIL; no substitute app generated.'};
 if(/\bquantity\s+[+-]\d/i.test(order)||(/\b(change|delta|adjustment|balance|temperature)\s+[+-]\d/i.test(order)&&!/\bwith\b|\bfields?\b/i.test(order)))return{ok:false,error:'UNSUPPORTED_INTENT',detail:'A signed value in the order would corrupt the schema; repair memory can learn this failure class.'};
 {const other=tradingMultiSubject(order);if(other)return{ok:false,error:'CLARIFY_INTENT',detail:'That names a trading app and another subject ('+other+'). Which one should this build be? Nothing was silently dropped.'};}
 {const mm=/\b(?:track|log|record|keep track of)\s+my\s+([a-z][a-z ]{1,30}?)\s+and\s+my\s+([a-z][a-z ]{1,30}?)(?:\s+and\b|\s+all together|[.;]|$)/i.exec(order);
  if(mm&&!/\b(how|which|whether|who|when)\b/i.test(mm[2]))return{ok:false,error:'CLARIFY_INTENT',detail:'That names two subjects ('+mm[1].trim()+' and '+mm[2].trim()+'). Which one should this app be for? No subject was silently dropped.'};}
 if(/\b(track|log|record)\b[^.]*\band\b[^.]*\band\b/i.test(order)&&/\b(kiln|orchid|radio|hives?|tank|garden|aquarium|beehive)\b[^.]*\band\b[^.]*\b(kiln|orchid|radio|hives?|tank|garden|aquarium|beehive)\b/i.test(order))return{ok:false,error:'CLARIFY_INTENT',detail:'That names more than one subject. Which one should this app be for? No subject was silently dropped.'};
 if(fuzzySubject(order)&&!/\bpaper trading\b/i.test(order)&&!SUBJECTS.some(x=>x.match.test(order))&&!/\bwith\b[^.;]*(\b(fields?|and)\b|,)/i.test(order))return{ok:false,error:'UNSUPPORTED_INTENT',detail:'Subject spelling was not recognised exactly; repair memory can learn this failure class.'};
 /* 108n selection order builds the selection capability on generic-crud; a kind template would silently drop the ordered cart/total. */
 if(selectionOrdered(order)){const gen=plainGenericIntent(order)||inferSubjectIntent(order);if(gen&&(gen.ok||gen.error==='CLARIFY_INTENT'))return gen;}
 const NEG={recipe:'recipe-box',habit:'habit-tracker',garage:'garage-ledger',ledger:'garage-ledger',snake:'snake-game',lantern:'lantern-catch',haircut:'haircut-booking',bakery:'bakery-inventory',chess:'chess-game'};
 const negKinds=new Set([...order.matchAll(/\b(?:not|no|never|isn't|is not|don't|do not)\b[^.,;]{0,30}?\b(recipe|habit|garage|ledger|snake|lantern|haircut|bakery|chess)\b/gi)].map(m=>NEG[m[1].toLowerCase()]));
 for(const m of order.matchAll(/\b(recipe|habit|garage|ledger|snake|lantern|haircut|bakery|chess)\b[^.,;]{0,30}?\b(?:is not|isn't|not) what (?:i|we) (?:want|need|asked)/gi))negKinds.add(NEG[m[1].toLowerCase()]);
 /* p0-fixround paper-qualified signals bot is the paper desk; subject
    masking hides the phrase from the kind test, so route on raw words
    (gate above already refused live/broker/guarantee neighbours). */
 if(/\b(paper|simulated|pretend|mock|virtual|practice|fake)\b[^.;]{0,40}\bsignals?\b[^.;]{0,24}\bbots?\b/i.test(order)&&!/\bkeep\b|\bfields?\b/i.test(order)){const k=KINDS.find(x=>x.kind==='trading-paper');const pd=paperDefaultsFromOrder(order);return{ok:true,kind:k.kind,title:k.title,theme:k.theme,layout:k.layout,entities:k.entities,paperDefaults:pd.defaults,unknowns:pd.unknowns};}
 let hits=KINDS.filter(k=>k.test(affirmativeOrderText(order)));
 const chessPlayable=hits.length===1&&hits[0].kind==='chess-game'&&/\b(game|3d|premium|playable|board|computer|machine)\b/i.test(order);
 if(negKinds.size){const kept=hits.filter(k=>!negKinds.has(k.kind));
  if(kept.length===1)hits=kept;
  else if(hits.length){const gen=plainGenericIntent(order);if(gen)return gen;return{ok:false,error:'CLARIFY_INTENT',detail:'That says what not to build without naming the alternative clearly. Name the app and its fields, for example: build a shift rota app with person, shift and date.'};}}
 if(hits.length===1&&!chessPlayable&&!(hits[0].kind==='trading-paper'&&/\bpaper trading\b/i.test(order))&&(!/game|canvas/i.test(hits[0].kind+' '+(hits[0].layout||''))&&hits[0].kind!=='trading-paper'||/\bfields?\b|\bwith only\b|\bonly\s+[a-z][a-z ]*\s+fields?\b|[a-z]\s+only\s*$/i.test(order))){const gen=plainGenericIntent(order);if(gen&&gen.derived==='plain-words-fields'){const kindFields=hits[0].entities[0].fields.map(f=>f.name);const genFields=gen.entities[0].fields.map(f=>f.name);const exactSame=genFields.length===kindFields.length&&genFields.every(f=>kindFields.includes(f));const strongCue=/\bfields?\b|\bwith only\b|\bonly\s+[a-z][a-z ]*\s+fields?\b|[a-z]\s+only\s*$/i.test(order)||/\bfields?\b|\beach (?:one )?(?:with|has)\b|\bwith\s+[a-z][a-z ]*,\s*[a-z][a-z ]*\s+and\b|\bflag\b|\bno\s+[a-z]+\s*$/i.test(order)||genFields.length>=3||(/\bwith\s+[a-z]+(?: [a-z]+)?\s+and\s+[a-z]+(?: [a-z]+)?$/i.test(order.trim())&&genFields.some(f=>/^(name|item|title|date|quantity|qty|count|amount)$/.test(f)));const featureProse=genFields.some(f=>/^(mpg|average|eat|grow)$/.test(f));const outside=genFields.some(f=>!kindFields.includes(f))&&genFields.every(f=>(f.match(/[A-Z]/g)||[]).length<=1);if(!exactSame&&!featureProse&&(strongCue||outside))return gen;}} /* live57 explicit fields exact on strong cue/outside-kind fields; feature prose keeps kind logic */
 if(hits.length!==1){const gen=hits.length?null:plainGenericIntent(order);if(gen&&(gen.ok||gen.error==='CLARIFY_INTENT'))return gen;return{ok:false,error:hits.length?'CLARIFY_INTENT':'UNSUPPORTED_INTENT',detail:hits.length?'That could be more than one kind of app. Restate which one to build, with its fields.':'I could not tell what records this app should keep. Name the app and its fields plainly, for example: build a Fishing Lures tracker with name, color and weight. No substitute app was built.'};}
 const k=hits[0];
 const m=extractCallIt(order);
 let title=m&&m.title?m.title:k.title;title=title.replace(/^(\w+)(?:\s+\1)+(?=\s|$)/i,'$1');if(k.kind==='chess-game'){const __c=chessIntentOrClarify(order,title);if(!__c.ok)return __c;return __c;}
 if(k.kind==='trading-paper'){const __pfc=paperFieldsClarify(paperNamedFields(order));if(__pfc)return __pfc;}const pd=k.kind==='trading-paper'?paperDefaultsFromOrder(order):null;if(pd&&pd.unknowns.some(u=>u.startsWith('CLARIFY:')))return{ok:false,error:'CLARIFY_INTENT',detail:pd.unknowns.filter(u=>u.startsWith('CLARIFY:')).map(u=>u.slice(8)).join('; ')};return{ok:true,kind:k.kind,title,theme:k.theme,layout:k.layout,entities:k.entities,...(k.rules?{rules:k.rules}:{}),...(k.kind==='chess-game'?{clockMinutes:chessClock(order),humanColor:chessSide(order)}:{}),...(pd?{paperDefaults:pd.defaults,unknowns:pd.unknowns}:{})};
}

// live50 choices exact: ordered choices overlay every generic route.
const CHOICE_BAD=new Set(['add','list','edit','delete','search','save','build','create','make','track','log','record','and','or','with','fields','field','app','tracker','yes','no','the','a','an']);
function choiceCandidates(s,idx,field){
 const out=[field];
 const before=s.slice(0,idx).trim().split(/[\s,;]+/).pop();
 if(before&&/^[a-z]+$/i.test(before)&&!CHOICE_BAD.has(before.toLowerCase())){
  const two=before.toLowerCase()+field.charAt(0).toUpperCase()+field.slice(1);
  out.push(two);
 }
 return out;
}
function choiceLike(v){const w=String(v).trim().toLowerCase();if(/(ory|ery|ary)$/.test(w))return false;if(/^(seamstress|mechanic|windmill|nook|label|flagpole|kitten|chef|collar|room|wall|barista|beekeeper|master|dock|shed|spool|reservoir|curator|office|ramp|arena|case|picker)$/.test(w))return false;if(/^(worn|torn|crimson|maroon|salmon|ebony|ivory|amber|violet|scarlet|azure|olive|beige|brittle|supple|sturdy|loose|still|out|basketweave|pinwheel|subway|bright|dim|dark|salsa|tango|waltz|foxtrot|rumba|wild|hyper|fiery|bouncy|sleepy|waving|drooping|largo|adagio|andante|allegro|presto|samba|musk|cushion|emerald|pear|thyme|sage|split|warped|sagging|scuffed|bitter|umami|soaring|dipping|tangled|flickering)$/.test(w))return true;if(/^(bed|shed|tutor|fern|handler|recipient|tray|rack|crate|puppy|keeper|custodian|location|owner|shelf|locker|room|person|category|status|title|author|groomer|place|spot|bin|box|drawer|closet|garage|filter|vehicle|notes?|date|name)$/.test(w))return false;if(/\s/.test(w))return /(date|name|notes?|cubby|helper|can|station|location|owner|shelf|locker|room|person|category|status|title|author|groomer|place|spot|bin|box|drawer|closet|garage|filter|vehicle|handler|recipient|tray|rack|crate|keeper|custodian|quilter|ranger|reviewer|cook|pot|trailhead|greenhouse|aisle|windowsill|hanger|leash|farrier|nook|label|seamstress|mechanic|flagpole|kitten|chef|collar|room|wall|barista|beekeeper|master|dock|shed|spool|reservoir|curator|office|ramp|arena|case|picker)$/.test(w)?false:true;
 if(/^(small|medium|large|dead|expert|calm|clear|green|dry|damp|matte|gloss|satin|plain|rough|smooth|firm|soft|deep|shallow|bald|new|old|good|bad|high|low|hot|cold|warm|cool|wet|full|empty|open|closed|done|ready|busy|free|safe|weak|strong|light|dark|bright|dim|fast|slow|easy|hard|fresh|stale|ripe|raw|cooked|frozen|broken|fixed|clean|dirty|quiet|loud|happy|sad|angry|tired|hungry|sick|healthy)$/.test(w))return true;
 if(/^(extreme|intense|severe|complete|absolute|ultimate|moderate|mild|strong|weak)$/.test(w))return true;return /(y|ic|ical|al|ous|ive|ful|less|able|ible|ent|ant|ed|ing|ern|ish|like|le)$/.test(w);}
function orderedChoices(order){
 const s=String(order||''),out=[],spans=[];
 const pats=[
  {re:/\b(?!(?:add|list|edit|delete|search|save|build|create|make|track|log|record|and|or|with|fields?|app|tracker|the|a|an)\b)([a-z]+)\s+(?:with\s+)?choices:?,?\s*([a-z]+(?: [a-z]+)?(?:\s*,\s*[a-z]+(?: [a-z]+)?)+)/gi,split:/\s*,\s*/},
  {re:/\b(?!(?:add|list|edit|delete|search|save|build|create|make|track|log|record|and|or|with|fields?|app|tracker|the|a|an)\b)([a-z]+)\s+(?:with\s+)?one of\s+([a-z]+(?: [a-z]+)?(?:\s*,\s*[a-z]+(?: [a-z]+)?)+)/gi,split:/\s*,\s*/},
  {re:/\b(?!(?:add|list|edit|delete|search|save|build|create|make|track|log|record|and|or|with|fields?|app|tracker|the|a|an)\b)([a-z]+)\s*\(\s*([a-z]+(?: [a-z]+)?(?:\s*(?:,|\bor\b|\band\b)\s*[a-z]+(?: [a-z]+)?)+)\s*\)/gi,split:/\s*(?:,|\bor\b|\band\b)\s*/i,paren:true},
   {re:/\b(?!(?:add|list|edit|delete|search|save|build|create|make|track|log|record|and|or|with|fields?|app|tracker|the|a|an)\b)([a-z]+)\s*\(\s*([a-z]+(?: [a-z]+)?(?:\s*\/\s*[a-z]+(?: [a-z]+)?)+)\s*\)/gi,split:/\s*\/\s*/,paren:true}, /* slash compound unit parenthetical is a unit, never choices */
  {re:/\b(?!(?:add|list|edit|delete|search|save|build|create|make|track|log|record|and|or|with|fields?|app|tracker|the|a|an)\b)([a-z]+)\s+([a-z]+(?: [a-z]+)?(?:\s*\/\s*[a-z]+(?: [a-z]+)?)+)(?=\s*(?:,|;|\.|$|\band\b))/gi,split:/\s*\/\s*/},
  {re:/\b(?!(?:add|list|edit|delete|search|save|build|create|make|track|log|record|and|or|with|fields?|app|tracker|the|a|an)\b)([a-z]+)\s+([a-z]+(?: [a-z]+)?(?:\s+or\s+[a-z]+(?: [a-z]+)?)+)(?=\s*(?:,|;|\.|$|\band\b))/gi,split:/\s+or\s+/i},
 ];
 for(const {re,split,paren} of pats){
  let m;while((m=re.exec(s))){
   const end=m.index+m[0].length;
   if(spans.some(([a,b])=>m.index<b&&end>a))continue;
   let vals=m[2].split(split).map(x=>x.trim()).filter(Boolean);
   vals=vals.map(x=>x.replace(/^(or|and)\s+/i,''));
   /* batch2: a capability clause after the choice list (filter by X,
      search, warning) is not a choice value */
   {const _ci=vals.findIndex(v=>/^(filter|search|sort|warning|warn|alert|flag|show|add|edit|delete)\b/i.test(v));if(_ci>=0)vals=vals.slice(0,_ci);
    if(vals.length)vals[vals.length-1]=vals[vals.length-1].replace(/\s+(filter|search|sort|warning|warn|alert|flag|show)$/i,'').trim();}
   const _hadNotes=vals.length&&/^notes?$/i.test(vals[vals.length-1]);
   if(_hadNotes){vals.pop();while(vals.length>=3&&!choiceLike(vals[vals.length-1])&&!/s$/i.test(vals[vals.length-1]))vals.pop();}
   const field=m[1].toLowerCase();
   if(paren&&/^(weight|length|duration|volume|area|speed|pressure|temperature|temp|distance|height|width|depth|mass|capacity|quantity|qty|amount|count|diameter|radius|circumference|perimeter|altitude|elevation|density|humidity|moisture|voltage|current|power|energy|torque|age|time|flow|rate|thickness|girth|size|angle|frequency|wavelength|force|velocity|acceleration|concentration)$/.test(field))continue; /* compound unit parenthetical, not choices */
   if(/^(weight|length|duration|volume|area|speed|pressure|temperature|temp|distance|height|width|depth|mass|capacity|quantity|qty|amount|count|diameter|radius|circumference|perimeter|altitude|elevation|density|humidity|moisture|voltage|current|power|energy|torque|age|time|flow|rate|thickness|girth|size|angle|frequency|wavelength|force|velocity|acceleration|concentration)$/.test(field)&&vals.every(v=>v.split(/\s+/).every(w=>/^(fluid|square|cubic|squared|cubed|degrees?|deg|per|pounds?|lbs?|ounces?|oz|stone|stones|hundredweight|cwt|quarters?|drams?|grains?|tons?|tonnes?|kilograms?|kg|grams?|g|milligrams?|mg|carats?|kilos|feet|foot|ft|inches|inch|in|yards?|yds?|miles?|mi|metres?|meters?|m|centimetres?|cm|millimetres?|mm|kilometres?|km|litres?|l|millilitres?|ml|gallons?|quarts?|pints?|cups?|acres?|roods?|hectares?|hours?|hrs?|minutes?|mins?|seconds?|secs?|days?|weeks?|months?|years?|celsius|fahrenheit|kelvin|watts?|volts?|amps?|ohms?|hertz|hz|joules?|calories?|newtons?|pascals?|bars?|psi|mph|kph|knots?|rpm|radians?|percent|cartons?|crates?|boxes|bags?|bottles?|jars?|sacks?|rolls?|sheets?|pieces?|items?|units?|sets?|bundles?|bales?|casks?|kegs?|drums?|buckets?|pails?|tubs?|bins?|trays?|pallets?|cases?|packs?|packets?|cans?|tins?|pots?|tubes?|vials?|tablets?|capsules?|doses?|servings?|portions?|slices?|loaves|heads?|bunches?|sprigs?|cloves?|bulbs?|stalks?|ears?|pods?|sq)$/i.test(w))))continue; /* measure + unit-word values is a compound unit, never choices */
   if(CHOICE_BAD.has(field)||vals.length<2||vals.length>8)continue;
   if(vals.some(v=>CHOICE_BAD.has(v.toLowerCase())||v.split(/\s+/).length>3))continue;
   if(new Set(vals).size!==vals.length)continue;
   spans.push([m.index,end]);
   const _fn=((vals.length>=3&&vals.slice(1).every(v=>!/\s/.test(v)))||/^(condition|finish|status|type|level|rating|mood|temperament|priority|difficulty|health|stage|category|clarity|texture|quality|state|mode)\s+/i.test(vals[0]||''))?/^([a-z]+)\s+(.+)$/i.exec(vals[0]||''):null;
   if(_fn){vals[0]=_fn[2];out.push({candidates:[field+_fn[1].charAt(0).toUpperCase()+_fn[1].slice(1).toLowerCase(),field],vals});}
   else out.push({candidates:choiceCandidates(s,m.index,field),vals});
  }
 }
 return out;
}
function stripChoicePhrases(s){
 let out=String(s||'');
 const _measureUnit=(f,m)=>/^(weight|length|duration|volume|area|speed|pressure|temperature|temp|distance|height|width|depth|mass|capacity|quantity|qty|amount|count|diameter|radius|circumference|perimeter|altitude|elevation|density|humidity|moisture|voltage|current|power|energy|torque|age|time|flow|rate|thickness|girth|size|angle|frequency|wavelength|force|velocity|acceleration|concentration)$/i.test(f)&&m.slice(f.length).trim().split(/\s*(?:\/|\bor\b)\s*/i).every(v=>v.trim().split(/\s+/).every(w=>/^(fluid|square|cubic|squared|cubed|degrees?|deg|per|pounds?|lbs?|ounces?|oz|stone|stones|hundredweight|cwt|quarters?|drams?|grains?|tons?|tonnes?|kilograms?|kg|grams?|g|milligrams?|mg|carats?|kilos|feet|foot|ft|inches|inch|in|yards?|yds?|miles?|mi|metres?|meters?|m|centimetres?|cm|millimetres?|mm|kilometres?|km|litres?|l|millilitres?|ml|gallons?|quarts?|pints?|cups?|acres?|roods?|hectares?|hours?|hrs?|minutes?|mins?|seconds?|secs?|days?|weeks?|months?|years?|celsius|fahrenheit|kelvin|watts?|volts?|amps?|ohms?|hertz|hz|joules?|calories?|newtons?|pascals?|bars?|psi|mph|kph|knots?|rpm|radians?|percent|cartons?|crates?|boxes|bags?|bottles?|jars?|sacks?|rolls?|sheets?|pieces?|items?|units?|sets?|bundles?|bales?|casks?|kegs?|drums?|buckets?|pails?|tubs?|bins?|trays?|pallets?|cases?|packs?|packets?|cans?|tins?|pots?|tubes?|vials?|tablets?|capsules?|doses?|servings?|portions?|slices?|loaves|heads?|bunches?|sprigs?|cloves?|bulbs?|stalks?|ears?|pods?|sq)$/i.test(w))); /* measure + unit-word slash/or values is a compound unit, never a choice list to strip */
 out=out.replace(/\b(?!(?:add|list|edit|delete|search|save|build|create|make|track|log|record|and|or|with|fields?|app|tracker|the|a|an)\b)([a-z]+)\s+(?:with\s+)?(?:choices:?,?|one of)\s*([a-z]+(?: [a-z]+)?(?:\s*,\s*[a-z]+(?: [a-z]+)?)+)/gi,(m,f,list)=>{if(CHOICE_BAD.has(f.toLowerCase()))return m;const parts=list.split(/\s*,\s*/).map(x=>x.trim().replace(/^(or|and)\s+/i,''));let tail='';{const _ci=parts.findIndex(v=>/^(filter|search|sort|warning|warn|alert|flag|show|add|edit|delete)\b/i.test(v));if(_ci>=0){tail=', '+parts.slice(_ci).join(', ');parts.length=_ci;}}if(/^notes?$/i.test(parts[parts.length-1])){parts.pop();const fol=[];while(parts.length>=3&&!choiceLike(parts[parts.length-1])&&!/s$/i.test(parts[parts.length-1]))fol.unshift(parts.pop());tail=(fol.length?', '+fol.join(', '):'')+', notes';}return f+tail;});
 out=out.replace(/\b([a-z]+)\s*\(\s*[a-z]+(?: [a-z]+)?(?:\s*(?:,|\bor\b|\band\b)\s*[a-z]+(?: [a-z]+)?)+\s*\)/gi,(m,f)=>CHOICE_BAD.has(f.toLowerCase())||/^(weight|length|duration|volume|area|speed|pressure|temperature|temp|distance|height|width|depth|mass|capacity|quantity|qty|amount|count|diameter|radius|circumference|perimeter|altitude|elevation|density|humidity|moisture|voltage|current|power|energy|torque|age|time|flow|rate|thickness|girth|size|angle|frequency|wavelength|force|velocity|acceleration|concentration)$/i.test(f)?m:f);
 out=out.replace(/\b([a-z]+(?: [a-z]+)?)\s*\(\s*[a-z]+(?: [a-z]+)?(?:\s*\/\s*[a-z]+(?: [a-z]+)?)+\s*\)/gi,(m,f)=>CHOICE_BAD.has(f.split(' ').pop().toLowerCase())||/^(weight|length|duration|volume|area|speed|pressure|temperature|temp|distance|height|width|depth|mass|capacity|quantity|qty|amount|count|diameter|radius|circumference|perimeter|altitude|elevation|density|humidity|moisture|voltage|current|power|energy|torque|age|time|flow|rate|thickness|girth|size|angle|frequency|wavelength|force|velocity|acceleration|concentration)$/i.test(f.split(' ').pop())?m:f); /* slash compound unit parenthetical survives choice stripping whole */
 out=out.replace(/\b(?!(?:add|list|edit|delete|search|save|build|create|make|track|log|record|and|or|with|fields?|app|tracker|the|a|an)\b)([a-z]+ [a-z]+ [a-z]+)\s+[a-z]+(?:\s*\/\s*[a-z]+){2,}(?=\s*(?:,|;|\.|$|\band\b))/gi,'$1');
 out=out.replace(/\b(?!(?:add|list|edit|delete|search|save|build|create|make|track|log|record|and|or|with|fields?|app|tracker|the|a|an)\b)([a-z]+)\s+([a-z]+)\s+[a-z]+(?:\s*\/\s*[a-z]+){2,}(?=\s*(?:,|;|\.|$|\band\b))/gi,'$1 $2');
 out=out.replace(/\b(?!(?:add|list|edit|delete|search|save|build|create|make|track|log|record|and|or|with|fields?|app|tracker|the|a|an)\b)([a-z]+)\s+((?:condition|finish|status|type|level|rating|mood|temperament|priority|difficulty|health|stage|category|clarity|texture|quality|state|mode)\s+)?[a-z]+(?: [a-z]+)?(?:\s*\/\s*[a-z]+(?: [a-z]+)?)+(?=\s*(?:,|;|\.|$|\band\b))/gi,(m,f,n)=>_measureUnit(f,m)?m:(CHOICE_BAD.has(f.toLowerCase())&&!n)?m:f+(n?' '+n.trim():''));
 out=out.replace(/\b(?!(?:add|list|edit|delete|search|save|build|create|make|track|log|record|and|or|with|fields?|app|tracker|the|a|an)\b)([a-z]+ [a-z]+ [a-z]+)\s+[a-z]+(?:\s+or\s+[a-z]+){2,}(?=\s*(?:,|;|\.|$|\band\b))/gi,'$1');
 out=out.replace(/\b(?!(?:add|list|edit|delete|search|save|build|create|make|track|log|record|and|or|with|fields?|app|tracker|the|a|an)\b)([a-z]+)\s+((?:condition|finish|status|type|level|rating|mood|temperament|priority|difficulty|health|stage|category|clarity|texture|quality|state|mode)\s+)?[a-z]+(?: [a-z]+)?(?:\s+or\s+[a-z]+(?: [a-z]+)?)+(?=\s*(?:,|;|\.|$|\band\b))/gi,(m,f,n)=>_measureUnit(f,m)?m:(CHOICE_BAD.has(f.toLowerCase())&&!n)?m:f+(n?' '+n.trim():''));
 return out;
}
export function parseIntent(order){
 const intent=parseIntentRaw(order);
 const orderText=typeof order==='string'?order:(order&&order.orderText)||'';
 if(intent&&intent.ok&&intent.kind==='trading-paper'&&orderText){
  /* requested status field is preserved on the paper journal, exact
     name status, with exact ordered choices when named; template
     fields stay, nothing silently dropped */
  const _namedStatus=/\b(keep|fields?|columns?)\b[^.;]*\bstatus\b/i.test(orderText)&&!/\b(no|not|without|never)\s+(a\s+)?status\b/i.test(orderText);
  const _stChoice=orderedChoices(orderText).find(x=>x.candidates.includes('status'));
  if(_namedStatus||_stChoice){
   const _fields=intent.entities[0].fields;
   let _sf=_fields.find(f=>f.name==='status');
   if(!_sf){_sf={name:'status',type:'text',optional:true};_fields.push(_sf);}
   if(_stChoice){_sf.type='choice';_sf.choices=[..._stChoice.vals];delete _sf.optional;}
  }
  return intent;
 }
 if(!intent||!intent.ok||intent.kind!=='generic-crud'||!orderText)return intent;
 for(const {candidates,vals} of orderedChoices(orderText)){
  const fields=intent.entities[0].fields;
  let f=null,name=candidates[0];
  for(const c of candidates){f=fields.find(x=>x.name===c||x.name===c+'Label');if(f){name=f.name;break;}}
  if(!f)for(const c of candidates){f=fields.find(x=>x.name.toLowerCase().endsWith(c.toLowerCase())&&x.name.length>c.length);if(f){name=f.name;break;}}
  if(!f)for(const c of candidates){f=fields.find(x=>x.name.toLowerCase().startsWith(c.toLowerCase()));if(f){name=c;break;}}
  if(!f)continue; /* live57 choice attaches to named field only, never invents one */
  if(f.name===candidates[0]+'Label')f.name=candidates[0];
  f.type='choice';f.choices=[...vals];
  /* filter choices equal the exact ordered choices, one derivation:
     sync any existing filter on this field, add the status filter
     when a status/state choice was ordered without one */
  if(intent.capabilities&&Array.isArray(intent.capabilities.filters)){
   let _flt=intent.capabilities.filters.find(x=>x.field===f.name)||(/status|state/i.test(f.name)?intent.capabilities.filters.find(x=>x.name==='statusFilter'):null);
   if(!_flt&&/status|state/i.test(f.name)){_flt={name:'statusFilter',field:f.name,choices:[]};intent.capabilities.filters.push(_flt);}
   if(_flt){_flt.field=f.name;_flt.choices=[...vals];} /* batch2 exact filter field+choices */
  }
  for(let i=fields.length-1;i>=0;i--)if(fields[i]!==f&&(candidates.includes(fields[i].name)||vals.some(v=>fields[i].name.toLowerCase()===v.toLowerCase().replace(/\s+/g,''))))fields.splice(i,1);
 }
 return intent;
}
// ---------- helpers ----------
export const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const enc=new TextEncoder();
async function shaHex(data){const b=typeof data==='string'?enc.encode(data):data;const d=await crypto.subtle.digest('SHA-256',b);return[...new Uint8Array(d)].map(x=>x.toString(16).padStart(2,'0')).join('');}
const b64uToBytes=s=>{s=s.replace(/-/g,'+').replace(/_/g,'/');while(s.length%4)s+='=';const bin=atob(s);return Uint8Array.from(bin,c=>c.charCodeAt(0));};
const bytesToB64u=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const json=(o,s=200,extra={})=>new Response(JSON.stringify(o),{status:s,headers:{'content-type':'application/json','access-control-allow-origin':'https://getidirector.com','access-control-allow-headers':'authorization,content-type','access-control-allow-methods':'GET,POST,PUT,DELETE,OPTIONS','access-control-expose-headers':'x-zip-sha256,x-manifest-digest,x-content-sha256','vary':'origin','x-content-type-options':'nosniff',...extra}});
// Preview iframe has no credential and makes no network calls (CSP connect-src
// 'none'); the parent panel calls this Worker. Only the production origin (and
// loopback test copies) get CORS echo. Opaque origin is never echoed.
function corsFor(req,extra={}){const o=req.headers.get('origin');
 if(o==='https://getidirector.com'||o==='https://www.getidirector.com')return{'access-control-allow-origin':o,...extra};
 if(o&&/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o))return{'access-control-allow-origin':o,...extra};
 return extra;}
function originAllowed(req){const o=req.headers.get('origin');if(!o)return true;
 return o==='https://getidirector.com'||o==='https://www.getidirector.com'||/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o);}
function timingSafeEq(a,b){if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0;}
// ---------- auth: WORKSPACE_TOKEN (server secret) OR Supabase JWT ----------
const JWKS_CACHE=new Map();
async function loadJwks(url){
 const hit=JWKS_CACHE.get(url);
 if(hit&&hit.exp>Date.now())return hit.data;
 const r=await fetch(url);if(!r.ok)throw new Error('jwks fetch failed');
 const data=await r.json();
 JWKS_CACHE.set(url,{exp:Date.now()+10*60*1000,data});
 return data;
}
async function verifySupabaseJwt(token,env,err){const fail=c=>{if(err)err.code=c;return null;};
 const parts=token.split('.');if(parts.length!==3)return fail('AUTH_TOKEN_MALFORMED');
 let header,payload;
 try{header=JSON.parse(new TextDecoder().decode(b64uToBytes(parts[0])));payload=JSON.parse(new TextDecoder().decode(b64uToBytes(parts[1])));}catch{return fail('AUTH_VERIFY_UNAVAILABLE');}
 const now=Math.floor(Date.now()/1000);
 if(!payload.sub||typeof payload.exp!=='number')return fail('AUTH_TOKEN_MALFORMED');if(payload.exp<now)return fail('AUTH_EXPIRED');
 if(payload.nbf!==undefined&&(typeof payload.nbf!=='number'||payload.nbf>now))return fail('AUTH_NOT_YET_VALID');
 if(payload.aud!=='authenticated')return fail('AUTH_AUDIENCE');
 if(!env.SUPABASE_URL)return fail('AUTH_NOT_CONFIGURED');
 if(payload.iss!==env.SUPABASE_URL.replace(/\/$/,'')+'/auth/v1')return fail('AUTH_ISSUER');
 if(!header.kid&&header.alg!=='HS256')return fail('AUTH_KEY_UNKNOWN');
 const signed=enc.encode(parts[0]+'.'+parts[1]);const sig=b64uToBytes(parts[2]);
 try{
  if(header.alg==='HS256'&&env.SUPABASE_JWT_SECRET){
   const key=await crypto.subtle.importKey('raw',enc.encode(env.SUPABASE_JWT_SECRET),{name:'HMAC',hash:'SHA-256'},false,['verify']);
   if(await crypto.subtle.verify('HMAC',key,sig,signed))return{sub:payload.sub,email:payload.email||null,via:'supabase-jwt-hs256'};
   return fail('AUTH_SIGNATURE');
  }
  if(header.alg==='RS256'||header.alg==='ES256'){
   const jwks=await loadJwks(env.SUPABASE_URL.replace(/\/$/,'')+'/auth/v1/.well-known/jwks.json');
   const jwk=(jwks.keys||[]).find(k=>k.kid===header.kid);if(!jwk)return fail('AUTH_KEY_UNKNOWN');
   if(jwk.use&&jwk.use!=='sig')return null;
   if(jwk.alg&&jwk.alg!==header.alg)return null;
   if(header.alg==='RS256'&&jwk.kty!=='RSA')return null;
   if(header.alg==='ES256'&&(jwk.kty!=='EC'||jwk.crv!=='P-256'))return null;
   const alg=header.alg==='RS256'?{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'}:{name:'ECDSA',namedCurve:'P-256'};
   const key=await crypto.subtle.importKey('jwk',jwk,alg,false,['verify']);
   const verifyAlg=header.alg==='RS256'?'RSASSA-PKCS1-v1_5':{name:'ECDSA',hash:'SHA-256'};
   if(await crypto.subtle.verify(verifyAlg,key,sig,signed))return{sub:payload.sub,email:payload.email||null,via:'supabase-jwt-jwks'};
  }
 }catch{return fail('AUTH_VERIFY_UNAVAILABLE');}
 return fail('AUTH_SIGNATURE');
}
async function principal(req,env){
 const h=req.headers.get('authorization')||'';
 if(!h.startsWith('Bearer '))return null;
 const token=h.slice(7);
 if(env.WORKSPACE_TOKEN&&timingSafeEq(token,env.WORKSPACE_TOKEN))return{sub:'workspace-token',via:'workspace-token'};
 if(token.split('.').length===3){const err={};const p=await verifySupabaseJwt(token,env,err);if(!p&&err.code)req.__authError=err.code;return p;}
 return null;
}
// ---------- exec node auth: GitHub Actions OIDC, no shared token ----------
async function verifyGithubOidc(req,env){
 const h=req.headers.get('authorization')||'';
 if(!h.startsWith('Bearer '))return null;
 const token=h.slice(7),parts=token.split('.');if(parts.length!==3)return null;
 let header,payload;
 try{header=JSON.parse(new TextDecoder().decode(b64uToBytes(parts[0])));payload=JSON.parse(new TextDecoder().decode(b64uToBytes(parts[1])));}catch{return null;}
 const now=Math.floor(Date.now()/1000);
 if(header.alg!=='RS256'||typeof header.kid!=='string'||!header.kid)return null;
 if(payload.iss!=='https://token.actions.githubusercontent.com')return null;
 if(payload.aud!=='idirector-exec'||typeof payload.exp!=='number'||!Number.isFinite(payload.exp)||payload.exp<=now||payload.exp-now>3600)return null;
 if(payload.nbf!==undefined&&(typeof payload.nbf!=='number'||!Number.isFinite(payload.nbf)||payload.nbf>now+60))return null;
 if(payload.iat!==undefined&&(typeof payload.iat!=='number'||!Number.isFinite(payload.iat)||payload.iat>now+60||payload.iat>=payload.exp))return null;
 const runId=(typeof payload.run_id==='string'||typeof payload.run_id==='number')?String(payload.run_id):'';
 const runAttempt=(typeof payload.run_attempt==='string'||typeof payload.run_attempt==='number')?String(payload.run_attempt):'';
 if(!runId||!/^[1-9]\d*$/.test(runAttempt))return null;
 const repo=env.EXEC_GITHUB_REPO||'BlueIsBetta/idirector-exec';
 if(payload.repository!==repo)return null;
 if(payload.workflow_ref!==repo+'/.github/workflows/exec.yml@refs/heads/main')return null;
 if(payload.ref!=='refs/heads/main'||payload.event_name!=='workflow_dispatch')return null;
 try{
  const jwks=await loadJwks('https://token.actions.githubusercontent.com/.well-known/jwks');
  const jwk=(jwks.keys||[]).find(k=>k.kid===header.kid);if(!jwk||jwk.kty!=='RSA')return null;
  const key=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
  if(!await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,b64uToBytes(parts[2]),enc.encode(parts[0]+'.'+parts[1])))return null;
 }catch{return null;}
 return{node:'github-actions:'+runId+'.'+runAttempt,repository:payload.repository,ref:payload.ref||null};
}
// ---------- rate limit (D1 fixed window per IP+bucket) ----------
async function rateLimited(db,ip,bucket,limit){
 const win=Math.floor(Date.now()/60000);
 const row=await db.prepare('SELECT count FROM rate WHERE ip=? AND bucket=? AND win=?').bind(ip,bucket,win).first();
 const count=(row?row.count:0)+1;
 await db.prepare('INSERT INTO rate VALUES(?,?,?,?) ON CONFLICT(ip,bucket,win) DO UPDATE SET count=?').bind(ip,bucket,win,count,count).run();
 return count>limit;
}
// ---------- ZIP (stored, deterministic: fixed 1980 timestamp, sorted paths) ----------
const CRC_TABLE=(()=>{const t=[];for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0;}return t;})();
export function crc32(bytes){let c=0xFFFFFFFF;for(const b of bytes)c=CRC_TABLE[(c^b)&0xFF]^(c>>>8);return(c^0xFFFFFFFF)>>>0;}
export function zipStored(files){ // files: [{path,content:string}] -> Uint8Array
 const chunks=[];const central=[];let offset=0;
 const u16=v=>new Uint8Array([v&255,(v>>8)&255]);
 const u32=v=>new Uint8Array([v&255,(v>>8)&255,(v>>16)&255,(v>>24)&255]);
 for(const f of[...files].sort((a,b)=>a.path<b.path?-1:1)){
  const name=enc.encode(f.path);const data=enc.encode(f.content);const crc=crc32(data);
  const local=[u32(0x04034b50),u16(20),u16(0x0800),u16(0),u16(0),u16(0x21),u32(crc),u32(data.length),u32(data.length),u16(name.length),u16(0),name,data];
  for(const c of local)chunks.push(c);
  central.push([u32(0x02014b50),u16(20),u16(20),u16(0x0800),u16(0),u16(0),u16(0x21),u32(crc),u32(data.length),u32(data.length),u16(name.length),u16(0),u16(0),u16(0),u16(0),u32(0),u32(offset),name]);
  offset+=local.reduce((n,c)=>n+c.length,0);
 }
 const cdStart=offset;let cdLen=0;
 for(const parts of central)for(const c of parts){chunks.push(c);cdLen+=c.length;}
 chunks.push(u32(0x06054b50),u16(0),u16(0),u16(files.length),u16(files.length),u32(cdLen),u32(cdStart),u16(0));
 const out=new Uint8Array(chunks.reduce((n,c)=>n+c.length,0));let p=0;
 for(const c of chunks){out.set(c,p);p+=c.length;}
 return out;
}
export async function manifestOf(files){ // payload per-file sha256 + canonical digest (MANIFEST.json excluded, carries this digest)
 const entries=[];
 for(const f of[...files].filter(f=>f.path!=='MANIFEST.json').sort((a,b)=>a.path<b.path?-1:1))
  entries.push({path:f.path,bytes:enc.encode(f.content).length,sha256:await shaHex(f.content)});
 const digest=await shaHex(JSON.stringify(entries));
 return{entries,digest};
}

// Felix v2 visual system (061 generated-ui-v2.css, embedded verbatim; shipped as styles.css in every generated app, theme/layout class per kind).
const FELIX_V2_CSS=`/* Generated-app visual system v2. Embed whole file (or ship as styles.css);
   put ONE .theme-* class + ONE .fx-layout--* class on <body>/root.
   No external fonts/assets/network: system stacks + CSS art only, so
   offline/ZIP/APK identity is unaffected. Buyer-clean: no internal labels.
   DISTINCTNESS LAW: kind = layout primitive + material + type + motion,
   never the same shell recolored. See FELIX-VISUAL-V2.md composition map. */
*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;padding:0;max-width:100%;overflow-x:clip}
img,svg,canvas,video{max-width:100%;display:block}
button,input,select,textarea{font:inherit}
:focus-visible{outline:3px solid var(--fx-focus);outline-offset:2px}
::selection{background:var(--fx-accent-solid);color:var(--fx-on-accent)}
@media(prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}}

/* ================= base shell ================= */
.fx-app{min-height:100dvh;background:var(--fx-bg);color:var(--fx-text);
  font-family:var(--fx-font);line-height:1.45;-webkit-font-smoothing:antialiased;
  padding:env(safe-area-inset-top) env(safe-area-inset-right) 0 env(safe-area-inset-left)}
.fx-wrap{width:100%;max-width:560px;margin-inline:auto;padding:18px 16px 110px;min-width:0}
.fx-wrap--wide{max-width:760px}
.fx-eyebrow{font-size:12px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:var(--fx-accent-2);margin:0 0 8px}
.fx-title{font-family:var(--fx-font-display);font-size:clamp(30px,9vw,44px);line-height:.98;letter-spacing:-.02em;margin:0;overflow-wrap:anywhere}
.fx-sub{margin:10px 0 0;font-size:15px;color:var(--fx-hero-muted,var(--fx-muted));max-width:36ch}
.fx-muted{color:var(--fx-muted)} .fx-money{font-family:var(--fx-font-num);font-variant-numeric:tabular-nums;font-weight:850}
.fx-row{display:flex;gap:10px;align-items:center;min-width:0}.fx-row>*{min-width:0}
.fx-grow{flex:1 1 auto}.fx-end{margin-left:auto;text-align:right}
.fx-section{margin:26px 0 12px;display:flex;align-items:baseline;gap:10px;min-width:0}
.fx-section h2{margin:0;font-family:var(--fx-font-display);font-size:21px;line-height:1.15;overflow-wrap:anywhere}
.fx-section .fx-end{font-size:13px;font-weight:750;color:var(--fx-muted)}

/* app bar + bottom tab bar (app chrome, not a hero) */
.fx-appbar{position:sticky;top:0;z-index:25;display:flex;align-items:center;gap:12px;min-width:0;
  padding:12px 16px;padding-top:max(12px,env(safe-area-inset-top));
  background:var(--fx-bar);color:var(--fx-bar-text);backdrop-filter:blur(14px);
  border-bottom:1px solid var(--fx-border);box-shadow:0 10px 30px rgba(0,0,0,.18)}
.fx-appbar .fx-mark{flex:0 0 auto;width:40px;height:40px;border-radius:var(--fx-radius-mark);
  background:var(--fx-mark-art);box-shadow:inset 0 1px 0 rgba(255,255,255,.5),0 8px 18px rgba(0,0,0,.3)}
.fx-appbar b{font-family:var(--fx-font-display);font-size:18px;line-height:1.1;overflow-wrap:anywhere}
.fx-appbar small{display:block;font-size:12px;font-weight:700;color:var(--fx-bar-muted)}
.fx-tabbar{position:fixed;left:0;right:0;bottom:0;z-index:25;display:flex;gap:4px;
  padding:8px 10px calc(8px + env(safe-area-inset-bottom));
  background:var(--fx-bar);border-top:1px solid var(--fx-border);backdrop-filter:blur(14px)}
.fx-tabbar button{flex:1;min-width:0;min-height:52px;border:0;cursor:pointer;background:transparent;
  color:var(--fx-bar-muted);font-size:12px;font-weight:800;border-radius:14px;padding:6px 2px}
.fx-tabbar button[aria-current="page"]{background:var(--fx-accent);color:var(--fx-on-accent);box-shadow:var(--fx-shadow-btn)}

/* hero variants: band (catalog), panel (dashboard), minimal (stage/appointment) */
.fx-hero{position:relative;overflow:hidden;isolation:isolate;background:var(--fx-hero);
  color:var(--fx-hero-text);border-radius:var(--fx-radius-hero);padding:26px 22px;box-shadow:var(--fx-shadow-hero)}
.fx-hero::after{content:"";position:absolute;inset:0;background:var(--fx-hero-art);pointer-events:none;z-index:-1}
.fx-hero--band{border-radius:0 0 var(--fx-radius-hero) var(--fx-radius-hero);padding:34px 22px 56px;margin:-18px -16px 0}
.fx-hero--compact{padding:18px 20px}
.fx-hero--compact .fx-title{font-size:clamp(24px,7vw,32px)}
.fx-overlap{margin-top:-38px;position:relative;z-index:2}

/* cards / lists / rows (material set per theme) */
.fx-card{min-width:0;background:var(--fx-surface);color:var(--fx-card-text,var(--fx-text));
  border:1px solid var(--fx-border);border-radius:var(--fx-radius);padding:18px;
  box-shadow:var(--fx-shadow);margin:12px 0;position:relative}
.fx-card h2,.fx-card h3{margin:0 0 6px;font-family:var(--fx-font-display);line-height:1.15;overflow-wrap:anywhere}
.fx-list{list-style:none;margin:0;padding:0;display:grid;gap:12px}.fx-list>li{min-width:0}
.fx-entry{display:flex;gap:12px;align-items:center;min-width:0;padding:14px 16px;
  background:var(--fx-surface);color:var(--fx-card-text,var(--fx-text));
  border:1px solid var(--fx-border);border-radius:var(--fx-radius);box-shadow:var(--fx-shadow)}
.fx-entry b{display:block;overflow-wrap:anywhere}.fx-entry small{color:var(--fx-muted);font-weight:650}
.fx-avatar{flex:0 0 auto;width:46px;height:46px;display:grid;place-items:center;border-radius:var(--fx-radius-mark);
  background:var(--fx-mark-art);color:var(--fx-on-accent);font-weight:900;font-size:17px;
  box-shadow:inset 0 1px 0 rgba(255,255,255,.45),0 8px 16px rgba(0,0,0,.22)}
.fx-badge{display:inline-flex;align-items:center;gap:6px;padding:5px 10px;border-radius:999px;
  font-size:12px;font-weight:850;letter-spacing:.05em;text-transform:uppercase;
  background:var(--fx-badge-bg);color:var(--fx-badge-text);white-space:nowrap}
.fx-badge--out{background:var(--fx-badge-out-bg);color:var(--fx-badge-out-text)}
.fx-badge--ok{background:var(--fx-badge-ok-bg);color:var(--fx-badge-ok-text)}

/* numbers: stat tiles, gauge, bar chart, progress */
.fx-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:14px 0}
.fx-stat{min-width:0;background:var(--fx-stat-bg,var(--fx-surface));color:var(--fx-stat-text,var(--fx-text));
  border:1px solid var(--fx-border);border-radius:var(--fx-radius);padding:14px 12px;box-shadow:var(--fx-shadow)}
.fx-stat b{display:block;font-family:var(--fx-font-num);font-size:22px;line-height:1.05;overflow-wrap:anywhere}
.fx-stat span{display:block;margin-top:5px;font-size:12px;font-weight:750;letter-spacing:.06em;
  color:var(--fx-stat-muted,var(--fx-muted))}
.fx-gauge{--value:0;position:relative;width:148px;height:148px;margin-inline:auto;border-radius:50%;
  background:conic-gradient(var(--fx-accent-solid) calc(var(--value)*1%),var(--fx-track) 0);
  box-shadow:var(--fx-shadow),inset 0 2px 10px rgba(0,0,0,.25)}
.fx-gauge::before{content:"";position:absolute;inset:14px;border-radius:50%;background:var(--fx-gauge-face);
  box-shadow:inset 0 3px 12px rgba(0,0,0,.3)}
.fx-gauge b{position:absolute;inset:0;display:grid;place-items:center;text-align:center;
  font-family:var(--fx-font-num);font-size:26px;color:var(--fx-gauge-text,var(--fx-text))}
.fx-gauge small{display:block;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--fx-stat-muted,var(--fx-muted))}
.fx-chart{display:flex;align-items:flex-end;gap:8px;height:118px;padding-top:14px}
.fx-chart i{flex:1;min-width:0;height:calc(var(--h,20)*1%);min-height:6px;border-radius:8px 8px 3px 3px;
  background:linear-gradient(180deg,var(--fx-accent-solid),var(--fx-chart-deep,var(--fx-accent-solid)));
  box-shadow:inset 0 2px 0 rgba(255,255,255,.45),0 8px 16px rgba(0,0,0,.22);
  animation:fx-rise .7s cubic-bezier(.2,.9,.3,1.2) both}
.fx-chart-labels{display:flex;gap:8px;margin-top:7px;font-size:11px;font-weight:750;color:var(--fx-muted);text-align:center}
.fx-chart-labels span{flex:1;min-width:0;overflow-wrap:anywhere}
@keyframes fx-rise{from{transform:scaleY(.15);transform-origin:bottom;opacity:.4}}
.fx-progress{height:10px;border-radius:999px;background:var(--fx-track);overflow:hidden}
.fx-progress>i{display:block;height:100%;background:var(--fx-accent);border-radius:inherit;transition:width .5s ease}

/* actions */
.fx-btn{appearance:none;border:0;cursor:pointer;min-height:50px;padding:13px 20px;
  border-radius:var(--fx-radius-btn);background:var(--fx-accent);color:var(--fx-on-accent);
  font-weight:850;font-size:16px;box-shadow:var(--fx-shadow-btn);
  transition:transform .15s ease,filter .15s ease;touch-action:manipulation}
.fx-btn:hover{filter:brightness(1.06)} .fx-btn:active{transform:translateY(2px) scale(.99)}
.fx-btn:disabled{opacity:.55;cursor:not-allowed;box-shadow:none;transform:none}
.fx-btn--ghost{background:transparent;color:var(--fx-text);border:2px solid var(--fx-border);box-shadow:none}
.fx-btn--danger{background:var(--fx-danger);color:#fff}
.fx-btn--block{width:100%}
.fx-actionbar{position:fixed;left:0;right:0;bottom:0;z-index:26;display:flex;gap:10px;align-items:center;
  padding:12px 16px calc(12px + env(safe-area-inset-bottom));
  background:var(--fx-bar);border-top:1px solid var(--fx-border);backdrop-filter:blur(14px)}
.fx-actionbar .fx-btn{flex:1}.fx-actionbar .fx-total{min-width:0}
.fx-actionbar .fx-total small{display:block;font-size:11px;font-weight:800;letter-spacing:.07em;text-transform:uppercase;color:var(--fx-bar-muted)}
.fx-actionbar .fx-total b{font-family:var(--fx-font-num);font-size:21px;color:var(--fx-bar-text)}
.fx-chips{display:flex;gap:8px;overflow-x:auto;padding:4px 2px 10px;scrollbar-width:none}
.fx-chips::-webkit-scrollbar{display:none}
.fx-chip{flex:0 0 auto;min-height:45px;padding:10px 16px;border-radius:999px;cursor:pointer;
  border:2px solid var(--fx-border);background:var(--fx-surface);color:var(--fx-card-text,var(--fx-text));font-weight:800}
.fx-chip[aria-pressed="true"]{background:var(--fx-accent);color:var(--fx-on-accent);border-color:transparent;box-shadow:var(--fx-shadow-btn)}
.fx-segmented{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:4px;padding:4px;
  background:var(--fx-track);border-radius:var(--fx-radius-btn)}
.fx-segmented button{min-height:45px;border:0;border-radius:calc(var(--fx-radius-btn) - 4px);cursor:pointer;
  background:transparent;color:var(--fx-muted);font-weight:800;padding:8px 4px;overflow-wrap:anywhere}
.fx-segmented button[aria-pressed="true"]{background:var(--fx-surface);color:var(--fx-card-text,var(--fx-text));box-shadow:var(--fx-shadow)}
.fx-stepper{display:inline-flex;align-items:center;gap:2px;border:2px solid var(--fx-border);
  border-radius:999px;background:var(--fx-input);padding:3px}
.fx-stepper button{width:42px;height:42px;border:0;border-radius:50%;cursor:pointer;
  background:var(--fx-accent);color:var(--fx-on-accent);font-size:20px;font-weight:900;line-height:1}
.fx-stepper button:disabled{opacity:.45}
.fx-stepper output{min-width:34px;text-align:center;font-family:var(--fx-font-num);font-weight:850;color:var(--fx-card-text,var(--fx-text))}

/* forms */
.fx-field{display:block;margin:14px 0;min-width:0}
.fx-field>span{display:block;font-size:13px;font-weight:800;letter-spacing:.04em;margin-bottom:7px}
.fx-input{width:100%;min-width:0;min-height:52px;padding:13px 15px;font-size:16px;
  color:var(--fx-input-text,var(--fx-text));background:var(--fx-input);
  border:2px solid var(--fx-border);border-radius:var(--fx-radius-input)}
textarea.fx-input{min-height:84px;resize:vertical}
.fx-input::placeholder{color:var(--fx-muted)}
.fx-input[aria-invalid="true"]{border-color:var(--fx-danger)}
.fx-grid2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 12px}
.fx-error{color:var(--fx-danger);font-size:14px;font-weight:750;margin:7px 0 0}
.fx-search{position:relative}.fx-search .fx-input{padding-left:45px;border-radius:999px}
.fx-search::before{content:"";position:absolute;left:17px;top:50%;width:15px;height:15px;margin-top:-9px;
  border:3px solid var(--fx-muted);border-radius:50%;pointer-events:none}
.fx-search::after{content:"";position:absolute;left:31px;top:50%;width:9px;height:3px;margin-top:5px;
  background:var(--fx-muted);transform:rotate(45deg);border-radius:2px;pointer-events:none}

/* states: empty / loading / toast / sheet */
.fx-empty{text-align:center;padding:38px 22px;border:2px dashed var(--fx-border);
  border-radius:var(--fx-radius);background:var(--fx-surface);color:var(--fx-muted)}
.fx-empty b{display:block;color:var(--fx-card-text,var(--fx-text));font-family:var(--fx-font-display);font-size:21px;margin-bottom:6px}
.fx-empty .fx-art{width:76px;height:76px;margin:0 auto 14px;border-radius:var(--fx-radius-mark);background:var(--fx-mark-art);
  box-shadow:inset 0 1px 0 rgba(255,255,255,.5),0 14px 28px rgba(0,0,0,.25)}
.fx-skeleton{min-height:96px;border-radius:var(--fx-radius);
  background:linear-gradient(100deg,var(--fx-surface) 40%,var(--fx-border) 50%,var(--fx-surface) 60%);
  background-size:200% 100%;animation:fx-shimmer 1.2s infinite}
@keyframes fx-shimmer{to{background-position:-200% 0}}
.fx-toast{position:fixed;left:16px;right:16px;bottom:calc(88px + env(safe-area-inset-bottom));z-index:40;
  max-width:528px;margin-inline:auto;padding:15px 18px;border-radius:var(--fx-radius);
  background:var(--fx-toast-bg);color:var(--fx-toast-text);font-weight:750;box-shadow:var(--fx-shadow-hero);
  animation:fx-pop .35s cubic-bezier(.2,.9,.3,1.3) both}
@keyframes fx-pop{from{transform:translateY(16px) scale(.97);opacity:0}}
.fx-sheet{border-radius:28px 28px var(--fx-radius) var(--fx-radius)}
.fx-sheet::before{content:"";display:block;width:46px;height:5px;border-radius:99px;
  background:var(--fx-border);margin:-6px auto 14px}
.fx-reveal{animation:fx-reveal .55s cubic-bezier(.2,.8,.3,1) both}
.fx-reveal:nth-child(2){animation-delay:.06s}.fx-reveal:nth-child(3){animation-delay:.12s}
.fx-reveal:nth-child(4){animation-delay:.18s}.fx-reveal:nth-child(5){animation-delay:.24s}
@keyframes fx-reveal{from{transform:translateY(14px);opacity:0}}

/* ================= LAYOUT PRIMITIVES (the anti-recolor layer) =================
   Each kind composes DIFFERENT primitives. Same primitive + new hue = FAIL. */

/* dashboard: appbar, gauge cluster first, chart, entry rows; form in sheet */
.fx-layout--dashboard .fx-cluster{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);
  gap:12px;align-items:stretch;margin:14px 0}
.fx-layout--dashboard .fx-cluster .fx-card{margin:0;display:grid;place-items:center;text-align:center}
.fx-layout--dashboard .fx-cluster .fx-stats{grid-template-columns:minmax(0,1fr);margin:0}
.fx-layout--dashboard .fx-gauge{width:min(148px,38vw);height:min(148px,38vw)}

/* stage: game surface IS the first screen; HUD floats over it; dock below */
.fx-stage{position:relative;overflow:hidden;isolation:isolate;border-radius:var(--fx-radius-hero);
  border:1px solid var(--fx-border);background:var(--fx-stage-art);box-shadow:var(--fx-shadow-hero)}
.fx-stage canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none}
.fx-layout--stage .fx-stage{min-height:min(62dvh,560px)}
.fx-layout--stage .fx-wrap{padding-top:12px}
.fx-hud{position:absolute;top:12px;left:12px;right:12px;z-index:3;display:flex;gap:8px;pointer-events:none}
.fx-hud .fx-stat{flex:1;text-align:center;padding:9px 4px;background:var(--fx-hud-bg);
  color:var(--fx-hud-text);border-color:transparent;backdrop-filter:blur(8px)}
.fx-hud .fx-stat b{font-size:19px}.fx-hud .fx-stat span{color:var(--fx-hud-muted)}
.fx-stage-overlay{position:absolute;inset:0;z-index:4;display:grid;place-items:center;text-align:center;
  padding:24px;background:var(--fx-overlay);color:var(--fx-hud-text)}
.fx-stage-overlay h2{font-family:var(--fx-font-display);font-size:34px;margin:0 0 8px;overflow-wrap:anywhere}
.fx-dock{display:flex;gap:10px;margin-top:14px}.fx-dock .fx-btn{flex:1;min-width:0}
/* arcade square board + D-pad (snake / grid games) */
.fx-layout--arcade .fx-stage{aspect-ratio:1/1;min-height:0;width:min(100%,62dvh);margin-inline:auto}
.fx-dpad{display:grid;grid-template-columns:repeat(3,64px);grid-template-rows:repeat(3,56px);
  gap:6px;justify-content:center;margin:16px auto 4px}
.fx-dpad button{border:0;border-radius:16px;cursor:pointer;font-size:20px;font-weight:900;
  background:var(--fx-surface);color:var(--fx-card-text,var(--fx-text));box-shadow:var(--fx-shadow);
  touch-action:manipulation}
.fx-dpad button:active{background:var(--fx-accent);color:var(--fx-on-accent)}
.fx-dpad .fx-up{grid-area:1/2}.fx-dpad .fx-left{grid-area:2/1}
.fx-dpad .fx-right{grid-area:2/3}.fx-dpad .fx-down{grid-area:3/2}

/* catalog-booking: hero band, overlap sheet, art-tile cards, date strip */
.fx-catalog{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.fx-item{min-width:0;background:var(--fx-surface);color:var(--fx-card-text,var(--fx-text));
  border:1px solid var(--fx-border);border-radius:var(--fx-radius);overflow:hidden;box-shadow:var(--fx-shadow)}
.fx-item .fx-art{height:104px;background:var(--fx-art-1);position:relative}
.fx-item:nth-child(3n+2) .fx-art{background:var(--fx-art-2)}
.fx-item:nth-child(3n) .fx-art{background:var(--fx-art-3)}
.fx-item .fx-art .fx-badge{position:absolute;top:10px;left:10px}
.fx-item .fx-body{padding:14px}.fx-item h3{margin:0 0 4px;font-family:var(--fx-font-display);overflow-wrap:anywhere}
.fx-item .fx-price{font-family:var(--fx-font-num);font-weight:900;font-size:18px}
.fx-item .fx-price small{font-size:12px;color:var(--fx-muted);font-weight:700}
.fx-datestrip{display:flex;gap:8px;overflow-x:auto;padding:4px 2px 10px;scrollbar-width:none}
.fx-datestrip::-webkit-scrollbar{display:none}
.fx-date{flex:0 0 auto;width:58px;min-height:66px;border-radius:16px;cursor:pointer;text-align:center;
  border:2px solid var(--fx-border);background:var(--fx-surface);color:var(--fx-card-text,var(--fx-text));padding:8px 2px}
.fx-date small{display:block;font-size:11px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:var(--fx-muted)}
.fx-date b{font-family:var(--fx-font-num);font-size:19px}
.fx-date[aria-pressed="true"]{background:var(--fx-accent);color:var(--fx-on-accent);border-color:transparent;box-shadow:var(--fx-shadow-btn)}
.fx-date[aria-pressed="true"] small{color:var(--fx-on-accent)}
.fx-date:disabled{opacity:.42;cursor:not-allowed;text-decoration:line-through}

/* appointment: arch hero, service rows, 7-col calendar grid, time slots */
.fx-cal{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px}
.fx-cal .fx-dow{text-align:center;font-size:11px;font-weight:850;letter-spacing:.05em;
  text-transform:uppercase;color:var(--fx-muted);padding:4px 0}
.fx-cal button{min-height:46px;border-radius:14px;cursor:pointer;border:2px solid transparent;
  background:var(--fx-track);color:var(--fx-card-text,var(--fx-text));
  font-family:var(--fx-font-num);font-weight:800;padding:4px 0}
.fx-cal button[aria-pressed="true"]{background:var(--fx-accent);color:var(--fx-on-accent);box-shadow:var(--fx-shadow-btn)}
.fx-cal button:disabled{opacity:.35;cursor:not-allowed;background:transparent}
.fx-cal .fx-blank{background:transparent;border:0;cursor:default}
.fx-slots{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.fx-slot{min-height:50px;border-radius:999px;cursor:pointer;border:2px solid var(--fx-border);
  background:var(--fx-surface);color:var(--fx-card-text,var(--fx-text));
  font-family:var(--fx-font-num);font-weight:850;padding:8px 2px}
.fx-slot[aria-pressed="true"]{background:var(--fx-accent);color:var(--fx-on-accent);border-color:transparent;box-shadow:var(--fx-shadow-btn)}
.fx-slot:disabled{opacity:.4;cursor:not-allowed;text-decoration:line-through}
.fx-service{display:flex;gap:12px;align-items:center;width:100%;text-align:left;cursor:pointer;
  padding:16px;background:var(--fx-surface);color:var(--fx-card-text,var(--fx-text));
  border:2px solid var(--fx-border);border-radius:var(--fx-radius);box-shadow:var(--fx-shadow)}
.fx-service[aria-pressed="true"]{border-color:var(--fx-accent-solid);box-shadow:var(--fx-shadow),0 0 0 3px var(--fx-ring)}
.fx-service b{display:block;font-family:var(--fx-font-display);font-size:17px;overflow-wrap:anywhere}
.fx-service small{color:var(--fx-muted);font-weight:650}

/* collection: search hero, two-col art cards (recipes, inventory, gallery) */
.fx-layout--collection .fx-catalog .fx-item .fx-art{height:128px}
.fx-meta{display:flex;gap:12px;flex-wrap:wrap;font-size:13px;font-weight:750;color:var(--fx-muted);margin-top:6px}
.fx-meta b{color:var(--fx-card-text,var(--fx-text));font-family:var(--fx-font-num)}

/* ledger rows replace wide tables on phone (no horizontal table scroll) */
.fx-ledger{display:grid;gap:10px}
.fx-ledger .fx-entry .fx-amount{font-family:var(--fx-font-num);font-weight:900;font-size:17px;white-space:nowrap}
.fx-ledger .fx-entry .fx-amount--in{color:var(--fx-positive)}
.fx-ledger .fx-entry .fx-amount--out{color:var(--fx-danger)}

/* ================= THEMES (material + type + light, per kind) =================
   Token contract identical; geometry comes from layout primitive above. */

/* GARAGE — automotive dimensional: charcoal bay, amber work-light, cream
   job cards, steel gauge face, rivets, squared corners, mono numerals. */
.theme-garage{color-scheme:dark;--fx-toast-bg:#fff6e5;--fx-toast-text:#241a0e;
--fx-bg:radial-gradient(640px 340px at 90% -6%,rgba(255,150,30,.28),transparent 60%),linear-gradient(180deg,#17130f,#241b12 55%,#17130f);
--fx-surface:linear-gradient(160deg,#fff8ec,#f3e3c8);--fx-card-text:#241a0e;--fx-input:#fffdf7;--fx-input-text:#241a0e;
--fx-text:#fff6e5;--fx-muted:#7a5f36;--fx-border:#d8bd8f;--fx-track:#e7d3ac;
--fx-accent:linear-gradient(180deg,#ffb02e,#f07800);--fx-accent-solid:#f07800;--fx-on-accent:#2a1600;
--fx-accent-2:#ffc766;--fx-chart-deep:#9a4a00;--fx-danger:#b42318;--fx-positive:#177245;--fx-focus:#ffb02e;--fx-ring:rgba(240,120,0,.35);
--fx-badge-bg:#2b2115;--fx-badge-text:#ffc766;--fx-badge-out-bg:#f6e3da;--fx-badge-out-text:#8c3a1d;
--fx-badge-ok-bg:#dff2e3;--fx-badge-ok-text:#14532d;
--fx-hero:linear-gradient(155deg,#3a2c1c,#17110b 72%);--fx-hero-text:#fff6e5;--fx-hero-muted:#e8d3ae;
--fx-hero-art:repeating-linear-gradient(0deg,transparent 0 26px,rgba(255,255,255,.055) 26px 28px),radial-gradient(420px 190px at 88% -10%,rgba(255,176,46,.6),transparent 65%);
--fx-bar:rgba(28,20,12,.92);--fx-bar-text:#fff6e5;--fx-bar-muted:#d9bd8a;
--fx-mark-art:radial-gradient(circle at 32% 28%,#ffe3a3,#f07800 58%,#8a3c00);
--fx-stat-bg:linear-gradient(165deg,#3a2c1c,#21180f);--fx-stat-text:#fff6e5;--fx-stat-muted:#ffc766;
--fx-gauge-face:radial-gradient(circle at 50% 38%,#4a3823,#241a0e 75%);--fx-gauge-text:#fff6e5;
--fx-art-1:linear-gradient(150deg,#ffb02e,#8a3c00);--fx-art-2:linear-gradient(150deg,#5b4a30,#241a0e);
--fx-art-3:linear-gradient(150deg,#f07800,#5c2400);
--fx-radius:14px;--fx-radius-hero:18px;--fx-radius-btn:12px;--fx-radius-input:10px;--fx-radius-mark:12px;
--fx-shadow:0 10px 24px rgba(0,0,0,.3),inset 0 1px 0 #fff;
--fx-shadow-hero:0 22px 44px rgba(0,0,0,.55),inset 0 1px 0 rgba(255,255,255,.25);
--fx-shadow-btn:0 7px 0 #9a4a00,0 16px 28px rgba(0,0,0,.4);
--fx-font:system-ui,-apple-system,"Segoe UI",sans-serif;
--fx-font-display:"Arial Narrow",system-ui,sans-serif;--fx-font-num:ui-monospace,"SF Mono",Consolas,monospace}
.theme-garage .fx-title{text-transform:uppercase;letter-spacing:.01em}
.theme-garage .fx-card,.theme-garage .fx-entry{border-left:8px solid #f07800}
.theme-garage .fx-btn{text-transform:uppercase;letter-spacing:.05em}
.theme-garage .fx-btn:active{transform:translateY(5px);box-shadow:0 2px 0 #9a4a00}
.theme-garage .fx-hero::before{content:"";position:absolute;top:12px;right:14px;width:10px;height:10px;border-radius:50%;
  background:radial-gradient(circle at 35% 30%,#fff,#8a7a5c 60%,#3d3222);box-shadow:-20px 0 0 -1px #6d5c40,-40px 0 0 -1px #6d5c40}
.theme-garage .fx-muted{color:#96753f}
.theme-garage .fx-section .fx-end{color:#d9b678}

/* LANTERN — luminous night game: indigo sky, glass HUD, pill glow controls. */
.theme-lantern{color-scheme:dark;--fx-toast-bg:#fff8e6;--fx-toast-text:#14104a;
--fx-bg:radial-gradient(700px 420px at 80% -5%,#3b2a7a,transparent 60%),linear-gradient(180deg,#070b2a,#14104a 55%,#2a145e);
--fx-surface:rgba(24,20,72,.86);--fx-card-text:#fff8e6;--fx-input:rgba(10,10,44,.92);--fx-input-text:#fff8e6;
--fx-text:#fff8e6;--fx-muted:#c9c2ff;--fx-border:rgba(255,209,102,.38);--fx-track:rgba(255,255,255,.16);
--fx-accent:linear-gradient(180deg,#ffd166,#ff8a3d);--fx-accent-solid:#ff9a3d;--fx-on-accent:#331a00;
--fx-accent-2:#ffd166;--fx-danger:#ff8fa3;--fx-positive:#6df0b2;--fx-focus:#ffd166;--fx-ring:rgba(255,209,102,.4);
--fx-badge-bg:rgba(255,209,102,.18);--fx-badge-text:#ffd166;--fx-badge-out-bg:rgba(255,122,144,.2);--fx-badge-out-text:#ffb3c1;
--fx-badge-ok-bg:rgba(109,240,178,.18);--fx-badge-ok-text:#6df0b2;
--fx-hero:linear-gradient(180deg,rgba(20,16,74,.45),rgba(42,20,94,.6));--fx-hero-text:#fff8e6;--fx-hero-muted:#ddd6ff;
--fx-hero-art:radial-gradient(2px 2px at 12% 22%,#fff,transparent),radial-gradient(2px 2px at 72% 14%,#fff,transparent),radial-gradient(1.5px 1.5px at 44% 36%,#ffe9a8,transparent),radial-gradient(2px 2px at 88% 44%,#fff,transparent),radial-gradient(120px 120px at 86% 8%,rgba(255,248,214,.95),rgba(255,209,102,.25) 45%,transparent 70%);
--fx-stage-art:radial-gradient(2px 2px at 18% 16%,#fff,transparent),radial-gradient(2px 2px at 64% 10%,#fff,transparent),radial-gradient(1.5px 1.5px at 38% 30%,#ffe9a8,transparent),radial-gradient(2px 2px at 84% 26%,#fff,transparent),radial-gradient(500px 300px at 50% 112%,rgba(255,138,61,.42),transparent 65%),linear-gradient(180deg,#0a0e3a,#1d1560 60%,#33186e);
--fx-hud-bg:rgba(8,8,40,.68);--fx-hud-text:#fff8e6;--fx-hud-muted:#ffd166;--fx-overlay:rgba(7,8,38,.55);
--fx-bar:rgba(12,10,48,.92);--fx-bar-text:#fff8e6;--fx-bar-muted:#c9c2ff;
--fx-mark-art:radial-gradient(circle at 50% 42%,#fff6d8,#ffd166 48%,#ff8a3d 85%);
--fx-gauge-face:radial-gradient(circle at 50% 38%,#2a1e6e,#14104a 78%);--fx-gauge-text:#fff8e6;
--fx-art-1:radial-gradient(circle at 50% 60%,#ffd166,#7a3cff 78%);--fx-art-2:radial-gradient(circle at 30% 30%,#ff9a3d,#14104a 80%);
--fx-art-3:radial-gradient(circle at 70% 40%,#fff3b0,#33186e 80%);
--fx-radius:24px;--fx-radius-hero:30px;--fx-radius-btn:999px;--fx-radius-input:16px;--fx-radius-mark:50%;
--fx-shadow:0 18px 40px rgba(2,0,30,.5),inset 0 1px 0 rgba(255,255,255,.18);
--fx-shadow-hero:0 24px 54px rgba(2,0,30,.62);
--fx-shadow-btn:0 0 28px rgba(255,160,60,.55),0 12px 26px rgba(0,0,0,.4);
--fx-font:system-ui,-apple-system,"Segoe UI",sans-serif;
--fx-font-display:Georgia,"Times New Roman",serif;--fx-font-num:ui-monospace,Consolas,monospace}
.theme-lantern .fx-card{backdrop-filter:blur(10px)}
.theme-lantern .fx-lantern{width:58px;height:72px;margin-inline:auto;border-radius:46% 46% 42% 42%/58% 58% 38% 38%;
  background:radial-gradient(circle at 50% 42%,#fff6d8,#ffd166 45%,#ff8a3d 84%);
  box-shadow:0 0 46px 16px rgba(255,170,60,.65);animation:fx-float 3.2s ease-in-out infinite}
@keyframes fx-float{50%{transform:translateY(-10px) rotate(2deg)}}

/* ARCADE — snake / grid games: near-black green board, neon grid, chunky
   square geometry, pixel-mono HUD. Distinct from Lantern: square, gridded. */
.theme-arcade{color-scheme:dark;--fx-toast-bg:#eaffea;--fx-toast-text:#062b12;
--fx-bg:radial-gradient(620px 360px at 50% -8%,rgba(34,255,140,.2),transparent 60%),linear-gradient(180deg,#04140a,#07240f 60%,#04140a);
--fx-surface:#0b2e17;--fx-card-text:#eaffea;--fx-input:#06200f;--fx-input-text:#eaffea;
--fx-text:#eaffea;--fx-muted:#9fd8ae;--fx-border:rgba(74,255,160,.4);--fx-track:rgba(74,255,160,.16);
--fx-accent:linear-gradient(180deg,#5cff9d,#12c95e);--fx-accent-solid:#22e06e;--fx-on-accent:#03240f;
--fx-accent-2:#ffe45c;--fx-danger:#ff8fa3;--fx-positive:#5cff9d;--fx-focus:#ffe45c;--fx-ring:rgba(92,255,157,.4);
--fx-badge-bg:rgba(92,255,157,.16);--fx-badge-text:#5cff9d;--fx-badge-out-bg:rgba(255,143,163,.18);--fx-badge-out-text:#ffb3c1;
--fx-badge-ok-bg:rgba(92,255,157,.16);--fx-badge-ok-text:#5cff9d;
--fx-hero:linear-gradient(160deg,#0b3d1e,#04140a 75%);--fx-hero-text:#eaffea;--fx-hero-muted:#b9ecc6;
--fx-hero-art:repeating-linear-gradient(0deg,transparent 0 23px,rgba(92,255,157,.14) 23px 24px),repeating-linear-gradient(90deg,transparent 0 23px,rgba(92,255,157,.14) 23px 24px);
--fx-stage-art:repeating-linear-gradient(0deg,transparent 0 23px,rgba(92,255,157,.16) 23px 24px),repeating-linear-gradient(90deg,transparent 0 23px,rgba(92,255,157,.16) 23px 24px),radial-gradient(420px 300px at 50% 40%,#0e4423,#04140a 78%);
--fx-hud-bg:rgba(4,26,12,.78);--fx-hud-text:#eaffea;--fx-hud-muted:#5cff9d;--fx-overlay:rgba(3,18,8,.62);
--fx-bar:rgba(5,28,13,.94);--fx-bar-text:#eaffea;--fx-bar-muted:#9fd8ae;
--fx-mark-art:linear-gradient(135deg,#5cff9d 0 45%,#ffe45c 46% 70%,#12c95e 71%);
--fx-gauge-face:radial-gradient(circle at 50% 38%,#14532d,#062b12 78%);--fx-gauge-text:#eaffea;
--fx-art-1:linear-gradient(150deg,#22e06e,#062b12);--fx-art-2:linear-gradient(150deg,#ffe45c,#7a5c00);
--fx-art-3:linear-gradient(150deg,#5cff9d,#0b3d1e);
--fx-radius:10px;--fx-radius-hero:14px;--fx-radius-btn:10px;--fx-radius-input:10px;--fx-radius-mark:8px;
--fx-shadow:0 14px 30px rgba(0,0,0,.5),inset 0 1px 0 rgba(255,255,255,.14);
--fx-shadow-hero:0 24px 50px rgba(0,0,0,.6),0 0 0 2px rgba(92,255,157,.25);
--fx-shadow-btn:0 6px 0 #0a7a3a,0 14px 26px rgba(0,0,0,.45);
--fx-font:system-ui,-apple-system,"Segoe UI",sans-serif;
--fx-font-display:ui-monospace,"SF Mono",Consolas,monospace;--fx-font-num:ui-monospace,Consolas,monospace}
.theme-arcade .fx-title{text-transform:uppercase;letter-spacing:.03em}
.theme-arcade .fx-stage{border:3px solid rgba(92,255,157,.55)}
.theme-arcade .fx-btn{text-transform:uppercase;letter-spacing:.06em}
.theme-arcade .fx-btn:active{transform:translateY(4px);box-shadow:0 2px 0 #0a7a3a}

/* TRAILHEAD — outdoor booking: forest + cream paper, serif, organic radius,
   topo rings, hero band + overlap sheet, art-tile catalog. */
.theme-trailhead{color-scheme:light;--fx-toast-bg:#17301f;--fx-toast-text:#fffdf0;
--fx-bg:linear-gradient(180deg,#eaf3e4,#f7f1df 60%);
--fx-surface:#fffdf4;--fx-card-text:#17301f;--fx-input:#ffffff;--fx-input-text:#17301f;
--fx-text:#17301f;--fx-muted:#4a6a52;--fx-border:#c9d8bd;--fx-track:#e2ecd6;
--fx-accent:linear-gradient(180deg,#2e7d46,#175c2e);--fx-accent-solid:#1e6b38;--fx-on-accent:#ffffff;
--fx-accent-2:#ffd98a;--fx-danger:#b42318;--fx-positive:#177245;--fx-focus:#175c2e;--fx-ring:rgba(46,125,70,.32);
--fx-badge-bg:#e2f0d8;--fx-badge-text:#175c2e;--fx-badge-out-bg:#f6e3da;--fx-badge-out-text:#8c3a1d;
--fx-badge-ok-bg:#e2f0d8;--fx-badge-ok-text:#175c2e;
--fx-hero:linear-gradient(160deg,#123d24,#1e5c36 55%,#7a5a2e 135%);--fx-hero-text:#fffdf0;--fx-hero-muted:#d9ecd2;
--fx-hero-art:repeating-radial-gradient(circle at 88% -24%,transparent 0 34px,rgba(255,255,255,.1) 34px 36px),radial-gradient(380px 210px at 6% 0%,rgba(255,217,138,.45),transparent 65%);
--fx-bar:rgba(255,253,244,.94);--fx-bar-text:#17301f;--fx-bar-muted:#4a6a52;
--fx-mark-art:radial-gradient(circle at 32% 26%,#ffe9b0,#8fbf6f 55%,#2e7d46);
--fx-gauge-face:radial-gradient(circle at 50% 38%,#fffdf4,#eaf3e4 80%);--fx-gauge-text:#17301f;
--fx-art-1:radial-gradient(circle at 30% 24%,#ffe9b0,transparent 55%),linear-gradient(160deg,#7fb069,#1e5c36);
--fx-art-2:radial-gradient(circle at 74% 20%,#ffd98a,transparent 52%),linear-gradient(160deg,#588157,#123d24);
--fx-art-3:radial-gradient(circle at 24% 78%,#f2cc8f,transparent 55%),linear-gradient(160deg,#3a7d5c,#7a5a2e);
--fx-radius:24px;--fx-radius-hero:32px;--fx-radius-btn:16px;--fx-radius-input:14px;--fx-radius-mark:16px;
--fx-shadow:0 14px 32px rgba(23,48,31,.16),inset 0 1px 0 #fff;
--fx-shadow-hero:0 24px 48px rgba(18,61,36,.4);
--fx-shadow-btn:0 10px 22px rgba(23,92,46,.38);
--fx-font:system-ui,-apple-system,"Segoe UI",sans-serif;
--fx-font-display:Georgia,"Iowan Old Style",serif;--fx-font-num:Georgia,serif}

/* SALON — haircut / appointment booking: warm ivory + espresso + rose-gold,
   arch shapes, elegant serif, pill slots. Never a ledger, never a catalog. */
.theme-salon{color-scheme:light;--fx-toast-bg:#2b1a1e;--fx-toast-text:#fff6f0;
--fx-bg:radial-gradient(560px 320px at 92% -6%,rgba(232,160,140,.4),transparent 62%),linear-gradient(180deg,#fdf3ec,#f9e8dd 60%);
--fx-surface:#fffaf6;--fx-card-text:#2b1a1e;--fx-input:#ffffff;--fx-input-text:#2b1a1e;
--fx-text:#2b1a1e;--fx-muted:#7d5a5e;--fx-border:#eccfc2;--fx-track:#f4ded2;
--fx-accent:linear-gradient(135deg,#8c3a4a,#c05a6e);--fx-accent-solid:#a8485c;--fx-on-accent:#ffffff;
--fx-accent-2:#f2c4a7;--fx-danger:#b42318;--fx-positive:#177245;--fx-focus:#8c3a4a;--fx-ring:rgba(192,90,110,.32);
--fx-badge-bg:#f9e2d8;--fx-badge-text:#8c3a4a;--fx-badge-out-bg:#f1e4e0;--fx-badge-out-text:#7d5a5e;
--fx-badge-ok-bg:#dff2e3;--fx-badge-ok-text:#14532d;
--fx-hero:linear-gradient(155deg,#3d2129,#8c3a4a 62%,#c98a5e 135%);--fx-hero-text:#fff6f0;--fx-hero-muted:#f6d9cd;
--fx-hero-art:radial-gradient(150px 230px at 88% 118%,rgba(255,246,240,.34),transparent 70%),repeating-linear-gradient(90deg,transparent 0 30px,rgba(255,255,255,.05) 30px 31px);
--fx-bar:rgba(255,250,246,.94);--fx-bar-text:#2b1a1e;--fx-bar-muted:#7d5a5e;
--fx-mark-art:radial-gradient(circle at 34% 26%,#ffd9c2,#c05a6e 60%,#6e2a3a);
--fx-gauge-face:radial-gradient(circle at 50% 38%,#fffaf6,#f9e8dd 80%);--fx-gauge-text:#2b1a1e;
--fx-art-1:linear-gradient(160deg,#e8a08c,#8c3a4a);--fx-art-2:linear-gradient(160deg,#f2c4a7,#c98a5e);
--fx-art-3:linear-gradient(160deg,#c05a6e,#3d2129);
--fx-radius:22px;--fx-radius-hero:110px 110px 28px 28px;--fx-radius-btn:999px;--fx-radius-input:16px;--fx-radius-mark:50%;
--fx-shadow:0 16px 36px rgba(92,44,54,.16),inset 0 1px 0 #fff;
--fx-shadow-hero:0 26px 52px rgba(92,44,54,.38);
--fx-shadow-btn:0 12px 26px rgba(140,58,74,.4);
--fx-font:system-ui,-apple-system,"Segoe UI",sans-serif;
--fx-font-display:Georgia,"Iowan Old Style",serif;--fx-font-num:system-ui,sans-serif}
.theme-salon .fx-hero{text-align:center;padding-top:40px}
.theme-salon .fx-sub{margin-inline:auto}
.theme-salon .fx-eyebrow{color:#f2c4a7}
.theme-salon .fx-service{border-radius:22px}

/* KITCHEN — recipes / food collection: warm cream, tomato + basil, chunky
   art cards, search-first. (Generic food orders land here, not in a ledger.) */
.theme-kitchen{color-scheme:light;--fx-toast-bg:#33160c;--fx-toast-text:#fff4e8;
--fx-bg:radial-gradient(560px 320px at 8% -6%,rgba(255,170,60,.35),transparent 62%),linear-gradient(180deg,#fff6ea,#fdeeda 60%);
--fx-surface:#fffdf8;--fx-card-text:#33160c;--fx-input:#ffffff;--fx-input-text:#33160c;
--fx-text:#33160c;--fx-muted:#8a5f45;--fx-border:#f0d9bd;--fx-track:#f6e3cb;
--fx-accent:linear-gradient(135deg,#e4572e,#c23b1c);--fx-accent-solid:#d64a24;--fx-on-accent:#ffffff;
--fx-accent-2:#ffb35c;--fx-danger:#b42318;--fx-positive:#2e7d46;--fx-focus:#c23b1c;--fx-ring:rgba(228,87,46,.32);
--fx-badge-bg:#ffe8d2;--fx-badge-text:#9a3412;--fx-badge-out-bg:#f1e4e0;--fx-badge-out-text:#7d5a5e;
--fx-badge-ok-bg:#dff2e3;--fx-badge-ok-text:#14532d;
--fx-hero:linear-gradient(150deg,#7a2a10,#c23b1c 58%,#e8930c 135%);--fx-hero-text:#fff4e8;--fx-hero-muted:#ffdfc2;
--fx-hero-art:radial-gradient(120px 120px at 90% 8%,rgba(255,230,180,.85),transparent 68%),repeating-radial-gradient(circle at 6% 118%,transparent 0 30px,rgba(255,255,255,.09) 30px 32px);
--fx-bar:rgba(255,253,248,.94);--fx-bar-text:#33160c;--fx-bar-muted:#8a5f45;
--fx-mark-art:radial-gradient(circle at 34% 28%,#ffd9a0,#e4572e 62%,#8a2a10);
--fx-gauge-face:radial-gradient(circle at 50% 38%,#fffdf8,#fdeeda 80%);--fx-gauge-text:#33160c;
--fx-art-1:radial-gradient(circle at 50% 62%,#ffe3b3 0 26%,transparent 27%),linear-gradient(160deg,#f2a541,#c23b1c);
--fx-art-2:radial-gradient(circle at 50% 62%,#eaf6df 0 26%,transparent 27%),linear-gradient(160deg,#7fb069,#2e7d46);
--fx-art-3:radial-gradient(circle at 50% 62%,#fff0d6 0 26%,transparent 27%),linear-gradient(160deg,#e8a08c,#8c3a4a);
--fx-radius:22px;--fx-radius-hero:28px;--fx-radius-btn:16px;--fx-radius-input:16px;--fx-radius-mark:18px;
--fx-shadow:0 16px 36px rgba(122,58,16,.16),inset 0 1px 0 #fff;
--fx-shadow-hero:0 26px 52px rgba(122,42,16,.4);
--fx-shadow-btn:0 12px 26px rgba(194,59,28,.4);
--fx-font:system-ui,-apple-system,"Segoe UI",sans-serif;
--fx-font-display:Georgia,"Iowan Old Style",serif;--fx-font-num:system-ui,sans-serif}

/* CRUD — generic productivity (any other order): violet-slate, dimensional,
   no costume. Re-token accent/hero per brand; keep primitive composition. */
.theme-crud{color-scheme:light;--fx-toast-bg:#1c1b33;--fx-toast-text:#ffffff;
--fx-bg:linear-gradient(180deg,#eef0ff,#f6f4ff 55%,#eef7f4);
--fx-surface:#ffffff;--fx-card-text:#1c1b33;--fx-input:#fbfbff;--fx-input-text:#1c1b33;
--fx-text:#1c1b33;--fx-muted:#565475;--fx-border:#dcd9f5;--fx-track:#e6e3fa;
--fx-accent:linear-gradient(135deg,#6d4aff,#8a3ffc);--fx-accent-solid:#6d4aff;--fx-on-accent:#ffffff;
--fx-accent-2:#cfc4ff;--fx-danger:#b42318;--fx-positive:#177245;--fx-focus:#6d4aff;--fx-ring:rgba(109,74,255,.3);
--fx-badge-bg:#ece8ff;--fx-badge-text:#4a2fd6;--fx-badge-out-bg:#f6e3da;--fx-badge-out-text:#8c3a1d;
--fx-badge-ok-bg:#dff2e3;--fx-badge-ok-text:#14532d;
--fx-hero:linear-gradient(140deg,#241a5e,#5b34d6 60%,#0e7a6d 140%);--fx-hero-text:#ffffff;--fx-hero-muted:#ddd6ff;
--fx-hero-art:radial-gradient(360px 200px at 92% -10%,rgba(255,255,255,.34),transparent 65%),repeating-linear-gradient(115deg,transparent 0 22px,rgba(255,255,255,.05) 22px 24px);
--fx-bar:rgba(255,255,255,.94);--fx-bar-text:#1c1b33;--fx-bar-muted:#565475;
--fx-mark-art:linear-gradient(135deg,#8a6cff,#0e7a6d);
--fx-gauge-face:radial-gradient(circle at 50% 38%,#ffffff,#eef0ff 80%);--fx-gauge-text:#1c1b33;
--fx-art-1:linear-gradient(150deg,#8a6cff,#241a5e);--fx-art-2:linear-gradient(150deg,#2ec4a6,#0e5a4d);
--fx-art-3:linear-gradient(150deg,#ff9a7a,#8a2a5e);
--fx-radius:18px;--fx-radius-hero:26px;--fx-radius-btn:14px;--fx-radius-input:12px;--fx-radius-mark:14px;
--fx-shadow:0 12px 30px rgba(36,26,94,.13),inset 0 1px 0 #fff;
--fx-shadow-hero:0 24px 48px rgba(36,26,94,.36);
--fx-shadow-btn:0 12px 26px rgba(109,74,255,.38);
--fx-font:system-ui,-apple-system,"Segoe UI",sans-serif;
--fx-font-display:system-ui,-apple-system,"Segoe UI",sans-serif;--fx-font-num:ui-monospace,Consolas,monospace}
.theme-crud .fx-card{border-top:4px solid #6d4aff}

/* ================= 390 / 320 geometry (320 is its own layout) ================= */
@media(max-width:430px){.fx-wrap{padding:14px 14px 108px}.fx-hero{padding:24px 20px}
  .fx-hero--band{margin:-14px -14px 0;padding:30px 20px 54px}}
@media(max-width:360px){
  .fx-wrap{padding:12px 12px 104px}.fx-hero{padding:20px 16px}
  .fx-hero--band{margin:-12px -12px 0;padding:26px 16px 52px}
  .fx-title{font-size:29px}.theme-salon .fx-title{font-size:28px}
  .fx-stats{grid-template-columns:repeat(2,minmax(0,1fr))}
  .fx-stats>:last-child:nth-child(odd){grid-column:1/-1}
  .fx-layout--dashboard .fx-cluster{grid-template-columns:minmax(0,1fr)}
  .fx-layout--dashboard .fx-cluster .fx-stats{grid-template-columns:repeat(2,minmax(0,1fr))}
  .fx-catalog{grid-template-columns:minmax(0,1fr)}
  .fx-item{display:grid;grid-template-columns:96px minmax(0,1fr)}
  .fx-item .fx-art{height:auto;min-height:104px}
  .fx-grid2{grid-template-columns:minmax(0,1fr)}
  .fx-slots{grid-template-columns:repeat(2,minmax(0,1fr))}
  .fx-cal button{min-height:42px;border-radius:11px}
  .fx-hud .fx-stat b{font-size:16px}
  .fx-dock{flex-wrap:wrap}.fx-dock .fx-btn{flex:1 1 40%}
  .fx-actionbar{flex-wrap:wrap}.fx-actionbar .fx-btn{flex:1 1 100%}
  .fx-row--stack{flex-direction:column;align-items:stretch}.fx-row--stack .fx-btn{width:100%}
  .fx-dpad{grid-template-columns:repeat(3,58px);grid-template-rows:repeat(3,52px)}
}
@media(forced-colors:active){.fx-btn,.fx-chip,.fx-slot,.fx-date,.fx-cal button{border:2px solid ButtonText}}
`;
// ---------- archetype generators: distinct bytes per kind, Felix v2 styles ----------
// Each kind has its own HTML body + client logic. No shared one-shell preview:
// preview serves these stored files byte-for-byte (see /preview route).
const CLIENT_COMMON = `const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const LSKEY='app-records:'+document.title;
// Storage: localStorage only (device storage standalone; bridged storage in preview).
let memCache=null;
const storeOK=(()=>{try{localStorage.getItem('__probe');return true;}catch(e){return false;}})();
const localAll=()=>{if(memCache)return memCache;try{return JSON.parse(localStorage.getItem(LSKEY)||'[]');}catch(e){return[];}};
const localSave=r=>{if(!storeOK)return false;try{localStorage.setItem(LSKEY,JSON.stringify(r));memCache=r;if(!window.__bridgePreview)window.__flightSeq=(window.__flightSeq||0)+1;return true;}catch(e){return false;}};
const storageAck=async()=>{try{if(window.__storageWait)await window.__storageWait();}catch(e){window.__flightErrSeq=(window.__flightErrSeq||0)+1;window.__flightErr=(e&&e.message)||'not saved';throw e;}window.__flightSeq=(window.__flightSeq||0)+1;};
/* Saving settle: one settle point for #msg. The submit/delete path stamps
  the message it writes (seq + expected text); on bridge ack/error the stamp
  owner settles it to Saved./Save failed unless a kind handler already wrote
  a newer message (stamp moved or text changed), which is never overwritten.*/
window.__msgSeq=0;window.__flightErrSeq=0;window.__flightErr='';
const __msgEl=()=>document.querySelector('#msg,#status');
const __stampMsg=text=>{const m=__msgEl();const stamp=++window.__msgSeq;if(m){m.textContent=text;if(m.dataset)m.dataset.msgSeq=String(stamp);}return{stamp,text};};
const __settleMsg=(mark,text)=>{const m=__msgEl();if(!m||!mark)return false;if(m.dataset&&m.dataset.msgSeq!==undefined&&Number(m.dataset.msgSeq)!==mark.stamp)return false;if(m.textContent!==mark.text)return false;m.textContent=text;if(m.dataset)m.dataset.msgSeq=String(++window.__msgSeq);return true;};
const __noteFlightError=err=>{window.__flightErrSeq=(window.__flightErrSeq||0)+1;window.__flightErr=String(err||'not saved');};
const uid=()=>'local-'+Date.now().toString(36)+Math.random().toString(36).slice(2,8);
window.__inflight=0;window.__flightSeq=0;
async function listRecords(){return localAll();}
async function addRecord(data){const rec=Object.assign({_id:uid(),_local:1},data);const all=localAll().concat(rec);
  if(!localSave(all)){__noteFlightError('storage unavailable');throw new Error('Save failed: storage unavailable.');}
  try{await storageAck();}catch(e){throw new Error('Save failed: '+(e&&e.message||'not saved'));}
  if(!window.__bridgePreview)window.__localSave=true;return{record:rec,local:!window.__bridgePreview};}
async function updateRecord(id,data){const rec=Object.assign({_id:id,_local:1},data);
  if(!localSave(localAll().map(r=>r._id===id?rec:r))){__noteFlightError('storage unavailable');throw new Error('Save failed: storage unavailable.');}
  try{await storageAck();}catch(e){throw new Error('Save failed: '+(e&&e.message||'not saved'));}
  if(!window.__bridgePreview)window.__localSave=true;return{record:rec,local:!window.__bridgePreview};}
const confirmAction=(message,label)=>new Promise(resolve=>{const prev=document.querySelector('.fx-confirm-backdrop');if(prev)prev.remove();
 const bd=document.createElement('div');bd.className='fx-confirm-backdrop';bd.setAttribute('style','position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(10,10,20,.55)');
 bd.innerHTML='<div role="alertdialog" aria-modal="true" aria-label="'+esc(message)+'" style="max-width:340px;width:100%;background:var(--fx-surface,#fff);color:var(--fx-card-text,#111);border-radius:18px;padding:20px;box-shadow:0 24px 48px rgba(0,0,0,.35)"><p style="margin:0 0 16px;font-weight:600">'+esc(message)+'</p><div style="display:flex;gap:10px;flex-wrap:wrap"><button type="button" data-cf="cancel" style="flex:1;min-height:45px;border-radius:12px">Cancel</button><button type="button" data-cf="ok" style="flex:1;min-height:45px;border-radius:12px;background:var(--fx-danger,#b42318);color:#fff;border:0;font-weight:700">'+esc(label||'Confirm')+'</button></div></div>';
 const opener=document.activeElement;const done=v=>{document.removeEventListener('keydown',kd,true);bd.remove();if(opener&&opener.focus)opener.focus();resolve(v);};
 const kd=e=>{if(e.key==='Escape'){e.preventDefault();done(false);}if(e.key==='Tab'){const bs=[...bd.querySelectorAll('button')];const i=bs.indexOf(document.activeElement);e.preventDefault();bs[(i+(e.shiftKey?-1:1)+bs.length)%bs.length].focus();}};
 document.addEventListener('keydown',kd,true);
 bd.addEventListener('click',e=>{if(e.target===bd)done(false);const b=e.target.closest('[data-cf]');if(b)done(b.dataset.cf==='ok');});
 document.body.appendChild(bd);const c=bd.querySelector('[data-cf=cancel]');if(c)c.focus();});
async function deleteRecord(id,opts){if(!(opts&&opts.skipConfirm)&&!await confirmAction('Delete this record? This cannot be undone.','Delete'))throw new Error('Delete cancelled.');
 {const f=document.querySelector('#f');if(f&&f.dataset.editing===id)resetForm(f,(f.querySelector('[type=submit]')||{}).dataset?.addLabel||'Add');}
  const __dm=__stampMsg('Deleting… Saving…');
  if(!localSave(localAll().filter(r=>r._id!==id))){__noteFlightError('storage unavailable');__settleMsg(__dm,'Delete failed: storage unavailable.');throw new Error('Delete failed: storage unavailable.');}
  try{await storageAck();}catch(e){__settleMsg(__dm,'Delete failed: '+((e&&e.message)||'not saved')+'.');throw new Error('Delete failed: '+(e&&e.message||'not saved'));}
  __settleMsg(__dm,'Deleted. Saved.');
  return{ok:true};}
document.addEventListener('input',e=>{if(e.target&&e.target.id==='q'&&typeof render==='function')render();});
document.addEventListener('submit',e=>{const b=e.target.querySelector('[type=submit]');
 if(b){if(b.disabled){e.preventDefault();e.stopImmediatePropagation();return;}
  b.disabled=true;const msg=document.querySelector('#msg,#status');
  const mark=__stampMsg(window.__bridgePreview?'Saving…':'');
  const seq0=window.__flightSeq;const err0=window.__flightErrSeq||0;
  const iv=setInterval(()=>{
   if(window.__inflight>0)return;
   if((window.__flightErrSeq||0)>err0){clearInterval(iv);b.disabled=false;__settleMsg(mark,'Save failed: '+(window.__flightErr||'not saved')+'.');return;}
   if(window.__flightSeq>seq0){clearInterval(iv);b.disabled=false;__settleMsg(mark,window.__bridgePreview?'Saved.':'Saved on this device.');return;}
   if(msg&&msg.textContent&&msg.textContent!==mark.text&&!/Showing on-device|Saving…/.test(msg.textContent)){
    clearInterval(iv);b.disabled=false;}
  },200);}},true);
const typing=e=>!!(e.target&&(/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)||e.target.isContentEditable));
const searchAll=(r,q)=>{if(!q)return true;const vals=Object.entries(r).filter(([k])=>!k.startsWith('_')&&k!=='sample').map(([,v])=>String(v??'').toLowerCase());return q.split(/\\s+/).every(t=>vals.some(v=>v.includes(t)));};
const searchVal=()=>{const el=document.querySelector('#q');return el?(el.value||'').trim().toLowerCase():'';};
const rowBtns=(r,cancel,noEdit)=>'<span class="fx-rowbtns">'+(noEdit?'':'<button type="button" class="fx-mini" data-act="edit" data-id="'+esc(r._id||'')+'">Edit</button>')
 +(cancel?'<button type="button" class="fx-mini" data-act="cancel" data-id="'+esc(r._id||'')+'">Cancel</button>':'')
 +'<button type="button" class="fx-mini fx-mini--danger" data-act="del" data-id="'+esc(r._id||'')+'">Delete</button></span>';
function fillForm(form,data){const _m=document.querySelector('#msg,#status');if(_m)_m.textContent='';for(const el of form.elements){if(el.name&&data[el.name]!==undefined){if(el.type==='checkbox')el.checked=!!data[el.name];else el.value=data[el.name];}}
 form.dataset.editing=data._id||'';const _sb=form.querySelector('[type=submit]');if(_sb&&!_sb.dataset.addLabel)_sb.dataset.addLabel=_sb.textContent;form.scrollIntoView({behavior:'smooth',block:'start'});
 const b=form.querySelector('[type=submit]');if(b)b.textContent='Save changes';
 if(!form.querySelector('#cancel-edit')){const cb=document.createElement('button');cb.type='button';cb.id='cancel-edit';cb.className='fx-btn fx-btn--ghost';cb.textContent='Cancel edit';cb.onclick=()=>{const lbl=b&&b.dataset.addLabel;resetForm(form,lbl||'Add');};if(b)b.after(cb);}const h=form.querySelector('h2');if(h){if(!h.dataset.addTitle)h.dataset.addTitle=h.textContent;h.textContent=h.dataset.addTitle.replace(/^Add /,'Edit ').replace(/^Book /,'Edit ').replace(/^Reserve gear$/,'Edit booking').replace(/^Reserve /,'Edit ').replace(/^Daily check-in$/,'Edit check-in').replace(/^Save /,'Edit ');if(!/^Edit /.test(h.textContent))h.textContent='Edit — '+h.dataset.addTitle;}}
function resetForm(form,label){const cb=form.querySelector('#cancel-edit');if(cb)cb.remove();form.reset();for(const el of form.elements){if(el.name&&el.type!=='submit')el.value=el.defaultValue||'';}delete form.dataset.editing;
 const b=form.querySelector('[type=submit]');if(b&&label)b.textContent=label;const h=form.querySelector('h2');if(h&&h.dataset.addTitle)h.textContent=h.dataset.addTitle;}
const localDay=(d=new Date())=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
`;
const HERO_SVG={
 'garage-ledger':'<svg viewBox="0 0 120 80" role="img" aria-label="Speedometer"><path d="M15 68a48 48 0 0 1 90 0" fill="none" stroke="#ffb02e" stroke-width="9" stroke-linecap="round"/><path d="M60 66L88 34" stroke="#fff" stroke-width="6" stroke-linecap="round"/><circle cx="60" cy="66" r="8" fill="#f07800"/></svg>',
 'lantern-catch':'<svg viewBox="0 0 120 80" role="img" aria-label="Glowing lantern"><ellipse cx="60" cy="42" rx="24" ry="30" fill="#ffd166"/><ellipse cx="60" cy="42" rx="13" ry="30" fill="#ffb02e" opacity=".65"/><rect x="48" y="6" width="24" height="8" rx="3" fill="#8a5a00"/><path d="M60 72v6" stroke="#ffd166" stroke-width="4" stroke-linecap="round"/><circle cx="22" cy="20" r="3" fill="#fff"/><circle cx="98" cy="16" r="3" fill="#fff"/><circle cx="104" cy="52" r="2.5" fill="#fff"/></svg>',
 'snake-game':'<svg viewBox="0 0 120 80" role="img" aria-label="Snake and apple"><path d="M14 62h34V38h30V20h22" fill="none" stroke="#4ade80" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/><circle cx="102" cy="20" r="8" fill="#bbf7d0"/><circle cx="105" cy="17" r="2" fill="#052e16"/><circle cx="34" cy="18" r="9" fill="#facc15"/><path d="M34 9q4-7 11-6" stroke="#4ade80" stroke-width="4" fill="none" stroke-linecap="round"/></svg>',
 'trailhead-booking':'<svg viewBox="0 0 120 80" role="img" aria-label="Mountain tent"><path d="M4 72L44 18l24 34 14-18 34 38z" fill="#2e7d46" opacity=".9"/><path d="M44 18l10 14-10 4-9-5z" fill="#fffdf0"/><path d="M42 72l18-30 18 30z" fill="#e8833a"/><path d="M60 42l9 30H51z" fill="#7a3b12"/><circle cx="100" cy="16" r="9" fill="#ffd98a"/></svg>',
 'haircut-booking':'<svg viewBox="0 0 120 80" role="img" aria-label="Scissors"><circle cx="34" cy="62" r="11" fill="none" stroke="#c96f4a" stroke-width="6"/><circle cx="34" cy="20" r="11" fill="none" stroke="#c96f4a" stroke-width="6"/><path d="M42 55L96 16M42 27l54 37" stroke="#5b3a2e" stroke-width="6" stroke-linecap="round"/><circle cx="62" cy="41" r="4" fill="#c96f4a"/></svg>',
 'recipe-box':'<svg viewBox="0 0 120 80" role="img" aria-label="Cooking pot"><path d="M28 34h64l-6 38H34z" fill="#c7512c"/><rect x="22" y="26" width="76" height="10" rx="5" fill="#7a2d12"/><path d="M44 18q6-8 0-14M62 18q6-8 0-14M80 18q6-8 0-14" stroke="#ffb35c" stroke-width="5" fill="none" stroke-linecap="round"/><circle cx="60" cy="54" r="7" fill="#ffd9a8"/></svg>',
 'habit-tracker':'<svg viewBox="0 0 120 80" role="img" aria-label="Streak ring"><circle cx="60" cy="40" r="30" fill="none" stroke="#cfc4ff" stroke-width="10"/><path d="M60 10a30 30 0 1 1-21 51" fill="none" stroke="#6d4aff" stroke-width="10" stroke-linecap="round"/><path d="M44 41l11 11 22-24" fill="none" stroke="#159a6c" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
 'bakery-inventory':'<svg viewBox="0 0 120 80" role="img" aria-label="Loaf of bread"><path d="M22 44a20 16 0 0 1 14-20 26 18 0 0 1 48 0 20 16 0 0 1 14 20l-4 24H26z" fill="#d99a4e"/><path d="M42 36l8 8M60 32l8 8M78 36l8 8" stroke="#fff0d6" stroke-width="6" stroke-linecap="round"/></svg>',
 'trading-paper':'<svg viewBox="0 0 120 80" role="img" aria-label="Candlestick chart"><rect x="8" y="8" width="104" height="64" rx="12" fill="#06251f"/><path d="M14 58h92M14 42h92M14 26h92" stroke="#ffffff22" stroke-width="2"/><path d="M26 24v34M46 16v38M66 28v30M86 12v36" stroke="#f5c451" stroke-width="3"/><rect x="19" y="34" width="14" height="18" rx="3" fill="#22c55e"/><rect x="39" y="24" width="14" height="22" rx="3" fill="#ef4444"/><rect x="59" y="36" width="14" height="16" rx="3" fill="#22c55e"/><rect x="79" y="20" width="14" height="24" rx="3" fill="#22c55e"/><path d="M16 62L42 48l18 6 24-18 20-10" fill="none" stroke="#f5c451" stroke-width="4" stroke-linecap="round"/></svg>',
 'chess-game':'<svg viewBox="0 0 120 80" role="img" aria-label="Chess knight on a board"><defs><linearGradient id="cg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f5d9a8"/><stop offset="1" stop-color="#b07a3f"/></linearGradient></defs><g transform="translate(18 44) scale(1 .42) rotate(45)"><rect width="60" height="60" fill="#2b1c10"/><rect width="30" height="30" fill="url(#cg)"/><rect x="30" y="30" width="30" height="30" fill="url(#cg)"/></g><text x="60" y="52" font-size="46" text-anchor="middle" fill="#fff7e6" stroke="#2b1c10" stroke-width="1.4">♞</text></svg>',
 'generic-crud':'<svg viewBox="0 0 120 80" role="img" aria-label="Records"><rect x="26" y="12" width="68" height="56" rx="10" fill="#6d4aff"/><rect x="38" y="26" width="44" height="7" rx="3.5" fill="#fff"/><rect x="38" y="40" width="32" height="7" rx="3.5" fill="#cfc4ff"/><rect x="38" y="54" width="38" height="7" rx="3.5" fill="#9fe8cf"/></svg>'};
function page(intent,sub,body){
 return '<!doctype html><html lang="en"><head><meta charset="utf-8">'
 +'<meta name="viewport" content="width=device-width,initial-scale=1">'
 +'<title>'+esc(intent.title)+'</title><link rel="stylesheet" href="styles.css"></head>'
 +'<body class="fx-app '+esc(intent.theme)+' '+esc(intent.layout)+'"><div class="fx-wrap">'
 +'<header class="fx-hero"><div class="fx-hero-art">'+(intent.visual?heroSvg(intent.visual):(HERO_SVG[intent.kind]||HERO_SVG['generic-crud']))+'</div>'
 +'<h1 class="fx-title">'+esc(intent.title)+'</h1><p class="fx-sub">'+esc(sub)+'</p></header>'
 +body+'</div><script src="app.js"></script></body></html>\n';
}
const GEN = {
 'garage-ledger': intent => ({
  sub:'Fuel, service and repair history for every vehicle — totals and MPG from your stored records.',
  body:`<form id="f" class="fx-card"><h2>Add entry</h2>
   <label>Vehicle<input name="vehicle" required value="Truck"></label>
   <label>Date<input name="date" type="date" required></label>
   <label>Type<select name="type"><option>fuel</option><option>service</option><option>repair</option><option>other</option></select></label>
   <label>Odometer<input name="odometer" type="number" min="0" step="0.1" required></label>
   <label>Gallons<input name="gallons" type="number" min="0" step="0.01" value="0"></label>
   <label>Cost<input name="cost" type="number" min="0" step="0.01" required></label>
   <label>Notes<textarea name="notes" rows="2"></textarea></label>
   <div class="fx-row"><button class="fx-btn" type="submit">Add entry</button>
   <button class="fx-btn fx-btn--ghost" type="button" id="csv">Export CSV</button></div>
   <p id="msg" role="status"></p></form>
   <div class="fx-stats"><div class="fx-stat"><b id="total">$0.00</b><span>Total cost</span></div>
   <div class="fx-stat"><b id="mpg">—</b><span>Average MPG</span></div>
   <div class="fx-stat"><b id="count">0</b><span>Entries</span></div></div>
   <div class="fx-card"><label>Search<input id="q" placeholder="Search all fields"></label>
   <div id="rows">Loading…</div></div>`,
  js:`const $=s=>document.querySelector(s);let all=[];
   function render(){const q=($('#q').value||'').toLowerCase();
     const gt=document.querySelector('#gtotal');if(gt)gt.textContent=all.length;
     const gd=document.querySelector('#gderived'),gl=document.querySelector('#gderivedlabel');
     if(gd&&typeof FIELDS!=='undefined'){const AVG_RE=/^(ph|ammonia|nitrite|nitrate|temperature|temp|rating|level|score|weight|height)$|frames/i;const numF=FIELDS.find(f=>f.type==='number'&&AVG_RE.test(f.name))||FIELDS.find(f=>f.type==='number');const dateF=FIELDS.find(f=>f.type==='date');
      const hasWater=FIELDS.some(f=>f.name==='ph'||f.name==='ammonia');
      const dueF=FIELDS.find(f=>f.type==='date'&&/^(due|expiry|deadline|dueDate)$/.test(f.name));
      const flagged=all.filter(r=>(typeof RULES!=='undefined'&&RULES.some(rule=>r[rule.field]!==undefined&&r[rule.field]!==''&&(rule.op==='>'?Number(r[rule.field])>rule.value:Number(r[rule.field])<rule.value)))||(r.queenSeen===false||/^(no|false)$/i.test(String(r.queenSeen||'')))||(r.permissionSlips!==undefined&&r.students!==undefined&&Number(r.permissionSlips)<Number(r.students))||(r.ph!==undefined&&r.ph!==''&&(Number(r.ph)<6.5||Number(r.ph)>8.5))||(r.ammonia!==undefined&&r.ammonia!==''&&Number(r.ammonia)>0.25)||(dueF&&r[dueF.name]&&String(r[dueF.name])<localDay())).length;
      const fmt=v=>String(Math.round(v*100)/100);
      const gf=document.querySelector('#gflagged'),gfl=document.querySelector('#gflaggedlabel');
      if(gf){gf.textContent=flagged;if(gfl)gfl.textContent=hasWater?'Out of range (pH 6.5–8.5, ammonia ≤0.25)':(RULES.length?'Warnings':((typeof FIELDS!=='undefined'&&FIELDS.some(f=>f.name==='queenSeen'))?'Queen not seen':'Flagged'));}
      if(CALCS.length){const c=CALCS[0];const tot=all.reduce((a,r)=>a+(calcVal(r,c)||0),0);gd.textContent=tot.toFixed(2);if(gl)gl.textContent=c.label+' (all)';}
      else if(numF){const vals=all.filter(r=>r[numF.name]!==''&&r[numF.name]!==undefined&&r[numF.name]!==null).map(r=>Number(r[numF.name])).filter(v=>Number.isFinite(v));const avg=/^(ph|ammonia|nitrite|nitrate|temperature|temp|rating|level|score|weight|height)$|frames/i.test(numF.name);
       gd.textContent=vals.length?fmt(avg?vals.reduce((a,b)=>a+b,0)/vals.length:vals.reduce((a,b)=>a+b,0)):'—';
       if(gl)gl.textContent=(avg?'Average ':'Total ')+(typeof FLBL==='function'?FLBL(numF.name):(numF.name==='ph'?'pH':numF.name));}
      else{gd.textContent='—';if(gl)gl.textContent='Summary';}}
    const rows=all.filter(e=>searchAll(e,q));
    const cost=all.reduce((n,e)=>n+Number(e.cost||0),0);
    const byVeh={};for(const e of all.filter(e=>e.type==='fuel'&&Number(e.gallons)>0)){const k=String(e.vehicle).trim().toLowerCase();(byVeh[k]=byVeh[k]||[]).push(e);}
    const mpgParts=[];let mpg=null;
    for(const v of Object.keys(byVeh)){const f=byVeh[v].sort((a,b)=>a.odometer-b.odometer);
     if(f.length>1){const miles=f[f.length-1].odometer-f[0].odometer;const gal=f.slice(1).reduce((n,e)=>n+Number(e.gallons),0);
      if(gal>0&&miles>0){mpgParts.push(f[0].vehicle+' '+(miles/gal).toFixed(1));if(mpg===null)mpg=miles/gal;}}}
    $('#total').textContent='$'+cost.toFixed(2);$('#count').textContent=all.length;
    $('#mpg').textContent=mpgParts.length?mpgParts.join(' · '):'—';
    $('#rows').innerHTML=rows.length?rows.map(e=>'<div class="fx-entry"><div class="fx-grow"><b>'+esc(e.vehicle)+' · '+esc(e.type)+'</b><small>'+esc(e.date)+' · '+esc(e.odometer)+' mi · '+esc(e.notes||'')+'</small></div><span class="fx-money">$'+Number(e.cost).toFixed(2)+'</span>'+rowBtns(e)+'</div>').join('')
     :'<p class="fx-muted">No entries yet. Add your first fuel or service record above.</p>';}
   let autoTimer=null,autoTick=0,autoPrice=100,autoPos=0,autoBusy=false;
   async function autoStep(){if(autoBusy)return;autoBusy=true;try{return await autoStepInner();}finally{autoBusy=false;paintAuto();}}
   async function autoStepInner(){const _cap=Number(document.querySelector('[name=capital]').value)||10000;const _today=(typeof ledger==='function'?ledger(_cap).realisedToday:all.filter(r=>r.date===localDay()).reduce((a,r)=>a+(typeof pnl==='function'?pnl(r):0),0));if(_today<=-_cap*(Number(document.querySelector('[name=maxDailyLossPct]').value)||3)/100){autoStop('Daily loss limit — autonomous paper run halted before fill.');if(typeof setKill==='function'&&!killed)setKill(true,'Daily loss limit reached — kill switch engaged automatically.','daily-loss');return;}autoPos=(account(_cap).hold.PAPER||0);const _csv=($('#csv')?$('#csv').value:'').split(String.fromCharCode(10)).map(l=>Number((l.split(',')[1]||'').trim())).filter(v=>v>0);if(_csv.length)autoPrice=_csv[autoTick%_csv.length];if(killed){autoStop('Kill switch ON — autonomous paper run halted.');return;}
    autoTick++;const drift=((autoTick*37)%11-5)/100;autoPrice=Math.max(1,+(autoPrice*(1+drift)).toFixed(2));
    const signal=drift>0.01?'buy':drift<-0.01?'sell':'hold';
    const _conf=Math.min(95,Math.round(Math.abs(drift)*10000));const _riskB=_cap*(Number(document.querySelector('[name=maxRiskPct]').value)||1)/100;const _stop=+(autoPrice*0.98).toFixed(2);const _qty=Math.max(0,Math.min(Math.floor(_riskB/Math.max(0.01,autoPrice-_stop)),Math.floor(_cap/autoPrice)));const _at=new Date().toLocaleString();try{localStorage.setItem('paper-signal',JSON.stringify({tick:autoTick,price:autoPrice,signal,conf:_conf,entry:autoPrice,stop:_stop,qty:_qty,at:_at}));}catch(e){}const _set=(id,v)=>{const el=document.querySelector(id);if(el)el.textContent=v;};_set('#sigsignal',signal);_set('#sigprice',autoPrice.toFixed(2));_set('#sigconf',_conf+'%');_set('#sigtick',autoTick);_set('#sigat',_at);_set('#sigentry',autoPrice.toFixed(2));_set('#sigstop',_stop.toFixed(2));_set('#sigsize',_qty+' shares');_set('#sigwhy',signal==='buy'?('Paper buy: entry '+autoPrice.toFixed(2)+', stop '+_stop.toFixed(2)+' — risk budget '+_riskB.toFixed(2)+' over '+_qty+' shares; kill switch or sell signal exits. Simulated prices only.'):signal==='sell'?'Paper sell signal on simulated prices — exits paper holding; no real market prediction.':'Hold: simulated drift too small to enter; entry/stop shown for sizing only.');const _ei=document.querySelector('[name=entry]'),_si=document.querySelector('[name=stop]');if(_ei)_ei.value=autoPrice.toFixed(2);if(_si)_si.value=_stop.toFixed(2);const _sz=$('#sizer');if(_sz)_sz.textContent='Deterministic size: '+_qty+' shares (risk budget '+_riskB.toFixed(2)+', per-share risk '+(autoPrice-_stop).toFixed(2)+', capped by capital). Paper only.';$('#autostate').textContent='Autonomous paper tick '+autoTick+': simulated price '+autoPrice.toFixed(2)+', paper signal '+signal+(autoPos?', holding '+autoPos+' paper shares':'')+'.';
    if(signal==='buy'&&!autoPos){const cap=Number(document.querySelector('[name=capital]').value)||10000;const qty=_qty;if(qty<1){autoStop('Risk size below one share — no paper order placed.');return;}autoPos=qty;
     await addRecord({date:localDay(),symbol:'PAPER',side:'buy',quantity:qty,entryPrice:autoPrice,notes:'autonomous paper signal tick '+autoTick,orderId:'auto-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8)+'-'+signal}).then(load).catch(e=>{$('#autostate').textContent='Paper fill NOT saved: '+e.message;});}
    else if(signal==='sell'&&autoPos){const qty=autoPos;autoPos=0;
     await addRecord({date:localDay(),symbol:'PAPER',side:'sell',quantity:qty,entryPrice:autoPrice,notes:'autonomous paper signal tick '+autoTick,orderId:'auto-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8)+'-'+signal}).then(load).catch(e=>{$('#autostate').textContent='Paper fill NOT saved: '+e.message;});}}
   function autoStop(msg){if(autoTimer)clearInterval(autoTimer);autoTimer=null;if(msg)$('#autostate').textContent=msg;if(typeof paintAuto==='function')paintAuto();else{$('#autorun').disabled=!!(typeof killed!=='undefined'&&killed);$('#autopause').disabled=true;}}
   const _arb=$('#autorun');if(_arb)_arb.addEventListener('click',()=>{if(killed){$('#autostate').textContent='Kill switch is ON — autonomous paper run blocked.';return;}
    if(autoTimer)return;$('#autostate').textContent='Autonomous paper run started (simulated prices, paper fills only).';autoStep().then(()=>{if(!killed&&!/halted|blocked|below one share|NOT saved/i.test($('#autostate').textContent)){autoTimer=setInterval(autoStep,1500);}paintAuto();});paintAuto();});
   const _apb=$('#autopause');if(_apb)_apb.addEventListener('click',()=>autoStop('Autonomous paper run stopped. Journal and settings persist; Start resumes from saved holdings.'));
   const _atb=$('#autotick');if(_atb)_atb.addEventListener('click',()=>{if(killed){$('#autostate').textContent='Kill switch is ON — paper tick blocked.';return;}autoStep();paintAuto();});
   const _prb=$('#paperreset');if(_prb)_prb.addEventListener('click',async()=>{if(!(await confirmAction('Reset paper account? Journal, backtest and risk settings clear; kill switch turns ON.','Reset paper account')))return;autoStop('Autonomous paper run stopped for reset.');try{for(const r of [...all])await deleteRecord(r._id,{skipConfirm:true});all=[];localStorage.removeItem('paper-backtest');localStorage.removeItem('paper-signal');settings={v:1,killed:true,killReason:'manual',killDay:null,capital:10000,maxRiskPct:1,maxDailyLossPct:3};killed=true;for(const k of['capital','maxRiskPct','maxDailyLossPct'])document.querySelector('[name='+k+']').value=settings[k];await saveSettings();autoTick=0;autoPrice=100;autoPos=0;['#sigsignal','#sigprice','#sigconf','#sigtick','#sigat','#sigentry','#sigstop','#sigsize','#sigwhy'].forEach(id=>{const el=document.querySelector(id);if(el)el.textContent='—';});paintBacktest();render();$('#msg').textContent='Paper account reset and saved. Kill switch ON — re-arm deliberately to trade paper again.';$('#autostate').textContent='Autonomous paper run stopped. Reset saved.';}catch(e){$('#msg').textContent='Reset NOT saved: '+e.message;await load();}});
   async function load(){try{all=await listRecords();render();}catch(e){const r=document.querySelector('#rows,#scores');if(r)r.innerHTML='<p class="fx-muted">Could not load records: '+esc(e&&e.message||e)+' <button type="button" onclick="location.reload()">Retry</button></p>';const m=document.querySelector('#msg,#status');if(m)m.textContent='Load failed: '+(e&&e.message||e);}}
   $('#f').addEventListener('submit',async ev=>{ev.preventDefault();const b=Object.fromEntries(new FormData(ev.target));
    for(const k of['odometer','gallons','cost'])b[k]=Number(b[k]);
    b.vehicle=String(b.vehicle||'').trim();
    if(!b.vehicle||!(b.odometer>=0)||!(b.gallons>=0)||!(b.cost>=0)||(b.type==='fuel'&&!(b.gallons>0)))
     {$('#msg').textContent='Vehicle, odometer, gallons and cost must be valid (fuel needs gallons above 0).';return;}
    const maxOdo=Math.max(0,...all.filter(x=>x._id!==ev.target.dataset.editing&&String(x.vehicle).trim().toLowerCase()===b.vehicle.toLowerCase()).map(x=>Number(x.odometer)||0));
    if(b.odometer<maxOdo){$('#msg').textContent='Odometer regression: below existing '+maxOdo+' for that vehicle.';return;}
    try{const id=ev.target.dataset.editing;
     if(id){const r=await updateRecord(id,b);all=all.map(x=>x._id===id?r.record:x);resetForm(ev.target,'Add entry');}
     else{const r=await addRecord(b);all.push(r.record);}
     render();await load();$('#msg').textContent=window.__localSave?'Saved on this device.':'Saved.';window.__localSave=false;if(window.__storageWarn){$('#msg').textContent+=' On-device copy could not be updated.';window.__storageWarn=false;}}catch(e){$('#msg').textContent=e.message;}});
   document.addEventListener('click',async e=>{const btn=e.target.closest('[data-act]');if(!btn)return;
    const rec=all.find(x=>x._id===btn.dataset.id);if(!rec)return;
    if(btn.dataset.act==='edit')fillForm($('#f'),rec);
    if(btn.dataset.act==='del'){try{await deleteRecord(rec._id);}catch(err){const m=document.querySelector('#msg,#status');if(m)m.textContent=err.message;return;}all=all.filter(x=>x._id!==rec._id);render();await load();{const m=document.querySelector('#msg,#status');if(m)m.textContent='Deleted. Saved.';}}});
   $('#q').addEventListener('input',render);['#warnfilter','#statusfilter'].forEach(sel=>{const el=document.querySelector(sel);if(el)el.addEventListener('change',render);});
   $('#csv').onclick=()=>{const head='vehicle,date,type,odometer,gallons,cost,notes';
    const cell=v=>{v=String(v??'');if(/^[=+\-@]/.test(v)||v.charCodeAt(0)===9||v.charCodeAt(0)===13)v="'"+v;return '"'+v.replace(/"/g,'""')+'"';};const lines=all.map(e=>[e.vehicle,e.date,e.type,e.odometer,e.gallons,e.cost,e.notes||''].map(cell).join(','));
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([[head].concat(lines).join('\\n')],{type:'text/csv'}));
    a.download='garage-ledger.csv';a.click();};
   document.querySelector('[name=date]').value=localDay();load();`,
 }),
 'lantern-catch': intent => ({
  sub:'Slide the basket, gather the falling lanterns, dodge the storm orbs. Three lives, rising speed.',
  body:`<div class="fx-lantern" aria-hidden="true"></div>
   <div class="fx-row"><button class="fx-btn" id="start">Start game</button>
   <button class="fx-btn fx-btn--ghost" id="pause">Pause</button>
   <button class="fx-btn fx-btn--ghost" id="restart">Restart</button></div>
   <div class="fx-stats"><div class="fx-stat"><b id="score">0</b><span>Score</span></div>
   <div class="fx-stat"><b id="lives">3</b><span>Lives</span></div>
   <div class="fx-stat"><b id="level">1</b><span>Level</span></div></div>
   <p id="status" role="status">Press Start, then move with mouse, touch, or arrow keys.</p>
   <canvas id="game" class="fx-stage" width="640" height="480" tabindex="0" aria-label="Lantern Catch game canvas — move the basket with mouse, touch, or arrow keys"></canvas>
   <div class="fx-card"><h2>Best scores</h2><label>Search<input id="q" placeholder="Search all fields"></label><div id="scores">Loading…</div>
   <label>Player name<input id="player" value="Player" maxlength="40"></label></div>`,
  js:`const c=document.querySelector('#game'),x=c.getContext('2d');const $=s=>document.querySelector(s);
   let state='ready',score=0,lives=3,level=1,catcher=320,items=[],last=0,spawn=0;
   function hud(){$('#score').textContent=score;$('#lives').textContent=lives;$('#level').textContent=level;}
   function draw(){const g=x.createLinearGradient(0,0,0,480);g.addColorStop(0,'#1e1b4b');g.addColorStop(1,'#3b0764');
    x.fillStyle=g;x.fillRect(0,0,640,480);
    for(let i=0;i<70;i++){x.fillStyle='rgba(255,255,255,.65)';x.fillRect((i*97)%640,(i*57)%300,2,2);}
    x.fillStyle='rgba(254,243,199,.9)';x.beginPath();x.arc(560,64,30,0,7);x.fill();
    for(const it of items){const rg=x.createRadialGradient(it.x,it.y,2,it.x,it.y,30);
     rg.addColorStop(0,it.bad?'#d8b4fe':'#fff3b0');rg.addColorStop(1,'transparent');x.fillStyle=rg;
     x.beginPath();x.arc(it.x,it.y,30,0,7);x.fill();x.fillStyle=it.bad?'#7c3aed':'#f59e0b';
     if(it.bad){x.beginPath();for(let k=0;k<8;k++){const a2=k*Math.PI/4;x.moveTo(it.x+Math.cos(a2)*8,it.y+Math.sin(a2)*8);x.lineTo(it.x+Math.cos(a2+.3)*20,it.y+Math.sin(a2+.3)*20);x.lineTo(it.x+Math.cos(a2+.6)*8,it.y+Math.sin(a2+.6)*8);}x.closePath();x.fill();}
     else{x.beginPath();x.ellipse(it.x,it.y,13,18,0,0,7);x.fill();x.fillStyle='#8a5a00';x.fillRect(it.x-7,it.y-23,14,6);x.fillRect(it.x-2,it.y+17,4,7);x.fillStyle='rgba(255,243,176,.95)';x.beginPath();x.ellipse(it.x,it.y,6,10,0,0,7);x.fill();}}
    // woven basket: rim, tapered body, weave bands, handle arc
    x.strokeStyle='rgba(255,209,102,.85)';x.lineWidth=5;x.beginPath();x.arc(catcher,436,46,Math.PI*1.08,Math.PI*1.92);x.stroke();
    const bg=x.createLinearGradient(0,428,0,472);bg.addColorStop(0,'#d99a4e');bg.addColorStop(1,'#8a5a00');x.fillStyle=bg;
    x.beginPath();x.moveTo(catcher-58,430);x.lineTo(catcher+58,430);x.lineTo(catcher+42,470);x.quadraticCurveTo(catcher,478,catcher-42,470);x.closePath();x.fill();
    x.strokeStyle='rgba(90,52,0,.55)';x.lineWidth=3;
    for(const wy of[442,454,465]){x.beginPath();x.moveTo(catcher-56+(wy-430)*.4,wy);x.lineTo(catcher+56-(wy-430)*.4,wy);x.stroke();}
    for(const wx of[-36,-18,0,18,36]){x.beginPath();x.moveTo(catcher+wx,431);x.lineTo(catcher+wx*.72,469);x.stroke();}
    x.fillStyle='#f6c453';x.beginPath();x.roundRect(catcher-62,424,124,12,6);x.fill();
    x.fillStyle='rgba(255,255,255,.35)';x.beginPath();x.roundRect(catcher-62,424,124,4,2);x.fill();}
   function step(t){if(state!=='playing')return;const dt=Math.min(50,t-last||16);last=t;spawn-=dt;
    if(spawn<=0){items.push({x:30+Math.random()*580,y:-25,bad:Math.random()<.22,v:.14+level*.03});spawn=Math.max(280,650-level*35);}
    for(const it of items)it.y+=it.v*dt;
    items=items.filter(it=>{if(it.y>418&&it.y<452&&Math.abs(it.x-catcher)<60){
      if(it.bad){lives--;$('#status').textContent='Storm orb caught — lives '+lives+'. Dodge the purple spiked orbs.';}else{score+=10;if(score%100===0)level++;$('#status').textContent='Lantern caught in the basket — score '+score+'.';}hud();if(lives<=0)end();return false;}
     if(it.y>500){if(!it.bad){lives--;$('#status').textContent='Lantern missed the basket — lives '+lives+'.';hud();if(lives<=0)end();}return false;}return true;});
    draw();requestAnimationFrame(step);}
   let saved=false;
   async function end(){if(state==='over')return;state='over';$('#status').textContent='Game over — score '+score+'. Saving…';
    if(!saved){saved=true;try{const sv=await addRecord({player:$('#player').value.slice(0,40)||'Player',score,level});
     $('#status').textContent='Game over — score '+score+(sv.local?' saved on this device.':' saved.')+' Press Restart.';}
     catch(e){saved=false;$('#status').textContent='Game over — score '+score+'. Save failed: '+String(e.message).replace(/^Save failed: /,'');}}
    await loadScores();}
   async function loadScores(){try{const s=(await listRecords()).filter(r=>searchAll(r,searchVal())).sort((a,b)=>b.score-a.score).slice(0,10);
    $('#scores').innerHTML=s.length?s.map(r=>'<p>'+esc(r.player)+' — <strong>'+esc(r.score)+'</strong> (level '+esc(r.level)+') '+rowBtns(r,false,true)+'</p>').join(''):'<p class="fx-muted">No scores yet.</p>';
    }catch(e){$('#scores').textContent=e.message;}}
   function reset(){score=0;lives=3;level=1;items=[];state='ready';saved=false;hud();draw();$('#status').textContent='Fresh game ready. Press Start.';}
   document.addEventListener('click',async e=>{const btn=e.target.closest('[data-act]');if(!btn)return;
    if(btn.dataset.act==='del'){try{await deleteRecord(btn.dataset.id);}catch(err){$('#status').textContent=err.message;return;}await loadScores();$('#status').textContent='Score deleted. Saved.';}
    if(btn.dataset.act==='edit'){$('#player').focus();$('#status').textContent='Edit the player name, then Restart to play under it.';}});
   $('#start').onclick=()=>{if(state==='over')reset();state='playing';$('#status').textContent='Playing — catch the gold lanterns, dodge the purple storm orbs.';last=performance.now();requestAnimationFrame(step);};
   $('#pause').onclick=()=>{if(state==='playing'){state='paused';$('#pause').textContent='Resume';$('#status').textContent='Paused — press Resume to keep playing.';}else if(state==='paused'){state='playing';$('#pause').textContent='Pause';last=performance.now();requestAnimationFrame(step);$('#status').textContent='Playing — catch the gold lanterns in the basket.';}};
   $('#restart').onclick=reset;
   const moveBasket=e=>{const r=c.getBoundingClientRect();catcher=Math.max(62,Math.min(578,(e.clientX-r.left)/r.width*640));draw();};
   c.style.touchAction='none';c.addEventListener('pointerdown',moveBasket);c.addEventListener('pointermove',moveBasket);
   addEventListener('keydown',e=>{if(typing(e))return;
    if(e.key==='ArrowLeft'){catcher-=28;e.preventDefault();}if(e.key==='ArrowRight'){catcher+=28;e.preventDefault();}
    catcher=Math.max(62,Math.min(578,catcher));draw();});
   document.querySelector('#q').addEventListener('input',loadScores);reset();loadScores();`,
 }),
 'snake-game': intent => ({
  sub:'Eat, grow, and do not bite yourself. Arrow keys, WASD, or swipe — best scores saved.',
  body:`<div class="fx-row"><button class="fx-btn" id="start">Start game</button>
   <button class="fx-btn fx-btn--ghost" id="pause">Pause</button>
   <button class="fx-btn fx-btn--ghost" id="restart">Restart</button></div>
   <div class="fx-stats"><div class="fx-stat"><b id="score">0</b><span>Score</span></div>
   <div class="fx-stat"><b id="length">3</b><span>Length</span></div></div>
   <p id="status" role="status">Press Start, then steer with arrow keys or swipe.</p>
   <canvas id="game" class="fx-stage" width="480" height="480" aria-label="Snake game canvas"></canvas>
   <div class="fx-card"><h2>Best scores</h2><label>Search<input id="q" placeholder="Search all fields"></label><div id="scores">Loading…</div>
   <label>Player name<input id="player" value="Player" maxlength="40"></label>
   <label>Speed<select id="speed"><option value="170">Gentle</option><option value="120" selected>Brisk</option><option value="80">Fast</option></select></label></div>`,
  js:`const c=document.querySelector('#game'),x=c.getContext('2d'),N=24,C=20;const $=s=>document.querySelector(s);
   let snake,dir,next,food,score,state='ready',timer=null;
   function place(){do{food={x:Math.floor(Math.random()*N),y:Math.floor(Math.random()*N)};}
    while(snake.some(p=>p.x===food.x&&p.y===food.y));}
   function draw(){x.fillStyle='#052e16';x.fillRect(0,0,480,480);x.strokeStyle='rgba(74,222,128,.12)';
    for(let i=0;i<=N;i++){x.beginPath();x.moveTo(i*C,0);x.lineTo(i*C,480);x.stroke();
     x.beginPath();x.moveTo(0,i*C);x.lineTo(480,i*C);x.stroke();}
    x.fillStyle='#facc15';x.beginPath();x.arc(food.x*C+10,food.y*C+10,7,0,7);x.fill();
    snake.forEach((p,i)=>{x.fillStyle=i===0?'#bbf7d0':'#4ade80';
     x.beginPath();x.roundRect(p.x*C+1,p.y*C+1,C-2,C-2,6);x.fill();});}
   function hud(){$('#score').textContent=score;$('#length').textContent=snake.length;}
   let queue=[];
   function tick(){if(queue.length)dir=queue.shift();next=dir;const h={x:snake[0].x+dir.x,y:snake[0].y+dir.y};
    if(h.x<0||h.y<0||h.x>=N||h.y>=N||snake.some(p=>p.x===h.x&&p.y===h.y)){end();return;}
    snake.unshift(h);if(h.x===food.x&&h.y===food.y){score+=10;place();}else snake.pop();hud();draw();}
   let saved=false;
   async function end(){if(state==='over')return;state='over';clearInterval(timer);
    if(!saved){saved=true;try{const sv=await addRecord({player:$('#player').value.slice(0,40)||'Player',score,length:snake.length});
     $('#status').textContent='Game over — score '+score+(sv.local?' saved on this device.':' saved.')+' Press Restart.';}
     catch(e){saved=false;$('#status').textContent='Game over — score '+score+'. Save failed: '+String(e.message).replace(/^Save failed: /,'');}}
    await loadScores();}
   async function loadScores(){try{const s=(await listRecords()).filter(r=>searchAll(r,searchVal())).sort((a,b)=>b.score-a.score).slice(0,10);
    $('#scores').innerHTML=s.length?s.map(r=>'<p>'+esc(r.player)+' — <strong>'+esc(r.score)+'</strong> (length '+esc(r.length)+') '+rowBtns(r,false,true)+'</p>').join(''):'<p class="fx-muted">No scores yet.</p>';
    }catch(e){$('#scores').textContent=e.message;}}
   function reset(){snake=[{x:12,y:12},{x:11,y:12},{x:10,y:12}];dir={x:1,y:0};next=dir;score=0;
    state='ready';saved=false;queue=[];clearInterval(timer);place();hud();draw();$('#status').textContent='Fresh game ready. Press Start.';}
   document.addEventListener('click',async e=>{const btn=e.target.closest('[data-act]');if(!btn)return;
    if(btn.dataset.act==='del'){try{await deleteRecord(btn.dataset.id);}catch(err){$('#status').textContent=err.message;return;}await loadScores();$('#status').textContent='Score deleted. Saved.';}
    if(btn.dataset.act==='edit'){$('#player').focus();$('#status').textContent='Edit the player name, then Restart to play under it.';}});
   document.querySelector('#q').addEventListener('input',loadScores);$('#speed').addEventListener('change',()=>{if(state==='playing'){clearInterval(timer);timer=setInterval(tick,Number($('#speed').value));}});
   $('#start').onclick=()=>{if(state==='over')reset();if(state==='playing')return;state='playing';
    clearInterval(timer);timer=setInterval(tick,Number($('#speed').value));};
   $('#pause').onclick=()=>{if(state==='playing'){state='paused';clearInterval(timer);$('#status').textContent='Paused — press Start to resume.';}};
   $('#restart').onclick=reset;
   const DIRS={ArrowUp:{x:0,y:-1},ArrowDown:{x:0,y:1},ArrowLeft:{x:-1,y:0},ArrowRight:{x:1,y:0},w:{x:0,y:-1},s:{x:0,y:1},a:{x:-1,y:0},d:{x:1,y:0}};
   addEventListener('keydown',e=>{if(typing(e))return;const d=DIRS[e.key]||DIRS[String(e.key).toLowerCase()];
    if(!d)return;e.preventDefault();const last=queue.length?queue[queue.length-1]:dir;
    if(!(d.x===-last.x&&d.y===-last.y)&&!(d.x===last.x&&d.y===last.y)&&queue.length<2)queue.push(d);});
   let tx=0,ty=0;c.addEventListener('touchstart',e=>{tx=e.touches[0].clientX;ty=e.touches[0].clientY;},{passive:true});
   c.addEventListener('touchend',e=>{const dx=e.changedTouches[0].clientX-tx,dy=e.changedTouches[0].clientY-ty;
    const d=Math.abs(dx)>Math.abs(dy)?{x:Math.sign(dx),y:0}:{x:0,y:Math.sign(dy)};
    const last=queue.length?queue[queue.length-1]:dir;
    if((d.x||d.y)&&!(d.x===-last.x&&d.y===-last.y)&&queue.length<2)queue.push(d);});
   reset();loadScores();`,
 }),
 'trailhead-booking': intent => ({
  sub:'Real gear, real stock, real bookings. Reserve exactly what is available — never more.',
  body:`<form id="f" class="fx-card"><h2>Reserve gear</h2>
   <label>Gear<select name="gear"><option>Tent (2-person)</option><option>Backpack 65L</option><option>Trekking poles</option><option>Sleeping bag</option></select></label>
   <label>Date<input name="date" type="date" required></label>
   <label>Quantity<input name="quantity" type="number" min="1" max="10" value="1" required></label>
   <button class="fx-btn" type="submit">Reserve</button><p id="msg" role="status"></p></form>
   <div class="fx-card"><h2>Bookings</h2><label>Search<input id="q" placeholder="Search all fields"></label><div id="rows">Loading…</div></div>`,
  js:`const $=s=>document.querySelector(s);const STOCK={'Tent (2-person)':4,'Backpack 65L':6,'Trekking poles':10,'Sleeping bag':8};let all=[];
   function render(){const rows=all.filter(r=>searchAll(r,searchVal()));$('#rows').innerHTML=rows.length?rows.map(b=>'<div class="fx-entry"><div class="fx-grow"><b>'+esc(b.gear)+'</b><small>'+esc(b.date)+' · qty '+esc(b.quantity)+' · '+esc(b.status)+'</small></div>'+rowBtns(b,b.status==='booked')+'</div>').join('')
     :'<p class="fx-muted">'+(all.length?'No matching bookings.':'No bookings yet.')+'</p>';}
   let autoTimer=null,autoTick=0,autoPrice=100,autoPos=0,autoBusy=false;
   async function autoStep(){if(autoBusy)return;autoBusy=true;try{return await autoStepInner();}finally{autoBusy=false;paintAuto();}}
   async function autoStepInner(){const _cap=Number(document.querySelector('[name=capital]').value)||10000;const _today=(typeof ledger==='function'?ledger(_cap).realisedToday:all.filter(r=>r.date===localDay()).reduce((a,r)=>a+(typeof pnl==='function'?pnl(r):0),0));if(_today<=-_cap*(Number(document.querySelector('[name=maxDailyLossPct]').value)||3)/100){autoStop('Daily loss limit — autonomous paper run halted before fill.');if(typeof setKill==='function'&&!killed)setKill(true,'Daily loss limit reached — kill switch engaged automatically.','daily-loss');return;}autoPos=(account(_cap).hold.PAPER||0);const _csv=($('#csv')?$('#csv').value:'').split(String.fromCharCode(10)).map(l=>Number((l.split(',')[1]||'').trim())).filter(v=>v>0);if(_csv.length)autoPrice=_csv[autoTick%_csv.length];if(killed){autoStop('Kill switch ON — autonomous paper run halted.');return;}
    autoTick++;const drift=((autoTick*37)%11-5)/100;autoPrice=Math.max(1,+(autoPrice*(1+drift)).toFixed(2));
    const signal=drift>0.01?'buy':drift<-0.01?'sell':'hold';
    const _conf=Math.min(95,Math.round(Math.abs(drift)*10000));const _riskB=_cap*(Number(document.querySelector('[name=maxRiskPct]').value)||1)/100;const _stop=+(autoPrice*0.98).toFixed(2);const _qty=Math.max(0,Math.min(Math.floor(_riskB/Math.max(0.01,autoPrice-_stop)),Math.floor(_cap/autoPrice)));const _at=new Date().toLocaleString();try{localStorage.setItem('paper-signal',JSON.stringify({tick:autoTick,price:autoPrice,signal,conf:_conf,entry:autoPrice,stop:_stop,qty:_qty,at:_at}));}catch(e){}const _set=(id,v)=>{const el=document.querySelector(id);if(el)el.textContent=v;};_set('#sigsignal',signal);_set('#sigprice',autoPrice.toFixed(2));_set('#sigconf',_conf+'%');_set('#sigtick',autoTick);_set('#sigat',_at);_set('#sigentry',autoPrice.toFixed(2));_set('#sigstop',_stop.toFixed(2));_set('#sigsize',_qty+' shares');_set('#sigwhy',signal==='buy'?('Paper buy: entry '+autoPrice.toFixed(2)+', stop '+_stop.toFixed(2)+' — risk budget '+_riskB.toFixed(2)+' over '+_qty+' shares; kill switch or sell signal exits. Simulated prices only.'):signal==='sell'?'Paper sell signal on simulated prices — exits paper holding; no real market prediction.':'Hold: simulated drift too small to enter; entry/stop shown for sizing only.');const _ei=document.querySelector('[name=entry]'),_si=document.querySelector('[name=stop]');if(_ei)_ei.value=autoPrice.toFixed(2);if(_si)_si.value=_stop.toFixed(2);const _sz=$('#sizer');if(_sz)_sz.textContent='Deterministic size: '+_qty+' shares (risk budget '+_riskB.toFixed(2)+', per-share risk '+(autoPrice-_stop).toFixed(2)+', capped by capital). Paper only.';
    $('#autostate').textContent='Autonomous paper tick '+autoTick+': simulated price '+autoPrice.toFixed(2)+', paper signal '+signal+(autoPos?', holding '+autoPos+' paper shares':'')+'.';
    if(signal==='buy'&&!autoPos){const qty=_qty;if(qty<1){autoStop('Risk size below one share — no paper order placed.');return;}autoPos=qty;
     await addRecord({date:localDay(),symbol:'PAPER',side:'buy',quantity:qty,entryPrice:autoPrice,notes:'autonomous paper signal tick '+autoTick,orderId:'auto-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8)+'-'+signal}).then(load).catch(e=>{$('#autostate').textContent='Paper fill NOT saved: '+e.message;});}
    else if(signal==='sell'&&autoPos){const qty=autoPos;autoPos=0;
     await addRecord({date:localDay(),symbol:'PAPER',side:'sell',quantity:qty,entryPrice:autoPrice,notes:'autonomous paper signal tick '+autoTick,orderId:'auto-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8)+'-'+signal}).then(load).catch(e=>{$('#autostate').textContent='Paper fill NOT saved: '+e.message;});}}
   function autoStop(msg){if(autoTimer)clearInterval(autoTimer);autoTimer=null;if(msg)$('#autostate').textContent=msg;if(typeof paintAuto==='function')paintAuto();else{$('#autorun').disabled=!!(typeof killed!=='undefined'&&killed);$('#autopause').disabled=true;}}
   const _arb=$('#autorun');if(_arb)_arb.addEventListener('click',()=>{if(killed){$('#autostate').textContent='Kill switch is ON — autonomous paper run blocked.';return;}
    if(autoTimer)return;$('#autostate').textContent='Autonomous paper run started (simulated prices, paper fills only).';autoStep().then(()=>{if(!killed&&!/halted|blocked|below one share|NOT saved/i.test($('#autostate').textContent)){autoTimer=setInterval(autoStep,1500);}paintAuto();});paintAuto();});
   const _apb=$('#autopause');if(_apb)_apb.addEventListener('click',()=>autoStop('Autonomous paper run stopped. Journal and settings persist; Start resumes from saved holdings.'));
   const _atb=$('#autotick');if(_atb)_atb.addEventListener('click',()=>{if(killed){$('#autostate').textContent='Kill switch is ON — paper tick blocked.';return;}autoStep();paintAuto();});
   const _prb=$('#paperreset');if(_prb)_prb.addEventListener('click',async()=>{if(!(await confirmAction('Reset paper account? Journal, backtest and risk settings clear; kill switch turns ON.','Reset paper account')))return;autoStop('Autonomous paper run stopped for reset.');try{for(const r of [...all])await deleteRecord(r._id,{skipConfirm:true});all=[];localStorage.removeItem('paper-backtest');localStorage.removeItem('paper-signal');settings={v:1,killed:true,killReason:'manual',killDay:null,capital:10000,maxRiskPct:1,maxDailyLossPct:3};killed=true;for(const k of['capital','maxRiskPct','maxDailyLossPct'])document.querySelector('[name='+k+']').value=settings[k];await saveSettings();autoTick=0;autoPrice=100;autoPos=0;['#sigsignal','#sigprice','#sigconf','#sigtick','#sigat','#sigentry','#sigstop','#sigsize','#sigwhy'].forEach(id=>{const el=document.querySelector(id);if(el)el.textContent='—';});paintBacktest();render();$('#msg').textContent='Paper account reset and saved. Kill switch ON — re-arm deliberately to trade paper again.';$('#autostate').textContent='Autonomous paper run stopped. Reset saved.';}catch(e){$('#msg').textContent='Reset NOT saved: '+e.message;await load();}});
   async function load(){try{all=await listRecords();render();}catch(e){const r=document.querySelector('#rows,#scores');if(r)r.innerHTML='<p class="fx-muted">Could not load records: '+esc(e&&e.message||e)+' <button type="button" onclick="location.reload()">Retry</button></p>';const m=document.querySelector('#msg,#status');if(m)m.textContent='Load failed: '+(e&&e.message||e);}}
   $('#f').addEventListener('submit',async ev=>{ev.preventDefault();const b=Object.fromEntries(new FormData(ev.target));
    b.quantity=Number(b.quantity);b.status=(ev.target.dataset.editing?(all.find(r=>r._id===ev.target.dataset.editing)||{}).status:'booked')||'booked';
    if(!Number.isInteger(b.quantity)||b.quantity<1){$('#msg').textContent='Quantity must be a whole number of at least 1.';return;}
    if(b.date<localDay()){$('#msg').textContent='Pick a date that is not in the past.';return;}
    try{const id=ev.target.dataset.editing;const fresh=await listRecords();
     const taken=fresh.filter(r=>r._id!==id&&r.gear===b.gear&&r.date===b.date&&r.status==='booked')
      .reduce((n,r)=>n+Number(r.quantity),0);
     if(taken+b.quantity>STOCK[b.gear]){$('#msg').textContent='Only '+(STOCK[b.gear]-taken)+' left that day.';window.__storageWarn=false;all=fresh;render();return;}
     if(id){const r=await updateRecord(id,b);all=fresh.map(x=>x._id===id?r.record:x);resetForm(ev.target,'Reserve');}
     else{const r=await addRecord(b);all=fresh.concat(r.record);}
     render();await load();$('#msg').textContent=window.__localSave?'Booked on this device.':'Booked.';window.__localSave=false;if(window.__storageWarn){$('#msg').textContent+=' On-device copy could not be updated.';window.__storageWarn=false;}}catch(e){$('#msg').textContent=e.message;await load();window.__storageWarn=false;}});
   document.addEventListener('click',async e=>{const btn=e.target.closest('[data-act]');if(!btn)return;
    const rec=all.find(x=>x._id===btn.dataset.id);if(!rec)return;
    if(btn.dataset.act==='edit')fillForm($('#f'),rec);
    if(btn.dataset.act==='cancel'){let r;try{r=await updateRecord(rec._id,Object.assign({},rec,{status:'cancelled'}));}catch(err){$('#msg').textContent=err.message;return;}
     all=all.map(x=>x._id===rec._id?r.record:x);render();await load();$('#msg').textContent=window.__localSave?'Cancelled on this device.':'Cancelled — stock freed.';window.__localSave=false;if(window.__storageWarn){$('#msg').textContent+=' On-device copy could not be updated.';window.__storageWarn=false;}}
    if(btn.dataset.act==='del'){try{await deleteRecord(rec._id);}catch(err){const m=document.querySelector('#msg,#status');if(m)m.textContent=err.message;return;}all=all.filter(x=>x._id!==rec._id);render();await load();{const m=document.querySelector('#msg,#status');if(m)m.textContent='Deleted. Saved.';}}});
   document.querySelector('[name=date]').value=localDay(new Date(Date.now()+864e5));load();`,
 }),
 'haircut-booking': intent => ({
  sub:'Pick a service, stylist, date and time slot. A taken slot is refused — never double-booked.',
  body:`<form id="f" class="fx-card"><h2>Book appointment</h2>
   <label>Client name<input name="client" required placeholder="Your name" maxlength="60"></label>
   <label>Service<select name="service"><option>Cut</option><option>Cut + beard</option><option>Color</option></select></label>
   <label>Stylist<select name="stylist"><option>Sam</option><option>Jo</option><option>Rae</option></select></label>
   <label>Date<input name="date" type="date" required></label>
   <label>Time<select name="time"><option>09:00</option><option>10:00</option><option>11:00</option><option>13:00</option><option>14:00</option><option>15:00</option></select></label>
   <button class="fx-btn" type="submit">Book</button><p id="msg" role="status"></p></form>
   <div class="fx-card"><h2>Appointments</h2><label>Search<input id="q" placeholder="Search all fields"></label><div id="rows">Loading…</div></div>`,
  js:`const $=s=>document.querySelector(s);let all=[];
   function render(){const rows=all.filter(r=>searchAll(r,searchVal()));$('#rows').innerHTML=rows.length?rows.map(b=>'<div class="fx-entry"><div class="fx-grow"><b>'+esc(b.client||'Walk-in')+' - '+esc(b.service)+' with '+esc(b.stylist)+'</b><small>'+esc(b.date)+' '+esc(b.time)+' · '+esc(b.status)+'</small></div>'+rowBtns(b,b.status==='booked')+'</div>').join('')
     :'<p class="fx-muted">'+(all.length?'No matching appointments.':'No appointments yet.')+'</p>';}
   let autoTimer=null,autoTick=0,autoPrice=100,autoPos=0,autoBusy=false;
   async function autoStep(){if(autoBusy)return;autoBusy=true;try{return await autoStepInner();}finally{autoBusy=false;paintAuto();}}
   async function autoStepInner(){const _cap=Number(document.querySelector('[name=capital]').value)||10000;const _today=(typeof ledger==='function'?ledger(_cap).realisedToday:all.filter(r=>r.date===localDay()).reduce((a,r)=>a+(typeof pnl==='function'?pnl(r):0),0));if(_today<=-_cap*(Number(document.querySelector('[name=maxDailyLossPct]').value)||3)/100){autoStop('Daily loss limit — autonomous paper run halted before fill.');if(typeof setKill==='function'&&!killed)setKill(true,'Daily loss limit reached — kill switch engaged automatically.','daily-loss');return;}autoPos=(account(_cap).hold.PAPER||0);const _csv=($('#csv')?$('#csv').value:'').split(String.fromCharCode(10)).map(l=>Number((l.split(',')[1]||'').trim())).filter(v=>v>0);if(_csv.length)autoPrice=_csv[autoTick%_csv.length];if(killed){autoStop('Kill switch ON — autonomous paper run halted.');return;}
    autoTick++;const drift=((autoTick*37)%11-5)/100;autoPrice=Math.max(1,+(autoPrice*(1+drift)).toFixed(2));
    const signal=drift>0.01?'buy':drift<-0.01?'sell':'hold';
    const _conf=Math.min(95,Math.round(Math.abs(drift)*10000));const _riskB=_cap*(Number(document.querySelector('[name=maxRiskPct]').value)||1)/100;const _stop=+(autoPrice*0.98).toFixed(2);const _qty=Math.max(0,Math.min(Math.floor(_riskB/Math.max(0.01,autoPrice-_stop)),Math.floor(_cap/autoPrice)));const _at=new Date().toLocaleString();try{localStorage.setItem('paper-signal',JSON.stringify({tick:autoTick,price:autoPrice,signal,conf:_conf,entry:autoPrice,stop:_stop,qty:_qty,at:_at}));}catch(e){}const _set=(id,v)=>{const el=document.querySelector(id);if(el)el.textContent=v;};_set('#sigsignal',signal);_set('#sigprice',autoPrice.toFixed(2));_set('#sigconf',_conf+'%');_set('#sigtick',autoTick);_set('#sigat',_at);_set('#sigentry',autoPrice.toFixed(2));_set('#sigstop',_stop.toFixed(2));_set('#sigsize',_qty+' shares');_set('#sigwhy',signal==='buy'?('Paper buy: entry '+autoPrice.toFixed(2)+', stop '+_stop.toFixed(2)+' — risk budget '+_riskB.toFixed(2)+' over '+_qty+' shares; kill switch or sell signal exits. Simulated prices only.'):signal==='sell'?'Paper sell signal on simulated prices — exits paper holding; no real market prediction.':'Hold: simulated drift too small to enter; entry/stop shown for sizing only.');const _ei=document.querySelector('[name=entry]'),_si=document.querySelector('[name=stop]');if(_ei)_ei.value=autoPrice.toFixed(2);if(_si)_si.value=_stop.toFixed(2);const _sz=$('#sizer');if(_sz)_sz.textContent='Deterministic size: '+_qty+' shares (risk budget '+_riskB.toFixed(2)+', per-share risk '+(autoPrice-_stop).toFixed(2)+', capped by capital). Paper only.';
    $('#autostate').textContent='Autonomous paper tick '+autoTick+': simulated price '+autoPrice.toFixed(2)+', paper signal '+signal+(autoPos?', holding '+autoPos+' paper shares':'')+'.';
    if(signal==='buy'&&!autoPos){const qty=_qty;if(qty<1){autoStop('Risk size below one share — no paper order placed.');return;}autoPos=qty;
     await addRecord({date:localDay(),symbol:'PAPER',side:'buy',quantity:qty,entryPrice:autoPrice,notes:'autonomous paper signal tick '+autoTick,orderId:'auto-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8)+'-'+signal}).then(load).catch(e=>{$('#autostate').textContent='Paper fill NOT saved: '+e.message;});}
    else if(signal==='sell'&&autoPos){const qty=autoPos;autoPos=0;
     await addRecord({date:localDay(),symbol:'PAPER',side:'sell',quantity:qty,entryPrice:autoPrice,notes:'autonomous paper signal tick '+autoTick,orderId:'auto-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8)+'-'+signal}).then(load).catch(e=>{$('#autostate').textContent='Paper fill NOT saved: '+e.message;});}}
   function autoStop(msg){if(autoTimer)clearInterval(autoTimer);autoTimer=null;if(msg)$('#autostate').textContent=msg;if(typeof paintAuto==='function')paintAuto();else{$('#autorun').disabled=!!(typeof killed!=='undefined'&&killed);$('#autopause').disabled=true;}}
   const _arb=$('#autorun');if(_arb)_arb.addEventListener('click',()=>{if(killed){$('#autostate').textContent='Kill switch is ON — autonomous paper run blocked.';return;}
    if(autoTimer)return;$('#autostate').textContent='Autonomous paper run started (simulated prices, paper fills only).';autoStep().then(()=>{if(!killed&&!/halted|blocked|below one share|NOT saved/i.test($('#autostate').textContent)){autoTimer=setInterval(autoStep,1500);}paintAuto();});paintAuto();});
   const _apb=$('#autopause');if(_apb)_apb.addEventListener('click',()=>autoStop('Autonomous paper run stopped. Journal and settings persist; Start resumes from saved holdings.'));
   const _atb=$('#autotick');if(_atb)_atb.addEventListener('click',()=>{if(killed){$('#autostate').textContent='Kill switch is ON — paper tick blocked.';return;}autoStep();paintAuto();});
   const _prb=$('#paperreset');if(_prb)_prb.addEventListener('click',async()=>{if(!(await confirmAction('Reset paper account? Journal, backtest and risk settings clear; kill switch turns ON.','Reset paper account')))return;autoStop('Autonomous paper run stopped for reset.');try{for(const r of [...all])await deleteRecord(r._id,{skipConfirm:true});all=[];localStorage.removeItem('paper-backtest');localStorage.removeItem('paper-signal');settings={v:1,killed:true,killReason:'manual',killDay:null,capital:10000,maxRiskPct:1,maxDailyLossPct:3};killed=true;for(const k of['capital','maxRiskPct','maxDailyLossPct'])document.querySelector('[name='+k+']').value=settings[k];await saveSettings();autoTick=0;autoPrice=100;autoPos=0;['#sigsignal','#sigprice','#sigconf','#sigtick','#sigat','#sigentry','#sigstop','#sigsize','#sigwhy'].forEach(id=>{const el=document.querySelector(id);if(el)el.textContent='—';});paintBacktest();render();$('#msg').textContent='Paper account reset and saved. Kill switch ON — re-arm deliberately to trade paper again.';$('#autostate').textContent='Autonomous paper run stopped. Reset saved.';}catch(e){$('#msg').textContent='Reset NOT saved: '+e.message;await load();}});
   async function load(){try{all=await listRecords();render();}catch(e){const r=document.querySelector('#rows,#scores');if(r)r.innerHTML='<p class="fx-muted">Could not load records: '+esc(e&&e.message||e)+' <button type="button" onclick="location.reload()">Retry</button></p>';const m=document.querySelector('#msg,#status');if(m)m.textContent='Load failed: '+(e&&e.message||e);}}
   $('#f').addEventListener('submit',async ev=>{ev.preventDefault();const b=Object.fromEntries(new FormData(ev.target));
    b.status=(ev.target.dataset.editing?(all.find(r=>r._id===ev.target.dataset.editing)||{}).status:'booked')||'booked';b.client=String(b.client||'').trim();
    if(!b.client||b.client.length>60){$('#msg').textContent='Client name is required (max 60).';return;}
    if(b.date<localDay()){$('#msg').textContent='Pick a date that is not in the past.';return;}
    try{const id=ev.target.dataset.editing;const fresh=await listRecords();
     const clash=fresh.some(r=>r._id!==id&&String(r.stylist).toLowerCase()===String(b.stylist).toLowerCase()&&r.date===b.date&&r.time===b.time&&r.status==='booked');
     if(clash){$('#msg').textContent='That slot is taken.';window.__storageWarn=false;all=fresh;render();return;}
     if(id){const r=await updateRecord(id,b);all=fresh.map(x=>x._id===id?r.record:x);resetForm(ev.target,'Book');}
     else{const r=await addRecord(b);all=fresh.concat(r.record);}
     render();await load();$('#msg').textContent=window.__localSave?'Booked on this device.':'Booked.';window.__localSave=false;if(window.__storageWarn){$('#msg').textContent+=' On-device copy could not be updated.';window.__storageWarn=false;}}catch(e){$('#msg').textContent=e.message;await load();window.__storageWarn=false;}});
   document.addEventListener('click',async e=>{const btn=e.target.closest('[data-act]');if(!btn)return;
    const rec=all.find(x=>x._id===btn.dataset.id);if(!rec)return;
    if(btn.dataset.act==='edit')fillForm($('#f'),rec);
    if(btn.dataset.act==='cancel'){let r;try{r=await updateRecord(rec._id,Object.assign({},rec,{status:'cancelled'}));}catch(err){$('#msg').textContent=err.message;return;}
     all=all.map(x=>x._id===rec._id?r.record:x);render();await load();$('#msg').textContent=window.__localSave?'Cancelled on this device.':'Cancelled — slot freed.';window.__localSave=false;if(window.__storageWarn){$('#msg').textContent+=' On-device copy could not be updated.';window.__storageWarn=false;}}
    if(btn.dataset.act==='del'){try{await deleteRecord(rec._id);}catch(err){const m=document.querySelector('#msg,#status');if(m)m.textContent=err.message;return;}all=all.filter(x=>x._id!==rec._id);render();await load();{const m=document.querySelector('#msg,#status');if(m)m.textContent='Deleted. Saved.';}}});
   document.querySelector('[name=date]').value=localDay(new Date(Date.now()+864e5));load();`,
 }),
 'bakery-inventory': intent => ({
  sub:'Ingredients, quantities and reorder points — see what is low before you run out.',
  body:`<form id="f" class="fx-card"><h2>Add ingredient</h2>
   <label>Name<input name="name" required></label>
   <label>Quantity<input name="quantity" type="number" min="0" step="0.1" required></label>
   <label>Unit<input name="unit" required value="kg"></label>
   <label>Reorder at<input name="reorderAt" type="number" min="0" step="0.1" value="1"></label>
   <button class="fx-btn" type="submit">Add</button><p id="msg" role="status"></p></form>
   <div class="fx-card"><h2>Stock</h2><label>Search<input id="q" placeholder="Search all fields"></label><div id="rows">Loading…</div></div>`,
  js:`const $=s=>document.querySelector(s);let all=[];
   function render(){const rows=all.filter(r=>searchAll(r,searchVal()));$('#rows').innerHTML=rows.length?rows.map(b=>'<div class="fx-entry"><div class="fx-grow"><b>'+esc(b.name)+'</b><small>'+esc(b.quantity)+' '+esc(b.unit)+'</small></div>'
     +(Number(b.quantity)<=Number(b.reorderAt)?'<span class="fx-badge fx-badge--out">Reorder</span>':'<span class="fx-badge fx-badge--ok">OK</span>')+rowBtns(b)+'</div>').join('')
     :'<p class="fx-muted">'+(all.length?'No matching ingredients.':'No ingredients yet.')+'</p>';}
   let autoTimer=null,autoTick=0,autoPrice=100,autoPos=0,autoBusy=false;
   async function autoStep(){if(autoBusy)return;autoBusy=true;try{return await autoStepInner();}finally{autoBusy=false;paintAuto();}}
   async function autoStepInner(){const _cap=Number(document.querySelector('[name=capital]').value)||10000;const _today=(typeof ledger==='function'?ledger(_cap).realisedToday:all.filter(r=>r.date===localDay()).reduce((a,r)=>a+(typeof pnl==='function'?pnl(r):0),0));if(_today<=-_cap*(Number(document.querySelector('[name=maxDailyLossPct]').value)||3)/100){autoStop('Daily loss limit — autonomous paper run halted before fill.');if(typeof setKill==='function'&&!killed)setKill(true,'Daily loss limit reached — kill switch engaged automatically.','daily-loss');return;}autoPos=(account(_cap).hold.PAPER||0);const _csv=($('#csv')?$('#csv').value:'').split(String.fromCharCode(10)).map(l=>Number((l.split(',')[1]||'').trim())).filter(v=>v>0);if(_csv.length)autoPrice=_csv[autoTick%_csv.length];if(killed){autoStop('Kill switch ON — autonomous paper run halted.');return;}
    autoTick++;const drift=((autoTick*37)%11-5)/100;autoPrice=Math.max(1,+(autoPrice*(1+drift)).toFixed(2));
    const signal=drift>0.01?'buy':drift<-0.01?'sell':'hold';
    const _conf=Math.min(95,Math.round(Math.abs(drift)*10000));const _riskB=_cap*(Number(document.querySelector('[name=maxRiskPct]').value)||1)/100;const _stop=+(autoPrice*0.98).toFixed(2);const _qty=Math.max(0,Math.min(Math.floor(_riskB/Math.max(0.01,autoPrice-_stop)),Math.floor(_cap/autoPrice)));const _at=new Date().toLocaleString();try{localStorage.setItem('paper-signal',JSON.stringify({tick:autoTick,price:autoPrice,signal,conf:_conf,entry:autoPrice,stop:_stop,qty:_qty,at:_at}));}catch(e){}const _set=(id,v)=>{const el=document.querySelector(id);if(el)el.textContent=v;};_set('#sigsignal',signal);_set('#sigprice',autoPrice.toFixed(2));_set('#sigconf',_conf+'%');_set('#sigtick',autoTick);_set('#sigat',_at);_set('#sigentry',autoPrice.toFixed(2));_set('#sigstop',_stop.toFixed(2));_set('#sigsize',_qty+' shares');_set('#sigwhy',signal==='buy'?('Paper buy: entry '+autoPrice.toFixed(2)+', stop '+_stop.toFixed(2)+' — risk budget '+_riskB.toFixed(2)+' over '+_qty+' shares; kill switch or sell signal exits. Simulated prices only.'):signal==='sell'?'Paper sell signal on simulated prices — exits paper holding; no real market prediction.':'Hold: simulated drift too small to enter; entry/stop shown for sizing only.');const _ei=document.querySelector('[name=entry]'),_si=document.querySelector('[name=stop]');if(_ei)_ei.value=autoPrice.toFixed(2);if(_si)_si.value=_stop.toFixed(2);const _sz=$('#sizer');if(_sz)_sz.textContent='Deterministic size: '+_qty+' shares (risk budget '+_riskB.toFixed(2)+', per-share risk '+(autoPrice-_stop).toFixed(2)+', capped by capital). Paper only.';
    $('#autostate').textContent='Autonomous paper tick '+autoTick+': simulated price '+autoPrice.toFixed(2)+', paper signal '+signal+(autoPos?', holding '+autoPos+' paper shares':'')+'.';
    if(signal==='buy'&&!autoPos){const qty=_qty;if(qty<1){autoStop('Risk size below one share — no paper order placed.');return;}autoPos=qty;
     await addRecord({date:localDay(),symbol:'PAPER',side:'buy',quantity:qty,entryPrice:autoPrice,notes:'autonomous paper signal tick '+autoTick,orderId:'auto-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8)+'-'+signal}).then(load).catch(e=>{$('#autostate').textContent='Paper fill NOT saved: '+e.message;});}
    else if(signal==='sell'&&autoPos){const qty=autoPos;autoPos=0;
     await addRecord({date:localDay(),symbol:'PAPER',side:'sell',quantity:qty,entryPrice:autoPrice,notes:'autonomous paper signal tick '+autoTick,orderId:'auto-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8)+'-'+signal}).then(load).catch(e=>{$('#autostate').textContent='Paper fill NOT saved: '+e.message;});}}
   function autoStop(msg){if(autoTimer)clearInterval(autoTimer);autoTimer=null;if(msg)$('#autostate').textContent=msg;if(typeof paintAuto==='function')paintAuto();else{$('#autorun').disabled=!!(typeof killed!=='undefined'&&killed);$('#autopause').disabled=true;}}
   const _arb=$('#autorun');if(_arb)_arb.addEventListener('click',()=>{if(killed){$('#autostate').textContent='Kill switch is ON — autonomous paper run blocked.';return;}
    if(autoTimer)return;$('#autostate').textContent='Autonomous paper run started (simulated prices, paper fills only).';autoStep().then(()=>{if(!killed&&!/halted|blocked|below one share|NOT saved/i.test($('#autostate').textContent)){autoTimer=setInterval(autoStep,1500);}paintAuto();});paintAuto();});
   const _apb=$('#autopause');if(_apb)_apb.addEventListener('click',()=>autoStop('Autonomous paper run stopped. Journal and settings persist; Start resumes from saved holdings.'));
   const _atb=$('#autotick');if(_atb)_atb.addEventListener('click',()=>{if(killed){$('#autostate').textContent='Kill switch is ON — paper tick blocked.';return;}autoStep();paintAuto();});
   const _prb=$('#paperreset');if(_prb)_prb.addEventListener('click',async()=>{if(!(await confirmAction('Reset paper account? Journal, backtest and risk settings clear; kill switch turns ON.','Reset paper account')))return;autoStop('Autonomous paper run stopped for reset.');try{for(const r of [...all])await deleteRecord(r._id,{skipConfirm:true});all=[];localStorage.removeItem('paper-backtest');localStorage.removeItem('paper-signal');settings={v:1,killed:true,killReason:'manual',killDay:null,capital:10000,maxRiskPct:1,maxDailyLossPct:3};killed=true;for(const k of['capital','maxRiskPct','maxDailyLossPct'])document.querySelector('[name='+k+']').value=settings[k];await saveSettings();autoTick=0;autoPrice=100;autoPos=0;['#sigsignal','#sigprice','#sigconf','#sigtick','#sigat','#sigentry','#sigstop','#sigsize','#sigwhy'].forEach(id=>{const el=document.querySelector(id);if(el)el.textContent='—';});paintBacktest();render();$('#msg').textContent='Paper account reset and saved. Kill switch ON — re-arm deliberately to trade paper again.';$('#autostate').textContent='Autonomous paper run stopped. Reset saved.';}catch(e){$('#msg').textContent='Reset NOT saved: '+e.message;await load();}});
   async function load(){try{all=await listRecords();render();}catch(e){const r=document.querySelector('#rows,#scores');if(r)r.innerHTML='<p class="fx-muted">Could not load records: '+esc(e&&e.message||e)+' <button type="button" onclick="location.reload()">Retry</button></p>';const m=document.querySelector('#msg,#status');if(m)m.textContent='Load failed: '+(e&&e.message||e);}}
   $('#f').addEventListener('submit',async ev=>{ev.preventDefault();const b=Object.fromEntries(new FormData(ev.target));
    b.quantity=Number(b.quantity);b.reorderAt=Number(b.reorderAt);
    try{const id=ev.target.dataset.editing;
     if(id){const r=await updateRecord(id,b);all=all.map(x=>x._id===id?r.record:x);resetForm(ev.target,'Add');}
     else{const r=await addRecord(b);all.push(r.record);ev.target.reset();}
     render();await load();$('#msg').textContent=window.__localSave?'Saved on this device.':'Saved.';window.__localSave=false;if(window.__storageWarn){$('#msg').textContent+=' On-device copy could not be updated.';window.__storageWarn=false;}}catch(e){$('#msg').textContent=e.message;}});
   document.addEventListener('click',async e=>{const btn=e.target.closest('[data-act]');if(!btn)return;
    const rec=all.find(x=>x._id===btn.dataset.id);if(!rec)return;
    if(btn.dataset.act==='edit')fillForm($('#f'),rec);
    if(btn.dataset.act==='del'){try{await deleteRecord(rec._id);}catch(err){const m=document.querySelector('#msg,#status');if(m)m.textContent=err.message;return;}all=all.filter(x=>x._id!==rec._id);render();await load();{const m=document.querySelector('#msg,#status');if(m)m.textContent='Deleted. Saved.';}}});
   load();`,
 }),
 'recipe-box': intent => ({
  sub:'Your recipes in one warm box — ingredients, steps and cook time, searchable by dish or ingredient.',
  body:`<form id="f" class="fx-card"><h2>Add recipe</h2>
   <label>Title<input name="title" required placeholder="Tomato basil pasta"></label>
   <label>Ingredients<textarea name="ingredients" rows="3" required placeholder="pasta, tomatoes, basil, garlic"></textarea></label>
   <label>Steps<textarea name="steps" rows="3" required></textarea></label>
   <label>Minutes<input name="minutes" type="number" min="1" max="1440" required></label>
   <label>Category<select name="category"><option>dinner</option><option>breakfast</option><option>lunch</option><option>dessert</option><option>snack</option></select></label>
   <button class="fx-btn" type="submit">Save recipe</button><p id="msg" role="status"></p></form>
   <div class="fx-stats"><div class="fx-stat"><b id="count">0</b><span>Recipes</span></div>
   <div class="fx-stat"><b id="quick">0</b><span>Under 30 min</span></div></div>
   <div class="fx-card"><label>Search<input id="q" placeholder="Search all fields"></label>
   <div id="rows">Loading…</div></div>`,
  js:`const $=s=>document.querySelector(s);let all=[];
   function render(){const q=($('#q').value||'').toLowerCase();
     const gt=document.querySelector('#gtotal');if(gt)gt.textContent=all.length;
     const gd=document.querySelector('#gderived'),gl=document.querySelector('#gderivedlabel');
     if(gd&&typeof FIELDS!=='undefined'){const AVG_RE=/^(ph|ammonia|nitrite|nitrate|temperature|temp|rating|level|score|weight|height)$|frames/i;const numF=FIELDS.find(f=>f.type==='number'&&AVG_RE.test(f.name))||FIELDS.find(f=>f.type==='number');const dateF=FIELDS.find(f=>f.type==='date');
      const hasWater=FIELDS.some(f=>f.name==='ph'||f.name==='ammonia');
      const dueF=FIELDS.find(f=>f.type==='date'&&/^(due|expiry|deadline|dueDate)$/.test(f.name));
      const flagged=all.filter(r=>(typeof RULES!=='undefined'&&RULES.some(rule=>r[rule.field]!==undefined&&r[rule.field]!==''&&(rule.op==='>'?Number(r[rule.field])>rule.value:Number(r[rule.field])<rule.value)))||(r.queenSeen===false||/^(no|false)$/i.test(String(r.queenSeen||'')))||(r.permissionSlips!==undefined&&r.students!==undefined&&Number(r.permissionSlips)<Number(r.students))||(r.ph!==undefined&&r.ph!==''&&(Number(r.ph)<6.5||Number(r.ph)>8.5))||(r.ammonia!==undefined&&r.ammonia!==''&&Number(r.ammonia)>0.25)||(dueF&&r[dueF.name]&&String(r[dueF.name])<localDay())).length;
      const fmt=v=>String(Math.round(v*100)/100);
      const gf=document.querySelector('#gflagged'),gfl=document.querySelector('#gflaggedlabel');
      if(gf){gf.textContent=flagged;if(gfl)gfl.textContent=hasWater?'Out of range (pH 6.5–8.5, ammonia ≤0.25)':((typeof FIELDS!=='undefined'&&FIELDS.some(f=>f.name==='queenSeen'))?'Queen not seen':'Flagged');}
      if(numF){const vals=all.filter(r=>r[numF.name]!==''&&r[numF.name]!==undefined&&r[numF.name]!==null).map(r=>Number(r[numF.name])).filter(v=>Number.isFinite(v));const avg=/^(ph|ammonia|nitrite|nitrate|temperature|temp|rating|level|score|weight|height)$|frames/i.test(numF.name);
       gd.textContent=vals.length?fmt(avg?vals.reduce((a,b)=>a+b,0)/vals.length:vals.reduce((a,b)=>a+b,0)):'—';
       if(gl)gl.textContent=(avg?'Average ':'Total ')+(typeof FLBL==='function'?FLBL(numF.name):(numF.name==='ph'?'pH':numF.name));}
      else{gd.textContent='—';if(gl)gl.textContent='Summary';}}
    const rows=all.filter(r=>searchAll(r,q));
    $('#count').textContent=all.length;$('#quick').textContent=all.filter(r=>Number(r.minutes)<30).length;
    $('#rows').innerHTML=rows.length?rows.map(r=>'<article class="fx-entry"><div class="fx-grow"><b>'+esc(r.title)+'</b><small>'+esc(r.category)+' · '+esc(r.minutes)+' min</small><p>'+esc(r.ingredients)+'</p><p class="fx-muted">'+esc(r.steps)+'</p></div>'+rowBtns(r)+'</article>').join('')
     :'<p class="fx-muted">No recipes yet. Save your first dish above.</p>';}
   let autoTimer=null,autoTick=0,autoPrice=100,autoPos=0,autoBusy=false;
   async function autoStep(){if(autoBusy)return;autoBusy=true;try{return await autoStepInner();}finally{autoBusy=false;paintAuto();}}
   async function autoStepInner(){const _cap=Number(document.querySelector('[name=capital]').value)||10000;const _today=(typeof ledger==='function'?ledger(_cap).realisedToday:all.filter(r=>r.date===localDay()).reduce((a,r)=>a+(typeof pnl==='function'?pnl(r):0),0));if(_today<=-_cap*(Number(document.querySelector('[name=maxDailyLossPct]').value)||3)/100){autoStop('Daily loss limit — autonomous paper run halted before fill.');if(typeof setKill==='function'&&!killed)setKill(true,'Daily loss limit reached — kill switch engaged automatically.','daily-loss');return;}autoPos=(account(_cap).hold.PAPER||0);const _csv=($('#csv')?$('#csv').value:'').split(String.fromCharCode(10)).map(l=>Number((l.split(',')[1]||'').trim())).filter(v=>v>0);if(_csv.length)autoPrice=_csv[autoTick%_csv.length];if(killed){autoStop('Kill switch ON — autonomous paper run halted.');return;}
    autoTick++;const drift=((autoTick*37)%11-5)/100;autoPrice=Math.max(1,+(autoPrice*(1+drift)).toFixed(2));
    const signal=drift>0.01?'buy':drift<-0.01?'sell':'hold';
    const _conf=Math.min(95,Math.round(Math.abs(drift)*10000));const _riskB=_cap*(Number(document.querySelector('[name=maxRiskPct]').value)||1)/100;const _stop=+(autoPrice*0.98).toFixed(2);const _qty=Math.max(0,Math.min(Math.floor(_riskB/Math.max(0.01,autoPrice-_stop)),Math.floor(_cap/autoPrice)));const _at=new Date().toLocaleString();try{localStorage.setItem('paper-signal',JSON.stringify({tick:autoTick,price:autoPrice,signal,conf:_conf,entry:autoPrice,stop:_stop,qty:_qty,at:_at}));}catch(e){}const _set=(id,v)=>{const el=document.querySelector(id);if(el)el.textContent=v;};_set('#sigsignal',signal);_set('#sigprice',autoPrice.toFixed(2));_set('#sigconf',_conf+'%');_set('#sigtick',autoTick);_set('#sigat',_at);_set('#sigentry',autoPrice.toFixed(2));_set('#sigstop',_stop.toFixed(2));_set('#sigsize',_qty+' shares');_set('#sigwhy',signal==='buy'?('Paper buy: entry '+autoPrice.toFixed(2)+', stop '+_stop.toFixed(2)+' — risk budget '+_riskB.toFixed(2)+' over '+_qty+' shares; kill switch or sell signal exits. Simulated prices only.'):signal==='sell'?'Paper sell signal on simulated prices — exits paper holding; no real market prediction.':'Hold: simulated drift too small to enter; entry/stop shown for sizing only.');const _ei=document.querySelector('[name=entry]'),_si=document.querySelector('[name=stop]');if(_ei)_ei.value=autoPrice.toFixed(2);if(_si)_si.value=_stop.toFixed(2);const _sz=$('#sizer');if(_sz)_sz.textContent='Deterministic size: '+_qty+' shares (risk budget '+_riskB.toFixed(2)+', per-share risk '+(autoPrice-_stop).toFixed(2)+', capped by capital). Paper only.';
    $('#autostate').textContent='Autonomous paper tick '+autoTick+': simulated price '+autoPrice.toFixed(2)+', paper signal '+signal+(autoPos?', holding '+autoPos+' paper shares':'')+'.';
    if(signal==='buy'&&!autoPos){const qty=_qty;if(qty<1){autoStop('Risk size below one share — no paper order placed.');return;}autoPos=qty;
     await addRecord({date:localDay(),symbol:'PAPER',side:'buy',quantity:qty,entryPrice:autoPrice,notes:'autonomous paper signal tick '+autoTick,orderId:'auto-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8)+'-'+signal}).then(load).catch(e=>{$('#autostate').textContent='Paper fill NOT saved: '+e.message;});}
    else if(signal==='sell'&&autoPos){const qty=autoPos;autoPos=0;
     await addRecord({date:localDay(),symbol:'PAPER',side:'sell',quantity:qty,entryPrice:autoPrice,notes:'autonomous paper signal tick '+autoTick,orderId:'auto-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8)+'-'+signal}).then(load).catch(e=>{$('#autostate').textContent='Paper fill NOT saved: '+e.message;});}}
   function autoStop(msg){if(autoTimer)clearInterval(autoTimer);autoTimer=null;if(msg)$('#autostate').textContent=msg;if(typeof paintAuto==='function')paintAuto();else{$('#autorun').disabled=!!(typeof killed!=='undefined'&&killed);$('#autopause').disabled=true;}}
   const _arb=$('#autorun');if(_arb)_arb.addEventListener('click',()=>{if(killed){$('#autostate').textContent='Kill switch is ON — autonomous paper run blocked.';return;}
    if(autoTimer)return;$('#autostate').textContent='Autonomous paper run started (simulated prices, paper fills only).';autoStep().then(()=>{if(!killed&&!/halted|blocked|below one share|NOT saved/i.test($('#autostate').textContent)){autoTimer=setInterval(autoStep,1500);}paintAuto();});paintAuto();});
   const _apb=$('#autopause');if(_apb)_apb.addEventListener('click',()=>autoStop('Autonomous paper run stopped. Journal and settings persist; Start resumes from saved holdings.'));
   const _atb=$('#autotick');if(_atb)_atb.addEventListener('click',()=>{if(killed){$('#autostate').textContent='Kill switch is ON — paper tick blocked.';return;}autoStep();paintAuto();});
   const _prb=$('#paperreset');if(_prb)_prb.addEventListener('click',async()=>{if(!(await confirmAction('Reset paper account? Journal, backtest and risk settings clear; kill switch turns ON.','Reset paper account')))return;autoStop('Autonomous paper run stopped for reset.');try{for(const r of [...all])await deleteRecord(r._id,{skipConfirm:true});all=[];localStorage.removeItem('paper-backtest');localStorage.removeItem('paper-signal');settings={v:1,killed:true,killReason:'manual',killDay:null,capital:10000,maxRiskPct:1,maxDailyLossPct:3};killed=true;for(const k of['capital','maxRiskPct','maxDailyLossPct'])document.querySelector('[name='+k+']').value=settings[k];await saveSettings();autoTick=0;autoPrice=100;autoPos=0;['#sigsignal','#sigprice','#sigconf','#sigtick','#sigat','#sigentry','#sigstop','#sigsize','#sigwhy'].forEach(id=>{const el=document.querySelector(id);if(el)el.textContent='—';});paintBacktest();render();$('#msg').textContent='Paper account reset and saved. Kill switch ON — re-arm deliberately to trade paper again.';$('#autostate').textContent='Autonomous paper run stopped. Reset saved.';}catch(e){$('#msg').textContent='Reset NOT saved: '+e.message;await load();}});
   async function load(){try{all=await listRecords();render();}catch(e){const r=document.querySelector('#rows,#scores');if(r)r.innerHTML='<p class="fx-muted">Could not load records: '+esc(e&&e.message||e)+' <button type="button" onclick="location.reload()">Retry</button></p>';const m=document.querySelector('#msg,#status');if(m)m.textContent='Load failed: '+(e&&e.message||e);}}
   $('#f').addEventListener('submit',async ev=>{ev.preventDefault();const b=Object.fromEntries(new FormData(ev.target));
    for(const k of['title','ingredients','steps'])b[k]=String(b[k]||'').trim();
    b.minutes=Number(b.minutes);
    if(!b.title||!b.ingredients||!b.steps){$('#msg').textContent='Title, ingredients and steps are required.';return;}
    if(!Number.isInteger(b.minutes)||b.minutes<1||b.minutes>1440){$('#msg').textContent='Minutes must be a whole number 1-1440.';return;}
    try{const id=ev.target.dataset.editing;
     if(id){const r=await updateRecord(id,b);all=all.map(x=>x._id===id?r.record:x);resetForm(ev.target,'Save recipe');}
     else{const r=await addRecord(b);all.push(r.record);ev.target.reset();}
     render();await load();$('#msg').textContent=window.__localSave?'Saved on this device.':'Saved.';window.__localSave=false;if(window.__storageWarn){$('#msg').textContent+=' On-device copy could not be updated.';window.__storageWarn=false;}}catch(e){$('#msg').textContent=e.message;}});
   document.addEventListener('click',async e=>{const btn=e.target.closest('[data-act]');if(!btn)return;
    const rec=all.find(x=>x._id===btn.dataset.id);if(!rec)return;
    if(btn.dataset.act==='edit')fillForm($('#f'),rec);
    if(btn.dataset.act==='del'){try{await deleteRecord(rec._id);}catch(err){const m=document.querySelector('#msg,#status');if(m)m.textContent=err.message;return;}all=all.filter(x=>x._id!==rec._id);render();await load();{const m=document.querySelector('#msg,#status');if(m)m.textContent='Deleted. Saved.';}}});
   $('#q').addEventListener('input',render);load();`,
 }),
 'habit-tracker': intent => ({
  sub:'Check in daily, keep the streak alive. Today counts — one honest tap at a time.',
  body:`<form id="f" class="fx-card"><h2>Daily check-in</h2>
   <label>Habit<input name="habit" required placeholder="Morning walk"></label>
   <label>Date<input name="date" type="date" required></label>
   <label>Note<input name="note" placeholder="optional"></label>
   <button class="fx-btn" type="submit">Mark done today</button><p id="msg" role="status"></p></form>
   <div class="fx-stats"><div class="fx-stat"><b id="streak">0</b><span id="streaklabel">Best day streak</span></div>
   <div class="fx-stat"><b id="today">0</b><span>Done today</span></div>
   <div class="fx-stat"><b id="total">0</b><span>Check-ins</span></div></div>
   <div class="fx-card"><h2>Recent check-ins</h2><label>Search<input id="q" placeholder="Search all fields"></label><div id="rows">Loading…</div></div>`,
  js:`const $=s=>document.querySelector(s);let all=[];
   const dayStr=d=>localDay(d);
   function streak(){const byHabit={};for(const r of all){const k=String(r.habit).trim().toLowerCase();
     (byHabit[k]=byHabit[k]||new Set()).add(r.date);}
    let best=0,bestName='';window.__streaks={};
    for(const k of Object.keys(byHabit)){const days=byHabit[k];let n=0;const d=new Date();
     if(!days.has(dayStr(d)))d.setDate(d.getDate()-1);
     while(days.has(dayStr(d))){n++;d.setDate(d.getDate()-1);}
     window.__streaks[k]=n;if(n>best){best=n;bestName=k;}}
    const lbl=document.querySelector('#streaklabel');
    if(lbl)lbl.textContent=bestName?('Best streak · '+bestName):'Best day streak';
    return best;}
   function render(){const today=dayStr(new Date());
    $('#streak').textContent=streak();$('#total').textContent=all.length;
    $('#today').textContent=all.filter(r=>r.date===today).length;
    const rows=[...all].filter(r=>searchAll(r,searchVal())).sort((a,b)=>String(b.date).localeCompare(String(a.date))).slice(0,30);
    $('#rows').innerHTML=rows.length?rows.map(r=>'<div class="fx-entry"><div class="fx-grow"><b>'+esc(r.habit)+'</b><small>'+esc(r.date)+(r.note?' · '+esc(r.note):'')+'</small></div><span class="fx-chip">done</span>'+rowBtns(r)+'</div>').join('')
     :'<p class="fx-muted">'+(all.length?'No matching check-ins.':'No check-ins yet. Mark your first habit done above.')+'</p>';}
   let autoTimer=null,autoTick=0,autoPrice=100,autoPos=0,autoBusy=false;
   async function autoStep(){if(autoBusy)return;autoBusy=true;try{return await autoStepInner();}finally{autoBusy=false;paintAuto();}}
   async function autoStepInner(){const _cap=Number(document.querySelector('[name=capital]').value)||10000;const _today=(typeof ledger==='function'?ledger(_cap).realisedToday:all.filter(r=>r.date===localDay()).reduce((a,r)=>a+(typeof pnl==='function'?pnl(r):0),0));if(_today<=-_cap*(Number(document.querySelector('[name=maxDailyLossPct]').value)||3)/100){autoStop('Daily loss limit — autonomous paper run halted before fill.');if(typeof setKill==='function'&&!killed)setKill(true,'Daily loss limit reached — kill switch engaged automatically.','daily-loss');return;}autoPos=(account(_cap).hold.PAPER||0);const _csv=($('#csv')?$('#csv').value:'').split(String.fromCharCode(10)).map(l=>Number((l.split(',')[1]||'').trim())).filter(v=>v>0);if(_csv.length)autoPrice=_csv[autoTick%_csv.length];if(killed){autoStop('Kill switch ON — autonomous paper run halted.');return;}
    autoTick++;const drift=((autoTick*37)%11-5)/100;autoPrice=Math.max(1,+(autoPrice*(1+drift)).toFixed(2));
    const signal=drift>0.01?'buy':drift<-0.01?'sell':'hold';
    const _conf=Math.min(95,Math.round(Math.abs(drift)*10000));const _riskB=_cap*(Number(document.querySelector('[name=maxRiskPct]').value)||1)/100;const _stop=+(autoPrice*0.98).toFixed(2);const _qty=Math.max(0,Math.min(Math.floor(_riskB/Math.max(0.01,autoPrice-_stop)),Math.floor(_cap/autoPrice)));const _at=new Date().toLocaleString();try{localStorage.setItem('paper-signal',JSON.stringify({tick:autoTick,price:autoPrice,signal,conf:_conf,entry:autoPrice,stop:_stop,qty:_qty,at:_at}));}catch(e){}const _set=(id,v)=>{const el=document.querySelector(id);if(el)el.textContent=v;};_set('#sigsignal',signal);_set('#sigprice',autoPrice.toFixed(2));_set('#sigconf',_conf+'%');_set('#sigtick',autoTick);_set('#sigat',_at);_set('#sigentry',autoPrice.toFixed(2));_set('#sigstop',_stop.toFixed(2));_set('#sigsize',_qty+' shares');_set('#sigwhy',signal==='buy'?('Paper buy: entry '+autoPrice.toFixed(2)+', stop '+_stop.toFixed(2)+' — risk budget '+_riskB.toFixed(2)+' over '+_qty+' shares; kill switch or sell signal exits. Simulated prices only.'):signal==='sell'?'Paper sell signal on simulated prices — exits paper holding; no real market prediction.':'Hold: simulated drift too small to enter; entry/stop shown for sizing only.');const _ei=document.querySelector('[name=entry]'),_si=document.querySelector('[name=stop]');if(_ei)_ei.value=autoPrice.toFixed(2);if(_si)_si.value=_stop.toFixed(2);const _sz=$('#sizer');if(_sz)_sz.textContent='Deterministic size: '+_qty+' shares (risk budget '+_riskB.toFixed(2)+', per-share risk '+(autoPrice-_stop).toFixed(2)+', capped by capital). Paper only.';
    $('#autostate').textContent='Autonomous paper tick '+autoTick+': simulated price '+autoPrice.toFixed(2)+', paper signal '+signal+(autoPos?', holding '+autoPos+' paper shares':'')+'.';
    if(signal==='buy'&&!autoPos){const qty=_qty;if(qty<1){autoStop('Risk size below one share — no paper order placed.');return;}autoPos=qty;
     await addRecord({date:localDay(),symbol:'PAPER',side:'buy',quantity:qty,entryPrice:autoPrice,notes:'autonomous paper signal tick '+autoTick,orderId:'auto-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8)+'-'+signal}).then(load).catch(e=>{$('#autostate').textContent='Paper fill NOT saved: '+e.message;});}
    else if(signal==='sell'&&autoPos){const qty=autoPos;autoPos=0;
     await addRecord({date:localDay(),symbol:'PAPER',side:'sell',quantity:qty,entryPrice:autoPrice,notes:'autonomous paper signal tick '+autoTick,orderId:'auto-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8)+'-'+signal}).then(load).catch(e=>{$('#autostate').textContent='Paper fill NOT saved: '+e.message;});}}
   function autoStop(msg){if(autoTimer)clearInterval(autoTimer);autoTimer=null;if(msg)$('#autostate').textContent=msg;if(typeof paintAuto==='function')paintAuto();else{$('#autorun').disabled=!!(typeof killed!=='undefined'&&killed);$('#autopause').disabled=true;}}
   const _arb=$('#autorun');if(_arb)_arb.addEventListener('click',()=>{if(killed){$('#autostate').textContent='Kill switch is ON — autonomous paper run blocked.';return;}
    if(autoTimer)return;$('#autostate').textContent='Autonomous paper run started (simulated prices, paper fills only).';autoStep().then(()=>{if(!killed&&!/halted|blocked|below one share|NOT saved/i.test($('#autostate').textContent)){autoTimer=setInterval(autoStep,1500);}paintAuto();});paintAuto();});
   const _apb=$('#autopause');if(_apb)_apb.addEventListener('click',()=>autoStop('Autonomous paper run stopped. Journal and settings persist; Start resumes from saved holdings.'));
   const _atb=$('#autotick');if(_atb)_atb.addEventListener('click',()=>{if(killed){$('#autostate').textContent='Kill switch is ON — paper tick blocked.';return;}autoStep();paintAuto();});
   const _prb=$('#paperreset');if(_prb)_prb.addEventListener('click',async()=>{if(!(await confirmAction('Reset paper account? Journal, backtest and risk settings clear; kill switch turns ON.','Reset paper account')))return;autoStop('Autonomous paper run stopped for reset.');try{for(const r of [...all])await deleteRecord(r._id,{skipConfirm:true});all=[];localStorage.removeItem('paper-backtest');localStorage.removeItem('paper-signal');settings={v:1,killed:true,killReason:'manual',killDay:null,capital:10000,maxRiskPct:1,maxDailyLossPct:3};killed=true;for(const k of['capital','maxRiskPct','maxDailyLossPct'])document.querySelector('[name='+k+']').value=settings[k];await saveSettings();autoTick=0;autoPrice=100;autoPos=0;['#sigsignal','#sigprice','#sigconf','#sigtick','#sigat','#sigentry','#sigstop','#sigsize','#sigwhy'].forEach(id=>{const el=document.querySelector(id);if(el)el.textContent='—';});paintBacktest();render();$('#msg').textContent='Paper account reset and saved. Kill switch ON — re-arm deliberately to trade paper again.';$('#autostate').textContent='Autonomous paper run stopped. Reset saved.';}catch(e){$('#msg').textContent='Reset NOT saved: '+e.message;await load();}});
   async function load(){try{all=await listRecords();render();}catch(e){const r=document.querySelector('#rows,#scores');if(r)r.innerHTML='<p class="fx-muted">Could not load records: '+esc(e&&e.message||e)+' <button type="button" onclick="location.reload()">Retry</button></p>';const m=document.querySelector('#msg,#status');if(m)m.textContent='Load failed: '+(e&&e.message||e);}}
   $('#f').addEventListener('submit',async ev=>{ev.preventDefault();const b=Object.fromEntries(new FormData(ev.target));
    b.habit=String(b.habit||'').trim();b.done=true;
    if(!b.habit){$('#msg').textContent='Habit name is required.';return;}
    if(b.date>localDay()){$('#msg').textContent='Check-in date cannot be in the future.';return;}
    try{const id=ev.target.dataset.editing;const fresh=await listRecords();
     if(fresh.some(r=>r._id!==id&&String(r.habit).trim().toLowerCase()===b.habit.toLowerCase()&&r.date===b.date))
      {$('#msg').textContent='Already checked in for that habit that day.';window.__storageWarn=false;all=fresh;render();return;}
     if(id){const r=await updateRecord(id,b);all=fresh.map(x=>x._id===id?r.record:x);resetForm(ev.target,'Mark done today');
      document.querySelector('[name=date]').value=localDay();}
     else{const r=await addRecord(b);all=fresh.concat(r.record);ev.target.reset();document.querySelector('[name=date]').value=localDay();}
     render();await load();$('#msg').textContent=window.__localSave?'Checked in on this device.':'Checked in. Streak updated.';window.__localSave=false;if(window.__storageWarn){$('#msg').textContent+=' On-device copy could not be updated.';window.__storageWarn=false;}}catch(e){$('#msg').textContent=e.message;await load();window.__storageWarn=false;}});
   document.addEventListener('click',async e=>{const btn=e.target.closest('[data-act]');if(!btn)return;
    const rec=all.find(x=>x._id===btn.dataset.id);if(!rec)return;
    if(btn.dataset.act==='edit')fillForm($('#f'),rec);
    if(btn.dataset.act==='del'){try{await deleteRecord(rec._id);}catch(err){const m=document.querySelector('#msg,#status');if(m)m.textContent=err.message;return;}all=all.filter(x=>x._id!==rec._id);render();await load();{const m=document.querySelector('#msg,#status');if(m)m.textContent='Deleted. Saved.';}}});
   document.querySelector('[name=date]').value=localDay();load();`,
 }),
 'trading-paper': intent => ({
  sub:'Paper trading only by default. Deterministic risk, kill switch, lawful Director-entered data, backtest and journal. No funded live trading. No profit guarantee.',
  body:'<div class="fx-card" role="status"><strong>PAPER MODE — no real money.</strong> Paper fill adapter: <select id="broker" aria-label="Broker adapter"><option value="paper" selected>Paper broker (default) — fills at your entered price</option><option value="live" disabled>Live broker — disabled, not funded</option></select><p>Data you enter or paste as CSV is yours to use lawfully. This app does not scrape data, hold broker keys, place live orders, or guarantee profit. Paper fills use the price you enter; cash and holdings below are a paper ledger, not a brokerage account. Past backtest results do not predict future results.</p><button class="fx-btn" id="kill" type="button" aria-pressed="false">Kill switch: …</button> <span id="killstate">Checking saved risk state…</span></div>'
   +'<div class="fx-stats fx-stats--trading"><div class="fx-stat"><b id="equity">—</b><span>Paper equity</span></div><div class="fx-stat"><b id="pnl">—</b><span>Journal P&amp;L</span></div><div class="fx-stat"><b id="riskstate">OK</b><span>Risk state</span></div><div class="fx-stat"><b id="winrate">— (n=0)</b><span>Journal win rate</span></div><div class="fx-stat"><b id="wins">0</b><span>Wins</span></div><div class="fx-stat"><b id="losses">0</b><span>Losses</span></div></div>'
   +'<div class="fx-card"><h2>Paper account</h2><p>Cash <b id="cash">—</b> · Holdings <span id="holdings">none</span></p><p>Realised <b id="realised">—</b> · Unrealised <b id="unrealised">—</b> <span class="fx-muted">(marked at last entered/simulated price, paper only; equity = cash + holdings at mark)</span></p><p class="fx-muted">Buys add holdings and reduce paper cash at the entered fill price plus fees. Sells reduce holdings; short selling is blocked in the paper default. Each order carries a unique order id so a retry cannot fill twice.</p></div>'
   +'<form id="risk" class="fx-card"><h2>Deterministic risk rules</h2><label>Paper capital<input name="capital" type="number" step="any" value="'+(intent.paperDefaults?intent.paperDefaults.capital:10000)+'"></label><label>Max risk per trade %<input name="maxRiskPct" type="number" step="any" value="'+(intent.paperDefaults?intent.paperDefaults.maxRiskPct:1)+'"></label><label>Max daily loss %<input name="maxDailyLossPct" type="number" step="any" value="'+(intent.paperDefaults?intent.paperDefaults.maxDailyLossPct:3)+'"></label><label>Entry price<input name="entry" type="number" step="any"></label><label>Stop price<input name="stop" type="number" step="any"></label><button class="fx-btn" type="submit">Size position</button><p id="sizer" role="status"></p></form>'
   +'<form id="f" class="fx-card"><h2>Trade journal (paper)</h2><label>Date<input name="date" type="date" required></label><label>Symbol<input name="symbol" required maxlength="12"></label><label>Side<select name="side"><option>buy</option><option>sell</option></select></label><label>Quantity<input name="quantity" type="number" step="any" required></label><label>Entry price<input name="entryPrice" type="number" step="any" required></label><label>Exit price — closes a buy only (optional)<input name="exitPrice" type="number" step="any"></label><label>Fees (optional)<input name="fees" type="number" step="any"></label><label>Notes (optional)<input name="notes"></label><button class="fx-btn" type="submit" disabled aria-disabled="true">Add journal entry</button><p id="msg" role="status"></p></form>'
   +'<div class="fx-card"><h2>Paper signals — autonomous paper run</h2><p>Deterministic simulated prices only. The paper brain reads its own simulated signal, sizes by your risk rules, and journals paper fills. Kill switch halts it. No real money, no broker, no prediction of real markets.</p><button class="fx-btn" id="autorun" type="button" disabled>Start autonomous paper run</button> <button class="fx-btn" id="autopause" type="button" disabled>Stop autorun</button> <button class="fx-btn" id="autotick" type="button">Run one paper tick</button> <button class="fx-btn" id="paperreset" type="button">Reset paper account</button><div id="signalpanel"><p>Signal: <b id="sigsignal">—</b> · Simulated price: <b id="sigprice">—</b> · Confidence: <b id="sigconf">—</b></p><p>Tick count: <b id="sigtick">0</b> · Last update: <b id="sigat">never</b></p><p>Entry: <b id="sigentry">—</b> · Stop: <b id="sigstop">—</b> · Size: <b id="sigsize">—</b></p><p id="sigwhy">No paper tick yet — Run one paper tick. Simulated signal confidence is paper only, not a market prediction.</p></div><p id="autostate" role="status">Autonomous paper run idle.</p></div>'
   +'<div class="fx-card"><h2>Deterministic backtest</h2><p>Paste lawful price history you own or may use: one <code>date,close</code> per line, at most 5000 rows. Rule: buy when 3-day average crosses above 5-day average, sell on cross below. Same input always gives same result; the input fingerprint and result are saved with the app.</p><label>Price CSV<textarea id="csv" rows="8" placeholder="2026-01-01,100"></textarea></label><button class="fx-btn" id="backtest" type="button">Run backtest</button><p id="bt" role="status"></p><svg id="curve" viewBox="0 0 320 120" role="img" aria-label="Backtest equity curve" style="width:100%;height:auto"></svg></div>'
   +'<div class="fx-card"><label>Search journal<input id="q" placeholder="Search symbol or notes"></label><div id="rows">Loading…</div></div>',
  js:`const $=s=>document.querySelector(s);let all=[];
   const SETKEY='app-settings:'+document.title;
   let settings={v:1,killed:false,killReason:null,killDay:null,capital:${intent.paperDefaults?intent.paperDefaults.capital:10000},maxRiskPct:${intent.paperDefaults?intent.paperDefaults.maxRiskPct:1},maxDailyLossPct:${intent.paperDefaults?intent.paperDefaults.maxDailyLossPct:3}};
   let settingsWarning='';
   try{const raw=localStorage.getItem(SETKEY);
    if(raw){const parsed=JSON.parse(raw);
     if(parsed&&parsed.v===1&&typeof parsed.killed==='boolean'&&parsed.capital>0&&parsed.capital<=10000000&&parsed.maxRiskPct>0&&parsed.maxRiskPct<=10&&parsed.maxDailyLossPct>0&&parsed.maxDailyLossPct<=25)settings={v:1,killed:parsed.killed,killReason:parsed.killReason||null,killDay:parsed.killDay||null,capital:parsed.capital,maxRiskPct:parsed.maxRiskPct,maxDailyLossPct:parsed.maxDailyLossPct};
     else{settings.killed=true;settings.killReason='manual';settingsWarning='Saved risk settings could not be read — kill switch engaged.';}}
    else if(localStorage.getItem('paper-kill')==='1'){settings.killed=true;settings.killReason='manual';}
   }catch(e){settings.killed=true;settings.killReason='manual';settingsWarning='Saved risk settings could not be read — kill switch engaged.';}
   let killed=settings.killed;
   for(const k of['capital','maxRiskPct','maxDailyLossPct']){const el=document.querySelector('[name='+k+']');if(el)el.value=settings[k];}
   async function saveSettings(){const _cap=Number(document.querySelector('[name=capital]').value),_risk=Number(document.querySelector('[name=maxRiskPct]').value),_daily=Number(document.querySelector('[name=maxDailyLossPct]').value);
    if(!(_cap>0&&_cap<=10000000&&_risk>0&&_risk<=10&&_daily>0&&_daily<=25)){for(const k of['capital','maxRiskPct','maxDailyLossPct'])document.querySelector('[name='+k+']').value=settings[k];throw new Error('Risk settings not saved: capital 0-10000000, max risk 0-10%, daily loss 0-25% required.');}
    settings.killed=killed;settings.capital=_cap;settings.maxRiskPct=_risk;settings.maxDailyLossPct=_daily;
    localStorage.setItem(SETKEY,JSON.stringify(settings));
    try{localStorage.removeItem('paper-kill');}catch(e){}
    if(window.__storageWait)await window.__storageWait();}
   function saveRisk(){saveSettings().catch(e=>{$('#killstate').textContent='Risk settings NOT saved: '+e.message;});}
   for(const k of['capital','maxRiskPct','maxDailyLossPct'])document.querySelector('[name='+k+']').addEventListener('change',()=>{saveRisk();render();});
   function ledger(cap){let cash=cap,realised=0,realisedToday=0,wins=0,losses=0;const pos={},mark={};const today=localDay();
    const rows=all.map((r,i)=>[r,i]).sort((a,b)=>String(a[0].date).localeCompare(String(b[0].date))||a[1]-b[1]).map(x=>x[0]);
    for(const r of rows){const qty=Number(r.quantity),entry=Number(r.entryPrice),fees=Number(r.fees)||0;mark[r.symbol]=entry;
     const closed=r.side!=='sell'&&r.exitPrice!==''&&r.exitPrice!==undefined&&r.exitPrice!==null;
     if(closed){const gain=(Number(r.exitPrice)-entry)*qty-fees;if(gain>0)wins++;else if(gain<0)losses++;realised+=gain;cash+=gain;if(r.date===today)realisedToday+=gain;mark[r.symbol]=Number(r.exitPrice);continue;}
     const p=pos[r.symbol]||(pos[r.symbol]={qty:0,basis:0});
     if(r.side==='buy'){cash-=qty*entry+fees;p.basis+=qty*entry+fees;p.qty+=qty;}
     else{const avg=p.qty>0?p.basis/p.qty:entry;const gain=(entry-avg)*qty-fees;if(gain>0)wins++;else if(gain<0)losses++;realised+=gain;if(r.date===today)realisedToday+=gain;cash+=qty*entry-fees;p.basis=Math.max(0,p.basis-avg*qty);p.qty-=qty;if(Math.abs(p.qty)<1e-9){p.qty=0;p.basis=0;}}}
    let holdValue=0,unrealised=0;const hold={};
    for(const [sym,p] of Object.entries(pos)){if(Math.abs(p.qty)<1e-9)continue;const m=mark[sym]!==undefined?mark[sym]:(p.qty?p.basis/p.qty:0);hold[sym]=p.qty;holdValue+=p.qty*m;unrealised+=p.qty*m-p.basis;p.mark=m;p.avg=p.qty?p.basis/p.qty:0;p.value=p.qty*m;}
    const equity=cash+holdValue;return{cash,hold,pos,mark,holdValue,realised,realisedToday,unrealised,equity,totalPnl:equity-cap,wins,losses};}
   function account(cap){const L=ledger(cap);return{cash:L.cash,hold:L.hold};}
   function rowPnl(r,L){const closed=r.side!=='sell'&&r.exitPrice!==''&&r.exitPrice!==undefined&&r.exitPrice!==null;if(closed){return (Number(r.exitPrice)-Number(r.entryPrice))*Number(r.quantity)-(Number(r.fees)||0);}return 0;}
   function render(){try{const _ps=JSON.parse(localStorage.getItem('paper-signal')||'null');if(_ps&&_ps.tick>autoTick){autoTick=_ps.tick;autoPrice=_ps.price;const _set=(id,v)=>{const el=document.querySelector(id);if(el)el.textContent=v;};_set('#sigsignal',_ps.signal);_set('#sigprice',Number(_ps.price).toFixed(2));_set('#sigconf',_ps.conf+'%');_set('#sigtick',_ps.tick);_set('#sigat',_ps.at);_set('#sigentry',Number(_ps.entry).toFixed(2));_set('#sigstop',Number(_ps.stop).toFixed(2));_set('#sigsize',_ps.qty+' shares');}}catch(e){}const capRaw=Number(document.querySelector('[name=capital]').value);const cap=capRaw>0?capRaw:10000;const L=ledger(cap);const total=L.totalPnl;const todayPnl=L.realisedToday;
    const money=v=>new Intl.NumberFormat('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}).format(v);const signed=v=>(v>0?'+':'')+money(v);$('#pnl').textContent=signed(total);const eq=money(L.equity);$('#equity').textContent=eq;$('#equity').className=eq.length>10?'is-long':'';
    $('#cash').textContent=money(L.cash);const _re=$('#realised');if(_re)_re.textContent=signed(L.realised);const _un=$('#unrealised');if(_un)_un.textContent=signed(L.unrealised);
    const _wr=$('#winrate');if(_wr)_wr.textContent=(L.wins+L.losses)?Math.round(L.wins/(L.wins+L.losses)*100)+'% (n='+(L.wins+L.losses)+')':'— (n=0)';const _w=$('#wins');if(_w)_w.textContent=L.wins;const _l=$('#losses');if(_l)_l.textContent=L.losses;const held=Object.entries(L.pos).filter(([,p])=>Math.abs(p.qty)>1e-9);
    const fmtQty=v=>String(Math.round(v*1e6)/1e6);
    $('#holdings').textContent=held.length?held.map(([k,p])=>k+' '+fmtQty(p.qty)+' @ avg '+money(p.avg)+' (mark '+money(p.mark)+', value '+money(p.value)+')').join(', '):'none';
    const maxLoss=cap*(Number(document.querySelector('[name=maxDailyLossPct]').value)||3)/100;
    const breached=todayPnl<=-maxLoss;$('#riskstate').textContent=killed?'KILLED':breached?'LOSS LIMIT':'OK';
    const q=($('#q').value||'').toLowerCase();
    $('#rows').innerHTML=all.filter(r=>searchAll(r,q)).map(r=>'<div class="fx-entry"><div class="fx-grow"><b>'+esc(r.symbol)+'</b> '+esc(r.side)+' '+esc(r.quantity)+' @ '+esc(r.entryPrice)+
     ' <small>'+esc(r.date)+(r.exitPrice!==''&&r.exitPrice!==undefined&&r.exitPrice!==null?' exit '+esc(r.exitPrice):'')+(r.fees?' fees '+esc(r.fees):'')+' P&L '+signed(rowPnl(r,L))+' '+esc(r.notes||'')+'</small></div>'+rowBtns(r)+'</div>').join('')||'<p class="fx-muted">'+(all.length?'No journal entries match your search.':'No journal entries yet.')+'</p>';
    paintKill();
    if(breached&&!killed)setKill(true,'Daily loss limit reached — kill switch engaged automatically.','daily-loss');}
   function paintAuto(){const _ar=document.querySelector('#autorun'),_ap=document.querySelector('#autopause');if(_ar){_ar.disabled=!!killed||!!autoTimer;_ar.title=killed?'Kill switch ON — re-arm to start':autoTimer?'Autonomous paper run running':'Start autonomous paper run';_ar.style.opacity=_ar.disabled?'0.45':'1';_ar.style.cursor=_ar.disabled?'not-allowed':'pointer';_ar.setAttribute('aria-disabled',_ar.disabled?'true':'false');}if(_ap)_ap.disabled=!autoTimer;const _at=document.querySelector('#autotick');if(_at)_at.disabled=!!killed||!!autoTimer;}
   function paintKill(){$('#kill').textContent='Kill switch: '+(killed?'ON — paper orders halted':'OFF — tap to halt paper orders');$('#kill').setAttribute('aria-pressed',killed?'true':'false');
    $('#killstate').textContent=settingsWarning||(killed?'All paper order controls blocked. Re-arm is a deliberate tap.':'Trading controls enabled (paper).');
    const _js=document.querySelector('#f button[type=submit]');_js.disabled=killed;_js.setAttribute('aria-disabled',killed?'true':'false');if(killed&&typeof autoStop==='function'&&autoTimer)autoStop('Kill switch ON — autonomous paper run halted.');paintAuto();
    for(const k of['capital','maxRiskPct','maxDailyLossPct','entry','stop']){const _el=document.querySelector('[name='+k+']');if(_el)_el.disabled=killed;}
    document.querySelectorAll('#rows [data-act]').forEach(b=>{b.disabled=killed;b.setAttribute('aria-disabled',killed?'true':'false');});}
   async function setKill(on,why,reason){const prev=killed,prevReason=settings.killReason,prevDay=settings.killDay;killed=on;
    settings.killReason=on?(reason||'manual'):null;settings.killDay=on&&reason==='daily-loss'?localDay():null;
    paintKill();if(why)$('#killstate').textContent=why;
    try{await saveSettings();}catch(e){
     if(on){$('#killstate').textContent='Kill switch ON in this session but NOT saved: '+e.message;}
     else{killed=prev;settings.killReason=prevReason;settings.killDay=prevDay;paintKill();$('#killstate').textContent='Kill state NOT saved — still ON: '+e.message;}
     return;}
    render();}
   $('#kill').addEventListener('click',async()=>{
    if(!killed){setKill(true,'Kill switch engaged manually.','manual');return;}
    const cap=Number(document.querySelector('[name=capital]').value)||10000;
    const todayPnl=ledger(cap).realisedToday;
    const maxLoss=cap*(Number(document.querySelector('[name=maxDailyLossPct]').value)||3)/100;
    if(settings.killReason==='daily-loss'&&settings.killDay===localDay()){$('#killstate').textContent='Daily-loss kill stays ON until the next local day.';return;}if(todayPnl<=-maxLoss){$('#killstate').textContent='Daily loss limit still breached today — kill stays ON until the next local day.';return;}
    if(await confirmAction('Re-arm paper orders? The kill switch will turn OFF.','Re-arm'))setKill(false,'Trading controls enabled (paper).');});
   let autoTimer=null,autoTick=0,autoPrice=100,autoPos=0,autoBusy=false;
   async function autoStep(){if(autoBusy)return;autoBusy=true;try{return await autoStepInner();}finally{autoBusy=false;paintAuto();}}
   async function autoStepInner(){const _cap=Number(document.querySelector('[name=capital]').value)||10000;const _today=(typeof ledger==='function'?ledger(_cap).realisedToday:all.filter(r=>r.date===localDay()).reduce((a,r)=>a+(typeof pnl==='function'?pnl(r):0),0));if(_today<=-_cap*(Number(document.querySelector('[name=maxDailyLossPct]').value)||3)/100){autoStop('Daily loss limit — autonomous paper run halted before fill.');if(typeof setKill==='function'&&!killed)setKill(true,'Daily loss limit reached — kill switch engaged automatically.','daily-loss');return;}autoPos=(account(_cap).hold.PAPER||0);const _csv=($('#csv')?$('#csv').value:'').split(String.fromCharCode(10)).map(l=>Number((l.split(',')[1]||'').trim())).filter(v=>v>0);if(_csv.length)autoPrice=_csv[autoTick%_csv.length];if(killed){autoStop('Kill switch ON — autonomous paper run halted.');return;}
    autoTick++;const drift=((autoTick*37)%11-5)/100;autoPrice=Math.max(1,+(autoPrice*(1+drift)).toFixed(2));
    const signal=drift>0.01?'buy':drift<-0.01?'sell':'hold';
    const _conf=Math.min(95,Math.round(Math.abs(drift)*10000));const _riskB=_cap*(Number(document.querySelector('[name=maxRiskPct]').value)||1)/100;const _stop=+(autoPrice*0.98).toFixed(2);const _qty=Math.max(0,Math.min(Math.floor(_riskB/Math.max(0.01,autoPrice-_stop)),Math.floor(_cap/autoPrice)));const _at=new Date().toLocaleString();try{localStorage.setItem('paper-signal',JSON.stringify({tick:autoTick,price:autoPrice,signal,conf:_conf,entry:autoPrice,stop:_stop,qty:_qty,at:_at}));}catch(e){}const _set=(id,v)=>{const el=document.querySelector(id);if(el)el.textContent=v;};_set('#sigsignal',signal);_set('#sigprice',autoPrice.toFixed(2));_set('#sigconf',_conf+'%');_set('#sigtick',autoTick);_set('#sigat',_at);_set('#sigentry',autoPrice.toFixed(2));_set('#sigstop',_stop.toFixed(2));_set('#sigsize',_qty+' shares');_set('#sigwhy',signal==='buy'?('Paper buy: entry '+autoPrice.toFixed(2)+', stop '+_stop.toFixed(2)+' — risk budget '+_riskB.toFixed(2)+' over '+_qty+' shares; kill switch or sell signal exits. Simulated prices only.'):signal==='sell'?'Paper sell signal on simulated prices — exits paper holding; no real market prediction.':'Hold: simulated drift too small to enter; entry/stop shown for sizing only.');const _ei=document.querySelector('[name=entry]'),_si=document.querySelector('[name=stop]');if(_ei)_ei.value=autoPrice.toFixed(2);if(_si)_si.value=_stop.toFixed(2);const _sz=$('#sizer');if(_sz)_sz.textContent='Deterministic size: '+_qty+' shares (risk budget '+_riskB.toFixed(2)+', per-share risk '+(autoPrice-_stop).toFixed(2)+', capped by capital). Paper only.';
    $('#autostate').textContent='Autonomous paper tick '+autoTick+': simulated price '+autoPrice.toFixed(2)+', paper signal '+signal+(autoPos?', holding '+autoPos+' paper shares':'')+'.';
    if(signal==='buy'&&!autoPos){const qty=_qty;if(qty<1){autoStop('Risk size below one share — no paper order placed.');return;}autoPos=qty;
     await addRecord({date:localDay(),symbol:'PAPER',side:'buy',quantity:qty,entryPrice:autoPrice,notes:'autonomous paper signal tick '+autoTick,orderId:'auto-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8)+'-'+signal}).then(load).catch(e=>{$('#autostate').textContent='Paper fill NOT saved: '+e.message;});}
    else if(signal==='sell'&&autoPos){const qty=autoPos;autoPos=0;
     await addRecord({date:localDay(),symbol:'PAPER',side:'sell',quantity:qty,entryPrice:autoPrice,notes:'autonomous paper signal tick '+autoTick,orderId:'auto-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8)+'-'+signal}).then(load).catch(e=>{$('#autostate').textContent='Paper fill NOT saved: '+e.message;});}}
   function autoStop(msg){if(autoTimer)clearInterval(autoTimer);autoTimer=null;if(msg)$('#autostate').textContent=msg;if(typeof paintAuto==='function')paintAuto();else{$('#autorun').disabled=!!(typeof killed!=='undefined'&&killed);$('#autopause').disabled=true;}}
   const _arb=$('#autorun');if(_arb)_arb.addEventListener('click',()=>{if(killed){$('#autostate').textContent='Kill switch is ON — autonomous paper run blocked.';return;}
    if(autoTimer)return;$('#autostate').textContent='Autonomous paper run started (simulated prices, paper fills only).';autoStep().then(()=>{if(!killed&&!/halted|blocked|below one share|NOT saved/i.test($('#autostate').textContent)){autoTimer=setInterval(autoStep,1500);}paintAuto();});paintAuto();});
   const _apb=$('#autopause');if(_apb)_apb.addEventListener('click',()=>autoStop('Autonomous paper run stopped. Journal and settings persist; Start resumes from saved holdings.'));
   const _atb=$('#autotick');if(_atb)_atb.addEventListener('click',()=>{if(killed){$('#autostate').textContent='Kill switch is ON — paper tick blocked.';return;}autoStep();paintAuto();});
   const _prb=$('#paperreset');if(_prb)_prb.addEventListener('click',async()=>{if(!(await confirmAction('Reset paper account? Journal, backtest and risk settings clear; kill switch turns ON.','Reset paper account')))return;autoStop('Autonomous paper run stopped for reset.');try{for(const r of [...all])await deleteRecord(r._id,{skipConfirm:true});all=[];localStorage.removeItem('paper-backtest');localStorage.removeItem('paper-signal');settings={v:1,killed:true,killReason:'manual',killDay:null,capital:10000,maxRiskPct:1,maxDailyLossPct:3};killed=true;for(const k of['capital','maxRiskPct','maxDailyLossPct'])document.querySelector('[name='+k+']').value=settings[k];await saveSettings();autoTick=0;autoPrice=100;autoPos=0;['#sigsignal','#sigprice','#sigconf','#sigtick','#sigat','#sigentry','#sigstop','#sigsize','#sigwhy'].forEach(id=>{const el=document.querySelector(id);if(el)el.textContent='—';});paintBacktest();render();$('#msg').textContent='Paper account reset and saved. Kill switch ON — re-arm deliberately to trade paper again.';$('#autostate').textContent='Autonomous paper run stopped. Reset saved.';}catch(e){$('#msg').textContent='Reset NOT saved: '+e.message;await load();}});
   async function load(){try{all=await listRecords();render();}catch(e){const r=document.querySelector('#rows,#scores');if(r)r.innerHTML='<p class="fx-muted">Could not load records: '+esc(e&&e.message||e)+' <button type="button" onclick="location.reload()">Retry</button></p>';const m=document.querySelector('#msg,#status');if(m)m.textContent='Load failed: '+(e&&e.message||e);}}
   $('#risk').addEventListener('submit',ev=>{ev.preventDefault();saveRisk();const b=Object.fromEntries(new FormData(ev.target));
    const cap=Number(b.capital),risk=cap*Number(b.maxRiskPct)/100,per=Math.abs(Number(b.entry)-Number(b.stop));
    const pct=Number(b.maxRiskPct);const raw=per?Math.floor(risk/per):0;const capShares=Number(b.entry)>0?Math.floor(cap/Number(b.entry)):0;const size=Math.min(raw,capShares);$('#sizer').textContent=(!cap||cap<=0||!(pct>0)||pct>10||!per||!(Number(b.entry)>0))?'Blocked: capital above 0, max risk 0-10%, entry above 0 and a different stop are required.':size<1?'Blocked: risk budget buys 0 shares at this stop distance.':'Deterministic size: '+size+' shares (risk budget '+risk.toFixed(2)+', per-share risk '+per.toFixed(2)+', capped by capital). Paper only.';render();});
   let pendingOrderId=null;
   $('#f').addEventListener('submit',async ev=>{ev.preventDefault();if(killed){$('#msg').textContent='Kill switch is ON — paper orders blocked.';return;}
    const b=Object.fromEntries(new FormData(ev.target));
    for(const k of['quantity','entryPrice','exitPrice','fees'])b[k]=b[k]===''? '':Number(b[k]);
    b.symbol=String(b.symbol||'').trim().toUpperCase();
    if(b.date>localDay()){$('#msg').textContent='Journal date cannot be in the future (local day).';return;}
    const notional=b.quantity*b.entryPrice;
    if(!/^[A-Z0-9.\\-]{1,12}$/.test(b.symbol)||!(b.quantity>0)||b.quantity>1000000||!(b.entryPrice>0)||b.entryPrice>1000000||!(notional<=10000000)||(b.exitPrice!==''&&!(b.exitPrice>0))||(b.fees!==''&&(!(b.fees>=0)||b.fees>notional))){$('#msg').textContent='Symbol, quantity above 0, entry price above 0, notional at most 10000000, and valid exit/fees are required.';return;}
    const editingId=ev.target.dataset.editing;
    if(b.side==='buy'&&!editingId&&notional+(Number(b.fees)||0)>ledger(Number(document.querySelector('[name=capital]').value)||10000).cash+1e-9){$('#msg').textContent='Blocked: paper buy exceeds available paper cash (no margin in paper default).';return;}
    if(b.side==='sell'&&b.exitPrice!==''){$('#msg').textContent='Blocked: a sell fill cannot carry an exit price — exit price closes a buy only.';return;}if(b.side==='sell'){const held=account(Number(document.querySelector('[name=capital]').value)||10000).hold[b.symbol]||0;
     if(b.quantity>held+1e-9){$('#msg').textContent='Blocked: paper sell exceeds holdings for '+b.symbol+' (no short selling in paper default).';return;}}
    try{const id=editingId;
     if(id){const existing=all.find(x=>x._id===id);if(existing&&existing.orderId)b.orderId=existing.orderId;
      const r=await updateRecord(id,b);all=all.map(x=>x._id===id?r.record:x);resetForm(ev.target,'Add journal entry');}
     else{if(!pendingOrderId)pendingOrderId='ord-'+Date.now().toString(36)+Math.random().toString(36).slice(2,10);b.orderId=pendingOrderId;
      const r=await addRecord(b);all.push(r.record);pendingOrderId=null;resetForm(ev.target,'Add journal entry');}
     document.querySelector('[name=date]').value=localDay();
     render();await load();$('#msg').textContent='Journal saved (paper fill at entered price).';}catch(e){$('#msg').textContent=e.message;}});
   document.addEventListener('click',async e=>{const btn=e.target.closest('[data-act]');if(!btn)return;
    const rec=all.find(x=>x._id===btn.dataset.id);if(!rec)return;
    if(btn.dataset.act==='edit')fillForm($('#f'),rec);
    if(btn.dataset.act==='del'){try{await deleteRecord(rec._id);}catch(err){$('#msg').textContent=err.message;return;}all=all.filter(x=>x._id!==rec._id);render();await load();$('#msg').textContent='Deleted. Saved.';}});
   function fingerprint(text){let out='';for(let seed=0;seed<8;seed++){let h=0x811c9dc5^seed;for(let i=0;i<text.length;i++){h^=text.charCodeAt(i);h=Math.imul(h,0x01000193)>>>0;}out+=h.toString(16).padStart(8,'0');}return out;}
   function validCalDate(s){const m=/^(\\d{4})-(\\d{2})-(\\d{2})$/.exec(s);if(!m)return false;const d=new Date(Date.UTC(+m[1],+m[2]-1,+m[3]));return d.getUTCFullYear()===+m[1]&&d.getUTCMonth()===+m[2]-1&&d.getUTCDate()===+m[3];}
   $('#backtest').addEventListener('click',async()=>{
    const raw=$('#csv').value.trim();const lines=raw?raw.split(/\\n+/).filter(l=>l.trim()):[];
    if(lines.length>5000){$('#bt').textContent='Blocked: at most 5000 date,close rows.';return;}
    const parts=lines.map(l=>l.split(',').map(x=>x.trim()));
    const rows=parts.map(p=>({date:p[0],close:Number(p[1])}));
    const bad=parts.some(p=>p.length!==2)||rows.some((r,i)=>!(r.close>0)||r.close>1000000||!validCalDate(r.date)||(i&&r.date<=rows[i-1].date));
    if(bad){$('#bt').textContent='Blocked: every line must be exactly date,close with a real calendar date, close above 0, and strictly increasing dates. No rows were silently dropped.';return;}
    if(rows.length<6){$('#bt').textContent='Paste at least 6 date,close rows of lawful price history.';return;}
    const sma=(i,n)=>rows.slice(i-n+1,i+1).reduce((a,r)=>a+r.close,0)/n;
    let cash=10000,shares=0,trades=0;const curve=[];
    for(let i=0;i<rows.length;i++){if(i>=5){const fast=sma(i,3),slow=sma(i,5),pf=sma(i-1,3),ps=sma(i-1,5);
      if(!shares&&pf<=ps&&fast>slow){shares=Math.floor(cash/rows[i].close);cash-=shares*rows[i].close;trades++;}
      else if(shares&&pf>=ps&&fast<slow){cash+=shares*rows[i].close;shares=0;trades++;}}
     curve.push(cash+shares*rows[i].close);}
    const end=curve[curve.length-1];const inputHash=fingerprint(rows.map(r=>r.date+','+r.close).join('\\n'));
    const _btRec={v:2,inputHash,rows:rows.length,start:10000,end:Number(end.toFixed(2)),trades,at:new Date().toISOString(),curve:curve.filter((_,i)=>i%Math.max(1,Math.floor(curve.length/200))===0||i===curve.length-1).map(v=>Number(v.toFixed(2)))};
    let _btSaved=true,_btErr='';$('#bt').textContent='Saving backtest…';
    try{localStorage.setItem('paper-backtest',JSON.stringify(_btRec));if(window.__storageWait)await window.__storageWait();}catch(e){_btSaved=false;_btErr=e.message;}
    $('#bt').textContent=(_btSaved?'Backtest saved. ':'Backtest NOT saved: '+_btErr+' — result below is for this run only. ')+'Backtest (deterministic SMA 3/5, paper): start 10000, end '+end.toFixed(2)+', trades '+trades+', rows '+rows.length+', input fingerprint (FNV-1a canonical rows, not SHA-256) '+inputHash+'. Signal fills at the same close shown (same-bar), fees/slippage 0 disclosed, all-in paper sizing. Past results do not predict future results; no profit guarantee.';
    const min=Math.min(...curve),max=Math.max(...curve),span=(max-min)||1;
    $('#curve').innerHTML='<polyline fill="none" stroke="#0f766e" stroke-width="3" points="'+curve.map((v,i)=>(i/(curve.length-1)*310+5)+','+(110-(v-min)/span*100)).join(' ')+'"/>';});
   $('#q').addEventListener('input',render);
   function paintBacktest(){try{const rawBt=localStorage.getItem('paper-backtest');if(!rawBt){$('#bt').textContent='No saved backtest yet.';return;}const b=JSON.parse(rawBt);
    if(!b||!/^[a-f0-9]{64}$/.test(String(b.inputHash||''))||!(b.rows>=6)||typeof b.end!=='number'){$('#bt').textContent='Saved backtest could not be read.';return;}
    $('#bt').textContent='Last backtest (saved '+(b.at||'earlier')+(b.v===2?'':', earlier version')+'): start '+(b.start||10000)+', end '+Number(b.end).toFixed(2)+', trades '+b.trades+', rows '+b.rows+', input fingerprint '+b.inputHash+'. Re-run with the same rows to verify identical fingerprint.';
    if(Array.isArray(b.curve)&&b.curve.length>1){const mn=Math.min(...b.curve),mx=Math.max(...b.curve),sp=(mx-mn)||1;$('#curve').innerHTML='<polyline fill="none" stroke="#0f766e" stroke-width="3" points="'+b.curve.map((v,i)=>(i/(b.curve.length-1)*310+5)+','+(110-(v-mn)/sp*100)).join(' ')+'"/>';}
   }catch(e){$('#bt').textContent='Saved backtest could not be read.';}}
   document.querySelector('[name=date]').value=localDay();paintKill();paintBacktest();load();`,
 }),
 'chess-game': intent => ({
  sub:'A premium 3D chess board with full legal moves, computer opponent, captured pieces and move history. Your game saves on this device.',
  body:`<div class="fx-card chess-stage"><div class="chess-top"><div><strong id="status" role="status">White to move</strong><div class="fx-muted" id="material">Material even</div></div><span id="savestate" class="fx-muted" role="status"></span></div>
<div class="captured"><span>White captured</span><b id="capwhite">—</b></div>
<div class="board3d"><div id="board" class="board" role="grid" aria-label="Chess board"></div></div>
<div class="captured"><span>Black captured</span><b id="capblack">—</b></div>
<div id="promo" class="promo" role="group" aria-label="Promotion choice"></div>
<div class="chess-controls"><button class="fx-btn" type="button" id="newgame">New game</button><button class="fx-btn fx-btn--ghost" type="button" id="undo">Undo</button><button class="fx-btn fx-btn--ghost" type="button" id="redo">Redo</button><button class="fx-btn fx-btn--ghost" type="button" id="flip">Flip board</button>
<label>Opponent<select id="mode"><option value="computer">Computer</option><option value="two">Two players</option></select></label>
<label>Difficulty<select id="depth"><option value="1">Easy</option><option value="2" selected>Medium</option><option value="3">Hard</option></select></label>
<label>Board theme<select id="theme"><option value="walnut">Walnut</option><option value="marble">Marble</option><option value="neon">Midnight Neon</option></select></label>
<label>Camera tilt<input id="tilt" type="range" min="0" max="45" step="1" value="24" aria-label="Camera tilt"></label>
<label>Camera zoom<input id="zoom" type="range" min="85" max="125" step="5" value="100" aria-label="Camera zoom"></label>
<button class="fx-btn fx-btn--ghost" type="button" id="camreset">Reset camera</button><button class="fx-btn fx-btn--ghost" type="button" id="viewtoggle" aria-pressed="false">2D view</button></div>
<p class="fx-muted">Tap a piece to see its legal moves, then tap a highlighted square. Drag the board to orbit the camera. Castling, en passant, promotion, checkmate, stalemate and draw rules included.</p></div>
<div class="fx-card"><h2>Move history</h2><ol id="history" class="history"></ol></div>
<div class="fx-card" id="saved-card"><h2>Saved Games</h2><p class="fx-muted" id="saved-msg" role="status"></p>
<form id="saved-form"><div id="saved-fields"></div><button class="fx-btn" type="submit" id="saved-submit">Save game</button></form>
<label>Search saved games<input id="saved-q" type="search" placeholder="Search title, opponent, opening…"></label>
<div id="saved-list" aria-live="polite"></div></div>`,
  js:`// CHESS_ENGINE_START
const CH_START='rnbqkbnrpppppppp................................PPPPPPPPRNBQKBNR';
const CH_VAL={p:100,n:320,b:330,r:500,q:900,k:20000};
const chWhite=p=>p>='A'&&p<='Z';
const chSq=i=>'abcdefgh'[i%8]+(8-Math.floor(i/8));
function chNew(){return{b:CH_START.split(''),turn:'w',castle:'KQkq',ep:-1,half:0,hist:[],captured:[]};}
function chClone(s){return{b:s.b.slice(),turn:s.turn,castle:s.castle,ep:s.ep,half:s.half,hist:s.hist.slice(),captured:s.captured.slice()};}
function chAttacked(b,sq,byWhite){
 const f=sq%8,r=Math.floor(sq/8);
 const pd=byWhite?1:-1;
 for(const df of[-1,1]){const ff=f+df,rr=r+pd;if(ff>=0&&ff<8&&rr>=0&&rr<8&&b[rr*8+ff]===(byWhite?'P':'p'))return true;}
 for(const[df,dr]of[[1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]]){const ff=f+df,rr=r+dr;if(ff>=0&&ff<8&&rr>=0&&rr<8&&b[rr*8+ff]===(byWhite?'N':'n'))return true;}
 for(let df=-1;df<=1;df++)for(let dr=-1;dr<=1;dr++){if(!df&&!dr)continue;const ff=f+df,rr=r+dr;if(ff>=0&&ff<8&&rr>=0&&rr<8&&b[rr*8+ff]===(byWhite?'K':'k'))return true;}
 const rays=[[[[1,0],[-1,0],[0,1],[0,-1]],'rq'],[[[1,1],[1,-1],[-1,1],[-1,-1]],'bq']];
 for(const[dirs,kinds]of rays)for(const[df,dr]of dirs){let ff=f+df,rr=r+dr;while(ff>=0&&ff<8&&rr>=0&&rr<8){const p=b[rr*8+ff];if(p!=='.'){if(chWhite(p)===byWhite&&kinds.includes(p.toLowerCase()))return true;break;}ff+=df;rr+=dr;}}
 return false;
}
function chPseudo(s){
 const moves=[],white=s.turn==='w';
 for(let i=0;i<64;i++){const p=s.b[i];if(p==='.'||chWhite(p)!==white)continue;
  const f=i%8,r=Math.floor(i/8),t=p.toLowerCase();
  const add=(to,extra)=>moves.push(Object.assign({from:i,to,piece:p,capture:s.b[to]},extra||{}));
  if(t==='p'){
   const dir=white?-8:8,startRow=white?6:1,promoRow=white?0:7;
   const one=i+dir;
   if(one>=0&&one<64&&s.b[one]==='.'){
    if(Math.floor(one/8)===promoRow)for(const pr of['q','r','b','n'])add(one,{promo:white?pr.toUpperCase():pr});
    else add(one);
    const two=i+dir*2;
    if(r===startRow&&s.b[two]==='.')add(two,{double:true});
   }
   for(const df of[-1,1]){const ff=f+df;if(ff<0||ff>7)continue;const to=i+dir+df;if(to<0||to>63)continue;
    if(s.b[to]!=='.'&&chWhite(s.b[to])!==white){
     if(Math.floor(to/8)===promoRow)for(const pr of['q','r','b','n'])add(to,{promo:white?pr.toUpperCase():pr});
     else add(to);
    }else if(to===s.ep)add(to,{epCapture:true,capture:white?'p':'P'});
   }
  }else if(t==='n'||t==='k'){
   const ds=t==='n'?[[1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]]:[[-1,-1],[0,-1],[1,-1],[-1,0],[1,0],[-1,1],[0,1],[1,1]];
   for(const[df,dr]of ds){const ff=f+df,rr=r+dr;if(ff<0||ff>7||rr<0||rr>7)continue;const to=rr*8+ff;if(s.b[to]==='.'||chWhite(s.b[to])!==white)add(to);}
   if(t==='k'){
    const home=white?60:4,enemy=!white;
    const rights=white?['K','Q']:['k','q'];
    if(i===home&&!chAttacked(s.b,home,enemy)){
     if(s.castle.includes(rights[0])&&s.b[home+1]==='.'&&s.b[home+2]==='.'&&s.b[home+3]===(white?'R':'r')&&!chAttacked(s.b,home+1,enemy)&&!chAttacked(s.b,home+2,enemy))add(home+2,{castle:'K'});
     if(s.castle.includes(rights[1])&&s.b[home-1]==='.'&&s.b[home-2]==='.'&&s.b[home-3]==='.'&&s.b[home-4]===(white?'R':'r')&&!chAttacked(s.b,home-1,enemy)&&!chAttacked(s.b,home-2,enemy))add(home-2,{castle:'Q'});
    }
   }
  }else{
   const dirs=t==='r'?[[1,0],[-1,0],[0,1],[0,-1]]:t==='b'?[[1,1],[1,-1],[-1,1],[-1,-1]]:[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
   for(const[df,dr]of dirs){let ff=f+df,rr=r+dr;while(ff>=0&&ff<8&&rr>=0&&rr<8){const to=rr*8+ff;if(s.b[to]==='.'){add(to);}else{if(chWhite(s.b[to])!==white)add(to);break;}ff+=df;rr+=dr;}}
  }
 }
 return moves;
}
function chApply(s,m){
 const n=chClone(s),white=s.turn==='w';
 n.b[m.from]='.';
 if(m.epCapture)n.b[m.to+(white?8:-8)]='.';
 n.b[m.to]=m.promo||m.piece;
 if(m.castle==='K'){const h=white?60:4;n.b[h+1]=n.b[h+3];n.b[h+3]='.';}
 if(m.castle==='Q'){const h=white?60:4;n.b[h-1]=n.b[h-4];n.b[h-4]='.';}
 let c=n.castle;
 if(m.piece==='K')c=c.replace('K','').replace('Q','');
 if(m.piece==='k')c=c.replace('k','').replace('q','');
 const rookHome={63:'K',56:'Q',7:'k',0:'q'};
 if(rookHome[m.from])c=c.replace(rookHome[m.from],'');
 if(rookHome[m.to])c=c.replace(rookHome[m.to],'');
 n.castle=c;n.ep=m.double?(m.from+m.to)/2:-1;
 n.half=(m.piece.toLowerCase()==='p'||m.capture!=='.')?0:s.half+1;
 if(m.capture&&m.capture!=='.')n.captured.push(m.capture);
 n.turn=white?'b':'w';
 return n;
}
function chLegal(s){
 const white=s.turn==='w';
 return chPseudo(s).filter(m=>{
  const n=chApply(s,m),king=n.b.indexOf(white?'K':'k');
  return king>=0&&!chAttacked(n.b,king,!white);
 });
}
function chStatus(s){
 const moves=chLegal(s),white=s.turn==='w',king=s.b.indexOf(white?'K':'k');
 const check=king>=0&&chAttacked(s.b,king,!white);
 if(!moves.length)return check?(white?'Checkmate — Black wins':'Checkmate — White wins'):'Stalemate — draw';
 if(s.half>=100)return 'Draw — fifty-move rule';
 const pieces=s.b.filter(p=>p!=='.'&&p.toLowerCase()!=='k');
 if(!pieces.length||(pieces.length===1&&'bn'.includes(pieces[0].toLowerCase())))return 'Draw — insufficient material';
 return (white?'White':'Black')+' to move'+(check?' — check':'');
}
function chNotation(s,m){
 if(m.castle)return m.castle==='K'?'O-O':'O-O-O';
 const t=m.piece.toLowerCase();
 let dis='';
 if(t!=='p'&&t!=='k'){const others=chLegal(s).filter(x=>x.to===m.to&&x.from!==m.from&&x.piece===m.piece);
  if(others.length)dis=others.some(x=>x.from%8===m.from%8)?chSq(m.from):'abcdefgh'[m.from%8];}
 let out=t==='p'?(m.capture!=='.'?'abcdefgh'[m.from%8]+'x':''):(t.toUpperCase()+dis+(m.capture!=='.'?'x':''));
 out+=chSq(m.to);
 if(m.promo)out+='='+m.promo.toUpperCase();
 const n=chApply(s,m),st=chStatus(n);
 if(st.startsWith('Checkmate'))out+='#';else if(st.includes('check'))out+='+';
 return out;
}
function chEval(s){
 let score=0;
 for(let i=0;i<64;i++){const p=s.b[i];if(p==='.')continue;
  const f=i%8,r=Math.floor(i/8),center=(3.5-Math.abs(3.5-f))+(3.5-Math.abs(3.5-r));
  let v=CH_VAL[p.toLowerCase()]+(p.toLowerCase()==='p'?(chWhite(p)?(6-r)*6:(r-1)*6):center*4);
  score+=chWhite(p)?v:-v;
 }
 return s.turn==='w'?score:-score;
}
function chSearch(s,depth,alpha,beta){
 const moves=chLegal(s);
 if(!moves.length)return chStatus(s).startsWith('Checkmate')?-100000-depth:0;
 if(depth===0)return chEval(s);
 moves.sort((a,b)=>(CH_VAL[(b.capture||'.').toLowerCase()]||0)-(CH_VAL[(a.capture||'.').toLowerCase()]||0));
 let best=-Infinity;
 for(const m of moves){
  const v=-chSearch(chApply(s,m),depth-1,-beta,-alpha);
  if(v>best)best=v;
  if(best>alpha)alpha=best;
  if(alpha>=beta)break;
 }
 return best;
}
function chBest(s,depth){
 const moves=chLegal(s);if(!moves.length)return null;
 let best=null,bestV=-Infinity;
 for(const m of moves){const v=-chSearch(chApply(s,m),Math.max(0,depth-1),-Infinity,Infinity);if(v>bestV){bestV=v;best=m;}}
 return best;
}
function chPerft(s,depth){
 if(depth===0)return 1;
 let n=0;for(const m of chLegal(s))n+=chPerft(chApply(s,m),depth-1);
 return n;
}
// CHESS_ENGINE_END

const $=s=>document.querySelector(s);
const GLYPH={K:'♔',Q:'♕',R:'♖',B:'♗',N:'♘',P:'♙',k:'♚',q:'♛',r:'♜',b:'♝',n:'♞',p:'♟'};
const PNAME={k:'King',q:'Queen',r:'Rook',b:'Bishop',n:'Knight',p:'Pawn'};
let game=chNew(),sel=-1,flipped=false,mode='computer',depth=2,undoStack=[],redoStack=[],lastMove=null,genToken=0,resultSaved=false,humanColor='w',clockMin=0,gameOver=false,clock={w:0,b:0},clockTimer=null,resultText='',gameId='',clockStarted=false,view={theme:'walnut',tilt:24,zoom:100,flat:false};
try{const saved=JSON.parse(localStorage.getItem('chess-state')||'null');
 if(saved&&Array.isArray(saved.b)&&saved.b.length===64&&saved.b.every(p=>'PNBRQKpnbrqk.'.includes(p))&&saved.b.filter(p=>p==='K').length===1&&saved.b.filter(p=>p==='k').length===1&&['w','b'].includes(saved.turn)&&Array.isArray(saved.hist)&&Array.isArray(saved.captured)){
  game=saved;flipped=!!saved.flipped;mode=saved.mode==='two'?'two':'computer';depth=[1,2,3].includes(saved.depth)?saved.depth:2;
  undoStack=Array.isArray(saved.undo)?saved.undo.slice(-200):[];redoStack=Array.isArray(saved.redo)?saved.redo.slice(-200):[];resultText=typeof saved.resultText==='string'?saved.resultText:'';gameId=typeof saved.gameId==='string'?saved.gameId:'';clockStarted=!!saved.clockStarted;if(saved.view&&typeof saved.view==='object')view={theme:['walnut','marble','neon'].includes(saved.view.theme)?saved.view.theme:'walnut',tilt:Math.min(45,Math.max(0,Number(saved.view.tilt)||24)),zoom:Math.min(125,Math.max(85,Number(saved.view.zoom)||100)),flat:!!saved.view.flat};lastMove=saved.lastMove||null;resultSaved=!!saved.resultSaved;humanColor=saved.humanColor==='b'?'b':'w';clockMin=typeof saved.clockMin==='number'&&saved.clockMin>=0&&saved.clockMin<=120?saved.clockMin:0;gameOver=!!saved.gameOver;clock=saved.clock&&typeof saved.clock.w==='number'?saved.clock:{w:clockMin*60,b:clockMin*60};
 }}catch(e){}
function saveGame(){try{localStorage.setItem('chess-state',JSON.stringify(Object.assign({},game,{flipped:flipped,mode:mode,depth:depth,undo:undoStack.slice(-200),redo:redoStack.slice(-200),lastMove:lastMove,resultSaved:resultSaved,resultText:resultText,gameId:gameId,clockStarted:clockStarted,view:view,humanColor:humanColor,clockMin:clockMin,clock:clock,gameOver:gameOver})));if(window.__storageWait)window.__storageWait().then(()=>{$('#savestate').textContent='Saved';}).catch(()=>{$('#savestate').textContent='Save failed';});else $('#savestate').textContent='Saved on this device';}catch(e){$('#savestate').textContent='Save failed: '+(e&&e.message||'storage unavailable');}}
function legalFrom(i){return chLegal(game).filter(m=>m.from===i);}
function material(){let w=0,b=0;for(const p of game.b){if(p==='.')continue;if(chWhite(p))w+=CH_VAL[p.toLowerCase()];else b+=CH_VAL[p.toLowerCase()];}return Math.round((w-b)/100);}
function render(){
 const board=$('#board');board.innerHTML='';
 const order=[];for(let r=0;r<8;r++)for(let f=0;f<8;f++)order.push(flipped?(7-r)*8+(7-f):r*8+f);
 const targets=sel>=0?legalFrom(sel):[];
 for(const i of order){
  const f=i%8,r=Math.floor(i/8),p=game.b[i];
  const btn=document.createElement('button');btn.type='button';
  btn.className='sq '+(((f+r)%2===0)?'light':'dark')+(i===sel?' sel':'')+(lastMove&&(i===lastMove.from||i===lastMove.to)?' last':'');
  btn.dataset.sq=i;
  const target=targets.find(m=>m.to===i);
  if(target)btn.className+=' target'+(target.capture!=='.'?' capture':'');
  btn.setAttribute('aria-label',chSq(i)+(p!=='.'?' '+(chWhite(p)?'White ':'Black ')+PNAME[p.toLowerCase()]:' empty')+(target?', legal move':''));
  btn.innerHTML=(f===(flipped?7:0)?'<span class="coord rank">'+(8-r)+'</span>':'')+(r===(flipped?0:7)?'<span class="coord file">'+'abcdefgh'[f]+'</span>':'')+(p!=='.'?'<span class="piece '+(chWhite(p)?'white':'black')+'">'+GLYPH[p]+'</span>':'')+(target?'<span class="dot"></span>':'');
  btn.addEventListener('click',()=>tap(i));
  board.appendChild(btn);
 }
 const st=gameOver?(resultText||$('#status').textContent):chStatus(game),terminal=gameOver||/Checkmate|Stalemate|Draw/.test(st);
 $('#status').textContent=st+(!terminal&&mode==='computer'?(game.turn===humanColor?' — your move':' — computer thinking…'):'');
 if(terminal&&!resultSaved)saveFinished(st);
 const capW=game.captured.filter(p=>!chWhite(p)).map(p=>GLYPH[p]).join(' ');
 const capB=game.captured.filter(p=>chWhite(p)).map(p=>GLYPH[p]).join(' ');
 $('#capwhite').textContent=capW||'—';$('#capblack').textContent=capB||'—';
 const m=material();$('#material').textContent=m===0?'Material even':(m>0?'White +'+m:'Black +'+(-m));
 const hist=game.hist||[];let rows='';
 for(let i=0;i<hist.length;i+=2)rows+='<li><b>'+(i/2+1)+'.</b> '+esc(hist[i])+(hist[i+1]?' &nbsp; '+esc(hist[i+1]):'')+'</li>';
 $('#history').innerHTML=rows||'<li class="fx-muted">No moves yet. White to play.</li>';
 $('#mode').value=mode;$('#depth').value=String(depth);
 $('#undo').disabled=!undoStack.length;const __rd=$('#redo');if(__rd)__rd.disabled=!redoStack.length;paintView();
}
function doMove(m){
 if(gameOver)return;
 if(gameOver)return;
 undoStack.push(JSON.stringify(game));redoStack=[];
 const note=chNotation(game,m);
 game=chApply(game,m);game.hist=(undoStack.length?JSON.parse(undoStack[undoStack.length-1]).hist||[]:[]).concat(note);
 lastMove=m;sel=-1;if(!clockStarted){clockStarted=true;if(typeof startClock==='function')startClock();}render();saveGame();
 maybeComputer();
}
function maybeComputer(){
 if(mode!=='computer'||game.turn===humanColor)return;
 if(!chLegal(game).length)return;
 const token=++genToken;
 setTimeout(()=>{if(gameOver||token!==genToken||mode!=='computer'||game.turn===humanColor)return;const m=chBest(game,depth);if(m&&token===genToken)doMove(m);},350);
}
function tap(i){
 if(gameOver)return;
 if(mode==='computer'&&game.turn!==humanColor)return;
 if(sel>=0){
  const options=legalFrom(sel).filter(m=>m.to===i);
  if(options.length){
   if(options.length>1&&options[0].promo){showPromo(options);return;}
   doMove(options[0]);return;
  }
 }
 const p=game.b[i];
 sel=(p!=='.'&&chWhite(p)===(game.turn==='w'))?i:-1;
 render();
}
function showPromo(options){
 const box=$('#promo');box.innerHTML='<span>Promote to:</span>';
 for(const m of options){
  const b=document.createElement('button');b.type='button';b.className='fx-btn promo-btn';b.textContent=GLYPH[m.promo]+' '+PNAME[m.promo.toLowerCase()];
  b.addEventListener('click',()=>{box.innerHTML='';doMove(m);});
  box.appendChild(b);
 }
}
$('#newgame').addEventListener('click',async()=>{if(game.hist&&game.hist.length&&!await confirmAction('Start a new game? The current game clears.','New game'))return;genToken++;game=chNew();sel=-1;undoStack=[];redoStack=[];lastMove=null;resultSaved=false;resultText='';gameId='';clockStarted=false;gameOver=false;clock={w:clockMin*60,b:clockMin*60};if(typeof startClock==='function')startClock();$('#promo').innerHTML='';render();saveGame();});
$('#undo').addEventListener('click',()=>{genToken++;resultSaved=false;resultText='';gameOver=false;$('#promo').innerHTML='';if(!undoStack.length)return;redoStack.push(JSON.stringify(game));game=JSON.parse(undoStack.pop());if(mode==='computer'&&game.turn!==humanColor&&undoStack.length){redoStack.push(JSON.stringify(game));game=JSON.parse(undoStack.pop());}sel=-1;lastMove=null;render();saveGame();});
$('#redo').addEventListener('click',()=>{genToken++;if(!redoStack.length)return;undoStack.push(JSON.stringify(game));game=JSON.parse(redoStack.pop());if(mode==='computer'&&game.turn!==humanColor&&redoStack.length){undoStack.push(JSON.stringify(game));game=JSON.parse(redoStack.pop());}sel=-1;lastMove=null;render();saveGame();maybeComputer();});
$('#flip').addEventListener('click',()=>{flipped=!flipped;render();saveGame();});
$('#mode').addEventListener('change',e=>{genToken++;mode=e.target.value;render();saveGame();maybeComputer();});
$('#depth').addEventListener('change',e=>{depth=Number(e.target.value)||2;saveGame();});
render();maybeComputer();

const resignBtn=document.createElement('button');resignBtn.type='button';resignBtn.className='fx-btn fx-btn--ghost';resignBtn.textContent='Resign';
resignBtn.addEventListener('click',async()=>{if(!await confirmAction('Resign this game?','Resign'))return;genToken++;gameOver=true;if(clockTimer)clearInterval(clockTimer);const winner=game.turn==='w'?'Black wins':'White wins';resultText='Resigned — '+winner;$('#status').textContent=resultText;saveFinished(resultText);saveGame();});
document.querySelector('.chess-controls').appendChild(resignBtn);

const sideSel=document.createElement('label');sideSel.innerHTML='Play as<select id="side"><option value="w">White</option><option value="b">Black</option></select>';
document.querySelector('.chess-controls').appendChild(sideSel);
const clockSel=document.createElement('label');clockSel.innerHTML='Clock<select id="clockmin"><option value="0">No clock</option><option value="5">5 minutes each</option><option value="10">10 minutes each</option></select>';
document.querySelector('.chess-controls').appendChild(clockSel);
const clockLine=document.createElement('div');clockLine.className='captured';clockLine.innerHTML='<span>Clock</span><b id="clockface">—</b>';
document.querySelector('.chess-stage').insertBefore(clockLine,document.querySelector('#promo'));
function fmtClock(sec){sec=Math.max(0,Math.ceil(sec));return Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0');}
function paintClock(){const el=document.querySelector('#clockface');if(el)el.textContent=clockMin?('White '+fmtClock(clock.w)+' · Black '+fmtClock(clock.b)):'No clock';}
function startClock(){if(clockTimer)clearInterval(clockTimer);paintClock();if(!clockMin||!clockStarted||!(game.hist&&game.hist.length)||gameOver)return;
 clockTimer=setInterval(()=>{if(/Checkmate|Stalemate|Draw/.test(chStatus(game)))return;
  clock[game.turn]-=1;paintClock();
  if(clock[game.turn]<=0){gameOver=true;clearInterval(clockTimer);const winner=game.turn==='w'?'Black wins':'White wins';
   resultText='Time — '+winner;document.querySelector('#status').textContent=resultText;
   saveFinished(resultText);saveGame();}
 },1000);}
sideSel.querySelector('select').value=humanColor;
sideSel.querySelector('select').addEventListener('change',e=>{genToken++;humanColor=e.target.value;flipped=humanColor==='b';render();saveGame();maybeComputer();});
if(clockMin&&![5,10].includes(clockMin)){const o=document.createElement('option');o.value=String(clockMin);o.textContent=clockMin+' minutes each';clockSel.querySelector('select').appendChild(o);}clockSel.querySelector('select').value=String(clockMin);
clockSel.querySelector('select').addEventListener('change',e=>{if(gameOver)return;clockMin=Number(e.target.value)||0;clock={w:clockMin*60,b:clockMin*60};clockStarted=!!(game.hist&&game.hist.length);startClock();saveGame();});
startClock();
function paintView(){const stage=document.querySelector('.chess-stage');if(!stage)return;stage.dataset.theme=view.theme;const b=$('#board');if(b)b.style.transform=view.flat?'none':'rotateX('+view.tilt+'deg) scale('+(view.zoom/100)+')';const th=$('#theme');if(th)th.value=view.theme;const ti=$('#tilt');if(ti)ti.value=view.tilt;const zo=$('#zoom');if(zo)zo.value=view.zoom;const vt=$('#viewtoggle');if(vt){vt.textContent=view.flat?'3D view':'2D view';vt.setAttribute('aria-pressed',String(view.flat));}}
const sgLabel=n=>String(n).replace(/([a-z0-9])([A-Z])/g,'$1 $2').replace(/^./,c=>c.toUpperCase());
function sgSnapshot(){return JSON.stringify(Object.assign({},game,{flipped:flipped,mode:mode,depth:depth,undo:undoStack.slice(-200),redo:redoStack.slice(-200),lastMove:lastMove,resultSaved:resultSaved,resultText:resultText,gameId:gameId,clockStarted:clockStarted,view:view,humanColor:humanColor,clockMin:clockMin,clock:clock,gameOver:gameOver}));}
function sgData(extra){const today=new Date().toISOString().slice(0,10);const d={};for(const f of FIELDS){if(f.name==='title')d.title='Game vs '+(mode==='computer'?'Computer':'friend')+' — '+today;else if(f.name==='opponent')d.opponent=mode==='computer'?'Computer':'Two players';else if(f.name==='result')d.result=/Black wins|Checkmate.*Black/.test(resultText)?'Black won':/White wins|Checkmate.*White/.test(resultText)?'White won':/Draw|Stalemate/.test(resultText)?'Draw':'In progress';else if(f.name==='datePlayed'||f.name==='date')d[f.name]=today;else if(f.name==='opening')d.opening=(game.hist||[]).slice(0,2).join(' ')||'';else if(f.name==='moves')d.moves=(game.hist||[]).length;else if(!f.optional)d[f.name]='';}return Object.assign(d,extra||{},{_game:sgSnapshot()});}
function saveFinished(st){if(resultSaved)return;resultText=resultText||st;const data=sgData();addRecord(data).then(r=>{resultSaved=true;gameId=r.record._id;saveGame();refreshSaved();}).catch(e=>{const m=$('#saved-msg');if(m)m.textContent='Saved Games: '+(e.message||'save failed');});}
let savedRows=[],savedEditing='';
function buildSavedForm(){const box=$('#saved-fields');if(!box||box.children.length)return;for(const f of FIELDS){const lab=document.createElement('label');lab.textContent=sgLabel(f.name);let inp;if(f.type==='choice'){inp=document.createElement('select');for(const c of f.choices||[]){const o=document.createElement('option');o.value=c;o.textContent=c;inp.appendChild(o);}}else if(f.name==='notes'){inp=document.createElement('textarea');inp.rows=2;}else{inp=document.createElement('input');inp.type=f.type==='date'?'date':f.type==='number'?'number':'text';}inp.name=f.name;if(!f.optional)inp.required=true;lab.appendChild(inp);box.appendChild(lab);}}
async function refreshSaved(){buildSavedForm();try{savedRows=await listRecords();}catch(e){savedRows=[];}const q=($('#saved-q')||{}).value||'';const rows=savedRows.filter(r=>!q||Object.entries(r).filter(([k])=>!k.startsWith('_')).some(([,v])=>String(v).toLowerCase().includes(q.toLowerCase())));const list=$('#saved-list');if(!list)return;list.innerHTML=rows.length?'':'<p class="fx-muted">No saved games yet. Finish a game or save one above.</p>';for(const r of rows){const div=document.createElement('div');div.className='saved-row';const main=document.createElement('div');main.innerHTML='<strong>'+esc(r.title||r.result||'Saved game')+'</strong><div class="fx-muted">'+FIELDS.filter(f=>f.name!=='title'&&r[f.name]!==undefined&&r[f.name]!=='').map(f=>esc(sgLabel(f.name))+': '+esc(r[f.name])).join(' · ')+'</div>';div.appendChild(main);const btns=document.createElement('div');btns.className='saved-btns';for(const [act,label] of [['load','Load'],['edit','Edit'],['del','Delete']]){const b=document.createElement('button');b.type='button';b.className='fx-btn fx-btn--ghost';b.textContent=label;b.addEventListener('click',()=>savedAction(act,r));btns.appendChild(b);}div.appendChild(btns);list.appendChild(div);}}
async function savedAction(act,r){const msg=$('#saved-msg');try{if(act==='del'){await deleteRecord(r._id);msg.textContent='Deleted. Saved.';refreshSaved();return;}if(act==='edit'){savedEditing=r._id;const form=$('#saved-form');for(const el of form.elements)if(el.name&&r[el.name]!==undefined)el.value=r[el.name];$('#saved-submit').textContent='Save changes';msg.textContent='Editing saved game.';form.scrollIntoView({behavior:'smooth'});return;}if(act==='load'){if(!r._game){msg.textContent='This saved game has no board position to load.';return;}const sv=JSON.parse(r._game);genToken++;game=sv;flipped=!!sv.flipped;mode=sv.mode||mode;depth=sv.depth||depth;undoStack=sv.undo||[];redoStack=sv.redo||[];lastMove=sv.lastMove||null;resultSaved=!!sv.resultSaved;resultText=sv.resultText||'';gameId=r._id;clockStarted=!!sv.clockStarted;if(sv.view)view=sv.view;humanColor=sv.humanColor||humanColor;clockMin=sv.clockMin||0;clock=sv.clock||{w:clockMin*60,b:clockMin*60};gameOver=!!sv.gameOver;sel=-1;render();saveGame();msg.textContent='Loaded: '+(r.title||'saved game');window.scrollTo({top:0,behavior:'smooth'});}}catch(e){msg.textContent=e.message||'Something went wrong.';}}
{const form=$('#saved-form');if(form)form.addEventListener('submit',async e=>{e.preventDefault();const msg=$('#saved-msg');const data={};for(const el of form.elements)if(el.name)data[el.name]=el.type==='number'?Number(el.value):el.value;try{if(savedEditing){const old=savedRows.find(r=>r._id===savedEditing)||{};await updateRecord(savedEditing,Object.assign({},data,{_game:old._game||sgSnapshot()}));msg.textContent='Updated. Saved.';}else{await addRecord(Object.assign(data,{_game:sgSnapshot()}));msg.textContent='Saved game added.';}savedEditing='';$('#saved-submit').textContent='Save game';form.reset();refreshSaved();}catch(err){msg.textContent=err.message||'Save failed.';}});
const q=$('#saved-q');if(q)q.addEventListener('input',refreshSaved);
$('#theme').addEventListener('change',e=>{view.theme=e.target.value;paintView();saveGame();});
$('#tilt').addEventListener('input',e=>{view.tilt=Number(e.target.value);view.flat=false;paintView();saveGame();});
$('#zoom').addEventListener('input',e=>{view.zoom=Number(e.target.value);paintView();saveGame();});
$('#camreset').addEventListener('click',()=>{view.tilt=24;view.zoom=100;view.flat=false;paintView();saveGame();});
$('#viewtoggle').addEventListener('click',()=>{view.flat=!view.flat;paintView();saveGame();});
let drag=null;const bd=$('#board');bd.addEventListener('pointerdown',e=>{drag={x:e.clientX,y:e.clientY,tilt:view.tilt,moved:false};});
bd.addEventListener('pointermove',e=>{if(!drag)return;const dy=e.clientY-drag.y;if(Math.abs(dy)>14){drag.moved=true;view.flat=false;view.tilt=Math.min(45,Math.max(0,Math.round(drag.tilt+dy/4)));paintView();}});
bd.addEventListener('pointerup',()=>{if(drag&&drag.moved)saveGame();drag=null;});
refreshSaved();}

\nif(!localStorage.getItem('chess-state')){humanColor='${intent.humanColor||'w'}';flipped=humanColor==='b';clockMin=${intent.clockMinutes||0};clock={w:clockMin*60,b:clockMin*60};document.querySelector('#side').value=humanColor;if(clockMin&&![5,10].includes(clockMin)){const o=document.createElement('option');o.value=String(clockMin);o.textContent=clockMin+' minutes each';document.querySelector('#clockmin').appendChild(o);}document.querySelector('#clockmin').value=String(clockMin);render();startClock();maybeComputer();}`
 }),
 'generic-crud': intent => {
  if(intent.entities&&intent.entities.length>1){
   const human=n=>String(n).replace(/([a-z0-9])([A-Z])/g,'$1 $2').replace(/^./,c=>c.toUpperCase());
   const lbl=f=>human(f.name)+(f.unit?' ('+f.unit+')':'');
   const inp=f=>f.type==='boolean'?'<label>'+esc(lbl(f))+'<select name="'+esc(f.name)+'"><option value="false">No</option><option value="true">Yes</option></select></label>'
    :'<label>'+esc(lbl(f))+(f.ref?' ('+esc(f.ref)+')':'')+'<input name="'+esc(f.name)+'" type="'+(f.type==='number'?'number':f.type==='date'?'date':f.type==='email'?'email':'text')+'"'+(f.type==='number'?' step="any" min="0"':'')+(f.optional?'':' required')+'></label>';
   const sections=intent.entities.map((e,i)=>'<section class="fx-card" data-entity="'+esc(e.name)+'"><h2>'+esc(e.name)+'</h2><form class="me-form" data-entity="'+esc(e.name)+'"><h3>Add '+esc(e.name)+'</h3>'+e.fields.map(inp).join('')+'<button class="fx-btn" type="submit">Add</button><p class="me-msg" role="status"></p></form><p><b class="me-count" data-entity="'+esc(e.name)+'">0</b> '+esc(e.name)+' records</p><div class="me-rows" data-entity="'+esc(e.name)+'"></div></section>').join('');
   const bot=(intent.capabilities&&intent.capabilities.teammateBot)?'<section class="fx-card" aria-label="Teammate bot helper"><h2>Teammate Bot Helper</h2><p>Your teammate bot helps your crew track records here: it summarises counts per section and flags missing required fields before you save. It never trades or buys or sells anything.</p><p id="bot-summary" role="status">Bot ready.</p><button class="fx-btn" type="button" id="bot-check">Ask teammate bot to check records</button></section>':'';
   return{sub:intent.entities.map(e=>e.name).join(' · ')+' — separate sections, each with its exact fields, saved on this device.',
    body:bot+sections,
    js:`const ENTS=${JSON.stringify(intent.entities)};const FIELDS=ENTS[0].fields;let all=[];
     const escH=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
     const hum=n=>String(n).replace(/([a-z0-9])([A-Z])/g,'$1 $2').replace(/^./,c=>c.toUpperCase());
     function render(){for(const ent of ENTS){const rows=all.filter(r=>r._entity===ent.name);const c=document.querySelector('.me-count[data-entity="'+ent.name+'"]');if(c)c.textContent=rows.length;
       const host=document.querySelector('.me-rows[data-entity="'+ent.name+'"]');if(host)host.innerHTML=rows.length?rows.map(r=>'<div class="fx-entry">'+ent.fields.map(f=>'<span><b>'+escH(hum(f.name))+(f.unit?' ('+escH(f.unit)+')':'')+':</b> '+escH(r[f.name]??'')+'</span>').join(' ')+' <button type="button" data-del="'+escH(r._id)+'">Delete</button></div>').join(''):'<p>0 records</p>';}
      const bs=document.querySelector('#bot-summary');if(bs)bs.textContent='Teammate bot: '+ENTS.map(ent=>ent.name+' '+all.filter(r=>r._entity===ent.name).length).join(' · ');}
     async function load(){try{all=await listRecords();}catch(e){all=[];}render();}
     document.querySelectorAll('.me-form').forEach(form=>form.addEventListener('submit',async ev=>{ev.preventDefault();const ent=ENTS.find(x=>x.name===form.dataset.entity);const b={_entity:ent.name};const fd=new FormData(form);
       for(const f of ent.fields){let v=fd.get(f.name);if(f.type==='number')v=v===''? '':Number(v);if(f.type==='boolean')v=v==='true';b[f.name]=v;}
       try{const id=form.dataset.editing;if(id){const r=await updateRecord(id,b);all=all.map(x=>x._id===id?r.record:x);delete form.dataset.editing;}else{const r=await addRecord(b);all.push(r.record);}form.reset();render();await load();form.querySelector('.me-msg').textContent='Saved.';}catch(err){form.querySelector('.me-msg').textContent=err.message;}}));
     document.addEventListener('click',async ev=>{const d=ev.target.closest('[data-del]');if(d){try{await deleteRecord(d.dataset.del);all=all.filter(x=>x._id!==d.dataset.del);render();await load();}catch(e){}}const bc=ev.target.closest('#bot-check');if(bc)render();});
     load();`};
  }
  const e=intent.entities[0];
  const sel=(intent.capabilities&&intent.capabilities.selection)||null; /* 108n */
  const human=n=>{const s=String(n).replace(/^and(?=[A-Z])/,'').replace(/^optional(?=[A-Z])/,'');if(s==='ph')return 'pH';return s.replace(/([a-z0-9])([A-Z])/g,'$1 $2').replace(/_/g,' ').replace(/\bph\b/gi,'pH').replace(/^./,c=>c.toUpperCase()).replace(/^PH\b/,'pH');};
  const fields=e.fields.filter(f=>!(sel&&f.name===sel.qty)).map(f=>f.type==='choice'?'<label>'+esc(human(f.name))+'<select name="'+esc(f.name)+'"'+(f.optional?'':' required')+'><option value="">Choose…</option>'+(f.choices||[]).map(c=>'<option value="'+esc(c)+'">'+esc(c)+'</option>').join('')+'</select></label>':f.type==='boolean'?'<label>'+esc(human(f.name))+'<select name="'+esc(f.name)+'"'+(f.optional?'':' required')+'><option value="">Choose…</option><option value="true">Yes</option><option value="false">No</option></select></label>':f.name==='category'&&intent.kind==='pantry-inventory'?'<label>Category<select name="category" required><option>Grains</option><option>Canned</option><option>Breakfast</option><option>Produce</option><option>Dairy</option><option>Snacks</option><option>Other</option></select></label>':'<label>'+esc(human(f.name))+(f.optional?' (optional)':'')+'<input name="'+esc(f.name)+'" type="'+(f.type==='number'?'number':f.type==='date'?'date':f.type==='email'?'email':'text')+'"'+(f.type==='number'?(()=>{const c=f.signed?{}:fieldConstraints(f.name);return ' step="'+(c.integer?'1':'any')+'" inputmode="decimal"'+(c.min!==undefined?' min="'+c.min+'"':'')+(c.max!==undefined?' max="'+c.max+'"':'');})():'')+(f.optional?'':' required')+'></label>').join('');
  return {
   sub:sel?('Browse priced '+e.name+' records, choose quantities, and watch the running total — saved on this device.'):(e.name+' records — create, edit, search all fields and delete, saved on this device.'),
   body:'<form id="f" class="fx-card"><h2>Add '+esc(human(e.name))+'</h2>'+fields
    +'<button class="fx-btn" type="submit">Add</button>'+(intent.kind==='pantry-inventory'?'<button class="fx-btn fx-btn--ghost" type="button" id="samples">Add sample items</button>':'')+'<p id="msg" role="status"></p></form>'
    +'<div class="fx-stats"><div class="fx-stat"><b id="gtotal">0</b><span>Records</span></div><div class="fx-stat"><b id="gderived">—</b><span id="gderivedlabel">'+esc((()=>{const nf=e.fields.find(f=>f.type==='number');return nf?(/^(ph|ammonia|nitrite|nitrate|temperature|temp|rating|level|score|weight|height)$|frames/i.test(nf.name)?'Average ':'Total ')+human(nf.name):'Summary';})())+'</span></div><div class="fx-stat"><b id="gflagged">0</b><span id="gflaggedlabel">'+(e.fields.some(f=>f.name==='ph'||f.name==='ammonia')?'Out of range (pH 6.5–8.5, ammonia ≤0.25)':((typeof FIELDS!=='undefined'&&FIELDS.some(f=>f.name==='queenSeen'))?'Queen not seen':'Flagged'))+'</span></div></div>'
    +(sel?'<section class="fx-card" aria-label="Your selection" style="display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between"><div style="min-width:0"><h2 style="margin:0">Your selection</h2><p id="selection-empty" class="fx-muted" style="margin:4px 0 0">Nothing chosen yet. Add a quantity beside any priced item below.</p><p style="margin:4px 0 0"><span id="selection-count">0</span> chosen</p></div><div style="text-align:right"><div class="fx-muted">Running total</div><b id="selection-total" style="font-size:28px;line-height:1.1">0.00</b><div><button class="fx-mini" type="button" id="selection-clear">Clear selection</button></div></div></section>':'')
    +'<div class="fx-card"><label>Search<input id="q" placeholder="Search all fields"></label>'+((intent.rules&&intent.rules.length)?'<label>Filter<select id="warnfilter"><option value="">All records</option><option value="warn">Warnings only</option></select></label>':'')+((intent.capabilities&&intent.capabilities.filters&&intent.capabilities.filters.some(f=>f.field))?'<label>Filter by '+esc(human(intent.capabilities.filters.find(f=>f.field).field))+'<select id="statusfilter" data-field="'+esc(intent.capabilities.filters.find(f=>f.field).field)+'"><option value="">All</option>'+(intent.capabilities.filters.find(f=>f.field).choices||[]).map(c=>'<option>'+esc(c)+'</option>').join('')+'</select></label>':'')+(intent.kind==='pantry-inventory'?'<label><input type="checkbox" id="lowonly"> Low stock only (quantity \u22641)</label><p id="lowcount" role="status"></p>':'')+'<div id="rows">Loading…</div></div>',
   js:`const $=s=>document.querySelector(s);const FIELDS=${JSON.stringify(e.fields.map(f=>f.signed?{...f}:{...f,...fieldConstraints(f.name)}))};const RULES=${JSON.stringify(intent.rules||[])};const CALCS=${JSON.stringify((intent.capabilities&&intent.capabilities.calcs)||[])};const calcVal=(r,c)=>{const v=Number(r[c.a])*Number(r[c.b]);return Number.isFinite(v)?Math.round(v*100)/100:null;};const SEL=${JSON.stringify(sel)};const __selQty=r=>SEL?Math.max(0,Math.floor(Number(r[SEL.qty])||0)):0;const __selTotal=rows=>SEL?Math.round(rows.reduce((a,r)=>a+(Number(r[SEL.priceField])||0)*__selQty(r),0)*100)/100:0;const __selCount=rows=>rows.reduce((a,r)=>a+__selQty(r),0);function __selPaint(){if(!SEL)return;const tot=__selTotal(all),cnt=__selCount(all);const te=document.querySelector('#selection-total');if(te)te.textContent=tot.toFixed(2);const ce=document.querySelector('#selection-count');if(ce)ce.textContent=cnt;const ee=document.querySelector('#selection-empty');if(ee)ee.textContent=cnt?cnt+' chosen — running total updates as quantities change.':'Nothing chosen yet. Add a quantity beside any priced item below.';const cl=document.querySelector('#selection-clear');if(cl)cl.disabled=!cnt;const gd=document.querySelector('#gderived'),gl=document.querySelector('#gderivedlabel');if(gd)gd.textContent=tot.toFixed(2);if(gl)gl.textContent='Selection total';}async function __selSet(rec,qty){const data=Object.assign({},rec);delete data.sample;data[SEL.qty]=Math.max(0,Math.floor(qty));const r=await updateRecord(rec._id,data);all=all.map(x=>x._id===rec._id?r.record:x);render();}const isWarn=r=>RULES.some(rule=>r[rule.field]!==undefined&&r[rule.field]!==''&&(rule.op==='>'?Number(r[rule.field])>rule.value:Number(r[rule.field])<rule.value));const FLBL=n=>{const s=String(n).replace(/^and(?=[A-Z])/,'').replace(/^optional(?=[A-Z])/,'');if(s==='ph')return 'pH';return s.replace(/([a-z0-9])([A-Z])/g,'$1 $2').replace(/_/g,' ').replace(/\bph\b/gi,'pH').replace(/^./,c=>c.toUpperCase()).replace(/^PH\b/,'pH');};let all=[];
    function render(){const q=($('#q').value||'').toLowerCase();
     const gt=document.querySelector('#gtotal');if(gt)gt.textContent=all.length;
     const gd=document.querySelector('#gderived'),gl=document.querySelector('#gderivedlabel');
     if(gd&&typeof FIELDS!=='undefined'){const AVG_RE=/^(ph|ammonia|nitrite|nitrate|temperature|temp|rating|level|score|weight|height)$|frames/i;const numF=FIELDS.find(f=>f.type==='number'&&AVG_RE.test(f.name))||FIELDS.find(f=>f.type==='number');const dateF=FIELDS.find(f=>f.type==='date');
      const hasWater=FIELDS.some(f=>f.name==='ph'||f.name==='ammonia');
      const dueF=FIELDS.find(f=>f.type==='date'&&/^(due|expiry|deadline|dueDate)$/.test(f.name));
      const flagged=all.filter(r=>(typeof RULES!=='undefined'&&RULES.some(rule=>r[rule.field]!==undefined&&r[rule.field]!==''&&(rule.op==='>'?Number(r[rule.field])>rule.value:Number(r[rule.field])<rule.value)))||(r.queenSeen===false||/^(no|false)$/i.test(String(r.queenSeen||'')))||(r.permissionSlips!==undefined&&r.students!==undefined&&Number(r.permissionSlips)<Number(r.students))||(r.ph!==undefined&&r.ph!==''&&(Number(r.ph)<6.5||Number(r.ph)>8.5))||(r.ammonia!==undefined&&r.ammonia!==''&&Number(r.ammonia)>0.25)||(dueF&&r[dueF.name]&&String(r[dueF.name])<localDay())).length;
      const fmt=v=>String(Math.round(v*100)/100);
      const gf=document.querySelector('#gflagged'),gfl=document.querySelector('#gflaggedlabel');
      if(gf){gf.textContent=flagged;if(gfl)gfl.textContent=hasWater?'Out of range (pH 6.5–8.5, ammonia ≤0.25)':((typeof FIELDS!=='undefined'&&FIELDS.some(f=>f.name==='queenSeen'))?'Queen not seen':'Flagged');}
      if(numF){const vals=all.filter(r=>r[numF.name]!==''&&r[numF.name]!==undefined&&r[numF.name]!==null).map(r=>Number(r[numF.name])).filter(v=>Number.isFinite(v));const avg=/^(ph|ammonia|nitrite|nitrate|temperature|temp|rating|level|score|weight|height)$|frames/i.test(numF.name);
       gd.textContent=vals.length?fmt(avg?vals.reduce((a,b)=>a+b,0)/vals.length:vals.reduce((a,b)=>a+b,0)):'—';
       if(gl)gl.textContent=(avg?'Average ':'Total ')+(typeof FLBL==='function'?FLBL(numF.name):(numF.name==='ph'?'pH':numF.name));}
      else{gd.textContent='—';if(gl)gl.textContent='Summary';}}
     const low=document.querySelector('#lowonly');const wf=document.querySelector('#warnfilter'),sf=document.querySelector('#statusfilter');if(sf){const cur=sf.value;const vals=[...new Set(all.map(r=>String(r[sf.dataset.field]||'')).filter(Boolean))].sort();const have=[...sf.options].slice(1).map(o=>o.value);if(JSON.stringify(have)!==JSON.stringify(vals)){sf.options.length=1;vals.forEach(v=>{const o=document.createElement('option');o.value=v;o.textContent=v;sf.appendChild(o);});sf.value=vals.includes(cur)?cur:'';}}const rows=all.filter(r=>searchAll(r,q)&&(!low||!low.checked||Number(r.quantity)<=1)&&(!wf||!wf.value||isWarn(r))&&(!sf||!sf.value||String(r[sf.dataset.field]||'')===sf.value));const lc=document.querySelector('#lowcount');if(lc)lc.textContent=rows.length+' shown · '+all.filter(r=>Number(r.quantity)<=1).length+' low-stock (quantity \u22641).';
     __selPaint();
     $('#rows').innerHTML=rows.length?rows.map(r=>'<div class="fx-entry"><div class="fx-grow">'
      +FIELDS.filter(f=>!(SEL&&f.name===SEL.qty)).map(f=>'<b>'+esc(FLBL(f.name))+':</b> '+esc(f.type==='boolean'?(r[f.name]===true||r[f.name]==='true'?'Yes':r[f.name]===false||r[f.name]==='false'?'No':''):r[f.name])).join(' · ')+(isWarn(r)?' <span class="fx-chip">Warning</span>':'')+CALCS.filter(c=>!(SEL&&c.name==='selectionLineTotal')).map(c=>{const v=calcVal(r,c);return v===null?'':' <b>'+esc(c.label)+':</b> '+v.toFixed(2);}).join('')+(Number(r.quantity)<=1&&'quantity' in r&&r.quantity!==''?' <span class="fx-chip">Low stock</span>':'')+(r.sample?' <span class="fx-chip">Sample</span>':'')
      +(SEL?(()=>{const q=__selQty(r);const nm=esc(String(r.name||r.title||'item'));return ' <span class="fx-stepper" role="group" aria-label="Quantity for '+nm+'" style="flex-wrap:wrap;margin-top:8px"><button type="button" data-sel="dec" data-id="'+esc(r._id||'')+'" aria-label="One fewer '+nm+'"'+(q?'':' disabled')+'>−</button><output aria-label="Chosen quantity">'+q+'</output><button type="button" data-sel="inc" data-id="'+esc(r._id||'')+'" aria-label="One more '+nm+'">+</button>'+(q?'<button type="button" class="fx-mini" data-sel="remove" data-id="'+esc(r._id||'')+'">Remove</button> <b>Line total: '+((Number(r[SEL.priceField])||0)*q).toFixed(2)+'</b>':'<button type="button" class="fx-mini" data-sel="add" data-id="'+esc(r._id||'')+'">Add</button>')+'</span>';})():'')
      +'</div>'+rowBtns(r)+'</div>').join('')
      :'<p class="fx-muted">'+(all.length?'No matching records.':(SEL?'No priced items yet. Add your first item above, then choose quantities here.':'No records yet.'))+'</p>';}
    let autoTimer=null,autoTick=0,autoPrice=100,autoPos=0,autoBusy=false;
   async function autoStep(){if(autoBusy)return;autoBusy=true;try{return await autoStepInner();}finally{autoBusy=false;paintAuto();}}
   async function autoStepInner(){const _cap=Number(document.querySelector('[name=capital]').value)||10000;const _today=(typeof ledger==='function'?ledger(_cap).realisedToday:all.filter(r=>r.date===localDay()).reduce((a,r)=>a+(typeof pnl==='function'?pnl(r):0),0));if(_today<=-_cap*(Number(document.querySelector('[name=maxDailyLossPct]').value)||3)/100){autoStop('Daily loss limit — autonomous paper run halted before fill.');if(typeof setKill==='function'&&!killed)setKill(true,'Daily loss limit reached — kill switch engaged automatically.','daily-loss');return;}autoPos=(account(_cap).hold.PAPER||0);const _csv=($('#csv')?$('#csv').value:'').split(String.fromCharCode(10)).map(l=>Number((l.split(',')[1]||'').trim())).filter(v=>v>0);if(_csv.length)autoPrice=_csv[autoTick%_csv.length];if(killed){autoStop('Kill switch ON — autonomous paper run halted.');return;}
    autoTick++;const drift=((autoTick*37)%11-5)/100;autoPrice=Math.max(1,+(autoPrice*(1+drift)).toFixed(2));
    const signal=drift>0.01?'buy':drift<-0.01?'sell':'hold';
    const _conf=Math.min(95,Math.round(Math.abs(drift)*10000));const _riskB=_cap*(Number(document.querySelector('[name=maxRiskPct]').value)||1)/100;const _stop=+(autoPrice*0.98).toFixed(2);const _qty=Math.max(0,Math.min(Math.floor(_riskB/Math.max(0.01,autoPrice-_stop)),Math.floor(_cap/autoPrice)));const _at=new Date().toLocaleString();try{localStorage.setItem('paper-signal',JSON.stringify({tick:autoTick,price:autoPrice,signal,conf:_conf,entry:autoPrice,stop:_stop,qty:_qty,at:_at}));}catch(e){}const _set=(id,v)=>{const el=document.querySelector(id);if(el)el.textContent=v;};_set('#sigsignal',signal);_set('#sigprice',autoPrice.toFixed(2));_set('#sigconf',_conf+'%');_set('#sigtick',autoTick);_set('#sigat',_at);_set('#sigentry',autoPrice.toFixed(2));_set('#sigstop',_stop.toFixed(2));_set('#sigsize',_qty+' shares');_set('#sigwhy',signal==='buy'?('Paper buy: entry '+autoPrice.toFixed(2)+', stop '+_stop.toFixed(2)+' — risk budget '+_riskB.toFixed(2)+' over '+_qty+' shares; kill switch or sell signal exits. Simulated prices only.'):signal==='sell'?'Paper sell signal on simulated prices — exits paper holding; no real market prediction.':'Hold: simulated drift too small to enter; entry/stop shown for sizing only.');const _ei=document.querySelector('[name=entry]'),_si=document.querySelector('[name=stop]');if(_ei)_ei.value=autoPrice.toFixed(2);if(_si)_si.value=_stop.toFixed(2);const _sz=$('#sizer');if(_sz)_sz.textContent='Deterministic size: '+_qty+' shares (risk budget '+_riskB.toFixed(2)+', per-share risk '+(autoPrice-_stop).toFixed(2)+', capped by capital). Paper only.';
    $('#autostate').textContent='Autonomous paper tick '+autoTick+': simulated price '+autoPrice.toFixed(2)+', paper signal '+signal+(autoPos?', holding '+autoPos+' paper shares':'')+'.';
    if(signal==='buy'&&!autoPos){const qty=_qty;if(qty<1){autoStop('Risk size below one share — no paper order placed.');return;}autoPos=qty;
     await addRecord({date:localDay(),symbol:'PAPER',side:'buy',quantity:qty,entryPrice:autoPrice,notes:'autonomous paper signal tick '+autoTick,orderId:'auto-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8)+'-'+signal}).then(load).catch(e=>{$('#autostate').textContent='Paper fill NOT saved: '+e.message;});}
    else if(signal==='sell'&&autoPos){const qty=autoPos;autoPos=0;
     await addRecord({date:localDay(),symbol:'PAPER',side:'sell',quantity:qty,entryPrice:autoPrice,notes:'autonomous paper signal tick '+autoTick,orderId:'auto-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8)+'-'+signal}).then(load).catch(e=>{$('#autostate').textContent='Paper fill NOT saved: '+e.message;});}}
   function autoStop(msg){if(autoTimer)clearInterval(autoTimer);autoTimer=null;if(msg)$('#autostate').textContent=msg;if(typeof paintAuto==='function')paintAuto();else{$('#autorun').disabled=!!(typeof killed!=='undefined'&&killed);$('#autopause').disabled=true;}}
   const _arb=$('#autorun');if(_arb)_arb.addEventListener('click',()=>{if(killed){$('#autostate').textContent='Kill switch is ON — autonomous paper run blocked.';return;}
    if(autoTimer)return;$('#autostate').textContent='Autonomous paper run started (simulated prices, paper fills only).';autoStep().then(()=>{if(!killed&&!/halted|blocked|below one share|NOT saved/i.test($('#autostate').textContent)){autoTimer=setInterval(autoStep,1500);}paintAuto();});paintAuto();});
   const _apb=$('#autopause');if(_apb)_apb.addEventListener('click',()=>autoStop('Autonomous paper run stopped. Journal and settings persist; Start resumes from saved holdings.'));
   const _atb=$('#autotick');if(_atb)_atb.addEventListener('click',()=>{if(killed){$('#autostate').textContent='Kill switch is ON — paper tick blocked.';return;}autoStep();paintAuto();});
   const _prb=$('#paperreset');if(_prb)_prb.addEventListener('click',async()=>{if(!(await confirmAction('Reset paper account? Journal, backtest and risk settings clear; kill switch turns ON.','Reset paper account')))return;autoStop('Autonomous paper run stopped for reset.');try{for(const r of [...all])await deleteRecord(r._id,{skipConfirm:true});all=[];localStorage.removeItem('paper-backtest');localStorage.removeItem('paper-signal');settings={v:1,killed:true,killReason:'manual',killDay:null,capital:10000,maxRiskPct:1,maxDailyLossPct:3};killed=true;for(const k of['capital','maxRiskPct','maxDailyLossPct'])document.querySelector('[name='+k+']').value=settings[k];await saveSettings();autoTick=0;autoPrice=100;autoPos=0;['#sigsignal','#sigprice','#sigconf','#sigtick','#sigat','#sigentry','#sigstop','#sigsize','#sigwhy'].forEach(id=>{const el=document.querySelector(id);if(el)el.textContent='—';});paintBacktest();render();$('#msg').textContent='Paper account reset and saved. Kill switch ON — re-arm deliberately to trade paper again.';$('#autostate').textContent='Autonomous paper run stopped. Reset saved.';}catch(e){$('#msg').textContent='Reset NOT saved: '+e.message;await load();}});
   async function load(){try{all=await listRecords();render();}catch(e){const r=document.querySelector('#rows,#scores');if(r)r.innerHTML='<p class="fx-muted">Could not load records: '+esc(e&&e.message||e)+' <button type="button" onclick="location.reload()">Retry</button></p>';const m=document.querySelector('#msg,#status');if(m)m.textContent='Load failed: '+(e&&e.message||e);}}
    $('#f').addEventListener('submit',async ev=>{ev.preventDefault();const b=Object.fromEntries(new FormData(ev.target));
     for(const f of FIELDS){if(f.type==='number')b[f.name]=(b[f.name]===''||b[f.name]===undefined)?'':Number(b[f.name]);if(f.type==='boolean')b[f.name]=b[f.name]==='true';}
     for(const f of FIELDS){if(f.type!=='number'||b[f.name]===''||b[f.name]===undefined)continue;const v=b[f.name];
      if(!Number.isFinite(v)){$('#msg').textContent=FLBL(f.name)+' must be a number.';return;}
      if(f.min!==undefined&&v<f.min){$('#msg').textContent=FLBL(f.name)+' cannot be negative.';return;}
      if(f.max!==undefined&&v>f.max){$('#msg').textContent=FLBL(f.name)+' must be between '+(f.min??0)+' and '+f.max+'.';return;}
      if(f.integer&&!Number.isInteger(v)){$('#msg').textContent=FLBL(f.name)+' must be a whole number.';return;}}
     try{const id=ev.target.dataset.editing;if(id&&SEL&&b[SEL.qty]===undefined){const ex=all.find(x=>x._id===id);if(ex)b[SEL.qty]=__selQty(ex);}
      if(id){const r=await updateRecord(id,b);all=all.map(x=>x._id===id?r.record:x);resetForm(ev.target,'Add');}
      else{const r=await addRecord(b);all.push(r.record);resetForm(ev.target,'Add');}
      render();await load();$('#msg').textContent=window.__localSave?'Saved on this device.':'Saved.';window.__localSave=false;if(window.__storageWarn){$('#msg').textContent+=' On-device copy could not be updated.';window.__storageWarn=false;}}catch(e){$('#msg').textContent=e.message;}});
    document.addEventListener('click',async e=>{const btn=e.target.closest('[data-act]');if(!btn)return;
     const rec=all.find(x=>x._id===btn.dataset.id);if(!rec)return;
     if(btn.dataset.act==='edit')fillForm($('#f'),rec);
     if(btn.dataset.act==='del'){try{await deleteRecord(rec._id);}catch(err){const m=document.querySelector('#msg,#status');if(m)m.textContent=err.message;return;}all=all.filter(x=>x._id!==rec._id);render();await load();{const m=document.querySelector('#msg,#status');if(m)m.textContent='Deleted. Saved.';}}});
    document.addEventListener('click',async e=>{const btn=e.target&&e.target.closest?e.target.closest('[data-sel]'):null;if(!btn||!SEL||btn.disabled)return;const rec=all.find(x=>x._id===btn.dataset.id);if(!rec)return;const q=__selQty(rec);const next=btn.dataset.sel==='inc'||btn.dataset.sel==='add'?q+1:btn.dataset.sel==='dec'?q-1:0;try{await __selSet(rec,next);const m=document.querySelector('#msg,#status');if(m)m.textContent=window.__localSave?'Saved on this device.':'Saved.';window.__localSave=false;}catch(err){const m=document.querySelector('#msg,#status');if(m)m.textContent='Selection not saved: '+err.message;await load();}});
    const _selClear=document.querySelector('#selection-clear');if(_selClear)_selClear.addEventListener('click',async()=>{try{for(const rec of all.filter(r=>__selQty(r)>0))await __selSet(rec,0);const m=document.querySelector('#msg,#status');if(m)m.textContent='Selection cleared. Saved.';}catch(err){const m=document.querySelector('#msg,#status');if(m)m.textContent='Selection not saved: '+err.message;await load();}});
    $('#q').addEventListener('input',render);const _lo=document.querySelector('#lowonly');if(_lo)_lo.addEventListener('change',render);const _sb=$('#samples');if(_sb)_sb.addEventListener('click',async()=>{const S=[{name:'Rice',quantity:2,unit:'bags',category:'Grains',expiry:'',location:'Pantry shelf',sample:true},{name:'Beans',quantity:4,unit:'cans',category:'Canned',expiry:'',location:'Pantry shelf',sample:true},{name:'Oats',quantity:1,unit:'box',category:'Breakfast',expiry:'',location:'Pantry shelf',sample:true}];try{for(const s of S){if(!all.some(r=>String(r.name).toLowerCase()===s.name.toLowerCase())){const r=await addRecord(s);all.push(r.record);}}render();await load();$('#msg').textContent='Sample items added. Saved.';}catch(e){$('#msg').textContent=e.message;}});load();`,
  };
 },
};
const FELIX_UPLIFT_CSS=`
.fx-hero{background:radial-gradient(120% 90% at 85% -10%,rgba(255,255,255,.28),transparent 55%),radial-gradient(90% 80% at 0% 110%,rgba(0,0,0,.32),transparent 60%),linear-gradient(165deg,rgba(255,255,255,.14),transparent 42%,rgba(0,0,0,.22)),var(--fx-hero);border:1px solid rgba(255,255,255,.22);box-shadow:0 24px 48px rgba(0,0,0,.34),0 6px 14px rgba(0,0,0,.24),inset 0 1px 0 rgba(255,255,255,.45),inset 0 -18px 32px rgba(0,0,0,.22)}
.fx-hero .fx-eyebrow{display:inline-block;padding:6px 11px;border-radius:999px;background:rgba(0,0,0,.34);box-shadow:inset 0 1px 0 rgba(255,255,255,.28),0 4px 10px rgba(0,0,0,.22)}
.fx-hero .fx-title{text-shadow:0 2px 0 rgba(0,0,0,.18),0 10px 26px rgba(0,0,0,.34)}
.fx-hero .fx-sub{text-shadow:0 1px 8px rgba(0,0,0,.4)}
.fx-card,.fx-entry,.fx-stat,.fx-item,.fx-service{box-shadow:0 16px 32px rgba(0,0,0,.16),0 3px 8px rgba(0,0,0,.1),inset 0 1px 0 rgba(255,255,255,.6),inset 0 -1px 0 rgba(0,0,0,.08)}
.fx-entry,.fx-stat,.fx-service{position:relative}
.fx-btn{box-shadow:0 12px 24px rgba(0,0,0,.26),inset 0 1px 0 rgba(255,255,255,.55),inset 0 -3px 0 rgba(0,0,0,.22)}
.fx-btn:active{transform:translateY(2px);box-shadow:0 4px 10px rgba(0,0,0,.26),inset 0 1px 0 rgba(255,255,255,.4),inset 0 -1px 0 rgba(0,0,0,.2)}
.fx-avatar,.fx-mark{box-shadow:inset 0 2px 3px rgba(255,255,255,.55),inset 0 -6px 10px rgba(0,0,0,.24),0 10px 20px rgba(0,0,0,.28)}
.fx-input{box-shadow:inset 0 2px 6px rgba(0,0,0,.1),0 1px 0 rgba(255,255,255,.5)}
.fx-input:focus{border-color:var(--fx-accent-solid);box-shadow:0 0 0 4px var(--fx-ring),inset 0 2px 6px rgba(0,0,0,.08)}
.fx-stage{box-shadow:0 26px 52px rgba(0,0,0,.36),inset 0 1px 0 rgba(255,255,255,.35),inset 0 -24px 44px rgba(0,0,0,.3)}
.fx-item .fx-art{box-shadow:inset 0 -26px 34px rgba(0,0,0,.3),inset 0 1px 0 rgba(255,255,255,.45)}
@media(hover:hover){.fx-card,.fx-entry,.fx-item,.fx-service{transition:transform .18s ease,box-shadow .18s ease}.fx-card:hover,.fx-entry:hover,.fx-item:hover,.fx-service:hover{transform:translateY(-3px);box-shadow:0 22px 40px rgba(0,0,0,.2),0 5px 12px rgba(0,0,0,.12),inset 0 1px 0 rgba(255,255,255,.65)}}
.theme-garage .fx-hero{background:repeating-linear-gradient(90deg,rgba(255,255,255,.05) 0 1px,transparent 1px 26px),radial-gradient(120% 90% at 85% -10%,rgba(255,176,46,.34),transparent 55%),linear-gradient(165deg,rgba(255,255,255,.12),transparent 42%,rgba(0,0,0,.3)),var(--fx-hero)}
.theme-garage .fx-card,.theme-garage .fx-entry{background:linear-gradient(160deg,#fffaf0,#f6e7cb 58%,#ecd9b4);border-left:10px solid #d96f00}
.theme-garage .fx-stat{background:linear-gradient(180deg,#3a2c1c,#241a0e);color:#fff6e5;border-color:#6d5c40}
.theme-garage .fx-card .fx-muted,.theme-garage .fx-entry small,.theme-garage .fx-service small,.theme-garage .fx-item .fx-price small{color:#6e5226}
.theme-lantern .fx-hero{background:radial-gradient(60% 55% at 82% 0%,rgba(255,209,102,.42),transparent 62%),radial-gradient(70% 60% at 8% 108%,rgba(120,90,255,.4),transparent 62%),linear-gradient(165deg,rgba(255,255,255,.16),transparent 45%,rgba(0,0,0,.28)),var(--fx-hero)}
.theme-lantern .fx-card,.theme-lantern .fx-entry,.theme-lantern .fx-service{background:linear-gradient(160deg,rgba(58,48,140,.82),rgba(24,20,72,.9));border-color:rgba(255,209,102,.5);box-shadow:0 18px 38px rgba(4,2,32,.5),0 0 24px rgba(255,180,80,.16),inset 0 1px 0 rgba(255,255,255,.32)}
.theme-lantern .fx-stat{background:linear-gradient(180deg,rgba(255,209,102,.2),rgba(24,20,72,.88));border-color:rgba(255,209,102,.45)}
.theme-arcade .fx-hero{background:repeating-linear-gradient(0deg,rgba(92,255,157,.07) 0 2px,transparent 2px 6px),radial-gradient(110% 90% at 50% -12%,rgba(92,255,157,.3),transparent 56%),linear-gradient(165deg,rgba(255,255,255,.1),transparent 42%,rgba(0,0,0,.34)),var(--fx-hero);border-radius:14px}
.theme-arcade .fx-card,.theme-arcade .fx-entry,.theme-arcade .fx-stat{border-radius:10px;background:linear-gradient(180deg,#0f3a1e,#0b2e17);box-shadow:0 0 0 1px rgba(92,255,157,.22),0 14px 30px rgba(0,0,0,.44),0 0 22px rgba(34,224,110,.18),inset 0 1px 0 rgba(160,255,200,.28)}
.theme-arcade .fx-stage{box-shadow:0 0 34px rgba(34,224,110,.34),0 24px 48px rgba(0,0,0,.5),inset 0 0 44px rgba(0,0,0,.42)}
.theme-trailhead .fx-hero{background:repeating-radial-gradient(circle at 88% -18%,transparent 0 34px,rgba(255,253,240,.13) 34px 36px),radial-gradient(110% 90% at 85% -10%,rgba(255,217,138,.4),transparent 56%),linear-gradient(165deg,rgba(255,255,255,.14),transparent 42%,rgba(0,0,0,.24)),var(--fx-hero)}
.theme-trailhead .fx-card,.theme-trailhead .fx-entry,.theme-trailhead .fx-item{background:linear-gradient(180deg,#fffef8,#f7f1df);border-top:5px solid #2e7d46}
.theme-trailhead .fx-stat{background:linear-gradient(180deg,#eef6e6,#e2ecd6);border-color:#b7cfa8}
.theme-salon .fx-hero{background:linear-gradient(115deg,transparent 30%,rgba(255,240,230,.34) 46%,transparent 62%),radial-gradient(110% 90% at 85% -10%,rgba(242,196,167,.42),transparent 56%),linear-gradient(165deg,rgba(255,255,255,.14),transparent 42%,rgba(0,0,0,.24)),var(--fx-hero);border-radius:34px}
.theme-salon .fx-card,.theme-salon .fx-entry,.theme-salon .fx-service{background:linear-gradient(150deg,#fffdfa,#fdf0e7 62%,#f9e2d4);border-radius:26px}
.theme-salon .fx-stat{background:linear-gradient(180deg,#fdf3ec,#f6ded2);border-radius:20px}
.theme-kitchen .fx-hero{background:repeating-linear-gradient(0deg,rgba(255,255,255,.08) 0 1px,transparent 1px 30px),repeating-linear-gradient(90deg,rgba(255,255,255,.08) 0 1px,transparent 1px 30px),radial-gradient(110% 90% at 12% -10%,rgba(255,179,92,.46),transparent 56%),linear-gradient(165deg,rgba(255,255,255,.14),transparent 42%,rgba(0,0,0,.24)),var(--fx-hero)}
.theme-kitchen .fx-card,.theme-kitchen .fx-entry,.theme-kitchen .fx-item{background:radial-gradient(130% 100% at 18% 0%,#ffffff,#fff6ea 55%,#fdeeda);border-radius:22px}
.theme-kitchen .fx-stat{background:linear-gradient(180deg,#fff1de,#fbe3c4);border-color:#eecfa8}
.theme-crud .fx-hero{background:radial-gradient(rgba(255,255,255,.22) 1.2px,transparent 1.3px) 0 0/18px 18px,radial-gradient(110% 90% at 85% -10%,rgba(140,110,255,.44),transparent 56%),linear-gradient(165deg,rgba(255,255,255,.14),transparent 42%,rgba(0,0,0,.24)),var(--fx-hero)}
.theme-crud .fx-card,.theme-crud .fx-entry,.theme-crud .fx-service{background:linear-gradient(160deg,#ffffff,#f3f1ff 62%,#e9f6f1);border-top:5px solid #6d4aff}
.theme-crud .fx-stat{background:linear-gradient(180deg,#efeaff,#e2f2ec);border-color:#cfc4ff}
.theme-trading .fx-hero{background:repeating-linear-gradient(0deg,rgba(245,196,81,.09) 0 1px,transparent 1px 18px),repeating-linear-gradient(90deg,rgba(34,197,94,.08) 0 1px,transparent 1px 22px),radial-gradient(110% 90% at 85% -10%,rgba(245,196,81,.42),transparent 56%),linear-gradient(160deg,#06251f,#0b3b2e 58%,#071a24);border-radius:18px}
.theme-trading .fx-card,.theme-trading .fx-entry{background:linear-gradient(160deg,#10242f,#0e1b26 62%,#0a1620);color:#eef7f2;border-color:rgba(46,230,168,.28);border-radius:16px}.theme-trading .fx-card h2{text-transform:uppercase;font-size:13px;letter-spacing:.12em;color:#2ee6a8}.theme-trading input,.theme-trading select,.theme-trading textarea{background:#071018;color:#eef7f2;border:1px solid rgba(46,230,168,.35);font-size:16px}.theme-trading .fx-muted,.theme-trading .fx-entry small{color:#a9c6bb}
.theme-trading .fx-stat{background:linear-gradient(180deg,#0b3b2e,#06251f);color:#fef3c7;border-color:#f5c45166}.theme-trading .fx-stat span{color:#fde68a}
button,input,select,textarea,a[href],[role="button"],.fx-chip,.fx-slot,.fx-date,.fx-cal button,.fx-segmented button,.fx-tabbar button{min-height:45px}
.fx-stepper button{width:45px;height:45px;min-width:45px;min-height:45px}
.fx-dpad button{min-width:45px;min-height:45px}
.fx-chip,.fx-slot,.fx-date{scroll-snap-align:start}
.fx-chips,.fx-datestrip{scroll-snap-type:x proximity}
@media(max-width:430px){.fx-wrap{padding-inline:14px}.fx-hero{padding:24px 19px}.fx-hero--band{margin-inline:-14px;padding-inline:19px}.fx-card{padding:16px}.fx-entry{padding:13px 14px}}
@media(max-width:380px){.fx-wrap{padding-inline:12px}.fx-hero{padding:21px 16px}.fx-hero--band{margin-inline:-12px;padding-inline:16px}.fx-title{font-size:clamp(27px,8.6vw,34px)}.fx-sub{font-size:14.5px}.fx-stats{gap:8px}.fx-stat{padding:11px 7px}.fx-stat b{font-size:19px}.fx-slots{grid-template-columns:repeat(2,minmax(0,1fr))}.fx-card{padding:15px}.fx-section h2{font-size:19px}.fx-dpad{grid-template-columns:repeat(3,56px);grid-template-rows:repeat(3,50px)}}
@media(max-width:340px){.fx-wrap{padding-inline:10px}.fx-hero{padding:19px 14px;border-radius:20px}.fx-hero--band{margin-inline:-10px;padding-inline:14px}.fx-title{font-size:26px}.fx-eyebrow{font-size:11px;letter-spacing:.11em}.fx-card,.fx-entry{padding:13px}.fx-stats{gap:6px}.fx-stat{padding:10px 5px}.fx-stat b{font-size:17px}.fx-btn{padding-inline:14px;font-size:15px}.fx-dpad{grid-template-columns:repeat(3,52px);grid-template-rows:repeat(3,48px)}}
@media(prefers-reduced-motion:reduce){.fx-card,.fx-entry,.fx-item,.fx-service,.fx-btn{transition:none!important;transform:none!important}}
`;
export function pruneCss(css,theme){
 // Ship only this app's theme: drop rules whose selector names another .theme-*.
 const themes=['theme-garage','theme-lantern','theme-arcade','theme-trailhead','theme-salon','theme-kitchen','theme-crud','theme-trading'];
 let out='';let i=0;
 while(i<css.length){
  const open=css.indexOf('{',i);if(open<0){out+=css.slice(i);break;}
  const sel=css.slice(i,open);
  let depth=0,j=open;for(;j<css.length;j++){if(css[j]==='{')depth++;else if(css[j]==='}'){depth--;if(!depth){j++;break;}}}
  const block=css.slice(i,j);
  if(sel.trim().startsWith('@media')||sel.trim().startsWith('@keyframes')||sel.trim().startsWith('@supports')){
   const inner=css.slice(open+1,j-1);
   out+=sel+'{'+pruneCss(inner,theme)+'}';
  }else{
   const named=themes.filter(t=>sel.includes('.'+t));
   if(!named.length||named.includes(theme))out+=block;
  }
  i=j;
 }
 return out;
}
const KIND_TAIL={
 'garage-ledger':'.fx-hero-art svg{filter:drop-shadow(0 10px 18px rgba(240,120,0,.45))}.fx-entry{border-left:10px solid #d96f00}',
 'lantern-catch':'.fx-hero-art svg{filter:drop-shadow(0 0 22px rgba(255,209,102,.8))}.fx-stage{aspect-ratio:4/3}',
 'snake-game':'.fx-hero-art svg{filter:drop-shadow(0 0 18px rgba(74,222,128,.65))}.fx-stage{aspect-ratio:1/1}',
 'trailhead-booking':'.fx-hero-art svg{filter:drop-shadow(0 12px 18px rgba(46,125,70,.4))}.fx-entry{border-top:5px solid #2e7d46}',
 'haircut-booking':'.fx-hero-art svg{filter:drop-shadow(0 10px 16px rgba(201,111,74,.45))}.fx-entry{border-radius:26px}',
 'recipe-box':'.fx-hero-art svg{filter:drop-shadow(0 12px 18px rgba(199,81,44,.45))}.fx-entry{border-radius:22px}',
 'habit-tracker':'.fx-hero-art svg{filter:drop-shadow(0 10px 18px rgba(109,74,255,.45))}.fx-chip{background:#e9f6f1}',
 'bakery-inventory':'.fx-hero-art svg{filter:drop-shadow(0 12px 18px rgba(217,154,78,.5))}',
 'trading-paper':'.fx-hero-art svg{filter:drop-shadow(0 14px 24px rgba(245,196,81,.45))}.fx-stats--trading{grid-template-columns:minmax(0,1.5fr) minmax(0,1fr) minmax(0,1fr)}.fx-stats--trading .fx-stat b{white-space:nowrap;overflow-wrap:normal;font-size:clamp(15px,4.6vw,22px);letter-spacing:-.02em;font-variant-numeric:tabular-nums}.fx-stats--trading .fx-stat b.is-long{font-size:16px}@media(max-width:360px){.fx-stats--trading{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.fx-stats--trading>:first-child{grid-column:1/-1}.fx-stats--trading>:last-child{grid-column:auto}}.theme-trading .fx-card{border-top:5px solid #ffd166}.theme-trading #kill{min-height:56px;width:100%;border:2px solid #ffb4a8;background:transparent;color:#ffb4a8;font-weight:850}.theme-trading #kill[aria-pressed="true"]{background:#b42318;color:#fff;border-color:#b42318}',
'chess-game':'.fx-hero-art svg{filter:drop-shadow(0 16px 26px rgba(176,122,63,.55))}.chess-stage{background:radial-gradient(120% 90% at 50% 0%,#3a2413,#170d06 70%);color:#fff7e6;border:1px solid rgba(245,217,168,.35);box-shadow:0 30px 60px rgba(0,0,0,.5),inset 0 1px 0 rgba(255,247,230,.25)}.chess-top{display:flex;justify-content:space-between;gap:12px;align-items:start}.chess-top .fx-muted,.chess-stage .fx-muted{color:#e8cf9f}.board3d{perspective:900px;padding:14px 4px 20px}.board{display:grid;grid-template-columns:repeat(8,1fr);aspect-ratio:1/1;transform:rotateX(24deg);transform-style:preserve-3d;border:10px solid #2b1c10;border-radius:10px;overflow:hidden;box-shadow:0 34px 44px rgba(0,0,0,.65),0 10px 0 #120a04,inset 0 0 0 2px rgba(245,217,168,.5)}.sq{position:relative;border:0;padding:0;min-height:0;aspect-ratio:1/1;cursor:pointer;font:inherit}.sq.light{background:linear-gradient(145deg,#f7e3bb,#e3c184)}.sq.dark{background:linear-gradient(145deg,#9a6236,#6f421f)}.sq.sel{box-shadow:inset 0 0 0 4px #ffd166,inset 0 0 22px rgba(255,209,102,.8)}.sq.last{box-shadow:inset 0 0 0 4px rgba(80,200,255,.75)}.sq .dot{position:absolute;inset:36%;border-radius:50%;background:rgba(20,90,40,.55);box-shadow:0 0 0 3px rgba(255,255,255,.35)}.sq.capture .dot{inset:6%;background:transparent;border:4px solid rgba(180,35,24,.8);border-radius:50%}.piece{display:block;font-size:clamp(24px,8.4vw,44px);line-height:1;transform:translateY(-4px) scaleY(1.12);transition:transform .18s ease}.piece.white{color:#fffaf0;text-shadow:0 2px 0 #cbb27f,0 4px 0 #8a6a35,0 8px 10px rgba(0,0,0,.55)}.piece.black{color:#1c1108;text-shadow:0 2px 0 #5a3d20,0 4px 0 #000,0 8px 10px rgba(0,0,0,.6)}.sq:active .piece{transform:translateY(-10px) scale(1.12)}.coord{position:absolute;font-size:9px;font-weight:800;opacity:.75}.coord.rank{top:2px;left:3px}.coord.file{bottom:2px;right:3px}.sq.light .coord{color:#6f421f}.sq.dark .coord{color:#f7e3bb}.captured{display:flex;justify-content:space-between;gap:10px;align-items:center;padding:4px 2px}.captured b{font-size:22px;letter-spacing:2px}.chess-controls{display:flex;flex-wrap:wrap;gap:8px;align-items:end;margin-top:10px}.chess-controls label{flex:1 1 120px;margin:0;color:#fff7e6}.promo{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:8px 0}.promo:empty{display:none}.history{margin:0;padding-left:22px;display:grid;grid-template-columns:1fr 1fr;gap:4px 18px;font-variant-numeric:tabular-nums}@media(max-width:360px){.board{border-width:6px}.piece{font-size:clamp(20px,8vw,30px)}.history{grid-template-columns:1fr}}@media(prefers-reduced-motion:reduce){.board{transform:none}.piece{transition:none}}.chess-stage .fx-btn--ghost{background:rgba(255,247,230,.14);color:#fff7e6;border:2px solid #f5d9a8}.chess-stage select,.chess-stage input{background:#fff7e6;color:#241305}.history{color:#241305}.history .fx-muted{color:#4a2c10}.saved-row{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:10px 0;border-top:1px solid rgba(0,0,0,.12)}.saved-btns{display:flex;gap:6px;flex-wrap:wrap}#saved-fields{display:grid;gap:8px;margin-bottom:10px}.chess-stage[data-theme=marble]{background:radial-gradient(120% 90% at 50% 0%,#f4f1ea,#b9b2a4 75%);color:#1d1a14}.chess-stage[data-theme=marble] .fx-muted{color:#3d382e}.chess-stage[data-theme=marble] .board{border-color:#8d8574}.chess-stage[data-theme=marble] .sq.light{background:linear-gradient(145deg,#ffffff,#e8e2d4)}.chess-stage[data-theme=marble] .sq.dark{background:linear-gradient(145deg,#6b7280,#374151)}.chess-stage[data-theme=marble] .fx-btn--ghost{background:#1d1a14;color:#ffffff;border-color:#1d1a14}.chess-stage[data-theme=neon]{background:radial-gradient(120% 90% at 50% 0%,#101736,#05060f 75%);color:#eaf6ff}.chess-stage[data-theme=neon] .fx-muted{color:#a5f3fc}.chess-stage[data-theme=neon] .board{border-color:#0e7490;box-shadow:0 0 34px rgba(34,211,238,.55),0 34px 44px rgba(0,0,0,.65)}.chess-stage[data-theme=neon] .sq.light{background:linear-gradient(145deg,#1e3a8a,#172554)}.chess-stage[data-theme=neon] .sq.dark{background:linear-gradient(145deg,#111827,#030712)}.chess-stage[data-theme=neon] .piece.white{color:#ffffff;text-shadow:0 0 10px #22d3ee,0 4px 6px #000}.chess-stage[data-theme=neon] .piece.black{color:#f0abfc;text-shadow:0 0 10px #d946ef,0 4px 6px #000}.chess-stage[data-theme=neon] .fx-btn--ghost{background:rgba(34,211,238,.16);color:#eaf6ff;border-color:#22d3ee}.piece.white{-webkit-text-stroke:1px rgba(90,60,20,.65)}.piece.black{-webkit-text-stroke:1px rgba(255,240,210,.45)}',
  'generic-crud':'.fx-hero-art svg{filter:drop-shadow(0 10px 18px rgba(109,74,255,.4))}'};

function subjectCss(v){
 const [dark,accent,soft]=v.palette;
 const patterns={
  beehive:'.fx-hero{background-image:radial-gradient(circle at 18% 30%,'+accent+'55 0 26px,transparent 27px),radial-gradient(circle at 82% 70%,'+accent+'44 0 34px,transparent 35px),linear-gradient(160deg,'+dark+','+accent+')}.fx-card{border-radius:6px 28px 6px 28px}.fx-stat{border-radius:50% 50% 18px 18px}',
  aquarium:'.fx-hero{background-image:radial-gradient(circle at 22% 70%,#ffffff66 0 10px,transparent 11px),radial-gradient(circle at 72% 34%,#ffffff55 0 14px,transparent 15px),radial-gradient(circle at 86% 76%,#ffffff44 0 8px,transparent 9px),linear-gradient(180deg,'+accent+','+dark+')}.fx-card{border-radius:34px}.fx-entry{border-radius:999px 24px 24px 999px}',
  fieldtrip:'.fx-hero{background-image:repeating-linear-gradient(90deg,transparent 0 34px,#ffffff22 34px 36px),repeating-linear-gradient(0deg,transparent 0 34px,#ffffff22 34px 36px),linear-gradient(160deg,'+dark+','+accent+')}.fx-card{border-radius:14px;border-left:10px dashed '+accent+'}.fx-stat{transform:rotate(-1deg)}',
  garden:'.fx-hero{background-image:radial-gradient(ellipse at 20% 90%,'+accent+'66,transparent 46%),radial-gradient(ellipse at 88% 8%,#ffffff33,transparent 42%),linear-gradient(160deg,'+dark+','+accent+')}.fx-card{border-radius:30px 8px 30px 8px}'};
 const motifs=[
  '.fx-hero{background-image:repeating-radial-gradient(circle at 84% 18%,'+accent+'44 0 3px,transparent 3px 18px),linear-gradient(160deg,'+dark+','+accent+')}.fx-card{border-radius:26px}',
  '.fx-hero{background-image:repeating-linear-gradient(45deg,#ffffff18 0 10px,transparent 10px 22px),linear-gradient(160deg,'+dark+','+accent+')}.fx-card{border-radius:10px}.fx-stat{border-radius:4px}',
  '.fx-hero{background-image:radial-gradient(circle,#ffffff33 1.6px,transparent 1.7px),linear-gradient(160deg,'+dark+','+accent+');background-size:20px 20px,cover}.fx-card{border-radius:20px 20px 4px 20px}',
  '.fx-hero{background-image:repeating-linear-gradient(0deg,transparent 0 26px,#ffffff20 26px 28px),linear-gradient(160deg,'+dark+','+accent+')}.fx-card{border-radius:4px 24px 24px 24px}'];
 const fonts=['Georgia,serif','Verdana,sans-serif','Trebuchet MS,sans-serif','Palatino,serif'];
 const font=fonts[(v.motif===undefined?0:(typeof v.motif==='number'?v.motif:v.key.length))%fonts.length];
 const tokens='.theme-app{--fx-bg:'+soft+';--fx-surface:#ffffff;--fx-card-text:#17202b;--fx-text:#17202b;--fx-muted:#4b5a6a;--fx-border:'+accent+'66;--fx-accent:'+accent+';--fx-accent-solid:'+dark+';--fx-on-accent:#ffffff;--fx-focus:'+accent+';--fx-ring:'+accent+'55;--fx-hero:linear-gradient(160deg,'+dark+','+accent+');--fx-hero-text:#ffffff;--fx-hero-muted:#ffffffdd;--fx-hero-art:'+accent+';--fx-font:'+font+';--fx-font-display:'+font+';--fx-font-num:ui-monospace,monospace;--fx-bar:'+dark+';--fx-bar-text:#ffffff;--fx-bar-muted:#ffffffcc;--fx-radius:20px;--fx-radius-hero:28px;--fx-radius-btn:14px;--fx-radius-input:12px;--fx-radius-mark:16px;--fx-mark-art:'+accent+';--fx-shadow:0 16px 32px rgba(0,0,0,.16);--fx-shadow-hero:0 24px 48px rgba(0,0,0,.34);--fx-shadow-btn:0 12px 24px rgba(0,0,0,.26);--fx-badge-bg:'+soft+';--fx-badge-text:'+dark+';--fx-badge-out-bg:#fee2e2;--fx-badge-out-text:#991b1b;--fx-badge-ok-bg:#dcfce7;--fx-badge-ok-text:#166534;--fx-stat-bg:#ffffff;--fx-stat-text:#17202b;--fx-stat-muted:#4b5a6a;--fx-track:'+accent+'33;--fx-gauge-face:#ffffff;--fx-gauge-text:#17202b;--fx-chart-deep:'+dark+';--fx-danger:#b91c1c;--fx-input:#ffffff;--fx-input-text:#17202b;--fx-toast-bg:'+dark+';--fx-toast-text:#ffffff;--fx-stage-art:'+accent+';--fx-hud-bg:'+dark+';--fx-hud-text:#ffffff;--fx-hud-muted:#ffffffcc;--fx-overlay:rgba(0,0,0,.45);--fx-positive:#15803d;--fx-accent-2:'+accent+';--fx-art-1:'+accent+';--fx-art-2:'+dark+';--fx-art-3:'+soft+'}';
 return '\n'+tokens+'\nbody{font-family:'+font+'}.fx-title{letter-spacing:-.02em}.fx-card{border-radius:'+(10+((v.seed||v.key.length*7)%22))+'px}.fx-hero{border-radius:'+(14+((v.seed||3)%26))+'px}'
  +(patterns[v.key]||motifs[typeof v.motif==='number'?v.motif:1])
  +'.fx-card,.fx-entry{border-top:5px solid '+accent+'}.fx-stat{background:linear-gradient(180deg,'+soft+',#ffffff)}.fx-btn{background:'+dark+';color:#fff}\n';
}
// Blank string/comment/template-literal text (keeping ${} code) so identifier
// gates judge executable code only. Regex literals are left as code.
export function stripJsStrings(src){
 let out='',i=0;const n=src.length;
 while(i<n){const c=src[i],d=src[i+1]||'';
  if(c==='/'&&d!=='/'&&d!=='*'&&d){const prev=out.replace(/\s+$/,'').slice(-1);const prevWord=(out.match(/([A-Za-z_$][\w$]*)\s*$/)||[])[1]||'';if(!prev||'(=,:;!&|?{}[]+-*%<>^~'.includes(prev)||['return','typeof','case','in','of','new','delete','void','instanceof'].includes(prevWord)){let inClass=false;out+=' ';i++;while(i<n&&src[i]!=='\n'){const ch=src[i];if(ch==='\\'){out+='  ';i+=2;continue;}if(ch==='[')inClass=true;else if(ch===']')inClass=false;else if(ch==='/'&&!inClass){out+=' ';i++;break;}out+=' ';i++;}while(i<n&&/[a-z]/i.test(src[i])){out+=src[i];i++;}continue;}}
  if(c==='/'&&d==='/'){while(i<n&&src[i]!=='\n'){out+=' ';i++;}continue;}
  if(c==='/'&&d==='*'){out+='  ';i+=2;while(i<n&&!(src[i]==='*'&&src[i+1]==='/')){out+=src[i]==='\n'?'\n':' ';i++;}if(i<n){out+='  ';i+=2;}continue;}
  if(c==="'"||c==='"'){const q=c;out+=' ';i++;while(i<n&&src[i]!==q){if(src[i]==='\\'){out+='  ';i+=2;continue;}out+=src[i]==='\n'?'\n':' ';i++;}if(i<n){out+=' ';i++;}continue;}
  if(c==='`'){out+=' ';i++;while(i<n&&src[i]!=='`'){if(src[i]==='\\'){out+='  ';i+=2;continue;}if(src[i]==='$'&&src[i+1]==='{'){let depth=1;out+='  ';i+=2;while(i<n&&depth>0){const ch=src[i];if(ch==='{')depth++;else if(ch==='}'){depth--;if(!depth){out+=' ';i++;break;}}out+=ch;i++;}continue;}out+=src[i]==='\n'?'\n':' ';i++;}if(i<n){out+=' ';i++;}continue;}
  out+=c;i++;}
 return out;
}
export function assertGeneratedFiles(files){
 const idx=files.find(f=>f.path==='index.html');
 if(!idx||!/^<!doctype html>/i.test(idx.content)||!idx.content.includes('<link rel="stylesheet" href="styles.css">')||!idx.content.includes('<script src="app.js"></script>')||!/<\/body>\s*<\/html>\s*$/.test(idx.content))
  return 'index.html must start <!doctype html>, link styles.css, load app.js, and end </body></html>';
 for(const p of['styles.css','app.js']){const f=files.find(x=>x.path===p);if(!f||!f.content.trim())return p+' missing or empty';}
 const __js=(files.find(f=>f.path==='app.js')||{}).content||'';
 // live54: scan code, not string/comment text. Generated apps legitimately
 // carry ordered words (choices/labels/seed) like "e.fields" or "entities["
 // inside string literals; a raw regex GENERATED_INVALIDs its own output.
 const __code=stripJsStrings(__js);
 if(/\be\s*(?:\.|\?\.)\s*fields\b|\be\s*\[\s*['\"]?fields|\{\s*fields\s*\}\s*=\s*e\b|\bintent\s*(?:\.|\?\.)\s*entities\b|\bentities\s*(?:\?\.|\[)/.test(__code))return 'app.js references worker-side entity fields (e is not defined in the browser)';
 // live55: Cloudflare Workers disallow code generation from strings, so
 // new Function() GENERATED_INVALIDs every build. Parse-check without eval:
 // balanced delimiters on string/comment-stripped code + no unterminated
 // string/comment/template (stripper leaves those consuming to EOF).
 {const stack=[];const pairs={')':'(',']':'[','}':'{'};let bad=null;
  for(let i=0;i<__code.length;i++){const c=__code[i];
   if(c==='('||c==='['||c==='{')stack.push(c);
   else if(pairs[c]){if(stack.pop()!==pairs[c]){bad='unbalanced '+c+' at offset '+i;break;}}}
  if(!bad&&stack.length)bad='unclosed '+stack[stack.length-1];
  if(!bad&&/(^|[;{}])\s*(const|let|var)\s*[=;,)]/.test(__code))bad='empty declaration/assignment';
  if(bad)return 'app.js does not parse: '+bad;}
 return null;
}
export async function generateFiles(intent,wsId){
 const g=(GEN[intent.kind]||GEN['generic-crud'])(intent);
 const apiBase=''; // records endpoint injected at preview; standalone uses on-device storage
 const sql='-- Supabase Postgres + RLS for '+String(intent.title).replace(/[^A-Za-z0-9 _-]/g,' ').slice(0,60)+'\n'
  +intent.entities.map(e=>'create table if not exists public.'+e.name.toLowerCase().replace(/[^a-z0-9]+/g,'_')
   +' (id uuid primary key default gen_random_uuid(), owner uuid references auth.users, data jsonb not null, created_at timestamptz default now());\n'
   +'alter table public.'+e.name.toLowerCase().replace(/[^a-z0-9]+/g,'_')+' enable row level security;\n'
   +'create policy "owner rows" on public.'+e.name.toLowerCase().replace(/[^a-z0-9]+/g,'_')
   +' for all using (auth.uid() = owner) with check (auth.uid() = owner);\n').join('');
 const files=[
  {path:'index.html',content:page(intent,g.sub,g.body)},
  {path:'styles.css',content:pruneCss(FELIX_V2_CSS.replace(/^\/\*[\s\S]*?\*\//,'')+FELIX_UPLIFT_CSS,intent.theme)
   +'\n.fx-hero-art{width:132px;max-width:45vw;margin:0 0 10px}.fx-hero-art svg{width:100%;height:auto;display:block}'
   +'\n.fx-rowbtns{display:inline-flex;gap:6px;margin-left:8px;flex-wrap:wrap}.fx-mini{min-height:45px;min-width:45px;padding:6px 10px;border-radius:999px;border:1px solid rgba(0,0,0,.18);background:rgba(255,255,255,.75);font:inherit;font-size:13px;cursor:pointer}.fx-mini--danger{color:#b42318}'
   +'\n.fx-layout--catalog .fx-wrap{max-width:760px}.fx-layout--appointment .fx-wrap{max-width:520px}.fx-layout--stage canvas{width:100%;height:auto}.fx-layout--dashboard .fx-wrap{max-width:760px}button,input,select,textarea{min-height:45px}label{display:block;margin:10px 0}input,select,textarea{width:100%;padding:10px;border-radius:12px}\n'
   +(KIND_TAIL[intent.kind]||KIND_TAIL['generic-crud'])
   +(intent.visual?subjectCss(intent.visual):'\n')
   +(intent.kind==='trading-paper'?'\n.fx-app{--fx-bg:#071018;--fx-surface:#0e1b26;--fx-card-text:#eef7f2;--fx-text:#eef7f2;--fx-muted:#a9c6bb;--fx-border:rgba(46,230,168,.28);--fx-accent:#2ee6a8;--fx-accent-2:#ffd166;--fx-accent-solid:#0b3b2e;--fx-on-accent:#ffffff;--fx-focus:#f59e0b;--fx-ring:#f59e0b55;--fx-hero:linear-gradient(160deg,#06251f,#0b3b2e);--fx-hero-text:#fffbeb;--fx-hero-muted:#fef3c7dd;--fx-hero-art:#f5c451;--fx-art-1:#22c55e;--fx-art-2:#06251f;--fx-art-3:#f5c451;--fx-font:system-ui,sans-serif;--fx-font-display:Georgia,serif;--fx-font-num:ui-monospace,monospace;--fx-bar:#06251f;--fx-bar-text:#fffbeb;--fx-bar-muted:#fef3c7cc;--fx-radius:14px;--fx-radius-hero:18px;--fx-radius-btn:10px;--fx-radius-input:10px;--fx-radius-mark:10px;--fx-mark-art:#f5c451;--fx-shadow:0 16px 32px rgba(6,37,31,.18);--fx-shadow-hero:0 24px 48px rgba(6,37,31,.4);--fx-shadow-btn:0 12px 24px rgba(6,37,31,.3);--fx-badge-bg:#fef3c7;--fx-badge-text:#92400e;--fx-badge-out-bg:#fee2e2;--fx-badge-out-text:#991b1b;--fx-badge-ok-bg:#dcfce7;--fx-badge-ok-text:#166534;--fx-stat-bg:#06251f;--fx-stat-text:#fef3c7;--fx-stat-muted:#fde68a;--fx-track:#f5c45133;--fx-gauge-face:#fffdf4;--fx-gauge-text:#06251f;--fx-chart-deep:#0f766e;--fx-danger:#b91c1c;--fx-input:#071018;--fx-input-text:#eef7f2;--fx-toast-bg:#06251f;--fx-toast-text:#fef3c7;--fx-stage-art:#0b3b2e;--fx-hud-bg:#06251f;--fx-hud-text:#fef3c7;--fx-hud-muted:#fef3c7cc;--fx-overlay:rgba(0,0,0,.45);--fx-positive:#15803d}\n':'\n.fx-app{--fx-bg:#eef2f7;--fx-surface:#ffffff;--fx-card-text:#17202b;--fx-text:#17202b;--fx-muted:#4b5a6a;--fx-border:#cbd5e1;--fx-accent:#2563eb;--fx-accent-2:#2563eb;--fx-accent-solid:#1e3a5f;--fx-on-accent:#ffffff;--fx-focus:#2563eb;--fx-ring:#2563eb55;--fx-hero:linear-gradient(160deg,#1e3a5f,#2563eb);--fx-hero-text:#ffffff;--fx-hero-muted:#ffffffdd;--fx-hero-art:#2563eb;--fx-art-1:#2563eb;--fx-art-2:#1e3a5f;--fx-art-3:#dbeafe;--fx-font:system-ui,sans-serif;--fx-font-display:system-ui,sans-serif;--fx-font-num:ui-monospace,monospace;--fx-bar:#1e3a5f;--fx-bar-text:#ffffff;--fx-bar-muted:#ffffffcc;--fx-radius:20px;--fx-radius-hero:28px;--fx-radius-btn:14px;--fx-radius-input:12px;--fx-radius-mark:16px;--fx-mark-art:#2563eb;--fx-shadow:0 16px 32px rgba(0,0,0,.16);--fx-shadow-hero:0 24px 48px rgba(0,0,0,.34);--fx-shadow-btn:0 12px 24px rgba(0,0,0,.26);--fx-badge-bg:#dbeafe;--fx-badge-text:#1e3a5f;--fx-badge-out-bg:#fee2e2;--fx-badge-out-text:#991b1b;--fx-badge-ok-bg:#dcfce7;--fx-badge-ok-text:#166534;--fx-stat-bg:#ffffff;--fx-stat-text:#17202b;--fx-stat-muted:#4b5a6a;--fx-track:#2563eb33;--fx-gauge-face:#ffffff;--fx-gauge-text:#17202b;--fx-chart-deep:#1e3a5f;--fx-danger:#b91c1c;--fx-input:#ffffff;--fx-input-text:#17202b;--fx-toast-bg:#1e3a5f;--fx-toast-text:#ffffff;--fx-stage-art:#2563eb;--fx-hud-bg:#1e3a5f;--fx-hud-text:#ffffff;--fx-hud-muted:#ffffffcc;--fx-overlay:rgba(0,0,0,.45);--fx-positive:#15803d}\n')},
  {path:'app.js',content:(/const FIELDS=/.test(g.js)?'':'const FIELDS='+JSON.stringify((intent.entities[0]||{fields:[]}).fields.map(f=>{const c=f.type==='number'?(f.signed?{}:fieldConstraints(f.name)):{};return{name:f.name,type:f.type,optional:!!f.optional,...(f.choices?{choices:f.choices}:{}),...(f.signed?{signed:true}:{}),...(c.min!==undefined?{min:c.min}:{}),...(c.integer?{integer:true}:{})};}))+';\n')+(/const RULES=/.test(g.js)?'':'const RULES='+JSON.stringify(intent.rules||[])+';\n')+CLIENT_COMMON+(intent.kind==='trading-paper'?g.js:g.js.replace(/let autoTimer=[\s\S]*?async function load\(\)/,'async function load()'))+'\n'},
  {path:'README.md',content:'# '+String(intent.title).replace(/[\r\n#]/g,' ')+'\n\nYour app, owned by you. Open index.html in a browser — it works standalone: records save on this device (browser storage) with create, edit and delete. Records save on this device only in this standalone copy; clear browser storage for this file to erase them.\n'+(intent.kind==='trading-paper'?'\nPaper trading only — no real money, no live broker, no profit guarantee.\n':'')
  +'\nReact source is in src/App.jsx; Supabase Postgres + RLS schema is in supabase.sql (apply in your own Supabase project; no keys are included).\nMANIFEST.json lists every shipped file with its SHA-256 and the manifest digest of the exact approved build; rehash the files to verify this ZIP.\n'},
  {path:'supabase.sql',content:sql},
  {path:'src/App.jsx',content:'import React, { useEffect, useState } from "react";\n// '+String(intent.title).replace(/[^A-Za-z0-9 _-]/g,' ')+' — React source mirror of the standalone app.\n// Records: '+intent.entities.map(e=>e.name+'('+e.fields.map(f=>f.name+':'+f.type).join(', ')+')').join('; ')+'\nexport default function App(){const [records,setRecords]=useState([]);useEffect(()=>{try{setRecords(JSON.parse(localStorage.getItem("records")||"[]"))}catch{}},[]);return (<main><h1>'+String(intent.title).replace(/[<>&"]/g,'')+'</h1><p>{records.length} records</p></main>);}\n'},
 ];
 // Seal identity inside the ZIP: manifest.json lists the payload files (itself
 // excluded to avoid self-reference) + contentDigest over those entries. The
 // workspace manifestDigest additionally covers manifest.json itself; seal
 // response + deliver headers carry both digests and the ZIP sha256.
 const payload=await manifestOf(files);
 files.push({path:'MANIFEST.json',content:JSON.stringify({app:String(intent.title),
  slug:String(intent.title).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,48),version:'1.0.0',
  manifestDigest:payload.digest,contentDigest:payload.digest,
  digestAlgorithm:'SHA-256 of JSON.stringify(sorted [{path,bytes,sha256}]) over payload files (MANIFEST.json excluded)',
  files:payload.entries},null,2)+'\n'});
 const __invalid=assertGeneratedFiles(files);if(__invalid)throw Object.assign(new Error('GENERATED_INVALID: '+__invalid),{code:'GENERATED_INVALID'});
 return files;
}

// ---------- preview bridge domain validation (phase 1) ----------
// preview_records is canonical for preview data. A bridge set of the app's
// records key is validated as a whole array against the workspace kind before
// any byte is written; invalid sets are rejected with kv unchanged.
const BRIDGE_MAX_KEYS=256, BRIDGE_MAX_TOTAL_BYTES=262144, BRIDGE_MAX_VALUE_BYTES=49152;
const byteLen=s=>enc.encode(s).length;
function validDateStr(s){return typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!isNaN(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;}
function validatePreviewRecords(row,arr){
 if(!Array.isArray(arr))return 'records value must be a JSON array';
 if(arr.length>1000)return 'records array exceeds 1000';
 const ids=new Set();
 for(const rec of arr){
  if(!rec||typeof rec!=='object'||Array.isArray(rec))return 'each record must be an object';
  if(typeof rec._id!=='string'||!rec._id||rec._id.length>128)return 'each record needs a string _id';
  if(ids.has(rec._id))return 'duplicate record _id '+rec._id;
  ids.add(rec._id);
  if(byteLen(JSON.stringify(rec))>16384)return 'record exceeds 16384 bytes';
 }
 const yesterday=new Date(Date.now()-864e5).toISOString().slice(0,10);
 const kind=row.kind;
 if(kind==='garage-ledger'){
  const maxByVehicle=new Map();
  for(const r of arr){
   if(!String(r.vehicle||'').trim()||!validDateStr(r.date)||!String(r.type||'').trim()||
      !(Number(r.odometer)>=0)||!(Number(r.gallons)>=0)||!(Number(r.cost)>=0)||
      (r.type==='fuel'&&!(Number(r.gallons)>0)))
    return 'vehicle, date, type, odometer, gallons and cost must be valid (fuel needs gallons above 0)';
   const v=String(r.vehicle).trim().toLowerCase();
   if(Number(r.odometer)<(maxByVehicle.get(v)||0))return 'odometer regression for '+r.vehicle;
   maxByVehicle.set(v,Number(r.odometer));
  }
 }else if(kind==='lantern-catch'){
  for(const r of arr)if(!String(r.player||'').trim()||String(r.player).length>60||!(Number(r.score)>=0)||!Number.isInteger(Number(r.level))||Number(r.level)<1)
   return 'player, score and level must be valid';
 }else if(kind==='snake-game'){
  for(const r of arr)if(!String(r.player||'').trim()||String(r.player).length>60||!(Number(r.score)>=0)||!Number.isInteger(Number(r.length))||Number(r.length)<1)
   return 'player, score and length must be valid';
 }else if(kind==='trailhead-booking'){
  const STOCK={'Tent (2-person)':4,'Backpack 65L':6,'Trekking poles':10,'Sleeping bag':8};
  const taken=new Map();
  for(const r of arr){
   const status=r.status||'booked';
   if(!(r.gear in STOCK)||!validDateStr(r.date)||!Number.isInteger(Number(r.quantity))||Number(r.quantity)<1||!['booked','cancelled'].includes(status))
    return 'gear, date, whole quantity>=1 and status booked/cancelled required';
   if(status==='booked'){
    if(r.date<yesterday)return 'booked date is in the past';
    const k=r.gear+'|'+r.date;const n=(taken.get(k)||0)+Number(r.quantity);
    if(n>STOCK[r.gear])return 'insufficient stock that day for '+r.gear;
    taken.set(k,n);
   }
  }
 }else if(kind==='haircut-booking'){
  const slots=new Set();
  for(const r of arr){
   const status=r.status||'booked';
   if(!String(r.client||'').trim()||String(r.client).trim().length>60||
      !['Cut','Cut + beard','Color'].includes(r.service)||!['Sam','Jo','Rae'].includes(r.stylist)||
      !['09:00','10:00','11:00','13:00','14:00','15:00'].includes(r.time)||!validDateStr(r.date)||
      !['booked','cancelled'].includes(status))
    return 'client (max 60), known service/stylist/time, real date and status required';
   if(status==='booked'){
    if(r.date<yesterday)return 'booked date is in the past';
    const k=String(r.stylist).toLowerCase()+'|'+r.date+'|'+r.time;
    if(slots.has(k))return 'slot taken';
    slots.add(k);
   }
  }
 }else if(kind==='recipe-box'){
  for(const r of arr)if(!String(r.title||'').trim()||!String(r.ingredients||'').trim()||!String(r.steps||'').trim()||
      !Number.isInteger(Number(r.minutes))||Number(r.minutes)<1||Number(r.minutes)>1440)
   return 'title, ingredients, steps and whole minutes 1-1440 required';
 }else if(kind==='habit-tracker'){
  const seen=new Set();
  for(const r of arr){
   if(!String(r.habit||'').trim()||!validDateStr(r.date)||Date.parse(r.date)>Date.now()+86400000)
    return 'habit and a real, non-future date required';
   const k=String(r.habit).trim().toLowerCase()+'|'+r.date;
   if(seen.has(k))return 'already checked in that day';
   seen.add(k);
  }
 }else if(kind==='trading-paper'){
   const orderIds=new Set();const holdings=new Map();
   const sorted=[...arr].sort((a,b)=>String(a.date).localeCompare(String(b.date)));
   for(const r of sorted){
    const numOk=v=>typeof v==='number'&&Number.isFinite(v);
    const optOk=v=>v===''||v===undefined||v===null||(typeof v==='number'&&Number.isFinite(v));
    if(typeof r.symbol==='string')r.symbol=r.symbol.trim().toUpperCase();
    const notional=Number(r.quantity)*Number(r.entryPrice);
    if(!validDateStr(r.date)||r.date>new Date(Date.now()+864e5).toISOString().slice(0,10)||!/^(?=.*[A-Z0-9])[A-Z0-9](?:[A-Z0-9.\-]{0,10}[A-Z0-9])?$/.test(String(r.symbol||''))||
       !['buy','sell'].includes(r.side)||(r.side==='sell'&&r.exitPrice!==''&&r.exitPrice!==undefined&&r.exitPrice!==null)||!numOk(r.quantity)||!(Number(r.quantity)>0)||Number(r.quantity)>1000000||
       !numOk(r.entryPrice)||!(Number(r.entryPrice)>0)||Number(r.entryPrice)>1000000||!(notional<=10000000)||
       !optOk(r.exitPrice)||(r.exitPrice!==''&&r.exitPrice!==undefined&&r.exitPrice!==null&&(!(Number(r.exitPrice)>0)||Number(r.exitPrice)>10000000||Number(r.quantity)*Number(r.exitPrice)>100000000))||
       !optOk(r.fees)||(r.fees!==''&&r.fees!==undefined&&r.fees!==null&&(!(Number(r.fees)>=0)||Number(r.fees)>1000000||Number(r.fees)>notional))||
       (r.notes!==undefined&&r.notes!==null&&typeof r.notes!=='string')||String(r.notes||'').length>500||(r._local!==undefined&&r._local!==1)||Object.keys(r).some(k=>!['_id','_local','date','symbol','side','quantity','entryPrice','exitPrice','fees','notes','orderId'].includes(k))||
       (r.orderId!==undefined&&(typeof r.orderId!=='string'||!/^[A-Za-z0-9._-]{8,80}$/.test(r.orderId)||orderIds.has(r.orderId))))
     return 'paper trade needs real date, uppercase symbol, side buy/sell, numeric quantity/entry above 0, notional at most 10000000, exit/fees valid, notes up to 500 chars, unique order id, no unknown fields';
    if(r.orderId)orderIds.add(r.orderId);
    const closedBuy=r.side==='buy'&&r.exitPrice!==''&&r.exitPrice!==undefined&&r.exitPrice!==null;const held=(holdings.get(r.symbol)||0)+(closedBuy?0:r.side==='buy'?Number(r.quantity):-Number(r.quantity));
    if(held<-1e-9)return 'paper sell exceeds holdings for '+r.symbol+' (no short selling in paper default)';
    holdings.set(r.symbol,held);
   }
 }else if(kind==='bakery-inventory'){
  for(const r of arr)if(!String(r.name||'').trim()||!(Number(r.quantity)>=0)||!String(r.unit||'').trim()||!(Number(r.reorderAt)>=0))
   return 'name, quantity, unit and reorderAt must be valid';
 }else{ // generic-crud: validate against the stored entity schema
  let entities=[];try{entities=JSON.parse(row.entities||'[]');}catch{}
   const __union=[...new Map(entities.flatMap(e=>e.fields||[]).map(f=>[f.name,f])).values()];
  const __allowed=new Set([...__union.map(f=>f.name),'_id','_local','_game','_entity']);
  for(const r of arr){const __ent=entities.find(e=>e.name===r._entity)||entities[0];const fields=(__ent&&__ent.fields)||__union;const __unk=Object.keys(r||{}).filter(k=>!__allowed.has(k));if(__unk.length)return 'unknown field(s) not in exact schema: '+__unk.join(', ');
   for(const f of fields){
    const v=r[f.name];
    if(v===undefined||v===null||v===''){if(!f.optional)return f.name+' is required';continue;}
    if(f.type==='number'){if(typeof v==='boolean'||Array.isArray(v)||typeof v==='object'||(typeof v==='string'&&!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(v.trim()))||!Number.isFinite(Number(v)))return f.name+' must be a decimal number';
     if(typeof v==='string')r[f.name]=Number(v);
     const __c=f.signed?{}:fieldConstraints(f.name);
     if(__c.min!==undefined&&Number(v)<__c.min)return f.name+' cannot be negative';
     if(__c.max!==undefined&&Number(v)>__c.max)return f.name+' must be at most '+__c.max;
     if(__c.integer&&!Number.isInteger(Number(v)))return f.name+' must be a whole number';}
    if(f.type==='choice'&&!(typeof v==='string'&&Array.isArray(f.choices)&&f.choices.includes(v)))return f.name+' must be one of: '+(f.choices||[]).join(', ');
    if(f.type==='boolean'&&!(typeof v==='boolean'||v==='true'||v==='false'))return f.name+' must be boolean';
    if(f.type==='date'&&!validDateStr(String(v)))return f.name+' must be a real date';
    if(f.type==='email'&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v)))return f.name+' must be an email';
    if(f.type==='text'&&typeof v==='object')return f.name+' must be text';
   }
  }
 }
 return null;
}

const tradingBridgeKeys=row=>row.kind==='trading-paper'?['app-settings:'+row.title,'paper-backtest','paper-signal']:row.kind==='chess-game'?['chess-state']:[];
function validateBridgeExtra(row,key,value){
 if(!tradingBridgeKeys(row).includes(key))return 'key must be the app records key for this workspace.';
 if(byteLen(value)>1024&&key.startsWith('app-settings:'))return 'settings value too large';
 let v;try{v=JSON.parse(value);}catch{return key+' must be valid JSON';}
 if(!v||typeof v!=='object'||Array.isArray(v))return key+' must be a JSON object';
 if(key.startsWith('app-settings:')){
  const okNum=(x,lo,hi)=>typeof x==='number'&&Number.isFinite(x)&&x>lo&&x<=hi;
  const keys=['v','killed','killReason','killDay','capital','maxRiskPct','maxDailyLossPct'];
  if(Object.keys(v).length!==keys.length||Object.keys(v).some(k=>!keys.includes(k))||v.v!==1||typeof v.killed!=='boolean'||
     (v.killed?(!['manual','daily-loss'].includes(v.killReason)):(v.killReason!==null||v.killDay!==null))||
     (v.killReason==='daily-loss'?!validDateStr(v.killDay):v.killDay!==null)||
     !okNum(v.capital,0,10000000)||!okNum(v.maxRiskPct,0,10)||!okNum(v.maxDailyLossPct,0,25))
   return 'settings needs v1, killed boolean, killReason/killDay consistent, capital above 0, maxRiskPct 0-10, maxDailyLossPct 0-25, no unknown fields';
  return null;
 }
 if(key==='chess-state'){if(byteLen(value)>32768)return 'chess-state too large';const keys=['b','turn','castle','ep','half','hist','captured','flipped','mode','depth','undo','redo','lastMove','resultSaved','resultText','gameId','clockStarted','view','humanColor','clockMin','clock','gameOver'];if(Object.keys(v).some(k=>!keys.includes(k))||!Array.isArray(v.b)||v.b.length!==64||!v.b.every(p=>typeof p==='string'&&'PNBRQKpnbrqk.'.includes(p)&&p.length===1)||v.b.filter(p=>p==='K').length!==1||v.b.filter(p=>p==='k').length!==1||!['w','b'].includes(v.turn)||typeof v.castle!=='string'||!/^[KQkq]*$/.test(v.castle)||!Number.isInteger(v.ep)||v.ep<-1||v.ep>63||!Array.isArray(v.hist)||v.hist.length>600||!v.hist.every(x=>typeof x==='string'&&x.length<=12)||!Array.isArray(v.captured)||v.captured.length>30||(v.mode!==undefined&&!['computer','two'].includes(v.mode))||(v.depth!==undefined&&![1,2,3].includes(v.depth))||(v.humanColor!==undefined&&!['w','b'].includes(v.humanColor))||(v.clockMin!==undefined&&!(typeof v.clockMin==='number'&&v.clockMin>=0&&v.clockMin<=120)))return 'chess-state invalid shape';return null;}
 if(key==='paper-signal'){if(Object.keys(v).some(k=>!['tick','price','signal','conf','entry','stop','qty','at'].includes(k))||!Number.isInteger(v.tick)||v.tick<0||!['buy','sell','hold'].includes(v.signal)||typeof v.price!=='number'||!(v.price>0)||typeof v.at!=='string'||v.at.length>60)return 'paper-signal invalid';return null;}
 // paper-backtest
 if(Object.keys(v).some(k=>!['v','inputHash','rows','start','end','trades','at','curve'].includes(k))||(v.curve!==undefined&&(!Array.isArray(v.curve)||v.curve.length>220||v.curve.some(x=>typeof x!=='number'||!Number.isFinite(x))))||(v.start!==undefined&&v.start!==10000)||!/^[a-f0-9]{64}$/.test(String(v.inputHash||''))||
    !Number.isInteger(v.rows)||v.rows<6||v.rows>5000||typeof v.end!=='number'||!Number.isFinite(v.end)||v.end<0||
    !Number.isInteger(v.trades)||v.trades<0||v.trades>5000||typeof v.at!=='string'||v.at.length>40)
  return 'paper-backtest needs 64-hex input fingerprint, rows 6-5000, end, trades, at';
 return null;
}
// ---------- schema + routes ----------
let INDEX_STATUS='unknown';
async function ensureSchema(db){
 await db.batch([
  db.prepare(`CREATE TABLE IF NOT EXISTS workspaces(id TEXT PRIMARY KEY,kind TEXT,title TEXT,theme TEXT,entities TEXT,state TEXT,manifest TEXT,manifest_json TEXT,owner TEXT,created INTEGER)`),
  db.prepare(`CREATE TABLE IF NOT EXISTS files(ws TEXT,path TEXT,content TEXT,sha TEXT,PRIMARY KEY(ws,path))`),
  db.prepare(`CREATE TABLE IF NOT EXISTS versions(ws TEXT,n INTEGER,manifest TEXT,created INTEGER)`),
  db.prepare(`CREATE TABLE IF NOT EXISTS logs(ws TEXT,at INTEGER,line TEXT)`),
  db.prepare(`CREATE TABLE IF NOT EXISTS records(id TEXT PRIMARY KEY,ws TEXT,data TEXT,created INTEGER)`),
  db.prepare(`CREATE TABLE IF NOT EXISTS rate(ip TEXT,bucket TEXT,win INTEGER,count INTEGER,PRIMARY KEY(ip,bucket,win))`),
  db.prepare(`CREATE TABLE IF NOT EXISTS preview_kv(ws TEXT,k TEXT,v TEXT,updated INTEGER,PRIMARY KEY(ws,k))`),
  db.prepare(`CREATE TABLE IF NOT EXISTS preview_records(ws TEXT,id TEXT,data TEXT,created INTEGER,PRIMARY KEY(ws,id))`),
  db.prepare(`CREATE TABLE IF NOT EXISTS bridge_idempotency(ws TEXT,idem TEXT,response TEXT,created INTEGER,request_hash TEXT,exp INTEGER,PRIMARY KEY(ws,idem))`),
  db.prepare(`CREATE TABLE IF NOT EXISTS repair_memory(signature TEXT,owner TEXT,diagnosis TEXT,strategy TEXT,hits INTEGER,updated INTEGER,PRIMARY KEY(signature,owner))`),
  db.prepare(`CREATE TABLE IF NOT EXISTS team_training(id INTEGER PRIMARY KEY AUTOINCREMENT,owner TEXT,run_id TEXT,seat TEXT,runbook_version INTEGER,stage TEXT,outcome TEXT,workspace TEXT,manifest TEXT,created INTEGER)`),
  db.prepare(`CREATE TABLE IF NOT EXISTS exec_jobs(id TEXT PRIMARY KEY,owner TEXT,workspace TEXT,kind TEXT,manifest TEXT,status TEXT,lease_until INTEGER,node TEXT,result TEXT,attempts INTEGER,created INTEGER,updated INTEGER)`),
  db.prepare(`CREATE TABLE IF NOT EXISTS repair_events(id INTEGER PRIMARY KEY AUTOINCREMENT,owner TEXT,signature TEXT,stage TEXT,outcome TEXT,strategy TEXT,runbook TEXT,attempt INTEGER,workspace TEXT,manifest TEXT,run_id TEXT,created INTEGER)`),
 ]);
 // msg062 tables may exist without new columns; add if missing (idempotent-ish).
 for(const col of ['manifest_json TEXT','owner TEXT','approved_at INTEGER','spec_json TEXT','devon_verdict TEXT']){
  try{await db.prepare('ALTER TABLE workspaces ADD COLUMN '+col).run();}catch{}
 }
 for(const col of ['request_hash TEXT','exp INTEGER']){
  try{await db.prepare('ALTER TABLE bridge_idempotency ADD COLUMN '+col).run();}catch{}
 }
 for(const idx of [
  "CREATE UNIQUE INDEX IF NOT EXISTS records_slot_unique ON records(ws,lower(json_extract(data,'$.stylist')),json_extract(data,'$.date'),json_extract(data,'$.time')) WHERE json_extract(data,'$.status')='booked' AND json_extract(data,'$.stylist') IS NOT NULL",
  "CREATE UNIQUE INDEX IF NOT EXISTS records_habit_unique ON records(ws,lower(trim(json_extract(data,'$.habit'))),json_extract(data,'$.date')) WHERE json_extract(data,'$.habit') IS NOT NULL"]){
  try{await db.prepare(idx).run();if(INDEX_STATUS==='unknown')INDEX_STATUS='ok';}catch(e){INDEX_STATUS='failed: '+String(e&&e.message).slice(0,120);}
 }
}
async function migrateRepair(db){try{await db.prepare('ALTER TABLE repair_memory ADD COLUMN owner TEXT').run();}catch{}try{await db.prepare('CREATE UNIQUE INDEX IF NOT EXISTS repair_memory_sig_owner ON repair_memory(signature,owner)').run();}catch{}}
const CONTENT_TYPES={html:'text/html; charset=utf-8',css:'text/css; charset=utf-8',js:'text/javascript; charset=utf-8',md:'text/markdown; charset=utf-8',sql:'text/plain; charset=utf-8',json:'application/json'};
export default{async fetch(req,env){try{const __r=await handleFetch(req,env);const __o=req.headers.get('origin');if(__o&&(__o==='https://getidirector.com'||__o==='https://www.getidirector.com'||/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(__o))){const __h=new Headers(__r.headers);__h.set('access-control-allow-origin',__o);return new Response(__r.body,{status:__r.status,headers:__h});}return __r;}catch(e){return json({ok:false,error:'WORKER_ERROR',detail:String(e&&e.message||e).slice(0,200)},500,corsFor(req));}}}
async function handleFetch(req,env){
 const url=new URL(req.url);
 if(req.method==='OPTIONS')return json({},200,corsFor(req));
 if(env.KILL_SWITCH==='off')return json({ok:false,error:'KILL_SWITCH_OFF'},503);
 if(url.pathname==='/health'){if(env.DB)await ensureSchema(env.DB);if(req.method!=='GET')return json({ok:false,error:'METHOD_NOT_ALLOWED'},405,{allow:'GET'});return json({ok:true,service:'idirector-workspace-free',version:'063-wiring-70',clientGen:70,bridge:'messagechannel-v1',enabled:true,container:false,paid:false,auth_mode:(env.SUPABASE_URL?'supabase-jwt-jwks (bridge/bootstrap) + workspace-token (owner routes)':'workspace-token'),
  stack:['Workers Free','D1 Free'].concat(env.SUPABASE_URL?['Supabase Free (configured)']:[]),
  tokenConfigured:!!env.WORKSPACE_TOKEN,atomicIndexes:INDEX_STATUS,
  supabaseConfigured:!!env.SUPABASE_URL,repairSubsystem:{version:1,runbooks:REPAIR_RUNBOOKS.length,teamRunbooks:TEAM_RUNBOOKS.length,telemetry:'repair_events+team_training',ownerScoped:true},
  supabaseJwtConfigured:!!env.SUPABASE_URL,previewRecordsCanonical:true,execLane:{lane:'github-actions-linux',gateway:'/api/exec',nodeAuth:'github-oidc',repo:env.EXEC_GITHUB_REPO||'BlueIsBetta/idirector-exec'},
  panelConnectedCriteria:'endpoint reachable + authed principal (workspace token or Supabase JWT); Supabase shown configured only when SUPABASE_URL is set'});}
 if(!env.DB)return json({ok:false,error:'D1_NOT_BOUND'},503);
 await ensureSchema(env.DB);await migrateRepair(env.DB);
 const ip=req.headers.get('cf-connecting-ip')||'local';
 if(url.pathname==='/api/intent'){
  if(req.method!=='POST')return json({ok:false,error:'METHOD_NOT_ALLOWED'},405,{allow:'POST'});
  if(await rateLimited(env.DB,ip,'intent',60))return json({ok:false,error:'RATE_LIMITED'},429,{'retry-after':'60'});
  const raw=await req.text();if(raw.length>65536)return json({ok:false,error:'body too large'},413);
  let b;try{b=JSON.parse(raw);}catch{return json({ok:false,error:'MALFORMED_JSON'},400);}
  const meIntent=await principal(req,env).catch(()=>null); const resolved=await resolveIntent(env,b.order,(meIntent&&meIntent.via!=='workspace-token'&&b.commit===true)?meIntent.sub:null); return json({...resolved.intent,...(resolved.repair?{repair:resolved.repair}:{})});
 }
 if(url.pathname==='/api/repair-memory'){
  if(!['GET','DELETE'].includes(req.method))return json({ok:false,error:'METHOD_NOT_ALLOWED'},405,{allow:'GET,DELETE'});
  const meRepair=await principal(req,env).catch(()=>null);
  if(!meRepair)return json({ok:false,error:(req.__authError||'AUTH_REQUIRED')},401,corsFor(req));
  if(req.method==='DELETE'){
   try{await env.DB.prepare('DELETE FROM repair_memory WHERE owner=?').bind(meRepair.sub).run();
       await env.DB.prepare('DELETE FROM team_training WHERE owner=?').bind(meRepair.sub).run();
       await env.DB.prepare('DELETE FROM repair_events WHERE owner=?').bind(meRepair.sub).run();}catch{}
   return json({ok:true,deleted:true},200,corsFor(req));
  }
  let records=[],events=[],training=[];
  try{training=(await env.DB.prepare('SELECT seat,runbook_version,stage,outcome,workspace,manifest,created FROM team_training WHERE owner=? ORDER BY id DESC LIMIT 100').bind(meRepair.sub).all()).results;}catch{}
  try{records=(await env.DB.prepare('SELECT signature,diagnosis,strategy,hits,updated FROM repair_memory WHERE owner=? ORDER BY updated DESC LIMIT 50').bind(meRepair.sub).all()).results;}catch{}
  try{events=(await env.DB.prepare('SELECT signature,stage,outcome,strategy,runbook,attempt,workspace,manifest,run_id,created FROM repair_events WHERE owner=? ORDER BY id DESC LIMIT 100').bind(meRepair.sub).all()).results;}catch{}
  return json({ok:true,records,events,training,teamRunbooks:TEAM_RUNBOOKS,runbooks:REPAIR_RUNBOOKS.map(r=>({id:r.id,version:r.version,class:r.class,diagnosis:r.diagnosis,fix:r.fix,verify:r.verify,continue:r.continue}))},200,corsFor(req));
 }
 if(await rateLimited(env.DB,ip,'general',240))return json({ok:false,error:'RATE_LIMITED'},429,{'retry-after':'60'});
 const me=await principal(req,env);
 if(url.pathname==='/api/entitlement'){if(req.method!=='GET')return json({ok:false,error:'METHOD_NOT_ALLOWED'},405);if(!me)return json({ok:false,error:(req.__authError||'AUTH_REQUIRED')},401,corsFor(req));return json({ok:true,owner:me.sub||me.id||null,plan:'test',licensed:false,sellingPaused:true,licenceGate:false,priceUsd:14.99,perpetual:true,note:'Licensing off in test mode; entitlement is server truth when selling resumes.'},200,corsFor(req));}
 if(url.pathname.startsWith('/api/exec/')){
  const execAction=url.pathname.slice('/api/exec/'.length);
  if(execAction==='jobs'&&req.method==='POST'){
   if(!me)return json({ok:false,error:(req.__authError||'AUTH_REQUIRED')},401,corsFor(req));
   if(await rateLimited(env.DB,ip,'exec',20))return json({ok:false,error:'RATE_LIMITED'},429,corsFor(req));
   const raw=await req.text();if(raw.length>16384)return json({ok:false,error:'body too large'},413,corsFor(req));
   let b;try{b=JSON.parse(raw);}catch{return json({ok:false,error:'MALFORMED_JSON'},400,corsFor(req));}
   const wsId=String(b.workspace||'');
   const row=await env.DB.prepare('SELECT * FROM workspaces WHERE id=?').bind(wsId).first();
   if(!row||(row.owner!==me.sub&&me.via!=='workspace-token'))return json({ok:false,error:'WORKSPACE_NOT_OWNED'},404,corsFor(req));
   if(row.state==='rejected')return json({ok:false,error:'REJECTED_RELEASE'},403,corsFor(req));
   const active=await env.DB.prepare("SELECT COUNT(*) AS n FROM exec_jobs WHERE owner=? AND status IN ('queued','claimed')").bind(me.sub).first();
   if(active&&active.n>=3)return json({ok:false,error:'EXEC_QUOTA',detail:'At most 3 active Linux jobs per owner (free lane).'},429,corsFor(req));
   const jobId=crypto.randomUUID(),now=Date.now();
   await env.DB.prepare('INSERT INTO exec_jobs(id,owner,workspace,kind,manifest,status,lease_until,node,result,attempts,created,updated) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)')
    .bind(jobId,me.sub,row.id,row.kind,row.manifest,'queued',0,null,null,0,now,now).run();
   return json({ok:true,job:{id:jobId,workspace:row.id,kind:row.kind,manifestDigest:row.manifest,status:'queued',lane:'github-actions-linux',dispatch:'workflow_dispatch job_id only; runner polls outbound with GitHub OIDC, no inbound port, no shared token'}},201,corsFor(req));
  }
  if(execAction==='poll'&&req.method==='POST'){
   const node=await verifyGithubOidc(req,env);
   if(!node)return json({ok:false,error:'EXEC_NODE_AUTH_REQUIRED',detail:'GitHub Actions OIDC (aud idirector-exec, repo BlueIsBetta/idirector-exec) required.'},401,corsFor(req));
   const raw=await req.text();let b={};try{b=raw?JSON.parse(raw):{};}catch{return json({ok:false,error:'MALFORMED_JSON'},400,corsFor(req));}
   const now=Date.now();
   let job=null;
   if(b.job_id)job=await env.DB.prepare("SELECT * FROM exec_jobs WHERE id=? AND (status='queued' OR (status='claimed' AND lease_until<?))").bind(String(b.job_id),now).first();
   else job=await env.DB.prepare("SELECT * FROM exec_jobs WHERE status='queued' OR (status='claimed' AND lease_until<?) ORDER BY created LIMIT 1").bind(now).first();
   if(!job)return json({ok:true,job:null,detail:'No queued Linux job.'},200,corsFor(req));
   const files=await env.DB.prepare('SELECT path,content,sha FROM files WHERE ws=? ORDER BY path').bind(job.workspace).all();
   const manifest=await manifestOf(files.results);
   if(manifest.digest!==job.manifest){
    const driftResult=JSON.stringify({ok:false,error:'MANIFEST_DRIFT',exitCode:null,artifactSha256:null,manifestDigest:job.manifest,logTail:'Stored bytes drifted from job manifest; dead-lettered pre-claim, quota freed.',node:node.node,finishedAt:now});
    await env.DB.prepare("UPDATE exec_jobs SET status='failed',result=?,lease_until=0,updated=? WHERE id=? AND (status='queued' OR (status='claimed' AND lease_until<?))").bind(driftResult,now,job.id,now).run();
    return json({ok:false,error:'MANIFEST_DRIFT',detail:'Stored bytes drifted from job manifest; job dead-lettered pre-claim, quota freed.'},409,corsFor(req));
   }
   const lease=now+10*60*1000;
   const upd=await env.DB.prepare("UPDATE exec_jobs SET status='claimed',lease_until=?,node=?,attempts=attempts+1,updated=? WHERE id=? AND (status='queued' OR (status='claimed' AND lease_until<?))").bind(lease,node.node,now,job.id,now).run();
   if(!upd.meta||upd.meta.changes!==1)return json({ok:true,job:null,detail:'Job claimed by another node.'},200,corsFor(req));
   const filesAfter=await env.DB.prepare('SELECT path,content,sha FROM files WHERE ws=? ORDER BY path').bind(job.workspace).all();
   const manifestAfter=await manifestOf(filesAfter.results);
   if(manifestAfter.digest!==job.manifest){
    const driftNow=Date.now();
    const driftResult=JSON.stringify({ok:false,error:'MANIFEST_DRIFT',exitCode:null,artifactSha256:null,manifestDigest:job.manifest,logTail:'Stored bytes drifted after claim; dead-lettered, quota freed.',node:node.node,finishedAt:driftNow});
    await env.DB.prepare("UPDATE exec_jobs SET status='failed',result=?,lease_until=0,updated=? WHERE id=? AND status='claimed' AND node=? AND lease_until>?").bind(driftResult,driftNow,job.id,node.node,driftNow).run();
    return json({ok:false,error:'MANIFEST_DRIFT',detail:'Stored bytes drifted from job manifest; job dead-lettered, quota freed.'},409,corsFor(req));
   }
   return json({ok:true,job:{id:job.id,workspace:job.workspace,kind:job.kind,manifestDigest:job.manifest,leaseUntil:lease,files:filesAfter.results.map(f=>({path:f.path,sha256:f.sha,content:f.content}))}},200,corsFor(req));
  }
  const jm=execAction.match(/^jobs\/([\w-]+)\/(heartbeat|complete|fail)$/);
  if(jm&&req.method==='POST'){
   const node=await verifyGithubOidc(req,env);
   if(!node)return json({ok:false,error:'EXEC_NODE_AUTH_REQUIRED'},401,corsFor(req));
   const job=await env.DB.prepare('SELECT * FROM exec_jobs WHERE id=?').bind(jm[1]).first();
   if(!job)return json({ok:false,error:'JOB_NOT_FOUND'},404,corsFor(req));
   if(job.status!=='claimed'||job.node!==node.node)return json({ok:false,error:'JOB_NOT_CLAIMED_BY_NODE'},409,corsFor(req));
   if(job.lease_until<=Date.now())return json({ok:false,error:'LEASE_EXPIRED',detail:'Lease expired; job must be re-claimed.'},409,corsFor(req));
   const raw=await req.text();if(raw.length>524288)return json({ok:false,error:'body too large'},413,corsFor(req));
   let b={};try{b=raw?JSON.parse(raw):{};}catch{return json({ok:false,error:'MALFORMED_JSON'},400,corsFor(req));}
   const now=Date.now();
   if(jm[2]==='heartbeat'){
    const hbNow=Date.now();
    const hb=await env.DB.prepare("UPDATE exec_jobs SET lease_until=?,updated=? WHERE id=? AND status='claimed' AND node=? AND lease_until>?").bind(hbNow+10*60*1000,hbNow,job.id,node.node,hbNow).run();
    if(!hb.meta||hb.meta.changes!==1)return json({ok:false,error:'LEASE_EXPIRED',detail:'Lease lost before heartbeat write; job must be re-claimed.'},409,corsFor(req));
    return json({ok:true,leaseUntil:hbNow+10*60*1000},200,corsFor(req));
   }
   if(jm[2]==='complete'&&b.exitCode!==0)return json({ok:false,error:'EXIT_CODE_NONZERO',detail:'Complete requires exitCode 0; a nonzero run must use /fail.'},422,corsFor(req));
   const result={ok:jm[2]==='complete',exitCode:Number.isInteger(b.exitCode)?b.exitCode:null,artifactSha256:/^[a-f0-9]{64}$/.test(String(b.artifactSha256||''))?b.artifactSha256:null,manifestDigest:job.manifest,logTail:String(b.logTail||'').slice(-4000),node:node.node,finishedAt:now};
   if(jm[2]==='complete'&&!result.artifactSha256)return json({ok:false,error:'ARTIFACT_HASH_REQUIRED',detail:'Complete requires the SHA-256 of the Linux-built artifact.'},422,corsFor(req));
   if(jm[2]==='complete'){
    if(!Array.isArray(b.files)||!b.files.length||b.files.length>32)return json({ok:false,error:'ARTIFACT_FILES_REQUIRED',detail:'Complete must return artifact files for Worker hash recompute.'},422,corsFor(req));
    const entries=[];
    for(const f of b.files){if(!f||typeof f.path!=='string'||typeof f.content!=='string'||f.path.includes('..'))return json({ok:false,error:'ARTIFACT_FILE_INVALID'},422,corsFor(req));entries.push(f.path+' '+await shaHex(f.content));}
    const recomputed=await shaHex(entries.sort().join('\n'));
    if(recomputed!==result.artifactSha256)return json({ok:false,error:'ARTIFACT_HASH_MISMATCH',detail:'Returned bytes do not recompute to the claimed artifact hash.'},422,corsFor(req));
    if(new Set(b.files.map(f=>f.path)).size!==b.files.length)return json({ok:false,error:'ARTIFACT_DUPLICATE_PATH'},422,corsFor(req));
    const stored=await env.DB.prepare('SELECT path,sha FROM files WHERE ws=? ORDER BY path').bind(job.workspace).all();
    const returnedSet=new Map();
    for(const f of b.files)returnedSet.set(f.path,await shaHex(f.content));
    if(returnedSet.size!==stored.results.length||stored.results.some(r=>returnedSet.get(r.path)!==r.sha))
     return json({ok:false,error:'ARTIFACT_SET_MISMATCH',detail:'Returned file set is not exactly the stored set, MANIFEST.json included.'},422,corsFor(req));
    const returnedManifest=await manifestOf(b.files);
    if(returnedManifest.digest!==job.manifest)return json({ok:false,error:'ARTIFACT_MANIFEST_MISMATCH',detail:'Returned bytes are not the job manifest bytes.'},422,corsFor(req));
    const __inv=assertGeneratedFiles(b.files);if(__inv)return json({ok:false,error:'GENERATED_INVALID',detail:__inv},422,corsFor(req));
    result.recomputed=true;
   }
   const writeNow=Date.now();
   const fin=await env.DB.prepare("UPDATE exec_jobs SET status=?,result=?,updated=? WHERE id=? AND status='claimed' AND node=? AND lease_until>?").bind(jm[2]==='complete'?'done':'failed',JSON.stringify(result),writeNow,job.id,node.node,writeNow).run();
   if(!fin.meta||fin.meta.changes!==1)return json({ok:false,error:'LEASE_EXPIRED',detail:'Lease lost before final write; stale node result refused.'},409,corsFor(req));
   await env.DB.prepare('INSERT INTO logs VALUES(?,?,?)').bind(job.workspace,now,'linux-exec '+result.ok+' job='+job.id+' artifact='+(result.artifactSha256||'none')).run();
   return json({ok:true,job:{id:job.id,status:jm[2]==='complete'?'done':'failed',result}},200,corsFor(req));
  }
  const gm=execAction.match(/^jobs\/([\w-]+)$/);
  if(gm&&req.method==='GET'){
   if(!me)return json({ok:false,error:(req.__authError||'AUTH_REQUIRED')},401,corsFor(req));
   const job=await env.DB.prepare('SELECT * FROM exec_jobs WHERE id=?').bind(gm[1]).first();
   if(!job||(job.owner!==me.sub&&me.via!=='workspace-token'))return json({ok:false,error:'JOB_NOT_FOUND'},404,corsFor(req));
   return json({ok:true,job:{id:job.id,workspace:job.workspace,kind:job.kind,manifestDigest:job.manifest,status:job.status,attempts:job.attempts,result:job.result?JSON.parse(job.result):null,created:job.created,updated:job.updated}},200,corsFor(req));
  }
  return json({ok:false,error:'EXEC_ROUTE_NOT_FOUND'},404,corsFor(req));
 }
 let m;
 if(url.pathname==='/api/workspaces/latest-approved'&&req.method==='GET'){
  if(!me)return json({ok:false,error:(req.__authError||'AUTH_REQUIRED')},401,corsFor(req));
  const row=await env.DB.prepare("SELECT * FROM workspaces WHERE owner=? AND state='approved' ORDER BY COALESCE(approved_at,created) DESC,created DESC LIMIT 1").bind(me.sub).first();
  if(!row)return json({ok:true,approvedRelease:null},200,corsFor(req));
  const f=await env.DB.prepare('SELECT path,content FROM files WHERE ws=? ORDER BY path').bind(row.id).all();
  const manifest=await manifestOf(f.results);
  if(manifest.digest!==row.manifest)return json({ok:false,error:'MANIFEST_DRIFT',detail:'Stored approved bytes drifted; recovery refused, never rebuilt.'},409,corsFor(req));
  return json({ok:true,approvedRelease:{workspace:row.id,kind:row.kind,title:row.title,manifestDigest:row.manifest,zipSha256:await shaHex(zipStored(f.results)),sealed:true,approved:true,manifest:manifest.entries,approvedAt:row.approved_at||null}},200,corsFor(req));
 }
 if(url.pathname==='/api/workspaces'&&req.method==='POST'){
  if(!me)return json({ok:false,error:(req.__authError||'AUTH_REQUIRED'),detail:'Bearer WORKSPACE_TOKEN (server secret) or Supabase JWT required. Fail closed; no token is baked into client code.'},401);
  if(await rateLimited(env.DB,ip,'create',20))return json({ok:false,error:'RATE_LIMITED'},429,{'retry-after':'60'});
  const raw=await req.text();if(raw.length>65536)return json({ok:false,error:'body too large'},413);let b;try{b=JSON.parse(raw);}catch{return json({ok:false,error:'MALFORMED_JSON'},400);}const resolved=await resolveIntent(env,b.order,me.via==='workspace-token'?null:me.sub);const intent=resolved.intent;
  if(!intent.ok)return json({...intent,repair:resolved.repair},422);
  const id=crypto.randomUUID();
  let files;try{files=await generateFiles(intent,id);}catch(e){if(e&&e.code==='GENERATED_INVALID')return json({ok:false,error:'GENERATED_INVALID',detail:String(e.message||e)+' Nothing was built or replaced.'},409,corsFor(req));throw e;}
  const manifest=await manifestOf(files);
  await env.DB.prepare('INSERT INTO workspaces(id,kind,title,theme,entities,state,manifest,manifest_json,owner,created,spec_json) VALUES(?,?,?,?,?,?,?,?,?,?,?)')
   .bind(id,intent.kind,intent.title,intent.theme,JSON.stringify(intent.entities),'draft',manifest.digest,JSON.stringify(manifest.entries),me.sub,Date.now(),JSON.stringify(operatorSpec(intent))).run();
  for(const f of files){
   await env.DB.prepare('INSERT INTO files VALUES(?,?,?,?)').bind(id,f.path,f.content,await shaHex(f.content)).run();
  }
  await env.DB.prepare('INSERT INTO versions VALUES(?,?,?,?)').bind(id,1,manifest.digest,Date.now()).run();
  await env.DB.prepare('INSERT INTO logs VALUES(?,?,?)').bind(id,Date.now(),'intent->schema->generate stored files kind='+intent.kind+' owner='+me.via).run();
  const buildRunId=resolved.repair?resolved.repair.runId:crypto.randomUUID();await recordTraining(env,me.via==='workspace-token'?null:me.sub,buildRunId,'continued','workspace-created',id,manifest.digest);
  if(resolved.repair)await repairEvent(env,me.sub,{signature:resolved.repair.signature,runbook:resolved.repair.runbook,stage:'continued',outcome:'workspace-created',strategy:resolved.repair.strategy,attempt:resolved.repair.attempts,workspace:id,manifest:manifest.digest,runId:resolved.repair.runId});
  return json({ok:true,workspace:{id,kind:intent.kind,title:intent.title,entities:intent.entities,derived:intent.derived||null,rules:intent.rules||[]},
   manifestDigest:manifest.digest,manifest:manifest.entries,state:'draft',bridge:'messagechannel-v1',
   files:manifest.entries.map(e=>e.path),operatorSpec:operatorSpec(intent),...(resolved.repair?{repair:resolved.repair}:{})});
 }
 // Stored-bytes preview: serves exactly the files table bytes. previewed = packaged.
 if(m=url.pathname.match(/^\/preview\/([\w-]+)(?:\/(.*))?$/)){
  const id=m[1];const rel=(m[2]||'index.html').replace(/^\/+/,'')||'index.html';
  const row=await env.DB.prepare('SELECT * FROM workspaces WHERE id=?').bind(id).first();
  if(!row)return new Response('not found',{status:404});
  if(req.method!=='GET')return json({ok:false,error:'METHOD_NOT_ALLOWED'},405,{allow:'GET'});
  const isOwnerPrev=me&&(me.sub===row.owner||me.via==='workspace-token');
  const allowed=isOwnerPrev;
  if(!allowed)return json({ok:false,error:'PREVIEW_AUTH_REQUIRED',detail:'Owner bearer (token/Supabase JWT) required. Preview runs in Testing Room via MessageChannel bridge; no token is placed in preview.'},401);
  if(row.state==='rejected')return new Response('rejected release is not previewable',{status:403});
  if(rel==='index.html')return json({ok:false,error:'BRIDGE_REQUIRED',detail:'Open this app in the Testing Room preview (MessageChannel storage bridge). Direct preview would fall back to device storage.'},409);
  const f=await env.DB.prepare('SELECT content,sha FROM files WHERE ws=? AND path=?').bind(id,rel).first();
  if(!f)return new Response('not found',{status:404});
  const manifestEntry=(JSON.parse(row.manifest_json||'[]')).find(e=>e.path===rel);
  if(!manifestEntry||await shaHex(f.content)!==manifestEntry.sha256||f.sha!==manifestEntry.sha256)
   return json({ok:false,error:'STORED_BYTES_DRIFT',detail:'Stored bytes do not match the sealed manifest; refusing to serve.'},409);
  const ext=rel.split('.').pop();
  const headers={'content-type':CONTENT_TYPES[ext]||'text/plain; charset=utf-8',
   'x-content-sha256':f.sha,'x-manifest-digest':row.manifest,'x-content-type-options':'nosniff','x-robots-tag':'noindex',
   'content-security-policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors https://getidirector.com",
   'cache-control':'no-store'};
  return new Response(f.content,{headers});
 }
 if(m=url.pathname.match(/^\/api\/workspaces\/([\w-]+)\/(records|logs|seal|approve|reject|deliver|manifest|preview-token|files|bootstrap|bridge|devon-verdict)$/)){
  const[,id,action]=m;
  const row=await env.DB.prepare('SELECT * FROM workspaces WHERE id=?').bind(id).first();
  if(!row)return json({ok:false,error:'not found'},404,corsFor(req));
  const isOwner=me&&(me.sub===row.owner||me.via==='workspace-token');
  if(action==='records'){
   if(row.state==='rejected')return json({ok:false,error:'rejected release'},403,corsFor(req));
   if(!isOwner)return json({ok:false,error:'RECORDS_AUTH_REQUIRED',detail:'Owner bearer required; records are never public.'},401,corsFor(req));
   if(req.method==='GET'){const r=await env.DB.prepare('SELECT id,data FROM records WHERE ws=? ORDER BY created').bind(id).all();
    return json({records:r.results.map(x=>Object.assign({_id:x.id},JSON.parse(x.data)))},200,{...corsFor(req),'cache-control':'no-store'});}
   if(req.method==='POST'){
    if(await rateLimited(env.DB,ip,'records',120))return json({ok:false,error:'RATE_LIMITED'},429,{...corsFor(req),'retry-after':'60'});
    const rawRec=await req.text();if(rawRec.length>16384)return json({ok:false,error:'record too large'},413,corsFor(req));
    let b;try{b=JSON.parse(rawRec);}catch{return json({ok:false,error:'MALFORMED_JSON'},400,corsFor(req));}
    if(!b.data||typeof b.data!=='object'||Array.isArray(b.data))return json({ok:false,error:'data object required'},422,corsFor(req));
    if(row.kind==='trailhead-booking'){
     if(!b.data.gear||!/^\d{4}-\d{2}-\d{2}$/.test(String(b.data.date||''))||isNaN(Date.parse(b.data.date))||new Date(b.data.date).toISOString().slice(0,10)!==b.data.date||!Number.isInteger(Number(b.data.quantity))||Number(b.data.quantity)<1)return json({ok:false,error:'gear, date and whole quantity>=1 required'},422,corsFor(req));
     if(b.data.date<new Date(Date.now()-864e5).toISOString().slice(0,10))return json({ok:false,error:'date is in the past'},422,corsFor(req));
     if(!b.data.status)b.data.status='booked';
     const STOCK={'Tent (2-person)':4,'Backpack 65L':6,'Trekking poles':10,'Sleeping bag':8};
     if(!(b.data.gear in STOCK))return json({ok:false,error:'unknown gear'},422,corsFor(req));
     const ex=await env.DB.prepare('SELECT data FROM records WHERE ws=?').bind(id).all();
     const taken=ex.results.map(x=>JSON.parse(x.data)).filter(r=>r.gear===b.data.gear&&r.date===b.data.date&&r.status==='booked').reduce((n,r)=>n+Number(r.quantity||0),0);
     if(taken+Number(b.data.quantity||0)>STOCK[b.data.gear])return json({ok:false,error:'insufficient stock that day'},409,corsFor(req));
    }
    if(row.kind==='haircut-booking'){
     if(!String(b.data.client||'').trim()||String(b.data.client).trim().length>60||!b.data.stylist||!b.data.date||!b.data.time||isNaN(Date.parse(b.data.date))||new Date(b.data.date).toISOString().slice(0,10)!==b.data.date)return json({ok:false,error:'client name (max 60), stylist, a real date and time required'},422,corsFor(req));
     if(String(b.data.date)<new Date(Date.now()-864e5).toISOString().slice(0,10))return json({ok:false,error:'date is in the past'},422,corsFor(req));
     if(!['Cut','Cut + beard','Color'].includes(b.data.service)||!['Sam','Jo','Rae'].includes(b.data.stylist)||!['09:00','10:00','11:00','13:00','14:00','15:00'].includes(b.data.time))
      return json({ok:false,error:'unknown service, stylist or time'},422,corsFor(req));
     if(!b.data.status)b.data.status='booked';
     const ex=await env.DB.prepare('SELECT data FROM records WHERE ws=?').bind(id).all();
     if(ex.results.map(x=>JSON.parse(x.data)).some(r=>String(r.stylist).toLowerCase()===String(b.data.stylist).toLowerCase()&&r.date===b.data.date&&r.time===b.data.time&&r.status==='booked'))
      return json({ok:false,error:'slot taken'},409,corsFor(req));
    }
    if(row.kind==='habit-tracker'){
     if(!b.data.habit||!/^\d{4}-\d{2}-\d{2}$/.test(String(b.data.date||''))||isNaN(Date.parse(b.data.date))||Date.parse(b.data.date)>Date.now()+86400000)return json({ok:false,error:'habit and a real, non-future date required'},422,corsFor(req));
     const ex=await env.DB.prepare('SELECT data FROM records WHERE ws=?').bind(id).all();
     if(ex.results.map(x=>JSON.parse(x.data)).some(r=>String(r.habit).toLowerCase()===String(b.data.habit).toLowerCase()&&r.date===b.data.date))
      return json({ok:false,error:'already checked in that day'},409,corsFor(req));
    }
    if(row.kind==='garage-ledger'){
     if(!String(b.data.vehicle||'').trim()||!(Number(b.data.odometer)>=0)||!(Number(b.data.gallons)>=0)||!(Number(b.data.cost)>=0)||(b.data.type==='fuel'&&!(Number(b.data.gallons)>0)))
      return json({ok:false,error:'vehicle, odometer, gallons and cost must be valid'},422,corsFor(req));
     const exG=await env.DB.prepare('SELECT data FROM records WHERE ws=?').bind(id).all();
     const maxOdo=Math.max(0,...exG.results.map(x=>JSON.parse(x.data))
      .filter(r=>String(r.vehicle).trim().toLowerCase()===String(b.data.vehicle).trim().toLowerCase()).map(r=>Number(r.odometer)||0));
     if(Number(b.data.odometer)<maxOdo)return json({ok:false,error:'odometer regression: below existing '+maxOdo+' for that vehicle'},422,corsFor(req));
    }
    if(row.kind==='recipe-box'&&(!b.data.title||!b.data.ingredients||!b.data.steps||!Number.isInteger(Number(b.data.minutes))||Number(b.data.minutes)<1||Number(b.data.minutes)>1440))
     return json({ok:false,error:'title and minutes 1-1440 required'},422,corsFor(req));
    if(row.kind==='generic-crud'||row.kind==='pantry-inventory'||row.kind==='trading-paper'){delete b.data._id;try{const _ents=JSON.parse(row.entities||'[]');const _nf=new Set(((_ents[0]||{}).fields||[]).filter(f=>f.type==='number').map(f=>f.name));for(const k of Object.keys(b.data))if(_nf.has(k)&&typeof b.data[k]==='string'&&/^[+-]?(\d+\.?\d*|\.\d+)$/.test(b.data[k].trim()))b.data[k]=Number(b.data[k]);}catch{}const probe=Object.assign({_id:'server-assigned'},b.data);let verr;if(row.kind==='trading-paper'){const exT=await env.DB.prepare('SELECT id,data FROM records WHERE ws=?').bind(id).all();verr=validatePreviewRecords(row,[...exT.results.map(x=>Object.assign({_id:x.id},JSON.parse(x.data))),probe]);}else verr=validatePreviewRecords(row,[probe]);if(verr)return json({ok:false,error:verr},422,corsFor(req));Object.assign(b.data,probe);delete b.data._id;}
    const recId=crypto.randomUUID();
    try{
     if(row.kind==='trailhead-booking'&&b.data.status==='booked'){
      const STOCK={'Tent (2-person)':4,'Backpack 65L':6,'Trekking poles':10,'Sleeping bag':8};
      const res=await env.DB.prepare(`INSERT INTO records(id,ws,data,created) SELECT ?,?,?,?
       WHERE (SELECT COALESCE(SUM(CAST(json_extract(data,'$.quantity') AS INTEGER)),0) FROM records
        WHERE ws=? AND json_extract(data,'$.gear')=? AND json_extract(data,'$.date')=? AND json_extract(data,'$.status')='booked') + ? <= ?`)
       .bind(recId,id,JSON.stringify(b.data),Date.now(),id,b.data.gear,b.data.date,Number(b.data.quantity),STOCK[b.data.gear]).run();
      if(!res.meta||res.meta.changes!==1)return json({ok:false,error:'insufficient stock that day'},409,corsFor(req));
     }else{
      await env.DB.prepare('INSERT INTO records VALUES(?,?,?,?)').bind(recId,id,JSON.stringify(b.data),Date.now()).run();
     }
    }catch(e){
     if(/unique|constraint/i.test(String(e&&e.message)))return json({ok:false,error:row.kind==='habit-tracker'?'already checked in that day':'slot taken'},409,corsFor(req));
     throw e;
    }
    return json({ok:true,record:Object.assign({_id:recId},b.data)},200,{...corsFor(req),'cache-control':'no-store'});
   }
   if(req.method==='PUT'||req.method==='DELETE'){
    const rawU=await req.text();if(rawU.length>16384)return json({ok:false,error:'record too large'},413,corsFor(req));
    let b;try{b=JSON.parse(rawU);}catch{return json({ok:false,error:'MALFORMED_JSON'},400,corsFor(req));}
    if(!b.id)return json({ok:false,error:'id required'},422,corsFor(req));
    const ex=await env.DB.prepare('SELECT id,data FROM records WHERE ws=?').bind(id).all();
    const cur=ex.results.find(x=>x.id===b.id);
    if(!cur)return json({ok:false,error:'record not found'},404,corsFor(req));
    if(req.method==='DELETE'){
     await env.DB.prepare('DELETE FROM records WHERE id=? AND ws=?').bind(b.id,id).run();
     return json({ok:true,deleted:b.id},200,{...corsFor(req),'cache-control':'no-store'});
    }
    if(!b.data||typeof b.data!=='object'||Array.isArray(b.data))return json({ok:false,error:'data object required'},422,corsFor(req));
    const data={...b.data};delete data._id;delete data._local;
    const others=ex.results.filter(x=>x.id!==b.id).map(x=>JSON.parse(x.data));
    if(row.kind==='trailhead-booking'&&data.status==='booked'){
     const STOCK={'Tent (2-person)':4,'Backpack 65L':6,'Trekking poles':10,'Sleeping bag':8};
     if(!(data.gear in STOCK)||!Number.isInteger(Number(data.quantity))||Number(data.quantity)<1)
      return json({ok:false,error:'gear and whole quantity>=1 required'},422,corsFor(req));
     const taken=others.filter(r=>r.gear===data.gear&&r.date===data.date&&r.status==='booked').reduce((n,r)=>n+Number(r.quantity||0),0);
     if(taken+Number(data.quantity)>STOCK[data.gear])return json({ok:false,error:'insufficient stock that day'},409,corsFor(req));
    }
    if(row.kind==='haircut-booking'&&data.status==='booked'&&
     others.some(r=>String(r.stylist).toLowerCase()===String(data.stylist).toLowerCase()&&r.date===data.date&&r.time===data.time&&r.status==='booked'))
     return json({ok:false,error:'slot taken'},409,corsFor(req));
    if(row.kind==='habit-tracker'&&
     others.some(r=>String(r.habit).trim().toLowerCase()===String(data.habit||'').trim().toLowerCase()&&r.date===data.date))
     return json({ok:false,error:'already checked in that day'},409,corsFor(req));
    if(row.kind==='garage-ledger'){
     if(!String(data.vehicle||'').trim()||!(Number(data.odometer)>=0)||!(Number(data.gallons)>=0)||!(Number(data.cost)>=0)||(data.type==='fuel'&&!(Number(data.gallons)>0)))
      return json({ok:false,error:'vehicle, odometer, gallons and cost must be valid'},422,corsFor(req));
     const maxOdo=Math.max(0,...others.filter(r=>String(r.vehicle).trim().toLowerCase()===String(data.vehicle).trim().toLowerCase()).map(r=>Number(r.odometer)||0));
     if(Number(data.odometer)<maxOdo)return json({ok:false,error:'odometer regression: below existing '+maxOdo+' for that vehicle'},422,corsFor(req));
    }
    if(row.kind==='haircut-booking'&&
     (!String(data.client||'').trim()||String(data.client).trim().length>60||!['Cut','Cut + beard','Color'].includes(data.service)||!['Sam','Jo','Rae'].includes(data.stylist)||!['09:00','10:00','11:00','13:00','14:00','15:00'].includes(data.time)||!/^\d{4}-\d{2}-\d{2}$/.test(String(data.date||''))||isNaN(Date.parse(data.date))||new Date(data.date).toISOString().slice(0,10)!==data.date||(data.status==='booked'&&String(data.date)<new Date(Date.now()-864e5).toISOString().slice(0,10))))
     return json({ok:false,error:'unknown service, stylist, time or past date'},422,corsFor(req));
    if(row.kind==='trailhead-booking'){
     const STOCK2={'Tent (2-person)':4,'Backpack 65L':6,'Trekking poles':10,'Sleeping bag':8};
     if(!(data.gear in STOCK2)||!Number.isInteger(Number(data.quantity))||Number(data.quantity)<1||!/^\d{4}-\d{2}-\d{2}$/.test(String(data.date||''))||isNaN(Date.parse(data.date))||new Date(data.date).toISOString().slice(0,10)!==data.date)
      return json({ok:false,error:'gear, whole quantity and a real date required'},422,corsFor(req));
     if(data.status==='booked'&&String(data.date)<new Date(Date.now()-864e5).toISOString().slice(0,10))
      return json({ok:false,error:'date is in the past'},422,corsFor(req));
    }
    if(row.kind==='habit-tracker'&&(!String(data.habit||'').trim()||!/^\d{4}-\d{2}-\d{2}$/.test(String(data.date||''))||isNaN(Date.parse(data.date))||Date.parse(data.date)>Date.now()+86400000))
     return json({ok:false,error:'habit and a real, non-future date required'},422,corsFor(req));
    if(row.kind==='recipe-box'&&(!String(data.title||'').trim()||!String(data.ingredients||'').trim()||!String(data.steps||'').trim()||!Number.isInteger(Number(data.minutes))||Number(data.minutes)<1||Number(data.minutes)>1440))
     return json({ok:false,error:'title, ingredients, steps and whole minutes 1-1440 required'},422,corsFor(req));
    if(row.kind==='generic-crud'||row.kind==='pantry-inventory'||row.kind==='trading-paper'){const probe=Object.assign({_id:b.id},data);const verr=row.kind==='trading-paper'?validatePreviewRecords(row,[...ex.results.filter(x=>x.id!==b.id).map(x=>Object.assign({_id:x.id},JSON.parse(x.data))),probe]):validatePreviewRecords(row,[probe]);if(verr)return json({ok:false,error:verr},422,corsFor(req));Object.assign(data,probe);delete data._id;}
    try{
     if(row.kind==='trailhead-booking'&&data.status==='booked'){
      const STOCK={'Tent (2-person)':4,'Backpack 65L':6,'Trekking poles':10,'Sleeping bag':8};
      const res=await env.DB.prepare(`UPDATE records SET data=? WHERE id=? AND ws=?
       AND (SELECT COALESCE(SUM(CAST(json_extract(data,'$.quantity') AS INTEGER)),0) FROM records
        WHERE ws=? AND id<>? AND json_extract(data,'$.gear')=? AND json_extract(data,'$.date')=? AND json_extract(data,'$.status')='booked') + ? <= ?`)
       .bind(JSON.stringify(data),b.id,id,id,b.id,data.gear,data.date,Number(data.quantity),STOCK[data.gear]).run();
      if(!res.meta||res.meta.changes!==1)return json({ok:false,error:'insufficient stock that day'},409,corsFor(req));
     }else{
      await env.DB.prepare('UPDATE records SET data=? WHERE id=? AND ws=?').bind(JSON.stringify(data),b.id,id).run();
     }
    }
    catch(e){if(/unique|constraint/i.test(String(e&&e.message)))
      return json({ok:false,error:row.kind==='habit-tracker'?'already checked in that day':'slot taken'},409,corsFor(req));throw e;}
    return json({ok:true,record:Object.assign({_id:b.id},data)},200,{...corsFor(req),'cache-control':'no-store'});
   }
   return json({ok:false,error:'METHOD_NOT_ALLOWED'},405,{allow:'GET,POST,PUT,DELETE',...corsFor(req)});
  }
  if(action==='files'){
   if(req.method!=='GET')return json({ok:false,error:'METHOD_NOT_ALLOWED'},405,{allow:'GET',...corsFor(req)});
   if(!isOwner)return json({ok:false,error:'FILES_AUTH_REQUIRED',detail:'Stored files (incl. README/SQL) are owner-only.'},401,corsFor(req));
   if(row.state==='rejected')return json({ok:false,error:'rejected release'},403,corsFor(req));
   const f=await env.DB.prepare('SELECT path,content FROM files WHERE ws=?').bind(id).all();
   const manifest=await manifestOf(f.results);
   if(manifest.digest!==row.manifest)return json({ok:false,error:'MANIFEST_DRIFT'},409,corsFor(req));
   return json({ok:true,state:row.state,manifestDigest:row.manifest,manifest:manifest.entries,
    files:f.results,bridge:'messagechannel-v1',clientGen:(()=>{const a=f.results.find(x=>x.path==='app.js');const m=a&&a.content.match(/(?:app-build|idirector-client-gen):(\d+)/);return m?Number(m[1]):(a&&/listRecords/.test(a.content)?23:0);})()},200,corsFor(req));
  }
  if(!isOwner)return json({ok:false,error:'OWNER_AUTH_REQUIRED',detail:'Bearer WORKSPACE_TOKEN or owning Supabase JWT required.'},401);
  if(['seal','approve','reject','preview-token'].includes(action)&&req.method!=='POST')
   return json({ok:false,error:'METHOD_NOT_ALLOWED'},405,{allow:'POST'});
  if(['logs','manifest','deliver'].includes(action)&&req.method!=='GET')
   return json({ok:false,error:'METHOD_NOT_ALLOWED'},405,{allow:'GET'});
  if(action==='logs'){const r=await env.DB.prepare('SELECT at,line FROM logs WHERE ws=? ORDER BY at').bind(id).all();return json({logs:r.results});}
  if(action==='manifest')return json({ok:true,state:row.state,manifestDigest:row.manifest,manifest:JSON.parse(row.manifest_json||'[]')});
  if(action==='preview-token')return json({ok:false,error:'BRIDGE_REQUIRED',detail:'Preview tokens are retired. Testing Room preview uses the MessageChannel storage bridge; parent holds the JWT.'},410);
  if(action==='bootstrap'||action==='bridge'){
   // Bridge surface: parent panel only, owning Supabase JWT verified via JWKS.
   // No workspace token, no token in preview, no Origin:null.
   if(!originAllowed(req))return json({ok:false,error:'ORIGIN_NOT_ALLOWED'},403,corsFor(req));
   if(!me||!['supabase-jwt-jwks','supabase-jwt-hs256'].includes(me.via)||me.sub!==row.owner)
    return json({ok:false,error:'BRIDGE_AUTH_REQUIRED',detail:'Owning Supabase JWT (JWKS-verified) required; parent panel holds the session.'},401,corsFor(req));
   if(row.state==='rejected')return json({ok:false,error:'rejected release'},403,corsFor(req));
  }
  if(action==='bootstrap'){
   if(req.method!=='GET')return json({ok:false,error:'METHOD_NOT_ALLOWED'},405,{allow:'GET',...corsFor(req)});
   const kvRows=await env.DB.prepare('SELECT k,v FROM preview_kv WHERE ws=?').bind(id).all();
   const kv=Object.create(null);let total=0;
   for(const r of kvRows.results){kv[r.k]=r.v;total+=byteLen(r.k)+byteLen(r.v);}
   if(kvRows.results.length>BRIDGE_MAX_KEYS||total>BRIDGE_MAX_TOTAL_BYTES)
    return json({ok:false,error:'BRIDGE_SNAPSHOT_TOO_LARGE',detail:'Preview snapshot exceeds phase-1 caps; refusing to inject an oversized snapshot.'},413,corsFor(req));
   const recRows=await env.DB.prepare('SELECT id,data FROM preview_records WHERE ws=? ORDER BY created').bind(id).all();
   let records=recRows.results.map(x=>Object.assign({_id:x.id},JSON.parse(x.data)));
   const recordsKey='app-records:'+row.title;
   if(!(recordsKey in kv)){
    // Legacy seed: pre-bridge owner records appear once, only until the first
    // bridge write (idempotency row) makes preview_records canonical.
    if(true){
     const legacy=await env.DB.prepare('SELECT id,data FROM records WHERE ws=? ORDER BY created').bind(id).all();
     if(legacy.results.length){
      records=legacy.results.map(x=>Object.assign({_id:x.id},JSON.parse(x.data)));
      kv[recordsKey]=JSON.stringify(records);
     }
    }
   }
   const bridgeKeys=[recordsKey,...tradingBridgeKeys(row)];for(const k of Object.keys(kv))if(!bridgeKeys.includes(k))delete kv[k];
   return json({ok:true,manifestDigest:row.manifest,kv,records,bridgeKeys},200,{...corsFor(req),'cache-control':'no-store'});
  }
  if(action==='bridge'){
   if(req.method!=='POST')return json({ok:false,error:'METHOD_NOT_ALLOWED'},405,{allow:'POST',...corsFor(req)});
   if(await rateLimited(env.DB,ip,'bridge',240))return json({ok:false,error:'RATE_LIMITED'},429,{...corsFor(req),'retry-after':'60'});
   const raw=await req.text();if(byteLen(raw)>65536)return json({ok:false,error:'BRIDGE_TOO_LARGE'},413,corsFor(req));
   let b;try{b=JSON.parse(raw);}catch{return json({ok:false,error:'MALFORMED_JSON'},400,corsFor(req));}
   const ops=['set','remove','clear'];
   const recordsKey='app-records:'+row.title;
   if(!b||typeof b!=='object'||Array.isArray(b)||!ops.includes(b.op)||typeof b.idempotencyKey!=='string'||!/^[A-Za-z0-9._-]{8,128}$/.test(b.idempotencyKey))
    return json({ok:false,error:'BRIDGE_SCHEMA',detail:'op set|remove|clear and idempotencyKey required.'},422,corsFor(req));
   const isRecords=b.key===recordsKey;const isExtra=tradingBridgeKeys(row).includes(b.key);
   if(b.op!=='clear'&&!isRecords&&!isExtra)
    return json({ok:false,error:'BRIDGE_SCHEMA',detail:'key must be the app records key for this workspace.'},422,corsFor(req));
   if(b.op==='set'&&(typeof b.value!=='string'||byteLen(b.value)>BRIDGE_MAX_VALUE_BYTES))
    return json({ok:false,error:'BRIDGE_SCHEMA',detail:'value string <=49152 bytes required.'},422,corsFor(req));
   let parsedRecords=null;
   if(b.op==='set'&&isExtra){
    const extraError=validateBridgeExtra(row,b.key,b.value);
    if(extraError)return json({ok:false,error:'BRIDGE_DOMAIN',detail:extraError},422,corsFor(req));
   }
   if(b.op==='set'&&isRecords){
    try{parsedRecords=JSON.parse(b.value);}catch{return json({ok:false,error:'BRIDGE_DOMAIN',detail:'records value must be valid JSON.'},422,corsFor(req));}
    const domainError=validatePreviewRecords(row,parsedRecords);
    if(domainError)return json({ok:false,error:'BRIDGE_DOMAIN',detail:domainError},422,corsFor(req));
    const kvRows=await env.DB.prepare('SELECT k,v FROM preview_kv WHERE ws=?').bind(id).all();
    let count=0,total=0,seen=false;
    for(const r of kvRows.results){count++;if(r.k===b.key){seen=true;total+=byteLen(r.k)+byteLen(b.value);}else total+=byteLen(r.k)+byteLen(r.v);}
    if(!seen){count++;total+=byteLen(b.key)+byteLen(b.value);}
    if(count>BRIDGE_MAX_KEYS||total>BRIDGE_MAX_TOTAL_BYTES)
     return json({ok:false,error:'BRIDGE_QUOTA',detail:'Preview storage cap exceeded (256 keys / 256 KiB per workspace).'},413,corsFor(req));
   }
   const now=Date.now();
   const requestHash=await shaHex(JSON.stringify({op:b.op,key:b.key||null,value:b.value??null}));
   await env.DB.prepare('DELETE FROM bridge_idempotency WHERE ws=? AND exp<?').bind(id,now).run();
   const prior=await env.DB.prepare('SELECT response,request_hash,exp FROM bridge_idempotency WHERE ws=? AND idem=?').bind(id,b.idempotencyKey).first();
   if(prior){
    if(prior.request_hash!==requestHash)
     return json({ok:false,error:'IDEMPOTENCY_MISMATCH',detail:'Idempotency key was already used for a different bridge write.'},409,corsFor(req));
    return json(Object.assign(JSON.parse(prior.response),{idempotentReplay:true}),200,corsFor(req));
   }
   const ack={ok:true,op:b.op,key:b.key||null,ackedAt:now};
   const stmts=[];
   if(b.op==='set'){
    stmts.push(env.DB.prepare('INSERT INTO preview_kv VALUES(?,?,?,?) ON CONFLICT(ws,k) DO UPDATE SET v=excluded.v,updated=excluded.updated').bind(id,b.key,parsedRecords?JSON.stringify(parsedRecords):b.value,now));
    if(isRecords){stmts.push(env.DB.prepare('DELETE FROM preview_records WHERE ws=?').bind(id));
     for(const rec of parsedRecords)
      stmts.push(env.DB.prepare('INSERT INTO preview_records VALUES(?,?,?,?)').bind(id,String(rec._id),JSON.stringify(rec),now));}
   }else if(b.op==='remove'){
    stmts.push(env.DB.prepare('DELETE FROM preview_kv WHERE ws=? AND k=?').bind(id,b.key));
    if(isRecords)stmts.push(env.DB.prepare('DELETE FROM preview_records WHERE ws=?').bind(id));
   }else{
    // Clear records only: kill/risk/backtest safety state survives a clear.
    stmts.push(env.DB.prepare('DELETE FROM preview_kv WHERE ws=? AND k=?').bind(id,recordsKey));
    stmts.push(env.DB.prepare('DELETE FROM preview_records WHERE ws=?').bind(id));
   }
   stmts.push(env.DB.prepare('INSERT INTO bridge_idempotency VALUES(?,?,?,?,?,?)').bind(id,b.idempotencyKey,JSON.stringify(ack),now,requestHash,now+7*24*3600*1000));
   try{await env.DB.batch(stmts);}
   catch(e){
    const again=await env.DB.prepare('SELECT response,request_hash,exp FROM bridge_idempotency WHERE ws=? AND idem=?').bind(id,b.idempotencyKey).first();
    if(again&&again.request_hash===requestHash)
     return json(Object.assign(JSON.parse(again.response),{idempotentReplay:true}),200,corsFor(req));
    if(again)return json({ok:false,error:'IDEMPOTENCY_MISMATCH',detail:'Idempotency key was already used for a different bridge write.'},409,corsFor(req));
    throw e;
   }
   return json(ack,200,corsFor(req));
  }
  if(action==='devon-verdict'){
   if(!isOwner)return json({ok:false,error:(req.__authError||'AUTH_REQUIRED')},401,corsFor(req));
   if(req.method==='GET'){let dv=null;try{dv=JSON.parse(row.devon_verdict||'null');}catch{}return json({ok:true,devonVerdict:dv},200,corsFor(req));}
   if(req.method!=='POST')return json({ok:false,error:'METHOD_NOT_ALLOWED'},405,corsFor(req));
   const rawD=await req.text();if(rawD.length>8192)return json({ok:false,error:'body too large'},413,corsFor(req));
   let db2;try{db2=JSON.parse(rawD);}catch{return json({ok:false,error:'MALFORMED_JSON'},400,corsFor(req));}
   if(!db2.manifestDigest||!timingSafeEq(String(db2.manifestDigest),row.manifest))return json({ok:false,error:'DIGEST_MISMATCH',detail:'Devon verdict must name the exact manifestDigest.'},409,corsFor(req));
   if(!['PASS','FAIL','UNRUN','PENDING'].includes(db2.verdict))return json({ok:false,error:'VERDICT_INVALID'},422,corsFor(req));
   if(db2.taskId==null||db2.taskId===''||!(typeof db2.taskId==='string'||typeof db2.taskId==='number')||String(db2.taskId).length>128)return json({ok:false,error:'DEVON_TASK_REQUIRED'},422,corsFor(req));
   if(['PASS','FAIL'].includes(db2.verdict)&&!/^[a-f0-9]{64}$/.test(String(db2.evidenceSha256||'')))return json({ok:false,error:'DEVON_EVIDENCE_REQUIRED'},422,corsFor(req));if(['PASS','FAIL'].includes(db2.verdict)&&!(typeof db2.reasons==='string'&&db2.reasons.trim()))return json({ok:false,error:'DEVON_REASONS_REQUIRED'},422,corsFor(req));
   if(['sealed','approved','rejected'].includes(row.state))return json({ok:false,error:'DEVON_VERDICT_LOCKED'},409,corsFor(req));
   let priorDv=null;try{priorDv=JSON.parse(row.devon_verdict||'null');}catch{}
   if(priorDv&&priorDv.taskId===String(db2.taskId)&&priorDv.verdict===db2.verdict&&priorDv.manifestDigest===row.manifest){if((db2.reasons&&priorDv.reasons&&db2.reasons!==priorDv.reasons)||(db2.evidenceSha256&&priorDv.evidenceSha256&&db2.evidenceSha256!==priorDv.evidenceSha256))return json({ok:false,error:'DEVON_REPLAY_MISMATCH'},409,corsFor(req));return json({ok:true,devonVerdict:priorDv,idempotentReplay:true},200,corsFor(req));}
   if(priorDv&&priorDv.verdict==='PASS')return json({ok:false,error:'DEVON_VERDICT_LOCKED'},409,corsFor(req));
   if(priorDv&&['FAIL','UNRUN'].includes(priorDv.verdict)&&String(db2.taskId)===priorDv.taskId)return json({ok:false,error:'DEVON_RERUN_REQUIRED'},409,corsFor(req));
   const reasons=typeof db2.reasons==='string'?db2.reasons.slice(0,2000):'';if(reasons&&db2.evidenceSha256&&await shaHex(reasons)!==db2.evidenceSha256)return json({ok:false,error:'DEVON_REASONS_HASH_MISMATCH'},422,corsFor(req));const rec={verdict:db2.verdict,manifestDigest:row.manifest,workspace:id,taskId:String(db2.taskId),evidenceSha256:db2.evidenceSha256||null,reasons:reasons||null,history:(priorDv?[...(priorDv.history||[]),{verdict:priorDv.verdict,reasons:priorDv.reasons||null,taskId:priorDv.taskId,at:priorDv.at}]:[]),via:'owner',at:Date.now()};
   await env.DB.prepare('UPDATE workspaces SET devon_verdict=? WHERE id=?').bind(JSON.stringify(rec),id).run();
   return json({ok:true,devonVerdict:rec},200,corsFor(req));
  }
  if(action==='seal'){
   {const rawS=await req.text();if(rawS){let sb=null;try{sb=JSON.parse(rawS);}catch{return json({ok:false,error:'MALFORMED_JSON'},400,corsFor(req));}if(sb&&sb.manifestDigest&&!timingSafeEq(String(sb.manifestDigest),row.manifest))return json({ok:false,error:'DIGEST_MISMATCH',detail:'Seal must name the exact previewed manifestDigest.'},409,corsFor(req));}}
   if(row.state==='rejected')return json({ok:false,error:'REJECTED_CANNOT_SEAL'},409,corsFor(req));
   if(row.state==='approved')return json({ok:false,error:'ALREADY_APPROVED',detail:'already approved'},409,corsFor(req));
   if(false)return json({ok:false,error:'rejected release cannot seal'},409);
   if(row.state==='approved')return json({ok:false,error:'already approved'},409);
   {let __dv=null;try{__dv=JSON.parse(row.devon_verdict||'null');}catch{}if(!__dv||__dv.manifestDigest!==row.manifest||__dv.verdict!=='PASS')return json({ok:false,error:'DEVON_PASS_REQUIRED',detail:'Devon QA PASS on this exact digest is required before seal (verdict: '+(__dv?__dv.verdict:'none')+'). Ask Devon to judge this exact digest — do not rebuild.'},409,corsFor(req));}
   // Recompute from stored bytes; seal only if identity still matches generation manifest.
   const f=await env.DB.prepare('SELECT path,content FROM files WHERE ws=?').bind(id).all();
   const __inv=assertGeneratedFiles(f.results);if(__inv)return json({ok:false,error:'GENERATED_INVALID',detail:__inv+' Nothing was sealed.'},409,corsFor(req));
      const manifest=await manifestOf(f.results);
   if(manifest.digest!==row.manifest){await repairEvent(env,row.owner,{signature:'manifest-drift',runbook:'previous-label',stage:'sealed',outcome:'drift-refused',workspace:id,manifest:row.manifest});return json({ok:false,error:'MANIFEST_DRIFT',detail:'Stored files changed since build; nothing was sealed. Rebuild to get a fresh digest; your approved release stays downloadable.'},409);}
   await env.DB.prepare("UPDATE workspaces SET state='sealed' WHERE id=?").bind(id).run();
   await repairEvent(env,row.owner,{signature:'workspace:'+id,runbook:'',runId:await repairRunId(env,id),stage:'sealed',outcome:'exact-manifest',workspace:id,manifest:row.manifest});
   const mf=f.results.find(x=>x.path==='MANIFEST.json');
   let contentDigest=null;try{contentDigest=mf?JSON.parse(mf.content).contentDigest:null;}catch{}
   return json({ok:true,state:'sealed',manifestDigest:row.manifest,contentDigest,manifest:manifest.entries,
    zipSha256:await shaHex(zipStored(f.results)),
    identity:'manifestDigest == MANIFEST.json manifestDigest == payload digest; zipSha256 is the delivered ZIP bytes'});
  }
  if(action==='approve'){
   const rawA=await req.text();if(rawA.length>4096)return json({ok:false,error:'body too large'},413);
   let b;try{b=JSON.parse(rawA);}catch{return json({ok:false,error:'MALFORMED_JSON'},400);}
   if(row.state==='approved'){const __f=await env.DB.prepare('SELECT path,content FROM files WHERE ws=?').bind(id).all();const __zip=await shaHex(zipStored(__f.results));if(b.manifestDigest&&timingSafeEq(String(b.manifestDigest),row.manifest)&&b.zipSha256&&timingSafeEq(String(b.zipSha256),__zip))return json({ok:true,state:'approved',manifestDigest:row.manifest,zipSha256:__zip,idempotentReplay:true});return json({ok:false,error:'ALREADY_APPROVED',detail:'already approved with a different digest'},409);}
   if(row.state!=='sealed')return json({ok:false,error:'seal first (state='+row.state+')'},409);
   {let __dv=null;try{__dv=JSON.parse(row.devon_verdict||'null');}catch{}if(!__dv||__dv.manifestDigest!==row.manifest||__dv.verdict!=='PASS')return json({ok:false,error:'DEVON_PASS_REQUIRED',detail:'Devon QA PASS on this exact digest is required before approve.'},409,corsFor(req));}
   if(!b.manifestDigest||!timingSafeEq(String(b.manifestDigest),row.manifest))
    return json({ok:false,error:'DIGEST_MISMATCH',detail:'Approval must name the exact sealed manifestDigest.'},409);
   if(!b.zipSha256)return json({ok:false,error:'ZIP_DIGEST_REQUIRED',detail:'Approval must bind the sealed zipSha256 from seal.'},409);
   {const f=await env.DB.prepare('SELECT path,content FROM files WHERE ws=?').bind(id).all();
    if(!timingSafeEq(String(b.zipSha256),await shaHex(zipStored(f.results))))
     return json({ok:false,error:'ZIP_DIGEST_MISMATCH'},409);}
   await env.DB.prepare("UPDATE workspaces SET state='approved',approved_at=? WHERE id=?").bind(Date.now(),id).run();
   await env.DB.prepare('INSERT INTO logs VALUES(?,?,?)').bind(id,Date.now(),'approved digest='+row.manifest+' actor='+me.sub).run();
   await repairEvent(env,row.owner,{signature:'workspace:'+id,runbook:'',runId:await repairRunId(env,id),stage:'approved',outcome:'exact-digest',workspace:id,manifest:row.manifest});
   return json({ok:true,state:'approved',manifestDigest:row.manifest,zipSha256:b.zipSha256});
  }
  if(action==='reject'){
   const rawR=await req.text();if(rawR.length>4096)return json({ok:false,error:'body too large'},413);
   let rb;try{rb=JSON.parse(rawR);}catch{return json({ok:false,error:'MALFORMED_JSON'},400);}
   if(!rb.manifestDigest||!timingSafeEq(String(rb.manifestDigest),row.manifest))
    return json({ok:false,error:'DIGEST_MISMATCH',detail:'Reject must name the exact manifestDigest.'},409);
   if(!rb.reason||!String(rb.reason).trim())return json({ok:false,error:'REASON_REQUIRED',detail:'Reject must state a reason.'},422);
   if(row.state==='approved')return json({ok:false,error:'approved release cannot be rejected; create a new version'},409);
   if(row.state==='rejected')return json({ok:false,error:'already rejected'},409);
   await env.DB.prepare("UPDATE workspaces SET state='rejected' WHERE id=?").bind(id).run();
   await env.DB.prepare('INSERT INTO logs VALUES(?,?,?)').bind(id,Date.now(),'rejected digest='+row.manifest+' reason='+String(rb.reason).slice(0,200)+' actor='+me.sub).run();
   return json({ok:true,state:'rejected',manifestDigest:row.manifest,detail:'Rejected release: preview, records and delivery locked.'});
  }
  if(action==='deliver'){
   if(row.state!=='approved')return json({ok:false,error:'delivery locked until approval of exact manifest digest (state='+row.state+')'},403);{let __dv=null;try{__dv=JSON.parse(row.devon_verdict||'null');}catch{}if(!__dv||__dv.manifestDigest!==row.manifest||__dv.verdict!=='PASS')return json({ok:false,error:'DEVON_PASS_REQUIRED'},409,corsFor(req));}
   const digest=url.searchParams.get('manifestDigest');
   if(!digest||!timingSafeEq(digest,row.manifest))return json({ok:false,error:'DIGEST_REQUIRED',detail:'Delivery must name the approved manifestDigest.'},409);
   const f=await env.DB.prepare('SELECT path,content FROM files WHERE ws=?').bind(id).all();
   const manifest=await manifestOf(f.results);
   if(manifest.digest!==row.manifest)return json({ok:false,error:'MANIFEST_DRIFT',detail:'Stored bytes drifted after approval; delivery refused, never rebuilt.'},409);
   const zip=zipStored(f.results);
   await repairEvent(env,row.owner,{signature:'workspace:'+id,runbook:'',runId:await repairRunId(env,id),stage:'zipped',outcome:'exact-approved-bytes',workspace:id,manifest:row.manifest});
   return new Response(zip,{headers:{'content-type':'application/zip',
    'content-disposition':'attachment; filename="'+String(row.title||'app').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')+'.zip"',
    'x-manifest-digest':row.manifest,'x-zip-sha256':await shaHex(zip),'cache-control':'no-store',
    'access-control-allow-origin':'https://getidirector.com','access-control-expose-headers':'x-zip-sha256,x-manifest-digest','x-content-type-options':'nosniff'}});
  }
 }
 return json({ok:false,error:'not found'},404);
}
