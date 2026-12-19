// Use the very same calculations and story identifiers as the React site.
import { readFileSync } from 'node:fs';
import { SEASONS } from '../web/src/types.ts';
import { normalizeSeason } from '../web/src/data/load.ts';
import { buildSeasonRaces } from '../web/src/lib/awardRaces.ts';
import { buildPowerBoard } from '../web/src/lib/powerRankings.ts';
import { buildStockBoard } from '../web/src/lib/stock.ts';
import { buildFraudWatch } from '../web/src/lib/fraudWatch.ts';
import { buildNewsroom } from '../web/src/lib/newsroom.ts';
const read = path => JSON.parse(readFileSync(path, 'utf8'));
const seasons = Object.fromEntries(SEASONS.map(s => [s, normalizeSeason(read(s === 's1' ? 'data2.json' : `data_${s}.json`))]));
const consts = read('tplconsts.json');
const output = {};
for (const s of SEASONS) {
  const races = buildSeasonRaces(s, seasons);
  const power = buildPowerBoard(s, seasons);
  const rows = {};
  for (const b of races.boards.filter(b => ['mvp','dpoy'].includes(b.id))) {
    if (b.rows.length) rows[b.id] = { season:s.slice(1), started:true, games:races.gamesLogged, title: b.id === 'mvp' ? 'MVP Ladder' : 'DPOY Ladder', rows:b.rows.map(({name,team,rank,value})=>({name,team,rank,value})) };
  }
  if (power.started) rows.power = {season:s.slice(1), started:true, games:power.gamesLogged,title:'Power Rankings',rows:power.rows.map(({team,rank,record,previousRank})=>({team,rank,record,move:previousRank == null ? 0 : previousRank-rank}))};
  const stock = buildStockBoard(s,seasons,power);
  const fraud = buildFraudWatch(s,seasons,power);
  if(stock.ready) rows.stock = {season:s.slice(1),ready:true,games:power.gamesLogged,title:'Stock Up / Stock Down',up:stock.up,down:stock.down,reason:stock.rules};
  if(fraud.ready) rows.fraud = {season:s.slice(1),ready:true,games:power.gamesLogged,title:'Fraud Watch',rows:fraud.items.map(x=>x.subject+': '+x.facts.join(' · ')),reason:fraud.reason || 'No qualifying signals.'};
  const stories = buildNewsroom(s,seasons,consts.TX,consts).stories.filter(st=>st.category==='transaction' && st.relatedPlayers.length && st.relatedTeams.length && /^(signed|trade|re-signed|extension|released|waived|cut|option)$/i.test(String(st.supporting.type)));
  output[s.slice(1)] = {boards:rows, transactions:stories.map(st=>({id:st.id,type:st.supporting.type,team:st.supporting.team,teams:st.relatedTeams,who:st.relatedPlayers,d:st.supporting.date,note:st.summary}))};
}
process.stdout.write(JSON.stringify(output));
