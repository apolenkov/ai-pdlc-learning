import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';
import { basename, dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { publishCaptionEdition } from './caption-delivery.ts';
import { revealCourseMapFilm } from './course-map.ts';
import { playerData } from './guide-video-player-data.ts';
import type { VideoSpec } from './guide-video-spec.ts';
import {
  GUIDE_VIDEO_DIR,
  GUIDE_VIDEO_MANIFEST,
  readVideoManifest,
  sha256,
  verifyVideoAsset,
  type VideoManifest,
} from './video-manifest.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export * from './video-manifest.ts';
export { MEDIA_RELEASE, mediaUrl } from './media-release.ts';
export type { VideoSpec } from './guide-video-spec.ts';
export const BLOCK_0A: VideoSpec = {
  page: 'guides/p2-git.html',
  manifest: `${GUIDE_VIDEO_DIR}/${GUIDE_VIDEO_MANIFEST}`,
  vtt: `${GUIDE_VIDEO_DIR}/block-0a.vtt`,
  chapters: `${GUIDE_VIDEO_DIR}/block-0a.chapters.json`,
  poster: `${GUIDE_VIDEO_DIR}/block-0a-poster.jpg`,
  aria: 'Видео к уроку: Markdown, Git и GitLab с нуля',
  steps: true,
};
export const BLOCK_0: VideoSpec = {
  page: 'guides/p1-zachem.html',
  manifest: 'video/block-0/video-manifest.json',
  vtt: 'video/block-0/block-0.vtt',
  vttEn: 'video/block-0/block-0.en.vtt',
  chapters: 'video/block-0/block-0.chapters.json',
  chaptersEn: 'video/block-0/block-0.chapters.en.json',
  poster: 'video/block-0/block-0-poster.jpg',
  aria: 'Видео к уроку: зачем меняем процесс и как устроен анализ',
  ariaEn: 'Lesson video: why we are changing the process and how analysis works',
  steps: false,
};
export const BLOCK_SDD: VideoSpec = {
  page: 'guides/p3-sdd.html',
  manifest: 'video/block-sdd/video-manifest.json',
  vtt: 'video/block-sdd/block-sdd.vtt',
  chapters: 'video/block-sdd/block-sdd.chapters.json',
  poster: 'video/block-sdd/block-sdd-poster.jpg',
  aria: 'Видео к уроку: что такое SDD и OpenSpec',
  ariaEn: 'Lesson video: what SDD and OpenSpec are',
  steps: false,
};
export const BLOCK_R1: VideoSpec = {
  page: 'guides/s1-git.html',
  manifest: 'video/block-r1/video-manifest.json',
  vtt: 'video/block-r1/block-r1.vtt',
  chapters: 'video/block-r1/block-r1.chapters.json',
  poster: 'video/block-r1/block-r1-poster.jpg',
  aria: 'Видео к уроку: требования в Git, от замысла к спецификации',
  ariaEn: 'Lesson video: requirements in Git, from intent to specification',
  steps: false,
};
export const BLOCK_R2: VideoSpec = {
  page: 'guides/s2-review.html',
  manifest: 'video/block-r2/video-manifest.json',
  vtt: 'video/block-r2/block-r2.vtt',
  chapters: 'video/block-r2/block-r2.chapters.json',
  poster: 'video/block-r2/block-r2-poster.jpg',
  aria: 'Видео к уроку: проверяем и согласуем требования, одобрение людей и принятие',
  ariaEn: 'Lesson video: reviewing and agreeing requirements, human approval, and acceptance',
  steps: false,
};
export const BLOCK_R4: VideoSpec = {
  page: 'guides/s4-product.html',
  manifest: 'video/block-r4/video-manifest.json',
  vtt: 'video/block-r4/block-r4.vtt',
  chapters: 'video/block-r4/block-r4.chapters.json',
  poster: 'video/block-r4/block-r4-poster.jpg',
  aria: 'Видео к уроку: изменение требований в метарепозитории продукта, проверка моделью и одобрение людей',
  ariaEn:
    'Lesson video: changing requirements in the product metarepository, model review, and human approval',
  steps: false,
};
export const BLOCK_R4LEGACY: VideoSpec = {
  page: 'guides/s4b-legacy.html',
  manifest: 'video/block-r4legacy/video-manifest.json',
  vtt: 'video/block-r4legacy/block-r4legacy.vtt',
  chapters: 'video/block-r4legacy/block-r4legacy.chapters.json',
  poster: 'video/block-r4legacy/block-r4legacy-poster.jpg',
  aria: 'Видео к уроку: описываем действующий продукт по старым документам, расхождения источников и одобрение людей',
  ariaEn:
    'Lesson video: documenting an existing product from older documents, resolving source conflicts, and human approval',
  steps: false,
};
export const BLOCK_DELIVERY: VideoSpec = {
  page: 'guides/d1-delivery.html',
  manifest: 'video/block-delivery/video-manifest.json',
  vtt: 'video/block-delivery/block-delivery.vtt',
  chapters: 'video/block-delivery/block-delivery.chapters.json',
  poster: 'video/block-delivery/block-delivery-poster.jpg',
  aria: 'Видео к практикуму: практика разработки по согласованным требованиям, проверка людьми и архив',
  ariaEn: 'Workshop video: developing from agreed requirements, human review, and archiving',
  steps: false,
};
export const BLOCK_R4NEW: VideoSpec = {
  page: 'guides/s4a-new.html',
  manifest: 'video/block-r4new/video-manifest.json',
  vtt: 'video/block-r4new/block-r4new.vtt',
  chapters: 'video/block-r4new/block-r4new.chapters.json',
  poster: 'video/block-r4new/block-r4new-poster.jpg',
  aria: 'Видео к уроку: начинаем требования для нового продукта, окружение, замысел, независимая проверка и одобрение людей',
  ariaEn:
    'Lesson video: starting requirements for a new product, environment, intent, independent review, and human approval',
  steps: false,
};
export const BLOCK_R3: VideoSpec = {
  page: 'guides/s3-openspec.html',
  manifest: 'video/block-r3/video-manifest.json',
  vtt: 'video/block-r3/block-r3.vtt',
  chapters: 'video/block-r3/block-r3.chapters.json',
  poster: 'video/block-r3/block-r3-poster.jpg',
  aria: 'Видео к практике: подготовка изменения в OpenSpec вручную, перенос сценариев и одобрение людей',
  ariaEn:
    'Practice video: preparing an OpenSpec change manually, transferring scenarios, and human approval',
  steps: false,
};
export const BLOCK_TEAM: VideoSpec = {
  page: 'guides/s4-team.html',
  manifest: 'video/block-team/video-manifest.json',
  vtt: 'video/block-team/block-team.vtt',
  chapters: 'video/block-team/block-team.chapters.json',
  poster: 'video/block-team/block-team-poster.jpg',
  aria: 'Видео к уроку: как работает команда продукта, роли, раскладка репозиториев, права, три этапа и четыре запроса одного изменения',
  ariaEn:
    'Lesson video: how a product team works, roles, repository layout, permissions, three stages, and four requests for one change',
  steps: false,
};
export const BLOCK_DARK: VideoSpec = {
  page: 'guides/p3-sdd.html',
  manifest: 'video/block-dark-factory/video-manifest.json',
  vtt: 'video/block-dark-factory/block-dark-factory.vtt',
  chapters: 'video/block-dark-factory/block-dark-factory.chapters.json',
  poster: 'video/block-dark-factory/block-dark-factory-poster.jpg',
  aria: 'Видео к шагу «Перспектива: фабрика»: куда ведёт процесс и почему проверка остаётся за людьми',
  ariaEn:
    'Video for the Dark Factory Perspective step: where the process is heading and why people remain responsible for review',
  steps: false,
  extra: {
    id: 'dark',
    anchor: 'step-06',
    goal: 'Смотреть ролик о фабрике ↓',
    goalEn: 'Watch the Dark Factory video ↓',
  },
};
export const BLOCK_MAP: VideoSpec = {
  page: 'guides/index.html',
  manifest: 'video/block-map/video-manifest.json',
  vtt: 'video/block-map/block-map.vtt',
  chapters: 'video/block-map/block-map.chapters.json',
  poster: 'video/block-map/block-map-poster.jpg',
  aria: 'Видео: как пользоваться картой курса — с чего начать, как выбрать маршрут и как вернуться',
  ariaEn:
    'Video: how to use the course map, where to start, how to choose a route, and how to return',
  steps: false,
  playerTitle: 'Ролик к странице',
  playerTitleEn: 'Video for this page',
  extra: {
    id: 'map',
    anchor: 'howto-film',
    goal: 'Смотреть ролик о карте ↓',
    goalEn: 'Watch the course map video ↓',
  },
};
export const BLOCK_P4: VideoSpec = {
  page: 'guides/p4-metarepository.html',
  manifest: 'video/block-p4/video-manifest.json',
  vtt: 'video/block-p4/block-p4.vtt',
  chapters: 'video/block-p4/block-p4.chapters.json',
  poster: 'video/block-p4/block-p4-poster.jpg',
  aria: 'Видео к подготовке: метарепозиторий продукта — где лежит контекст задачи и как связать требования с кодом',
  ariaEn:
    'Preparation video: the product metarepository, where task context lives, and how to link requirements to code',
  steps: false,
};
export const BLOCK_I1: VideoSpec = {
  page: 'guides/i1-effect.html',
  manifest: 'video/block-i1/video-manifest.json',
  vtt: 'video/block-i1/block-i1.vtt',
  chapters: 'video/block-i1/block-i1.chapters.json',
  poster: 'video/block-i1/block-i1-poster.jpg',
  aria: 'Видео к шагу: проблема и эффект — проблема словами пользователя и эффект с числом и сроком проверки',
  ariaEn:
    'Step video: problem and outcome, stating the problem in the user’s words and measuring the outcome by a date',
  steps: false,
};
export const BLOCK_I2: VideoSpec = {
  page: 'guides/i2-bounds.html',
  manifest: 'video/block-i2/video-manifest.json',
  vtt: 'video/block-i2/block-i2.vtt',
  chapters: 'video/block-i2/block-i2.chapters.json',
  poster: 'video/block-i2/block-i2-poster.jpg',
  aria: 'Видео к шагу: границы и вопросы — что не трогаем и у каждого вопроса есть адресат и источник',
  ariaEn:
    'Step video: boundaries and questions, what stays untouched, and who can answer each question with which source',
  steps: false,
};
export const BLOCK_I3: VideoSpec = {
  page: 'guides/i3-plan.html',
  manifest: 'video/block-i3/video-manifest.json',
  vtt: 'video/block-i3/block-i3.vtt',
  chapters: 'video/block-i3/block-i3.chapters.json',
  poster: 'video/block-i3/block-i3-poster.jpg',
  aria: 'Видео к шагу: план изменений — самостоятельные изменения с идентификаторами и риски с запасным ходом',
  ariaEn: 'Step video: change plan, independent changes with IDs, risks, and fallback actions',
  steps: false,
};
export const BLOCK_I4: VideoSpec = {
  page: 'guides/i4-accept.html',
  manifest: 'video/block-i4/video-manifest.json',
  vtt: 'video/block-i4/block-i4.vtt',
  chapters: 'video/block-i4/block-i4.chapters.json',
  poster: 'video/block-i4/block-i4-poster.jpg',
  aria: 'Видео к шагу: проверка и одобрение — две проверки, одно одобрение и запись передачи в анализ',
  ariaEn:
    'Step video: review and approval, two reviews, one approval, and a recorded handoff to analysis',
  steps: false,
};
export const INTENT_OVERVIEW: VideoSpec = {
  page: 'guides/intent.html',
  manifest: 'video/intent-overview/video-manifest.json',
  vtt: 'video/intent-overview/intent-overview.vtt',
  chapters: 'video/intent-overview/intent-overview.chapters.json',
  poster: 'video/intent-overview/intent-overview-poster.jpg',
  aria: 'Видео: обзор курса «Намерение и план» — четыре шага, Intent в Git и передача в анализ',
  ariaEn:
    'Video: Intent and Planning course overview, four steps, Intent in Git, and handoff to analysis',
  steps: false,
  playerTitle: 'Обзор курса',
  playerTitleEn: 'Course overview',
  extra: {
    id: 'overview',
    anchor: 'intent-overview-film',
    goal: 'Смотреть ролик о курсе ↓',
    goalEn: 'Watch the course overview video ↓',
  },
};
export const mapKey = (spec: VideoSpec): string =>
  spec.extra ? `${spec.page}#${spec.extra.id}` : spec.page;

const isMissingFile = (error: NodeJS.ErrnoException): boolean => error.code === 'ENOENT';

const readManifestIfPresent = async (
  root: string,
  spec: VideoSpec,
): Promise<VideoManifest | undefined> =>
  readVideoManifest(root, spec).catch((error: NodeJS.ErrnoException) => {
    if (isMissingFile(error)) return undefined;
    throw error;
  });

const readVerifiedVideo = async (
  source: string,
  video: VideoManifest,
): Promise<Buffer | undefined> => {
  const bytes = await readFile(resolve(source, video.file)).catch(
    (error: NodeJS.ErrnoException) => {
      if (isMissingFile(error)) return undefined;
      throw error;
    },
  );
  if (!bytes) return undefined;
  if (bytes.length !== video.size || sha256(bytes) !== video.sha256)
    throw new Error(
      `${video.file} does not match ${GUIDE_VIDEO_MANIFEST}: refetch it (npm run video:fetch) or update the manifest`,
    );
  return bytes;
};

export const localizedTrackPaths = (
  spec: VideoSpec,
  locale: 'en' | 'ru',
  manifest?: VideoManifest,
) => {
  const dubCaptions = manifest?.localized?.en?.video ? manifest.localized.en.captions : undefined;
  return {
    vtt:
      locale === 'en'
        ? dubCaptions
          ? `${dirname(spec.manifest)}/${dubCaptions.file}`
          : (spec.vttEn ?? spec.vtt.replace(/\.vtt$/u, '.en.vtt'))
        : spec.vtt,
    chapters:
      locale === 'en'
        ? (spec.chaptersEn ?? spec.chapters.replace(/\.chapters\.json$/u, '.chapters.en.json'))
        : spec.chapters,
  };
};

const addPlayerAssets = async (
  source: string,
  target: string,
  root: string,
  spec: VideoSpec,
  video: VideoManifest,
  tracks: { vtt: string; chapters: string },
  vttBytes: Buffer,
  chaptersBytes: Buffer,
): Promise<boolean> => {
  await mkdir(target, { recursive: true });
  await copyFile(resolve(source, video.file), resolve(target, video.file));
  await writeFile(resolve(target, basename(tracks.vtt)), vttBytes);
  await writeFile(resolve(target, basename(tracks.chapters)), chaptersBytes);
  const poster = await copyFile(
    resolve(root, spec.poster),
    resolve(target, basename(spec.poster)),
  ).then(
    () => true,
    (error: NodeJS.ErrnoException) => {
      if (isMissingFile(error)) return false;
      throw error;
    },
  );
  await copyFile(resolve(source, 'guide-video.css'), resolve(target, 'guide-video.css'));
  const bundle = await build({
    absWorkingDir: ROOT,
    entryPoints: [resolve(source, 'guide-video.ts')],
    bundle: true,
    platform: 'browser',
    format: 'iife',
    target: 'es2022',
    charset: 'utf8',
    write: false,
    legalComments: 'none',
  });
  await writeFile(resolve(target, 'guide-video.js'), bundle.outputFiles[0]!.text, 'utf8');
  return poster;
};

const addPlayerToPage = async (
  outputDir: string,
  spec: VideoSpec,
  data: string,
  assetBase: string,
): Promise<void> => {
  const page = resolve(outputDir, spec.page);
  const html = await readFile(page, 'utf8');
  const player = `<script src="${assetBase}guide-video.js"></script>`;
  const style = `<link rel="stylesheet" href="${assetBase}guide-video.css">`;
  const withStyles = html.includes('guide-video.css')
    ? html
    : html.replace('</head>', () => `${style}</head>`);
  const withVideo = withStyles.includes(player)
    ? withStyles.replace(player, () => `${data}${player}`)
    : withStyles.replace('</body>', () => `${data}${player}</body>`);
  if (withVideo === html)
    throw new Error(`${spec.page} has no head/body to add the video player to`);
  await writeFile(page, withVideo, 'utf8');
};
export const GUIDE_VIDEOS: readonly VideoSpec[] = [
  BLOCK_0,
  BLOCK_SDD,
  BLOCK_R1,
  BLOCK_R2,
  BLOCK_R4,
  BLOCK_DELIVERY,
  BLOCK_R4NEW,
  BLOCK_R4LEGACY,
  BLOCK_R3,
  BLOCK_TEAM,
  BLOCK_P4,
  BLOCK_I1,
  BLOCK_I2,
  BLOCK_I3,
  BLOCK_I4,
  INTENT_OVERVIEW,
  BLOCK_DARK,
  BLOCK_MAP,
];

/** A course map lives on its course page: the analysis map on guides/index.html, the intent map on guides/intent.html. */
async function revealFilmRows(outputDir: string, spec: VideoSpec, src: string): Promise<void> {
  for (const mapPath of ['guides/index.html', 'guides/intent.html']) {
    const map = await readFile(resolve(outputDir, mapPath), 'utf8').catch(
      (error: NodeJS.ErrnoException) => {
        if (error.code === 'ENOENT') return undefined;
        throw error;
      },
    );
    if (map === undefined) continue;
    const revealed = revealCourseMapFilm(map, mapKey(spec), src);
    if (revealed !== map) await writeFile(resolve(outputDir, mapPath), revealed, 'utf8');
  }
}

/**
 * Adds the lesson video to an already built site, after the build, so
 * `buildSite` and its tests never depend on an untracked local file.
 * Without the mp4 nothing changes and false is returned; a file that differs from the manifest is an error.
 */
export const addGuideVideo = async (
  outputDir: string,
  root = ROOT,
  spec: VideoSpec = BLOCK_0A,
  locale: 'en' | 'ru' = 'ru',
  siteRoot?: string,
): Promise<boolean> => {
  const source = resolve(root, GUIDE_VIDEO_DIR);
  const manifest = await readManifestIfPresent(root, spec);
  if (!manifest) return false;
  const videoAsset = locale === 'en' ? (manifest.localized?.en?.video ?? manifest) : manifest;
  const mp4 = await readVerifiedVideo(source, videoAsset);
  if (!mp4) return false;
  const target = resolve(
    siteRoot ?? outputDir,
    siteRoot ? 'media/guides/assets/video' : 'guides/assets/video',
  );
  const page = resolve(outputDir, spec.page);
  const assetBase = siteRoot
    ? `${relative(dirname(page), target).replaceAll('\\', '/')}/`
    : 'assets/video/';
  const tracks = localizedTrackPaths(spec, locale, manifest);
  const vttBytes = await readFile(resolve(root, tracks.vtt));
  if (locale === 'en' && manifest.localized?.en?.video && manifest.localized.en.captions)
    verifyVideoAsset(vttBytes, manifest.localized.en.captions);
  const chaptersBytes = await readFile(resolve(root, tracks.chapters));
  const hasPoster = await addPlayerAssets(
    source,
    target,
    root,
    spec,
    videoAsset,
    tracks,
    vttBytes,
    chaptersBytes,
  );
  const captions = await publishCaptionEdition(root, spec.manifest, videoAsset, target);
  const data = playerData(
    spec,
    manifest,
    videoAsset,
    locale,
    tracks,
    chaptersBytes,
    hasPoster,
    siteRoot ? assetBase : undefined,
    captions,
  );
  await addPlayerToPage(outputDir, spec, data, assetBase);
  await revealFilmRows(outputDir, spec, `${assetBase}${videoAsset.file}`);
  return true;
};

/** Without PAGES_WITH_VIDEO=1 no film is embedded (local builds); the `pages` CI job sets it, fetches the mp4 from the GitHub release and checks that every tracked manifest has its mp4. */
export const pagesWithVideo = (env: NodeJS.ProcessEnv = process.env): boolean =>
  env.PAGES_WITH_VIDEO === '1';

/** Pages whose player was embedded; without the switch no film is embedded and no mp4 is copied. */
export const addGuideVideos = async (
  outputDir: string,
  enabled = pagesWithVideo(),
  root = ROOT,
  locale: 'en' | 'ru' = 'ru',
  siteRoot?: string,
): Promise<ReadonlySet<string>> => {
  const embedded = new Set<string>();
  if (enabled)
    for (const spec of GUIDE_VIDEOS)
      if (await addGuideVideo(outputDir, root, spec, locale, siteRoot)) embedded.add(spec.page);
  return embedded;
};
