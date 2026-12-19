import { useMemo } from 'react';
import { useLeague } from '../data/LeagueContext';
import { useRoute } from '../lib/useRoute';
import { JOURNALIST_BY_ID } from '../lib/journalists';
import { editorialToStory } from '../lib/editorial';
import { usePublishedEditorial } from '../data/editorialFeed';
import { buildNewsroom, mergeEditorial, newsroomMoves } from '../lib/newsroom';
import { storyHash, viewHash } from '../lib/hash';
import { Empty, PageHead } from '../components/ui';
import { JournalistMark } from '../components/JournalistMark';

export function AuthorPage({ id }: { id: string }) {
  const { seasons, consts, live } = useLeague();
  const { season } = useRoute();
  const journalist = JOURNALIST_BY_ID[id];
  const editorial = usePublishedEditorial();
  const extra = useMemo(() => editorial.map(editorialToStory), [editorial]);
  const stories = useMemo(() => {
    const feed = mergeEditorial(buildNewsroom(season, seasons, newsroomMoves(consts.TX, live), consts), extra);
    return feed.stories.filter((s) => s.authorId === id);
  }, [season, seasons, consts, live, extra, id]);
  if (!journalist) {
    return (
      <Empty>
        That journalist isn’t on Pact Network. <a className="text-accent" href={viewHash(season, 'league-news')}>Back to the Newsroom</a>
      </Empty>
    );
  }
  return (
    <div>
      <a href={viewHash(season, 'league-news')} className="hit text-sm font-semibold text-accent">← Newsroom</a>
      <div className="mt-4 flex gap-4">
        <JournalistMark id={journalist.id} className="h-16 w-16 text-base" />
        <PageHead kicker={journalist.column} title={journalist.name} sub={journalist.bio} />
      </div>
      <p className="mt-2 text-sm text-muted">{journalist.title} · basketball coverage only · gamertags only</p>
      {!stories.length && <p className="mt-6 text-sm text-muted">No published columns yet. Wire stories still run if generation is down.</p>}
      <ol className="mt-6 divide-y divide-line">
        {stories.map((story) => (
          <li key={story.id} className="py-3">
            <a className="hit font-display text-xl font-extrabold leading-snug hover:text-accent" href={storyHash(story.season, story.id)}>{story.headline}</a>
            {story.summary && <p className="mt-1 text-sm text-muted">{story.summary}</p>}
          </li>
        ))}
      </ol>
    </div>
  );
}
