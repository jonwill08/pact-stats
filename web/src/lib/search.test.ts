import test from 'node:test';
import assert from 'node:assert/strict';
import {leagueSearch} from './search.ts';
import type {Consts,SeasonData,SeasonKey} from '../types.ts';
const seasons=Object.fromEntries(['s1','s2','s3','s4'].map(k=>[k,{players:k==='s3'?[{player:'Veteran',team:'Team Former'}]:[],po_players:[],standings:[]}])) as Record<SeasonKey,SeasonData>;
const consts={HIDDEN:{Hidden:'hidden'},NICK:{},CAPT3:{'Team EJ':'Captain'},FREE_AGENTS:[['FA','FA',''],['Unknown',null,'']],CONTRACTS4:[{team:'Team EJ',rows:[
 ['New','New','1 yr','1 yr','ok',''],['Vet','Veteran','2 yrs','2 yrs','ok',''],['Gone','GoneTag','Released',null,'ok',''],['Hidden','Hidden','1 yr','1 yr','ok',''],
]}]} as unknown as Consts;
test('S4 searches posted teams and verified new players before any games',()=>{
 assert.equal(leagueSearch('EJ',seasons,consts,'s4')[0].hash,'#s4-t/Team%20EJ');
 assert.equal(leagueSearch('New',seasons,consts,'s4')[0].hash,'#s4-p/New');
 assert.equal(leagueSearch('Veteran',seasons,consts,'s4')[0].sub,'Team EJ · S4 contract');
 assert.equal(leagueSearch('FA',seasons,consts,'s4')[0].sub,'Listed free agent');
 assert.equal(leagueSearch('Captain',seasons,consts,'s4')[0].sub,'Team EJ · Captain');
});
test('historical search keeps played seasons while exposing new signed tags, not hidden or unmatched names',()=>{
 assert.equal(leagueSearch('Veteran',seasons,consts,'s3')[0].sub,'Team Former · Season 3');
 assert.equal(leagueSearch('New',seasons,consts,'s3')[0].hash,'#s4-p/New');
 for(const q of ['Unknown','GoneTag','Hidden'])assert.equal(leagueSearch(q,seasons,consts,'s4').length,0);
});
