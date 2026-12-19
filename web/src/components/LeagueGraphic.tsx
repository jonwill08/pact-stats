import { useEffect, useState } from 'react';
import type { GraphicRef } from '../lib/graphics';

let manifest: Promise<Set<string>> | undefined;
function available() {
  return manifest ??= fetch(import.meta.env.BASE_URL + 'graphics/index.json')
    .then(r => r.ok ? r.json() : { items: [] })
    .then(d => new Set<string>((d.items || []).map((x: { preview: string }) => x.preview)))
    .catch(() => new Set<string>());
}

/** Export-only artwork. The native web content is never duplicated in an image. */
export function GraphicDownload({ graphic, className = '' }: { graphic: GraphicRef | null | undefined; className?: string }) {
  const [paths, setPaths] = useState<Set<string>>();
  useEffect(() => {
    if (!graphic) return;
    let active = true;
    available().then(p => { if (active) setPaths(p); });
    return () => { active = false; };
  }, [graphic?.src]);
  if (!graphic || !paths?.has(graphic.src)) return null;
  return (
    <a
      href={import.meta.env.BASE_URL + graphic.src + "?v=2"}
      download={graphic.src.split('/').pop()}
      aria-label={'Download graphic: ' + graphic.alt}
      className={'hit inline-flex shrink-0 items-center gap-1.5 rounded-md border border-line bg-panel px-2.5 py-1.5 text-xs font-semibold text-muted hover:border-accent hover:text-accent ' + className}
    >
      <span aria-hidden="true">↓</span> Download graphic
    </a>
  );
}
