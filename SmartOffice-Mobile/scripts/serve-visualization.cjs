// Máy chủ cho mô hình văn phòng 3D (visualization/). KHÔNG phải Backend: chỉ phục vụ file tĩnh + Three.js,
// và chuyển tiếp /api/* tới Backend thật (cùng origin, không cần mở CORS). Mọi quyền vẫn do Backend kiểm tra (JWT + RBAC).
// Dùng: node scripts/serve-visualization.cjs   → http://127.0.0.1:8090   (VIS_PORT, VIS_HOST, API_URL để đổi)
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..', 'visualization');
const three = path.resolve(__dirname, '..', 'node_modules', 'three');
const port = Number(process.env.VIS_PORT) || 8090;
const host = process.env.VIS_HOST || '127.0.0.1';
const api = new URL(process.env.API_URL || 'http://127.0.0.1:3000');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json' };

function sendFile(res, base, rel) {
  const target = path.resolve(base, `.${rel}`);
  if (target !== base && !target.startsWith(base + path.sep)) { res.writeHead(403); res.end(); return; }
  fs.stat(target, (error, stat) => {
    if (error || !stat.isFile()) { res.writeHead(404); res.end('Not found'); return; }
    res.writeHead(200, { 'Content-Type': types[path.extname(target)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    fs.createReadStream(target).pipe(res);
  });
}

http.createServer((req, res) => {
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400); res.end(); return; }
  if (pathname.startsWith('/api/')) {
    // Chuyển tiếp nguyên vẹn (kể cả Authorization) tới Backend; không đọc/ghi log nội dung hay token.
    const upstream = http.request({ hostname: api.hostname, port: api.port || 80, method: req.method, path: req.url.slice(4),
      headers: { ...req.headers, host: `${api.hostname}:${api.port || 80}` } }, (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
    upstream.on('error', () => { if (!res.headersSent) res.writeHead(502, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: { code: 'BACKEND_UNAVAILABLE', message: 'Không kết nối được Backend.' } })); });
    req.pipe(upstream);
    return;
  }
  if (pathname.startsWith('/vendor/three/')) return sendFile(res, three, pathname.slice('/vendor/three'.length));
  return sendFile(res, root, pathname === '/' ? '/index.html' : pathname);
}).listen(port, host, () => console.log(`Mô hình văn phòng 3D: http://${host}:${port}  (API → ${api.origin})`));
