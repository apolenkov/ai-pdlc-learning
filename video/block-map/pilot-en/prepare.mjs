import { execFileSync } from 'node:child_process';
import { copyFile, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

function bounds(...rects) {
  const x = Math.min(...rects.map((r) => r.x));
  const y = Math.min(...rects.map((r) => r.y));
  return {
    x, y,
    w: Math.max(...rects.map((r) => r.x + r.w)) - x,
    h: Math.max(...rects.map((r) => r.y + r.h)) - y,
  };
}

function dimensions({ width, height }) {
  return { w: width, h: height };
}

function camera({ width, height }, viewWidth, windowHeight, rect, limit = Infinity) {
  const viewHeight = Math.min(Math.round(height * viewWidth / width), windowHeight - 42);
  const margin = 24;
  return {
    cx: rect.x + rect.w / 2,
    cy: rect.y + rect.h / 2,
    scale: Math.max(1, Math.min(
      limit,
      width / (rect.w + margin),
      width * viewHeight / viewWidth / (rect.h + margin),
    )),
    protect: [rect],
  };
}

export default async function prepare(target, video, captures) {
  if (!captures) throw new Error('Provide the block-map capture directory');
  const geometry = JSON.parse(await readFile(join(captures, 'geometry.json'), 'utf8'));
  const { durationMs, partCutsMs, partHoldMs } = JSON.parse(await readFile(join(video, 'pilot-en/timing.json'), 'utf8'));
  const names = ['map', 'howto', 's1-git-top'];
  await Promise.all(names.map((name) => copyFile(join(captures, name + '.png'), join(target, 'assets/page', name + '.png'))));
  for (const n of ['0m', '0', '1', '2', '3', '4', '5', '6']) {
    execFileSync(process.execPath, [join(target, 'tools/json2js.mjs'), 'align',
      join(target, 'assets/vo', `scene-${n}.alignment.json`), n.padStart(2, '0')]);
  }

  const map = geometry.map.rects;
  const route = geometry['s1-git-top'].rects;
  const help = geometry.howto.rects;
  route.ahead = bounds(route.ahead, route.last);
  route.numbers = bounds(route.current, route.ahead);
  const heading = (r, w) => ({ ...r, w });
  map.branchHeading = { x: map.branchA.x, y: map.branchA.y - 47, w: map.branchB.x + map.branchB.w - map.branchA.x, h: 38 };
  const mapCamera = (rect, limit) => camera(geometry.map, 1798, 790, rect, limit);
  const featured = bounds(map.first, map.markdown);
  const info = {
    map, route, help, mapSize: dimensions(geometry.map),
    routeCamera: camera(geometry['s1-git-top'], 1798, 232, bounds(route.menu, route.route)),
    groups: {
      card: map.first,
      facts: { gain: map.gain, before: map.before, who: map.who, film: map.film },
      groups: [heading(map.prepHeading, 140), heading(map.courseHeading, 140), heading(map.developmentHeading, 150)],
      prep: mapCamera({ ...map.prep, h: map.first.y + map.first.h - map.prep.y }),
      practice: mapCamera({ ...map.course, h: map.requirements.y + map.requirements.h - map.course.y }),
      development: mapCamera(map.development),
      row: mapCamera(featured),
    },
    start: mapCamera(featured),
    startCards: [map.markdown, map.requirements].map((card) => camera(geometry.map, 778, 790, card)),
    context: mapCamera(map.context, 2.8),
    branches: mapCamera(bounds(map.branchA, map.branchB, map.branchHeading)),
    helpOverview: camera(geometry.howto, 1798, 610, bounds(help.heading, help.cards)),
    helpBack: camera(geometry.howto, 1798, 610, help.back, 1.8),
  };
  const index = join(target, 'index.html');
  let html = await readFile(index, 'utf8');
  html = html.replace('<script>window.KIT_SCENES', `<script>window.MAP_CAPTURE = ${JSON.stringify(info)};</script>\n    <script>window.KIT_SCENES`);
  // The five full-screen part titles occupy a dedicated pause between narration scenes.
  html = html.replace(/(<div id="scene-([\da-z]+)"[^>]*data-start=")([\d.]+)(" data-duration=")([\d.]+)"/g,
    (element, prefix, id, start, durationAttribute, duration) => {
      const title = /^t([1-5])$/.exec(id);
      const at = title ? partCutsMs[Number(title[1]) - 1] : Math.round(Number(start) * 1000);
      const previous = partCutsMs.filter((cut) => title ? cut < at : cut <= at).length;
      const length = title ? partHoldMs / 1000 : duration;
      return `${prefix}${(at + previous * partHoldMs) / 1000}${durationAttribute}${length}"`;
    });
  const total = (durationMs + partCutsMs.length * partHoldMs) / 1000;
  html = html.replace('data-duration="107.5"', `data-duration="${total}"`).replaceAll('duration: 107.5', `duration: ${total}`);
  await writeFile(index, html);
  for (const n of partCutsMs.keys()) {
    const path = join(target, 'compositions', `scene-t${n + 1}.html`);
    const source = await readFile(path, 'utf8');
    const hold = partHoldMs / 1000;
    await writeFile(path, source.replace('data-duration="2"', `data-duration="${hold}"`).replace('DURATION = 2;', `DURATION = ${hold};`));
  }
}
