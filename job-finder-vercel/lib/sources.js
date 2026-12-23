// Job sources. Every function returns raw jobs shaped as:
// { id, company, title, url, location, source, postedAt, description, salary }
// Only official/public job APIs are used (no login, no bot-detection bypass).

const UA = { 'user-agent': 'Mozilla/5.0 (personal job-finder)', accept: 'application/json' };
const { preCheck } = require('./filter');
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function getJson(url, headers = {}) {
  const res = await fetch(url, { headers: { ...UA, ...headers }, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

// Runs tasks a few at a time; failures are collected, not thrown.
async function pool(items, size, fn) {
  const out = [], errors = [];
  let i = 0;
  await Promise.all(Array.from({ length: size }, async () => {
    while (i < items.length) {
      const item = items[i++];
      try { out.push(...await fn(item)); } catch (e) { errors.push(`${item.id || item}: ${e.message}`); }
    }
  }));
  return { out, errors };
}

const money = (min, max) => (min || max) ? `$${Math.round((min || max) / 1000)}k - $${Math.round((max || min) / 1000)}k` : '';

// ---------- Remote job boards ----------

const himalayasJob = j => {
  const r = j.locationRestrictions || [];
  if (r.length && !r.includes('United States')) return null;
  return {
    id: 'himalayas:' + j.guid, company: j.companyName, title: j.title, url: j.guid || j.applicationLink,
    location: r.length ? 'Remote (United States)' : 'Remote (Worldwide)', source: 'Himalayas',
    postedAt: j.pubDate * 1000, description: j.description, salary: money(j.minSalary, j.maxSalary)
  };
};

// Keyword search: fills the list with still-open postings from the last weeks.
async function himalayas(cfg) {
  const { out, errors } = await pool(cfg.searchQueries, 4, async q => {
    const jobs = [];
    for (let page = 1; page <= 3; page++) {
      const d = await getJson(`https://himalayas.app/jobs/api/search?q=${encodeURIComponent(q)}&country=US&page=${page}`);
      jobs.push(...(d.jobs || []).map(himalayasJob).filter(Boolean));
      if (!d.jobs || d.jobs.length < 20) break;
    }
    return jobs;
  });
  if (errors.length && !out.length) throw new Error(errors[0]);
  return out;
}

// Newest-first feed of everything posted on Himalayas, walked back to the previous run.
async function himalayasFeed(cfg, ctx) {
  const jobs = [];
  let cursor = '';
  for (let page = 0; page < 400; page++) {
    const d = await getJson('https://himalayas.app/jobs/api?limit=20' + (cursor ? '&cursor=' + cursor : ''));
    const list = d.jobs || [];
    for (const j of list) {
      if (!(j.parentCategories || []).some(c => /develop|engineer|software/i.test(c)) && !/engineer|developer|architect/i.test(j.title)) continue;
      const job = himalayasJob(j);
      if (job) jobs.push(job);
    }
    cursor = d.nextCursor;
    if (!cursor || !list.length || list[list.length - 1].pubDate * 1000 < ctx.since || (ctx.deadline && Date.now() > ctx.deadline)) break;
    await sleep(150);
  }
  return jobs;
}

// RSS feeds of We Work Remotely's programming categories.
async function weworkremotely() {
  const tag = (x, t) => { const m = x.match(new RegExp('<' + t + '>([\\s\\S]*?)</' + t + '>')); return m ? m[1].replace(/^<!\[CDATA\[|\]\]>$/g, '').trim() : ''; };
  const jobs = [];
  for (const cat of ['remote-full-stack-programming-jobs', 'remote-back-end-programming-jobs', 'remote-front-end-programming-jobs']) {
    const res = await fetch(`https://weworkremotely.com/categories/${cat}.rss`, { headers: UA, signal: AbortSignal.timeout(60000) });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    for (const item of (await res.text()).split('<item>').slice(1)) {
      const full = tag(item, 'title'), i = full.indexOf(': ');
      const guid = tag(item, 'guid');
      jobs.push({
        id: 'wwr:' + guid, company: i > 0 ? full.slice(0, i) : 'Unknown', title: i > 0 ? full.slice(i + 2) : full, url: guid,
        location: 'Remote (' + (tag(item, 'region') || 'Worldwide') + ')', source: 'We Work Remotely',
        postedAt: tag(item, 'pubDate'), description: tag(item, 'description') + ' ' + tag(item, 'skills')
      });
    }
  }
  return jobs;
}

async function workingnomads() {
  const d = await getJson('https://www.workingnomads.com/api/exposed_jobs/');
  return d.map(j => ({
    id: 'wn:' + j.url, company: j.company_name, title: j.title, url: j.url,
    location: 'Remote (' + (j.location || 'Worldwide') + ')', source: 'Working Nomads',
    postedAt: j.pub_date, description: j.description + ' ' + j.tags
  }));
}

async function remotive() {
  const d = await getJson('https://remotive.com/api/remote-jobs?category=software-dev');
  return (d.jobs || []).map(j => ({
    id: 'remotive:' + j.id, company: j.company_name, title: j.title, url: j.url,
    location: 'Remote (' + (j.candidate_required_location || 'Worldwide') + ')', source: 'Remotive',
    postedAt: j.publication_date, description: j.description + ' ' + (j.tags || []).join(' '), salary: j.salary
  }));
}

async function remoteok() {
  const d = await getJson('https://remoteok.com/api');
  return d.filter(j => j.position).map(j => ({
    id: 'remoteok:' + j.id, company: j.company, title: j.position, url: j.url,
    location: 'Remote (' + (j.location || 'Worldwide') + ')', source: 'Remote OK',
    postedAt: j.date, description: j.description + ' ' + (j.tags || []).join(' '), salary: money(j.salary_min, j.salary_max)
  }));
}

async function jobicy() {
  const d = await getJson('https://jobicy.com/api/v2/remote-jobs?count=100&geo=usa&industry=dev');
  return (d.jobs || []).map(j => ({
    id: 'jobicy:' + j.id, company: j.companyName, title: j.jobTitle, url: j.url,
    location: 'Remote (' + (j.jobGeo || 'USA') + ')', source: 'Jobicy',
    postedAt: j.pubDate, description: j.jobDescription, salary: money(j.salaryMin, j.salaryMax)
  }));
}

// ---------- Company career pages (the boards LinkedIn / hiring.cafe / Indeed listings point to) ----------

const pretty = slug => slug.replace(/(^|-)\w/g, m => m.toUpperCase().replace('-', ' '));

const ghContent = new Map();

async function greenhouse(cfg) {
  const lists = await pool(cfg.companies.greenhouse, 16, async slug => {
    const d = await getJson(`https://boards-api.greenhouse.io/v1/boards/${slug}/jobs`);
    return (d.jobs || []).map(j => ({
      id: `greenhouse:${slug}:${j.id}`, slug, ghId: j.id, company: j.company_name || pretty(slug), title: j.title, url: j.absolute_url,
      location: j.location && j.location.name, source: 'Greenhouse', postedAt: j.first_published || j.updated_at
    }));
  });
  const wanted = lists.out.filter(j => !preCheck(j));
  const live = new Set(wanted.map(j => j.id));
  for (const id of ghContent.keys()) if (!live.has(id)) ghContent.delete(id);
  const details = await pool(wanted, 12, async j => {
    if (!ghContent.has(j.id)) {
      const d = await getJson(`https://boards-api.greenhouse.io/v1/boards/${j.slug}/jobs/${j.ghId}`);
      ghContent.set(j.id, d.content || '');
    }
    return [{ ...j, description: ghContent.get(j.id) }];
  });
  return { out: details.out, errors: lists.errors, scanned: lists.out.length };
}

async function lever(cfg) {
  return pool(cfg.companies.lever, 10, async slug => {
    const d = await getJson(`https://api.lever.co/v0/postings/${slug}?mode=json`);
    return d.map(j => ({
      id: `lever:${slug}:${j.id}`, company: pretty(slug), title: j.text, url: j.hostedUrl,
      location: j.categories && (j.categories.allLocations || [j.categories.location]).join(' / '), source: 'Lever',
      postedAt: j.createdAt,
      description: [j.descriptionPlain, ...(j.lists || []).map(l => l.text + ' ' + l.content), j.additionalPlain].join(' ')
    }));
  });
}

async function ashby(cfg) {
  return pool(cfg.companies.ashby, 12, async slug => {
    const d = await getJson(`https://api.ashbyhq.com/posting-api/job-board/${slug}`);
    return (d.jobs || []).map(j => ({
      id: `ashby:${slug}:${j.id}`, company: pretty(slug), title: j.title, url: j.jobUrl,
      location: (j.isRemote && !/remote/i.test(j.location || '') ? 'Remote, ' : '') + (j.location || ''), source: 'Ashby', postedAt: j.publishedAt, description: j.descriptionPlain || j.descriptionHtml
    }));
  });
}

// ---------- Optional, need a free API key in config.json ----------

// JSearch (RapidAPI) = Google for Jobs data: LinkedIn, Indeed, Glassdoor, ZipRecruiter, Dice and more.
async function jsearch(cfg) {
  const key = cfg.apiKeys.jsearchRapidApiKey;
  if (!key) return null;
  const jobs = [];
  for (const q of cfg.jsearchQueries || cfg.searchQueries.slice(0, 3)) {
    const d = await getJson(
      `https://jsearch.p.rapidapi.com/search?query=${encodeURIComponent(q + ' in United States')}&country=us&date_posted=3days&remote_jobs_only=true&page=1&num_pages=1`,
      { 'X-RapidAPI-Key': key, 'X-RapidAPI-Host': 'jsearch.p.rapidapi.com' });
    for (const j of d.data || []) {
      jobs.push({
        id: 'jsearch:' + j.job_id, company: j.employer_name, title: j.job_title, url: j.job_apply_link || j.job_google_link,
        location: j.job_is_remote ? 'Remote (United States)' : [j.job_city, j.job_state, 'United States'].filter(Boolean).join(', '),
        source: j.job_publisher || 'JSearch', postedAt: j.job_posted_at_datetime_utc || Date.now(),
        description: j.job_description, salary: money(j.job_min_salary, j.job_max_salary)
      });
    }
    await sleep(500);
  }
  return jobs;
}

async function adzuna(cfg) {
  const { adzunaAppId: id, adzunaAppKey: key } = cfg.apiKeys;
  if (!id || !key) return null;
  const jobs = [];
  for (const q of cfg.searchQueries) {
    const d = await getJson(`https://api.adzuna.com/v1/api/jobs/us/search/1?app_id=${id}&app_key=${key}&results_per_page=50&max_days_old=3&sort_by=date&what=${encodeURIComponent(q)}`);
    for (const j of d.results || []) {
      jobs.push({
        id: 'adzuna:' + j.id, company: j.company && j.company.display_name, title: j.title, url: j.redirect_url,
        location: (j.location && j.location.display_name || '') + ', United States', source: 'Adzuna',
        postedAt: j.created, description: j.description, salary: money(j.salary_min, j.salary_max)
      });
    }
    await sleep(500);
  }
  return jobs;
}

// ---------- Workable (its public job search covers every company hiring through Workable) ----------
async function workable(cfg) {
  // Workable allows only a few requests per minute: a short list of searches, one at a time, with pauses.
  const { out, errors } = await pool(cfg.workableQueries || cfg.searchQueries.slice(0, 4), 1, async q => {
    const jobs = [];
    let token = '';
    for (let page = 0; page < 2; page++) {
      await sleep(1200);
      const d = await getJson('https://jobs.workable.com/api/v1/jobs?query=' + encodeURIComponent(q) + '&location=United%20States&workplace=remote' +
        (token ? '&pageToken=' + encodeURIComponent(token) : ''));
      for (const j of d.jobs || []) {
        const loc = j.location || {};
        const raw = {
          id: 'workable:' + j.id, company: j.company && j.company.title, title: j.title, url: j.url,
          location: 'Remote (' + [loc.city, loc.subregion, loc.countryName || 'United States'].filter(Boolean).join(', ') + ')',
          source: 'Workable', postedAt: j.created, description: (j.description || '') + (j.requirementsSection || ''), salary: ''
        };
        if (raw.company && raw.title && raw.url && !preCheck(raw)) jobs.push(raw);
      }
      token = d.nextPageToken;
      if (!token || (d.jobs || []).length < 20) break;
    }
    return jobs;
  });
  if (errors.length && !out.length) throw new Error(errors[0]);
  const seen = new Set();
  return { out: out.filter(j => !seen.has(j.id) && seen.add(j.id)), errors };
}

// ---------- Apify: LinkedIn, Indeed, Glassdoor (needs the APIFY_TOKEN environment variable) ----------
// Nothing is stored here: the run list on your Apify account is the memory. Each call reads the
// finished runs of the last 36 hours and starts a new batch when the newest run is older than
// that source's everyHours in config.json. Runs cost Apify credits.
const usd = (min, max) => money(min, max);
const BOARDS = {
  linkedin: {
    label: 'LinkedIn',
    input: (q, limit) => ({
      keywords: q, location: 'United States', datePosted: 'r86400', limit,
      urlParam: [{ key: 'f_WT', value: '2' }],           // LinkedIn's "Remote" filter
      titleInclude: ['Senior', 'Sr', 'Staff', 'Principal', 'Lead'],
      titleExclude: ['Manager', 'Director', 'Intern', 'Sales', 'Recruiter']
    }),
    job: j => j.url && ({
      id: 'linkedin:' + j.id, company: j.companyName, title: j.title, url: j.url.split('?')[0],
      location: 'Remote (' + (j.location || 'United States') + ')',
      postedAt: j.postedDate || Date.now(), description: j.descriptionHtml || j.description, salary: j.salary || ''
    })
  },
  indeed: {
    label: 'Indeed',
    input: (q, limit) => ({ country: 'us', title: q, location: 'remote', limit, datePosted: '1' }),
    job: j => {
      const loc = j.location || {}, pay = j.baseSalary || {}, d = j.description || {};
      return j.url && j.key && !j.expired && ({
        id: 'indeed:' + j.key, company: j.employer && j.employer.name, title: j.title, url: j.url,
        location: 'Remote (' + [loc.city, loc.admin1Code, 'United States'].filter(Boolean).join(', ') + ')',
        postedAt: j.datePublished || j.dateOnIndeed || Date.now(),
        description: typeof d === 'string' ? d : d.html || d.text || '',
        salary: pay.unitOfWork === 'YEAR' ? usd(pay.min, pay.max) : ''
      });
    }
  },
  glassdoor: {
    label: 'Glassdoor',
    input: (q, limit) => ({ keywords: q, location: 'United States', daysOld: 3, remoteWorkType: true, sortBy: 'date_desc', limit }),
    job: j => {
      const pay = j.pay || {}, place = (j.location && j.location.name) || '';
      return j.url && j.id && ({
        id: 'glassdoor:' + j.id, company: j.employer && j.employer.name, title: j.title, url: j.seoUrl || j.url,
        location: 'Remote (' + [/remote/i.test(place) ? '' : place, 'United States'].filter(Boolean).join(', ') + ')',
        postedAt: Date.now() - (Number(j.ageInDays) || 0) * 864e5,
        description: j.description || '', salary: pay.period === 'ANNUAL' ? usd(pay.min, pay.max) : ''
      });
    }
  }
};

// Two visits at the same moment must not both start a batch. Each writes its own ticket to a small
// store on the Apify account, waits, and reads it back: only the visit whose ticket is still there
// goes on. Any failure here means "do not start".
async function claimStart(auth, name) {
  const api = 'https://api.apify.com/v2/key-value-stores';
  const call = (url, opt = {}) => fetch(url, { ...opt, headers: { ...auth, ...(opt.headers || {}) }, signal: AbortSignal.timeout(15000) });
  const made = await call(api + '?name=job-finder-lock', { method: 'POST' });
  if (!made.ok) throw new Error('lock store HTTP ' + made.status);
  const record = api + '/' + (await made.json()).data.id + '/records/start-' + name;
  const read = async () => { const r = await call(record); return r.ok ? r.json().catch(() => null) : null; };

  const held = await read();
  if (held && Date.now() - held.at < 10 * 60000) return false;        // another visit started a batch minutes ago
  const ticket = { id: Math.random().toString(36).slice(2) + Date.now().toString(36), at: Date.now() };
  const put = await call(record, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(ticket) });
  if (!put.ok) throw new Error('lock write HTTP ' + put.status);
  await sleep(3000);
  const now = await read();
  return !!now && now.id === ticket.id;
}


async function apify(cfg, name = 'linkedin') {
  const token = process.env.APIFY_TOKEN;
  if (!token) return { out: [], errors: ['APIFY_TOKEN is not set in the Vercel project settings'] };
  const board = BOARDS[name], a = cfg.apify[name], auth = { authorization: 'Bearer ' + token };
  const limit = a.resultsPerQuery || cfg.apify.resultsPerQuery || 60;
  const jobs = [], errors = [];

  const list = await getJson('https://api.apify.com/v2/acts/' + a.actor + '/runs?desc=1&limit=30', auth);
  const runs = ((list.data && list.data.items) || []).map(r => ({ ...r, t: new Date(r.startedAt).getTime() }));
  const active = runs.filter(r => (r.status === 'READY' || r.status === 'RUNNING') && Date.now() - r.t < 30 * 60000);
  const newest = runs.length ? runs[0].t : 0;

  // 1. Collect finished runs.
  const done = runs.filter(r => r.status === 'SUCCEEDED' && Date.now() - r.t < 36 * 36e5).slice(0, a.queries.length * 3);
  await Promise.all(done.map(async r => {
    try {
      const items = await getJson('https://api.apify.com/v2/datasets/' + r.defaultDatasetId + '/items?clean=true&format=json', auth);
      for (const item of items) {
        const j = item && item.title && board.job(item);
        if (j && j.company) jobs.push({ ...j, source: board.label });
      }
    } catch (e) { errors.push('dataset: ' + e.message); }
  }));

  // 2. Start a new batch when the interval has passed and nothing is running.
  let mayStart = false;
  if (!active.length && Date.now() - newest >= a.everyHours * 36e5) {
    try { mayStart = await claimStart(auth, name); if (!mayStart) errors.push('another visit is starting the ' + board.label + ' runs'); }
    catch (e) { errors.push(board.label + ' runs not started: ' + e.message); }
  }
  if (mayStart) {
    let started = 0;
    for (const q of a.queries) {
      try {
        const res = await fetch('https://api.apify.com/v2/acts/' + a.actor + '/runs', {
          method: 'POST', headers: { ...auth, 'content-type': 'application/json' }, signal: AbortSignal.timeout(20000),
          body: JSON.stringify(board.input(q, limit))
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(('HTTP ' + res.status + ' ' + ((body.error && body.error.message) || '')).trim());
        started++;
      } catch (e) { errors.push(q + ': ' + e.message); }
    }
    if (started) errors.push('started ' + started + ' ' + board.label + ' search run(s); results arrive in a few minutes');
  } else if (active.length) {
    errors.push(active.length + ' ' + board.label + ' run(s) in progress');
  }
  // The same posting can come back from several searches.
  const seen = new Set();
  return { out: jobs.filter(j => !seen.has(j.id) && seen.add(j.id)), errors };
}

module.exports = { apify, workable, himalayas, himalayasFeed, weworkremotely, workingnomads, remotive, remoteok, jobicy, greenhouse, lever, ashby, jsearch, adzuna };
