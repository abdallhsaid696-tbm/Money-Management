// Office view. Run: node office/server.mjs   then open http://127.0.0.1:4141
// Listens on this computer only.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const file = path.join(dir, 'events.jsonl');
const port = Number(process.env.OFFICE_PORT) || 4141;
const js = 'text/javascript; charset=utf-8';
const PAGES = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/?demo': ['index.html', 'text/html; charset=utf-8'],
  '/office.js': ['office.js', js],
  '/vendor/three.bundle.js': ['vendor/three.bundle.js', js],
};

function defaults() {
  const models = {};
  try {
    const d = path.join(dir, '../.claude/agents');
    for (const f of fs.readdirSync(d)) if (!f.endsWith('-plus.md')) models[f.replace('.md', '')] = (fs.readFileSync(path.join(d, f), 'utf8').match(/^model:\s*(\S+)/m) || [])[1]?.replace('claude-opus-5-5', 'opus-5.5').replace('claude-opus-5', 'opus-5') || '';
  } catch {}
  return models;
}
// n is the line's position in the file, so the page can tell which events are new
function events() {
  try {
    const size = fs.statSync(file).size, len = Math.min(size, 400_000), buf = Buffer.alloc(len), fd = fs.openSync(file, 'r');
    fs.readSync(fd, buf, 0, len, size - len); fs.closeSync(fd);
    let at = size - len; const list = [];
    for (const line of buf.toString('latin1').split('\n')) {
      try { list.push({ ...JSON.parse(Buffer.from(line, 'latin1').toString('utf8')), n: at }); } catch {}
      at += line.length + 1;
    }
    return { size, list: list.slice(-1500) };
  } catch { return { size: 0, list: [] }; }
}
http.createServer((q, r) => {
  if (![`127.0.0.1:${port}`, `localhost:${port}`].includes(q.headers.host)) { r.writeHead(403); return r.end(); }
  const head = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:" };
  if (q.url === '/state') { const e = events(); r.writeHead(200, { ...head, 'Content-Type': 'application/json' }); return r.end(JSON.stringify({ models: defaults(), size: e.size, events: e.list })); }
  const page = PAGES[q.url];
  if (page) { r.writeHead(200, { ...head, 'Content-Type': page[1] }); return r.end(fs.readFileSync(path.join(dir, page[0]))); }
  r.writeHead(404, head); r.end();
}).on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? `Port ${port} is busy. The office may already be open.` : e.message); process.exit(1); })
  .listen(port, '127.0.0.1', () => console.log(`Office open: http://127.0.0.1:${port}   (sample activity: http://127.0.0.1:${port}/?demo)`));
