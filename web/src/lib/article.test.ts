import assert from 'node:assert/strict';
import { test } from 'node:test';
import { articleSections, printQuotes } from './article.ts';

const fact = (text: string) => ({ kind: 'fact' as const, text });
const opinion = (text: string) => ({ kind: 'opinion' as const, text });

test('an interview column flows with no labels and prints its source note once', () => {
  const note = "LILVEEJR answered in the league Discord. Quotes are the player's own words.";
  const sections = articleSections({ paragraphs: [fact('One.'), fact('Two.'), fact(note)], body: '', sampleSize: note });
  assert.deepEqual(sections, [{ label: undefined, paragraphs: ['One.', 'Two.'] }]);
});

test('a mixed column labels opinion once, where it starts', () => {
  const sections = articleSections({ paragraphs: [fact('A.'), fact('Sample.'), opinion('B.'), opinion('C.')], body: '', sampleSize: 'Sample.' });
  assert.deepEqual(sections, [{ label: undefined, paragraphs: ['A.'] }, { label: 'opinion', paragraphs: ['B.', 'C.'] }]);
});

test('facts after opinion are marked, so they do not read as opinion', () => {
  assert.deepEqual(articleSections({ paragraphs: [opinion('A.'), fact('B.')], body: '' }).map((s) => s.label), ['opinion', 'record']);
});

test('a column saved only as body text is split into paragraphs', () => {
  assert.deepEqual(articleSections({ body: 'One.\n\nTwo.' }), [{ label: undefined, paragraphs: ['One.', 'Two.'] }]);
});

test('quotes and apostrophes are curled without touching words, names or heights', () => {
  assert.equal(printQuotes('"We won," he said. "Mess?"'), '\u201cWe won,\u201d he said. \u201cMess?\u201d');
  assert.equal(printQuotes("Team Vee's captain and rkwilli35_'s B Evans 4's deal"), 'Team Vee\u2019s captain and rkwilli35_\u2019s B Evans 4\u2019s deal');
  assert.equal(printQuotes("Boeskii2x (SG 6'4 x C 7'3)"), "Boeskii2x (SG 6'4 x C 7'3)");
});
