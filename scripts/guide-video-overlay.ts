import assert from 'node:assert/strict';
import names from '../docs/pages/sdlc-development/course-names.json' with { type: 'json' };
import route from '../docs/pages/sdlc-development/guides/route-steps.json' with { type: 'json' };
import { routeLabel } from '../docs/pages/sdlc-development/guides/renderer/common.ts';
import { escapeHtml } from './site-navigation-contract.ts';

const englishTitles: Record<string, string> = {
  '0': 'Why Change the Process',
  '0a': 'Markdown, Git, GitLab',
  sdd: 'SDD and OpenSpec',
  metarepo: 'Product Metarepository',
  '1': 'Requirements in Git',
  '2': 'Review and Approve Requirements',
  '3': 'Change in OpenSpec',
  '4-team': 'Product Team',
  '3-star': 'Product Context',
  '4-new': 'Starting Requirements for a New Product',
  '4-legacy': 'Documenting an Existing Product',
  delivery: 'Development Workshop',
  i1: 'Problem and Outcome',
  i2: 'Boundaries and Questions',
  i3: 'Change Plan',
  i4: 'Review and Approval',
};
const englishRouteLabel = (step: {
  id: string;
  number: string;
  title: string;
  course?: string;
}): string => {
  const title = englishTitles[step.id] ?? step.id;
  return step.course === 'intent'
    ? `Intent and Planning · Step ${step.number} · ${title}`
    : `${step.number ? `Step ${step.number}` : 'Preparation'} · ${title}`;
};

const routeLabelForLocale = (
  step: Parameters<typeof englishRouteLabel>[0],
  locale: 'en' | 'ru',
): string => (locale === 'en' ? englishRouteLabel(step) : routeLabel(step).replace(/^Шаг/u, 'шаг'));

const overlayLabel = (
  current: (typeof route)[number] | undefined,
  host: (typeof route)[number] | undefined,
  page: string,
  intentPage: string,
  locale: 'en' | 'ru',
  extraTitle: string | undefined,
): string => {
  if (locale === 'en') {
    if (host)
      return `Preparation extra · ${englishTitles[host.id] ?? host.title} · Dark Factory Perspective`;
    if (current) return englishRouteLabel(current);
    return page === intentPage ? 'Video: Intent and Planning course' : 'Video: course map';
  }
  if (host) return `Дополнение к подготовке · ${host.title} · ${extraTitle}`;
  return current ? routeLabel(current) : 'Видео: карта курса';
};

const routeEnding = (
  next: readonly (typeof route)[number][],
  current: (typeof route)[number] | undefined,
  locale: 'en' | 'ru',
): string => {
  const courseEnd = current?.course === 'intent' ? 'intent.html' : 'index.html';
  if (next.length) {
    const links = next
      .map(
        (step) =>
          `<a href="${escapeHtml(step.href)}">${escapeHtml(routeLabelForLocale(step, locale))}</a>`,
      )
      .join(locale === 'en' ? ' or ' : ' или ');
    return `${locale === 'en' ? 'Next' : 'Дальше'} — ${links}`;
  }
  return `${locale === 'en' ? 'End of course' : 'Конец курса'} · <a href="${courseEnd}">${locale === 'en' ? 'Course map' : 'К карте курса'}</a>`;
};

/** The player's labels and destinations follow the same route as the menu, including branches. */
export const guideVideoOverlay = (page: string, id = '', locale: 'en' | 'ru' = 'ru'): string => {
  const current = route.find((step) => `guides/${step.href}` === page);
  /** The intent course page hosts the overview film, like the course map page hosts its own film. */
  const intentPage = `guides/${names.courses.intent.page}`;
  assert.ok(
    current || page === 'guides/index.html' || page === intentPage,
    `No video route for ${page}`,
  );
  const branches = current
    ? route.filter((step) =>
        names.branches.some((branch) => branch.of === current.id && branch.id === step.id),
      )
    : [];
  const courseOf = (step: { course?: string }): string | null => step.course ?? null;
  const firstIntentStep = route.find((step) => !step.branchOf && courseOf(step) === 'intent');
  const following = current
    ? route
        .slice(route.indexOf(current) + 1)
        .find((step) => !step.branchOf && courseOf(step) === courseOf(current))
    : page === intentPage
      ? firstIntentStep
      : route[0];
  const next = branches.length ? branches : following ? [following] : [];
  // The extra belongs to preparation and has no course number.
  const extra = names.extras.find((entry) => entry.id === id);
  const host = extra && route.find((step) => step.id === extra.after);
  const label = escapeHtml(overlayLabel(current, host, page, intentPage, locale, extra?.title));
  const ending = routeEnding(next, current, locale);
  return `<template id="guide-video-overlay${id ? `-${id}` : ''}">
    <div class="lesson-video__corner" aria-hidden="true" hidden>${label}</div>
    <div class="lesson-video__ending" hidden>${ending}</div>
  </template>`;
};
