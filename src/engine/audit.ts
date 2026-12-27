import type { Bit, Experiment, Observation, Posterior } from './types'
import { trace } from './digital'
import { pool } from './inference'

// A T flip-flop is a deliberate holdout. It never receives prior mass or enters the classifier.
export function toggleTrace(x: Experiment): Bit[] {
  let edges = 0
  return x.events.map(({ signal }) => {
    if (signal === 'CLK') edges++
    return (Math.ceil(edges / 2) % 2) as Bit
  })
}
export function challenge(post: Posterior, observations: Observation[]): Experiment | undefined {
  if (post.status !== 'supported' || !post.exact) return
  for (const { experiment, answers } of observations) {
    if (toggleTrace(experiment).some((b, i) => answers[i] !== b)) return
  }
  const leader = post.rows[0].program
  // Prefer an early discrepancy, then a short exercise, then more distinct decisions.
  const candidates = pool(false).flatMap((x) => {
    const predicted = trace(leader, x)
    const diffs = toggleTrace(x).map((b, i) => predicted[i] !== b)
    const first = diffs.indexOf(true)
    return first < 0 ? [] : [{ x, first, n: diffs.filter(Boolean).length }]
  })
  return candidates.sort(
    (a, b) => a.first - b.first || a.x.events.length - b.x.events.length || b.n - a.n,
  )[0]?.x
}
