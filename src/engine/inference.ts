import { sameTrajectory, target, trace } from './digital'
import type {
  BehaviorProgram,
  Bit,
  Experiment,
  ExperimentCandidate,
  ExperimentScore,
  HypothesisClass,
  InferenceConfiguration,
  InputEvent,
  ModuleId,
  Observation,
  OutputTrace,
  Posterior,
  SignalName,
  Support,
} from './types'

// Key by value so an edited experiment or a repaired program cannot reuse stale evidence.
const predictions = new Map<string, Map<string, OutputTrace>>()
function predictor(x: Experiment) {
  const key = JSON.stringify(x)
  let cached = predictions.get(key)
  if (!cached) {
    if (predictions.size >= 1024) predictions.delete(predictions.keys().next().value!)
    cached = new Map()
    predictions.set(key, cached)
  }
  return (p: BehaviorProgram) => {
    const id = p.policy + p.mask
    let bits = cached.get(id)
    if (!bits) {
      bits = trace(p, x)
      cached.set(id, bits)
    }
    return bits
  }
}

function checkNoise(epsilon: number) {
  if (!(epsilon >= 0 && epsilon <= 0.5))
    throw new RangeError('Error probability must be between 0 and 0.5.')
}
const surprise = (p: number) => (p > 0 ? -p * Math.log2(p) : 0)
const compareId = (a: Support, b: Support) =>
  a.program.mask - b.program.mask || a.program.policy.localeCompare(b.program.policy)

// Upper-tail test against the best-fitting program. If even that program fails,
// every supported program observed at least this many mismatches.
function unlikely(n: number, misses: number, epsilon: number) {
  if (misses <= n * epsilon) return false
  let logMass = n * Math.log1p(-epsilon)
  const logOdds = Math.log(epsilon) - Math.log1p(-epsilon)
  let tail = 0
  for (let k = 1; k <= n; k++) {
    logMass += Math.log((n - k + 1) / k) + logOdds
    if (k >= misses) tail += Math.exp(logMass)
    if (tail > 0.01) return false
  }
  return true
}

export function infer(
  classes: HypothesisClass[],
  observations: Observation[],
  epsilon: number,
): Posterior {
  checkNoise(epsilon)
  if (!classes.length) throw new RangeError('At least one behavior class is required.')
  let decisions = 0
  const evidence = observations.map(({ experiment, answers }) => {
    if (
      answers.length !== experiment.events.length ||
      Array.from(answers).some((b) => b !== 0 && b !== 1)
    ) {
      throw new RangeError('Make one explicit binary decision for each event.')
    }
    decisions += answers.length
    return { answers, predict: predictor(experiment) }
  })
  const rows = classes
    .map((group) => {
      let mismatches = 0
      for (const { answers, predict } of evidence) {
        const bits = predict(group.program)
        for (let i = 0; i < answers.length; i++) if (bits[i] !== answers[i]) mismatches++
      }
      const logLikelihood =
        (decisions - mismatches) * Math.log1p(-epsilon) +
        (mismatches ? mismatches * Math.log(epsilon) : 0)
      return { ...group, mismatches, logLikelihood, probability: 0 }
    })
    .sort((a, b) => a.mismatches - b.mismatches || compareId(a, b))
  const top = rows[0]!
  const conflict = top.logLikelihood === -Infinity
  // Normalize in log space, isolating all-impossible observations from the update.
  const weights = rows.map((row) => (conflict ? 1 : Math.exp(row.logLikelihood - top.logLikelihood)))
  const sum = weights.reduce((total, w) => total + w, 0)
  rows.forEach((row, i) => {
    row.probability = weights[i]! / sum
  })
  const logBayesFactor = top.logLikelihood + Math.log(sum / rows.length) + decisions * Math.LN2
  const status = conflict
    ? 'conflicting'
    : logBayesFactor <= Math.log(0.1) || unlikely(decisions, top.mismatches, epsilon)
      ? 'unsupported'
      : decisions && top.probability >= 0.85 && logBayesFactor >= 0
        ? 'supported'
        : 'insufficient'
  return {
    rows,
    status,
    decisions,
    logBayesFactor,
    entropy: rows.reduce((h, r) => h + surprise(r.probability), 0),
    exact: rows.filter((r) => !r.mismatches).length,
  }
}

// I(program; response) = H(response) - n H_binary(epsilon). First aggregate equal
// predicted traces, then apply each binary error channel to every possible vector.
// This yields the exact noisy predictive distribution in O(n 2^n), not Monte Carlo.
function evaluate(rows: Support[], x: Experiment, epsilon: number, cutoff = Infinity) {
  const n = x.events.length
  if (n > 8) throw new RangeError('Design search is limited to eight events.')
  const mass = new Float64Array(1 << n)
  const predict = predictor(x)
  let partitions = 0
  const front = new Set<number>()
  for (const row of rows) {
    if (row.probability === 0) continue
    let code = 0
    for (const bit of predict(row.program)) code = 2 * code + bit
    if (row.probability >= cutoff) front.add(code)
    if (!mass[code]) partitions++
    mass[code] = mass[code]! + row.probability
  }
  if (partitions <= 1 || epsilon === 0.5) return { gain: 0, partitions, leaders: front.size }
  if (epsilon > 0) {
    for (let stride = 1; stride < mass.length; stride *= 2) {
      for (let block = 0; block < mass.length; block += 2 * stride) {
        for (let i = block; i < block + stride; i++) {
          const a = mass[i]!,
            b = mass[i + stride]!
          mass[i] = (1 - epsilon) * a + epsilon * b
          mass[i + stride] = (1 - epsilon) * b + epsilon * a
        }
      }
    }
  }
  let entropy = 0
  for (const p of mass) entropy += surprise(p)
  return {
    gain: Math.max(0, entropy - n * (surprise(epsilon) + surprise(1 - epsilon))),
    partitions,
    leaders: front.size,
  }
}

export function gain(rows: Support[], x: Experiment, epsilon: number) {
  checkNoise(epsilon)
  return evaluate(rows, x, epsilon).gain
}

// Timestamps affect the teaching constraint but not predicted post-event bits.
const order = (x: Experiment) => x.d + '/' + x.events.map((e) => e.signal).join('/')
const signals: Record<string, SignalName> = { C: 'CLK', D: 'D', R: 'CLEAR' }
export function pool(reset: boolean): Experiment[] {
  const sequences: string[] = []
  function extend(prefix: string) {
    if (prefix.length >= 3 && prefix.includes('C') && (!reset || prefix.includes('R')))
      sequences.push(prefix)
    if (prefix.length < (reset ? 5 : 6)) {
      for (const c of reset ? 'CDR' : 'CD') extend(prefix + c)
    }
  }
  extend('')
  sequences.push(
    ...(reset
      ? ['CRRCDC', 'CDRCRC', 'CRCRDC', 'CDRCDRC', 'DCRRCDC', 'CCRCDRDC', 'CRDCRDCC']
      : ['CCDCDCC', 'CDCCDCD', 'DCCDCDCC', 'CDCDCDCC']),
  )
  return sequences.flatMap((word) =>
    ([1, 0] as Bit[]).map((d) => ({
      d,
      events: Array.from(word, (c, i) => ({ signal: signals[c]!, t: i + 1 })),
    })),
  )
}

const tolerance = 1e-12
export function bestOf(rows: Support[], candidates: Experiment[], epsilon: number) {
  checkNoise(epsilon)
  if (!candidates.length) throw new RangeError('Provide at least one valid experiment.')
  let winner = candidates[0]!,
    highest = -1
  for (const x of candidates) {
    const score = evaluate(rows, x, epsilon).gain
    if (
      score > highest + tolerance ||
      (Math.abs(score - highest) <= tolerance &&
        (x.events.length < winner.events.length ||
          (x.events.length === winner.events.length && order(x) < order(winner))))
    ) {
      winner = x
      highest = score
    }
  }
  return winner
}

interface Edit extends ExperimentCandidate {
  cost: number
}
function edits(x: Experiment, reset: boolean) {
  const out: Edit[] = []
  const add = (events: InputEvent[], reason: string, cost = 1, d: Bit = x.d) => {
    if (events.length < 3 || events.length > 8) return
    // Preserve readable decision targets even after many successive edits.
    if (!events.every(({ t }, i) => t <= 12 && t - (events[i - 1]?.t ?? 0) >= 0.25)) return
    out.push({ experiment: { d, events }, reason, cost })
  }
  const gap = (events: InputEvent[], i: number) => {
    const start = events[i - 1]?.t ?? 0
    const end = events[i]?.t ?? start + 2
    return { start, end, mid: (start + end) / 2 }
  }
  const at = (t: number) => String(Number(t.toFixed(5)))
  for (const [i, event] of x.events.entries()) {
    const { signal, t } = event
    if (signal === 'CLK') continue
    const rest = x.events.filter((_, index) => index !== i)
    add(rest, 'Remove ' + signal + ' at t = ' + at(t) + '.')
    for (let j = 0; j <= rest.length; j++) {
      if (i === j) continue
      const { mid } = gap(rest, j)
      add(
        [...rest.slice(0, j), { signal, t: mid }, ...rest.slice(j)],
        'Move ' + signal + ' from t = ' + at(t) + ' to t = ' + at(mid) + '.',
      )
    }
  }
  const inputs: SignalName[] = reset ? ['D', 'CLEAR'] : ['D']
  for (let i = 0; i <= x.events.length; i++) {
    const { start, end, mid } = gap(x.events, i)
    const left = x.events.slice(0, i),
      right = x.events.slice(i)
    for (const signal of inputs) {
      add([...left, { signal, t: mid }, ...right], 'Toggle ' + signal + ' at t = ' + at(mid) + '.')
      add(
        [...left, { signal, t: (start + mid) / 2 }, { signal, t: (end + mid) / 2 }, ...right],
        'Add a short ' + signal + ' pulse around t = ' + at(mid) + '.',
        2,
      )
    }
  }
  const d = x.d ? 0 : 1
  add(x.events, 'Start with D = ' + d + '.', 1, d)
  return out
}

type Ranked = Edit & { gain: number; partitions: number; preserved: boolean; leaders: number }
function better(a: Ranked, b: Ranked, minimal: boolean) {
  if (minimal) {
    // Tiny residual weights can otherwise reward many irrelevant partitions.
    const separatesLeaders = a.leaders > 1
    if (separatesLeaders !== b.leaders > 1) return separatesLeaders
    if (a.preserved !== b.preserved) return a.preserved
    if (a.cost !== b.cost) return a.cost < b.cost
    if (a.leaders !== b.leaders) return a.leaders > b.leaders
  }
  if (Math.abs(a.gain - b.gain) > tolerance) return a.gain > b.gain
  const n = a.experiment.events.length,
    m = b.experiment.events.length
  if (n !== m) return n < m
  if (a.cost !== b.cost) return a.cost < b.cost
  if (a.preserved !== b.preserved) return a.preserved
  return order(a.experiment) < order(b.experiment)
}

export function choose(
  posterior: Posterior,
  history: Observation[],
  module: ModuleId,
  config: InferenceConfiguration,
): ExperimentScore | null {
  checkNoise(config.epsilon)
  if (posterior.status === 'conflicting' || posterior.entropy === 0) return null
  const last = history.at(-1)?.experiment
  const reset = module === 'reset'
  const intended = target(module)
  const used = new Set(history.map((o) => order(o.experiment)))
  const cutoff = posterior.rows.map((r) => r.probability).sort((a, b) => b - a)[1] ?? 0
  const candidates = last ? edits(last, reset) : []
  for (const experiment of pool(reset)) {
    candidates.push({ experiment, cost: 3, reason: 'Try a different sequence of input changes.' })
  }
  let best: Ranked | undefined
  const tested = new Set<string>()
  for (const candidate of candidates) {
    const x = candidate.experiment
    const sequence = order(x)
    if (used.has(sequence)) continue
    // An edit may also appear in the library. Count it once, retaining the edit's lower cost.
    const key = sequence + '/' + x.events.map((e) => e.t).join('/')
    if (tested.has(key)) continue
    tested.add(key)
    const score = evaluate(posterior.rows, x, config.epsilon, cutoff)
    if (score.gain <= tolerance) continue
    const preserved = !!last && sameTrajectory(intended, last, x)
    const ranked = { ...candidate, ...score, preserved }
    if (!best || better(ranked, best, config.mode === 'minimal')) best = ranked
  }
  if (!best) return null
  const { experiment, gain, partitions, preserved, reason } = best
  return { experiment, gain, partitions, preserved, reason, searched: tested.size }
}
