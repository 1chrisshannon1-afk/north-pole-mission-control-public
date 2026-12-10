import { z } from 'zod';
import { DisasterId } from './ids';

/** The path of the Head Elf's explanation call, beside `/api/plan`. */
export const EXPLAIN_PATH = '/api/explain';

/** The longest explanation line, in characters: one line a stage audience reads in a glance. */
export const EXPLAIN_LINE_MAX = 200;

export const EXPLAIN_SOURCES = ['ai', 'scripted'] as const;
export type ExplainSource = (typeof EXPLAIN_SOURCES)[number];

/**
 * The body of `POST /api/explain`: the disaster that happened, what it cost (readiness in whole
 * percent, before and after) and the fix the game's rules chose. Nothing a player typed.
 */
export const ExplainRequest = z.strictObject({
  disaster: DisasterId,
  /** The disaster's display name ("Cookie oven breaks"), which the model is given in place of the id. */
  name: z.string().min(1).max(60).optional(),
  from: z.int().min(0).max(100),
  to: z.int().min(0).max(100),
  /** The label of the fix chosen, such as "Dig out the Woodshop". */
  fix: z.string().min(1).max(120),
});
export type ExplainRequest = z.infer<typeof ExplainRequest>;

/** What the model writes: the one line. */
export const ModelExplanation = z.strictObject({
  line: z.string().min(1).max(EXPLAIN_LINE_MAX),
});
export type ModelExplanation = z.infer<typeof ModelExplanation>;

/** The 200 body: the line, labelled as the AI's. */
export const Explanation = ModelExplanation.extend({ source: z.literal('ai') });
export type Explanation = z.infer<typeof Explanation>;
