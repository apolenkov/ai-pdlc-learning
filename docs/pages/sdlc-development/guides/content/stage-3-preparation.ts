import type { LearnerStep } from '../../../../../scripts/learner-guide-types.ts';

import { steps as intentSteps } from './stage-3-preparation-step-intent.ts';
import { steps as branchSteps } from './stage-3-preparation-step-branch.ts';
import { steps as rulesSteps } from './stage-3-preparation-step-rules.ts';

export const steps: LearnerStep[] = [...intentSteps, ...branchSteps, ...rulesSteps];
