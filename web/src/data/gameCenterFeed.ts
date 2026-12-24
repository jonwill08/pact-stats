import { useEffect, useState } from 'react';
import { boardAfter, parseBoard, type Board, type BoardFeed } from '../lib/gameCenter.ts';

async function loadBoard(signal: AbortSignal): Promise<Board | null> {
  const origin = String(import.meta.env.VITE_PACT_SUPABASE_URL || '');
  const key = String(import.meta.env.VITE_PACT_PUBLISHABLE_KEY || '');
  if (!origin.startsWith('https://') || !key.startsWith('sb_publishable_')) return null;
  const slow = new AbortController();
  const stop = () => slow.abort();
  const timer = window.setTimeout(stop, 15000);
  signal.addEventListener('abort', stop);
  try {
    const res = await fetch(`${new URL(origin).origin}/rest/v1/rpc/game_center_board`, {
      method: 'POST', signal: slow.signal, cache: 'no-store', credentials: 'omit',
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: '{}',
    });
    return res.ok ? parseBoard(await res.json()) : null;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
    signal.removeEventListener('abort', stop);
  }
}

/** Kept between visits to the page, so coming back shows the last board at once. */
let last: BoardFeed = { board: null, at: 0, loading: true, failed: false };

/** The board, re-read every 30 seconds, plus a clock that ticks so expired teams drop off in between. */
export function useGameCenter(): { feed: BoardFeed; now: number } {
  const [feed, setFeed] = useState(last);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const stop = new AbortController();
    let running = false;
    async function refresh() {
      if (running || stop.signal.aborted) return;
      running = true;
      const board = await loadBoard(stop.signal);
      running = false;
      if (stop.signal.aborted) return;
      last = boardAfter(last, board, Date.now());
      setFeed(last);
      setNow(Date.now());
    }
    const wake = () => { if (!document.hidden) { setNow(Date.now()); void refresh(); } };
    void refresh();
    const poll = window.setInterval(wake, 30000);
    const tick = window.setInterval(() => setNow(Date.now()), 5000);
    window.addEventListener('focus', wake);
    window.addEventListener('online', wake);
    document.addEventListener('visibilitychange', wake);
    return () => {
      stop.abort();
      window.clearInterval(poll);
      window.clearInterval(tick);
      window.removeEventListener('focus', wake);
      window.removeEventListener('online', wake);
      document.removeEventListener('visibilitychange', wake);
    };
  }, []);
  return { feed, now };
}
