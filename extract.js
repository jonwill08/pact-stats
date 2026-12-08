const fs=require('fs');const t=fs.readFileSync('tpl.html','utf8');
function grab(name){const i=t.indexOf('const '+name+'=');if(i<0)return null;let j=t.indexOf('=',i)+1;let depth=0,k=j,started=false,inS=null;
for(;k<t.length;k++){const c=t[k];if(inS){if(c==='\\'){k++;continue}if(c===inS)inS=null;continue}
if(c==='"'||c==="'"||c==='`'){inS=c;continue}if(c==='['||c==='{'){depth++;started=true}else if(c===']'||c==='}'){depth--;if(started&&depth===0){k++;break}}}
return eval('('+t.slice(j,k)+')')}
const out={};for(const n of ['AW','AW2O','CAPT3','NICK','HIDDEN','CONTRACTS3','TX','CRULES','RV','PV3','MD','ALIAS','DRAFT','RETIRED','CAREER'])try{out[n]=grab(n)}catch(e){out[n]='ERR '+e.message}
fs.writeFileSync('tplconsts.json',JSON.stringify(out));
for(const k in out)console.log(k,typeof out[k]==='string'?out[k]:JSON.stringify(out[k]).slice(0,250));
