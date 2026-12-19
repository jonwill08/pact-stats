import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { SEASONS } from '../types';
import { useLeague } from './LeagueContext';
import { useMyPactAuth } from './MyPactAuth';
import {
  TEAM_THEME_EVENT,
  applyTeamTheme,
  favoriteTeamFromAccount,
  readGuestFavoriteTeam,
  readPersistedThemeTeam,
  resolveThemeTeam,
  rosterTeamForPlayer,
} from '../lib/teamTheme';

const Ctx = createContext('');

export function TeamThemeProvider({ children }: { children: ReactNode }) {
  const { seasons, consts, live } = useLeague();
  const auth = useMyPactAuth();
  const [guestTick, setGuestTick] = useState(0);
  const teams = useMemo(
    () => [...new Set([...SEASONS.flatMap((k) => seasons[k].standings.map((t) => t.team)), ...consts.CONTRACTS4.map((t) => t.team)])],
    [seasons, consts],
  );
  const liveCaptains = live
    ? Object.fromEntries(live.teams.filter((t) => t.captain_gamertag).map((t) => [t.name, t.captain_gamertag!]))
    : undefined;
  const signedIn = auth.status === 'signed-in' && !!auth.profile;
  const favoriteTeam = signedIn ? favoriteTeamFromAccount(auth.profile, teams) : '';
  const rosterTeam = signedIn && auth.profile?.linked && auth.profile.gamertag
    ? rosterTeamForPlayer(consts, auth.profile.gamertag, liveCaptains)
    : '';
  const guestFavorite = useMemo(() => (signedIn ? '' : readGuestFavoriteTeam()), [signedIn, guestTick]);
  const waiting = auth.status === 'loading';
  const team = waiting
    ? readPersistedThemeTeam()
    : resolveThemeTeam({ signedIn, favoriteTeam, rosterTeam, guestFavorite });

  useEffect(() => {
    const sync = () => setGuestTick((n) => n + 1);
    window.addEventListener(TEAM_THEME_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(TEAM_THEME_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  useEffect(() => {
    applyTeamTheme(team);
  }, [team]);

  return <Ctx.Provider value={team}>{children}</Ctx.Provider>;
}

export function useThemeTeam() {
  return useContext(Ctx);
}
