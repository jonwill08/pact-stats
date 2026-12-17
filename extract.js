const fs=require('fs');const t=fs.readFileSync('tpl.html','utf8');
// TX, CONTRACTS3, CONTRACTS4 and CAPT3 are hand-maintained in league_moves.json (PactBot edits it too).
const MOVES=JSON.parse(fs.readFileSync('league_moves.json','utf8'));
function grab(name){const i=t.indexOf('const '+name+'=');if(i<0)return null;let j=t.indexOf('=',i)+1;let depth=0,k=j,started=false,inS=null;
for(;k<t.length;k++){const c=t[k];if(inS){if(c==='\\'){k++;continue}if(c===inS)inS=null;continue}
if(c==='"'||c==="'"||c==='`'){inS=c;continue}if(c==='['||c==='{'){depth++;started=true}else if(c===']'||c==='}'){depth--;if(started&&depth===0){k++;break}}}
return eval('('+t.slice(j,k)+')')}
// Constants for export_bot.py and the React app. export_bot.py reads a fixed set of
// keys and ignores the rest, so CONTRACTS / TAGS / CAPTAINS / FORMER / champ lists
// are safe extras for the site. ALIAS still fails (it references SEASON); that is expected.
const out={};for(const n of ['AW','AW2O','AW3O','CAPT3','CAPTAINS','FORMER','NICK','HIDDEN','CONTRACTS','CONTRACTS3','CONTRACTS4','FREE_AGENTS','FREE_AGENTS_NOTE','TX','CRULES','RV','PV3','MD','ALIAS','DRAFT','RETIRED','CAREER','TAGS','S1CHAMPS','S2CHAMPS','S3CHAMPS'])try{out[n]=n in MOVES?MOVES[n]:grab(n)}catch(e){out[n]='ERR '+e.message}
fs.writeFileSync('tplconsts.json',JSON.stringify(out));
for(const k in out)console.log(k,typeof out[k]==='string'?out[k]:JSON.stringify(out[k]).slice(0,250));
