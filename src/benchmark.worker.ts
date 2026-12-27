import { benchmark } from './engine/benchmark'
self.onmessage = ({ data }) => {
  try {
    const report = benchmark(
      data.seed,
      data.repeats,
      (progress) => self.postMessage({ progress }),
      data.fullBudget,
    )
    self.postMessage({ report: { ...report, fullBudget: data.fullBudget } })
  } catch (e) {
    self.postMessage({ error: String(e) })
  }
}
