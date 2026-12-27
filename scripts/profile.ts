import { classes, opening, target, trace } from '../src/engine/digital'
import { infer, choose } from '../src/engine/inference'
for (const module of ['perfect', 'reset'] as const)
  for (const full of [false, true]) {
    const groups = classes(module, full)
    const experiment = opening(module)
    const history = [{ experiment, answers: trace(target(module), experiment) }]
    const samples: { infer: number; search: number; count?: number }[] = []
    for (let i = 0; i <= 100; i++) {
      const t = performance.now()
      const post = infer(groups, history, 0.05)
      const mid = performance.now()
      const next = choose(post, history, module, { mode: 'minimal', epsilon: 0.05 })
      samples.push({ infer: mid - t, search: performance.now() - mid, count: next?.searched })
    }
    const first = samples.shift()
    const p95 = (key: 'infer' | 'search') => samples.map((s) => s[key]).sort((a, b) => a - b)[94]
    console.log({ module, full, first, p95InferMs: p95('infer'), p95SearchMs: p95('search') })
  }
