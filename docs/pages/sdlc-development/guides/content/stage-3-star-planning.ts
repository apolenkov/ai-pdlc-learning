import type { LearnerStep } from '../../../../../scripts/learner-guide-types.ts';

import { steps as jiraSteps } from './stage-3-star-planning-step-jira.ts';
import { steps as dialogSteps } from './stage-3-star-planning-step-dialog.ts';
import { steps as forkSteps } from './stage-3-star-planning-step-fork.ts';
import { steps as changeSteps } from './stage-3-star-planning-step-change.ts';

export const steps: LearnerStep[] = [...jiraSteps, ...dialogSteps, ...forkSteps, ...changeSteps];
