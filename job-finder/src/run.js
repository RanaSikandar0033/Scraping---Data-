// Fetches all sources, filters, merges with what we already have, writes data/jobs.json and the CSV files.
// Run directly for a one-off refresh:  node src/run.js

const fs = require('fs');
const path = require('path');
const sources = require('./sources');
const { evaluate } = require('./filter');

const ROOT = path.join(__dirname, '..');
const DATA = path.join(ROOT, 'data', 'jobs.json');
const OUT = path.join(ROOT, 'output');

const loadConfig = () => JSON.parse(fs.readFileSync(path.join(ROOT, 'config.json'), 'utf8'));

function loadStore() {
  try { return JSON.parse(fs.readFileSync(DATA, 'utf8')); }
  catch { return { lastRun: null, sources: {}, jobs: {} }; }
}

const csvCell = v => /[",\n]/.test(v = String(v ?? '')) ? '"' + v.replace(/"/g, '""') + '"' : v;

function toCsv(jobs) {
  const head = ['Company Name', 'Position', 'Job Description URL', 'Location', 'Tech Stack', 'Level', 'Source', 'Posted Date'];
  const rows = jobs.map(j => [j.company, j.title, j.url, j.location, j.stack.join(' / '), j.level, j.source, j.postedAt.slice(0, 10)]);
  return '\ufeff' + [head, ...rows].map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

const sorted = store => Object.values(store.jobs).sort((a, b) => b.postedAt.localeCompare(a.postedAt));

let running = null;
let progress = { done: 0, total: 0 };

// force = true runs every source; otherwise only the ones whose interval (config.refreshMinutes) has passed.
async function refresh(log = console.log, force = true) {
  if (running) return running;
  running = (async () => {
    const cfg = loadConfig();
    const store = loadStore();
    const now = new Date().toISOString();
    const status = { ...store.sources };
    const runs = store.sourceRuns || (store.sourceRuns = {});
    const every = cfg.refreshMinutes || {};
    const due = Object.entries(sources).filter(([name]) =>
      force || !runs[name] || (status[name] && status[name].state === 'off') || Date.now() - new Date(runs[name]).getTime() >= (every[name] || 60) * 60000 - 5000);
    if (!due.length) return { total: Object.keys(store.jobs).length, added: 0 };
    const seen = new Set(Object.values(store.jobs).map(j => (j.company + '|' + j.title).toLowerCase()));
    let added = 0;
    // How far back the newest-first feeds are walked: to the previous run, at most 36h.
    const ctx = { since: Math.max(Date.now() - 36 * 36e5, store.lastFeedRun ? new Date(store.lastFeedRun).getTime() - 10 * 60000 : 0) };

    const save = () => {
        fs.mkdirSync(path.dirname(DATA), { recursive: true });
      fs.writeFileSync(DATA, JSON.stringify(store));
    };
    progress = { done: 0, total: due.length };

    await Promise.all(due.map(async ([name, fn]) => {
      runs[name] = now;
      try {
        let res = await fn(cfg, ctx);
        if (res === null) { status[name] = { state: 'off', at: now, note: 'API key not set in config.json' }; progress.done++; delete runs[name]; return; }   // retried every minute until a key is set
        const errors = Array.isArray(res) ? [] : res.errors;
        const raw = Array.isArray(res) ? res : res.out;
        let matched = 0;
        for (const r of raw) {
          if (!r.title || !r.url || !r.company) continue;
          const e = evaluate(r, cfg);
          if (!e.ok) continue;
          matched++;
          const key = (e.job.company + '|' + e.job.title).toLowerCase();
          if (store.jobs[e.job.id]) { Object.assign(store.jobs[e.job.id], e.job); continue; }
          if (seen.has(key)) continue;          // same job already found on another site
          seen.add(key);
          store.jobs[e.job.id] = { ...e.job, firstSeen: now };
          added++;
        }
        status[name] = { state: 'ok', at: now, fetched: res.scanned || raw.length, matched, note: [res.note, errors.length ? 'failed: ' + errors.join('; ') : ''].filter(Boolean).join(' | ') };
        log(`  ${name}: ${raw.length} fetched, ${matched} matched${errors.length ? ' (' + errors.length + ' boards failed)' : ''}`);
      } catch (e) {
        status[name] = { state: 'error', at: now, note: e.message };
        log(`  ${name}: ERROR ${e.message}`);
      }
      progress.done++;
      if (due.length > 1) { if (added) { store.lastAdded = added; store.lastAddedAt = now; } save(); }
    }));

    // Drop postings that have aged out.
    const cutoff = Date.now() - cfg.maxAgeDays * 864e5;
    for (const [id, j] of Object.entries(store.jobs)) if (new Date(j.postedAt).getTime() < cutoff) delete store.jobs[id];

    store.lastRun = now;
    if (status.himalayasFeed && status.himalayasFeed.state === 'ok') store.lastFeedRun = now;
    store.sources = status;
    if (added) { store.lastAdded = added; store.lastAddedAt = now; }
    save();
    fs.mkdirSync(OUT, { recursive: true });

    const all = sorted(store);
    const day = now.slice(0, 10);
    fs.writeFileSync(path.join(OUT, 'jobs-latest.csv'), toCsv(all));
    fs.writeFileSync(path.join(OUT, `jobs-${day}.csv`), toCsv(all));
    fs.writeFileSync(path.join(OUT, `new-jobs-${day}.csv`), toCsv(all.filter(j => j.firstSeen.slice(0, 10) === day)));
    log(`Done: ${all.length} matching jobs (${added} new). CSV: output/jobs-${day}.csv`);
    return { total: all.length, added };
  })();
  try { return await running; } finally { running = null; }
}

module.exports = { refresh, loadStore, loadConfig, toCsv, sorted, isRunning: () => !!running, getProgress: () => progress };

if (require.main === module) {
  console.log('Fetching jobs...');
  refresh().catch(e => { console.error(e); process.exit(1); });
}
