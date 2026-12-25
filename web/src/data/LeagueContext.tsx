import { LiveLeague } from './LiveLeague';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { loadLeague, type LeagueData } from './load';

const Ctx = createContext<LeagueData | null>(null);

export function LeagueProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<LeagueData | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    loadLeague().then(setData).catch((e: unknown) => { console.error(e); setFailed(true); });
  }, []);

  if (!data) {
    return (
      <div className="grid min-h-screen place-items-center bg-bg px-6 text-center">
        <div>
          <div className="kicker">Pact Elite</div>
          <h1 className="mt-2 font-display text-5xl font-extrabold uppercase leading-none tracking-wide">Basketball</h1>
          {failed ? <div role="alert">
            <p className="mx-auto mt-4 max-w-md text-sm text-bad">The stats didn’t load. Check your connection and try again.</p>
            <button type="button" className="hit mt-4 rounded-md bg-fg px-4 py-2 text-sm font-semibold text-bg" onClick={() => location.reload()}>Try again</button>
          </div> : <p className="mt-4 text-sm text-muted">Loading box scores…</p>}
        </div>
      </div>
    );
  }

  return <LiveLeague data={data} render={value => <Ctx.Provider value={value}>{children}</Ctx.Provider>} />;
}

export function useLeague() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useLeague outside provider');
  return v;
}
