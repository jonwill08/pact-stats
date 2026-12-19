import { useEffect, useState } from 'react';
import { parseEditorialList, type EditorialArticle } from '../lib/editorial.ts';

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

async function previewSamples() {
  if (!import.meta.env.DEV || import.meta.env.VITE_EDITORIAL_PREVIEW !== '1') return [];
  const samples = (await import('./editorialSamples.json')).default;
  return parseEditorialList(samples).map((row) => ({
    ...row,
    status: 'published' as const,
    publishedAt: row.publishedAt || 'Dec 17 · 11:59 PM',
    published_at: row.published_at || '2026-12-17T23:59:00-05:00',
  }));
}

export async function loadPublishedEditorial(signal?: AbortSignal): Promise<EditorialArticle[]> {
  const ready = config();
  if (!ready) return previewSamples();
  try {
    const res = await fetch(`${ready.origin}/rest/v1/rpc/published_editorial_articles`, {
      method: 'POST',
      signal,
      cache: 'no-store',
      credentials: 'omit',
      headers: { apikey: ready.key, Authorization: `Bearer ${ready.key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_season: null }),
    });
    if (!res.ok) return previewSamples();
    const rows = parseEditorialList(await res.json()).filter((row) => row.status === 'published' && !!row.published_at);
    return rows.length ? rows : previewSamples();
  } catch {
    return previewSamples();
  }
}

export function usePublishedEditorialState() {
  const [articles, setArticles] = useState<EditorialArticle[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    let running = false;
    async function refresh() {
      if (running || controller.signal.aborted) return;
      running = true;
      try {
        const rows = await loadPublishedEditorial(controller.signal);
        if (!controller.signal.aborted) setArticles(rows);
      } finally {
        running = false;
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    const wake = () => { if (!document.hidden) void refresh(); };
    void refresh();
    const timer = window.setInterval(wake, 30000);
    window.addEventListener('focus', wake);
    window.addEventListener('pact-editorial-updated', wake);
    document.addEventListener('visibilitychange', wake);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener('focus', wake);
      window.removeEventListener('pact-editorial-updated', wake);
      document.removeEventListener('visibilitychange', wake);
    };
  }, []);
  return { articles, loading };
}

export function usePublishedEditorial() {
  return usePublishedEditorialState().articles;
}
