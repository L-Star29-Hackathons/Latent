import { useEffect, useRef, useState } from 'react'
import { Download, Play } from 'lucide-react'
import type { BenchmarkReport } from './engine/types'
import { pct } from './Evidence'
import { download } from './session'
const names = {
  random: 'Random',
  fixed: 'Textbook',
  disagreement: 'Trace disagreement',
  information: 'Information gain',
}
export default function Bench() {
  const [report, complete] = useState<BenchmarkReport>(),
    [progress, set] = useState<number | null>(null),
    [noise, change] = useState(0.05),
    [error, fail] = useState('')
  const worker = useRef<Worker | null>(null)
  const [equal, mode] = useState(false)
  useEffect(() => () => worker.current?.terminate(), [])
  function stop() {
    worker.current?.terminate()
    worker.current = null
    set(null)
  }
  function run(form: HTMLFormElement) {
    const data = new FormData(form)
    stop()
    set(0)
    fail('')
    complete(undefined)
    try {
      const w = (worker.current = new Worker(new URL('./benchmark.worker.ts', import.meta.url), {
        type: 'module',
      }))
      w.onmessage = ({ data }) => {
        if (w !== worker.current) return
        if (data.error) {
          fail(data.error)
          stop()
        } else if (data.report) {
          complete(data.report)
          stop()
        } else set(data.progress)
      }
      w.onerror = () => {
        if (w === worker.current) {
          stop()
          fail('Benchmark worker failed. Reload the app and try again.')
        }
      }
      const fullBudget = data.get('budget') === 'equal'
      mode(fullBudget)
      w.postMessage({ seed: Number(data.get('seed')), repeats: Number(data.get('repeats')), fullBudget })
    } catch {
      stop()
      fail('Unable to start a local worker. Check your browser settings.')
    }
  }
  const rows = report?.rows.filter((r) => r.noise === noise) ?? []
  return (
    <main id="lab" className="bench" tabIndex={-1}>
      <h1>Benchmark lab</h1>
      <p>
        Compare four ways to choose the next experiment using simulated responses. These trials measure
        how well the engine identifies a rule. They do not measure student learning.
      </p>
      <form
        className="panel pad"
        onSubmit={(e) => {
          e.preventDefault()
          run(e.currentTarget)
        }}
      >
        <label>
          Random seed
          <input required name="seed" type="number" defaultValue={42} min={0} max={4294967295} />
        </label>
        <label>
          Repeats
          <input required name="repeats" type="number" defaultValue={10} min={1} max={100} />
        </label>
        <label>
          Stopping rule
          <select name="budget">
            <option value="early">Stop on support</option>
            <option value="equal">Use all 20 decisions</option>
          </select>
        </label>
        {progress === null ? (
          <button className="primary" type="submit">
            <Play />
            Run benchmark
          </button>
        ) : (
          <button type="button" onClick={stop}>
            Cancel run
          </button>
        )}
        {report && (
          <button type="button" onClick={() => download(report, 'latent-benchmark')}>
            <Download />
            Export results
          </button>
        )}
      </form>
      <div aria-live="polite">
        {error && <p className="error">{error}</p>}
        {progress !== null && <p>Running simulations… {pct(progress)}</p>}
      </div>
      {report && (
        <section className="panel">
          <div className="toolbar">
            <h2>Response error</h2>
            <div className="pair">
              {[0, 0.02, 0.05, 0.1].map((n) => (
                <button key={n} aria-pressed={n === noise} onClick={() => change(n)}>
                  {pct(n)}
                </button>
              ))}
            </div>
          </div>
          <div className="pad">
            <p>
              {rows[0].trials} trials per method and error rate, seed {report.seed}.{' '}
              {equal
                ? 'All methods use exactly 20 decisions.'
                : 'Trials stop on support or after 20 decisions.'}
            </p>
            <div className="plots">
              {(['accuracy', 'decisions'] as const).map((key) => (
                <div key={key}>
                  <h3>{key === 'accuracy' ? 'Correct identification' : 'Mean decisions used'}</h3>
                  {rows.map((r) => (
                    <div
                      key={r.strategy}
                      className={'measure ' + (r.strategy === 'information' ? 'clock' : '')}
                    >
                      <span>{names[r.strategy]}</span>
                      <span className="bar">
                        <span style={{ width: (100 * r[key]) / (key === 'accuracy' ? 1 : 20) + '%' }} />
                      </span>
                      <b>{key === 'accuracy' ? pct(r[key]) : r[key].toFixed(2)}</b>
                    </div>
                  ))}
                </div>
              ))}
            </div>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    {[
                      'Strategy',
                      'Trials',
                      'Mean probes',
                      'Entropy (bits)',
                      'Holdout',
                      'Outsiders flagged',
                      'Wrong calls',
                      'Abstained',
                      'Witness length',
                      'Time (ms)',
                    ].map((t) => (
                      <th key={t}>{t}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.strategy}>
                      <td>{names[r.strategy]}</td>
                      <td>{r.trials}</td>
                      <td>{r.experiments.toFixed(2)}</td>
                      <td>{r.entropy.toFixed(3)}</td>
                      <td>{pct(r.holdoutAccuracy)}</td>
                      <td>{pct(r.unsupportedDetected)}</td>
                      <td>{pct(r.wrongConfident)}</td>
                      <td>{pct(r.abstentions)}</td>
                      <td>{r.witnessLength.toFixed(2)}</td>
                      <td>{r.runtimeMs.toFixed(1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}
      <section className="pad">
        <h2>How to read the results</h2>
        <p>
          Each repeat covers 14 capture classes, four reset rules and two outsiders, a toggle circuit and
          random answers. Independent Boolean functions produce the answers. Every strategy sees the same
          candidates, error draws and uniform starting weights.
        </p>
        <p>
          Each probe has five events. The model assumes 5% errors. Early stopping can miss an unsupported
          rule that temporarily fits. Run with all 20 decisions to compare methods at equal cost. The
          holdout score compares the leading predictions on 16 unseen seven-event inputs, averaging ties.
        </p>
        <p>
          Identification and holdout use in-family trials. Wrong calls and abstentions use all trials.
          Witness length counts changes for supported decisions that differ from the target. Runtime
          includes evaluation and can vary by machine.
        </p>
      </section>
    </main>
  )
}
