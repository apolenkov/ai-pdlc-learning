import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { FORBIDDEN_TEXT, publishedTextProblems } from './published-text.ts';
import { fileRequests, MEDIA_RELEASE, outsideRequests } from './site-requests.ts';

// Synthetic hosts only: the guard is about the shape of a request, not about a real address.
const OUT = 'https://cdn.example.invalid/x';
const FILM = `${MEDIA_RELEASE}0123456789ab-block-1.mp4`;

// An invented word, not a real company, product or model: only its hash goes into a fixture.
const INVENTED_WORD = 'quibblewump';
const fingerprintOf = (word: string): string => createHash('sha256').update(word).digest('hex');

// A scratch repository must not inherit the repository of a running hook.
const withoutGit = (): NodeJS.ProcessEnv =>
  Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')));

// Every child gets a temp HOME and no inherited fingerprint settings.
const runSiteCheck = (site: string, home: string, fingerprints: string, stoplist?: string) => {
  const env: NodeJS.ProcessEnv = { ...process.env, HOME: home };
  delete env.CORP_GUARD_FINGERPRINTS;
  delete env.CORP_GUARD_STOPLIST;
  env.CORP_GUARD_FINGERPRINTS = fingerprints;
  if (stoplist) env.CORP_GUARD_STOPLIST = stoplist;
  return spawnSync(
    process.execPath,
    ['--experimental-strip-types', join(import.meta.dirname, 'check-published-site.ts'), site],
    { encoding: 'utf8', env },
  );
};

await test('each way a page can load an outside file is caught', () => {
  const cases: [string, string][] = [
    ['a.html', `<img src="${OUT}.png">`],
    ['a.html', `<img src='${OUT}.png'>`],
    ['a.html', `<img src=${OUT}.png alt="">`],
    // The desktop candidate of a responsive image, not only the first one.
    ['a.html', `<img src="local.png" srcset="local-600.webp 600w, ${OUT}-1200.webp 1200w">`],
    // A quoted «>» does not end the tag before the srcset.
    ['a.html', `<img alt="score > baseline" srcset="local.webp 1x, ${OUT}.webp 2x">`],
    ['a.html', `<picture><source srcset="${OUT}.avif"></picture>`],
    ['a.html', `<video poster="${OUT}.jpg"></video>`],
    // The player copies data-file into video.src.
    ['a.html', `<div class="lesson-video" data-file="${OUT}.mp4"></div>`],
    ['a.html', `<link rel="stylesheet" href="//cdn.example.invalid/s.css">`],
    ['a.html', `<link rel="preload" as="image" imagesrcset="${OUT}.webp 1x">`],
    ['a.html', `<object data="${OUT}.pdf"></object>`],
    ['a.html', `<div style="background:url(${OUT}.png)"></div>`],
    ['a.html', `<style>@import "${OUT}.css";</style>`],
    ['a.html', `<script>fetch("${OUT}.json")</script>`],
    // Root-relative and climbing paths leave the Pages project root.
    ['a.html', `<img src="/assets/a.png">`],
    ['guides/a.html', `<img src="../../a.png">`],
    ['a.svg', `<svg><image href="${OUT}.png"/></svg>`],
    ['a.css', `.x{background:url("${OUT}.png")}`],
    ['a.css', `.x{background:url(/assets/poster.jpg)}`],
    // A release prefix that normalises into another release.
    ['a.css', `.x{background:url("${MEDIA_RELEASE}../old-release/poster.jpg")}`],
    ['a.js', `const data = await fetch('${OUT}.json');`],
    ['a.js', `import(\`${OUT}.js\`);`],
    ['a.js', `import "${OUT}.js";`],
    ['a.js', `import { x } from '${OUT}.js';`],
    ['a.js', `xhr.open('GET', "${OUT}.json");`],
    ['a.js', `img.src = '${OUT}.png';`],
    // A screenshot field the renderer turns into src and srcset.
    ['a.js', `const shot = { src: "${OUT}.png", alt: "" };`],
    // Markup built in a script string.
    ['a.js', `el.innerHTML = \`<img src="${OUT}.png">\`;`],
    // An event handler is script.
    ['a.html', `<img src="local.png" onload="fetch('${OUT}.json')">`],
    // A run-time file name after a literal host still goes to that host.
    ['a.js', `fetch(\`https://cdn.example.invalid/\${filename}\`);`],
    // Encoded parent segments resolve above the Pages project root, as the browser reads them.
    ['guides/a.html', `<img src="%2e%2e/%2e%2e/a.png">`],
    ['guides/a.css', `.x{background:url(%2E%2E/%2e%2e/a.png)}`],
    // A root path from a script leaves the project root too.
    ['a.js', `const catalog = await fetch("/assets/catalog.json");`],
    ['a.js', `const shot = { src: '/assets/a.png' };`],
    // Character references are decoded before the handler runs.
    ['a.html', `<img src="local.png" onload="fetch(&quot;${OUT}.json&quot;)">`],
    ['a.html', `<img src="local.png" onerror="fetch(&#39;${OUT}.json&#39;)">`],
    // A folder that happens to share the scanner's own name for the root is still outside.
    ['guides/a.html', `<img src="../../a/favicon.svg">`],
    ['guides/a.html', `<img src="../../b/favicon.svg">`],
    ['guides/a.html', `<img src="../../root/favicon.svg">`],
    ['a.json', `{"file": "${OUT}.mp4"}`],
    ['a.vtt', `WEBVTT\n\n00:00.000 --> 00:01.000\n${OUT}`],
  ];
  for (const [name, text] of cases)
    assert.equal(fileRequests(name, text).length, 1, `${name}: ${text}`);
});

await test('links, local files, lesson samples and the media release are not outside requests', () => {
  const allowed: [string, string][] = [
    ['a.html', `<a href="${OUT}">ссылка</a>`],
    ['a.html', `<link rel="canonical" href="${OUT}">`],
    ['a.html', `<img src="/ai-pdlc-learning-site/en/favicon.svg">`],
    ['a.html', `<img src="https://apolenkov.github.io/ai-pdlc-learning-site/en/favicon.svg">`],
    [
      'guides/a.html',
      `<img src="assets/a.png" srcset="assets/a-600.webp 600w, ../favicon.svg 1200w">`,
    ],
    ['a.html', `<video poster="${MEDIA_RELEASE}poster.jpg"><source src="${FILM}"></video>`],
    ['a.html', `<div class="lesson-video" data-file="block-0-720p.mp4" data-vtt="block-0.vtt">`],
    ['a.html', `<img src="data:image/png;base64,AAAA">`],
    // Lesson text that shows code is inert.
    ['a.html', `<pre><code>fetch("${OUT}/sample")\n&lt;img src="${OUT}.png"&gt;</code></pre>`],
    // A stylesheet may use a poster from the release.
    ['a.css', `.film{background:url("${MEDIA_RELEASE}poster.jpg")}`],
    ['guides/a.css', `.x{background:url(../atmosphere-contours.svg)}`],
    ['a.js', `const film = new URL('${FILM}'); const link = '<a href="${OUT}">';`],
    ['a.js', `const page = \`<img src="\${base}a.png">\`;`],
    // A commented-out element does not load.
    [
      'a.html',
      `<!-- <button onclick="fetch('/retired.json')">старое</button> --><img src="a.png">`,
    ],
    // A regular expression literal after a field name is not a root path.
    ['a.js', `const rule = { data: /\\s+/u, url: x };`],
    ['a.js', `fetch(\`\${MEDIA}\${name}\`); const film = \`${MEDIA_RELEASE}\${name}\`;`],
  ];
  for (const [name, text] of allowed)
    assert.deepEqual(fileRequests(name, text), [], `${name}: ${text}`);
});

await test('the published-site check fails on an outside request or a marker in any text file, players included', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'site-requests-'));
  const home = await mkdtemp(join(tmpdir(), 'site-requests-home-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  t.after(() => rm(home, { recursive: true, force: true }));
  await mkdir(join(root, 'guides/assets/video'), { recursive: true });
  await writeFile(join(root, 'guides/clean.html'), `<video><source src="${FILM}"></video>`);
  const fingerprints = join(home, 'internal-names.sha256');
  await writeFile(fingerprints, `${fingerprintOf(INVENTED_WORD)}\n`);
  const run = () => runSiteCheck(root, home, fingerprints);
  assert.equal(run().status, 0);
  await writeFile(join(root, 'guides/bad.css'), `.x{background:url(${OUT}.png)}`);
  assert.deepEqual(await outsideRequests(root), [`guides/bad.css: ${OUT}.png`]);
  const failed = run();
  assert.equal(failed.status, 1);
  assert.match(
    failed.stderr,
    /outside request: guides\/bad\.css: https:\/\/cdn\.example\.invalid\/x\.png/u,
  );
  await rm(join(root, 'guides/bad.css'));
  // A subtitle file added with the players is text too.
  await writeFile(join(root, 'guides/assets/video/block-1.vtt'), 'WEBVTT\n\n__COURSE_ROOT__\n');
  assert.equal((await publishedTextProblems(root)).length, 1);
  const marked = run();
  assert.equal(marked.status, 1, 'a text finding alone fails the check');
  assert.match(marked.stderr, /published text: guides\/assets\/video\/block-1\.vtt/u);
});

await test('the check finds an invented name from the private file', async (t) => {
  const site = await mkdtemp(join(tmpdir(), 'site-names-'));
  const home = await mkdtemp(join(tmpdir(), 'site-names-home-'));
  t.after(() => rm(site, { recursive: true, force: true }));
  t.after(() => rm(home, { recursive: true, force: true }));
  const fingerprints = join(home, 'internal-names.sha256');
  // Blank lines are ignored; the invented word itself never enters the file.
  await writeFile(fingerprints, `\n${fingerprintOf(INVENTED_WORD)}\n\n`);
  await writeFile(join(site, 'clean.html'), '<p>ordinary words only</p>');
  assert.equal(runSiteCheck(site, home, fingerprints).status, 0, 'a clean site passes');
  await writeFile(join(site, 'page.html'), `<p>${INVENTED_WORD}</p>`);
  const failed = runSiteCheck(site, home, fingerprints);
  assert.equal(failed.status, 1);
  assert.match(failed.stderr, /published text: page\.html: internal name/u);
});

await test('the check fails without the fingerprint file', async (t) => {
  const site = await mkdtemp(join(tmpdir(), 'site-names-'));
  const home = await mkdtemp(join(tmpdir(), 'site-names-home-'));
  t.after(() => rm(site, { recursive: true, force: true }));
  t.after(() => rm(home, { recursive: true, force: true }));
  await writeFile(join(site, 'clean.html'), '<p>ordinary words only</p>');
  const missing = join(home, 'missing.sha256');
  const failed = runSiteCheck(site, home, missing);
  assert.equal(failed.status, 1);
  assert.ok(failed.stderr.includes(missing), 'the error names the expected path');
  assert.match(failed.stderr, /CORP_GUARD_FINGERPRINTS/u);
  assert.match(failed.stderr, /CORP_GUARD_STOPLIST=none/u);
});

await test('the check skips names with CORP_GUARD_STOPLIST=none', async (t) => {
  const site = await mkdtemp(join(tmpdir(), 'site-names-'));
  const home = await mkdtemp(join(tmpdir(), 'site-names-home-'));
  t.after(() => rm(site, { recursive: true, force: true }));
  t.after(() => rm(home, { recursive: true, force: true }));
  const missing = join(home, 'missing.sha256');
  await writeFile(join(site, 'bad.html'), `<img src="${OUT}.png">__COURSE_ROOT__`);
  const skipped = runSiteCheck(site, home, missing, 'none');
  assert.equal(skipped.status, 1);
  assert.match(skipped.stderr, /WARNING: internal names were NOT checked/u);
  assert.match(skipped.stderr, /outside request: bad\.html/u);
  assert.match(skipped.stderr, /published text: bad\.html/u);
  assert.match(skipped.stdout, /internal names were NOT checked/u);
  await writeFile(join(site, 'bad.html'), `<p>${INVENTED_WORD}</p>`);
  const clean = runSiteCheck(site, home, missing, 'none');
  assert.equal(clean.status, 0, 'internal names are skipped; the rest passes');
  assert.match(clean.stderr, /WARNING: internal names were NOT checked/u);
});

await test('the file wins over CORP_GUARD_STOPLIST=none', async (t) => {
  const site = await mkdtemp(join(tmpdir(), 'site-names-'));
  const home = await mkdtemp(join(tmpdir(), 'site-names-home-'));
  t.after(() => rm(site, { recursive: true, force: true }));
  t.after(() => rm(home, { recursive: true, force: true }));
  const fingerprints = join(home, 'internal-names.sha256');
  await writeFile(fingerprints, `${fingerprintOf(INVENTED_WORD)}\n`);
  await writeFile(join(site, 'page.html'), `<p>${INVENTED_WORD}</p>`);
  const failed = runSiteCheck(site, home, fingerprints, 'none');
  assert.equal(failed.status, 1);
  assert.match(failed.stderr, /published text: page\.html: internal name/u);
  assert.doesNotMatch(failed.stderr, /NOT checked/u);
});

await test('an empty or malformed file fails without printing its line', async (t) => {
  const site = await mkdtemp(join(tmpdir(), 'site-names-'));
  const home = await mkdtemp(join(tmpdir(), 'site-names-home-'));
  t.after(() => rm(site, { recursive: true, force: true }));
  t.after(() => rm(home, { recursive: true, force: true }));
  await writeFile(join(site, 'clean.html'), '<p>ordinary words only</p>');
  const empty = join(home, 'empty.sha256');
  await writeFile(empty, '');
  const emptyRun = runSiteCheck(site, home, empty);
  assert.equal(emptyRun.status, 1);
  assert.match(emptyRun.stderr, /is empty/u);
  const badLine = 'this is not a fingerprint';
  const malformed = join(home, 'malformed.sha256');
  await writeFile(malformed, `${badLine}\n`);
  const malformedRun = runSiteCheck(site, home, malformed);
  assert.equal(malformedRun.status, 1);
  assert.match(malformedRun.stderr, /not a SHA-256/u);
  assert.ok(!malformedRun.stderr.includes(badLine), 'the message does not print the line');
});

await test('tracked film sources are checked for names, with the file at its default path', async (t) => {
  const repo = await mkdtemp(join(tmpdir(), 'site-sources-'));
  const home = await mkdtemp(join(tmpdir(), 'site-sources-home-'));
  t.after(() => rm(repo, { recursive: true, force: true }));
  t.after(() => rm(home, { recursive: true, force: true }));
  await mkdir(join(home, '.config/customdev-learning'), { recursive: true });
  await writeFile(
    join(home, '.config/customdev-learning/internal-names.sha256'),
    `${fingerprintOf(INVENTED_WORD)}\n`,
  );
  await mkdir(join(repo, 'site'));
  await mkdir(join(repo, 'video/block-1'), { recursive: true });
  await writeFile(join(repo, 'video/block-1/block-1.vtt'), `WEBVTT\n\n${INVENTED_WORD}\n`);
  const env: NodeJS.ProcessEnv = { ...withoutGit(), HOME: home };
  delete env.CORP_GUARD_FINGERPRINTS;
  delete env.CORP_GUARD_STOPLIST;
  const check = (...folders: string[]) =>
    spawnSync(
      process.execPath,
      [
        '--experimental-strip-types',
        join(import.meta.dirname, 'check-published-site.ts'),
        'site',
        ...folders,
      ],
      { cwd: repo, encoding: 'utf8', env },
    );
  assert.equal(spawnSync('git', ['init', '-q'], { cwd: repo, env }).status, 0);
  assert.equal(spawnSync('git', ['add', 'video'], { cwd: repo, env }).status, 0);
  assert.equal(check().status, 0, 'the built site alone is clean');
  const failed = check('video');
  assert.equal(failed.status, 1);
  assert.match(failed.stderr, /published text: video\/block-1\/block-1\.vtt: internal name/u);
  const renamed = check('films');
  assert.equal(renamed.status, 1);
  assert.match(renamed.stderr, /no tracked text files/u);
});

await test('the pre-push hook checks the built site and every tracked file for names', async () => {
  const hook = await readFile(
    join(import.meta.dirname, '../.lefthook/pre-push/local-checks.sh'),
    'utf8',
  );
  assert.match(hook, /check-published-site\.ts "\$\{PAGES_OUTPUT_DIR:-dist\/site\}" \.$/mu);
});

await test('the old request-check command fails instead of passing without looking', () => {
  const old = spawnSync(
    process.execPath,
    ['--experimental-strip-types', join(import.meta.dirname, 'site-requests.ts'), '/no-such-site'],
    { encoding: 'utf8' },
  );
  assert.equal(old.status, 2);
  assert.match(old.stderr, /check-published-site\.ts/u);
});

await test('only the course and its sample repositories of the owner may be named', () => {
  const owner = FORBIDDEN_TEXT[1];
  for (const allowed of [
    'https://apolenkov.github.io/ai-pdlc-learning-site/guides/',
    'https://github.com/apolenkov/ai-pdlc-learning-site/releases/tag/media-v1',
    'git clone https://github.com/apolenkov/ai-pdlc-learning-stage-1.git',
    'репозиторий github.com/apolenkov/git-markdown-intent.',
    'git clone https://github.com/apolenkov/git-markdown-intent.git',
  ])
    assert.doesNotMatch(allowed, owner, allowed);
  for (const forbidden of [
    'https://github.com/apolenkov/ai-pdlc-learning.archive',
    'https://github.com/apolenkov/ai-pdlc-learning..archive',
    'https://github.com/apolenkov/ai-pdlc-learning-stage-5',
    'https://github.com/apolenkov/customdev-learning-private',
    'https://apolenkov.github.io/customdev-learning/',
  ])
    assert.match(forbidden, owner, forbidden);
});

await test('the renamed sample is allowed only at its exact public GitHub route', async (t) => {
  const site = await mkdtemp(join(tmpdir(), 'site-public-alias-'));
  const home = await mkdtemp(join(tmpdir(), 'site-public-alias-home-'));
  t.after(() => rm(site, { recursive: true, force: true }));
  t.after(() => rm(home, { recursive: true, force: true }));
  const fingerprints = join(home, 'internal-names.sha256');
  await writeFile(fingerprints, `${fingerprintOf(INVENTED_WORD)}\n`);

  const route = 'apolenkov/ai-pdlc-learning-git-markdown-intent';
  const url = `https://github.com/${route}`;
  const link = (href: string): string => `<a href="${href}">example</a>`;
  for (const [name, text] of Object.entries({
    'links.html': `${link(url)} ${link(`${url}/tree/main`)} <a href=${url}.git>clone</a>`,
    'mention.html': `<p>Репозиторий github.com/${route}.</p>`,
    'literal-space.html': `<p>Репозиторий\u00a0${url}</p>`,
    'named-space.html': `<p>Репозиторий&nbsp;${url}</p>`,
    'decimal-space.html': `<p>Репозиторий&#160;${url}</p>`,
    'hex-space.html': `<p>Репозиторий&#xa0;${url}</p>`,
    'title.html': `<a href="${url}" title="Репозиторий ${url}">example</a>`,
    'aria-label.html': `<a href="${url}" ARIA-LABEL="Репозиторий&nbsp;${url}">example</a>`,
    'alt.html': `<img src="local.png" alt="Репозиторий github.com/${route}">`,
    'example.md': `[пример](${url}) <${url}> **${url}** “${url}” URL:${url}`,
    'clone.txt': `git clone ${url}.git`,
    'legacy.html': `${link('https://github.com/apolenkov/git-markdown-intent')} ${link('github.com/apolenkov/git-markdown-intent')}`,
  }))
    await writeFile(join(site, name), text);
  const clean = runSiteCheck(site, home, fingerprints);
  assert.equal(clean.status, 0, clean.stderr);

  const rejected = {
    'relative.html': `<a href="github.com/${route}" title="Репозиторий ${url}">example</a>`,
    'relative-unquoted.html': `<a href=github.com/${route}>example</a>`,
    'foreign.html': link(`https://mirror.example.invalid/${route}`),
    'subdomain.html': link(`https://mirror.github.com/${route}`),
    'international.html': link(`https://пример.invalid/${route}`),
    'pages.html': link('https://apolenkov.github.io/ai-pdlc-learning-git-markdown-intent/'),
    'prefix.html': link(`${url}-backup`),
    'dot.html': link(`${url}.archive`),
    'encoded-suffix.html': link(`${url}%2Dsample`),
    'entity-suffix.html': link(`${url}&#45;sample`),
    'dots.html': link(`${url}/&period;&period;/other`),
    'numeric.html': link(`${url}/&#46;&#x2e;/other`),
    'dots.md': `[пример](${url}/..)`,
    'foreign.md': `[пример](https://mirror.example.invalid/${route})`,
    'different-repo.html': link(`${url}/../another-repository`),
    'mixed.html': `${link(url)} ${link(`${url}.archive`)}`,
  };
  for (const [name, text] of Object.entries(rejected)) await writeFile(join(site, name), text);
  const failed = runSiteCheck(site, home, fingerprints);
  assert.equal(failed.status, 1);
  const flagged = [...failed.stderr.matchAll(/^published text: (.+?): /gmu)].map(
    ([, file]) => file,
  );
  assert.deepEqual(flagged, Object.keys(rejected).sort(), failed.stderr);
});
