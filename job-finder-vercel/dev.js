// Local test server for the Vercel version:  node dev.js   then open http://localhost:4400
// When no database is configured it starts a small in-memory stand-in for Upstash Redis,
// so Saved / Applied syncing can be tried locally (the lists are lost when this stops).
const http = require('http');
const fs = require('fs');
const path = require('path');

if (!process.env.KV_REST_API_URL && !process.env.UPSTASH_REDIS_REST_URL) {
  const hashes = {};
  http.createServer((req, res) => {
    let body = '';
    req.on('data', d => body += d).on('end', () => {
      const [cmd, name, field, value] = JSON.parse(body);
      const h = hashes[name] || (hashes[name] = {});
      let result = 0;
      if (cmd === 'HSET') { h[field] = value; result = 1; }
      else if (cmd === 'HDEL') { result = field in h ? 1 : 0; delete h[field]; }
      else if (cmd === 'HGETALL') result = Object.entries(h).flat();
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ result }));
    });
  }).listen(4401, '127.0.0.1');
  process.env.KV_REST_API_URL = 'http://127.0.0.1:4401';
  process.env.KV_REST_API_TOKEN = 'local-test';
}

const routes = { '/api/jobs': require('./api/jobs'), '/api/marks': require('./api/marks') };

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const handler = routes[url.pathname];
  if (!handler) {
    res.setHeader('content-type', 'text/html; charset=utf-8');
    return res.end(fs.readFileSync(path.join(__dirname, 'public', 'index.html')));
  }
  req.query = Object.fromEntries(url.searchParams);
  res.json = body => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(body)); };
  let raw = '';
  req.on('data', d => raw += d).on('end', () => {
    try { req.body = raw ? JSON.parse(raw) : undefined; } catch { req.body = undefined; }
    handler(req, res);
  });
}).listen(4400, '127.0.0.1', () => console.log('http://localhost:4400'));
