import { classes, target, trace, verify } from './digital'
import { bestOf, infer } from './inference'
import { referenceLearner, type Learner } from './reference'
import type {
  BehaviorProgram,
  BenchmarkReport,
  BenchmarkRow,
  Bit,
  Experiment,
  Observation,
  Posterior,
  Strategy,
  Support,
} from './types'

const strategies: Strategy[] = ['fixed', 'random', 'disagreement', 'information']
const noiseRates = [0, 0.02, 0.05, 0.1]
const epsilon = 0.05
const budget = 4

// Park–Miller generator. Reset this stream for each policy/noise condition.
function stream(seed: number) {
  let state = 1 + (seed % 2147483646)
  return () => {
    state = (state * 48271) % 2147483647
    return state / 2147483647
  }
}

function prompt(d: Bit, code: string): Experiment {
  return {
    d,
    events: [...code].map((s, i) => ({
      signal: s === 'C' ? 'CLK' : s === 'D' ? 'D' : 'CLEAR',
      t: i + 1,
    })),
  }
}

function deck(reset: boolean, length: number, size: number, draw: () => number) {
  // First four form the fixed syllabus, also available to all other strategies.
  const fixed = reset
    ? ['1CXXCD', '1XCCXD', '0DCXCX', '0DXCXC']
    : ['1CCDCC', '1CDCCD', '0DCCDC', '0CDCDC']
  const codes = new Set(length === 5 ? fixed : [])
  const alphabet = reset ? 'CDX' : 'CD'
  while (codes.size < size) {
    let code = String(Math.floor(draw() * 2))
    for (let i = 0; i < length; i++) code += alphabet[Math.floor(draw() * alphabet.length)]
    if (code.includes('C') && (!reset || code.includes('X'))) codes.add(code)
  }
  return [...codes].map((code) => prompt(code[0] === '1' ? 1 : 0, code.slice(1)))
}

const key = (p: BehaviorProgram) => p.mask + '/' + p.policy
const order = (x: Experiment) => x.d + '/' + x.events.map((e) => e.signal).join('/')

function domain(reset: boolean, draw: () => number) {
  const module = reset ? 'reset' : 'perfect'
  const groups = classes(module, !reset)
  const candidates = deck(reset, 5, 24, draw)
  const unseen = deck(reset, 7, 16, draw)
  const learners: Learner[] = groups.map((g) => g.program)
  if (!reset) learners.push('toggle', 'coin')
  const predictions = new Map<string, Map<Experiment, Bit[]>>()
  const witnesses = new Map<string, number>()
  const signatures = new Set<string>()
  for (const { program } of groups) {
    const model = new Map([...candidates, ...unseen].map((x) => [x, trace(program, x)]))
    predictions.set(key(program), model)
    signatures.add(candidates.map((x) => model.get(x)!.join('')).join('/'))
    const length = (d: Bit) =>
      verify(target(module), program, reset, d).witness?.events.length ?? Infinity
    witnesses.set(key(program), Math.min(length(0), length(1)))
  }
  if (signatures.size !== groups.length) throw new Error('Candidate bank cannot separate all classes.')
  return { groups, candidates, unseen, learners, predictions, witnesses }
}

type Domain = ReturnType<typeof domain>

/** Expected Hamming distance between two posterior samples, ignoring correlations across time. */
function disagreement(rows: Support[], x: Experiment, bank: Domain) {
  const high = x.events.map(() => 0)
  for (const row of rows) {
    const bits = bank.predictions.get(key(row.program))!.get(x)!
    bits.forEach((v, i) => {
      high[i] = high[i]! + v * row.probability
    })
  }
  return high.reduce((sum, p) => sum + 2 * p * (1 - p), 0)
}

function select(
  strategy: Strategy,
  posterior: Posterior,
  bank: Domain,
  remaining: Experiment[],
  u: number,
) {
  switch (strategy) {
    case 'fixed':
      return remaining[0]!
    case 'random':
      return remaining[Math.floor(u * remaining.length)]!
    case 'information':
      return bestOf(posterior.rows, remaining, epsilon)
    case 'disagreement': {
      let max = -Infinity
      let best = remaining[0]!
      for (const x of remaining) {
        const score = disagreement(posterior.rows, x, bank)
        // Use the same deterministic tie-break as maximum information.
        if (score > max + 1e-12 || (Math.abs(score - max) <= 1e-12 && order(x) < order(best))) {
          best = x
          max = score
        }
      }
      return best
    }
  }
}

function holdout(bank: Domain, learner: BehaviorProgram, rows: Support[]) {
  // Percentage of whole unseen waveforms reproduced. Average tied leaders, never pick by order.
  const tied = rows.filter((row) => Math.abs(row.probability - rows[0]!.probability) < 1e-12)
  let hits = 0
  for (const x of bank.unseen) {
    const truth = referenceLearner(learner, x)
    for (const row of tied) {
      const bits = bank.predictions.get(key(row.program))!.get(x)!
      if (truth.every((v, i) => v === bits[i])) hits++
    }
  }
  return hits / (tied.length * bank.unseen.length)
}

function evaluate(
  banks: Domain[],
  seed: number,
  repeats: number,
  strategy: Strategy,
  noise: number,
  tick: () => void,
  fullBudget: boolean,
): BenchmarkRow {
  const start = performance.now()
  const draw = stream(seed)
  let n = 0,
    correct = 0,
    abstained = 0,
    wrong = 0,
    outsiders = 0,
    detected = 0
  let experiments = 0,
    decisions = 0,
    entropy = 0,
    predicted = 0
  let witness = 0,
    differing = 0
  for (let rep = 0; rep < repeats; rep++) {
    for (const bank of banks) {
      for (const learner of bank.learners) {
        // Pre-draw every slot even when a policy stops early, pairing errors by decision index.
        const slots = Array.from({ length: budget }, () => ({
          random: draw(),
          coins: Array.from({ length: 5 }, draw),
          flips: Array.from({ length: 5 }, draw),
        }))
        const remaining = [...bank.candidates]
        const history: Observation[] = []
        let posterior = infer(bank.groups, history, epsilon)
        for (const slot of slots) {
          const experiment = select(strategy, posterior, bank, remaining, slot.random)
          remaining.splice(remaining.indexOf(experiment), 1)
          let i = 0
          const clean = referenceLearner(learner, experiment, () => slot.coins[i++]!)
          const answers = clean.map((v, j) => (slot.flips[j]! < noise ? (v ? 0 : 1) : v))
          history.push({ experiment, answers })
          posterior = infer(bank.groups, history, epsilon)
          if (!fullBudget && posterior.status === 'supported') break
        }
        n++
        experiments += history.length
        decisions += posterior.decisions
        entropy += posterior.entropy
        const winner = posterior.rows[0]!.program
        const identified = posterior.status === 'supported'
        if (typeof learner === 'string') {
          outsiders++
          if (posterior.status === 'unsupported' || posterior.status === 'conflicting') detected++
        } else {
          predicted += holdout(bank, learner, posterior.rows)
        }
        if (!identified) abstained++
        else {
          if (typeof learner !== 'string' && key(winner) === key(learner)) correct++
          else wrong++
          const length = bank.witnesses.get(key(winner))!
          if (Number.isFinite(length)) {
            witness += length
            differing++
          }
        }
        tick()
      }
    }
  }
  return {
    strategy,
    noise,
    trials: n,
    accuracy: correct / (n - outsiders),
    experiments: experiments / n,
    decisions: decisions / n,
    entropy: entropy / n,
    unsupportedDetected: detected / outsiders,
    wrongConfident: wrong / n,
    abstentions: abstained / n,
    runtimeMs: performance.now() - start,
    witnessLength: differing ? witness / differing : 0,
    holdoutAccuracy: predicted / (n - outsiders),
  }
}

export function benchmark(
  seed: number,
  repeats: number,
  progress?: (fraction: number) => void,
  fullBudget = false,
): BenchmarkReport {
  if (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xffffffff)
    throw new RangeError('Seed must be an integer from 0 through 4294967295.')
  if (!Number.isInteger(repeats) || repeats < 1 || repeats > 100)
    throw new RangeError('Use 1 to 100 repeats.')
  const draw = stream((seed ^ 0x59856df) >>> 0)
  const banks = [domain(false, draw), domain(true, draw)]
  const total =
    banks.reduce((s, bank) => s + bank.learners.length, 0) *
    noiseRates.length *
    strategies.length *
    repeats
  let done = 0
  const tick = () => {
    done++
    if (done === total || done % Math.ceil(total / 100) === 0) progress?.(done / total)
  }
  const rows = noiseRates.flatMap((noise) =>
    strategies.map((strategy) => evaluate(banks, seed, repeats, strategy, noise, tick, fullBudget)),
  )
  return { seed, repeats, rows }
}
