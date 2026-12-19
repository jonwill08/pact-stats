import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveTheme } from './theme.ts';

const html = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../../index.html'), 'utf8');

test('first visits and unknown values default to dark', () => {
  assert.equal(resolveTheme(null), 'dark');
  assert.equal(resolveTheme(undefined), 'dark');
  assert.equal(resolveTheme(''), 'dark');
  assert.equal(resolveTheme('system'), 'dark');
});

test('explicit pact-theme choices are preserved', () => {
  assert.equal(resolveTheme('light'), 'light');
  assert.equal(resolveTheme('dark'), 'dark');
});

test('index.html starts dark and only switches to light for a saved light choice', () => {
  assert.match(html, /<html lang="en" data-theme="dark">/);
  assert.match(html, /content="#081B38"/);
  assert.match(html, /localStorage\.getItem\('pact-theme'\)/);
  assert.match(html, /saved === 'light' \? 'light' : 'dark'/);
  assert.match(html, /catch \(e\) \{\}/);
});
