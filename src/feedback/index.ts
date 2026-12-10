// feedback: phone alerts (vibrate, jingle, flash, wake lock), each behind a capability check.
// Imports contracts only.
export { createAlertTracker } from './alerts';
export type { AlertTracker } from './alerts';
export { browserEnv, createFeedback, detectCapabilities, planAlert } from './feedback';
export type {
  AlertOutcome,
  AlertPlan,
  Capabilities,
  Feedback,
  FeedbackEnv,
  Unlocked,
} from './feedback';
