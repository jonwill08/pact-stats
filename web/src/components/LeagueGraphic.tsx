import { useState } from 'react';
import type { GraphicRef } from '../lib/graphics';

export function LeagueGraphic({ graphic, className }: { graphic: GraphicRef | null | undefined; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (!graphic || failed) return null;
  const src = import.meta.env.BASE_URL + graphic.src.replace(/^\.\//, '');
  return (
    <img
      src={src}
      alt={graphic.alt}
      loading="lazy"
      decoding="async"
      className={className ?? 'mt-4 w-full max-w-full rounded-lg border border-line object-contain'}
      onError={() => setFailed(true)}
    />
  );
}
