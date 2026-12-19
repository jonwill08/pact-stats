import { useEffect, useState } from 'react';
import { parseEditorialList, type EditorialArticle } from '../lib/editorial.ts';
import samples from './editorialSamples.json';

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

function previewSamples() {
  if (import.meta.env.VITE_EDITORIAL_PREVIEW !== '1') return [];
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
    const rows = parseEditorialList(await res.json()).filter((row) => row.status === 'published');
    return rows.length ? rows : previewSamples();
  } catch {
    return previewSamples();
  }
}

export function usePublishedEditorial() {
  const [articles, setArticles] = useState<EditorialArticle[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    loadPublishedEditorial(controller.signal).then(setArticles).catch(() => {
      if (!controller.signal.aborted) setArticles(previewSamples());
    });
    return () => controller.abort();
  }, []);
  return articles;
}
