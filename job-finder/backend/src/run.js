// Fetches the job sources that are due, filters them, and stores matches in the database.
// One-off refresh from the command line:  npm run refresh
const fs = require('fs');
const path = require('path');
const sources = require('./sources');
const { evaluate } = require('./filter');
const store = require('./db');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, '..', 'output');

const loadConfig = () => ({ ...JSON.parse(fs.readFileSync(path.join(ROOT, 'config.json'), 'utf8')), apiKeys: store.apiKeys() });

const csvCell = v => /[",\n]/.test(v = String(v ?? '')) ? '"' + v.replace(/"/g, '""') + '"' : v;

function toCsv(jobs) {
  const head = ['Company Name', 'Position', 'Job Description URL', 'Location', 'Tech Stack', 'Level', 'Source', 'Posted Date'];
  const rows = jobs.map(j => [j.company, j.title, j.url, j.location, j.stack.join(' / '), j.level, j.source, j.postedAt.slice(0, 10)]);
  return '\ufeff' + [head, ...rows].map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

let running = null;
let progress = { done: 0, total: 0 };

// force = true runs every source; otherwise only the ones whose interval (config.refreshMinutes) has passed.
async function refresh(log = console.log, force = true) {
  if (running) return running;
  running = (async () => {
    const cfg = loadConfig();
    const now = new Date().toISOString();
    const status = store.getSources();
    const every = cfg.refreshMinutes || {};
    const due = Object.entries(sources).filter(([name]) => {
      const s = status[name];
      return force || !s || !s.last_run || Date.now() - new Date(s.last_run).getTime() >= (every[name] || 60) * 60000 - 5000;
    });
    if (!due.length) return { total: store.countJobs(), added: 0 };

    let added = 0;
    // How far back the newest-first feeds are walked: to the previous run, at most 36h.
    const lastFeed = store.getSetting('lastFeedRun');
    const ctx = { since: Math.max(Date.now() - 36 * 36e5, lastFeed ? new Date(lastFeed).getTime() - 10 * 60000 : 0) };
    progress = { done: 0, total: due.length };

    await Promise.all(due.map(async ([name, fn]) => {
      try {
        const res = await fn(cfg, ctx);
        if (res === null) {
          // No key yet: last_run stays empty so it is checked again every minute until a key is saved.
          store.setSource(name, { state: 'off', at: now, note: 'API key not set (add it in the portal)' });
          progress.done++;
          return;
        }
        const errors = Array.isArray(res) ? [] : res.errors;
        const raw = Array.isArray(res) ? res : res.out;
        let matched = 0, fresh = 0;
        for (const r of raw) {
          if (!r.title || !r.url || !r.company) continue;
          const e = evaluate(r, cfg);
          if (!e.ok) continue;
          matched++;
          if (store.upsertJob(e.job, now)) fresh++;
        }
        added += fresh;
        if (fresh) { store.setSetting('lastAdded', added); store.setSetting('lastAddedAt', now); }
        if (name === 'himalayasFeed') store.setSetting('lastFeedRun', now);
        store.setSource(name, {
          state: 'ok', at: now, lastRun: now, fetched: res.scanned || raw.length, matched,
          note: [res.note, errors.length ? 'failed: ' + errors.join('; ') : ''].filter(Boolean).join(' | ')
        });
        log(`  ${name}: ${raw.length} fetched, ${matched} matched${errors.length ? ' (' + errors.length + ' boards failed)' : ''}`);
      } catch (e) {
        store.setSource(name, { state: 'error', at: now, lastRun: now, note: e.message });
        log(`  ${name}: ERROR ${e.message}`);
      }
      progress.done++;
    }));

    // Drop postings that have aged out (saved and applied ones are kept).
    store.purgeOlderThan(new Date(Date.now() - cfg.maxAgeDays * 864e5).toISOString());
    store.setSetting('lastRun', now);

    const all = store.allJobs();
    const day = now.slice(0, 10);
    fs.mkdirSync(OUT, { recursive: true });
    fs.writeFileSync(path.join(OUT, 'jobs-latest.csv'), toCsv(all));
    fs.writeFileSync(path.join(OUT, `jobs-${day}.csv`), toCsv(all));
    fs.writeFileSync(path.join(OUT, `new-jobs-${day}.csv`), toCsv(all.filter(j => j.firstSeen.slice(0, 10) === day)));
    log(`Done: ${all.length} matching jobs (${added} new). CSV: output/jobs-${day}.csv`);
    return { total: all.length, added };
  })();
  try { return await running; } finally { running = null; }
}

module.exports = { refresh, loadConfig, toCsv, isRunning: () => !!running, getProgress: () => progress };

if (require.main === module) {
  console.log('Fetching jobs...');
  refresh().catch(e => { console.error(e); process.exit(1); });
}
