import { parseEditorialArticle, parseEditorialList, type EditorialArticle } from '../lib/editorial';

import { getMyPactClient } from "./MyPactAuth";

export async function loadEditorialQueue(): Promise<EditorialArticle[]> {
  const client = await getMyPactClient();
  const { data, error } = await client.rpc('editorial_admin_queue');
  if (error) throw new Error(error.message || 'Could not load the editorial queue');
  return parseEditorialList(data);
}

export async function setEditorialStatus(slug: string, status: 'review' | 'published' | 'retracted'): Promise<EditorialArticle> {
  const client = await getMyPactClient();
  const { data, error } = await client.rpc('editorial_set_status', { p_slug: slug, p_status: status });
  if (error) throw new Error(error.message || 'Could not update the article');
  const row = parseEditorialArticle(data);
  if (!row) throw new Error('Could not update the article');
  return row;
}

function botOrigin(): string | null {
  try {
    const url = new URL(String(import.meta.env.VITE_PACT_BOT_URL || ''));
    return url.protocol === 'https:' && url.pathname === '/' && !url.search && !url.hash && !url.username && !url.password ? url.origin : null;
  } catch { return null; }
}

export const canGenerateEditorial = () => botOrigin() !== null;

export async function requestGenerate(angle: string, desk: string) {
  const origin = botOrigin();
  if (!origin) throw new Error('Generate in Discord using /editorial-generate.');
  const client = await getMyPactClient();
  const { data: session } = await client.auth.getSession();
  const token = session.session?.access_token;
  if (!token) throw new Error('Sign in to generate');
  const res = await fetch(`${origin}/editorial/generate`, {
    method: 'POST',
    redirect: 'error',
    credentials: 'omit',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ angle, desk }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body?.ok) throw new Error(body?.error || 'Generation failed');
  return body;
}
