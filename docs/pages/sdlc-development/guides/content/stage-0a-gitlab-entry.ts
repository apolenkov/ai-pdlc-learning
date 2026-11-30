import type { LearnerStep } from '../../../../../scripts/learner-guide-types.ts';

import { steps as workingCopySteps } from './stage-0a-gitlab-entry-step-working-copy.ts';
import { steps as pushSteps } from './stage-0a-gitlab-entry-step-push.ts';

export const steps: LearnerStep[] = [...workingCopySteps, ...pushSteps];
