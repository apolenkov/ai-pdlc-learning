import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { readChapters } from '../docs/pages/sdlc-development/guides/assets/video/chapters.ts';
import { parsePilotManifest, type PilotFilm } from './pilot-video-manifest.ts';
import { resolveRequest, serve } from './preview-pages.ts';

const [siteRootArg, pilotRootArg, portArg = '4178'] = process.argv.slice(2);
if (!siteRootArg || !pilotRootArg) {
  throw new Error('Usage: node scripts/pilot-video-preview.mjs <built site> <pilot-out> [port]');
}
const siteRoot = resolve(siteRootArg);
const pilotRoot = resolve(pilotRootArg);
const manifest = parsePilotManifest(await readFile(resolve(pilotRoot, 'manifest.json'), 'utf8'));
const bundled = await build({
  entryPoints: [fileURLToPath(new URL('./pilot-video-client.ts', import.meta.url))],
  bundle: true,
  write: false,
  format: 'esm',
});
const client = bundled.outputFiles[0]?.text;
if (!client) throw new Error('Could not bundle the pilot player');

const routes: Readonly<Record<string, readonly string[]>> = {
  '/': ['landing-route'],
  '/index.html': ['landing-route'],
  '/guides/intent.html': ['intent-overview'],
  '/guides/index.html': ['block-map'],
  '/guides/s1-git.html': ['block-r1'],
  '/guides/p1-zachem.html': ['block-0'],
  '/guides/p3-sdd.html': ['block-sdd', 'block-dark-factory'],
  '/guides/i1-effect.html': ['block-i1'],
  '/guides/i2-bounds.html': ['block-i2'],
  '/guides/i3-plan.html': ['block-i3'],
  '/guides/i4-accept.html': ['block-i4'],
  '/guides/s2-review.html': ['block-r2'],
  '/guides/s3-openspec.html': ['block-r3'],
  '/guides/s4-product.html': ['block-r4'],
  '/guides/s4a-new.html': ['block-r4new'],
  '/guides/s4b-legacy.html': ['block-r4legacy'],
  '/guides/p4-metarepository.html': ['block-p4'],
  '/guides/s4-team.html': ['block-team'],
  '/guides/d1-delivery.html': ['block-delivery'],
};
const MIME: Readonly<Record<string, string>> = {
  '.mp4': 'video/mp4',
  '.vtt': 'text/vtt; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
};

function filmsFor(path: string): PilotFilm[] {
  const route = /^\/(?:en|he)(\/.*)$/.exec(path)?.[1];
  const names = route ? (routes[route] ?? []) : [];
  return names.flatMap((name) => {
    const film = manifest.get(name);
    return film ? [film] : [];
  });
}

function rangeOf(header: string | undefined, size: number) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header ?? '');
  if (!match || (!match[1] && !match[2])) return;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
  if (Number.isSafeInteger(start) && Number.isSafeInteger(end) && start <= end && end < size) {
    return { start, end };
  }
}

async function media(
  root: string,
  path: string,
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  const type = MIME[extname(path)];
  const file = type ? resolveRequest(root, path) : undefined;
  const entry = file ? await stat(file).catch(() => undefined) : undefined;
  if (!file || !type || !entry?.isFile()) {
    response.writeHead(404).end();
    return;
  }
  const size = entry.size;
  const range = rangeOf(request.headers.range, size);
  if (request.headers.range && !range) {
    response.writeHead(416, { 'content-range': `bytes */${size}` }).end();
    return;
  }
  const headers: Record<string, string | number> = {
    'content-type': type,
    'accept-ranges': 'bytes',
    'content-length': size,
  };
  if (range) {
    headers['content-range'] = `bytes ${range.start}-${range.end}/${size}`;
    headers['content-length'] = range.end - range.start + 1;
  }
  response.writeHead(range ? 206 : 200, headers);
  if (request.method === 'HEAD') response.end();
  else
    createReadStream(file, range)
      .on('error', (error) => response.destroy(error))
      .pipe(response);
}

async function handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
  const path = new URL(request.url ?? '/', 'http://127.0.0.1').pathname;
  if (path === '/__film-pilot/player.mjs') {
    response.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8' }).end(client);
    return;
  }
  if (path.startsWith('/__film-pilot/media/')) {
    await media(pilotRoot, path.slice('/__film-pilot/media'.length), request, response);
    return;
  }
  if (MIME[extname(path)] && path.startsWith('/media/')) {
    await media(siteRoot, path, request, response);
    return;
  }
  const films = filmsFor(path);
  if (films.length) {
    const file = resolveRequest(siteRoot, path);
    const page = file && (await readFile(file, 'utf8').catch(() => undefined));
    if (page) {
      let html = page;
      for (const { chapters: override } of films) {
        if (!override) continue;
        const locale = path.startsWith('/he/') ? 'he' : 'en';
        const chapterFile = resolveRequest(pilotRoot, override[locale]);
        const chapters = chapterFile && readChapters(await readFile(chapterFile, 'utf8'));
        const element = new RegExp(`(<script [^>]*id="${override.id}"[^>]*>)[^<]*(</script>)`);
        if (!chapters || !element.test(html)) throw new Error(`Invalid pilot chapters for ${path}`);
        const json = JSON.stringify(chapters).replaceAll('<', '\\u003c');
        html = html.replace(
          element,
          (_whole, opening: string, closing: string) => opening + json + closing,
        );
      }
      const config = JSON.stringify(films).replaceAll('<', '\\u003c');
      const overlay = `<script type="application/json" id="course-film-pilot">${config}</script><script type="module" src="/__film-pilot/player.mjs"></script>`;
      response
        .writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
        .end(html.replace('</body>', overlay + '</body>'));
      return;
    }
  }
  await serve(siteRoot, request, response);
}

createServer((request, response) => {
  handle(request, response).catch((error: unknown) =>
    response.destroy(error instanceof Error ? error : new Error(String(error))),
  );
}).listen(Number(portArg), '127.0.0.1', () => {
  process.stdout.write(`Pilot preview at http://127.0.0.1:${portArg}/en/\n`);
});
