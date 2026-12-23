import { STACKS } from '../jobs.js';

const LEVELS = ['Senior', 'Staff', 'Principal', 'Lead', 'Mid-Senior'];

export default function Filters({ filters, onChange, sourceNames }) {
  const set = patch => onChange({ ...filters, ...patch });
  const toggleStack = s =>
    set({ stack: filters.stack.includes(s) ? filters.stack.filter(x => x !== s) : [...filters.stack, s] });

  return (
    <div className="filters">
      <div className="bar">
        <input type="search" value={filters.q} onChange={e => set({ q: e.target.value })} placeholder="Search company, position, skill" aria-label="Search" />
        <select value={filters.sort} onChange={e => set({ sort: e.target.value })} aria-label="Sort">
          <option value="new">Newest first</option>
          <option value="match">Best match</option>
        </select>
        <select value={filters.level} onChange={e => set({ level: e.target.value })} aria-label="Level">
          <option value="">All levels</option>
          {LEVELS.map(l => <option key={l}>{l}</option>)}
        </select>
        <select value={filters.role} onChange={e => set({ role: e.target.value })} aria-label="Role">
          <option value="">All roles</option>
          <option value="Software">Software only</option>
          <option>AI / ML</option>
          <option>Data</option>
          <option>DevOps</option>
        </select>
        <select value={filters.source} onChange={e => set({ source: e.target.value })} aria-label="Source">
          <option value="">All sources</option>
          {sourceNames.map(n => <option key={n}>{n}</option>)}
        </select>
      </div>
      <div className="bar">
        {STACKS.map(s => (
          <button type="button" key={s} className={filters.stack.includes(s) ? 'chip on' : 'chip'} aria-pressed={filters.stack.includes(s)} onClick={() => toggleStack(s)}>
            {s}
          </button>
        ))}
      </div>
    </div>
  );
}
