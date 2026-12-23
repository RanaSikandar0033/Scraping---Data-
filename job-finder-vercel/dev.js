// Local test server for the Vercel version:  node dev.js   then open http://localhost:4400
const http = require('http');
const fs = require('fs');
const path = require('path');
const handler = require('./api/jobs');

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/api/jobs') {
    req.query = Object.fromEntries(url.searchParams);
    res.json = body => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(body)); };
    return handler(req, res);
  }
  res.setHeader('content-type', 'text/html; charset=utf-8');
  res.end(fs.readFileSync(path.join(__dirname, 'public', 'index.html')));
}).listen(4400, '127.0.0.1', () => console.log('http://localhost:4400'));
