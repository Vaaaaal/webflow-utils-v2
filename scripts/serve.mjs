// Serveur statique minimal pour tester les pages de test/ en local.
//   npm run serve   →   http://localhost:4173/test/
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const PORT = Number(process.env.PORT) || 4173;
const ROOT = process.cwd();
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.txt': 'text/plain' };

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    let file = path.join(ROOT, decodeURIComponent(url.pathname));
    if (!file.startsWith(ROOT)) return res.writeHead(403).end();
    // Page rendue côté serveur (ex. émulation de la pagination Webflow) :
    // test/x.html servi par test/x.html.mjs → export default (url) => html
    if (!fs.existsSync(file) && fs.existsSync(file + '.mjs')) {
      const { default: render } = await import(pathToFileURL(file + '.mjs').href + '?t=' + Date.now());
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(render(url));
    }
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!fs.existsSync(file)) return res.writeHead(404).end('Not found');
    res.writeHead(200, { 'Content-Type': (TYPES[path.extname(file)] || 'application/octet-stream') + '; charset=utf-8' });
    fs.createReadStream(file).pipe(res);
  })
  .listen(PORT, () => console.log(`http://localhost:${PORT}/test/`));
