// Backend: REST API + the every-minute job check. It also serves the built frontend,
// so the whole portal runs on one address: http://localhost:4321
const fs = require('fs');
const path = require('path');
const express = require('express');
const store = require('./src/db');
const { refresh, loadConfig, toCsv, isRunning, getProgress } = require('./src/run');

const cfg = loadConfig();
const PORT = process.env.PORT || cfg.port || 4321;
const DIST = path.join(__dirname, '..', 'frontend', 'dist');

const imported = store.importLegacy();
if (imported) console.log(`Imported ${imported} jobs from the old data file into the database.`);

const fail = e => console.error('Refresh failed:', e.message);
// Minute tick: runs only the sources that are due, and only prints when something new turned up.
const tick = () => {
  if (isRunning()) return;
  const lines = [];
  refresh(l => lines.push(l), false).then(r => {
    const errs = lines.filter(l => l.includes('ERROR'));
    if (r.added || errs.length) console.log(`[${new Date().toLocaleTimeString()}] ${r.added} new job(s), ${r.total} total` + (errs.length ? '\n' + errs.join('\n') : ''));
  }).catch(fail);
};

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '4kb' }));
app.use('/api', (req, res, next) => { res.set('cache-control', 'no-store'); next(); });

app.get('/api/jobs', (req, res) => {
  const sources = {};
  for (const [name, s] of Object.entries(store.getSources())) sources[name] = { state: s.state, at: s.at, fetched: s.fetched, matched: s.matched, note: s.note };
  res.json({
    running: isRunning() && getProgress().total > 1,
    progress: getProgress(),
    lastRun: store.getSetting('lastRun') || null,
    lastAddedAt: store.getSetting('lastAddedAt') || null,
    refreshMinutes: cfg.refreshMinutes || {},
    keys: Object.fromEntries(Object.entries(store.apiKeys()).map(([k, v]) => [k, !!v])),
    sources,
    jobs: store.allJobs()
  });
});

app.post('/api/refresh', (req, res) => {
  refresh().catch(fail);
  res.status(202).json({ started: true });
});

// Marks a job as saved / applied.
app.post('/api/jobs/state', (req, res) => {
  const { id, saved, applied } = req.body || {};
  if (typeof id !== 'string' || (saved === undefined && applied === undefined)) return res.status(400).json({ error: 'id and saved or applied are required' });
  if (!store.flagJob(id, saved, applied)) return res.status(404).json({ error: 'job not found' });
  res.json({ ok: true });
});

// Saves an API key typed into the portal. It is kept in the database file on this machine only.
app.post('/api/keys', (req, res) => {
  const { name, value } = req.body || {};
  if (typeof name !== 'string' || typeof value !== 'string' || !store.saveApiKey(name, value)) return res.status(400).json({ error: 'unknown key' });
  res.json({ saved: true });
  setTimeout(tick, 500);
});

app.get('/api/jobs.csv', (req, res) => {
  res.set('content-disposition', `attachment; filename="jobs-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.type('text/csv').send(toCsv(store.allJobs()));
});

app.use('/api', (req, res) => res.status(404).json({ error: 'not found' }));

if (fs.existsSync(path.join(DIST, 'index.html'))) {
  app.use(express.static(DIST));
  app.use((req, res) => res.sendFile(path.join(DIST, 'index.html')));
} else {
  app.use((req, res) => res.status(503).type('text/plain').send('The frontend has not been built yet. Run "npm run setup" in the job-finder folder (or use start.bat).'));
}

app.listen(PORT, '127.0.0.1', () => {
  console.log(`Job Finder running:  http://localhost:${PORT}`);
  console.log(`${store.countJobs()} jobs in the database. Checking for new jobs every minute. Keep this window open.`);
  tick();
  setInterval(tick, 60 * 1000);
});
