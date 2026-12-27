import { useState, useEffect, useRef } from 'react'
import {
  Activity,
  Table2,
  Play,
  Pause,
  StepBack,
  StepForward,
  RotateCcw,
  Undo2,
  Redo2,
  Eraser,
} from 'lucide-react'
import type { Bit, Experiment, Frame } from './engine/types'
import type { Draft } from './session'

export function useTransport(x: Experiment) {
  const [position, set] = useState(0),
    [playing, play] = useState(false),
    [speed, rate] = useState(1)
  const end = x.events.length
  const index = Math.min(position, end)
  const move = (i: number) => {
    play(false)
    set(Math.max(0, Math.min(i, end)))
  }
  const start = () => {
    set(0)
    play(true)
  }
  useEffect(() => {
    if (!playing) return
    if (index === end) {
      play(false)
      return
    }
    const delta = x.events[index].t - (x.events[index - 1]?.t ?? 0)
    const id = setTimeout(() => set(index + 1), Math.max(280, (delta * 900) / speed))
    return () => clearTimeout(id)
  }, [playing, index, speed, x, end])
  return {
    index,
    playing,
    start,
    move,
    speed,
    rate,
    toggle: () => (playing ? play(false) : index === end ? start() : play(true)),
  }
}
type Transport = ReturnType<typeof useTransport>
export interface Channel {
  label: string
  title: string
  values: Draft
  color: string
  dashed?: boolean
}
interface Props {
  x: Experiment
  frames: Frame[]
  transport: Transport
  channels: Channel[]
  reset: boolean
  edit?: (i: number, value?: Bit) => void
  undo?: () => void
  redo?: () => void
  clear?: () => void
  difference?: number
  message?: string
  previous?: Experiment
}
export function linePath(times: number[], values: Draft, high = 22, low = 78) {
  return values
    .map((v, i) =>
      v === null
        ? ''
        : (i === 0 || values[i - 1] === null ? 'M' + times[i] + ' ' : 'V') +
          (v ? high : low) +
          'H' +
          times[i + 1],
    )
    .join('')
}
export function MiniTrace({ x, values }: { x: Experiment; values: Bit[] }) {
  const times = [0, ...x.events.map((e) => e.t), x.events.at(-1)!.t + 1]
  return (
    <svg
      className="mini"
      viewBox={'0 0 ' + times.at(-1)! + ' 100'}
      preserveAspectRatio="none"
      aria-hidden
    >
      <path
        d={linePath(times, [0, ...values])}
        fill="none"
        stroke="currentColor"
        vectorEffect="non-scaling-stroke"
        strokeWidth="1.8"
      />
    </svg>
  )
}
export function Waveform({
  x,
  frames,
  channels,
  reset,
  edit,
  undo,
  redo,
  clear,
  transport: c,
  difference = -1,
  message,
  previous,
}: Props) {
  const [table, setTable] = useState(false)
  const area = useRef<HTMLDivElement>(null)
  const inputs: Channel[] = (['CLK', 'D', ...(reset ? (['CLEAR'] as const) : [])] as const).map(
    (key, i) => ({
      label: key,
      title: ['Clock', 'Data', 'Reset'][i],
      color: ['timing', 'data', 'error'][i],
      values: [key === 'D' ? x.d : 0, ...frames.map((f) => f.after[key])],
    }),
  )
  const rows = [...inputs, ...channels]
  const times = [0, ...x.events.map((e) => e.t)],
    end = times.at(-1)! + 1,
    axis = [...times, end]
  const pct = (n: number) => (100 * n) / end + '%'
  const current = times[c.index]
  const changed =
    previous && previous.events.length === x.events.length && previous.d === x.d
      ? previous.events.filter((e) => !x.events.some((v) => v.signal === e.signal && v.t === e.t))
      : []
  const old = changed.length === 1 && changed[0].t < end ? changed[0] : undefined
  const minGap = Math.min(...axis.slice(1).map((n, i) => n - axis[i]))
  const label = (i: number) => 'Q at t = ' + times[i] + ', ' + (channels[0].values[i] ?? 'unset')
  const onKey = (e: React.KeyboardEvent<HTMLButtonElement>, i: number) => {
    if (e.key === '1' || e.key === '0') {
      e.preventDefault()
      edit?.(i - 1, Number(e.key) as Bit)
    }
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault()
      const to = e.key === 'ArrowRight' ? i + 1 : i - 1
      area.current?.querySelector<HTMLButtonElement>('[data-cell="' + to + '"]')?.focus()
    }
  }
  function cell(i: number, grid: boolean) {
    const v = channels[0].values[i]
    return (
      <button
        key={i}
        className={grid ? 'interval' : 'tablebit'}
        data-empty={v === null}
        aria-label={label(i)}
        data-cell={i}
        onKeyDown={(e) => onKey(e, i)}
        style={grid ? { left: pct(times[i]), width: pct(axis[i + 1] - times[i]) } : undefined}
        onPointerDown={(e) => {
          if (e.pointerType === 'mouse' && e.button === 0) e.currentTarget.focus({ preventScroll: true })
        }}
        onClick={() => edit?.(i - 1)}
      >
        <span>{v ?? '?'}</span>
      </button>
    )
  }
  useEffect(() => {
    const el = area.current?.querySelector('.cursor') as HTMLElement | undefined
    if (el && c.index > 0 && area.current) {
      const box = area.current.getBoundingClientRect(),
        cx = el.getBoundingClientRect().left
      if (cx > box.right - 24 || cx < box.left + 100)
        area.current.scrollLeft += cx - box.left - box.width / 2
    } else if (area.current && !c.index) area.current.scrollLeft = 0
  }, [c.index, table])
  return (
    <section className="scope" aria-label="Timing diagram">
      <header className="toolbar">
        <h2>Timing diagram</h2>
        <div className="actions">
          {edit && (
            <>
              <button aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!undo} onClick={undo}>
                <Undo2 />
              </button>
              <button aria-label="Redo" title="Redo (Ctrl+Shift+Z)" disabled={!redo} onClick={redo}>
                <Redo2 />
              </button>
              <button
                aria-label="Clear prediction"
                title="Clear prediction"
                disabled={!clear}
                onClick={clear}
              >
                <Eraser />
              </button>
              <i />
            </>
          )}
          <div className="pair">
            <button
              aria-pressed={!table}
              aria-label="Waveform view"
              title="Waveform view"
              onClick={() => setTable(false)}
            >
              <Activity />
              <span>Waveform</span>
            </button>
            <button
              aria-pressed={table}
              aria-label="Event table"
              title="Event table"
              onClick={() => setTable(true)}
            >
              <Table2 />
              <span>Table</span>
            </button>
          </div>
        </div>
      </header>
      {message && (
        <div className="context">
          {message}
          {old && <> The dashed line marks the old {old.signal} change.</>}
        </div>
      )}
      <div ref={area} className="scroll">
        {table ? (
          <table className="events">
            <thead>
              <tr>
                <th>Time</th>
                <th>Change</th>
                {rows.map((r) => (
                  <th key={r.title} className={r.color}>
                    {r.title} ({r.label})
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {times.map((t, i) => (
                <tr key={i} className={c.index === i ? 'current' : ''}>
                  <td>
                    <button onClick={() => c.move(i)}>{t}</button>
                  </td>
                  <td>{i ? x.events[i - 1].signal : 'Start'}</td>
                  {rows.map((r) => (
                    <td key={r.title}>
                      {edit && i > 0 && r === channels[0] ? cell(i, false) : r.values[i]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div
            className="graph"
            style={{ minWidth: 'calc(var(--gutter) + ' + Math.ceil((end * 48) / minGap + 24) + 'px)' }}
          >
            <div className="labels">
              <div className="timeLabel">Time</div>
              {rows.map((r) => (
                <div key={r.title} className={'channel ' + r.color}>
                  <div>
                    <b>{r.label}</b>
                    <small>{r.title}</small>
                  </div>
                  <div className="levels">
                    <span>1</span>
                    <span>0</span>
                  </div>
                </div>
              ))}
            </div>
            <div className="plot">
              {difference >= 0 && (
                <div
                  className="diff"
                  style={{
                    left: pct(times[difference + 1]),
                    width: pct(axis[difference + 2] - times[difference + 1]),
                  }}
                />
              )}
              <div className="ticks">
                {times.map((t, i) => (
                  <button
                    key={t}
                    className={c.index === i ? 'now' : ''}
                    style={{ left: pct(t) }}
                    onClick={() => c.move(i)}
                    aria-label={'Go to time ' + t}
                  >
                    {t}
                  </button>
                ))}
              </div>
              {times.map((t) => (
                <span key={t} className="major" style={{ left: pct(t) }} />
              ))}
              {rows.map((r, index) => {
                const editable = edit && r === channels[0]
                return (
                  <div key={r.title} className={'signal ' + r.color + (editable ? ' editable' : '')}>
                    <svg aria-hidden viewBox={'0 0 ' + end + ' 100'} preserveAspectRatio="none">
                      {r.values.map(
                        (v, k) =>
                          v === 1 && (
                            <rect
                              key={k}
                              x={axis[k]}
                              y="22"
                              width={axis[k + 1] - axis[k]}
                              height="56"
                              fill="currentColor"
                              opacity="0.065"
                            />
                          ),
                      )}
                      <path
                        d={linePath(axis, r.values)}
                        vectorEffect="non-scaling-stroke"
                        stroke="currentColor"
                        strokeWidth="2.8"
                        strokeLinejoin="round"
                        fill="none"
                        strokeDasharray={r.dashed ? '7 4' : undefined}
                      />
                    </svg>
                    {old && r.label === old.signal && (
                      <span className="before" style={{ left: pct(old.t) }} />
                    )}
                    {editable && times.slice(1).map((_, j) => cell(j + 1, true))}
                    {index >= inputs.length && (
                      <span className="initial" style={{ width: pct(times[1]) }}>
                        0
                      </span>
                    )}
                  </div>
                )
              })}
              <span className="cursor" style={{ left: pct(current) }} />
            </div>
          </div>
        )}
      </div>
      <div className="transport">
        <button aria-label="Rewind" title="Rewind" onClick={() => c.move(0)}>
          <RotateCcw />
        </button>
        <button
          aria-label="Previous event"
          title="Previous event"
          disabled={!c.index}
          onClick={() => c.move(c.index - 1)}
        >
          <StepBack />
        </button>
        <button aria-label={c.playing ? 'Pause' : 'Play'} className="play" onClick={c.toggle}>
          {c.playing ? <Pause /> : <Play />}
        </button>
        <button
          aria-label="Next event"
          title="Next event"
          disabled={c.index === times.length - 1}
          onClick={() => c.move(c.index + 1)}
        >
          <StepForward />
        </button>
        <output aria-label="Current time">t = {current}</output>
        <input
          type="range"
          style={
            { '--played': `${(100 * c.index) / Math.max(1, x.events.length)}%` } as React.CSSProperties
          }
          aria-label="Event cursor"
          min="0"
          max={x.events.length}
          value={c.index}
          onChange={(e) => c.move(+e.target.value)}
        />
        <select aria-label="Playback speed" value={c.speed} onChange={(e) => c.rate(+e.target.value)}>
          {[0.5, 1, 2].map((n) => (
            <option key={n} value={n}>
              {n}×
            </option>
          ))}
        </select>
      </div>
    </section>
  )
}
