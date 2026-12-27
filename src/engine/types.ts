export type Bit = 0 | 1
export type SignalName = 'CLK' | 'D' | 'CLEAR'
export type CircuitState = Record<SignalName | 'Q', Bit>
export interface InputEvent {
  t: number
  signal: SignalName
} // toggle just this input
export interface Experiment {
  d: Bit
  events: InputEvent[]
} // CLK=CLEAR=Q=0
export type OutputTrace = Bit[] // post-event only
export type Policy = 'ignore' | 'async' | 'sync' | 'release'
export interface BehaviorRule {
  mask: number
  policy: Policy
} // bit index 2*oldCLK+newCLK
export type BehaviorProgram = BehaviorRule
export interface Frame {
  before: CircuitState
  after: CircuitState
  event: InputEvent
  action: 'hold' | 'capture' | 'clear'
}
export type ModuleId = 'perfect' | 'edges' | 'reset'
export type Hypothesis = BehaviorProgram
export interface HypothesisClass {
  program: BehaviorProgram
  variants: BehaviorProgram[]
} // includes representative
export interface Observation {
  experiment: Experiment
  answers: OutputTrace
  audit?: boolean
  prompt?: ExperimentScore
}
export interface InferenceConfiguration {
  epsilon: number
  mode: 'minimal' | 'maximum'
}
export interface Support extends HypothesisClass {
  probability: number
  logLikelihood: number
  mismatches: number
}
export interface Posterior {
  rows: Support[]
  entropy: number
  status: 'insufficient' | 'supported' | 'conflicting' | 'unsupported'
  decisions: number
  exact: number
  logBayesFactor: number
}
export interface ExperimentCandidate {
  experiment: Experiment
  reason: string
}
export interface ExperimentScore extends ExperimentCandidate {
  gain: number
  preserved: boolean
  partitions: number
  searched: number
}
export type Counterexample = Experiment
export interface VerificationResult {
  status: 'equivalent' | 'different' | 'unknown'
  witness?: Counterexample
  visited: number
  transitions: number
}
export type RepairAction = { index: number } | { policy: Policy }
export type Strategy = 'random' | 'fixed' | 'disagreement' | 'information'
export interface BenchmarkRow {
  strategy: Strategy
  noise: number
  trials: number
  accuracy: number
  experiments: number
  decisions: number
  entropy: number
  unsupportedDetected: number
  wrongConfident: number
  abstentions: number
  runtimeMs: number
  witnessLength: number
  holdoutAccuracy: number
}
export interface BenchmarkReport {
  seed: number
  repeats: number
  rows: BenchmarkRow[]
}
export interface LearningSession {
  module: ModuleId
  full: boolean
  config: InferenceConfiguration
  observations: Observation[]
  experiment: Experiment
  draft: (Bit | null)[]
}
