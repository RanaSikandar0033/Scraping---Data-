// Saved / Applied jobs, kept in a Redis database (Upstash, added from the Vercel project's Storage tab)
// so the lists are the same in every browser.
//   GET  /api/marks                      -> { enabled, saved: [job], applied: [job] }
//   POST /api/marks { list, key, job }   -> stores the job;  job: null removes it
// Without a database the page falls back to keeping the lists in the browser.
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const PIN = process.env.MARKS_PIN || '';          // optional: when set, changes need this code

async function redis(...cmd) {
  const res = await fetch(URL_, {
    method: 'POST', headers: { authorization: 'Bearer ' + TOKEN, 'content-type': 'application/json' },
    body: JSON.stringify(cmd), signal: AbortSignal.timeout(8000)
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.error) throw new Error('database: ' + (body.error || 'HTTP ' + res.status));
  return body.result;
}

const LISTS = { saved: 'marks:saved', applied: 'marks:applied' };
const text = (v, max) => String(v ?? '').slice(0, max);
// Only the fields the page shows are stored, with length limits.
const clean = j => ({
  id: text(j.id, 400), company: text(j.company, 200), title: text(j.title, 300), url: text(j.url, 600),
  location: text(j.location, 200), source: text(j.source, 60), postedAt: text(j.postedAt, 40),
  role: text(j.role, 40), level: text(j.level, 40), salary: text(j.salary, 80), years: Number(j.years) || 0,
  stack: Array.isArray(j.stack) ? j.stack.slice(0, 12).map(s => text(s, 30)) : []
});

async function readList(name) {
  const flat = (await redis('HGETALL', LISTS[name])) || [];
  const jobs = [];
  for (let i = 1; i < flat.length; i += 2) { try { jobs.push(JSON.parse(flat[i])); } catch { /* skip a damaged entry */ } }
  return jobs;
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!URL_ || !TOKEN) return res.json({ enabled: false });
  try {
    if (req.method === 'GET') {
      const [saved, applied] = await Promise.all([readList('saved'), readList('applied')]);
      return res.json({ enabled: true, locked: !!PIN, saved, applied });
    }
    if (req.method !== 'POST') { res.statusCode = 405; return res.json({ error: 'GET or POST only' }); }
    if (PIN && req.headers['x-marks-pin'] !== PIN) { res.statusCode = 401; return res.json({ error: 'wrong code' }); }
    const { list, key, job } = req.body || {};
    if (!LISTS[list] || typeof key !== 'string' || !key || key.length > 520) { res.statusCode = 400; return res.json({ error: 'bad request' }); }
    if (job === null) await redis('HDEL', LISTS[list], key);
    else if (job && job.company && job.title && /^https?:\/\//.test(String(job.url))) await redis('HSET', LISTS[list], key, JSON.stringify(clean(job)));
    else { res.statusCode = 400; return res.json({ error: 'bad job' }); }
    res.json({ ok: true });
  } catch (e) {
    res.statusCode = 502;
    res.json({ error: e.message });
  }
};
