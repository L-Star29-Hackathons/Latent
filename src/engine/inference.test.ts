import { describe, expect, it } from 'vitest'
import { classes, opening, target, sameTrajectory } from './digital'
import { referenceLearner, referenceTarget } from './reference'
import { bestOf, choose, gain, infer, pool } from './inference'
import type { Experiment, Observation, Support } from './types'

const guided = classes('perfect', false)
const x = opening('perfect')
const perfect = { experiment: x, answers: referenceTarget(x, false) }
const probe: Experiment = {
  d: 1,
  events: [
    { t: 1, signal: 'CLK' },
    { t: 1.5, signal: 'D' },
    { t: 2, signal: 'CLK' },
    { t: 4, signal: 'CLK' },
  ],
}
const wrong: Observation = { experiment: x, answers: [0, 0, 0, 1] }
const minimal = { mode: 'minimal' as const, epsilon: 0.05 }

// Independent, deliberately slow enumeration using the definition of mutual information.
function directGain(rows: Support[], experiment: Experiment, e: number) {
  const predictions = rows.map((row) => referenceLearner(row.program, experiment))
  let bits = 0
  for (let y = 0; y < 2 ** experiment.events.length; y++) {
    const likelihoods = predictions.map((prediction) =>
      prediction.reduce<number>((p, b, i) => p * (b === ((y >> i) & 1) ? 1 - e : e), 1),
    )
    const marginal = rows.reduce((p, r, j) => p + r.probability * likelihoods[j]!, 0)
    if (marginal) {
      rows.forEach((r, j) => {
        const likelihood = likelihoods[j]!
        if (likelihood) bits += r.probability * likelihood * Math.log2(likelihood / marginal)
      })
    }
  }
  return bits
}

describe('Bayesian updates', () => {
  it('is uniform over behavior classes, not syntactic variants', () => {
    const groups = classes('perfect', true)
    const prior = infer(groups, [], 0.05)
    expect(prior.status).toBe('insufficient')
    expect(prior.logBayesFactor).toBe(0)
    expect(prior.rows.every((row) => row.probability === 1 / groups.length)).toBe(true)
  })
  it('uses one likelihood factor per decision and recomputes when a response changes', () => {
    const obs: Observation = { experiment: probe, answers: [1, 0, 0, 0] }
    const result = infer(guided, [perfect, obs], 0.05)
    expect(result.status).toBe('supported')
    expect(result.decisions).toBe(8)
    expect(result.exact).toBe(1)
    expect(result.rows.map((r) => r.mismatches)).toEqual([0, 1, 2])
    expect(result.rows[0]!.program.mask).toBe(10)
    expect(result.rows[0]!.probability).toBeCloseTo(361 / 381, 12)
    expect(result.rows[1]!.logLikelihood).toBeCloseTo(7 * Math.log(0.95) + Math.log(0.05))
    obs.answers[1] = 1
    expect(infer(guided, [perfect, obs], 0.05).rows[0]!.program.mask).toBe(6)
  })
  it('ignores duration, updates the simulation cache after an input edit, rejects missing evidence', () => {
    const experiment = structuredClone(x)
    experiment.events[3]!.t = 4000
    const response = { experiment, answers: perfect.answers }
    expect(infer(guided, [response], 0.05)).toEqual(infer(guided, [perfect], 0.05))
    experiment.events[1]!.signal = 'D'
    expect(infer(guided, [response], 0.05).exact).toBe(0)
    expect(() => infer(guided, [{ experiment, answers: [1] }], 0.05)).toThrow()
    expect(() => infer(guided, [{ experiment, answers: Array(4) }], 0.05)).toThrow()
    expect(() => infer(guided, [], NaN)).toThrow()
    expect(() => infer([], [], 0)).toThrow()
  })
  it('abstains on impossible data and on poor fit even with confident relative support', () => {
    const conflict = infer(guided, [perfect, wrong], 0)
    expect(conflict.status).toBe('conflicting')
    expect(conflict.rows.every((r) => r.probability === 1 / 3)).toBe(true)
    expect(choose(conflict, [perfect, wrong], 'perfect', { ...minimal, epsilon: 0 })).toBeNull()
    const unsupported = infer(guided, [wrong, wrong, { experiment: probe, answers: [1, 0, 0, 0] }], 0.05)
    expect(unsupported.rows[0]!.probability).toBeGreaterThan(0.9)
    expect(unsupported.status).toBe('unsupported')
    // Stronger than a fair coin but an implausibly large number of errors.
    const tail = infer(guided, [...Array(16).fill(perfect), ...Array(4).fill(wrong)], 0.05)
    expect(tail.logBayesFactor).toBeGreaterThan(0)
    expect(tail.status).toBe('unsupported')
  })
  it('normalizes long, unlikely evidence without underflow in the denominator', () => {
    const posterior = infer(guided, Array(2000).fill(wrong), 0.05)
    expect(posterior.rows.reduce((s, r) => s + r.probability, 0)).toBeCloseTo(1)
    expect(Number.isFinite(posterior.logBayesFactor)).toBe(true)
    expect(posterior.entropy).toBeCloseTo(Math.log2(3))
  })
  for (const module of ['perfect', 'reset'] as const) {
    it('retains each noiseless ' + module + ' learner until uniquely identified', () => {
      const groups = classes(module, true)
      for (const { program } of groups) {
        const observations: Observation[] = []
        let experiment = opening(module)
        for (let round = 0; round < groups.length; round++) {
          const answers = referenceLearner(program, experiment)
          observations.push({ experiment, answers })
          const posterior = infer(groups, observations, 0)
          expect(posterior.rows.find((r) => r.program === program)!.probability).toBeCloseTo(
            1 / posterior.exact,
          )
          const next = choose(posterior, observations, module, { mode: 'maximum', epsilon: 0 })
          if (!next) break
          experiment = next.experiment
        }
        expect(infer(groups, observations, 0).exact).toBe(1)
      }
    })
  }
})

describe('Experimental design', () => {
  for (const epsilon of [0, 0.05, 0.5]) {
    it('matches exhaustive response enumeration at epsilon = ' + epsilon, () => {
      const posterior = infer(classes('perfect', true), [perfect], epsilon)
      for (const experiment of [x, probe, pool(false).at(-1)!]) {
        const value = gain(posterior.rows, experiment, epsilon)
        expect(value).toBeGreaterThanOrEqual(0)
        expect(value).toBeLessThanOrEqual(posterior.entropy + 1e-12)
        expect(value).toBeCloseTo(directGain(posterior.rows, experiment, epsilon), 11)
      }
      expect(gain(infer(guided, [], epsilon).rows, x, epsilon)).toBe(0)
    })
  }
  it('discovers the single move in both modes of the hypothesis family, even with noise', () => {
    for (const full of [true, false])
      for (const epsilon of [0, 0.05]) {
        const posterior = infer(classes('perfect', full), [perfect], epsilon)
        expect(posterior.exact).toBe(3)
        expect(posterior.status).toBe('insufficient')
        const next = choose(posterior, [perfect], 'perfect', { mode: 'minimal', epsilon })!
        expect(next.experiment).toEqual(probe)
        expect(next.preserved).toBe(true)
        expect(sameTrajectory(target('perfect'), x, probe)).toBe(true)
        expect(next.gain).toBeGreaterThan(1)
        if (!epsilon) expect(next.gain).toBeCloseTo(Math.log2(3))
        const answers = posterior.rows
          .filter((r) => !r.mismatches)
          .map((r) => referenceLearner(r.program, probe).join(''))
          .sort()
        expect(answers).toEqual(['1000', '1100', '1110'])
      }
  })
  it('maximum mode can improve on the minimal edit, and ties are stable', () => {
    const posterior = infer(guided, [perfect], 0.05)
    const best = choose(posterior, [perfect], 'perfect', { ...minimal, mode: 'maximum' })!
    expect(best.gain).toBeGreaterThan(gain(posterior.rows, probe, 0.05))
    const reversed = infer([...guided].reverse(), [perfect], 0.05)
    expect(reversed).toEqual(posterior)
    const candidates = pool(false)
    const chosen = bestOf(posterior.rows, candidates, 0.05)
    expect(chosen).toEqual(bestOf([...posterior.rows].reverse(), candidates.reverse(), 0.05))
    expect(gain(posterior.rows, chosen, 0.05)).toBeCloseTo(
      Math.max(...candidates.map((c) => gain(posterior.rows, c, 0.05))),
    )
    expect(choose(posterior, [perfect], 'perfect', { ...minimal, epsilon: 0.5 })).toBeNull()
  })
  it('bounds repeated moves near the minimum interval and the end of the editor', () => {
    const experiment = structuredClone(x)
    experiment.events[1]!.t = 1.25
    experiment.events[3]!.t = 12
    const obs = [{ experiment, answers: perfect.answers }]
    const posterior = infer(guided, obs, 0.05)
    for (let i = 0; i < 10; i++) {
      const next = choose(posterior, obs, 'perfect', minimal)!
      let previous = 0
      for (const { t } of next.experiment.events) {
        expect(t).toBeLessThanOrEqual(12)
        expect(t - previous).toBeGreaterThanOrEqual(0.25)
        previous = t
      }
      obs.push({ experiment: next.experiment, answers: referenceTarget(next.experiment, false) })
    }
  })
  it('enumerates a bounded admissible library that distinguishes every class', () => {
    for (const reset of [true, false]) {
      const experiments = pool(reset)
      expect(experiments.length).toBe(reset ? 498 : 240)
      const groups = classes(reset ? 'reset' : 'perfect', true)
      for (const { events } of experiments) {
        expect(events.length).toBeGreaterThanOrEqual(3)
        expect(events.length).toBeLessThanOrEqual(8)
        expect(events.some((event) => event.signal === 'CLK')).toBe(true)
        expect(events.some((event) => event.signal === 'CLEAR')).toBe(reset)
      }
      const signatures = groups.map((g) =>
        experiments.map((e) => referenceLearner(g.program, e).join('')).join('/'),
      )
      expect(new Set(signatures).size).toBe(groups.length)
    }
  })
})
