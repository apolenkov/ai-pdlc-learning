import { createReadStream, type ReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { pipeline } from 'node:stream';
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
  '.m3u8': 'application/vnd.apple.mpegurl',
  '.mp4': 'video/mp4',
  '.txt': 'text/plain; charset=utf-8',
  '.vtt': 'text/vtt; charset=utf-8',
  '.woff2': 'font/woff2',
  '.xml': 'application/xml; charset=utf-8',
};

/** Drop `basePath` (for example `/ai-pdlc-learning-site/`) from the front of a request path, if present. */
const withoutBase = (pathname: string, basePath: string): string => {
  const base = basePath.replace(/\/$/u, '');
  if (!base) return pathname;
  if (pathname === base) return '/';
  return pathname.startsWith(`${base}/`) ? pathname.slice(base.length) : pathname;
};

/**
 * One `bytes=start-end` range of a file of `size` bytes. A header the preview does not serve
 * (absent, another unit, several ranges, malformed) gives undefined, and the whole file is sent
 * with 200, as RFC 9110 allows. A well-formed range outside the file is 'unsatisfiable' (416).
 */
export const parseRange = (
  header: string | undefined,
  size: number,
): { start: number; end: number } | 'unsatisfiable' | undefined => {
  const match = header ? /^bytes=(\d*)-(\d*)$/u.exec(header.trim()) : null;
  if (!match || (!match[1] && !match[2])) return undefined;
  if (!match[1]) {
    const suffix = Number(match[2]);
    return suffix > 0 && size > 0
      ? { start: Math.max(0, size - suffix), end: size - 1 }
      : 'unsatisfiable';
  }
  const start = Number(match[1]);
  if (match[2] && Number(match[2]) < start) return undefined;
  if (start >= size) return 'unsatisfiable';
  return { start, end: match[2] ? Math.min(Number(match[2]), size - 1) : size - 1 };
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

/**
 * Pipe a file to the response. The file is closed when the client drops the connection, and a read
 * error after the headers ends the connection instead of hanging it.
 */
export const send = (stream: ReadStream, response: ServerResponse): void => {
  // The client may leave while the file is being opened; pipeline refuses a closed response.
  if (response.destroyed) {
    // A file that fails to open still reports its error, and nothing else listens for it here.
    stream.on('error', () => undefined);
    stream.destroy();
  } else pipeline(stream, response, () => undefined);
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
  // RFC 9110 defines Range for GET only; any other method gets the whole response.
  const range =
    request.method === 'GET' ? parseRange(request.headers.range, entry.size) : undefined;
  if (range === 'unsatisfiable') {
    response.writeHead(416, { 'content-range': `bytes */${entry.size}` }).end();
    return;
  }
  if (range) {
    response.writeHead(206, {
      ...headers,
      'content-length': range.end - range.start + 1,
      'content-range': `bytes ${range.start}-${range.end}/${entry.size}`,
    });
    send(createReadStream(file, range), response);
    return;
  }
  response.writeHead(200, { ...headers, 'content-length': entry.size });
  // A HEAD answer has the headers of the GET answer and no body: the file is not opened.
  if (request.method === 'HEAD') response.end();
  else send(createReadStream(file), response);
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
  // The built pages link to /ai-pdlc-learning-site/…, as on GitHub Pages.
  startPreview(siteDir, port, PUBLIC_BASE_PATH);
  process.stdout.write(
    `Preview of ${siteDir}: http://127.0.0.1:${port}${PUBLIC_BASE_PATH} (run npm run build:site first)\n`,
  );
}
