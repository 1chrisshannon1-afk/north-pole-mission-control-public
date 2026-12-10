// head-elf: builds the brief, asks a Planner, checks the plan against the engine and falls back to
// the playbook. Imports contracts and sim-core.

export { buildBrief, briefTokens, type Baseline } from './brief';
export {
  httpPlanner,
  playbookPlanner,
  type HttpPlannerOptions,
  type Planner,
  type PlannerRequest,
} from './planner';
export { askHeadElf, planGain, verifyPlan, type AskOptions } from './headElf';
export {
  checkLine,
  explainRequest,
  explainRound,
  httpExplainer,
  NoHostCredentials,
  scriptedLine,
  type Explainer,
  type HttpExplainerOptions,
  type RoundExplanation,
} from './explain';
