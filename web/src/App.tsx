import { MyPactAuthProvider } from './data/MyPactAuth';
import { TeamThemeProvider } from './data/TeamTheme';
import { lazy, Suspense, useEffect } from 'react';
import { LeagueProvider, useLeague } from './data/LeagueContext';
import { Layout } from './components/Layout';
import { pageTitle } from './lib/pageTitle';
import { useRoute } from './lib/useRoute';
import { Empty, StatsUnavailable } from './components/ui';
import { Home } from './pages/Home';
import { Players } from './pages/Players';
import { Duos } from './pages/Duos';
import { Compare } from './pages/Lab';
import { GameCenter } from './pages/GameCenter';
import { GamePage, Games, Matchups, Playoffs } from './pages/Games';
import { GAME_CENTER_ON } from './lib/nav';
import { Bracket } from './pages/Bracket';
import { PlayerPage } from './pages/PlayerPage';
import { TeamPage } from './pages/TeamPage';
import { TeamStats } from './pages/TeamStats';
import { BestWorst, RecordBook } from './pages/Records';
import { Milestones } from './pages/Milestones';
import { Streaks } from './pages/Streaks';
import { Legacy } from './pages/Legacy';
import { PlayoffRuns } from './pages/PlayoffRuns';
import { Contracts } from './pages/Contracts';
import { Awards, Moves } from './pages/LeaguePages';
import { Newsroom, StoryPage } from './pages/Newsroom';
import { AuthorPage } from './pages/AuthorPage';

// Personal and front-office dashboards are separate entry points. Keep their
// larger interactive components off the initial standings/home load.
const MyPact=lazy(()=>import('./pages/MyPact').then(m=>({default:m.MyPact})));
const TradeMachine=lazy(()=>import('./pages/TradeMachine').then(m=>({default:m.TradeMachine})));
const TrophyCase=lazy(()=>import('./pages/TrophyCase').then(m=>({default:m.TrophyCase})));

/** Pages that run on live rosters or the live board, so they still work when a season's stats didn't load. */
const LIVE_VIEWS = ['games-center', 'league-contracts', 'league-moves', 'league-trade'];

const missing = (
  <Empty>
    That page isn’t here. <a className="text-accent" href="#home">Back to home</a>
  </Empty>
);

function Router() {
  const route = useRoute();
  const { seasons, unavailable } = useLeague();
  const title = pageTitle(route, seasons);
  const blocked = unavailable.includes(route.season) && !(route.kind === 'view' && LIVE_VIEWS.includes(route.view));
  useEffect(() => {
    document.title = title;
  }, [title]);
  let page;
  if (blocked) page = <StatsUnavailable season={route.season} />;
  else if (route.kind === 'player') page = <PlayerPage key={route.raw} name={route.name} />;
  else if (route.kind === 'trophies') page = <TrophyCase key={route.raw} name={route.name} />;
  else if (route.kind === 'team') page = <TeamPage key={route.raw} team={route.team} />;
  else if (route.kind === 'game') page = <GamePage key={route.raw} gameKey={route.key} />;
  else if (route.kind === 'story') page = <StoryPage key={route.raw} id={route.id} />;
  else if (route.kind === 'author') page = <AuthorPage key={route.raw} id={route.id} />;
  else {
    switch (route.view) {
      case 'my-pact': page = <MyPact />; break;
      case 'home':
        page = <Home />;
        break;
      case 'players-stats':
        page = <Players />;
        break;
      case 'players-duos':
        page = <Duos />;
        break;
      case 'players-compare':
        page = <Compare tab={route.tab} />;
        break;
      case 'teams-stats':
        page = <TeamStats />;
        break;
      case 'games-center':
        page = GAME_CENTER_ON ? <GameCenter /> : missing;
        break;
      case 'games-scores':
        page = <Games />;
        break;
      case 'games-playoffs':
        page = <Playoffs />;
        break;
      case 'games-bracket':
        page = <Bracket />;
        break;
      case 'games-matchups':
        page = <Matchups />;
        break;
      case 'records-book':
        page = <RecordBook tab={route.tab} />;
        break;
      case 'records-runs':
        page = <PlayoffRuns />;
        break;
      case 'records-milestones':
        page = <Milestones />;
        break;
      case 'records-streaks':
        page = <Streaks />;
        break;
      case 'records-legacy':
        page = <Legacy />;
        break;
      case 'records-games':
        page = <BestWorst tab={route.tab} />;
        break;
      case 'league-awards':
        page = <Awards />;
        break;
      case 'league-trade':
        page = <TradeMachine />;
        break;
      case 'league-contracts':
        page = <Contracts tab={route.tab} />;
        break;
      case 'league-moves':
        page = <Moves tab={route.tab} />;
        break;
      case 'league-news':
        page = <Newsroom />;
        break;
      default:
        page = missing;
    }
  }
  // Tabs of one page share a key, so filters carry over when switching between them.
  const pageId = route.kind === 'view' && route.tab ? `${route.season}:${route.view}` : route.raw;
  return (
    <Layout>
      {!blocked && unavailable.map((s) => <StatsUnavailable key={s} season={s} compact />)}
      <div key={pageId}><Suspense fallback={<p role="status" className="py-10 text-center text-sm text-muted">Loading page…</p>}>{page}</Suspense></div>
    </Layout>
  );
}

export function App() {
  return (
    <MyPactAuthProvider>
      <LeagueProvider>
        <TeamThemeProvider>
          <Router />
        </TeamThemeProvider>
      </LeagueProvider>
    </MyPactAuthProvider>
  );
}
