import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildFreezeFilter, runFfmpeg } from './retime-engine.ts';

const REC = dirname(fileURLToPath(import.meta.url));
const ENCODING = [
  '-c:v',
  'libx264',
  '-crf',
  '14',
  '-preset',
  'medium',
  '-pix_fmt',
  'yuv420p',
  '-r',
  '30',
  '-an',
];

function freeze(name: string, at: number, hold: number): void {
  const filter = buildFreezeFilter(at, hold);
  runFfmpeg([
    '-i',
    join(REC, `${name}.mp4`),
    '-filter_complex',
    filter,
    '-map',
    '[v]',
    ...ENCODING,
    join(REC, `${name}.retimed.mp4`),
  ]);
}

function concatenateCopies(): void {
  const filter =
    '[0:v]fps=30,trim=0:9.3,setpts=PTS-STARTPTS[a];' +
    '[1:v]fps=30,trim=1.0:4.5,setpts=PTS-STARTPTS[b];' +
    '[a][b]concat=n=2:v=1:a=0[v]';
  runFfmpeg([
    '-i',
    join(REC, 'scene-02-copies.mp4'),
    '-i',
    join(REC, 'scene-02-edit.mp4'),
    '-filter_complex',
    filter,
    '-map',
    '[v]',
    ...ENCODING,
    join(REC, 'scene-02-copies.retimed.mp4'),
  ]);
}

function duration(video: string): string {
  return execFileSync(
    'ffprobe',
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', video],
    { encoding: 'utf8' },
  ).trim();
}

function main(): void {
  freeze('scene-03-init', 1.8, 1.97);
  freeze('scene-03-commit', 2.9, 5.17);
  freeze('scene-04-graph', 6.3, 2.63);
  concatenateCopies();

  for (const name of ['scene-03-init', 'scene-03-commit', 'scene-04-graph', 'scene-02-copies']) {
    const video = join(REC, `${name}.retimed.mp4`);
    runFfmpeg(['-i', video, '-frames:v', '1', join(REC, `${name}.retimed.first.png`)]);
    console.log(name, duration(video));
  }
  for (const name of ['scene-02-newfolder', 'scene-04-diff']) {
    runFfmpeg(['-i', join(REC, `${name}.mp4`), '-frames:v', '1', join(REC, `${name}.first.png`)]);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
