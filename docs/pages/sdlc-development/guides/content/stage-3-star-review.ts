import type { LearnerStep } from '../../../../../scripts/learner-guide-types.ts';

import { steps as checkSteps } from './stage-3-star-review-step-check.ts';
import { steps as handoffSteps } from './stage-3-star-review-step-handoff.ts';

export const steps: LearnerStep[] = [...checkSteps, ...handoffSteps];
