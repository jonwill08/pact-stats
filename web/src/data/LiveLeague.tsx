import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { LeagueData } from './load';
import { snapshotReader, snapshotStore, type LeagueSnapshot } from './leagueSnapshot';
import { seasonFields } from './liveSeason';
import { useRoute } from '../lib/useRoute';
import { offseasonHome } from '../lib/homeSeason';

type State = { current: LeagueSnapshot | null; stale: boolean };
const initial: State = { current: null, stale: false };
const routes = ['league-contracts', 'league-moves', 'league-news', 'home', 'my-pact', 'league-trade'];

export function LiveLeague({ data, render }: { data: LeagueData; render: (value: LeagueData) => ReactNode }) {
  const route = useRoute();
  const enabled = import.meta.env.VITE_PACT_LIVE === '1' && (
    (route.kind==='team'||route.kind==='player'||route.kind==='story'||route.kind==='author')&&route.season==='s4'||route.kind==='view'&&routes.includes(route.view)&&
    (route.view==='my-pact'||route.view==='league-moves'&&route.tab==='free-agents'||route.season==='s4'||offseasonHome(route.raw,data.seasons.s4.games.length)));
  const [state, setState] = useState<State>(initial);

  const connection = useMemo(() => {
    if (import.meta.env.VITE_PACT_LIVE !== '1') return null;
    const origin = import.meta.env.VITE_PACT_SUPABASE_URL;
    const publishableKey = import.meta.env.VITE_PACT_PUBLISHABLE_KEY;
    let read;
    try {
      read = snapshotReader({ enabled: true, origin, publishableKey });
    } catch {
      return null;
    }
    return read ? { store: snapshotStore(read), origin, publishableKey } : null;
  }, []);

  useEffect(() => {
    if (!enabled || !connection) {
      setState(previous=>previous.current&&!previous.stale?{...previous,stale:true}:previous);
      return;
    }
    const { store, origin, publishableKey } = connection;
    if (store.state().current) setState({ ...store.state(), stale: true });
    let stopped = false;
    let subscribed = false;
    let running = false;
    let queued = false;
    let target = 0;
    let timer = 0;
    let disconnect = () => {};
    async function refresh() {
      if (stopped) return;
      if (running) { queued = true; return; }
      running = true;
      window.clearTimeout(timer);
      const next = await store.refresh();
      running = false;
      if (stopped) return;
      const behind = (next.current?.revision ?? -1) < target;
      setState({ ...next, stale: next.stale || behind });
      const delay = queued ? 0 : subscribed && !next.stale && !behind ? 30000 : 3000;
      queued = false;
      timer = window.setTimeout(refresh, delay);
    }
    const wake = () => { if (!document.hidden) void refresh(); };
    window.addEventListener('online', wake);
    window.addEventListener('focus', wake);
    document.addEventListener('visibilitychange', wake);
    void refresh();
    void import('@supabase/realtime-js').then(({ RealtimeClient }) => {
      if (stopped) return;
      const socket = new RealtimeClient(new URL('/realtime/v1', origin).href.replace(/^https:/, 'wss:'), { params: { apikey: publishableKey } });
      disconnect = () => { void socket.disconnect(); };
      socket.channel('pact-s4-revisions')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'league_revisions', filter: 'season=eq.s4' },
          event => {
            const revision = (event.new as { revision?: number }).revision;
            if (typeof revision === 'number' && Number.isSafeInteger(revision) && revision > (store.state().current?.revision ?? -1)) {
              target = Math.max(target, revision);
              void refresh();
            }
          })
        .subscribe(status => {
          subscribed = status === 'SUBSCRIBED';
          void refresh();
        });
    }).catch(() => { subscribed = false; });
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      window.removeEventListener('online', wake);
      window.removeEventListener('focus', wake);
      document.removeEventListener('visibilitychange', wake);
      store.cancel();
      disconnect();
    };
  }, [enabled, connection]);

  const value = useMemo(() => {
    if (!enabled || !state.current) return data;
    return { ...data, live: state.current, liveStale: state.stale, consts: { ...data.consts, ...seasonFields(state.current) } };
  }, [data, enabled, state.current, state.stale]);
  if (!enabled) return render(data);
  if (!connection) return <><div role="status">Live connection unavailable · Showing saved GitHub data</div>{render(data)}</>;
  return <>
    <div role="status" className="bg-soft px-3 py-2 text-center text-xs font-semibold">
      {state.current ? (state.stale ? 'Updates delayed · Last update ' : 'Season 4 rosters updated ') +
        new Date(state.current.updated_at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
        : state.stale ? 'Live updates unavailable · Showing saved GitHub data · Retrying…' : 'Loading Season 4…'}
    </div>
    {(state.current || state.stale) && render(value)}
  </>;
}
