export function cx(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(' ');
}

export function shortTeam(team: string) {
  return team.replace(/^Team /, '');
}

export function fmt(v: number | null | undefined, digits = 1) {
  if (v == null || Number.isNaN(v)) return '–';
  return v.toFixed(digits);
}

export function signed(v: number | null | undefined, digits = 1) {
  if (v == null || Number.isNaN(v)) return '–';
  const n = v.toFixed(digits);
  return v > 0 ? `+${n}` : n;
}

export function ord(n: number) {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

/** "made/attempted". "?" attempts fall back to makes, matching the site's box-score parser. */
export function shot(s: string | undefined): [number, number | null] {
  const [a, b] = String(s ?? '0/0').split('/');
  return [+a || 0, b === '?' || b === undefined ? null : +b];
}

export function gameScore(p: { pts: number; reb: number; ast: number; stl: number; blk: number; to: number; fg: string; ft: string }) {
  const [fm, fa0] = shot(p.fg);
  const [ftm, f0] = shot(p.ft);
  const fa = fa0 || 0;
  const fta = f0 === null ? ftm : f0;
  return p.pts + 0.4 * fm - 0.7 * fa - 0.4 * (fta - ftm) + 0.5 * p.reb + p.stl + 0.7 * p.ast + 0.7 * p.blk - p.to;
}

const GRADE: Record<string, number> = {
  'A+': 12, A: 11, 'A-': 10, 'B+': 9, B: 8, 'B-': 7, 'C+': 6, C: 5, 'C-': 4, 'D+': 3, D: 2, 'D-': 1, F: 0,
};

export function gradeValue(g: string) {
  return GRADE[g] ?? -1;
}

export function per36(v: number, on: boolean) {
  return on ? v * 1.8 : v;
}
