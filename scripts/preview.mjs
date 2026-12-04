import http from 'node:http';
import { Readable } from 'node:stream';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import worker from '../src/worker.js';
import { makeDatabase } from './sqlite.mjs';

const port = Number(process.env.NOA_PORT || 4173);
const base = `http://127.0.0.1:${port}`;
const mimeTypes = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg' };

const env = {
  DB: makeDatabase('noa-preview.sqlite'), DEMO: '1', ADMIN_TOKEN: 'noa-demo',
  ASSETS: {
    async fetch(request) {
      const path = new URL(request.url).pathname;
      const file = path === '/' ? '/index.html' : path;
      if (!/^\/[a-z-]+\.(html|css|js|png|jpg)$/.test(file)) return new Response('Không tìm thấy', { status: 404 });
      try {
        const content = await readFile(new URL(`../public${file}`, import.meta.url));
        return new Response(content, { headers: { 'Content-Type': mimeTypes[extname(file)] } });
      } catch {
        return new Response('Không tìm thấy', { status: 404 });
      }
    },
  },
};

http.createServer(async (req, res) => {
  try {
    const options = { method: req.method, headers: req.headers };
    if (!['GET', 'HEAD'].includes(req.method)) {
      options.body = Readable.toWeb(req);
      options.duplex = 'half';
    }
    const response = await worker.fetch(new Request(new URL(req.url, base), options), env);
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch {
    res.writeHead(500).end();
  }
}).listen(port, '127.0.0.1', () => console.log(`NOA · ${base} · mã quản trị thử: noa-demo`));
