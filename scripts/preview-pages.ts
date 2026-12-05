import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PUBLIC_BASE_PATH } from './bilingual-locales.ts';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
export const DEFAULT_PORT = 4177;

const CONTENT_TYPES: Readonly<Record<string, string>> = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.gif': 'image/gif',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.json': 'application/json; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
  '.txt': 'text/plain; charset=utf-8',
  '.vtt': 'text/vtt; charset=utf-8',
  '.woff2': 'font/woff2',
  '.xml': 'application/xml; charset=utf-8',
};

/** Drop `basePath` (for example `/ai-pdlc-learning/`) from the front of a request path, if present. */
const withoutBase = (pathname: string, basePath: string): string => {
  const base = basePath.replace(/\/$/u, '');
  if (!base) return pathname;
  if (pathname === base) return '/';
  return pathname.startsWith(`${base}/`) ? pathname.slice(base.length) : pathname;
};

/** One `bytes=start-end` range of a file of `size` bytes, or undefined when it is absent or unusable. */
export const parseRange = (
  header: string | undefined,
  size: number,
): { start: number; end: number } | undefined => {
  const match = header ? /^bytes=(\d*)-(\d*)$/u.exec(header.trim()) : null;
  if (!match || (!match[1] && !match[2])) return undefined;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  return start <= end && start < size ? { start, end } : undefined;
};

/**
 * Map a request path to a file inside `siteDir`; anything that escapes it is refused. With a
 * `basePath` the site also answers under that prefix, as GitHub Pages serves it.
 */
export const resolveRequest = (
  siteDir: string,
  pathname: string,
  basePath = '',
): string | undefined => {
  const decoded = withoutBase(decodeURIComponent(pathname), basePath);
  const target = resolve(siteDir, `.${decoded.endsWith('/') ? `${decoded}index.html` : decoded}`);
  return target.startsWith(siteDir + sep) ? target : undefined;
};

export const serve = async (
  siteDir: string,
  request: IncomingMessage,
  response: ServerResponse,
  basePath = '',
): Promise<void> => {
  const file = resolveRequest(
    siteDir,
    new URL(request.url ?? '/', 'http://localhost').pathname,
    basePath,
  );
  const entry = file ? await stat(file).catch(() => undefined) : undefined;
  if (!file || !entry?.isFile()) {
    response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Not found');
    return;
  }
  const headers = {
    'accept-ranges': 'bytes',
    'content-type': CONTENT_TYPES[extname(file)] ?? 'application/octet-stream',
  };
  // Video players seek with Range requests; one range is enough for them.
  const range = parseRange(request.headers.range, entry.size);
  if (request.headers.range && !range) {
    response.writeHead(416, { 'content-range': `bytes */${entry.size}` }).end();
    return;
  }
  if (range) {
    response.writeHead(206, {
      ...headers,
      'content-length': range.end - range.start + 1,
      'content-range': `bytes ${range.start}-${range.end}/${entry.size}`,
    });
    createReadStream(file, range).pipe(response);
    return;
  }
  response.writeHead(200, { ...headers, 'content-length': entry.size });
  createReadStream(file).pipe(response);
};

export const startPreview = (siteDir: string, port: number, basePath = '') =>
  createServer((request, response) => {
    serve(siteDir, request, response, basePath).catch((error: unknown) => {
      response.destroy(error instanceof Error ? error : new Error(String(error)));
    });
  }).listen(port, '127.0.0.1');

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const siteDir = resolve(ROOT, process.env.PAGES_OUTPUT_DIR || 'dist/site');
  const port = Number(process.env.PORT || DEFAULT_PORT);
  // The built pages link to /ai-pdlc-learning/…, as on GitHub Pages.
  startPreview(siteDir, port, PUBLIC_BASE_PATH);
  process.stdout.write(
    `Preview of ${siteDir}: http://127.0.0.1:${port}${PUBLIC_BASE_PATH} (run npm run build:site first)\n`,
  );
}
