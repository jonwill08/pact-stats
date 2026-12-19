import { useEffect, useState } from 'react';
import { JOURNALISTS } from '../lib/journalists';
import { loadEditorialQueue, requestGenerate, setEditorialStatus } from '../data/editorialAdmin';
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
      await requestGenerate(angle, desk, {});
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
      <p className="mt-1 text-sm text-muted">Generate review drafts through PactBot. Auto-publish stays off. Public readers only see published columns.</p>
      {error && <p role="status" className="mt-3 rounded-lg bg-soft p-3 text-sm text-bad">{error}</p>}
      <div className="mt-4 flex flex-wrap items-end gap-2">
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
      </div>
      <ul className="mt-4 divide-y divide-line">
        {queue.map((row) => (
          <li key={row.id} className="flex flex-wrap items-start gap-3 py-3">
            <JournalistMark id={row.authorId} className="mt-0.5 h-10 w-10" />
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">{row.status} · {row.author} · {row.authorColumn}</div>
              <a className="hit font-display text-lg font-bold leading-snug" href={storyHash(row.season, row.id)}>{row.headline}</a>
              <p className="mt-1 text-sm text-muted">{row.summary}</p>
            </div>
            <div className="flex gap-2">
              {row.status !== 'published' && <button type="button" className="hit rounded-md border border-line px-2 py-1 text-xs font-bold" disabled={!!busy} onClick={() => void act(row.id, 'published')}>Publish</button>}
              {row.status === 'published' && <button type="button" className="hit rounded-md border border-line px-2 py-1 text-xs font-bold" disabled={!!busy} onClick={() => void act(row.id, 'retracted')}>Retract</button>}
            </div>
          </li>
        ))}
      </ul>
      {!queue.length && <p className="mt-3 text-sm text-muted">No drafts in the database yet. Use Generate or /editorial-generate after migration 008 is applied to a non-production database.</p>}
    </section>
  );
}
