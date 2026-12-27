import { useState, useEffect, useMemo, useRef } from 'react'
import {
  PanelsTopLeft,
  ChartColumn,
  BookOpen,
  SlidersHorizontal,
  RotateCcw,
  ChevronDown,
  ArrowRight,
  ArrowLeft,
  Cpu,
  Check,
  Layers3,
  Download,
  FlaskConical,
  PenLine,
  Lightbulb,
} from 'lucide-react'
import { classes, simulate, target, trace } from './engine/digital'
import { infer, choose } from './engine/inference'
import { challenge, toggleTrace } from './engine/audit'
import type { Bit, Experiment, ModuleId, SignalName } from './engine/types'
import {
  fresh,
  load,
  sessionKey,
  blank,
  titles,
  targets,
  download,
  transfer,
  type Draft,
  type Lab,
} from './session'
import { Waveform, useTransport, type Channel } from './Waveform'
import { Circuit, difference, Repair, ProofPanel, ruleName } from './Circuit'
import { Support, Dialog, Evidence } from './Evidence'
import Bench from './Bench'

function route() {
  const key = location.hash.slice(1)
  return Object.hasOwn(titles, key) ? (key as ModuleId) : 'perfect'
}
export default function App() {
  const [module, change] = useState(route)
  const [bench, toggle] = useState(location.hash === '#benchmarks')
  const [modal, show] = useState('')
  useEffect(() => {
    const sync = () => {
      toggle(location.hash === '#benchmarks')
      if (location.hash !== '#benchmarks') change(route())
      show('')
    }
    addEventListener('hashchange', sync)
    return () => removeEventListener('hashchange', sync)
  }, [])
  return (
    <>
      <a
        className="skip"
        href="#lab"
        onClick={(e) => {
          e.preventDefault()
          document.querySelector('main')?.focus()
        }}
      >
        Skip to lab
      </a>
      <nav>
        <div className="shell">
          <a className="brand" href={'#' + module}>
            <img src="./latent.svg" alt="" width="34" height="34" />
            <span>Latent</span>
          </a>
          <div className="tabs">
            <a href={'#' + module} aria-current={!bench ? 'page' : undefined}>
              <PanelsTopLeft />
              Lab
            </a>
            <a href="#benchmarks" aria-current={bench ? 'page' : undefined}>
              <ChartColumn />
              Benchmarks
            </a>
          </div>
          <div className="actions">
            <button onClick={() => show('guide')} aria-label="Lab guide">
              <BookOpen />
              <span>Lab guide</span>
            </button>
            {!bench && (
              <>
                <i />
                <button aria-label="Lab settings" title="Lab settings" onClick={() => show('settings')}>
                  <SlidersHorizontal />
                </button>
                <button aria-label="Reset session" title="Reset session" onClick={() => show('reset')}>
                  <RotateCcw />
                </button>
              </>
            )}
          </div>
        </div>
      </nav>
      {bench ? <Bench /> : <Laboratory key={module} module={module} modal={modal} show={show} />}
      {modal === 'guide' && (
        <Dialog title="Lab guide" close={() => show('')}>
          <h3>When does memory change?</h3>
          <p>
            D is a data bit. CLK sets the rhythm. Q is the bit stored by the circuit. Read from left to
            right. A vertical line means a signal changed. Time is in arbitrary units.
          </p>
          <p>
            On a rising edge, CLK goes from 0 to 1. A rising-edge flip-flop stores D at that instant,
            then holds it. A high latch follows D the whole time CLK is high. In the reset lab, CLEAR = 1
            clears Q immediately.
          </p>
          <h3>Make a prediction</h3>
          <p>
            Set Q after every event. Click an unknown interval for 1 and click again for 0. Use Tab or
            the arrow keys to navigate, then press 0 or 1. Ctrl or Cmd + Z undoes a change. Add Shift to
            redo.
          </p>
          <h3>Test your rule</h3>
          <p>
            A perfect score can fit several rules. Try the next experiment, then select a candidate to
            run it as a ghost. Toggle inputs, find the shortest difference and edit the capture rule. A
            fresh test checks your prediction separately.
          </p>
          <p>
            The lab runs in your browser. Each lesson saves separately on this device. Reset removes the
            current lesson’s progress.
          </p>
        </Dialog>
      )}
    </>
  )
}

function Laboratory({
  module,
  modal,
  show,
}: {
  module: ModuleId
  modal: string
  show: (s: string) => void
}) {
  const [s, set] = useState(() => load(module))
  const [saved, save] = useState(true)
  const [past, history] = useState<Draft[]>([]),
    [future, redo] = useState<Draft[]>([])
  const [error, warn] = useState(''),
    [idx, select] = useState(0)
  const [compare, setCompare] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const update = (change: Partial<Lab>) => set((v) => ({ ...v, ...change }))
  const reset = module === 'reset',
    repair = s.phase === 'repair',
    review = s.phase === 'review',
    result = s.phase === 'result'
  const test = result || s.phase === 'transfer',
    drawing = !review && !repair && !result
  const x = repair ? s.sandbox! : s.experiment
  const c = useTransport(x)
  const p = target(module),
    frames = simulate(p, x)
  const answers = frames.map((f) => f.after.Q)
  const n = s.observations.length
  const post = useMemo(
    () => infer(classes(module, s.full), s.observations, s.config.epsilon),
    [module, s.full, s.observations, s.config.epsilon],
  )
  const next = useMemo(
    () => (review ? choose(post, s.observations, module, s.config) : null),
    [review, post, s.observations, module, s.config],
  )
  const audit = useMemo(
    () => (review && module === 'perfect' ? challenge(post, s.observations) : undefined),
    [review, module, post, s.observations],
  )
  const selected = post.rows[idx] ?? post.rows[0]
  const g = repair ? s.edited! : selected.program
  const bad = post.status === 'unsupported' || post.status === 'conflicting'
  const diff = difference(x, p, g)
  const firstMiss = answers.findIndex((b, i) => b !== s.draft[i])
  const score = answers.filter((b, i) => b === s.draft[i]).length
  const count = s.draft.filter((v) => v !== null).length
  const example = s.examples.includes(review ? n - 1 : n) && !test
  useEffect(() => {
    try {
      localStorage.setItem(sessionKey(module), JSON.stringify(s))
      save(true)
    } catch {
      save(false)
    }
  }, [s, module])
  function advance(change: Partial<Lab>) {
    update(change)
    history([])
    redo([])
    warn('')
    select(0)
    setCompare(false)
    c.move(0)
    show('')
    requestAnimationFrame(() => {
      heading.current?.focus({ preventScroll: true })
      window.scrollTo(0, 0)
    })
  }
  const changeDraft = (draft: Draft) => {
    history([...past, s.draft])
    redo([])
    warn('')
    update({ draft })
  }
  function edit(i: number, value?: Bit) {
    const draft = s.draft.slice()
    draft[i] = value ?? (draft[i] === 1 ? 0 : 1)
    changeDraft(draft)
    c.move(i + 1)
  }
  const undo = () => {
    if (past.length) {
      redo([s.draft, ...future])
      update({ draft: past.at(-1)! })
      history(past.slice(0, -1))
      warn('')
    }
  }
  const forward = () => {
    if (future.length) {
      history([...past, s.draft])
      update({ draft: future[0] })
      redo(future.slice(1))
      warn('')
    }
  }
  function submit() {
    if (count < s.draft.length) {
      warn(
        'Set Q for the remaining ' +
          (s.draft.length - count) +
          ' interval' +
          (s.draft.length - count === 1 ? '' : 's') +
          '.',
      )
      document
        .querySelector<HTMLButtonElement>('[data-cell="' + (s.draft.indexOf(null) + 1) + '"]')
        ?.focus()
      return
    }
    const obs = { experiment: x, answers: s.draft as Bit[] }
    if (test) advance({ phase: 'result', transfers: [...s.transfers, obs] })
    else
      advance({
        phase: 'review',
        observations: [...s.observations, { ...obs, audit: s.audit, prompt: s.prompt }],
      })
  }
  function revise() {
    const o = s.observations.at(-1)!
    advance({
      phase: 'predict',
      observations: s.observations.slice(0, -1),
      experiment: o.experiment,
      draft: o.answers,
      prompt: o.prompt,
      audit: o.audit,
      original: undefined,
      edited: undefined,
      sandbox: undefined,
    })
  }
  function reconstruct() {
    advance({ phase: 'repair', original: g, edited: g, sandbox: x })
    c.move(diff.i >= 0 ? diff.i + 1 : 0)
  }
  function unseen() {
    const experiment = transfer(s)
    advance({ phase: 'transfer', experiment, draft: blank(experiment), prompt: undefined })
  }
  function insert(signal: SignalName) {
    const events = x.events.slice(),
      before = events[c.index - 1]?.t ?? 0,
      after = events[c.index]?.t
    if (after && after - before < 0.5)
      for (let j = c.index; j < events.length; j++) events[j] = { ...events[j], t: events[j].t + 1 }
    const t = after && after - before >= 0.5 ? (before + after) / 2 : before + 1
    events.splice(c.index, 0, { t, signal })
    update({ sandbox: { ...x, events } })
    c.move(c.index + 1)
  }
  const channels: Channel[] = []
  if (!repair)
    channels.push({ label: 'Q', title: 'Your output', color: 'clock', values: [0, ...s.draft] })
  if (!drawing) channels.push({ label: 'Q', title: 'Target', color: 'timing', values: [0, ...answers] })
  if (review && s.audit)
    channels.push({
      label: 'Q',
      title: 'Toggle',
      color: 'quiet',
      values: [0, ...toggleTrace(x)],
      dashed: true,
    })
  if (repair || (review && compare))
    channels.push({
      label: 'Q',
      title: repair ? 'Ghost' : 'Candidate',
      color: repair ? 'gold' : 'data',
      values: [0, ...trace(g, x)],
      dashed: true,
    })
  if (repair && s.original && (s.original.mask !== g.mask || s.original.policy !== g.policy))
    channels.push({
      label: 'Q',
      title: 'Original',
      color: 'quiet',
      values: [0, ...trace(s.original, x)],
      dashed: true,
    })
  const play = (sandbox: Experiment) => {
    update({ sandbox })
    c.start()
  }
  const steps = ['Predict', 'Inspect', 'Repair', 'Transfer']
  const step = test ? 3 : repair ? 2 : review ? 1 : 0
  const open = () => show('')
  const nextButton = next && (
    <button
      className={post.status === 'supported' ? '' : 'primary'}
      onClick={() =>
        advance({
          phase: 'predict',
          audit: false,
          experiment: next.experiment,
          prompt: next,
          draft: blank(next.experiment),
        })
      }
    >
      Next experiment <ArrowRight />
    </button>
  )
  const ghostButton = (
    <button className={post.status === 'supported' ? 'primary' : ''} onClick={reconstruct}>
      {bad || post.status !== 'supported' || idx ? 'Explore rule' : 'Reconstruct ghost'} <ArrowRight />
    </button>
  )
  const verdict =
    post.status === 'conflicting'
      ? 'No rule fits at zero error. Revise your answers or adjust the settings.'
      : bad
        ? 'These predictions fit the supported rules poorly. Try revising them or expanding the model.'
        : post.exact > 1
          ? post.exact + ' different behaviors fit perfectly.'
          : post.status === 'supported'
            ? ruleName(post.rows[0].program, reset) + ' best explains the predictions.'
            : 'More evidence is needed to separate these rules.'
  return (
    <main
      id="lab"
      tabIndex={-1}
      onKeyDown={(e) => {
        if (drawing && !modal && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
          e.preventDefault()
          if (e.shiftKey) forward()
          else undo()
        }
      }}
    >
      <div className="intro">
        <div>
          <h1 ref={heading} tabIndex={-1}>
            <button title="Choose a lesson" aria-haspopup="dialog" onClick={() => show('modules')}>
              {titles[module]} <ChevronDown />
            </button>
          </h1>
          <p>
            {test
              ? 'Test your rule on a new input sequence.'
              : repair
                ? 'Change the ghost’s capture rule until it behaves like the target.'
                : review
                  ? 'Compare your prediction with the rules that could explain it.'
                  : 'Predict the output Q of a ' +
                    (module === 'edges'
                      ? 'falling-edge D flip-flop.'
                      : reset
                        ? 'D flip-flop with active-high clear.'
                        : 'rising-edge D flip-flop.')}
          </p>
        </div>
        <ol className="steps">
          {steps.map((label, i) => (
            <li
              key={i}
              className={i <= step ? 'done' : ''}
              aria-current={i === step ? 'step' : undefined}
            >
              <span>{i < step ? <Check /> : i + 1}</span>
              {label}
            </li>
          ))}
        </ol>
      </div>
      {!saved && (
        <p role="alert" className="error">
          Local storage unavailable. Export before leaving this page.
        </p>
      )}
      <div className={'workspace' + (repair ? ' fixing' : '') + (review || result ? ' reviewed' : '')}>
        <div className="left panel">
          <Waveform
            x={x}
            frames={frames}
            channels={channels}
            reset={reset}
            transport={c}
            edit={drawing ? edit : undefined}
            undo={past.length ? undo : undefined}
            redo={future.length ? forward : undefined}
            clear={count ? () => changeDraft(blank(x)) : undefined}
            difference={drawing ? -1 : repair || compare ? diff.i : firstMiss}
            previous={drawing && s.prompt ? s.observations.at(-1)?.experiment : undefined}
            message={
              drawing && s.prompt
                ? 'Experiment ' + (n + 1) + ' · ' + s.prompt.reason
                : drawing && s.audit && !test
                  ? 'Challenge the fit. Would a toggle rule give the same output?'
                  : undefined
            }
          />
          {drawing ? (
            <section className="pad answer">
              <div className="spread">
                <h2>
                  <PenLine className="clock" />
                  Your prediction
                </h2>
                <span className="counter" aria-live="polite">
                  <span className="progress" aria-hidden>
                    {s.draft.map((v, i) => (
                      <i key={i} className={v === null ? '' : 'filled'} />
                    ))}
                  </span>
                  {count} / {s.draft.length} set
                </span>
              </div>
              <p>
                {example ? (
                  'Illustrative prediction loaded. Edit any interval before checking.'
                ) : (
                  <>
                    Select each <strong>?</strong> once for high (1) or twice for low (0).
                    <span className="mobile-tip"> Swipe the grid for later events.</span>
                  </>
                )}
              </p>
              {error && (
                <p role="alert" className="error">
                  {error}
                </p>
              )}

              <div className="buttons">
                {!test && !n && (
                  <button
                    onClick={() => {
                      changeDraft(trace(p, x))
                      update({ examples: [0] })
                    }}
                  >
                    <Lightbulb />
                    Load example
                  </button>
                )}
                {!test && n > 0 && (
                  <button onClick={revise}>
                    <ArrowLeft />
                    Revise previous
                  </button>
                )}
                <button className="primary" onClick={submit}>
                  {test ? 'Check transfer' : 'Check prediction'} <ArrowRight />
                </button>
              </div>
            </section>
          ) : repair ? (
            <>
              <section className="pad feedback">
                <h2>
                  {diff.i < 0
                    ? 'Outputs match on this run'
                    : 'First difference at t = ' + x.events[diff.i].t}
                </h2>
                <p>
                  {diff.i < 0
                    ? 'The solid target and dashed ghost agree here. The proof below checks every reachable input change.'
                    : diff.reason}
                </p>
              </section>
              <ProofPanel s={s} play={play} next={unseen} back={() => advance({ phase: 'review' })} />
            </>
          ) : (
            <section className="pad result" aria-live="polite">
              <h2 className={firstMiss < 0 ? 'clock' : 'gold'}>
                {score} / {answers.length} correct{firstMiss === -1 ? ' · Perfect match' : ''}
              </h2>
              {firstMiss >= 0 && (
                <p>
                  At t = {x.events[firstMiss].t}, the target{' '}
                  {frames[firstMiss].action === 'capture'
                    ? 'captured D'
                    : frames[firstMiss].action === 'clear'
                      ? 'cleared Q'
                      : 'held its value'}
                  , giving Q = {answers[firstMiss]}.
                </p>
              )}
              {result ? (
                <>
                  <p>This independent check stays separate from model support.</p>
                  <div className="buttons">
                    <button
                      onClick={() =>
                        advance({
                          phase: 'review',
                          experiment: s.observations.at(-1)!.experiment,
                          draft: s.observations.at(-1)!.answers,
                        })
                      }
                    >
                      Back to evidence
                    </button>
                    <button className="primary" onClick={unseen}>
                      Another waveform
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p>
                    {verdict} {example && 'Illustrative prediction.'}
                  </p>
                  {s.audit && (
                    <p>
                      A rule outside this model flips Q on every rising edge. Your prediction{' '}
                      {toggleTrace(x).every((b, i) => b === s.draft[i]) ? 'matches' : 'differs from'}{' '}
                      that dashed trace.
                    </p>
                  )}
                  {compare && (
                    <p className="data">
                      {ruleName(g, reset)} · {diff.reason}
                    </p>
                  )}
                  {next ? (
                    <div className="proposal">
                      <p>
                        <FlaskConical /> {next.reason} {next.partitions} predicted traces
                        {next.preserved ? ', same target output' : ''}. Expected gain of{' '}
                        {Number(next.gain.toPrecision(3))} bits.
                      </p>
                    </div>
                  ) : (
                    !bad && <p>No unused experiment in this search can separate the remaining rules.</p>
                  )}
                  <div className="buttons">
                    <button className="text" onClick={revise}>
                      Revise
                    </button>
                    {post.status === 'supported' ? (
                      <>
                        {nextButton}
                        {ghostButton}
                      </>
                    ) : (
                      <>
                        {ghostButton}
                        {nextButton}
                      </>
                    )}
                  </div>
                  {audit && (
                    <div className="challenge">
                      <h3>Another rule still fits</h3>
                      <p>
                        Flipping Q on every rising edge also explains all your answers. This rule is
                        outside the probability model. Try an input where it disagrees with the leading
                        rule.
                      </p>
                      <button
                        onClick={() =>
                          advance({
                            phase: 'predict',
                            audit: true,
                            prompt: undefined,
                            experiment: audit,
                            draft: blank(audit),
                          })
                        }
                      >
                        Challenge this fit
                      </button>
                    </div>
                  )}
                </>
              )}
            </section>
          )}
        </div>
        <aside>
          {repair ? (
            <Repair s={s} update={update} index={c.index} play={play} toggle={insert} />
          ) : (
            <>
              <section className="panel target">
                <div className="toolbar">
                  <h2>
                    <Cpu />
                    Target circuit
                  </h2>
                  <span className="quiet mono">t = {x.events[c.index - 1]?.t ?? 0}</span>
                </div>
                <Circuit x={x} index={c.index} p={p} reset={reset} hidden={drawing} />
                <div className="caption">
                  <h3>{targets[module]}</h3>
                  {drawing && (
                    <p>
                      {reset
                        ? 'CLEAR resets Q to 0 immediately. Otherwise Q stores D when the clock rises.'
                        : module === 'edges'
                          ? 'Q stores D when the clock falls from 1 to 0. Between falling edges, Q stays the same.'
                          : 'Q stores D when the clock rises from 0 to 1. Between rising edges, Q stays the same.'}
                    </p>
                  )}
                </div>
              </section>
              {!test && (
                <Support
                  s={s}
                  post={post}
                  selected={idx}
                  select={(i) => {
                    select(i)
                    setCompare(review)
                    if (review && innerWidth < 981) document.querySelector('.scope')?.scrollIntoView()
                  }}
                  details={() => show('evidence')}
                />
              )}
              {test && (
                <section className="panel pad">
                  <h2>Transfer check</h2>
                  <p>Use what you learned to predict Q. Each waveform is new to this lesson.</p>
                  <button
                    onClick={() =>
                      advance({
                        phase: 'repair',
                        experiment: s.observations.at(-1)!.experiment,
                        draft: s.observations.at(-1)!.answers,
                      })
                    }
                  >
                    Return to repair
                  </button>
                </section>
              )}
            </>
          )}
        </aside>
      </div>
      <footer>
        <button className="model-link" onClick={() => show('settings')}>
          <Layers3 /> {s.full ? 'Full' : 'Guided'} model <span>{post.rows.length} behaviors</span>
          <ChevronDown />
        </button>
        <button onClick={() => download(s, 'latent-session')}>
          <Download />
          Export session
        </button>
      </footer>
      {modal === 'modules' && (
        <Dialog title="Choose a lesson" close={open}>
          {(Object.keys(titles) as ModuleId[]).map((m, i) => (
            <a className="lesson" key={m} href={'#' + m} onClick={open}>
              <span className="lesson-index">{i + 1}</span>
              <span>
                {titles[m]}
                <small>{targets[m]}</small>
              </span>
              {module === m && <Check />}
            </a>
          ))}
        </Dialog>
      )}
      {modal === 'evidence' && (
        <Dialog title="Evidence inspector" close={open}>
          <Evidence s={s} post={post} selected={idx} select={select} next={next} />
        </Dialog>
      )}
      {modal === 'settings' && (
        <Dialog title="Lab settings" close={open}>
          <label>
            Behavior library
            <select
              value={s.full ? 'full' : 'guided'}
              disabled={repair || test}
              onChange={(e) => {
                select(0)
                setCompare(false)
                update({ full: e.target.value === 'full' })
              }}
            >
              <option value="guided">Guided · {classes(module, false).length} behaviors</option>
              <option value="full">Full · {reset ? 64 : 16} programs</option>
            </select>
          </label>
          <p>Full mode groups equivalent programs before assigning equal starting weights.</p>
          <label>
            Assumed response error
            <select
              disabled={repair || test}
              value={s.config.epsilon}
              onChange={(e) => {
                select(0)
                update({ config: { ...s.config, epsilon: +e.target.value } })
              }}
            >
              {[0, 0.02, 0.05, 0.1].map((n) => (
                <option key={n} value={n}>
                  {n ? 100 * n + '%' : '0% (exact)'}
                </option>
              ))}
            </select>
          </label>
          <label>
            Experiment selection
            <select
              value={s.config.mode}
              onChange={(e) =>
                update({ config: { ...s.config, mode: e.target.value as 'minimal' | 'maximum' } })
              }
            >
              <option value="minimal">Minimal edit</option>
              <option value="maximum">Maximum information</option>
            </select>
          </label>
          <p>
            {repair || test
              ? 'Return to evidence to change the library or error model.'
              : 'Changes recompute the evidence from your committed predictions. The next selection uses the new settings.'}
          </p>
          <button className="primary wide" onClick={open}>
            Done
          </button>
        </Dialog>
      )}
      {modal === 'reset' && (
        <Dialog title="Reset this lesson?" close={open}>
          <p>
            This clears predictions, repairs and transfer checks for {titles[module]}. Other lessons keep
            their progress.
          </p>
          <div className="buttons">
            <button onClick={open}>Cancel</button>
            <button
              className="primary"
              onClick={() => {
                set(fresh(module))
                advance({})
              }}
            >
              Reset lesson
            </button>
          </div>
        </Dialog>
      )}
    </main>
  )
}
