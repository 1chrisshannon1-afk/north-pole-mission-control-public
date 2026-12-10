import { z } from 'zod';
import { RecoveryAction } from './actions';
import { ModelExplanation } from './explain';
import { ModelPlan } from './plan';

/** The recovery actions the Head Elf may use, as a JSON Schema, for its brief. */
export function recoveryActionJsonSchema(): Record<string, unknown> {
  return z.toJSONSchema(z.discriminatedUnion('type', RecoveryAction.options), {
    target: 'draft-2020-12',
  });
}

/** The plan the model writes, as a JSON Schema: its structured output is constrained to this. */
export function modelPlanJsonSchema(): Record<string, unknown> {
  return z.toJSONSchema(ModelPlan, { target: 'draft-2020-12' });
}

/** The JSON Schema the model's explanation is constrained to. */
export function modelExplanationJsonSchema(): Record<string, unknown> {
  return z.toJSONSchema(ModelExplanation, { target: 'draft-2020-12' });
}
