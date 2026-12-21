import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { baseThemeForTeam, resolveTheme, themeColorFor } from './theme.ts';

const html = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../../index.html'), 'utf8');

test('first visits with no team default to light', () => {
  assert.equal(resolveTheme(null), 'light');
  assert.equal(resolveTheme(undefined), 'light');
  assert.equal(resolveTheme(''), 'light');
  assert.equal(resolveTheme('system'), 'light');
  assert.equal(baseThemeForTeam(''), 'light');
  assert.equal(baseThemeForTeam('Team Mace'), 'light');
});

test('Algorithm, Ahmad, Cut and Tone start dark unless the visitor overrides', () => {
  assert.equal(baseThemeForTeam('Team Algorithm'), 'dark');
  assert.equal(baseThemeForTeam('Team Ahmad'), 'dark');
  assert.equal(baseThemeForTeam('Beasley Elite'), 'dark');
  assert.equal(baseThemeForTeam('Team Cut'), 'dark');
  assert.equal(baseThemeForTeam('Team Tone'), 'dark');
  assert.equal(baseThemeForTeam('Team EJ'), 'dark');
  assert.equal(baseThemeForTeam('Wrist The Syndicate'), 'dark');
  assert.equal(resolveTheme('light', 'Team EJ'), 'light');
  assert.equal(baseThemeForTeam('Team Vee'), 'dark');
  assert.equal(resolveTheme('light', 'Team Vee'), 'light');
  assert.equal(baseThemeForTeam('Team Crashout'), 'dark');
  assert.equal(resolveTheme('light', 'Team Tone'), 'light');
  assert.equal(resolveTheme(null, 'Team Algorithm'), 'dark');
  assert.equal(resolveTheme('light', 'Team Cut'), 'light');
});

test('explicit pact-theme choices are preserved', () => {
  assert.equal(resolveTheme('light'), 'light');
  assert.equal(resolveTheme('dark'), 'dark');
  assert.equal(resolveTheme('dark', 'Team EJ'), 'dark');
});

test('theme-color follows the active scheme', () => {
  assert.equal(themeColorFor('light'), '#FFFFFF');
  assert.equal(themeColorFor('dark', 'Team Algorithm'), '#160B28');
  assert.equal(themeColorFor('dark', 'Team Cut'), '#1A0C14');
  assert.equal(themeColorFor('dark', 'Team Tone'), '#100E0D');
  assert.equal(themeColorFor('light', 'Team Crashout'), '#FFF5EC');
  assert.equal(themeColorFor('dark', 'Team EJ'), '#060D17');
  assert.equal(themeColorFor('light', 'Wrist The Syndicate'), '#F1F7FB');
  assert.equal(themeColorFor('dark', 'Team Vee'), '#08090B');
  assert.equal(themeColorFor('light', 'Team Vee'), '#F5F5F3');
});

test('index.html starts light and follows a saved team or theme choice', () => {
  assert.match(html, /<html lang="en" data-theme="light">/);
  assert.match(html, /content="#FFFFFF"/);
  assert.match(html, /localStorage\.getItem\('pact-theme'\)/);
  assert.match(html, /saved === 'light' \|\| saved === 'dark'/);
  assert.match(html, /catch \(e\) \{\}/);
});
