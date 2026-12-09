import { useSyncExternalStore } from 'react';
import { parseRoute } from './hash';

function subscribe(cb: () => void) {
  window.addEventListener('hashchange', cb);
  return () => window.removeEventListener('hashchange', cb);
}

export function useRoute() {
  const hash = useSyncExternalStore(subscribe, () => location.hash, () => '#home');
  return parseRoute(hash);
}
