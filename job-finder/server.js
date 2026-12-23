// Portal + scheduler. Start with:  node server.js   then open http://localhost:4321
const http = require('http');
const fs = require('fs');
const path = require('path');
const { refresh, loadStore, loadConfig, toCsv, sorted, isRunning, getProgress } = require('./src/run');

const cfg = loadConfig();
const PORT = process.env.PORT || cfg.port || 4000;

function send(res, code, body, type = 'application/json') {
  res.writeHead(code, { 'content-type': type + '; charset=utf-8', 'cache-control': 'no-store' });
  res.end(body);
}

const fail = e => console.error('Refresh failed:', e.message);
const background = () => refresh().catch(fail);
// Minute tick: runs only the sources that are due, and only prints when something new turned up.
const tick = () => {
  if (isRunning()) return;
  const lines = [];
  refresh(l => lines.push(l), false).then(r => {
    const errs = lines.filter(l => l.includes('ERROR'));
    if (r.added || errs.length) console.log(`[${new Date().toLocaleTimeString()}] ${r.added} new job(s), ${r.total} total` + (errs.length ? '\n' + errs.join('\n') : ''));
  }).catch(fail);
};

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/') return send(res, 200, fs.readFileSync(path.join(__dirname, 'public', 'index.html')), 'text/html');
  if (url.pathname === '/api/jobs') {
    const store = loadStore();
    return send(res, 200, JSON.stringify({
      running: isRunning() && getProgress().total > 1, progress: getProgress(), lastRun: store.lastRun, lastAdded: store.lastAdded || 0, lastAddedAt: store.lastAddedAt || null,
      refreshMinutes: cfg.refreshMinutes || {}, keys: Object.fromEntries(Object.entries(loadConfig().apiKeys).map(([k, v]) => [k, !!v])), sources: store.sources, jobs: sorted(store)
    }));
  }
  if (url.pathname === '/api/refresh' && req.method === 'POST') { background(); return send(res, 202, '{"started":true}'); }
  // Saves an API key typed into the portal's Sources panel to config.json (this machine only).
  if (url.pathname === '/api/key' && req.method === 'POST') {
    let body = '';
    req.on('data', d => { body += d; if (body.length > 2000) req.destroy(); });
    req.on('end', () => {
      try {
        const { name, value } = JSON.parse(body);
        const file = path.join(__dirname, 'config.json');
        const conf = JSON.parse(fs.readFileSync(file, 'utf8'));
        if (!(name in conf.apiKeys) || typeof value !== 'string') return send(res, 400, '{"error":"unknown key"}');
        conf.apiKeys[name] = value.trim();
        fs.writeFileSync(file, JSON.stringify(conf, null, 2));
        send(res, 200, '{"saved":true}');
        setTimeout(tick, 500);
      } catch { send(res, 400, '{"error":"bad request"}'); }
    });
    return;
  }
  if (url.pathname === '/jobs.csv') {
    res.setHeader('content-disposition', `attachment; filename="jobs-${new Date().toISOString().slice(0, 10)}.csv"`);
    return send(res, 200, toCsv(sorted(loadStore())), 'text/csv');
  }
  send(res, 404, '{"error":"not found"}');
}).listen(PORT, '127.0.0.1', () => {
  console.log(`Job Finder running:  http://localhost:${PORT}`);
  console.log('Checking for new jobs every minute. Keep this window open.');
  tick();
  setInterval(tick, 60 * 1000);
});
