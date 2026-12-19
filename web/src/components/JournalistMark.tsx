import { DESK_COLOR, JOURNALIST_BY_ID, type JournalistDesk } from '../lib/journalists';
import { cx } from '../lib/format';

export function JournalistMark({ id, desk, className }: { id?: string; desk?: JournalistDesk; className?: string }) {
  const j = id ? JOURNALIST_BY_ID[id] : undefined;
  const tone = (desk || j?.desk || 'reporter') as JournalistDesk;
  const color = DESK_COLOR[tone];
  const letters = (j?.name || 'PN').split(' ').map((w) => w[0]).join('').slice(0, 2);
  return (
    <span className={cx('inline-flex items-center justify-center rounded-full font-display text-[10px] font-extrabold text-white', className)} style={{ background: color }} aria-hidden={!j} title={j?.name}>
      {letters}
    </span>
  );
}
