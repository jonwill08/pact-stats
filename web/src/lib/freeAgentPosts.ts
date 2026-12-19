export const FA_POSITIONS = ['PG', 'SG', 'SF', 'PF', 'C'] as const;
export type FaPosition = (typeof FA_POSITIONS)[number];

export interface FreeAgentPost {
  gamertag: string;
  build: string;
  positions: FaPosition[];
  role: string;
  note: string;
}

const clean = (value: unknown, max: number) => {
  if (typeof value !== 'string' || /[\u0000-\u001f]/.test(value)) return '';
  const text = value.trim();
  if (!text || text.length > max) return '';
  return text;
};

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
    const post = {
      gamertag,
      build: clean(item.build, 60),
      positions,
      role: clean(item.role, 60),
      note: clean(item.note, 280),
    };
    if (post.build || post.role || post.note || post.positions.length) posts.push(post);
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
  return [post.positions.join('/'), post.build, post.role].filter(Boolean).join(' · ');
}

export function draftPost(build: string, positions: string[], role: string, note: string) {
  const picked = FA_POSITIONS.filter((pos) => positions.includes(pos));
  if (picked.length > 3) throw new Error('Choose up to three positions');
  const next = { build: build.trim(), role: role.trim(), note: note.trim(), positions: picked };
  if (next.build.length > 60 || next.role.length > 60) throw new Error('Build and role can be 60 characters');
  if (next.note.length > 280) throw new Error('Note can be 280 characters');
  if (/[\u0000-\u001f]/.test(next.build + next.role + next.note)) throw new Error('Remove line breaks from the post');
  return next;
}
