// Мини-сервер для демо-стенда: node dev/server.js → http://localhost:5178/ru/cs2/room/1-demo
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT) || 5178;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.svg': 'image/svg+xml' };

http
  .createServer((req, res) => {
    const urlPath = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (urlPath === '/popup-preview') {
      // Попап с подменённым API расширения
      const html = fs
        .readFileSync(path.join(ROOT, 'src/popup/popup.html'), 'utf8')
        .replace('<head>', '<head><base href="/src/popup/">')
        .replace('<script src="../shared/settings.js">', '<script src="/dev/mock.js"></script><script src="../shared/settings.js">');
      res.writeHead(200, { 'Content-Type': 'text/html', 'Cache-Control': 'no-store' });
      return res.end(html);
    }
    let file = path.join(ROOT, urlPath);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      file = path.join(ROOT, 'dev', 'demo.html'); // SPA-фолбэк: любые /ru/... открывают демо
    }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    fs.createReadStream(file).pipe(res);
  })
  .listen(PORT, () => console.log(`Pulse demo: http://localhost:${PORT}/ru/cs2/room/1-demo`));
