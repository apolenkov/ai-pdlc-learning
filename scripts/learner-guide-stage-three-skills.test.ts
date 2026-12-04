import assert from 'node:assert/strict';
import test from 'node:test';
import { loadGuides } from './learner-guide-test-support.ts';

// OpenSpec 2.3.0: init --tools none writes three files; the project skills and the
// openspec router come with the checkout in .agents/skills/ (change align-openspec-toolchain).
await test('step 3 names every init file and the supplied OpenSpec 2.3.0 skills', async () => {
  const step = (await loadGuides())['3'].steps.find(
    (item) => item.title === 'Обновите правила и подготовьте OpenSpec',
  );
  assert.ok(step);
  const text = JSON.stringify(step);
  for (const file of [
    'openspec/config.yaml',
    'openspec/specs/.gitkeep',
    'openspec/changes/archive/.gitkeep',
  ]) {
    assert.ok(text.includes(file), `init --tools none creates ${file}`);
  }
  for (const skill of [
    'openspec',
    'openspec-explore',
    'openspec-propose',
    'openspec-update-change',
  ]) {
    assert.ok(
      step.variantB?.includes(`<code>${skill}</code>`),
      `the standalone sample lists the ${skill} skill`,
    );
  }
  assert.match(
    step.trouble,
    /\.agents\/skills\/[\s\S]*организатору[\s\S]*Не создавайте навыки сами/u,
    'missing skills go to the organizer; the learner does not create them',
  );
  const shot = step.screenshots?.find(
    (item) => item.src === 'assets/route-r3-vscode-init-current.jpg',
  );
  assert.ok(shot, 'the step 3 explorer capture is referenced');
  assert.match(shot.alt, /\.agents\/skills[^.]*маршрутизатором openspec/u);
  assert.doesNotMatch(
    JSON.stringify(shot),
    /\.kilo\//u,
    'OpenSpec 2.x keeps no skills under .kilo/, so the capture must not claim it',
  );
});
