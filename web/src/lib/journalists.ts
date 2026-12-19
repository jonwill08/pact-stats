export type JournalistDesk = 'insider' | 'analyst' | 'hater' | 'historian' | 'reporter';

export interface Journalist {
  id: string;
  name: string;
  desk: JournalistDesk;
  column: string;
  title: string;
  bio: string;
  avatar: string;
}

export const JOURNALISTS: Journalist[] = [
  {
    id: 'reed-callaway',
    name: 'Reed Callaway',
    desk: 'insider',
    column: 'The Wire',
    title: 'Insider',
    bio: 'Reed Callaway covers posted signings, trades, and roster sheets. If it is not on a verified log, it is not in The Wire.',
    avatar: 'reed-callaway',
  },
  {
    id: 'sable-quinton',
    name: 'Sable Quinton',
    desk: 'analyst',
    column: 'The Tape',
    title: 'Analyst',
    bio: 'Sable Quinton writes from calculated box-score numbers. Every claim carries a sample size, and unofficial stats stay off the page.',
    avatar: 'sable-quinton',
  },
  {
    id: 'dax-bramble',
    name: 'Dax Bramble',
    desk: 'hater',
    column: 'The Bleachers',
    title: 'Hater',
    bio: 'Dax Bramble is basketball trash talk only: play, records, and posted moves. Real life stays out of The Bleachers.',
    avatar: 'dax-bramble',
  },
  {
    id: 'ione-march',
    name: 'Ione March',
    desk: 'historian',
    column: 'The Archive',
    title: 'Historian',
    bio: 'Ione March keeps the ledger: championships, records, and career context drawn only from seasons that already have results.',
    avatar: 'ione-march',
  },
  {
    id: 'tess-harlan',
    name: 'Tess Harlan',
    desk: 'reporter',
    column: 'The Desk',
    title: 'Reporter',
    bio: 'Tess Harlan files recaps and title stories from verified box scores. If a game is not logged, Tess waits.',
    avatar: 'tess-harlan',
  },
];

export const JOURNALIST_BY_ID = Object.fromEntries(JOURNALISTS.map((j) => [j.id, j])) as Record<string, Journalist>;

export const DESK_COLOR: Record<JournalistDesk, string> = {
  insider: '#0d5a94',
  analyst: '#157a42',
  hater: '#c4271d',
  historian: '#7a5c1e',
  reporter: '#002048',
};
