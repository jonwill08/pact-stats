import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveTheme } from './theme.ts';

const html = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../../index.html'), 'utf8');

test('first visits and unknown values default to light', () => {
  assert.equal(resolveTheme(null), 'light');
  assert.equal(resolveTheme(undefined), 'light');
  assert.equal(resolveTheme(''), 'light');
  assert.equal(resolveTheme('system'), 'light');
});

test('explicit pact-theme choices are preserved', () => {
  assert.equal(resolveTheme('light'), 'light');
  assert.equal(resolveTheme('dark'), 'dark');
});

test('index.html starts light and only switches to dark for a saved dark choice', () => {
  assert.match(html, /<html lang="en" data-theme="light">/);
  assert.match(html, /content="#FFFFFF"/);
  assert.match(html, /localStorage\.getItem\('pact-theme'\)/);
  assert.match(html, /saved === 'dark' \? 'dark' : 'light'/);
  assert.match(html, /catch \(e\) \{\}/);
});
