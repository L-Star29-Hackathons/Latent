import { expect, it } from 'vitest'
import { challenge, toggleTrace } from './audit'
import { classes, opening, trace, target } from './digital'
import { choose, infer, pool } from './inference'
import { referenceLearner, referenceTarget } from './reference'
import { fresh, transfer } from '../session'
it('reveals the out-of-family toggle collision and generates a separating probe', () => {
  for (const x of pool(false)) expect(toggleTrace(x)).toEqual(referenceLearner('toggle', x))
  const groups = classes('perfect', false)
  const x = opening('perfect')
  const obs = [{ experiment: x, answers: referenceTarget(x, false) }]
  const follow = choose(infer(groups, obs, 0.05), obs, 'perfect', {
    mode: 'minimal',
    epsilon: 0.05,
  })!.experiment
  obs.push({ experiment: follow, answers: referenceTarget(follow, false) })
  const audit = challenge(infer(groups, obs, 0.05), obs)!
  expect(audit.d).toBe(0)
  expect(audit.events[0].signal).toBe('CLK')
  expect(referenceTarget(audit, false)).not.toEqual(referenceLearner('toggle', audit))
  obs.push({ experiment: audit, answers: referenceTarget(audit, false) })
  expect(challenge(infer(groups, obs, 0.05), obs)).toBeUndefined()
})
it('keeps independent exercises unseen and asks for a real state change', () => {
  for (const module of ['perfect', 'reset', 'edges'] as const) {
    const session = fresh(module)
    session.original = target(module)
    const used = new Set<string>()
    for (let i = 0; i < 10; i++) {
      const x = transfer(session)
      const answers = trace(target(module), x)
      expect(answers).toContain(1)
      expect(answers).toContain(0)
      expect(used.has(JSON.stringify(x))).toBe(false)
      used.add(JSON.stringify(x))
      session.transfers.push({ experiment: x, answers })
    }
  }
})
