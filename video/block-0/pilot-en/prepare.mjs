import { execFileSync } from 'node:child_process';
import { copyFile, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { configureTimeline } from '../../_shared/pilot-en/timeline.mjs';

export default async function prepare(target, video, captures) {
  if (!captures) throw new Error('Capture the English credit calculator first');
  const { rects } = JSON.parse(await readFile(join(captures, 'geometry.json'), 'utf8'));
  const states = ['initial', 'calculated', 'invalid-term', 'error'];
  await Promise.all(states.map((state) =>
    copyFile(join(captures, state + '.png'), join(target, 'assets/rec', state + '.png')),
  ));

  const sceneData = JSON.parse(await readFile(join(target, 'scenes.json'), 'utf8'));
  for (const { n } of sceneData.filter((scene) => scene.audio)) {
    execFileSync(process.execPath, [
      join(target, 'tools/json2js.mjs'), 'align',
      join(target, 'assets/vo', `scene-${n}.alignment.json`), String(n).padStart(2, '0'),
    ]);
  }

  const scene = join(target, 'compositions', 'scene-01.html');
  const layout = Object.entries(rects).map(([name, { x, y, w, h }]) =>
    [name, { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) }],
  );
  let html = await readFile(scene, 'utf8');
  html = html
    .replace(/^\s*<video id="scene-01-rec-calc"[^\n]+\n/m, '\n')
    .replace(/^\s*const VIDEO_DURATION = .+\n\s*if \(Math.abs\(VIDEO_DURATION[^\n]+\n/m, '\n')
    .replace(/        const clicks = \[[\s\S]*?        const pulses = /,
      `        const boxes = ${JSON.stringify(Object.fromEntries(layout))};
        const centre = (r) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
        const button = centre(boxes.button);
        const clicks = [
          { t: firstClick, ...button },
          { t: fieldClick, ...centre(boxes.term) },
          { t: errorClick, ...button },
        ];
        const hover = [clicks[0], ...clicks.slice(1).flatMap((c) => [{ ...c, t: c.t - 1 }, c])];
        const scr = Kit.screen(S, { parent: s1, x: 40, y: 210, w: 1840, h: 615,
          natural: { w: 1920, h: 1080 }, from: button, clicks: hover,
          camera: [{ t: 0, cx: 960, cy: 485, scale: 1, dur: 0, protect: [boxes.form, boxes.result] }],
          src: "assets/rec/initial.png", alt: "English credit calculator" });
        for (const [name, at] of [
          ["calculated", firstClick], ["invalid-term", S.end("ввёл неверный срок")], ["error", errorClick],
        ]) {
          const state = new Image();
          state.src = "assets/rec/" + name + ".png";
          state.style.cssText = "position:absolute;inset:0;width:100%;height:100%";
          scr.layer.insertBefore(state, scr.layer.querySelector(".k-cg"));
          gsap.set(state, { autoAlpha: 0 });
          S.tl.set(state, { autoAlpha: 1 }, at);
        }
        const pulses = `)
    .replace('paymentFrame.className = "sc-payment";', `paymentFrame.className = "sc-payment";
        const { x, y, w, h } = boxes.payment;
        Object.assign(paymentFrame.style, {
          left: x - 12 + "px", top: y - 9 + "px", width: w + 24 + "px", height: h + 18 + "px",
        });`);
  await writeFile(scene, html);
  await configureTimeline(target, video);
}
