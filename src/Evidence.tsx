import { useEffect, useRef, type ReactNode } from 'react'
import { ChartNoAxesColumn, ChevronRight, X, Download } from 'lucide-react'
import { MiniTrace } from './Waveform'
import { trace, target } from './engine/digital'
import { bits, ruleName, policies } from './Circuit'
import type { ExperimentScore, Posterior } from './engine/types'
import { download, proof, type Lab } from './session'

export const pct = (p: number) =>
  p > 0 && p < 0.001 ? '<0.1%' : p > 0.999 && p < 1 ? '>99.9%' : Number((p * 100).toFixed(1)) + '%'
export function Dialog({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div>
        <header className="toolbar">
          <h2>{title}</h2>
          <button onClick={close} aria-label="Close">
            <X />
          </button>
        </header>
        <div className="pad">{children}</div>
      </div>
    </dialog>
  )
}
function transitionText(values: number[], x: Lab['experiment']) {
  const changes = values.flatMap((b, i) =>
    b !== (values[i - 1] ?? 0) ? [(b ? '↑ ' : '↓ ') + x.events[i].t] : [],
  )
  return changes.length ? 'Q   ' + changes.join('   ') : 'Q stays low'
}
type Props = {
  s: Lab
  post: Posterior
  selected: number
  select: (i: number) => void
  next?: ExperimentScore | null
}
function RuleIcon({ mask }: { mask: number }) {
  return (
    <svg
      viewBox="0 0 30 22"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M1 17h7V5h14v12h7" opacity=".42" />
      {mask & 1 ? <path d="M1 17h7" /> : null}
      {mask & 2 ? <path d="M8 17V5m-3 3 3-3 3 3" /> : null}
      {mask & 8 ? <path d="M8 5h14" /> : null}
      {mask & 4 ? <path d="M22 5v12m-3-3 3 3 3-3" /> : null}
    </svg>
  )
}
export function Support({ s, post, selected, select, details }: Props & { details: () => void }) {
  const read = s.phase === 'review'
  const conflict = post.status === 'conflicting'
  const prior = !post.decisions
  return (
    <section className={'panel support' + (prior ? ' prior' : '')}>
      <div className="toolbar">
        <h2>
          <ChartNoAxesColumn />
          {prior ? 'Possible rules' : 'Model support'}
        </h2>
        <span className="quiet">{post.decisions ? post.exact + ' exact' : 'Equal weights'}</span>
      </div>
      <div className="rank">
        {post.rows.map((r, i) => (
          <button
            className="candidate"
            key={i}
            aria-pressed={read ? selected === i : undefined}
            onClick={() => {
              select(i)
              if (!read) details()
            }}
          >
            <span>
              {prior && <RuleIcon mask={r.program.mask} />}
              {ruleName(r.program, s.module === 'reset')}
              <b>{conflict ? '—' : pct(r.probability)}</b>
            </span>
            {!prior && (
              <span className="bar">
                <span style={{ width: conflict ? '0%' : r.probability * 100 + '%' }} />
              </span>
            )}
            {read && (
              <span className="preview">
                <MiniTrace x={s.experiment} values={trace(r.program, s.experiment)} />
                <span>
                  {post.decisions - r.mismatches}/{post.decisions} match
                </span>
              </span>
            )}
            {read && (
              <span className="times">
                {transitionText(trace(r.program, s.experiment), s.experiment)}
              </span>
            )}
          </button>
        ))}
      </div>
      <button className="wide text more" onClick={details}>
        Inspect evidence <ChevronRight />
      </button>
    </section>
  )
}
export function Evidence({ s, post, selected, select, next }: Props) {
  const r = post.rows[selected] ?? post.rows[0],
    p = r.program,
    reset = s.module === 'reset'
  const v = proof(target(s.module), p, reset)
  const conflict = post.status === 'conflicting'
  return (
    <>
      <label>
        Behavior
        <select value={selected} onChange={(e) => select(+e.target.value)}>
          {post.rows.map((row, i) => (
            <option key={i} value={i}>
              {ruleName(row.program, reset)}
            </option>
          ))}
        </select>
      </label>
      <p>
        These weights describe how well rules explain the recorded predictions. They cannot establish
        what you believe.
      </p>
      <dl>
        <dt>Distinct behaviors</dt>
        <dd>{post.rows.length}</dd>
        <dt>Uniform prior</dt>
        <dd>{pct(1 / post.rows.length)}</dd>
        <dt>Likelihood</dt>
        <dd>{Math.exp(r.logLikelihood).toPrecision(4)}</dd>
        <dt>Posterior</dt>
        <dd>{conflict ? 'Undefined' : pct(r.probability)}</dd>
        <dt>Entropy</dt>
        <dd>{conflict ? 'Undefined' : post.entropy.toFixed(3) + ' bits'}</dd>
        <dt>Log evidence vs fair guesses</dt>
        <dd>{post.logBayesFactor.toFixed(3)}</dd>
        <dt>Matches</dt>
        <dd>
          {post.decisions - r.mismatches} / {post.decisions}
        </dd>
        <dt>Exact classes</dt>
        <dd>{post.exact}</dd>
      </dl>
      {conflict && (
        <p className="error">
          No rule fits at zero error. Revise an answer or increase the error setting.
        </p>
      )}
      {s.observations.map(({ experiment, answers }, i) => {
        const predicted = trace(p, experiment)
        return (
          <section key={i}>
            <h3>
              Prediction {i + 1}
              {s.examples.includes(i) ? ' (illustrative)' : ''}
            </h3>
            <table>
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Input</th>
                  <th>Answer</th>
                  <th>Rule</th>
                  <th>Fit</th>
                </tr>
              </thead>
              <tbody>
                {answers.map((v, j) => (
                  <tr key={j}>
                    <td>{experiment.events[j].t}</td>
                    <td>{experiment.events[j].signal}</td>
                    <td>{v}</td>
                    <td>{predicted[j]}</td>
                    <td className={v === predicted[j] ? 'clock' : 'error'}>
                      {v === predicted[j] ? 'Match' : 'Miss'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )
      })}
      {next && (
        <>
          <h3>Next experiment</h3>
          <p>
            {next.reason} {next.searched} candidates tested. {next.partitions} different predicted traces
            give {next.gain.toFixed(4)} bits of expected information.{' '}
            {next.preserved && 'Target transitions stay at the same times.'}
          </p>
        </>
      )}
      <h3>Executable rule</h3>
      <p>
        For clock pairs 00, 01, 10 and 11, a 1 means capture D. A 0 means hold Q. Each variant below has
        the same observable behavior in this lab.
      </p>
      {r.variants.map((a) => (
        <div key={a.mask + a.policy}>
          <code>
            {bits(a.mask)} {reset && policies[a.policy]}
          </code>
        </div>
      ))}
      {s.phase !== 'predict' && s.phase !== 'transfer' && (
        <>
          <h3>Shortest difference from the target</h3>
          <p>
            {v.witness
              ? 'Start D = ' +
                v.witness.d +
                '. Toggle ' +
                v.witness.events.map((e) => e.signal).join(' → ') +
                '.'
              : 'No difference across either starting D value.'}
          </p>
        </>
      )}
      <h3>Model assumptions</h3>
      <p>
        Each committed interval counts once. A match contributes 1 − ε, a miss contributes ε. Independent
        errors at ε = {pct(s.config.epsilon)} are an assumption. Support requires ≥85% and evidence at
        least as strong as fair guesses. A very poor absolute fit triggers abstention. Unmodeled rules
        can still look plausible.
      </p>
      <p>
        Each trial starts with Q, CLEAR and CLK low. Only one input toggles per event. Times are
        idealized. The model excludes delays, metastability and setup or hold violations. Generated masks
        are hypothetical behaviors.
      </p>
      <button onClick={() => download({ session: s, posterior: post }, 'latent-session')}>
        <Download />
        Export anonymous session
      </button>
    </>
  )
}
