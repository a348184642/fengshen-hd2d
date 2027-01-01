const http = require('http');
const fs = require('fs');
const path = require('path');

const root = __dirname;
const port = +(process.env.PORT || process.argv[2] || 8099);
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.mp3': 'audio/mpeg',
  '.md': 'text/plain; charset=utf-8',
  '.ico': 'image/x-icon'
};

http.createServer((req, res) => {
  try {
    let rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '');
    if (!rel) rel = 'index.html';
    if (rel.includes('..')) { res.writeHead(403); res.end(); return; }
    const fp = path.join(root, rel);
    if (!fs.existsSync(fp) || !fs.statSync(fp).isFile()) { res.writeHead(404); res.end('404'); return; }
    const ext = path.extname(fp).toLowerCase();
    res.writeHead(200, { 'Content-Type': mime[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    fs.createReadStream(fp).pipe(res);
  } catch (e) {
    res.writeHead(500); res.end('err');
  }
}).listen(port, '0.0.0.0', () => {
  const nets = require('os').networkInterfaces();
  console.log('serving on http://localhost:' + port);
  for (const name of Object.keys(nets)) {
    for (const n of nets[name] || []) {
      if (n.family === 'IPv4' && !n.internal) console.log('  局域网访问(手机同WiFi打开): http://' + n.address + ':' + port + '/');
    }
  }
});
