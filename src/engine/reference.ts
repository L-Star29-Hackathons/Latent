import type { BehaviorProgram, Bit, Experiment, OutputTrace } from './types'

// Evaluator only. No simulator, mask decoder, or state updates imported from the app.
export type Learner = BehaviorProgram | 'toggle' | 'coin'

const bit = (high: boolean): Bit => (high ? 1 : 0)

/** Ideal D flip-flop with optional active-high asynchronous clear. */
export function referenceTarget(x: Experiment, reset: boolean): OutputTrace {
  let d = x.d
  let q: Bit = 0
  let clock = false
  let clear = false
  return x.events.map(({ signal }) => {
    switch (signal) {
      case 'D':
        d = d === 1 ? 0 : 1
        break
      case 'CLEAR':
        clear = !clear
        break
      case 'CLK':
        clock = !clock
        if (clock) q = d
    }
    if (reset && clear) q = 0
    return q
  })
}

/** Answer each prompt from scratch, using Boolean predicates for common components. */
export function referenceLearner(p: Learner, x: Experiment, coin?: () => number): OutputTrace {
  if (p === 'coin') {
    if (!coin) throw new Error('Coin responses require a seeded random stream.')
    return x.events.map(() => bit(coin() < 0.5))
  }
  let data = x.d === 1
  let high = false
  let clearing = false
  let stored = false

  return x.events.map(({ signal }) => {
    const edge = signal === 'CLK'
    const up = edge && !high
    const down = edge && high
    if (edge) high = !high
    if (signal === 'D') data = !data
    if (signal === 'CLEAR') clearing = !clearing
    if (p === 'toggle') {
      if (up) stored = !stored
      return bit(stored)
    }

    if (clearing && (p.policy === 'async' || p.policy === 'release' || (p.policy === 'sync' && up))) {
      stored = false
    } else if (signal === 'CLEAR' && !clearing && p.policy === 'release') {
      stored = data
    } else {
      switch (p.mask) {
        case 0:
          break
        case 2:
          if (up) stored = data
          break
        case 4:
          if (down) stored = data
          break
        case 6:
          if (edge) stored = data
          break
        case 10:
          if (high) stored = data
          break
        case 5:
          if (!high) stored = data
          break
        case 15:
          stored = data
          break
        default: {
          // Read MSB first as steady-high / falling / rising / steady-low.
          const table = p.mask.toString(2).padStart(4, '0')
          if (table[down ? 1 : up ? 2 : high ? 0 : 3] === '1') stored = data
        }
      }
    }
    return bit(stored)
  })
}
