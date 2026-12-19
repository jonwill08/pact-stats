import { useEffect, useState } from 'react';
import type { GraphicRef } from '../lib/graphics';

let manifest: Promise<Set<string>> | undefined;
function available() {
  return manifest ??= fetch(import.meta.env.BASE_URL+'graphics/index.json')
    .then(r => r.ok ? r.json() : {items:[]})
    .then(d => new Set<string>((d.items || []).map((x: {preview:string}) => x.preview)))
    .catch(() => new Set<string>());
}
export function LeagueGraphic({ graphic, className }: { graphic: GraphicRef | null | undefined; className?: string }) {
  const [paths,setPaths] = useState<Set<string>>();
  const [failed,setFailed] = useState('');
  useEffect(() => { let active = true; available().then(p => {if(active) setPaths(p)}); return () => {active=false}; }, []);
  if (!graphic || failed === graphic.src || !paths?.has(graphic.src)) return null;
  const src = import.meta.env.BASE_URL + graphic.src;
  return <img key={src} src={src} alt={graphic.alt} loading="lazy" decoding="async"
    className={className ?? 'mt-4 w-full max-w-full rounded-lg border border-line object-contain'}
    onError={() => setFailed(graphic.src)} />;
}
