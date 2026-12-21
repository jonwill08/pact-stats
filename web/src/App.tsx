import { MyPactAuthProvider } from './data/MyPactAuth';
import { TeamThemeProvider } from './data/TeamTheme';
import { lazy, Suspense, useEffect } from 'react';
import { LeagueProvider, useLeague } from './data/LeagueContext';
import { Layout } from './components/Layout';
import { pageTitle } from './lib/pageTitle';
import { useRoute } from './lib/useRoute';
import { Empty } from './components/ui';
import { Home } from './pages/Home';
import { Players } from './pages/Players';
import { Duos } from './pages/Duos';
import { Compare, Ladder, PlayerMap } from './pages/Lab';
import { GamePage, Games, Matchups, Playoffs } from './pages/Games';
import { Bracket } from './pages/Bracket';
import { PlayerPage } from './pages/PlayerPage';
import { TeamPage } from './pages/TeamPage';
import { TeamStats } from './pages/TeamStats';
import { Hall, RecordBook } from './pages/Records';
import { Milestones } from './pages/Milestones';
import { Streaks } from './pages/Streaks';
import { Legacy } from './pages/Legacy';
import { PlayoffRuns } from './pages/PlayoffRuns';
import { Offseason } from './pages/Offseason';
import { FreeAgents } from './pages/FreeAgents';
import { Awards, Contracts, Leaders, Rosters, Transactions } from './pages/LeaguePages';
import { Newsroom, StoryPage } from './pages/Newsroom';
import { AuthorPage } from './pages/AuthorPage';

// Personal and front-office dashboards are separate entry points. Keep their
// larger interactive components off the initial standings/home load.
const MyPact=lazy(()=>import('./pages/MyPact').then(m=>({default:m.MyPact})));
const TradeMachine=lazy(()=>import('./pages/TradeMachine').then(m=>({default:m.TradeMachine})));
const TrophyCase=lazy(()=>import('./pages/TrophyCase').then(m=>({default:m.TrophyCase})));

function Router() {
  const route = useRoute();
  const { seasons } = useLeague();
  const title = pageTitle(route, seasons);
  useEffect(() => {
    document.title = title;
  }, [title]);
  let page;
  if (route.kind === 'player') page = <PlayerPage key={route.raw} name={route.name} />;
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
      case 'players-map':
        page = <PlayerMap />;
        break;
      case 'players-ladder':
        page = <Ladder />;
        break;
      case 'players-compare':
        page = <Compare />;
        break;
      case 'teams-stats':
        page = <TeamStats />;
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
        page = <RecordBook />;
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
      case 'records-fame':
        page = <Hall mode="fame" />;
        break;
      case 'records-stinkers':
        page = <Hall mode="stink" />;
        break;
      case 'records-ass':
        page = <Hall mode="ass" />;
        break;
      case 'league-awards':
        page = <Awards />;
        break;
      case 'league-leaders':
        page = <Leaders />;
        break;
      case 'league-rosters':
        page = <Rosters />;
        break;
      case 'league-trade':
        page = <TradeMachine />;
        break;
      case 'league-contracts':
        page = <Contracts />;
        break;
      case 'league-offseason':
        page = <Offseason />;
        break;
      case 'league-free-agents':
        page = <FreeAgents />;
        break;
      case 'league-moves':
        page = <Transactions />;
        break;
      case 'league-news':
        page = <Newsroom />;
        break;
      default:
        page = (
          <Empty>
            That page isn’t here. <a className="text-accent" href="#home">Back to home</a>
          </Empty>
        );
    }
  }
  return (
    <Layout>
      <div key={route.raw}><Suspense fallback={<p role="status" className="py-10 text-center text-sm text-muted">Loading page…</p>}>{page}</Suspense></div>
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
