// Every call the page makes to the backend.
async function request(path, options) {
  const res = await fetch(path, options);
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return res.json();
}

const post = (path, body) =>
  request(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) });

export const getJobs = () => request('/api/jobs');
export const startRefresh = () => post('/api/refresh');
export const setJobState = (id, state) => post('/api/jobs/state', { id, ...state });
export const saveKey = (name, value) => post('/api/keys', { name, value });
