// Small helpers shared by the components.
export const STACKS = ['MERN', 'Node', '.NET', 'Python', 'React', 'TypeScript'];
const MINE = ['MERN', 'Node', '.NET', 'Python', 'React', 'MongoDB'];

export const hours = job => (Date.now() - new Date(job.postedAt)) / 36e5;
export const companyKey = job => job.company.toLowerCase().trim();

export function ago(job) {
  const h = hours(job);
  if (h < 1) return 'Just now';
  if (h < 24) return Math.floor(h) + ' hours ago';
  const d = Math.floor(h / 24);
  return d + (d === 1 ? ' day ago' : ' days ago');
}

// Rough fit: how many of your skills the posting lists, plus level and years asked.
export function match(job) {
  let s = 58 + Math.min(4, job.stack.filter(x => MINE.includes(x)).length) * 8;
  s += job.level === 'Mid-Senior' ? 2 : 5;
  s += job.years >= 5 && job.years <= 8 ? 5 : job.years ? 2 : 3;
  return Math.min(98, s);
}

export function downloadCsv(jobs) {
  const cell = v => /[",\n]/.test(v = String(v ?? '')) ? '"' + v.replace(/"/g, '""') + '"' : v;
  const rows = [
    ['Company Name', 'Position', 'Job Description URL', 'Location', 'Tech Stack', 'Level', 'Source', 'Posted Date'],
    ...jobs.map(j => [j.company, j.title, j.url, j.location, j.stack.join(' / '), j.level, j.source, j.postedAt.slice(0, 10)])
  ];
  const blob = new Blob(['\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `jobs-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
