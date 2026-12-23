import { useEffect, useState } from 'react';
import { feedAfter, parseEditorialList, type EditorialArticle, type EditorialFeed } from '../lib/editorial.ts';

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

/** The preview samples stand in for a failed load in development. On the real site a failure is `null`, never an empty list. */
async function samplesOrFailed() {
  const samples = await previewSamples();
  return samples.length ? samples : null;
}

export async function loadPublishedEditorial(signal?: AbortSignal): Promise<EditorialArticle[] | null> {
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
    if (!res.ok) return samplesOrFailed();
    const list: unknown = await res.json();
    if (!Array.isArray(list)) return samplesOrFailed();
    const rows = parseEditorialList(list).filter((row) => row.status === 'published' && !!row.published_at);
    return rows.length ? rows : previewSamples();
  } catch {
    return samplesOrFailed();
  }
}

/** Shared by every page, so moving around the site during an outage keeps the columns too. */
let lastFeed: EditorialFeed = { articles: [], loading: true, failed: false };

export function usePublishedEditorialState() {
  const [feed, setFeed] = useState<EditorialFeed>(lastFeed);
  useEffect(() => {
    const controller = new AbortController();
    let running = false;
    async function refresh() {
      if (running || controller.signal.aborted) return;
      running = true;
      try {
        const rows = await loadPublishedEditorial(controller.signal);
        if (!controller.signal.aborted) {
          lastFeed = feedAfter(lastFeed, rows);
          setFeed(lastFeed);
        }
      } finally {
        running = false;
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
  return feed;
}

export function usePublishedEditorial() {
  return usePublishedEditorialState().articles;
}
