/**
 * Imported moves carry one display label, "Team Vee Re-signed Sam_iwnl1". Moves approved in PactBot carry a
 * sentence instead ("Cut extends CashoutAC, 1 yr") and a database kind such as contract_change.
 */
const IMPORTED = /^(Re-signed|Un-retired|Signed|Waived|Released|Trade|Cut|Retired|Returned|Ownership|Ruling|Option|Extension|Announced)(?: |$)/;

export function importedMove(display: string | null, team: string): { type: string; who: string[] } | null {
  const text = (display ?? '').trim();
  const tail = text.startsWith(team + ' ') ? text.slice(team.length + 1) : '';
  const verb = IMPORTED.exec(tail);
  if (!verb) return null;
  return { type: verb[1], who: tail.slice(verb[0].length).split(',').map((n) => n.trim()).filter(Boolean) };
}

const KIND: Record<string, string> = { sign: 'Signed', release: 'Released', contract_change: 'Contract' };

/** Words for a database kind, so a page never shows a raw value like CONTRACT_CHANGE. */
export function kindLabel(kind: string) {
  const words = KIND[kind] ?? kind.replaceAll('_', ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}
