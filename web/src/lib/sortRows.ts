/** Compares two cells for a sortable table. `dir` is 1 for ascending and -1 for descending.
 *  A blank cell goes last either way, so "no attempts" never outranks a real number. Zero and negatives are real numbers. */
export function compareCells(x: number | string | null | undefined, y: number | string | null | undefined, dir: number) {
  const noX = x == null;
  const noY = y == null;
  if (noX || noY) return Number(noX) - Number(noY);
  const cmp = typeof x === 'string' || typeof y === 'string' ? String(x).localeCompare(String(y)) : x - y;
  return cmp * dir;
}
