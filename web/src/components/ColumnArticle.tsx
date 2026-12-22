import type { SeasonKey } from '../types';
import { SEASON_NAME } from '../types';
import { articleSections, printQuotes } from '../lib/article';
import { authorHash } from '../lib/hash';
import { JOURNALIST_BY_ID } from '../lib/journalists';
import type { StoryParagraph } from '../lib/newsroom';
import { JournalistMark } from './JournalistMark';

interface Column {
  headline: string;
  summary: string;
  body: string;
  paragraphs?: StoryParagraph[];
  season: SeasonKey;
  publishedAt?: string;
  author?: string;
  authorId?: string;
  authorColumn?: string;
  artwork?: string;
  sampleSize?: string;
}

/** A Pact Network column laid out as a newspaper article. The story page and the desk's draft preview share it. */
export function ColumnArticle({ column, draft = false }: { column: Column; draft?: boolean }) {
  const Headline = draft ? 'h4' : 'h1';
  const Label = draft ? 'h5' : 'h2';
  const title = column.authorId ? JOURNALIST_BY_ID[column.authorId]?.title : undefined;
  return (
    <div>
      <div className="text-xs font-bold uppercase tracking-wider text-muted">
        {[column.authorColumn || 'Column', SEASON_NAME[column.season]].join(' · ')}
      </div>
      <Headline className="mt-2 text-balance font-display text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl">{printQuotes(column.headline)}</Headline>
      {column.summary && <p className="mt-3 text-pretty text-lg leading-snug text-muted sm:text-xl">{printQuotes(column.summary)}</p>}
      <div className="mt-5 flex items-center gap-3 border-y border-line py-3 text-sm">
        {column.authorId && <JournalistMark id={column.authorId} className="h-10 w-10 shrink-0" />}
        <div className="min-w-0">
          {column.author && <div>By {column.authorId
            ? <a className="hit font-bold text-accent" href={authorHash(column.season, column.authorId)}>{column.author}</a>
            : <span className="font-bold">{column.author}</span>}</div>}
          <div className="text-muted">{[title, 'AI columnist', column.publishedAt || (draft ? 'Not published yet' : '')].filter(Boolean).join(' · ')}</div>
        </div>
      </div>
      {column.artwork && <img className="mt-5 w-full rounded-lg border border-line object-cover" src={column.artwork} alt="" />}
      <div className="mt-6 space-y-5 break-words font-serif text-lg leading-[1.65]">
        {articleSections(column).map((section, i) => (
          <section key={i} className="space-y-5">
            {section.label && (
              <Label className="border-t border-line pt-4 font-display text-xl font-extrabold tracking-tight">
                {section.label === 'opinion' ? `${column.author || 'The columnist'}’s opinion` : 'From the record'}
              </Label>
            )}
            {section.paragraphs.map((text, j) => <p key={j}>{text}</p>)}
          </section>
        ))}
      </div>
      {column.sampleSize && <p className="mt-6 border-t border-line pt-3 text-sm italic text-muted">{printQuotes(column.sampleSize)}</p>}
    </div>
  );
}
