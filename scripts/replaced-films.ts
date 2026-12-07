// The first renders of the lesson and landing films. Their players now open the course films, so the build
// still verifies the downloaded files and uses them to assemble the pages, but does not publish them.
// All of them stay in the media release.
import { rm } from 'node:fs/promises';
import { resolve } from 'node:path';

import { GUIDE_VIDEOS, readVideoManifest } from './guide-video.ts';
import { LANDING_VIDEO, readLandingVideoManifest } from './landing-video.ts';

export async function replacedFilms(root: string): Promise<string[]> {
  const files = new Set<string>();
  for (const spec of GUIDE_VIDEOS) {
    const manifest = await readVideoManifest(root, spec);
    for (const video of [manifest, manifest.localized?.en?.video])
      if (video) files.add(`media/guides/assets/video/${video.file}`);
  }
  const landing = await readLandingVideoManifest(root);
  for (const video of [landing, landing.localized?.en?.video])
    if (video) files.add(`${LANDING_VIDEO.outputDir}/${video.file}`);
  return [...files];
}

export async function dropReplacedFilms(site: string, root: string): Promise<void> {
  for (const file of await replacedFilms(root)) await rm(resolve(site, file), { force: true });
}
