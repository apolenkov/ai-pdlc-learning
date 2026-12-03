import type { Chapter, PlayerElements } from './player-types.ts';
import { clock, lead, label } from './player-common.ts';

const escapeHtml = (value: string): string =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

const COPY = {
  en: {
    lessonHeading: 'Lesson video',
    stepHeading: 'Video for this step',
    trackLabel: 'English',
    chaptersLabel: 'Video chapters',
  },
  he: {
    lessonHeading: 'סרטון השיעור',
    stepHeading: 'סרטון לצעד הזה',
    trackLabel: 'עברית',
    chaptersLabel: 'פרקי הסרטון',
  },
  ru: {
    lessonHeading: 'Видео к уроку',
    stepHeading: 'Ролик к шагу',
    trackLabel: 'Русский',
    chaptersLabel: 'Главы видео',
  },
} as const;

const renderSubtitleTracks = (
  options: DOMStringMap,
  locale: keyof typeof COPY,
  base: URL,
): string => {
  const files = { ru: options.vttRu, en: options.vttEn, he: options.vttHe };
  const languages: (keyof typeof COPY)[] =
    files.ru && files.en && files.he ? (['ru', 'en', 'he'] as const) : [locale];
  return languages
    .map(
      (language) =>
        `<track kind="subtitles" srclang="${language}" label="${COPY[language].trackLabel}" src="${new URL(files[language] ?? options.vtt ?? 'block-0a.vtt', base).href}"${language === locale ? ' default' : ''}>`,
    )
    .join('');
};

/** A slot player is one level below the heading it follows (H3 under a section title, H4 under a step title), never deeper than H6. */
const slotHeadingLevel = (slot: HTMLElement): number => {
  const above = [...document.querySelectorAll('h1, h2, h3, h4, h5, h6')].filter(
    (heading) => heading.compareDocumentPosition(slot) & Node.DOCUMENT_POSITION_FOLLOWING,
  );
  return Math.min(Number(above.at(-1)?.tagName.slice(1) ?? 1) + 1, 6);
};

export const createVideoSection = (
  data: HTMLElement,
  chapters: Chapter[],
  slot: HTMLElement | null,
  base: URL,
  stepMode: boolean,
): PlayerElements => {
  const suffix = data.dataset.id ? `-${data.dataset.id}` : '';
  const options = data.dataset;
  const english = document.documentElement?.lang.toLowerCase().startsWith('en') ?? false;
  const hebrew = document.documentElement?.lang === 'he';
  const locale = hebrew ? 'he' : english ? 'en' : 'ru';
  const copy = COPY[locale];
  const chapterLabel = (chapter: Chapter): string =>
    escapeHtml(
      hebrew && chapter.step
        ? `${stepMode ? 'צעד' : 'חלק'} ${chapter.step} · ${chapter.title}`
        : label(chapter, stepMode),
    );
  const aria = escapeHtml(
    options.aria ?? (hebrew ? copy.lessonHeading : 'Видео к уроку: Markdown, Git и GitLab с нуля'),
  );
  const section = document.createElement('section');
  section.className = `card card--wide lesson-video${slot ? ' lesson-video--step' : ''}`;
  section.id = `lesson-video${suffix}`;
  section.hidden = true;
  section.setAttribute('aria-labelledby', `lesson-video-title${suffix}`);
  const level = slot ? slotHeadingLevel(slot) : 2;
  section.innerHTML = `${slot ? `<h${level} id="lesson-video-title${suffix}">${copy.stepHeading}</h${level}>` : `<details class="lesson-video__disclosure"><summary id="lesson-video-title">${copy.lessonHeading}</summary>`}
    <div class="lesson-video__layout">
      <div class="lesson-video__stage">
        <div class="lesson-video__frame">
        <video controls preload="metadata" playsinline${options.poster ? ` poster="${new URL(options.poster, base).href}"` : ''} aria-label="${aria}" aria-keyshortcuts="n p c" tabindex="0" dir="${hebrew ? 'rtl' : 'ltr'}">
          ${renderSubtitleTracks(options, locale, base)}
        </video>
        </div>
      </div>
      <nav class="lesson-video__chapters" aria-label="${copy.chaptersLabel}"><ol>${chapters
        .map(
          (chapter, index) =>
            `<li><button type="button" data-chapter="${index}"><span class="lesson-video__time">${clock(lead(chapter))}</span><span>${chapterLabel(chapter)}</span></button></li>`,
        )
        .join('')}</ol></nav>
    </div>${slot ? '' : '</details>'}`;
  // A course overview is not a step film: the builder may pass its own heading for a slot player.
  const heading = slot ? section.querySelector<HTMLHeadingElement>(`h${level}`) : null;
  if (heading) heading.textContent = options.playerTitle ?? copy.stepHeading;
  const credit = document.querySelector<HTMLTemplateElement>(
    `#guide-video-credit${suffix}`,
  )?.content;
  if (credit) section.querySelector('.lesson-video__stage')!.append(credit);
  const video = section.querySelector('video')!;
  const buttons = [...section.querySelectorAll<HTMLButtonElement>('button[data-chapter]')];
  const disclosure = section.querySelector<HTMLDetailsElement>('.lesson-video__disclosure');
  return { section, video, buttons, disclosure };
};
