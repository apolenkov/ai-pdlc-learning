import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname } from 'node:path';
import { resolveRequest, send } from './preview-pages.ts';

export const MIME: Readonly<Record<string, string>> = {
  '.mp4': 'video/mp4',
  '.vtt': 'text/vtt; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
};

function rangeOf(header: string | undefined, size: number) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header ?? '');
  if (!match || (!match[1] && !match[2])) return;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
  if (Number.isSafeInteger(start) && Number.isSafeInteger(end) && start <= end && end < size) {
    return { start, end };
  }
}

export async function media(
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
  // send closes the file when the client drops the connection (a player that seeks does this often)
  // and ends the connection when the file cannot be read.
  else send(createReadStream(file, range), response);
}
