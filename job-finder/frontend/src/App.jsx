import { useCallback, useEffect, useMemo, useState } from 'react';
import { getJobs, setJobState, startRefresh } from './api.js';
import { companyKey, downloadCsv, hours, match } from './jobs.js';
import Hero from './components/Hero.jsx';
import KeyBox from './components/KeyBox.jsx';
import Filters from './components/Filters.jsx';
import JobCard from './components/JobCard.jsx';
import SourcesTable from './components/SourcesTable.jsx';

const TABS = [['all', 'All jobs'], ['today', 'Last 24 hours'], ['saved', 'Saved'], ['applied', 'Applied']];
const EMPTY = { jobs: [], sources: {}, refreshMinutes: {}, keys: {}, running: false, progress: { done: 0, total: 0 } };
const PAGE = 100;

export default function App() {
  const [data, setData] = useState(EMPTY);
  const [state, setState] = useState('loading');            // loading | ready | offline
  const [tab, setTab] = useState('all');
  const [filters, setFilters] = useState({ q: '', sort: 'new', level: '', role: '', source: '', stack: [] });
  const [openCompanies, setOpenCompanies] = useState(() => new Set());
  const [limit, setLimit] = useState(PAGE);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const d = await getJobs();
      setData(d);
      setState('ready');
      return d;
    } catch {
      setState(s => (s === 'ready' ? 'ready' : 'offline'));
      return null;
    }
  }, []);

  // The backend checks the sources every minute; the page asks it for the list every 15 seconds.
  useEffect(() => {
    load();
    const timer = setInterval(load, 15000);
    return () => clearInterval(timer);
  }, [load]);

  useEffect(() => setLimit(PAGE), [tab, filters]);

  async function refreshNow() {
    setRefreshing(true);
    try {
      await startRefresh();
      const started = Date.now();
      for (;;) {
        await new Promise(r => setTimeout(r, 2000));
        const d = await load();
        if (!d || (!d.running && Date.now() - started > 4000)) break;
      }
    } finally {
      setRefreshing(false);
    }
  }

  async function changeState(job, patch) {
    setData(d => ({ ...d, jobs: d.jobs.map(j => (j.id === job.id ? { ...j, ...patch } : j)) }));
    try { await setJobState(job.id, patch); } catch { load(); }
  }

  const { jobs } = data;
  const counts = useMemo(() => {
    const uniq = list => new Set(list.map(companyKey)).size;
    return {
      all: uniq(jobs.filter(j => !j.applied)),
      today: uniq(jobs.filter(j => hours(j) <= 24)),
      saved: jobs.filter(j => j.saved).length,
      applied: jobs.filter(j => j.applied).length,
      todayJobs: jobs.filter(j => hours(j) <= 24).length,
      companies: uniq(jobs)
    };
  }, [jobs]);

  // One card per company: the first matching job leads, the rest open on demand.
  const groups = useMemo(() => {
    const q = filters.q.toLowerCase();
    const inTab = j => (tab === 'today' ? hours(j) <= 24 : tab === 'saved' ? j.saved : tab === 'applied' ? j.applied : !j.applied);
    let list = jobs.filter(j =>
      inTab(j) &&
      (!filters.level || j.level === filters.level) &&
      (!filters.source || j.source === filters.source) &&
      (!filters.role || (j.role || 'Software') === filters.role) &&
      (!filters.stack.length || j.stack.some(s => filters.stack.includes(s))) &&
      (!q || (j.company + ' ' + j.title + ' ' + j.location + ' ' + j.stack.join(' ')).toLowerCase().includes(q)));
    if (filters.sort === 'match') list = [...list].sort((a, b) => match(b) - match(a));
    const map = new Map();
    for (const j of list) {
      const k = companyKey(j);
      if (map.has(k)) map.get(k).push(j); else map.set(k, [j]);
    }
    return [...map.entries()].map(([key, list]) => ({ key, first: list[0], rest: list.slice(1) }));
  }, [jobs, tab, filters]);

  const sourceNames = useMemo(() => [...new Set(jobs.map(j => j.source))].sort(), [jobs]);
  const toggleCompany = key => setOpenCompanies(prev => {
    const next = new Set(prev);
    if (next.has(key)) next.delete(key); else next.add(key);
    return next;
  });

  const busy = refreshing || data.running;
  const status =
    state === 'offline' ? 'Cannot reach the backend. Is it running?' :
    state === 'loading' ? 'Loading…' :
    busy ? `Refreshing… ${data.running ? `${data.progress.done} of ${data.progress.total} sources done` : ''}` :
    `Checked ${data.lastRun ? new Date(data.lastRun).toLocaleTimeString() : 'not yet'}, checks every minute.` +
      (data.lastAddedAt ? ` Last new job found ${new Date(data.lastAddedAt).toLocaleTimeString()}.` : '');

  return (
    <>
      <header className="top">
        <div className="brand"><i />Remote Senior Jobs</div>
        <div className="tools">
          <button type="button" id="refresh" onClick={refreshNow} disabled={busy}>Refresh now</button>
          <button type="button" className="ticket" onClick={() => downloadCsv(groups.map(g => g.first))}>
            <span>CSV</span><span>Download list</span>
          </button>
        </div>
      </header>

      <Hero total={jobs.length} today={counts.todayJobs} companies={counts.companies} status={status} />

      <main>
        {state === 'ready' && !data.keys.apifyToken && <KeyBox onSaved={load} />}

        <div className="tabs">
          {TABS.map(([id, label]) => (
            <button type="button" key={id} className={tab === id ? 'nav on' : 'nav'} aria-pressed={tab === id} onClick={() => setTab(id)}>
              {label} <b>{counts[id]}</b>
            </button>
          ))}
        </div>

        <Filters filters={filters} onChange={setFilters} sourceNames={sourceNames} />

        <div className="list">
          {groups.slice(0, limit).map(g => (
            <div className="group" key={g.key}>
              <JobCard job={g.first} more={g.rest.length} open={openCompanies.has(g.key)} onToggleCompany={() => toggleCompany(g.key)} onState={changeState} />
              {openCompanies.has(g.key) && g.rest.map(j => <JobCard key={j.id} job={j} sub onState={changeState} />)}
            </div>
          ))}
        </div>

        {groups.length > limit && (
          <button type="button" className="band" onClick={() => setLimit(n => n + PAGE)}>
            <span>Show more companies</span><span>{groups.length - limit} left</span>
          </button>
        )}

        {groups.length === 0 && (
          <div className="empty">
            {state === 'offline' ? 'The backend is not answering. Start it with start.bat.' : state === 'loading' ? 'Loading jobs…' : 'No jobs here yet.'}
          </div>
        )}

        <SourcesTable sources={data.sources} refreshMinutes={data.refreshMinutes} />
      </main>

      <footer>Listings belong to the companies that posted them. Apply on the original page.</footer>
    </>
  );
}
