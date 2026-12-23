// Decides whether a job matches the profile:
// senior+ software engineer/developer, MERN / Node / .NET / Python, United States, no security clearance.

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'", rsquo: "'", lsquo: "'", ndash: '-', mdash: '-' };

function toText(html) {
  if (!html) return '';
  let s = String(html);
  for (let i = 0; i < 2; i++) {
    s = s.replace(/&(#?\w+);/g, (m, e) => {
      if (ENT[e]) return ENT[e];
      if (/^#\d+$/.test(e)) return String.fromCharCode(+e.slice(1));
      return ' ';
    });
  }
  return s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

const ROLE = /\b(engineer|developer|architect|programmer|swe|sde)\b/i;
const SENIOR = /\b(senior|sr|staff|principal|lead|architect)\b/i;
const TITLE_EXCLUDE = new RegExp('\\b(' + [
  'manager', 'director', 'head of', 'vp', 'intern', 'internship', 'junior', 'jr', 'entry', 'associate', 'apprentice',
  'sales', 'solutions?', 'support', 'customer', 'success', 'field', 'forward deployed', 'pre-?sales',
  'hardware', 'mechanical', 'electrical', 'firmware', 'embedded', 'fpga', 'asic', 'rf', 'silicon', 'optical', 'robotics',
  'ios', 'android', 'mobile', 'salesforce', 'sap', 'servicenow', 'workday', 'network', 'systems administrator',
  'qa', 'quality', 'test', 'sdet', 'security', 'data center',
  'research', 'scientist', 'analyst',
  'designer', 'recruiter', 'writer', 'manufacturing', 'process', 'civil', 'chemical', 'audio', 'graphics'
].join('|') + ')\\b', 'i');

// Neighbouring roles: kept only when the posting is Python / Node / .NET work, and labelled so they can be hidden.
const RELATED = [
  ['Data', /\b(data engineer|data platform|analytics engineer|etl)\b/i],
  ['AI / ML', /\b(machine learning|ml|mlops|ai|llm|genai)\b/i],
  ['DevOps', /\b(devops|sre|reliability|platform engineer|cloud engineer)\b/i]
];

const CLEARANCE = /\b(security clearance|clearance|ts\/sci|top secret|polygraph|public trust|secret-level|dod secret)\b/i;

const STACK = [
  ['MERN', /\bmern\b/i],
  ['Node', /\bnode(\.?js)?\b|\bexpress(\.?js)?\b|\bnest\.?js\b/i],
  ['React', /\breact(\.?js)?\b|\bnext\.?js\b/i],
  ['MongoDB', /\bmongo(db)?\b/i],
  ['.NET', /(^|[^a-z])\.net\b|\bdotnet\b|\bc#|\basp\.net\b/i],
  ['Python', /\bpython\b|\bdjango\b|\bfastapi\b|\bflask\b/i],
  ['TypeScript', /\btypescript\b/i]
];
const CORE = ['MERN', 'Node', '.NET', 'Python', 'React', 'TypeScript'];

function detectStack(text) {
  const found = STACK.filter(([, re]) => re.test(text)).map(([n]) => n);
  if (!found.includes('MERN') && ['Node', 'React', 'MongoDB'].every(x => found.includes(x))) found.unshift('MERN');
  return found;
}

function level(title) {
  if (/\bprincipal\b/i.test(title)) return 'Principal';
  if (/\bstaff\b/i.test(title)) return 'Staff';
  if (/\b(lead|architect)\b/i.test(title)) return 'Lead';
  return 'Senior';
}

// Highest "N+ years ... experience" figure mentioned in the description (0 = not stated).
function yearsRequired(text) {
  let max = 0;
  const re = /(\d{1,2})\s*(?:\+|plus)?\s*(?:(?:-|–|to)\s*\d{1,2}\s*\+?\s*)?(?:years|yrs)\b[^.;]{0,60}?\bexperience|\bexperience[^.;\d]{0,30}?(\d{1,2})\s*\+?\s*(?:years|yrs)\b/gi;
  let m;
  while ((m = re.exec(text))) {
    const n = +(m[1] || m[2]);
    if (n <= 20 && n > max) max = n;
  }
  return max;
}

const US_STATES = 'AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|DC';
const US_YES = new RegExp(
  '\\b(united states|usa|u\\.s\\.a?\\.?|us|us-remote|north america|americas)\\b|,\\s*(' + US_STATES + ')\\b|' +
  '\\b(san francisco|new york|nyc|seattle|austin|boston|chicago|denver|los angeles|atlanta|san jose|mountain view|palo alto|sunnyvale|bellevue|dallas|houston|miami|washington|portland|san diego|phoenix|raleigh|pittsburgh|philadelphia|salt lake|minneapolis|nashville|charlotte|detroit|sf bay|bay area|california|texas|florida|colorado|massachusetts|virginia|georgia|illinois|oregon|arizona|utah|ohio|michigan)\\b', 'i');
const US_NO = /\b(canada|toronto|vancouver|montreal|ontario|uk|united kingdom|london|ireland|dublin|germany|berlin|munich|france|paris|spain|madrid|barcelona|portugal|lisbon|netherlands|amsterdam|poland|warsaw|krakow|romania|bucharest|serbia|belgrade|sweden|stockholm|denmark|copenhagen|switzerland|zurich|italy|milan|india|bangalore|bengaluru|hyderabad|pune|gurgaon|chennai|mumbai|delhi|singapore|japan|tokyo|korea|seoul|china|shanghai|beijing|hong kong|taiwan|australia|sydney|melbourne|new zealand|brazil|sao paulo|são paulo|mexico|argentina|colombia|chile|israel|tel aviv|uae|dubai|emea|apac|latam|europe|asia|africa|nigeria|kenya|philippines|vietnam|indonesia|malaysia|turkey|ukraine|czech|prague|hungary|budapest|austria|vienna|belgium|norway|finland|luxembourg|estonia|costa rica|egypt|pakistan)\b/i;

function isUS(location) {
  const loc = (location || '').trim();
  if (!loc) return true;                 // unknown: keep, the source was already queried for the US
  if (US_YES.test(loc)) return true;
  if (US_NO.test(loc)) return false;
  return /remote|anywhere|worldwide|global|hybrid|distributed/i.test(loc);
}

// Returns the enriched job, or null with a reason when it does not match.
// Cheap checks that need only the title and location.
function preCheck(job) {
  const title = job.title || '';
  if (!ROLE.test(title)) return 'role';
  if (TITLE_EXCLUDE.test(title)) return 'title-excluded';
  if (!/remote/i.test(job.location || '')) return 'not-remote';
  if (!isUS(job.location)) return 'location';
  return '';
}

function evaluate(job, cfg) {
  const title = job.title || '';
  const why = preCheck(job);
  if (why) return { ok: false, why };
  const text = toText(job.description);
  const all = title + ' ' + text;
  if (CLEARANCE.test(all)) return { ok: false, why: 'clearance' };

  const stack = detectStack(all);
  const related = (RELATED.find(([, re]) => re.test(title)) || [''])[0];
  const need = related ? ['MERN', 'Node', '.NET', 'Python'] : CORE;
  if (!stack.some(s => need.includes(s))) return { ok: false, why: 'stack' };
  if (related && cfg.includeRelatedRoles === false) return { ok: false, why: 'related-off' };

  const years = yearsRequired(text);
  // No seniority word in the title: keep it only when the posting itself asks for 5+ years.
  const senior = SENIOR.test(title) || /\b(iii|iv)\b/i.test(title);
  if (!senior && years < 5) return { ok: false, why: 'seniority' };
  if (years > cfg.maxYearsRequired) return { ok: false, why: 'experience' };

  const age = (Date.now() - new Date(job.postedAt).getTime()) / 864e5;
  if (!(age <= cfg.maxAgeDays)) return { ok: false, why: 'old' };

  return {
    ok: true,
    job: {
      id: job.id, company: job.company, title: title.trim(), url: job.url,
      location: job.location || 'United States', source: job.source,
      postedAt: new Date(job.postedAt).toISOString(),
      role: related || 'Software', stack, level: senior ? level(title) : 'Mid-Senior', years, salary: job.salary || ''
    }
  };
}

module.exports = { evaluate, preCheck, toText };
