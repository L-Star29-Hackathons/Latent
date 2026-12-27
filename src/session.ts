import { opening, simulate, target, verify } from './engine/digital'
import type {
  BehaviorProgram,
  Bit,
  Experiment,
  ExperimentScore,
  LearningSession,
  ModuleId,
  SignalName,
  VerificationResult,
} from './engine/types'

export const titles = {
  perfect: 'The Perfect Answer',
  edges: 'The Falling Edge',
  reset: 'Reset Without a Clock',
}
export const targets = {
  perfect: 'Rising-edge D flip-flop',
  edges: 'Falling-edge D flip-flop',
  reset: 'D flip-flop with asynchronous clear',
}
export type Draft = (Bit | null)[]
export interface Lab extends LearningSession {
  phase: 'predict' | 'review' | 'repair' | 'transfer' | 'result'
  prompt?: ExperimentScore
  audit?: boolean
  original?: BehaviorProgram
  edited?: BehaviorProgram
  sandbox?: Experiment
  transfers: { experiment: Experiment; answers: Bit[] }[]
  examples: number[]
}
export const blank = (x: Experiment): Draft => x.events.map(() => null)
export function fresh(module: ModuleId): Lab {
  const experiment = opening(module)
  return {
    module,
    full: false,
    config: { epsilon: 0.05, mode: 'minimal' },
    observations: [],
    experiment,
    draft: blank(experiment),
    phase: 'predict',
    transfers: [],
    examples: [],
  }
}
export const sessionKey = (module: ModuleId) => 'latent-v1-' + module
export function load(module: ModuleId): Lab {
  try {
    // Keep drafts saved before the rename available until this lesson is saved again.
    const draft = localStorage.getItem(sessionKey(module)) ?? localStorage.getItem('ghost-v1-' + module)
    const s = JSON.parse(draft ?? 'null') as Lab
    if (
      s?.module === module &&
      s.experiment.events.length === s.draft.length &&
      Array.isArray(s.examples) &&
      Array.isArray(s.transfers) &&
      ['predict', 'review', 'repair', 'transfer', 'result'].includes(s.phase) &&
      s.draft.every((b) => b === null || b === 0 || b === 1) &&
      [0, 0.02, 0.05, 0.1].includes(s.config.epsilon) &&
      ['minimal', 'maximum'].includes(s.config.mode)
    ) {
      simulate(target(module), s.experiment)
      if (s.phase !== 'predict' && !s.observations.length) return fresh(module)
      if (s.phase === 'repair' || s.phase === 'transfer' || s.phase === 'result') {
        simulate(s.original!, s.sandbox!)
        simulate(s.edited!, s.sandbox!)
      }
      if (
        [...s.observations, ...s.transfers].every(
          (o) =>
            simulate(target(module), o.experiment).length === o.answers.length &&
            o.answers.every((b) => b === 0 || b === 1),
        )
      )
        return s
    }
  } catch {
    /* An unreadable draft cannot be used as evidence. */
  }
  return fresh(module)
}
export function proof(a: BehaviorProgram, b: BehaviorProgram, reset: boolean): VerificationResult {
  const runs = ([1, 0] as const).map((d) => verify(a, b, reset, d))
  const witness = runs
    .flatMap((v) => (v.witness ? [v.witness] : []))
    .sort((a, b) => a.events.length - b.events.length)[0]
  return {
    status: witness
      ? 'different'
      : runs.every((r) => r.status === 'equivalent')
        ? 'equivalent'
        : 'unknown',
    witness,
    visited: runs[0].visited + runs[1].visited,
    transitions: runs[0].transitions + runs[1].transitions,
  }
}
const key = (x: Experiment) => x.d + x.events.map((e) => e.signal).join()
export function transfer(s: Lab): Experiment {
  // Unseen input words, including a meaningful opportunity to retest the original discrepancy.
  const used = new Set([...s.observations, ...s.transfers].map((o) => key(o.experiment)))
  const p = target(s.module)
  const choices: Experiment[] = []
  for (let n = 6; choices.length === 0; n++) {
    for (let i = 0; i < 2 ** (n + 1); i++) {
      const word: SignalName[] = Array.from({ length: n }, (_, k) => ((i >> k) & 1 ? 'D' : 'CLK'))
      if (s.module === 'reset') word.splice(2, 0, 'CLEAR', 'CLEAR')
      const x: Experiment = {
        d: ((i >> n) & 1) as Bit,
        events: word.map((signal, t) => ({ t: t + 1, signal })),
      }
      if (used.has(key(x))) continue
      const frames = simulate(p, x)
      if (
        !frames.some((f) => f.after.Q) ||
        !frames.some((f) => f.event.signal === 'D') ||
        !frames.some((f) => f.before.Q && !f.after.Q)
      )
        continue
      if (s.module === 'reset' && !frames.some((f) => f.before.Q && f.action === 'clear')) continue
      choices.push(x)
    }
  }
  const probes = choices.filter((x) => {
    const intended = simulate(p, x)
    return simulate(s.original!, x).some((f, i) => f.after.Q !== intended[i].after.Q)
  })
  const pool = probes.length ? probes : choices
  // Challenge the out-of-family T flip-flop that fooled early stopping in the benchmark.
  const challenge = pool.filter((x) => !x.d && x.events[0].signal === 'CLK')
  const final = challenge.length ? challenge : pool
  return final[Math.floor(Math.random() * final.length)]
}
export function download(data: unknown, name: string) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
  )
  const a = document.createElement('a')
  a.href = url
  a.download = name + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}
