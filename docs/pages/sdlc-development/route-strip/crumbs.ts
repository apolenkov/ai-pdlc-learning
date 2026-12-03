// The third navigation level: one line «home → раздел → страница» in the
// document flow under the fixed menu and course strip.
import { GROUP_WORDS, routeLabel, type RouteStep } from './model.ts';
import { STEPS, STEPS_INTENT } from './strip.ts';
import { englishRoute, routeStepLabel, routeText } from './locale.ts';

const esc = (text: string): string =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

export type Crumb = { label: string; href?: string };
type CrumbInput = {
  home: Crumb;
  step?: RouteStep | undefined;
  /** The course page of a step outside the analysis course (the intent course): it stands between home and step. */
  stepCourse?: Crumb | undefined;
  onMap?: boolean;
  /** Name of the course whose map the page shows; the analysis course when absent. */
  mapCourse?: string | undefined;
  section?: Crumb | undefined;
  page?: string;
};

export const crumbItems = (input: CrumbInput): Crumb[] => {
  const items: Crumb[] = [input.home];
  if (input.step && input.stepCourse) {
    items.push(input.stepCourse, {
      label: englishRoute()
        ? routeStepLabel(input.step)
        : `Шаг\u00a0${input.step.number}\u00a0· ${input.step.title}`,
    });
  } else if (input.step) {
    items.push({ label: routeText('Курс анализа'), href: 'index.html' });
    items.push({
      label: input.step.number
        ? englishRoute()
          ? `${routeText(GROUP_WORDS[input.step.group])} · ${routeStepLabel(input.step)}`
          : `${GROUP_WORDS[input.step.group]}\u00a0· ${routeLabel(input.step)}`
        : englishRoute()
          ? routeStepLabel(input.step)
          : routeLabel(input.step),
    });
  } else if (input.onMap) {
    items.push({ label: input.mapCourse || routeText('Курс анализа') });
  } else {
    if (input.section && input.section.href !== input.home.href) items.push(input.section);
    if (input.page) items.push({ label: input.page });
  }
  return items;
};

export const renderCrumbs = (items: Crumb[]): string => {
  const last = items.length - 1;
  return `<nav class="site-crumbs" aria-label="${routeText('Путь по сайту')}"><ol>${items
    .map((item, index) =>
      index === last
        ? `<li aria-current="page">${esc(item.label)}</li>`
        : `<li><a href="${esc(item.href ?? '')}">${esc(item.label)}</a></li>`,
    )
    .join('')}</ol></nav>`;
};

const titleHead = (doc: Document): string => (doc.title.split('·')[0] ?? '').trim();

/** What the page tells the crumb line: its menu home, route step, map and section. */
const pageCrumbInput = (doc: Document, nav: HTMLElement, home: HTMLAnchorElement): CrumbInput => {
  const section = nav.querySelector<HTMLAnchorElement>(
    `[data-nav-item="${doc.documentElement.dataset['section'] ?? ''}"]`,
  );
  const stage = doc.body.dataset['stage'];
  const course = doc.body.dataset['course'];
  // A numbered step of another course (intent): its page carries data-course, its course page is <course>.html.
  const courseStep = course
    ? STEPS_INTENT.find((item) => item.id === stage && item.course === course && item.number)
    : undefined;
  return {
    home: {
      label: routeText(home.textContent?.trim() || 'Карта PDLC'),
      href: home.getAttribute('href') ?? '',
    },
    step: courseStep ?? STEPS.find((item) => item.id === stage),
    stepCourse: courseStep ? { label: titleHead(doc), href: `${course}.html` } : undefined,
    onMap: !!doc.getElementById('course-map'),
    // The intent course page carries the same map: its crumb names that course, not the analysis one.
    mapCourse: (doc.body.dataset['course'] && titleHead(doc)) || undefined,
    section: section
      ? {
          label: routeText(section.textContent?.trim() || ''),
          href: section.getAttribute('href') ?? '',
        }
      : undefined,
    page: routeText(titleHead(doc) || doc.querySelector('h1')?.textContent?.trim() || ''),
  };
};

export const mountCrumbs = (doc: Document): void => {
  const nav = doc.querySelector<HTMLElement>('[data-global-nav]');
  if (!nav || nav.classList.contains('deck-topbar') || nav.classList.contains('site-topbar--root'))
    return;
  const home = nav.querySelector<HTMLAnchorElement>('[data-global-home]');
  if (!home) return;
  const items = crumbItems(pageCrumbInput(doc, nav, home));
  const host = doc.querySelector<HTMLElement>('.shell, .page-shell, .reference-shell, main');
  if (!host) return;
  const crumbs = renderCrumbs(items);
  if (host.contains(nav)) nav.insertAdjacentHTML('afterend', crumbs);
  else host.insertAdjacentHTML('afterbegin', crumbs);
};
