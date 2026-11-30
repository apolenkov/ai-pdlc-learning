import type { LearnerStep } from '../../../../../scripts/learner-guide-types.ts';

import { steps as openSteps } from './stage-2-draft-step-open.ts';
import { steps as checkSteps } from './stage-2-draft-step-check.ts';

export const steps: LearnerStep[] = [...openSteps, ...checkSteps];
