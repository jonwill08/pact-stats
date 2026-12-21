import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  datasetForTeam,
  careerCardTeam,
  teamLogoForTeam,
  favoriteTeamFromAccount,
  headerLogoForTeam,
  paletteForTeam,
  resolveThemeTeam,
  rosterTeamForPlayer,
} from './teamTheme.ts';
import type { AccountProfile } from './myPactAccount.ts';
import type { Consts } from '../types.ts';

const html = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../../index.html'), 'utf8');
const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../index.css'), 'utf8');

test('Algorithm, Ahmad, Cut, Tone, EJ and Vee have palettes', () => {
  assert.equal(paletteForTeam('Team Algorithm'), 'algorithm');
  assert.equal(paletteForTeam('Team Ahmad'), 'ahmad');
  assert.equal(paletteForTeam('Beasley Elite'), 'ahmad');
  assert.equal(paletteForTeam('Team Cut'), 'cut');
  assert.equal(paletteForTeam('Team Tone'), 'tone');
  assert.equal(paletteForTeam('Team Crashout'), 'tone');
  assert.equal(datasetForTeam('Team Crashout'), 'tone');
  assert.equal(paletteForTeam('Team EJ'), 'ej');
  assert.equal(paletteForTeam('Wrist The Syndicate'), 'ej');
  assert.equal(paletteForTeam('Team Vee'), 'vee');
  assert.equal(datasetForTeam('Team Vee'), 'vee');
  assert.equal(paletteForTeam('Team Mace'), '');
  assert.equal(paletteForTeam(''), '');
  assert.equal(datasetForTeam('Team EJ'), 'ej');
  assert.equal(datasetForTeam(''), '');
});

test('favorite team wins over a signed-in roster team', () => {
  assert.equal(resolveThemeTeam({
    signedIn: true,
    favoriteTeam: 'Team Cut',
    rosterTeam: 'Team Algorithm',
    guestFavorite: 'Team EJ',
  }), 'Team Cut');
});

test('signed-in roster team applies when no favorite is set', () => {
  assert.equal(resolveThemeTeam({
    signedIn: true,
    favoriteTeam: '',
    rosterTeam: 'Team Ahmad',
    guestFavorite: 'Team Cut',
  }), 'Team Ahmad');
});

test('signed-out visitors keep the local favorite or the default', () => {
  assert.equal(resolveThemeTeam({
    signedIn: false,
    favoriteTeam: '',
    rosterTeam: 'Team Algorithm',
    guestFavorite: 'Team Cut',
  }), 'Team Cut');
  assert.equal(resolveThemeTeam({
    signedIn: false,
    favoriteTeam: '',
    rosterTeam: '',
    guestFavorite: '',
  }), '');
});

test('account favorite ids resolve to posted team names', () => {
  const profile = {
    preferences: { favorite_team_id: 'team-ahmad' },
  } as AccountProfile;
  assert.equal(favoriteTeamFromAccount(profile, ['Team Ahmad', 'Team Cut']), 'Team Ahmad');
  assert.equal(favoriteTeamFromAccount({ preferences: { favorite_team_id: null } } as AccountProfile, ['Team Ahmad']), '');
});

test('roster membership comes from a unique active deal or captain', () => {
  const consts = {
    CAPT3: { 'Team Cut': 'Captain' },
    FREE_AGENTS: [['FA', 'FA', '']],
    CONTRACTS4: [
      { team: 'Team Algorithm', rows: [['X', 'X', '2 yrs', '2 yrs', 'ok', '']] },
      { team: 'Team Cut', rows: [['Captain', 'Captain', 'Captain', null, 'ok', '']] },
    ],
  } as unknown as Consts;
  assert.equal(rosterTeamForPlayer(consts, 'X'), 'Team Algorithm');
  assert.equal(rosterTeamForPlayer(consts, 'Captain'), 'Team Cut');
  assert.equal(rosterTeamForPlayer(consts, 'FA'), '');
});

test('index.html restores a saved team theme before paint', () => {
  assert.match(html, /pact\.team/);
  assert.match(html, /dataset\.team/);
  assert.match(html, /pact\.favorites\.v1/);
});

test('default scheme uses the logo navy, baby blue, gold, and white', () => {
  assert.match(css, /--baby:\s*#70b0e0/i);
  assert.match(css, /--gold:\s*#e0b060/i);
  assert.match(css, /--navy:\s*#002048/i);
  assert.match(css, /--bg:\s*#ffffff/i);
  assert.match(css, /\[data-team='algorithm'\]/);
  assert.match(css, /\[data-team='ahmad'\]/);
  assert.match(css, /\[data-team='cut'\]/);
  assert.match(css, /\[data-theme='light'\]\[data-team='tone'\]/);
  assert.match(css, /\[data-theme='dark'\]\[data-team='tone'\]/);
  assert.match(css, /\[data-theme='light'\]\[data-team='ej'\]/);
  assert.match(css, /\[data-theme='dark'\]\[data-team='ej'\]/);
  assert.match(css, /\[data-theme='light'\]\[data-team='vee'\]/);
  assert.match(css, /\[data-theme='dark'\]\[data-team='vee'\]/);
  assert.match(css, /--bg:\s*#160b28/i);
  assert.match(css, /--bg:\s*#1a0c14/i);
  assert.doesNotMatch(css, /#081b38 48%/i);
});

test('header logo follows the selected team and falls back to the league mark', () => {
  assert.equal(headerLogoForTeam('').src, 'images/pact-elite-logo.webp');
  assert.equal(headerLogoForTeam('Team Vee').src, 'images/vee-astronaut-logo.webp');
  assert.equal(headerLogoForTeam('Team Mace').src, 'images/pact-elite-logo.webp');
  assert.equal(headerLogoForTeam('Team EJ').src, 'images/ej-wrist-syndicate-logo.webp');
  assert.equal(headerLogoForTeam('Wrist The Syndicate').key, 'ej');
  assert.equal(headerLogoForTeam('Team Algorithm').src, 'images/algorithm-logo.webp');
  assert.equal(headerLogoForTeam('Team Cut').src, 'images/cut-logo.webp');
  assert.equal(headerLogoForTeam('Team Tone').src, 'images/tone-crashout-logo.webp');
  assert.equal(headerLogoForTeam('Team Crashout').key, 'tone');
  assert.equal(headerLogoForTeam('Team Ahmad').src, 'images/beasley-elite-logo.webp');
  assert.equal(headerLogoForTeam('Beasley Elite').src, 'images/beasley-elite-logo.webp');
});

test('player team artwork uses actual logos and never substitutes Pact', () => {
  for (const name of ['Algorithm','Ahmad','Cut','Tone','EJ','Vee']) {
    const logo = teamLogoForTeam('Team '+name);
    assert.ok(logo && logo.key !== 'pact');
    assert.ok(readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../../public', logo.src)).length > 0);
    const mark = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../../public', logo.mark)).length;
    assert.ok(mark > 0 && mark < 25_000, `${logo.mark} should stay icon-sized`);
  }
  for (const name of ['Team Tre','Team Mace','',undefined]) assert.equal(teamLogoForTeam(name), null);
});

test('career cards ignore favorites for players and avoid ambiguous or free-agent branding', () => {
  const member = {team:'Team EJ', conflict:false, freeAgent:false};
  assert.equal(careerCardTeam('omgimsobricked', member, 'Team Tone'), 'Team EJ');
  assert.equal(careerCardTeam('Player', {...member, conflict:true}, 'Team Tone'), '');
  assert.equal(careerCardTeam('Player', {...member, freeAgent:true}, 'Team Tone'), '');
  assert.equal(careerCardTeam('Player', {...member, team:''}, 'Team Tone'), '');
  assert.equal(careerCardTeam('', member, 'Team Tone'), 'Team Tone');
});
