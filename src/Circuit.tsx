import { Cpu, GitCompareArrows, RotateCcw } from 'lucide-react'
import { nameOf, simulate, target } from './engine/digital'
import type { BehaviorProgram, Bit, Experiment, Frame, Policy, SignalName } from './engine/types'
import { proof, targets, type Lab } from './session'

export const conditions = ['Stays low', 'Rises', 'Falls', 'Stays high']
export const policies: Record<Policy, string> = {
  async: 'Clear immediately',
  sync: 'Clear on rising edge',
  ignore: 'Ignore clear',
  release: 'Capture D on release',
}
export function ruleName(p: BehaviorProgram, reset: boolean) {
  return reset && p.mask === 2 ? policies[p.policy] : nameOf(p).replace(' · ', ', ')
}
export function bits(mask: number) {
  return conditions.map((_, i) => (mask >> i) & 1).join('')
}
export function Edge({ i }: { i: number }) {
  return (
    <svg width="32" height="18" viewBox="0 0 32 18" aria-hidden>
      <path
        d={'M1 ' + (i > 1 ? 3 : 15) + 'H16V' + (i % 2 ? 3 : 15) + 'H31'}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      />
    </svg>
  )
}
export function Circuit({
  p,
  x,
  index,
  ghost = false,
  hidden = false,
  reset,
}: {
  p: BehaviorProgram
  x: Experiment
  index: number
  ghost?: boolean
  hidden?: boolean
  reset: boolean
}) {
  const frame = simulate(p, x)[index - 1]
  const s = frame?.after ?? { D: x.d, CLK: 0, Q: 0, CLEAR: 0 }
  const latch = p.mask === 10 || p.mask === 5
  const edge = p.mask === 2 || p.mask === 4
  const bubble = p.mask === 4 || p.mask === 5
  const q = hidden && index ? '?' : s.Q
  const label = ghost ? ruleName(p, reset) : edge ? (bubble ? 'Falling edge' : 'Rising edge') : 'Latch'
  const port = (n: string, v: Bit | '?', y: number, color: string, right = false) => (
    <g className={color} transform={'translate(' + (right ? 256 : 12) + ',' + y + ')'}>
      <rect
        width="32"
        height="26"
        y="-13"
        rx="8"
        fill="var(--surface)"
        stroke="currentColor"
        strokeOpacity=".45"
      />
      <text x="16" y="5" textAnchor="middle" fill="currentColor">
        {v}
      </text>
      <text x="16" y="-21" textAnchor="middle" className="svgLabel">
        {n}
      </text>
      <path
        d={right ? 'M-52 0H0' : 'M32 0H' + (n === 'CLK' && bubble ? 86 : 96)}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      />
      <circle cx={right ? -52 : 32} cy="0" r="3" fill="currentColor" />
    </g>
  )
  return (
    <div className={'schematic ' + (ghost ? 'ghost' : '')}>
      <svg
        role="img"
        aria-label={
          label + ', D ' + s.D + ', clock ' + s.CLK + ', Q ' + q + (reset ? ', clear ' + s.CLEAR : '')
        }
        viewBox={'0 0 312 ' + (reset ? 186 : 148)}
      >
        <rect x="108" y="22" width="96" height="110" rx="12" fill="currentColor" opacity=".16" />
        <rect x="108" y="18" width="96" height="110" rx="12" className="chip" />
        {port('D', s.D, 48, 'data')}
        {port('CLK', s.CLK, 106, 'timing')}
        {port('Q', q, 48, ghost ? 'gold' : 'clock', true)}
        <g className="chip-label" fill="currentColor">
          <text x="121" y="53">
            D
          </text>
          <text x="181" y="53">
            Q
          </text>
          {edge && (
            <path d="M109 98L120 106L109 114" fill="none" stroke="currentColor" strokeWidth="2" />
          )}
          {bubble && (
            <circle
              className="timing"
              cx="103"
              cy="106"
              r="5"
              stroke="currentColor"
              fill="none"
              strokeWidth="1.7"
            />
          )}
          <text className="component" textAnchor="middle" x="156" y="80">
            {edge ? 'D-FF' : latch ? 'LATCH' : 'RULE'}
          </text>
          <text className="svgLabel" x={edge ? 127 : 119} y="110">
            {edge ? 'CLK' : latch ? 'EN' : bits(p.mask)}
          </text>
        </g>
        {reset && (
          <g className="error">
            <path stroke="currentColor" strokeWidth="2" d="M156 128V152H96" />
            <text x="12" y="157" fill="currentColor">
              CLEAR {s.CLEAR}
            </text>
          </g>
        )}
      </svg>
      {!hidden && (
        <div className="monitor">
          CLK {frame?.before.CLK ?? 0} → {s.CLK}
          <br />
          {frame?.action ?? 'start'} &nbsp; Q = {q}
        </div>
      )}
    </div>
  )
}
export function describe(f: Frame, g: Frame) {
  const { signal, t } = f.event
  const what =
    signal === 'D'
      ? 'D changed while CLK was ' + (f.after.CLK ? 'high' : 'low')
      : signal === 'CLEAR'
        ? 'CLEAR was ' + (f.after.CLEAR ? 'asserted' : 'released')
        : 'CLK ' + (f.after.CLK ? 'rose' : 'fell')
  const verb = (v: Frame) =>
    v.action === 'hold'
      ? 'held Q at ' + v.after.Q
      : v.action === 'clear'
        ? 'cleared Q to 0'
        : 'captured D = ' + v.after.D
  return 'At t = ' + t + ', ' + what + '. The target ' + verb(f) + '. The ghost ' + verb(g) + '.'
}
export function difference(x: Experiment, p: BehaviorProgram, g: BehaviorProgram) {
  const a = simulate(p, x),
    b = simulate(g, x)
  const i = a.findIndex((v, j) => v.after.Q !== b[j].after.Q)
  return { i, reason: i < 0 ? 'Both outputs match throughout this sequence.' : describe(a[i], b[i]) }
}

interface RepairProps {
  s: Lab
  update: (change: Partial<Lab>) => void
  index: number
  play: (x: Experiment) => void
  toggle: (n: SignalName) => void
}
export function Repair({ s, update, index, play, toggle }: RepairProps) {
  const x = s.sandbox!,
    p = target(s.module),
    g = s.edited!,
    reset = s.module === 'reset'

  const last = difference(s.experiment, p, g)
  const was = difference(s.experiment, p, s.original!)
  const edited = g.mask !== s.original!.mask || g.policy !== s.original!.policy
  return (
    <>
      <section className="panel repair">
        <header className="toolbar">
          <h2>
            <GitCompareArrows />
            Live comparison
          </h2>
          <button className="text" onClick={() => play(s.experiment)}>
            Replay prediction
          </button>
        </header>
        <div className="twins">
          {[p, g].map((model, i) => (
            <div key={i}>
              <h3 className={i ? 'gold' : 'clock'}>{i ? 'Ghost' : 'Target'}</h3>
              <small>{i ? ruleName(model, reset) : targets[s.module]}</small>
              <Circuit x={x} index={index} p={model} reset={reset} ghost={!!i} />
            </div>
          ))}
        </div>
        <div className="inject">
          <span>Insert at cursor</span>
          {(['D', 'CLK', ...(reset ? (['CLEAR'] as const) : [])] as const).map((signal) => (
            <button key={signal} disabled={x.events.length >= 32} onClick={() => toggle(signal)}>
              Toggle {signal}
            </button>
          ))}
        </div>
        {x.events.length >= 32 && <p>Reached 32 events. Replay the prediction to start over.</p>}
        <div className="pad">
          <h3>When should the ghost capture D?</h3>
          <div className="masks">
            {conditions.map((label, i) => (
              <button
                key={i}
                aria-pressed={!!((g.mask >> i) & 1)}
                onClick={() => update({ edited: { ...g, mask: g.mask ^ (1 << i) } })}
              >
                <Edge i={i} />
                <span>{label}</span>
                <strong>{(g.mask >> i) & 1 ? 'Capture' : 'Hold'}</strong>
              </button>
            ))}
          </div>
          {reset && (
            <label>
              Active-high CLEAR
              <select
                value={g.policy}
                onChange={(e) => update({ edited: { ...g, policy: e.target.value as Policy } })}
              >
                {Object.entries(policies).map(([key, name]) => (
                  <option value={key} key={key}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <p>Original ghost · {ruleName(s.original!, reset)}</p>
          <p aria-live="polite">
            {proof(p, g, reset).status === 'equivalent'
              ? 'The repair passes every reachable transition.'
              : 'Check the shortest difference to test this rule.'}
          </p>
          {edited && (
            <>
              <p>
                {last.i < 0
                  ? was.i >= 0
                    ? 'The original discrepancy is fixed.'
                    : 'The prediction still matches the target.'
                  : last.reason}
              </p>
              <button onClick={() => update({ edited: s.original })}>
                <RotateCcw />
                Restore original
              </button>
            </>
          )}
        </div>
      </section>
    </>
  )
}
export function ProofPanel({
  s,
  next,
  back,
  play,
}: {
  s: Lab
  play: (x: Experiment) => void
  next: () => void
  back: () => void
}) {
  const v = proof(target(s.module), s.edited!, s.module === 'reset'),
    pass = v.status === 'equivalent'
  return (
    <section className="pad proof" aria-live="polite">
      <h2>
        <Cpu />
        {pass ? 'Verified equivalent' : v.witness ? 'Still different' : 'Proof incomplete'}
      </h2>
      {pass ? (
        <>
          <p>
            Every reachable transition agrees for both starting D values, with Q, CLK and CLEAR initially
            low. Checked {v.transitions} transitions across two searches.
          </p>
          <button className="primary wide" onClick={next}>
            Try an unseen waveform
          </button>
        </>
      ) : v.witness ? (
        <>
          <p>
            Shortest difference in {v.witness.events.length} change
            {v.witness.events.length === 1 ? '' : 's'} from D = {v.witness.d}.
          </p>
          <code>{v.witness.events.map((e) => e.signal).join(' → ')}</code>
          <button className="primary wide" onClick={() => play(v.witness!)}>
            Find where they disagree
          </button>
        </>
      ) : (
        <p>The search stopped early.</p>
      )}
      <button className="text wide" onClick={back}>
        Back to evidence
      </button>
    </section>
  )
}
