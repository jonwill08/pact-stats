import { parseRoute, type Route } from './hash.ts';

/** Two routes with the same key are the same page (a filter, tab or season change), so the reader keeps their place. */
export function pageKey(route: Route): string {
  switch (route.kind) {
    case 'player':
    case 'trophies':
      return `${route.kind}:${route.name}`;
    case 'team':
      return `team:${route.team}`;
    case 'game':
      return `game:${route.season}:${route.key}`;
    case 'story':
    case 'author':
      return `${route.kind}:${route.id}`;
    default:
      return `view:${route.view}`;
  }
}

export type ScrollMove = 'restore' | 'top' | 'stay';

/** Back and forward return to the saved spot. A new page starts at the top. */
export function scrollMove(visited: boolean, from: string, to: string): ScrollMove {
  if (visited) return 'restore';
  return from === to ? 'stay' : 'top';
}

const STORE = 'pact.scroll.v1';
const KEEP = 60;
const RESTORE_MS = 2000;

/**
 * The site routes by hash, so the browser never resets the scroll position by itself.
 * Call once before React renders: this listener must run ahead of the router's, which
 * can shrink the page and would otherwise overwrite the spot being saved.
 */
export function installScrollMemory() {
  history.scrollRestoration = 'manual';
  let spots: Record<string, number> = {};
  try {
    spots = JSON.parse(sessionStorage.getItem(STORE) || '{}') || {};
  } catch {
    /* Storage blocked or damaged: positions last for this page load only. */
  }

  const entry = () => (history.state as { pactScroll?: string } | null)?.pactScroll;
  const tag = () => {
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    history.replaceState({ ...(history.state as object | null), pactScroll: id }, '');
    return id;
  };

  let page = pageKey(parseRoute(location.hash));
  let restoring = 0;
  const visited = entry();
  let id = visited ?? tag();
  if (visited) restore(spots[visited] ?? 0);

  function cancel() {
    cancelAnimationFrame(restoring);
    restoring = 0;
  }

  /** Data and lazy pages can arrive after navigation, so wait until the page is tall enough. */
  function restore(y: number) {
    cancel();
    const until = performance.now() + RESTORE_MS;
    const step = () => {
      window.scrollTo(0, y);
      restoring = Math.abs(window.scrollY - y) > 1 && performance.now() < until ? requestAnimationFrame(step) : 0;
    };
    restoring = requestAnimationFrame(step);
  }

  window.addEventListener('scroll', () => { if (!restoring) spots[id] = window.scrollY; }, { passive: true });
  for (const type of ['wheel', 'touchstart', 'keydown', 'mousedown']) window.addEventListener(type, cancel, { passive: true });

  window.addEventListener('hashchange', () => {
    const next = pageKey(parseRoute(location.hash));
    const known = entry();
    const move = scrollMove(!!known, page, next);
    const y = window.scrollY;
    cancel();
    page = next;
    id = known ?? tag();
    if (move === 'restore') restore(spots[id] ?? 0);
    else if (move === 'top') {
      window.scrollTo(0, 0);
      spots[id] = 0;
    } else spots[id] = y;
  });

  window.addEventListener('pagehide', () => {
    try {
      sessionStorage.setItem(STORE, JSON.stringify(Object.fromEntries(Object.entries(spots).slice(-KEEP))));
    } catch {
      /* Not worth interrupting the reader. */
    }
  });
}
