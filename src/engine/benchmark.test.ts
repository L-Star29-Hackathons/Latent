import { describe, expect, it } from 'vitest'
import { benchmark } from './benchmark'
import { classes, opening, target, trace } from './digital'
import { infer } from './inference'
import { referenceLearner, referenceTarget } from './reference'
import type { BehaviorProgram, Experiment, SignalName } from './types'

function enumerate(reset: boolean): Experiment[] {
  const alphabet: SignalName[] = reset ? ['CLK', 'D', 'CLEAR'] : ['CLK', 'D']
  const count = alphabet.length ** 4
  return ([0, 1] as const).flatMap((d) =>
    Array.from({ length: count }, (_, i) => ({
      d,
      events: Array.from({ length: 4 }, (_, j) => ({
        t: j + 1,
        signal: alphabet[Math.floor(i / alphabet.length ** j) % alphabet.length]!,
      })),
    })),
  )
}

describe('Independent synthetic learners', () => {
  it('gives the same opening and separates after a single timing edit', () => {
    const original = opening('perfect')
    const shifted: Experiment = {
      d: 1,
      events: [
        { t: 1, signal: 'CLK' },
        { t: 1.5, signal: 'D' },
        { t: 2, signal: 'CLK' },
        { t: 4, signal: 'CLK' },
      ],
    }
    const falls = (x: Experiment) =>
      [2, 10, 6].map((mask) => {
        const q = referenceLearner({ mask, policy: 'ignore' }, x)
        return x.events[q.indexOf(0)]!.t
      })
    expect(falls(original)).toEqual([4, 4, 4])
    expect(falls(shifted)).toEqual([4, 1.5, 2])
    expect(referenceTarget(original, false)).toEqual([1, 1, 1, 0])
    expect(referenceTarget(shifted, false)).toEqual([1, 1, 1, 0])
  })

  it.each([true, false])('checks every four-event input with reset = %s', (reset) => {
    const module = reset ? 'reset' : 'perfect'
    const inputs = enumerate(reset)
    const groups = classes(module, true)
    const signatures = new Set<string>()
    const response = (p: BehaviorProgram) => inputs.map((x) => referenceLearner(p, x).join('')).join('')
    for (const { program, variants } of groups) {
      const signature = response(program)
      signatures.add(signature)
      for (const variant of variants) {
        expect(response(variant)).toBe(signature)
        expect(inputs.map((x) => trace(variant, x).join('')).join('')).toBe(signature)
      }
    }
    expect(signatures.size).toBe(groups.length)
    expect(groups.length).toBe(reset ? 53 : 14)
    for (const x of inputs) {
      expect(referenceTarget(x, reset)).toEqual(trace(target(module), x))
    }
  })

  it('keeps out-of-family learners independent of simulator rules', () => {
    const x = opening('perfect')
    expect(referenceLearner('toggle', x)).toEqual([1, 1, 1, 0])
    expect(referenceLearner('toggle', { ...x, d: 0 })).toEqual([1, 1, 1, 0])
    expect(referenceLearner('coin', x, () => 0.75)).toEqual([0, 0, 0, 0])
    expect(() => referenceLearner('coin', x)).toThrow(/seeded/)
  })

  it('exposes a high-support but wrong interpretation for an unseen T flip-flop', () => {
    // First three maximum-information probes for seed 42 if stopping is suppressed.
    const observations = ['0DCDCC', '0DCDCD', '1CCDDD'].map((code) => {
      const experiment: Experiment = {
        d: code[0] === '0' ? 0 : 1,
        events: [...code.slice(1)].map((s, i) => ({ signal: s === 'C' ? 'CLK' : 'D', t: i + 1 })),
      }
      return { experiment, answers: referenceLearner('toggle', experiment) }
    })
    const [leader] = infer(classes('perfect', true), observations, 0.05).rows
    expect(leader!.probability).toBeGreaterThan(0.999)
    expect(leader!.program.mask).toBe(2)
    const probe: Experiment = { d: 0, events: [{ signal: 'CLK', t: 1 }] }
    expect(trace(leader!.program, probe)).toEqual([0])
    expect(referenceLearner('toggle', probe)).toEqual([1])
  })
})

describe('Paired benchmark', () => {
  it('reproduces all non-time fields and reports progress to completion', () => {
    const progress: number[] = []
    const report = benchmark(42, 1, (p) => progress.push(p))
    expect(progress.at(-1)).toBe(1)
    expect(progress.every((p, i) => p > (progress[i - 1] ?? 0) && p <= 1)).toBe(true)
    const stripTime = ({ rows }: typeof report) => rows.map(({ runtimeMs: _, ...row }) => row)
    expect(stripTime(report)).toEqual(stripTime(benchmark(42, 1)))
    expect(stripTime(report)).not.toEqual(stripTime(benchmark(43, 1)))
    expect(report.rows).toHaveLength(16)
    for (const row of report.rows) {
      expect(row.trials).toBe(20)
      expect(row.experiments).toBeGreaterThanOrEqual(1)
      expect(row.experiments).toBeLessThanOrEqual(4)
      expect(row.decisions).toBeCloseTo(5 * row.experiments)
      expect(row.entropy).toBeGreaterThanOrEqual(0)
      expect(row.entropy).toBeLessThanOrEqual(Math.log2(14))
      expect(row.runtimeMs).toBeGreaterThanOrEqual(0)
      for (const value of [
        row.accuracy,
        row.abstentions,
        row.wrongConfident,
        row.unsupportedDetected,
        row.holdoutAccuracy,
      ]) {
        expect(value).toBeGreaterThanOrEqual(0)
        expect(value).toBeLessThanOrEqual(1)
      }
      expect(0.9 * row.accuracy + row.abstentions + row.wrongConfident).toBeCloseTo(1)
      expect(row.abstentions).toBeGreaterThanOrEqual(0.1 * row.unsupportedDetected)
    }
  }, 15000)

  it('rejects invalid settings before running a batch', () => {
    expect(() => benchmark(42, 0)).toThrow(/repeats/)
    expect(() => benchmark(Number.NaN, 1)).toThrow(/Seed/)
  })

  it('holds all policies to 20 decisions in the equal-cost sensitivity check', () => {
    const { rows } = benchmark(42, 1, undefined, true)
    for (const row of rows) {
      expect(row.experiments).toBe(4)
      expect(row.decisions).toBe(20)
    }
  })
})
