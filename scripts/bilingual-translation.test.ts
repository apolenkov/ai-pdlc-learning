import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import test from 'node:test';

import {
  loadEnglishDictionary,
  normalizeTranslationText,
  translateHtml,
  translateTree,
} from './i18n/html.ts';

const dictionary = {
  'Current title': 'English title',
  'Read the next step': 'Continue to the next step',
  'A useful hint': 'An actionable hint',
  'An accessible name': 'English accessible name',
  'Problem heading': 'Problem',
  'A chapter title': 'English chapter title',
  'npm test': 'run a test',
};

await test('translation keys normalize source whitespace and HTML entities', () => {
  assert.equal(normalizeTranslationText('  A&nbsp;useful\n  hint  '), 'A useful hint');
  assert.equal(normalizeTranslationText('The &quot;current&quot; title'), 'The "current" title');
  assert.equal(normalizeTranslationText('cafe\u0301'), 'café');
});

await test('HTML translations change prose and presentation attributes only', () => {
  const source =
    '<h1 title="Current title">Current title</h1>' +
    '<button aria-label="An accessible name" data-label="Problem heading" data-route="/ru/lesson">Read the next step</button>' +
    '<a href="/ru/lesson#step-1" id="step-1">Read the next step</a>' +
    '<img alt="A useful hint" width="32" height="18">';
  const translated = translateHtml(source, 'en', dictionary);

  assert.equal(
    translated,
    '<h1 title="English title">English title</h1>' +
      '<button aria-label="English accessible name" data-label="Problem" data-route="/ru/lesson">Continue to the next step</button>' +
      '<a href="/ru/lesson#step-1" id="step-1">Continue to the next step</a>' +
      '<img alt="An actionable hint" width="32" height="18">',
  );
});

await test('code, terminal commands, scripts, styles and textareas remain byte-identical', () => {
  const source =
    '<p>Read the next step</p><pre><code>git status --short\n$ npm test</code></pre>' +
    '<script>const message = "Read the next step";</script>' +
    '<style>.chapter { width: 32px; }</style><textarea>A useful hint</textarea>';
  const translated = translateHtml(source, 'en', dictionary);

  assert.equal(
    translated,
    '<p>Continue to the next step</p><pre><code>git status --short\n$ npm test</code></pre>' +
      '<script>const message = "Read the next step";</script>' +
      '<style>.chapter { width: 32px; }</style><textarea>A useful hint</textarea>',
  );
});

await test('learner-visible templates and SVG labels are translated without changing geometry', () => {
  const source =
    '<template id="guide-supplement"><p>Read the next step</p></template>' +
    '<svg viewBox="0 0 32 18" width="32"><title>A chapter title</title>' +
    '<text x="4" y="12">Read the next step</text></svg>';
  const translated = translateHtml(source, 'en', dictionary);

  assert.equal(
    translated,
    '<template id="guide-supplement"><p>Continue to the next step</p></template>' +
      '<svg viewBox="0 0 32 18" width="32"><title>English chapter title</title>' +
      '<text x="4" y="12">Continue to the next step</text></svg>',
  );
});

await test('Russian stays byte-identical and dynamic data keeps its structure', () => {
  const source = '<button aria-label="An accessible name">Read the next step</button>';
  assert.equal(translateHtml(source, 'ru', dictionary), source);
  assert.equal(
    translateHtml('<p>Current title</p>', 'he', { 'Current title': 'Localized title' }),
    '<p>Localized title</p>',
  );
  assert.deepEqual(
    translateTree(
      {
        stageId: '0',
        steps: [{ title: 'Current title', label: 'Current title', command: 'npm test' }],
      },
      dictionary,
    ),
    {
      stageId: '0',
      steps: [{ title: 'English title', label: 'English title', command: 'npm test' }],
    },
  );
});

await test('every page dictionary loads independently and pilot selections merge cleanly', () => {
  const catalogFiles = readdirSync(new URL('./i18n/catalogs/', import.meta.url)).filter((name) =>
    name.endsWith('.json'),
  );
  assert.ok(catalogFiles.length > 0);

  for (const filename of catalogFiles) {
    const dictionary = loadEnglishDictionary([filename]);
    assert.ok(Object.keys(dictionary).length > 0, filename);
    for (const [source, target] of Object.entries(dictionary)) {
      assert.ok(source.length > 0, `${filename}: source text must be non-empty`);
      assert.ok(target.trim().length > 0, `${filename}: translation is empty for ${source}`);
    }
  }

  for (const selected of [
    ['shared-ui', 'landing'],
    ['shared-ui', 'course-index-01', 'course-index-02', 'course-index-03', 'course-index-04'],
    ['shared-ui', 'guide-p1', 'guide-p1-2', 'guide-p1-3', 'guide-p1-4', 'guide-p1-5'],
    ['shared-ui', 'example-intent-plan'],
  ])
    assert.ok(Object.keys(loadEnglishDictionary(selected)).length > 0, selected.join(', '));

  assert.equal(
    loadEnglishDictionary(['shared-ui', 'example-intent-plan'])['Признаки успеха'],
    'Success Measures',
    'a page dictionary overrides shared-ui wording when both define the same key',
  );
});

await test('course terminology preserves the team name and distinguishes GitHub PR from GitLab MR', () => {
  const teamSource = 'Команда развития процессов AI PDLC';
  const teamEnglish = 'AI PDLC Process Development Team';
  const mergeRequestSource = 'Запрос на слияние (Merge Request, MR)';
  const mergeRequestEnglish = 'Merge request (MR)';
  const mergeRequestDescriptionSource =
    'Предложение влить правки из одной ветки в другую (в GitHub — Pull Request). В запросе люди проверяют разницу, оставляют замечания и комментарии; запрос с требованиями одобряет владелец продукта; запрос с кодом принимает техлид после ревью.';

  type Terminology = {
    roles: ReturnType<typeof loadEnglishDictionary>;
    glossary: ReturnType<typeof loadEnglishDictionary>;
  };
  const assertCourseTerminology = ({ roles, glossary }: Terminology): void => {
    assert.equal(
      roles[teamSource],
      teamEnglish,
      'the process team name has its approved English form',
    );
    assert.equal(
      glossary[mergeRequestSource],
      mergeRequestEnglish,
      'the GitLab term remains Merge Request (MR)',
    );
    assert.match(
      glossary[mergeRequestDescriptionSource] ?? '',
      /\bpull request\b[^.]*\bin GitHub\b/iu,
      'the glossary identifies GitHub’s term as Pull Request',
    );
  };

  const real: Terminology = {
    roles: loadEnglishDictionary(['reference-roles']),
    glossary: loadEnglishDictionary(['reference-glossary']),
  };
  assertCourseTerminology(real);
  assert.equal(
    translateHtml(`<p>${teamSource}</p>`, 'en', real.roles),
    `<p>${teamEnglish}</p>`,
    'the real course renderer applies the approved team-name pair',
  );
  assert.equal(
    translateHtml(`<dt>${mergeRequestSource}</dt>`, 'en', real.glossary),
    `<dt>${mergeRequestEnglish}</dt>`,
    'the real course renderer applies the Merge Request pair',
  );
  assert.match(
    translateHtml(`<p>${mergeRequestDescriptionSource}</p>`, 'en', real.glossary),
    /\bpull request\b[^.]*\bin GitHub\b/iu,
    'the rendered glossary keeps the GitHub Pull Request distinction',
  );

  const wrongTeam = { ...real, roles: { ...real.roles, [teamSource]: 'AI PDLC Team' } };
  const conflatedLabel = {
    ...real,
    glossary: { ...real.glossary, [mergeRequestSource]: 'Pull Request (PR)' },
  };
  const conflatedDescription = {
    ...real,
    glossary: {
      ...real.glossary,
      [mergeRequestDescriptionSource]: real.glossary[mergeRequestDescriptionSource]!.replace(
        /pull request/iu,
        'merge request',
      ),
    },
  };
  assert.throws(
    () => assertCourseTerminology(wrongTeam),
    /approved English form/u,
    'the negative control rejects a different process-team name',
  );
  assert.throws(
    () => assertCourseTerminology(conflatedLabel),
    /GitLab term remains Merge Request/u,
    'the negative control rejects substituting Pull Request (PR) for the GitLab term',
  );
  assert.throws(
    () => assertCourseTerminology(conflatedDescription),
    /glossary identifies GitHub’s term as Pull Request/u,
    'the negative control rejects conflating the GitHub term with Merge Request',
  );
});
