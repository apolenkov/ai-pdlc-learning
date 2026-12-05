import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const fps = 30;
const partTitleFrames = 45;

export async function readTimeline(video, localNarration) {
  const readJson = async (...path) => JSON.parse(await readFile(join(video, ...path), 'utf8'));
  const original = await readJson('film', 'scenes.json');
  const config = await readJson('pilot-en', 'timeline.json');
  const narration = original.filter((scene) => scene.audio);
  const russian = [0];
  for (const scene of narration) russian.push(russian.at(-1) + Math.round(scene.duration * fps));
  const cuts = localNarration?.cuts ?? config.englishSceneCutsFrames;
  const english = cuts === undefined
    ? undefined
    : [0, ...cuts, localNarration?.frames ?? russian.at(-1)];
  if (english && (english.length !== russian.length ||
      english.some((frame, i) => !Number.isInteger(frame) || (i > 0 && frame <= english[i - 1])))) {
    throw new Error('English scene boundaries must match the source scene count and order');
  }
  const titles = new Set(original.filter((scene) => scene.overlay).map((scene) => scene.of));
  const scenes = [];
  let position = 0;
  for (const [index, scene] of narration.entries()) {
    const title = titles.has(scene.n) ? `t${scene.n}` : undefined;
    const titleStart = position;
    if (title) position += partTitleFrames;
    const ru = [russian[index], russian[index + 1]];
    const en = english ? [english[index], english[index + 1]] : undefined;
    // Silence in each track separates all adjacent scenes, including those with very short source gaps.
    const frames = Math.max(ru[1] - ru[0], en ? en[1] - en[0] : 0) + 2;
    scenes.push({ id: String(scene.n).padStart(2, '0'), title, titleStart, start: position, frames, ru, en });
    position += frames;
  }
  return { fps, partTitleFrames, frames: position, scenes, chapterLeadFrames: config.chapterLeadFrames };
}

function seconds(frames) {
  return String(Number((frames / fps).toFixed(8)));
}

export async function configureTimeline(target, video, capture) {
  const narration = capture
    ? await readFile(join(capture, 'local-narration.json'), 'utf8').then(JSON.parse, (error) => {
        if (error.code !== 'ENOENT') throw error;
      })
    : undefined;
  const timeline = await readTimeline(video, narration);
  const byId = new Map();
  for (const scene of timeline.scenes) {
    byId.set(scene.id, { start: scene.start, duration: scene.frames });
    if (scene.title) byId.set(scene.title, { start: scene.titleStart, duration: partTitleFrames });
  }
  const index = join(target, 'index.html');
  const source = await readFile(index, 'utf8');
  const html = source
    .replace(/(id="root"[^>]*data-duration=")[\d.]+"/, `$1${seconds(timeline.frames)}"`)
    .replace(/(<div id="scene-([\da-z]+)"[^>]*data-start=")[\d.]+(" data-duration=")[\d.]+"/g,
      (original, first, id, last) => {
        const entry = byId.get(id);
        return entry ? `${first}${seconds(entry.start)}${last}${seconds(entry.duration)}"` : original;
      });
  await writeFile(index, html);
  for (const [id, { duration }] of byId) {
    const file = join(target, 'compositions', `scene-${id}.html`);
    const html = await readFile(file, 'utf8');
    let updated = html.replace(/(data-composition-id="scene-[\da-z]+"[^>]*data-duration=")[\d.]+"/, `$1${seconds(duration)}"`);
    if (id.startsWith('t')) updated = updated.replace(/(DURATION\s*=\s*)2\b/, `$1${seconds(duration)}`);
    await writeFile(file, updated);
  }
  await writeFile(join(target, 'pilot-timeline.json'), JSON.stringify(timeline, null, 2) + '\n');
}
