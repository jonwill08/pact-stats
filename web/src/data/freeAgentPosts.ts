import { useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { draftPost, parseFreeAgentPosts, type FreeAgentPost } from '../lib/freeAgentPosts';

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

export async function loadFreeAgentPosts(signal?: AbortSignal): Promise<FreeAgentPost[]> {
  const ready = config();
  if (!ready) return [];
  const res = await fetch(`${ready.origin}/rest/v1/rpc/player_posts`, {
    method: 'POST',
    signal,
    cache: 'no-store',
    credentials: 'omit',
    headers: { apikey: ready.key, Authorization: `Bearer ${ready.key}`, 'Content-Type': 'application/json' },
    body: '{}',
  });
  if (!res.ok) throw new Error('Free agent posts unavailable');
  return parseFreeAgentPosts(await res.json());
}

let clientPromise: Promise<SupabaseClient> | undefined;
function getClient() {
  const ready = config();
  if (!ready) return Promise.reject(new Error('Auth configuration unavailable'));
  if (!clientPromise) clientPromise = import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(ready.origin, ready.key, { auth: { flowType: 'pkce', detectSessionInUrl: true, autoRefreshToken: true, persistSession: true } }));
  return clientPromise;
}

export async function loadVisiblePlayerPosts(): Promise<FreeAgentPost[]> {
  const client = await getClient();
  const { data, error } = await client.rpc('visible_player_posts');
  if (error) throw new Error(error.message || 'Could not load builds');
  return parseFreeAgentPosts(data);
}

export async function saveFreeAgentPost(build: string, positions: string[], role: string, note: string, availability = '') {
  const draft = draftPost(build, positions, role, note, availability);
  const client = await getClient();
  const { data, error } = await client.rpc('save_player_post', {
    p_build: draft.build,
    p_positions: draft.positions,
    p_role: draft.role,
    p_note: draft.note,
  });
  if (error) throw new Error(error.message || 'Could not save the post');
  return parseFreeAgentPosts(data);
}

export function useFreeAgentPosts() {
  const [posts, setPosts] = useState<FreeAgentPost[]>([]);
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    loadFreeAgentPosts(controller.signal).then((next) => {
      setPosts(next);
      setError('');
    }).catch(() => {
      if (!controller.signal.aborted) setError('Free agent posts could not be loaded.');
    });
    return () => controller.abort();
  }, [tick]);
  return { posts, error, reload: () => setTick((n) => n + 1) };
}
