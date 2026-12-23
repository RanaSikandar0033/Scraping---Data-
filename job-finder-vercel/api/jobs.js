// One request = one group of job sources. Nothing is stored: Vercel's CDN keeps
// each group's answer for 5 minutes and refreshes it in the background.
const S = require('../lib/sources');
const F = require('../lib/filter');
const cfg = require('../lib/config.json');

const part = (list, n, i) => list.filter((_, k) => k % n === i);
const only = (kind, list) => ({ ...cfg, companies: { ...cfg.companies, [kind]: list } });

async function boards() {
  const out = [], errors = [];
  await Promise.all(['jobicy', 'remoteok', 'weworkremotely', 'remotive', 'workingnomads'].map(async name => {
    try { out.push(...await S[name](cfg)); } catch (e) { errors.push(name + ': ' + e.message); }
  }));
  return { out, errors };
}

const GROUPS = {
  himalayas: () => S.himalayas(cfg),
  feed: () => S.himalayasFeed(cfg, { since: Date.now() - 30 * 36e5, deadline: Date.now() + 40000 }),
  boards,
  greenhouse1: () => S.greenhouse(only('greenhouse', part(cfg.companies.greenhouse, 3, 0))),
  greenhouse2: () => S.greenhouse(only('greenhouse', part(cfg.companies.greenhouse, 3, 1))),
  greenhouse3: () => S.greenhouse(only('greenhouse', part(cfg.companies.greenhouse, 3, 2))),
  ashby1: () => S.ashby(only('ashby', part(cfg.companies.ashby, 2, 0))),
  ashby2: () => S.ashby(only('ashby', part(cfg.companies.ashby, 2, 1))),
  lever: () => S.lever(cfg),
  workable: () => S.workable(cfg),
  // These three only do something when APIFY_TOKEN is set.
  linkedin: () => S.apify(cfg, 'linkedin'),
  indeed: () => S.apify(cfg, 'indeed'),
  glassdoor: () => S.apify(cfg, 'glassdoor')
};

module.exports = async (req, res) => {
  const g = String((req.query && req.query.g) || '');
  if (!GROUPS[g]) { res.statusCode = 400; return res.json({ error: 'unknown group', groups: Object.keys(GROUPS) }); }
  try {
    const r = await GROUPS[g]();
    const raw = Array.isArray(r) ? r : r.out;
    const jobs = [];
    const rejected = {};                      // why postings were left out, e.g. { stack: 12, old: 3 }
    for (const j of raw) { const e = F.evaluate(j, cfg); if (e.ok) jobs.push(e.job); else rejected[e.why] = (rejected[e.why] || 0) + 1; }
    const errors = (r && r.errors) || [];
    // A group that failed outright is not kept by the CDN, so the next visit retries it.
    res.setHeader('Cache-Control', !raw.length && errors.length ? 'no-store' : 'public, s-maxage=300, stale-while-revalidate=3600');
    res.json({ group: g, at: Date.now(), fetched: r.scanned || raw.length, jobs, rejected, errors: ((r && r.errors) || []).slice(0, 5) });
  } catch (e) {
    res.setHeader('Cache-Control', 'no-store');
    res.statusCode = 502;
    res.json({ group: g, at: Date.now(), fetched: 0, jobs: [], errors: [e.message] });
  }
};
