import type { SupabaseClient } from '@supabase/supabase-js';
import { parseEditorialArticle, parseEditorialList, type EditorialArticle } from '../lib/editorial';

function config() {
  const origin = import.meta.env.VITE_PACT_SUPABASE_URL || '';
  const key = String(import.meta.env.VITE_PACT_PUBLISHABLE_KEY || '');
  try {
    const url = new URL(origin);
    if (url.protocol !== 'https:' || url.pathname !== '/' || !key.startsWith('sb_publishable_')) return null;
    return { origin: url.origin, key };
  } catch {
    return null;
  }
}

let clientPromise: Promise<SupabaseClient> | undefined;
function getClient() {
  const ready = config();
  if (!ready) return Promise.reject(new Error('Auth configuration unavailable'));
  if (!clientPromise) clientPromise = import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(ready.origin, ready.key, { auth: { flowType: 'pkce', detectSessionInUrl: true, autoRefreshToken: true, persistSession: true } }));
  return clientPromise;
}

export async function loadEditorialQueue(): Promise<EditorialArticle[]> {
  const client = await getClient();
  const { data, error } = await client.rpc('editorial_admin_queue');
  if (error) throw new Error(error.message || 'Could not load the editorial queue');
  return parseEditorialList(data);
}

export async function setEditorialStatus(slug: string, status: 'review' | 'published' | 'retracted'): Promise<EditorialArticle> {
  const client = await getClient();
  const { data, error } = await client.rpc('editorial_set_status', { p_slug: slug, p_status: status });
  if (error) throw new Error(error.message || 'Could not update the article');
  const row = parseEditorialArticle(data);
  if (!row) throw new Error('Could not update the article');
  return row;
}

export async function requestGenerate(angle: string, desk: string, payload: Record<string, unknown>) {
  const origin = String(import.meta.env.VITE_PACT_BOT_URL || '').replace(/\/$/, '');
  if (!origin) throw new Error('Generation is available from Discord (/editorial-generate) until the bot URL is set.');
  const client = await getClient();
  const { data: session } = await client.auth.getSession();
  const token = session.session?.access_token;
  if (!token) throw new Error('Sign in to generate');
  const res = await fetch(`${origin}/editorial/generate`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ angle, desk, ...payload }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body?.ok) throw new Error(body?.error || 'Generation failed');
  return body;
}
