import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { buildLearningSite } from './build-learning-pages.ts';
import { pageOutputPaths, retiredPageRedirects } from './pages-route-manifest.ts';
import { SITE_FILE_LIST } from './site-file-list.ts';

const walk = async (directory: string): Promise<string[]> =>
  (
    await Promise.all(
      (await readdir(directory, { withFileTypes: true })).map(async (entry) => {
        const path = join(directory, entry.name);
        return entry.isDirectory() ? walk(path) : [path];
      }),
    )
  ).flat();

await test('retired public addresses redirect to the correct locale home and keep fragments', async (t) => {
  const output = await mkdtemp(join(tmpdir(), 'retired-locale-routes-'));
  t.after(() => rm(output, { recursive: true, force: true }));
  await buildLearningSite(output);

  assert.deepEqual(
    retiredPageRedirects.map(({ outputPath }) => outputPath),
    ['environment-scales.html', 'environment-contours.html'],
  );
  for (const { outputPath } of retiredPageRedirects) {
    const variants = [
      { path: outputPath, locale: 'ru', target: '/ai-pdlc-learning-site/ru/' },
      { path: `en/${outputPath}`, locale: 'en', target: '/ai-pdlc-learning-site/en/' },
      { path: `ru/${outputPath}`, locale: 'ru', target: '/ai-pdlc-learning-site/ru/' },
      { path: `he/${outputPath}`, locale: 'he', target: '/ai-pdlc-learning-site/he/' },
    ] as const;
    for (const variant of variants) {
      const stub = await readFile(join(output, variant.path), 'utf8');
      assert.match(stub, new RegExp(`<html\\b[^>]*\\blang="${variant.locale}"`, 'u'), variant.path);
      assert.doesNotMatch(
        stub,
        /Среда\s+и\s+контуры|environment-data|environment\.css/u,
        variant.path,
      );

      const pageUrl = new URL(`https://apolenkov.github.io/ai-pdlc-learning-site/${variant.path}`);
      const refreshTarget = /<meta http-equiv="refresh" content="0;url=([^"]+)"/u.exec(stub)?.[1];
      if (!refreshTarget) throw new Error(`${variant.path}: missing meta refresh target`);
      assert.equal(new URL(refreshTarget, pageUrl).pathname, variant.target);

      const script = /<script>([\s\S]*?)<\/script>/u.exec(stub)?.[1] ?? '';
      const scriptTarget =
        /new URL\("([^"]+)"/u.exec(script)?.[1] ??
        /location\.replace\("([^"]+)"/u.exec(script)?.[1];
      if (!scriptTarget || !script.includes('location.replace'))
        throw new Error(`${variant.path}: missing scripted redirect`);
      assert.equal(new URL(scriptTarget, pageUrl).pathname, variant.target);
      assert.match(script, /location\.hash/u, `${variant.path}: keep fragments`);

      if (variant.locale === 'en') {
        assert.match(
          stub,
          /<title>This section has moved · AI PDLC Learning<\/title>/u,
          variant.path,
        );
        assert.match(stub, /Open the English home page/u, variant.path);
      } else if (variant.locale === 'he') {
        assert.match(stub, /dir="rtl"/u, variant.path);
        assert.match(stub, /לדף הבית בעברית/u, variant.path);
      } else {
        assert.match(stub, /<title>Страница на русском · AI PDLC Learning<\/title>/u, variant.path);
        assert.match(stub, /Открыть русскую главную страницу/u, variant.path);
      }
    }
    assert.ok(!(SITE_FILE_LIST as readonly string[]).includes(outputPath), outputPath);
    assert.ok(!(pageOutputPaths as readonly string[]).includes(outputPath), outputPath);
  }

  const files = await walk(output);
  for (const asset of ['environment.css', 'environment-data.json'])
    assert.ok(!files.some((file) => file.endsWith(asset)), `${asset} is not published`);
});
