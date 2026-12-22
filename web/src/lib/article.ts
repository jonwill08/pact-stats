import type { StoryParagraph } from './newsroom.ts';

export interface ArticleSection {
  /** Set only where a reader needs to know that the text changes from record to opinion, or back. */
  label?: 'opinion' | 'record';
  paragraphs: string[];
}

/** Typographer's quotes and apostrophes. Marks only: no word or number changes, and heights like 6'4 stay as they are. */
export function printQuotes(text: string) {
  return text
    .replace(/(^|[\s([{\u2014\u2013-])"/g, '$1\u201c')
    .replace(/"/g, '\u201d')
    .replace(/(^|[\s([{\u2014\u2013\u201c])'(?=\p{L})/gu, '$1\u2018')
    .replace(/(?<=[\p{L}_.,!?])'|(?<=\d)'(?=s\b)/gu, '\u2019');
}

/**
 * Body copy for a column, in reading order. Paragraphs flow together, and a label
 * appears once where the kind changes, so a column of one kind has none. The source
 * note is left out because the page prints it under the article.
 */
export function articleSections(article: { paragraphs?: StoryParagraph[]; body: string; sampleSize?: string }): ArticleSection[] {
  const note = (article.sampleSize ?? '').trim();
  const source: StoryParagraph[] = article.paragraphs?.length
    ? article.paragraphs
    : article.body.split(/\n\s*\n/).map((text) => ({ kind: 'fact', text }));
  const sections: ArticleSection[] = [];
  let last: StoryParagraph['kind'] = 'fact';
  for (const { kind, text } of source) {
    const clean = text.trim();
    if (!clean || clean === note) continue;
    if (!sections.length || kind !== last) {
      const label = kind === 'opinion' ? 'opinion' : sections.length ? 'record' : undefined;
      sections.push({ label, paragraphs: [] });
      last = kind;
    }
    sections[sections.length - 1].paragraphs.push(printQuotes(clean));
  }
  return sections;
}
