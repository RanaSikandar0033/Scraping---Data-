// SQLite database (Node's built-in driver, nothing to install). The file lives in ../database/jobs.db.
const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

const DIR = path.join(__dirname, '..', '..', 'database');
const db = new DatabaseSync(path.join(DIR, 'jobs.db'));
db.exec('PRAGMA journal_mode = WAL');
db.exec(fs.readFileSync(path.join(DIR, 'schema.sql'), 'utf8'));

const KEY_NAMES = ['apifyToken', 'jsearchRapidApiKey', 'adzunaAppId', 'adzunaAppKey'];

const toJob = r => ({
  id: r.id, company: r.company, title: r.title, url: r.url, location: r.location, source: r.source,
  postedAt: r.posted_at, firstSeen: r.first_seen, role: r.role, stack: r.stack ? r.stack.split(',') : [],
  level: r.level, years: r.years, salary: r.salary, saved: !!r.saved, applied: !!r.applied
});

const q = {
  all: db.prepare('SELECT * FROM jobs ORDER BY posted_at DESC'),
  count: db.prepare('SELECT COUNT(*) AS n FROM jobs'),
  has: db.prepare('SELECT 1 FROM jobs WHERE id = ?'),
  insert: db.prepare(`INSERT OR IGNORE INTO jobs (id, dedupe, company, title, url, location, source, posted_at, first_seen, role, stack, level, years, salary)
                      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`),
  update: db.prepare('UPDATE jobs SET url = ?, location = ?, posted_at = ?, role = ?, stack = ?, level = ?, years = ?, salary = ? WHERE id = ?'),
  flag: db.prepare('UPDATE jobs SET saved = COALESCE(?, saved), applied = COALESCE(?, applied) WHERE id = ?'),
  purge: db.prepare('DELETE FROM jobs WHERE posted_at < ? AND saved = 0 AND applied = 0'),
  sources: db.prepare('SELECT * FROM sources'),
  setSource: db.prepare(`INSERT INTO sources (name, state, at, last_run, fetched, matched, note) VALUES (?, ?, ?, ?, ?, ?, ?)
                         ON CONFLICT(name) DO UPDATE SET state = excluded.state, at = excluded.at, last_run = excluded.last_run,
                         fetched = excluded.fetched, matched = excluded.matched, note = excluded.note`),
  get: db.prepare('SELECT v FROM settings WHERE k = ?'),
  set: db.prepare('INSERT INTO settings (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v')
};

const allJobs = () => q.all.all().map(toJob);
const countJobs = () => q.count.get().n;

// Adds a new job or refreshes one we already have. Returns true only when a new row was stored.
function upsertJob(job, now) {
  const stack = job.stack.join(',');
  if (q.has.get(job.id)) {
    q.update.run(job.url, job.location, job.postedAt, job.role, stack, job.level, job.years, job.salary, job.id);
    return false;
  }
  const dedupe = (job.company + '|' + job.title).toLowerCase();
  return q.insert.run(job.id, dedupe, job.company, job.title, job.url, job.location, job.source, job.postedAt, now, job.role, stack, job.level, job.years, job.salary).changes > 0;
}

const flagJob = (id, saved, applied) =>
  q.flag.run(saved === undefined ? null : +!!saved, applied === undefined ? null : +!!applied, id).changes > 0;
const purgeOlderThan = iso => q.purge.run(iso).changes;

const getSources = () => Object.fromEntries(q.sources.all().map(s => [s.name, s]));
const setSource = (name, s) => q.setSource.run(name, s.state, s.at || null, s.lastRun || null, s.fetched ?? null, s.matched ?? null, s.note || '');

const getSetting = k => { const r = q.get.get(k); return r ? r.v : ''; };
const setSetting = (k, v) => q.set.run(k, String(v));

const apiKeys = () => Object.fromEntries(KEY_NAMES.map(k => [k, getSetting('key:' + k)]));
function saveApiKey(name, value) {
  if (!KEY_NAMES.includes(name)) return false;
  setSetting('key:' + name, value.trim());
  return true;
}

// First start after the upgrade: bring over the jobs the old file-based version had collected.
function importLegacy() {
  const file = path.join(DIR, '..', 'data', 'jobs.json');
  if (countJobs() || !fs.existsSync(file)) return 0;
  let n = 0;
  try {
    const old = JSON.parse(fs.readFileSync(file, 'utf8'));
    db.exec('BEGIN');
    for (const j of Object.values(old.jobs || {})) {
      if (!j.id || !j.company || !j.title || !j.url) continue;
      const dedupe = (j.company + '|' + j.title).toLowerCase();
      n += q.insert.run(j.id, dedupe, j.company, j.title, j.url, j.location || '', j.source || '', j.postedAt, j.firstSeen || j.postedAt,
        j.role || 'Software', (j.stack || []).join(','), j.level || 'Senior', j.years || 0, j.salary || '').changes;
    }
    db.exec('COMMIT');
  } catch (e) {
    try { db.exec('ROLLBACK'); } catch { /* nothing open */ }
    console.error('Could not import the old jobs file:', e.message);
  }
  return n;
}

module.exports = {
  db, allJobs, countJobs, upsertJob, flagJob, purgeOlderThan, getSources, setSource,
  getSetting, setSetting, apiKeys, saveApiKey, importLegacy, KEY_NAMES
};
