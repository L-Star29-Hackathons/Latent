import { describe, expect, it } from 'vitest'
import { classes, nameOf, opening, sameTrajectory, simulate, target, trace, verify } from './digital'
import type { BehaviorProgram, Bit, Experiment, Policy, SignalName } from './types'

const rule = (mask: number, policy: Policy = 'ignore'): BehaviorProgram => ({ mask, policy })
const run = (d: Bit, ...signals: SignalName[]): Experiment => ({
  d,
  events: signals.map((signal, i) => ({ signal, t: i + 1 })),
})

describe('Discrete timing', () => {
  it('begins from an explicit state and records transitions without altering inputs', () => {
    const x = run(1, 'CLK', 'D', 'CLK', 'CLK')
    const frames = simulate(rule(2), x)
    expect(frames[0]?.before).toEqual({ D: 1, CLK: 0, CLEAR: 0, Q: 0 })
    expect(frames.map((f) => f.action)).toEqual(['capture', 'hold', 'hold', 'capture'])
    expect(frames.map((f) => f.after.Q)).toEqual([1, 1, 1, 0])
    expect(frames.slice(1).map((f) => f.before)).toEqual(frames.slice(0, -1).map((f) => f.after))
    expect(x).toEqual(run(1, 'CLK', 'D', 'CLK', 'CLK'))
    expect(trace(rule(15), run(1))).toEqual([])
    expect(simulate(rule(15), run(1, 'CLK'))[0]?.before.Q).toBe(0)
  })

  it('distinguishes sampling on rising, falling and both edges', () => {
    const x = opening('edges')
    expect(trace(target('edges'), x)).toEqual([0, 0, 0, 0, 0, 1])
    expect(trace(rule(2), x)).toEqual([1, 1, 1, 1, 1, 1])
    expect(trace(rule(6), x)).toEqual([1, 1, 0, 0, 1, 1])
  })

  it('latches track only during their transparent phase', () => {
    const x = run(0, 'D', 'CLK', 'D', 'D', 'CLK', 'D')
    expect(trace(rule(10), x)).toEqual([0, 1, 0, 1, 1, 1])
    expect(trace(rule(5), x)).toEqual([1, 1, 1, 1, 1, 0])
    expect(trace(rule(15), x)).toEqual([1, 1, 0, 1, 1, 0])
    expect(trace(rule(0), x)).toEqual([0, 0, 0, 0, 0, 0])
  })

  it('deasserting asynchronous CLEAR leaves the target cleared until a rising edge', () => {
    const x = opening('reset')
    expect(trace(target('reset'), x)).toEqual([1, 0, 0, 0, 0, 0])
    expect(trace(rule(2, 'release'), x)).toEqual([1, 0, 1, 1, 1, 0])
    expect(trace(rule(2, 'sync'), x)).toEqual([1, 1, 1, 1, 1, 0])
    expect(trace(rule(2), x)).toEqual([1, 1, 1, 1, 1, 0])
    const y = run(1, 'CLK', 'CLEAR', 'CLK', 'CLK', 'CLEAR', 'CLK', 'CLK')
    expect(trace(target('reset'), y)).toEqual([1, 0, 0, 0, 0, 0, 1])
    expect(trace(rule(2, 'sync'), y)).toEqual([1, 1, 1, 0, 0, 0, 1])
    expect(trace(rule(2), y)).toEqual([1, 1, 1, 1, 1, 1, 1])
  })

  it('rejects invalid programs, inputs, simultaneous, out-of-order and nonfinite timestamps', () => {
    for (const mask of [-1, 0.25, 16, NaN]) expect(() => simulate(rule(mask), run(1))).toThrow()
    expect(() => trace(rule(2, 'x' as Policy), run(1))).toThrow()
    expect(() => simulate(rule(2), run(2 as Bit))).toThrow()
    expect(() => simulate(rule(2), run(1, 'Q' as SignalName))).toThrow()
    for (const t of [0, -1, 1, 0.5, NaN, Infinity]) {
      const x = {
        ...run(1),
        events: [
          { t: 1, signal: 'CLK' },
          { t, signal: 'D' },
        ],
      } as Experiment
      expect(() => simulate(rule(2), x)).toThrow()
    }
  })

  it('validates the perfect answer and its one-transition edit at physical times', () => {
    const x = opening('perfect')
    expect(x).toEqual(run(1, 'CLK', 'CLK', 'D', 'CLK'))
    const y = run(1, 'CLK', 'D', 'CLK', 'CLK')
    y.events[1]!.t = 1.5
    y.events[2]!.t = 2
    const models = classes('perfect', false).map((c) => c.program)
    const transitions = (p: BehaviorProgram, e: Experiment) =>
      simulate(p, e)
        .filter((f) => f.before.Q !== f.after.Q)
        .map((f) => f.event.t)
    expect(models.map((p) => transitions(p, x))).toEqual([
      [1, 4],
      [1, 4],
      [1, 4],
    ])
    expect(models.map((p) => transitions(p, y))).toEqual([
      [1, 4],
      [1, 1.5],
      [1, 2],
    ])
    expect(models.map((p) => sameTrajectory(p, x, y))).toEqual([true, false, false])
    // Same sampled bit array, different physical edge times.
    const shifted = { d: x.d, events: x.events.map((e) => ({ ...e, t: e.t + 0.1 })) }
    expect(trace(rule(2), x)).toEqual(trace(rule(2), shifted))
    expect(sameTrajectory(rule(2), x, shifted)).toBe(false)
    // Additional samples of the same signal leave its continuous trace unchanged.
    expect(sameTrajectory(rule(2), x, run(1, 'CLK', 'CLK', 'D', 'CLK', 'D'))).toBe(true)
  })
})

// Independent scalar interpreter. Compare the complete post-event bit string for each
// word in a length-ordered enumeration, without using production step or graph code.
function reference(p: BehaviorProgram, d: Bit, word: SignalName[]) {
  let clock = false,
    clear = false,
    data = Boolean(d),
    q = false
  let bits = ''
  for (const key of word) {
    if (key === 'D') data = !data
    if (key === 'CLK') clock = !clock
    if (key === 'CLEAR') clear = !clear
    const rising = key === 'CLK' && clock
    const maskFlag = key === 'CLK' ? (clock ? 2 : 4) : clock ? 8 : 1
    if (p.mask & maskFlag) q = data
    if (key === 'CLEAR' && !clear && p.policy === 'release') q = data
    if (clear && p.policy === 'sync' && rising) q = false
    if (clear && (p.policy === 'release' || p.policy === 'async')) q = false
    bits += Number(q)
  }
  return bits
}

function enumerate(inputs: SignalName[], depth: number) {
  let frontier: SignalName[][] = [[]]
  const words: SignalName[][] = []
  for (let n = 0; n < depth; n++) {
    frontier = frontier.flatMap((word) => inputs.map((key) => [...word, key]))
    words.push(...frontier)
  }
  return words
}

describe('Exact equivalence and shortest witnesses', () => {
  it('distinguishes unknown from exhaustion and reports explored states and edges', () => {
    expect(verify(rule(2), rule(2), false, 1, 1)).toEqual({
      status: 'unknown',
      visited: 1,
      transitions: 2,
    })
    expect(verify(rule(2), rule(2), false, 1, 8)).toEqual({
      status: 'equivalent',
      visited: 8,
      transitions: 16,
    })
    expect(verify(rule(2), rule(2, 'async'), false).status).toBe('equivalent')
    expect(verify(rule(2), rule(2, 'async'), true).witness).toEqual(run(1, 'CLK', 'CLEAR'))
    expect(verify(rule(2), rule(10), false).witness).toEqual(run(1, 'CLK', 'D'))
    expect(() => verify(rule(2), rule(2), false, 1, -1)).toThrow()
  })

  it('groups variants across both D values and isolates session edits', () => {
    expect(verify(rule(5), rule(7), false, 0).status).toBe('equivalent')
    expect(verify(rule(5), rule(7), false, 1).status).toBe('different')
    const full = classes('perfect', true)
    const latch = full.find((g) => nameOf(g.program) === 'High latch')!
    expect(latch.variants.map((p) => p.mask)).toEqual([10, 14])
    latch.program.mask = 0
    expect(classes('perfect', true).some((g) => g.program.mask === 10)).toBe(true)
    expect(classes('reset', false)).toHaveLength(4)
    expect(classes('edges', false)).toHaveLength(3)
  })

  for (const reset of [false, true]) {
    it(
      'cross-checks every program pair and all words up to six events, CLEAR enabled = ' + reset,
      () => {
        const groups = classes(reset ? 'reset' : 'perfect', true)
        const family = groups.flatMap((g, group) => g.variants.map((p) => ({ p, group })))
        expect(groups).toHaveLength(reset ? 53 : 14)
        expect(family).toHaveLength(reset ? 64 : 16)
        expect(new Set(family.map(({ p }) => p.policy + p.mask)).size).toBe(family.length)
        const words = enumerate(reset ? ['CLK', 'D', 'CLEAR'] : ['CLK', 'D'], 6)
        const distinct = new Set<string>()
        for (const d of [0, 1] as const) {
          const experiments = words.map((w) => run(d, ...w))
          const referenceBits = family.map(({ p }) => words.map((w) => reference(p, d, w)))
          family.forEach(({ p }, i) => {
            expect(experiments.map((x) => trace(p, x).join(''))).toEqual(referenceBits[i])
            for (let j = 0; j < i; j++) {
              const other = family[j]!.p
              const index = referenceBits[i]!.findIndex((v, k) => v !== referenceBits[j]![k])
              const result = verify(p, other, reset, d)
              if (index === -1) {
                expect(result.status).toBe('equivalent')
                expect(result.witness).toBeUndefined()
              } else {
                distinct.add(i + '/' + j)
                expect(result.status).toBe('different')
                expect(result.witness?.d).toBe(d)
                const witness = result.witness!.events.map((e) => e.signal)
                expect(witness).toEqual(words[index])
                expect(reference(p, d, witness)).not.toBe(reference(other, d, witness))
                expect(trace(p, result.witness!)).not.toEqual(trace(other, result.witness!))
              }
            }
          })
        }
        family.forEach(({ group }, i) => {
          for (let j = 0; j < i; j++) expect(group !== family[j]!.group).toBe(distinct.has(i + '/' + j))
        })
      },
    )
  }
})
