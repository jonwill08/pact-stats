export const FA_POSITIONS = ['PG', 'SG', 'SF', 'PF', 'C'] as const;
export type FaPosition = (typeof FA_POSITIONS)[number];

export const FA_AVAILABILITY = [
  { id: 'open', label: 'Open' },
  { id: 'weeknights', label: 'Weeknights' },
  { id: 'weekends', label: 'Weekends' },
  { id: 'limited', label: 'Limited' },
] as const;
export type FaAvailability = (typeof FA_AVAILABILITY)[number]['id'];

export interface FreeAgentPost {
  gamertag: string;
  build: string;
  positions: FaPosition[];
  role: string;
  note: string;
  availability: FaAvailability | '';
}

export interface FaFilters {
  position: FaPosition | '';
  build: string;
  role: string;
  availability: FaAvailability | '';
  postedOnly: boolean;
}

export const EMPTY_FA_FILTERS: FaFilters = { position: '', build: '', role: '', availability: '', postedOnly: false };

const AVAIL_RE = /^\[PACT availability:(open|weeknights|weekends|limited)\](?: |$)/;

const clean = (value: unknown, max: number) => {
  if (typeof value !== 'string' || /[\u0000-\u001f]/.test(value)) return '';
  const text = value.trim();
  if (!text || text.length > max) return '';
  return text;
};

export function parseAvailability(note: string): FaAvailability | '' {
  const match = AVAIL_RE.exec(note.trim());
  if (!match) return '';
  const id = match[1].toLowerCase() as FaAvailability;
  return FA_AVAILABILITY.some((row) => row.id === id) ? id : '';
}

export function availabilityLabel(id: FaAvailability | '') {
  return FA_AVAILABILITY.find((row) => row.id === id)?.label || '';
}

export function stripAvailability(note: string) {
  return note.trim().replace(AVAIL_RE, '').trim();
}

export function composeNote(availability: string, note: string) {
  const rest = note.trim();
  const tag = FA_AVAILABILITY.find((row) => row.id === availability);
  if (!tag) return rest;
  const prefix = `[PACT availability:${tag.id}]`;
  return rest ? `${prefix} ${rest}` : prefix;
}

export function parseFreeAgentPosts(value: unknown): FreeAgentPost[] {
  if (!Array.isArray(value)) return [];
  const posts: FreeAgentPost[] = [];
  for (const row of value) {
    if (!row || typeof row !== 'object') continue;
    const item = row as Record<string, unknown>;
    const gamertag = clean(item.gamertag, 50);
    if (!gamertag) continue;
    const positions = Array.isArray(item.positions)
      ? FA_POSITIONS.filter((pos) => (item.positions as unknown[]).includes(pos))
      : [];
    const note = clean(item.note, 280);
    const availability = (FA_AVAILABILITY.some((row) => row.id === item.availability)
      ? item.availability as FaAvailability
      : parseAvailability(note));
    const post: FreeAgentPost = {
      gamertag,
      build: clean(item.build, 60),
      positions,
      role: clean(item.role, 60),
      note,
      availability,
    };
    if (post.build || post.role || post.note || post.positions.length || post.availability) posts.push(post);
  }
  return posts;
}

export function postFor(posts: FreeAgentPost[], gamertag: string | null | undefined) {
  if (!gamertag) return null;
  const key = gamertag.toLowerCase();
  return posts.find((post) => post.gamertag.toLowerCase() === key) ?? null;
}

export function postLine(post: FreeAgentPost | null) {
  if (!post) return '';
  return [
    post.positions.join('/'),
    post.build,
    post.role,
    availabilityLabel(post.availability),
  ].filter(Boolean).join(' · ');
}

export function displayNote(post: FreeAgentPost | null) {
  if (!post) return '';
  return stripAvailability(post.note);
}

export function draftPost(build: string, positions: string[], role: string, note: string, availability = '') {
  const picked = FA_POSITIONS.filter((pos) => positions.includes(pos));
  if (picked.length > 3) throw new Error('Choose up to three positions');
  if (availability && !FA_AVAILABILITY.some((row) => row.id === availability)) throw new Error('Choose a listed availability');
  if (AVAIL_RE.test(note.trim())) throw new Error('Use the availability selector rather than a reserved note prefix');
  const composed = composeNote(availability, note.trim());
  const next = { build: build.trim(), role: role.trim(), note: composed, positions: picked, availability: (availability || parseAvailability(composed)) as FaAvailability | '' };
  if (next.build.length > 60 || next.role.length > 60) throw new Error('Build and role can be 60 characters');
  if (next.note.length > 280) throw new Error('Note can be 280 characters');
  if (/[\u0000-\u001f]/.test(next.build + next.role + next.note)) throw new Error('Remove line breaks from the post');
  return next;
}

function hay(value: string) {
  return value.toLowerCase();
}

export function postMatches(post: FreeAgentPost | null, filters: FaFilters) {
  if (filters.postedOnly && !post) return false;
  if (filters.position && !post?.positions.includes(filters.position)) return false;
  if (filters.build.trim() && !hay(post?.build || '').includes(hay(filters.build.trim()))) return false;
  if (filters.role.trim() && !hay(post?.role || '').includes(hay(filters.role.trim()))) return false;
  if (filters.availability && post?.availability !== filters.availability) return false;
  return true;
}

