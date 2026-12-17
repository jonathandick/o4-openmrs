// `o4-assemble serve`: serves a built site at /openmrs/spa/ and passes every other /openmrs/
// request to the OpenMRS backend, so the app and the API share one origin and the session
// cookie works. Plain Node, no packages.
import { createReadStream, existsSync, statSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';

export const spaPath = '/openmrs/spa/';

const contentTypes: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.webmanifest': 'application/manifest+json',
};

/** Content-hashed names never change content, so browsers may keep them. */
const hashedName = /(^|[.-])[0-9a-f]{16,}\.[a-z0-9]+$/;

export interface ServeOptions {
  dir: string;
  port: number;
  backend: URL;
  /** Extra files to answer, by path under /openmrs/spa/ (used by check-config). */
  extra?: Map<string, { type: string; body: Buffer }>;
  /** Answer backend calls with 503 instead of passing them on. */
  noBackend?: boolean;
}

/** The file to answer for a path under /openmrs/spa/: a built file, index.html, or nothing. */
export function fileFor(dir: string, relative: string): { file: string } | { status: 403 | 404 } {
  const file = path.resolve(dir, relative);
  if (file !== dir && !file.startsWith(dir + path.sep)) return { status: 403 };
  if (relative !== '' && existsSync(file) && statSync(file).isFile()) return { file };
  // A path with a file extension that does not exist is a missing file, not a page of the app.
  if (path.extname(relative) !== '') return { status: 404 };
  return { file: path.join(dir, 'index.html') };
}

function sendFile(res: http.ServerResponse, file: string): void {
  const name = path.basename(file);
  res.writeHead(200, {
    'Content-Type': contentTypes[path.extname(file)] ?? 'application/octet-stream',
    'Content-Length': statSync(file).size,
    'Cache-Control': hashedName.test(name) ? 'public, max-age=31536000, immutable' : 'no-cache',
  });
  createReadStream(file).pipe(res);
}

function proxy(req: http.IncomingMessage, res: http.ServerResponse, backend: URL): void {
  const upstream = http.request(
    {
      protocol: backend.protocol,
      hostname: backend.hostname,
      port: backend.port,
      method: req.method,
      path: req.url,
      headers: { ...req.headers, host: backend.host },
    },
    (answer) => {
      res.writeHead(answer.statusCode ?? 502, answer.headers);
      answer.pipe(res);
    },
  );
  upstream.on('error', (error) => {
    if (!res.headersSent) res.writeHead(502, { 'Content-Type': 'text/plain' });
    res.end(`Backend not reachable at ${backend.href}: ${error.message}`);
  });
  req.pipe(upstream);
}

export function createServer(options: ServeOptions): http.Server {
  const dir = path.resolve(options.dir);
  if (!existsSync(path.join(dir, 'index.html'))) {
    throw new Error(`${dir} holds no built site (no index.html)`);
  }
  const handle = (req: http.IncomingMessage, res: http.ServerResponse): void => {
    const pathname = new URL(req.url ?? '/', 'http://localhost').pathname;
    if (
      pathname === '/' ||
      pathname === '/openmrs' ||
      pathname === '/openmrs/' ||
      pathname === '/openmrs/spa'
    ) {
      res.writeHead(302, { Location: spaPath }).end();
    } else if (pathname.startsWith(spaPath)) {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405).end('Method not allowed');
        return;
      }
      let relative: string;
      try {
        relative = decodeURIComponent(pathname.slice(spaPath.length));
      } catch {
        res.writeHead(400).end('Bad path');
        return;
      }
      const extra = options.extra?.get(relative);
      if (extra !== undefined) {
        res
          .writeHead(200, { 'Content-Type': extra.type, 'Cache-Control': 'no-store' })
          .end(extra.body);
        return;
      }
      const found = fileFor(dir, relative);
      if ('status' in found)
        res.writeHead(found.status).end(found.status === 404 ? 'Not found' : 'Forbidden');
      else sendFile(res, found.file);
    } else if (pathname.startsWith('/openmrs/')) {
      if (options.noBackend === true) {
        res.writeHead(503, { 'Content-Type': 'text/plain' }).end('No backend in this check');
      } else {
        proxy(req, res, options.backend);
      }
    } else {
      res.writeHead(404).end('Not found');
    }
  };
  return http.createServer((req, res) => {
    try {
      handle(req, res);
    } catch (error) {
      // For example the built folder was removed while serving. Answer, do not stop.
      console.error(error);
      if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'text/plain' });
      res.end('The server could not answer this request');
    }
  });
}

export function listen(server: http.Server, port: number): Promise<number> {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, () => {
      const address = server.address();
      resolve(typeof address === 'object' && address !== null ? address.port : port);
    });
  });
}
