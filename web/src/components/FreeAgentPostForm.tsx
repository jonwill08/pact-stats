import { useState } from 'react';
import { useMyPactAuth } from '../data/MyPactAuth';
import { saveFreeAgentPost } from '../data/freeAgentPosts';
import { FA_AVAILABILITY, FA_POSITIONS, composeNote, parseAvailability, postFor, stripAvailability, type FreeAgentPost } from '../lib/freeAgentPosts';
import { Card } from './ui';

export function FreeAgentPostForm({ posts, onSaved }: { posts: FreeAgentPost[]; onSaved: (posts: FreeAgentPost[]) => void }) {
  const auth = useMyPactAuth();
  const tag = auth.profile?.linked ? auth.profile.gamertag : '';
  const existing = postFor(posts, tag);
  const [build, setBuild] = useState(existing?.build || '');
  const [role, setRole] = useState(existing?.role || '');
  const [note, setNote] = useState(stripAvailability(existing?.note || ''));
  const [availability, setAvailability] = useState(existing?.availability || parseAvailability(existing?.note || ''));
  const [positions, setPositions] = useState<string[]>(existing?.positions || []);
  const noteLimit = 280 - (availability ? composeNote(availability, '').length + 1 : 0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  if (!auth.authenticated || !tag) return null;

  function toggle(pos: string) {
    setPositions((current) => current.includes(pos) ? current.filter((item) => item !== pos) : current.length >= 3 ? current : [...current, pos]);
  }

  async function save() {
    setBusy(true);
    setMessage('');
    try {
      const next = await saveFreeAgentPost(build, positions, role, note, availability);
      onSaved(next);
      setMessage(build.trim() || role.trim() || note.trim() || positions.length || availability ? 'Post saved.' : 'Post cleared.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not save the post.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <h2 className="font-display text-xl font-bold uppercase">Your build</h2>
      <p className="mt-1 text-sm text-muted">Optional. Positions, build, preferred role, and availability. Verified My Pact accounts use the existing player-post permissions. Free agents also show this on the free-agent list and captain scouting board. Leave every field blank and save to clear it.</p>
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
      <label className="mt-3 block text-sm font-semibold">Availability
        <select className="mt-1 block w-full rounded-md border border-line bg-panel px-3 py-2 text-sm font-normal" value={availability} onChange={(e) => setAvailability(e.target.value as typeof availability)} aria-label="Availability">
          <option value="">Not listed</option>
          {FA_AVAILABILITY.map((row) => <option key={row.id} value={row.id}>{row.label}</option>)}
        </select>
      </label>
      <label className="mt-3 block text-sm font-semibold">Note
        <textarea className="mt-1 block w-full rounded-md border border-line bg-panel px-3 py-2 text-sm font-normal" maxLength={noteLimit} rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Nights you can play, anything a captain should know." />
        <span className="text-xs text-muted">{note.length}/{noteLimit} characters</span>
      </label>
      <button type="button" className="hit mt-3 rounded-md bg-fg px-3 py-1.5 text-sm font-semibold text-bg" disabled={busy || note.length > noteLimit} onClick={() => void save()}>{busy ? 'Saving…' : 'Save post'}</button>
      {message && <p className="mt-2 text-sm text-muted" role="status">{message}</p>}
    </Card>
  );
}

