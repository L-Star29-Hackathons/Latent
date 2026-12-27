import type {
  BehaviorProgram,
  Bit,
  CircuitState,
  Experiment,
  Frame,
  HypothesisClass,
  InputEvent,
  ModuleId,
  OutputTrace,
  Policy,
  SignalName,
  VerificationResult,
} from './types'

const basicInputs: SignalName[] = ['CLK', 'D']
const allInputs: SignalName[] = [...basicInputs, 'CLEAR']
const policies: Policy[] = ['async', 'sync', 'ignore', 'release']

function checkProgram(p: BehaviorProgram) {
  if (!Number.isInteger(p.mask) || p.mask < 0 || p.mask > 15 || !policies.includes(p.policy)) {
    throw new RangeError('Use a four-bit capture mask and a supported clear policy.')
  }
}

function initial(d: Bit): CircuitState {
  if (d !== 0 && d !== 1) throw new RangeError('Initial D must be 0 or 1.')
  return { CLK: 0, D: d, CLEAR: 0, Q: 0 }
}

function step(p: BehaviorProgram, before: CircuitState, event: InputEvent): Frame {
  const after = { ...before }
  const key = event.signal
  after[key] = before[key] ? 0 : 1
  const category = 2 * before.CLK + after.CLK
  const forceClear =
    p.policy === 'async' || p.policy === 'release' || (p.policy === 'sync' && category === 1)
  const onRelease = p.policy === 'release' && before.CLEAR && !after.CLEAR

  let action: Frame['action'] = 'hold'
  if (after.CLEAR && forceClear) {
    after.Q = 0
    action = 'clear'
  } else if (onRelease || p.mask & (1 << category)) {
    after.Q = after.D
    action = 'capture'
  }
  return { before, after, event, action }
}

export function simulate(p: BehaviorProgram, x: Experiment): Frame[] {
  checkProgram(p)
  let state = initial(x.d)
  let previousTime = 0
  const frames: Frame[] = []
  for (const event of x.events) {
    if (!event || !allInputs.includes(event.signal)) throw new RangeError('Toggle only CLK, D or CLEAR.')
    if (!Number.isFinite(event.t) || event.t <= previousTime) {
      throw new RangeError('Use one input change per timestamp, in increasing order after t = 0.')
    }
    const frame = step(p, state, event)
    frames.push(frame)
    previousTime = event.t
    state = frame.after
  }
  return frames
}

export function trace(p: BehaviorProgram, x: Experiment): OutputTrace {
  return simulate(p, x).map((f) => f.after.Q)
}

// Every trace starts low, so its ordered Q transition times determine its entire trajectory.
export function sameTrajectory(p: BehaviorProgram, x: Experiment, y: Experiment): boolean {
  const changes = (run: Experiment) =>
    simulate(p, run)
      .filter((f) => f.before.Q !== f.after.Q)
      .map((f) => f.event.t)
  const a = changes(x)
  const b = changes(y)
  return a.length === b.length && a.every((t, i) => t === b[i])
}

// Only pairs with equal outputs enter the queue. Because Q is each program's entire
// memory, one shared state represents such a pair exactly. At most 16 states remain.
function stateId(s: CircuitState) {
  return 8 * s.CLEAR + 4 * s.CLK + 2 * s.D + s.Q
}

export function verify(
  a: BehaviorProgram,
  b: BehaviorProgram,
  reset: boolean,
  d: Bit = 1,
  limit = Infinity,
): VerificationResult {
  checkProgram(a)
  checkProgram(b)
  if (limit !== Infinity && (!Number.isInteger(limit) || limit < 0)) {
    throw new RangeError('The search limit must be a nonnegative number of states.')
  }
  const start = initial(d)
  const seen = new Set([stateId(start)])
  const queue: { state: CircuitState; events: InputEvent[] }[] = [{ state: start, events: [] }]
  let visited = 0
  let transitions = 0
  for (const { state, events } of queue) {
    if (visited === limit) return { status: 'unknown', visited, transitions }
    visited++
    for (const signal of reset ? allInputs : basicInputs) {
      const event = { signal, t: events.length + 1 }
      const left = step(a, state, event).after
      const right = step(b, state, event).after
      transitions++
      if (left.Q !== right.Q) {
        return { status: 'different', visited, transitions, witness: { d, events: [...events, event] } }
      }
      const id = stateId(left)
      if (!seen.has(id)) {
        seen.add(id)
        queue.push({ state: left, events: [...events, event] })
      }
    }
  }
  return { status: 'equivalent', visited, transitions }
}

export function target(module: ModuleId): BehaviorProgram {
  return { mask: module === 'edges' ? 4 : 2, policy: module === 'reset' ? 'async' : 'ignore' }
}

export function opening(module: ModuleId): Experiment {
  const sequences: Record<ModuleId, SignalName[]> = {
    perfect: ['CLK', 'CLK', 'D', 'CLK'],
    edges: ['CLK', 'D', 'CLK', 'D', 'CLK', 'CLK'],
    reset: ['CLK', 'CLEAR', 'CLEAR', 'CLK', 'D', 'CLK'],
  }
  return { d: 1, events: sequences[module].map((signal, i) => ({ signal, t: i + 1 })) }
}

const names: Partial<Record<number, string>> = {
  0: 'Hold forever',
  2: 'Rising edge',
  4: 'Falling edge',
  5: 'Low latch',
  6: 'Both edges',
  10: 'High latch',
  15: 'Follow D',
}
const suffix: Record<Policy, string> = {
  ignore: '',
  async: ' · async clear',
  sync: ' · sync clear',
  release: ' · capture on release',
}

export function nameOf(p: BehaviorProgram): string {
  const bits = [0, 1, 2, 3].map((i) => (p.mask >> i) & 1).join('')
  return (names[p.mask] ?? 'Capture ' + bits) + suffix[p.policy]
}

const guided: Record<ModuleId, number[]> = { perfect: [2, 10, 6], edges: [2, 4, 6], reset: [2] }
// Prefer familiar labels when a generated variant is equivalent to a named behavior.
const masks = Array.from({ length: 16 }, (_, i) => i).sort(
  (a, b) => Number(b in names) - Number(a in names),
)
const cache = new Map<string, HypothesisClass[]>()

export function classes(module: ModuleId, full: boolean): HypothesisClass[] {
  const key = module + '/' + full
  let groups = cache.get(key)
  if (!groups) {
    const reset = module === 'reset'
    const options: Policy[] = reset ? policies : ['ignore']
    groups = []
    for (const mask of full ? masks : guided[module]) {
      for (const policy of options) {
        const program = { mask, policy }
        const group = groups.find(
          (g) =>
            verify(g.program, program, reset, 1).status === 'equivalent' &&
            verify(g.program, program, reset, 0).status === 'equivalent',
        )
        if (group) group.variants.push(program)
        else groups.push({ program, variants: [program] })
      }
    }
    cache.set(key, groups)
  }
  // Repair edits should never leak into later sessions or benchmarks.
  return groups.map((g) => {
    const variants = g.variants.map((p) => ({ ...p }))
    return { program: variants[0]!, variants }
  })
}
