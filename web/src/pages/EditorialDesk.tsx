import { useEffect, useState } from 'react';
import { JOURNALISTS } from '../lib/journalists';
import { canGenerateEditorial, loadEditorialQueue, requestGenerate, setEditorialStatus } from '../data/editorialAdmin';
import type { EditorialArticle } from '../lib/editorial';
import { storyHash } from '../lib/hash';
import { JournalistMark } from '../components/JournalistMark';

const ANGLES = [
  { id: 'algorithm-repeat', label: 'Algorithm repeating' },
  { id: 'ivflight-trade', label: 'IvFlight trade' },
  { id: 'remaining-free-agents', label: 'Remaining free agents' },
  { id: 'roster-construction', label: 'Season 4 roster construction' },
  { id: 'most-to-prove', label: 'Most to prove' },
];

export function EditorialDesk() {
  const [queue, setQueue] = useState<EditorialArticle[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [angle, setAngle] = useState(ANGLES[0].id);
  const [desk, setDesk] = useState('insider');
  const [expanded, setExpanded] = useState<string | null>(null);

  async function reload() {
    try {
      setQueue(await loadEditorialQueue());
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the queue.');
    }
  }

  useEffect(() => { void reload(); }, []);

  async function act(slug: string, status: 'published' | 'retracted' | 'review') {
    setBusy(slug + status);
    try {
      await setEditorialStatus(slug, status);
      window.dispatchEvent(new Event("pact-editorial-updated"));
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Update failed.');
    } finally {
      setBusy('');
    }
  }

  async function generate() {
    setBusy('generate');
    try {
      await requestGenerate(angle, desk);
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Generation failed.');
    } finally {
      setBusy('');
    }
  }

  return (
    <section className="rounded-xl border border-line bg-panel p-4 sm:p-5">
      <h2 className="font-display text-2xl font-extrabold uppercase italic">Pact Network desk</h2>
      <p className="mt-1 text-sm text-muted">Read each draft before publishing. Public readers only see published columns.</p>
      {error && <p role="status" className="mt-3 rounded-lg bg-soft p-3 text-sm text-bad">{error}</p>}
      {canGenerateEditorial() ? <div className="mt-4 flex flex-wrap items-end gap-2">
        <label className="text-sm font-bold">Angle
          <select className="ml-2 rounded-md border border-line bg-panel p-2 font-normal" value={angle} onChange={(e) => setAngle(e.target.value)}>
            {ANGLES.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
          </select>
        </label>
        <label className="text-sm font-bold">Desk
          <select className="ml-2 rounded-md border border-line bg-panel p-2 font-normal" value={desk} onChange={(e) => setDesk(e.target.value)}>
            {JOURNALISTS.map((j) => <option key={j.id} value={j.desk}>{j.name} · {j.title}</option>)}
          </select>
        </label>
        <button type="button" className="hit rounded-lg bg-navy px-3 py-2 text-sm font-bold text-white disabled:opacity-50" disabled={!!busy} onClick={() => void generate()}>Generate draft</button>
      </div> : <p className="mt-3 text-sm text-muted">Create drafts in Discord using <code>/editorial-generate</code>.</p>}
      <button type="button" className="hit mt-3 rounded-md border border-line px-3 py-1 text-xs font-bold" disabled={!!busy} onClick={() => void reload()}>Refresh queue</button>
      <ul className="mt-4 divide-y divide-line">
        {queue.map((row) => (
          <li key={row.id} className="flex flex-wrap items-start gap-3 py-3">
            <JournalistMark id={row.authorId} className="mt-0.5 h-10 w-10" />
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">{row.status} · {row.author} · {row.authorColumn}</div>
              {row.status === "published" ? <a className="hit font-display text-lg font-bold leading-snug" href={storyHash(row.season, row.id)}>{row.headline}</a> : <h3 className="font-display text-lg font-bold leading-snug">{row.headline}</h3>}
              <p className="mt-1 text-sm text-muted">{row.summary}</p>
              <button type="button" className="hit mt-2 text-xs font-bold text-accent" aria-expanded={expanded === row.id} onClick={() => setExpanded(expanded === row.id ? null : row.id)}>{expanded === row.id ? 'Close draft' : 'Read full article'}</button>
              {expanded === row.id && <div className="mt-3 space-y-2 rounded-lg border border-line bg-soft p-3">
                {row.paragraphs.length ? row.paragraphs.map((paragraph, i) => <p key={i} className="text-sm"><span className="mr-2 text-xs font-bold uppercase text-muted">{paragraph.kind}</span>{paragraph.text}</p>) : <p className="whitespace-pre-wrap text-sm">{row.body}</p>}
                <p className="text-xs text-muted">{row.sampleSize}</p>
                {row.grounding && <details className="text-xs"><summary className="cursor-pointer font-bold">Verified source packet</summary><pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap break-words rounded bg-panel p-2">{JSON.stringify(row.grounding, null, 2)}</pre></details>}
                <p className="break-words text-xs text-muted">Sources: {row.sourceEventIds.join(', ')}{row.leagueRevision !== null ? ` · League revision ${row.leagueRevision}` : ''}</p>
              </div>}
            </div>
            <div className="flex gap-2">
              {(row.status === 'draft' || row.status === 'review') && <button type="button" className="hit rounded-md border border-line px-2 py-1 text-xs font-bold" disabled={!!busy || expanded !== row.id} onClick={() => void act(row.id, 'published')}>Publish</button>}
              {row.status === 'published' && <button type="button" className="hit rounded-md border border-line px-2 py-1 text-xs font-bold" disabled={!!busy} onClick={() => void act(row.id, 'retracted')}>Retract</button>}
            </div>
          </li>
        ))}
      </ul>
      {!queue.length && <p className="mt-3 text-sm text-muted">No drafts yet. Generate one in Discord, then refresh the queue.</p>}
    </section>
  );
}
