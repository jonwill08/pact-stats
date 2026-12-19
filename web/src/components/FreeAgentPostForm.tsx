import { useState } from 'react';
import { useMyPactAuth } from '../data/MyPactAuth';
import { saveFreeAgentPost } from '../data/freeAgentPosts';
import { FA_POSITIONS, postFor, type FreeAgentPost } from '../lib/freeAgentPosts';
import { Card } from './ui';

export function FreeAgentPostForm({ posts, freeAgent, onSaved }: { posts: FreeAgentPost[]; freeAgent: boolean; onSaved: (posts: FreeAgentPost[]) => void }) {
  const auth = useMyPactAuth();
  const tag = auth.profile?.linked ? auth.profile.gamertag : '';
  const existing = postFor(posts, tag);
  const [build, setBuild] = useState(existing?.build || '');
  const [role, setRole] = useState(existing?.role || '');
  const [note, setNote] = useState(existing?.note || '');
  const [positions, setPositions] = useState<string[]>(existing?.positions || []);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  if (!auth.authenticated || !tag || !freeAgent) return null;

  function toggle(pos: string) {
    setPositions((current) => current.includes(pos) ? current.filter((item) => item !== pos) : current.length >= 3 ? current : [...current, pos]);
  }

  async function save() {
    setBusy(true);
    setMessage('');
    try {
      const next = await saveFreeAgentPost(build, positions, role, note);
      onSaved(next);
      setMessage(build.trim() || role.trim() || note.trim() || positions.length ? 'Post saved.' : 'Post cleared.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not save the post.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <h2 className="font-display text-xl font-bold uppercase">Your free-agent post</h2>
      <p className="mt-1 text-sm text-muted">Captains see this on the free-agent list. Leave every field blank and save to clear it.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {FA_POSITIONS.map((pos) => (
          <button key={pos} type="button" aria-pressed={positions.includes(pos)} className={`hit rounded-md border px-2.5 py-1 text-xs font-semibold ${positions.includes(pos) ? 'border-accent bg-accent text-ink' : 'border-line text-muted'}`} onClick={() => toggle(pos)}>{pos}</button>
        ))}
      </div>
      <label className="mt-3 block text-sm font-semibold">Build
        <input className="mt-1 block w-full rounded-md border border-line bg-panel px-3 py-2 text-sm font-normal" maxLength={60} value={build} onChange={(e) => setBuild(e.target.value)} placeholder="Two-way wing, shot creator…" />
      </label>
      <label className="mt-3 block text-sm font-semibold">Preferred role
        <input className="mt-1 block w-full rounded-md border border-line bg-panel px-3 py-2 text-sm font-normal" maxLength={60} value={role} onChange={(e) => setRole(e.target.value)} placeholder="Starter, sixth man, bench…" />
      </label>
      <label className="mt-3 block text-sm font-semibold">Note
        <textarea className="mt-1 block w-full rounded-md border border-line bg-panel px-3 py-2 text-sm font-normal" maxLength={280} rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Availability, nights you can play, anything a captain should know." />
      </label>
      <button type="button" className="hit mt-3 rounded-md bg-fg px-3 py-1.5 text-sm font-semibold text-bg" disabled={busy} onClick={() => void save()}>{busy ? 'Saving…' : 'Save post'}</button>
      {message && <p className="mt-2 text-sm text-muted" role="status">{message}</p>}
    </Card>
  );
}
