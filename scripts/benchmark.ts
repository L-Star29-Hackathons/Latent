import { benchmark } from '../src/engine/benchmark'

const fullBudget = process.argv.includes('--full-budget')
const parameters = process.argv.slice(2).filter((arg) => arg !== '--' && arg !== '--full-budget')
const report = benchmark(Number(parameters[0] ?? 42), Number(parameters[1] ?? 10), undefined, fullBudget)
console.log(JSON.stringify({ ...report, fullBudget }, null, 2))
