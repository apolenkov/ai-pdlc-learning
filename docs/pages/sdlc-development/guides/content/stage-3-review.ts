import type { LearnerStep } from '../../../../../scripts/learner-guide-types.ts';

import { steps as commitSteps } from './stage-3-review-step-commit.ts';
import { steps as mergeRequestSteps } from './stage-3-review-step-merge-request.ts';
import { steps as handoffSteps } from './stage-3-review-step-handoff.ts';

export const steps: LearnerStep[] = [...commitSteps, ...mergeRequestSteps, ...handoffSteps];
