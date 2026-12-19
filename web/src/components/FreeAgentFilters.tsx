import { FA_AVAILABILITY, FA_POSITIONS, type FaFilters } from '../lib/freeAgentPosts';

const field = 'min-w-0 rounded-lg border border-line bg-panel px-3 py-2 text-sm';
const btn = 'hit rounded-lg border border-line bg-panel px-3 py-2 text-sm font-bold hover:text-accent';

export function FreeAgentFilters({
  filters,
  onChange,
  search,
  onSearch,
}: {
  filters: FaFilters;
  onChange: (next: FaFilters) => void;
  search?: string;
  onSearch?: (value: string) => void;
}) {
  return (
    <div className="my-4 flex flex-wrap items-end gap-2">
      {onSearch && (
        <label className="min-w-0 flex-[1_1_12rem] text-xs font-semibold text-muted">Search
          <input aria-label="Search free agents" placeholder="Search gamertag…" className={`${field} mt-1 w-full font-normal text-fg`} value={search} onChange={(e) => onSearch(e.target.value)} />
        </label>
      )}
      <label className="text-xs font-semibold text-muted">Position
        <select aria-label="Filter by position" className={`${btn} mt-1 block`} value={filters.position} onChange={(e) => onChange({ ...filters, position: e.target.value as FaFilters['position'] })}>
          <option value="">Any position</option>
          {FA_POSITIONS.map((pos) => <option key={pos} value={pos}>{pos}</option>)}
        </select>
      </label>
      <label className="min-w-[9rem] flex-[1_1_9rem] text-xs font-semibold text-muted">Build
        <input aria-label="Filter by build" className={`${field} mt-1 w-full font-normal text-fg`} value={filters.build} onChange={(e) => onChange({ ...filters, build: e.target.value })} placeholder="Shot creator…" />
      </label>
      <label className="min-w-[9rem] flex-[1_1_9rem] text-xs font-semibold text-muted">Preferred role
        <input aria-label="Filter by preferred role" className={`${field} mt-1 w-full font-normal text-fg`} value={filters.role} onChange={(e) => onChange({ ...filters, role: e.target.value })} placeholder="Starter…" />
      </label>
      <label className="text-xs font-semibold text-muted">Availability
        <select aria-label="Filter by availability" className={`${btn} mt-1 block`} value={filters.availability} onChange={(e) => onChange({ ...filters, availability: e.target.value as FaFilters['availability'] })}>
          <option value="">Any availability</option>
          {FA_AVAILABILITY.map((row) => <option key={row.id} value={row.id}>{row.label}</option>)}
        </select>
      </label>
      <button type="button" aria-pressed={filters.postedOnly} className={btn + (filters.postedOnly ? ' text-accent' : '')} onClick={() => onChange({ ...filters, postedOnly: !filters.postedOnly })}>
        {filters.postedOnly ? 'Posted only' : 'All listed'}
      </button>
    </div>
  );
}
