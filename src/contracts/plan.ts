import { z } from 'zod';
import { RecoveryAction } from './actions';

export const PLAN_SOURCES = ['ai', 'playbook'] as const;

/** A recovery plan: one to five actions, each of which raises the forecast, a reason for each, a short narration. */
export const Plan = z.strictObject({
  /** Who wrote it; the plan card says so. */
  source: z.enum(PLAN_SOURCES),
  steps: z
    .array(z.strictObject({ action: RecoveryAction, reason: z.string().min(1) }))
    .min(1)
    .max(5),
  narration: z.string().min(1),
});
export type Plan = z.infer<typeof Plan>;

/**
 * The longest brief the host sends: 1,500 tokens at a conservative three characters a token (English
 * and JSON usually run nearer four).
 */
export const PLAN_BRIEF_MAX_CHARS = 4500;

/** The body of `POST /api/plan`: the brief the Head Elf plans from. */
export const PlanRequest = z.strictObject({
  brief: z.string().min(1).max(PLAN_BRIEF_MAX_CHARS),
});
export type PlanRequest = z.infer<typeof PlanRequest>;

/** The request header that names the room the call is for; the service checks the caller hosts it. */
export const PLAN_ROOM_HEADER = 'X-Room-Code';

/** What the model writes: a plan without `source`, which the service adds once the plan passes. */
export const ModelPlan = Plan.omit({ source: true });
export type ModelPlan = z.infer<typeof ModelPlan>;

/** Why `POST /api/plan` answered with no plan, with the status that goes with each. */
export const PLAN_ERROR_STATUS = {
  badRequest: 400,
  unauthorized: 401,
  notHost: 403,
  capReached: 429,
  invalid: 502,
  unreachable: 502,
  timeout: 504,
  unavailable: 503,
} as const;
export type PlanError = keyof typeof PLAN_ERROR_STATUS;

/** The body of every non-200 answer from `POST /api/plan`. */
export const PlanErrorBody = z.strictObject({
  error: z.enum(Object.keys(PLAN_ERROR_STATUS) as [PlanError, ...PlanError[]]),
});
export type PlanErrorBody = z.infer<typeof PlanErrorBody>;

/**
 * Why the playbook's plan replaced the planner's: it did not match the schema, one of its actions did
 * not apply, its forecast gain fell short of the playbook's, it came too late, or it could not be
 * fetched.
 */
export const PLAN_FALLBACK_REASONS = [
  'invalid',
  'actionRejected',
  'weak',
  'timeout',
  'unreachable',
] as const;
export type PlanFallbackReason = (typeof PLAN_FALLBACK_REASONS)[number];

/** What the Head Elf answers: the plan to show, and why the playbook stood in, or null if it did not. */
export const HeadElfAnswer = z.strictObject({
  plan: Plan,
  fallback: z.enum(PLAN_FALLBACK_REASONS).nullable(),
});
export type HeadElfAnswer = z.infer<typeof HeadElfAnswer>;
