// Stats → More → Tools → Video form check (DAYGYM). Pick an exercise and a video of one set; the
// phone finds the body in every frame (lib/pose-video.ts), counts and scores the reps
// (lib/form-analysis.ts) and keeps the numbers in a history of its own (lib/form-history.ts). A screen
// apart: it reads and writes nothing in the workouts, only the height the Tools page keeps too.
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store/useStore.js'
import { confirmSheet } from '../sheets.jsx'
import { saveCSV } from '../components/CsvExportSheet.jsx'
import Icon from '../components/Icon.jsx'
import { getLang, t, useLang } from '../lib/i18n.js'
import { fmtDate, todayISO } from '../lib/format.ts'
import { EXERCISES, EXERCISE_IDS, JOINTS, LIMITS, analyse, lossesOf } from '../lib/form-analysis.ts'
import { checksCSV, clearChecks, loadChecks, saveCheck } from '../lib/form-history.ts'
import { POSE_BYTES, PoseError, closePose, readPoses } from '../lib/pose-video.ts'
import { formCopy } from '../lib/form-copy.ts'

const secs = n => new Intl.NumberFormat(getLang(), { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(n)
const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
const pct = share => Math.round(Math.max(0, Math.min(1, share)) * 100)
const isoOf = d => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-')
const validHeight = n => n >= 100 && n <= 250

export default function FormCheck() {
  useLang()
  const c = formCopy()
  const nav = useNavigate()
  const [tab, setTab] = useState('new')
  const [exercise, setExercise] = useState('squat')
  return <div className="fcheck">
    <div className="hdr"><button className="iconbtn" data-back="/tools" onClick={() => nav('/tools')} aria-label={t('Tools')}><Icon name="chevronLeft" /></button>
      <div style={{ flex: 1, marginInlineStart: 12 }}><h1>{c.title}</h1><div className="sub">{c.sub}</div></div></div>
    <div className="chips wrap fc-tabs">
      {['new', 'history'].map(id => <button key={id} type="button" className={'chip nocap' + (tab === id ? ' on' : '')} aria-pressed={tab === id} onClick={() => setTab(id)}>
        {id === 'new' ? c.tabNew : c.tabHistory}</button>)}
    </div>
    {/* Kept in place while the history is open, so a finished analysis is still there on the way back. */}
    <div hidden={tab !== 'new'}><Analyser c={c} exercise={exercise} setExercise={setExercise} /></div>
    {tab === 'history' && <History c={c} exercise={exercise} setExercise={setExercise} />}
    <div className="small dim tools-foot">{c.footer}</div>
  </div>
}

function ExercisePicker({ c, exercise, setExercise, disabled }) {
  const id = useId()
  return <section className="card tools-card" aria-labelledby={id}>
    <h2 id={id} className="tools-h"><Icon name="dumbbell" />{c.pick}</h2>
    <div className="chips wrap fc-pick">
      {EXERCISE_IDS.map(x => <button key={x} type="button" disabled={disabled} className={'chip nocap' + (x === exercise ? ' on' : '')} aria-pressed={x === exercise} onClick={() => setExercise(x)}>{c.names[x]}</button>)}
    </div>
  </section>
}

// ------------------------------------------------------------------------------- new analysis
function Analyser({ c, exercise, setExercise }) {
  const stored = useStore(s => Number(s.S.heightCm) || 0)
  const update = useStore(s => s.update)
  const [height, setHeight] = useState(stored ? String(stored) : '')
  const [file, setFile] = useState(null)
  const [progress, setProgress] = useState(null)
  const [error, setError] = useState(null)
  const [outcome, setOutcome] = useState(null)
  const [over, setOver] = useState(false)
  const running = useRef(null)
  const heightId = useId()
  const result = useRef(null)

  const alive = useRef(false)
  useEffect(() => {
    alive.current = true
    return () => { alive.current = false; running.current?.abort(); closePose() }
  }, [])
  useEffect(() => {
    if (!outcome) return
    result.current?.scrollIntoView?.({ block: 'start' })
    return () => URL.revokeObjectURL(outcome.video)
  }, [outcome])

  const h = Number(height.replace(',', '.'))
  const heightOk = height.trim() === '' || validHeight(h)
  const keepHeight = () => { if (validHeight(h) && h !== stored) update(s => { s.heightCm = h }) }

  const pickFile = f => {
    if (!f) return
    setOutcome(null)
    if (f.type && !f.type.startsWith('video/')) { setFile(null); setError('notVideo'); return }
    setError(null); setFile(f)
  }
  // Another exercise reads the same video differently: the old numbers no longer apply.
  const change = id => { setExercise(id); setOutcome(null); setError(null) }

  const run = async () => {
    if (!file || running.current) return
    keepHeight(); setError(null); setOutcome(null)
    const ctl = running.current = new AbortController()
    try {
      const shown = { step: '', share: -1 }
      const frames = await readPoses(file, {
        signal: ctl.signal,
        onProgress: p => { if (p.step !== shown.step || pct(p.share) !== shown.share) { shown.step = p.step; shown.share = pct(p.share); setProgress(p) } },
      })
      ctl.signal.throwIfAborted()
      const r = analyse(frames, exercise, validHeight(h) ? h : null)
      setOutcome({ result: r, video: URL.createObjectURL(file), saved: r.ok ? saveCheck(r) : null })
    } catch (e) {
      if (!ctl.signal.aborted) setError(e instanceof PoseError ? e.code : 'start')
    } finally {
      running.current = null
      if (alive.current) setProgress(null); else closePose()
    }
  }
  const drop = e => { e.preventDefault(); setOver(false); if (!progress) pickFile(e.dataTransfer.files[0]) }
  const busy = !!progress

  return <>
    <ExercisePicker c={c} exercise={exercise} setExercise={change} disabled={busy} />
    <section className="card tools-card" aria-label={c.film}>
      <h2 className="tools-h"><Icon name="camera" />{c.film}</h2>
      <p className="fc-view" aria-live="polite">{c.views[EXERCISES[exercise].view]}</p>
      <ul className="fc-list">{c.guide.map(g => <li key={g}>{g}</li>)}</ul>
    </section>
    <section className="card tools-card">
      <label className="fc-height" htmlFor={heightId}><span>{c.height}</span>
        <input id={heightId} inputMode="decimal" value={height} disabled={busy} placeholder="175" aria-invalid={!heightOk} aria-describedby={heightId + 'h'}
          onChange={e => setHeight(e.target.value)} onBlur={keepHeight} /></label>
      <div id={heightId + 'h'} className={'small ' + (heightOk ? 'dim' : 'fc-bad')}>{heightOk ? c.heightHint : c.heightBad}</div>
      <label className={'fc-drop' + (over ? ' over' : '') + (busy ? ' off' : '')} onDragOver={e => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={drop}>
        <input type="file" accept="video/*" disabled={busy} onChange={e => { pickFile(e.target.files?.[0]); e.target.value = '' }} />
        <Icon name="camera" />
        <b>{file ? file.name : c.drop}</b>
        <span className="small dim">{file ? c.change : c.dropHint}</span>
      </label>
      {!busy && <button type="button" className="btn primary" disabled={!file || !heightOk} onClick={run}><span>{c.analyse}</span></button>}
      {progress && <div className="fc-prog">
        <div className="fc-prog-l"><span>{c.steps[progress.step]}</span>{progress.step !== 'start' && <b>{pct(progress.share)}%</b>}</div>
        <progress max={1} value={progress.step === 'start' ? undefined : progress.share} aria-label={c.steps[progress.step]} />
        <button type="button" className="btn ghost" onClick={() => running.current?.abort()}><span>{c.cancel}</span></button>
      </div>}
      {error && <p className="fc-note bad" role="alert"><Icon name="warning" /><span>{error === 'notVideo' ? c.notVideo : c.errors[error]}</span></p>}
      <p className="small dim fc-private"><Icon name="lock" /><span>{c.private} {c.firstUse(String(Math.round(POSE_BYTES / 1e6)))}</span></p>
    </section>
    {outcome && <div ref={result} className="fc-result"><Result c={c} {...outcome} /></div>}
  </>
}

// ------------------------------------------------------------------------------- result
function Result({ c, result, video, saved }) {
  const [now, setNow] = useState(0)
  const player = useRef(null)
  const a = result.ok ? result : result.analysis ?? null
  const seek = t => { const v = player.current; if (v) { v.pause(); v.currentTime = t } setNow(t) }
  const why = result.ok ? null : result.reason === 'hidden' ? c.hidden(Math.floor(result.seen * 100)) : result.reason === 'still' ? c.still(Math.round(result.range)) : c.noReps
  return <>
    {why && <section className="card tools-card"><p className="fc-note bad" role="alert"><Icon name="warning" /><span>{why}</span></p></section>}
    {result.ok && <section className="card tools-card" aria-label={c.average}>
      <div className="fc-score"><b>{result.average ?? '–'}</b><span>{c.average}<br /><span className="dim">{c.outOf}</span></span></div>
      <p className="fc-count" role="status">{c.counted(result.reps.length)}{result.misses.length ? ', ' + c.notCounted(result.misses.length) : ''}</p>
      <h2 className="tools-sub">{c.mainFix}</h2>
      <p className="fc-fix">{result.average == null ? c.noScore : result.mainLoss ? c.advice[result.mainLoss] : c.clean}</p>
      <p className="small dim">{saved ? c.saved : c.notSaved}</p>
    </section>}
    {a && a.warnings.length > 0 && <section className="card tools-card">{a.warnings.map(w => <p key={w} className="fc-note"><Icon name="warning" /><span>{c.warnings[w]}</span></p>)}</section>}
    {a && <Replay c={c} a={a} src={video} player={player} now={now} setNow={setNow} seek={seek} />}
    {a && <Curve c={c} a={a} now={now} seek={seek} />}
    {a && a.misses.length > 0 && <section className="card tools-card">
      <h2 className="tools-h"><Icon name="info" />{c.misses}</h2>
      <ul className="fc-misses">{a.misses.map(m => <li key={m.start}><button type="button" onClick={() => seek(a.t[m.start] ?? 0)}><b>{clock(a.t[m.start] ?? 0)}</b><span>{c.miss[m.reason](pct(m.peak), pct(m.low))}</span></button></li>)}</ul>
    </section>}
    {result.ok && <RepTable c={c} a={result} />}
    {result.ok && <section className="card tools-card">
      <h2 className="tools-h"><Icon name="checkCircle" />{c.trust}</h2>
      <ol className="fc-list">{c.checks.map(x => <li key={x}>{x}</li>)}</ol>
    </section>}
  </>
}

const L = j => JOINTS[j][0], R = j => JOINTS[j][1]
const BONES = [
  [L('shoulder'), R('shoulder')], [L('hip'), R('hip')],
  ...[L, R].flatMap(s => [[s('shoulder'), s('elbow')], [s('elbow'), s('wrist')], [s('shoulder'), s('hip')], [s('hip'), s('knee')], [s('knee'), s('ankle')]]),
]
function drawBody(canvas, pts, colour) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  if (!pts) return
  const w = Math.max(canvas.width, canvas.height) / 160
  const sure = p => p && p.v >= LIMITS.minVisibility
  // A dark edge under the colour keeps the lines readable on any background.
  for (const [width, style] of [[w * 2, 'rgba(0,0,0,.6)'], [w, colour]]) {
    ctx.lineWidth = width; ctx.strokeStyle = ctx.fillStyle = style; ctx.lineCap = 'round'
    for (const [i, j] of BONES) {
      const a = pts[i], b = pts[j]
      if (sure(a) && sure(b)) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke() }
    }
    for (const i of new Set(BONES.flat())) { const p = pts[i]; if (sure(p)) { ctx.beginPath(); ctx.arc(p.x, p.y, width, 0, 7); ctx.fill() } }
  }
}

function Replay({ c, a, src, player, now, setNow, seek }) {
  const canvas = useRef(null)
  const [playing, setPlaying] = useState(false)
  const [rate, setRate] = useState(1)
  const last = a.t[a.t.length - 1] ?? 0
  const draw = () => {
    const v = player.current, cv = canvas.current
    if (!v || !cv || !v.videoWidth) return
    if (cv.width !== v.videoWidth || cv.height !== v.videoHeight) { cv.width = v.videoWidth; cv.height = v.videoHeight }
    drawBody(cv, a.points[Math.min(a.points.length - 1, Math.round(v.currentTime * LIMITS.sampleFps))], getComputedStyle(cv).color)
    setNow(Math.min(last, v.currentTime))
  }
  useEffect(() => {
    if (!playing) return
    let id = requestAnimationFrame(function step() { draw(); id = requestAnimationFrame(step) })
    return () => cancelAnimationFrame(id)
  }, [playing, a]) // eslint-disable-line react-hooks/exhaustive-deps
  const toggle = () => { const v = player.current; if (!v) return; if (v.paused) v.play().catch(() => {}); else v.pause() }
  return <section className="card tools-card">
    <h2 className="tools-h"><Icon name="play" />{c.replay}</h2>
    <div className="fc-stage">
      <video ref={player} src={src} muted playsInline preload="auto" onLoadedData={draw} onSeeked={draw} onClick={toggle}
        onPlay={e => { e.currentTarget.playbackRate = rate; setPlaying(true) }} onPause={() => { setPlaying(false); draw() }} />
      <canvas ref={canvas} aria-hidden="true" />
    </div>
    <div className="fc-ctl">
      <button type="button" className="iconbtn" onClick={toggle} aria-label={playing ? c.pause : c.play}><Icon name={playing ? 'pause' : 'play'} /></button>
      <input type="range" min={0} max={last} step={1 / LIMITS.sampleFps} value={now} aria-label={c.position} aria-valuetext={`${secs(now)} s`} onChange={e => seek(Number(e.target.value))} />
      <span className="fc-time">{secs(now)} s</span>
    </div>
    <div className="chips wrap" role="group" aria-label={c.speed}>
      {[1, 0.5, 0.25].map(r => <button key={r} type="button" className={'chip nocap' + (r === rate ? ' on' : '')} aria-pressed={r === rate}
        onClick={() => { setRate(r); if (player.current) player.current.playbackRate = r }}>{new Intl.NumberFormat(getLang()).format(r)}×</button>)}
    </div>
  </section>
}

const W = 340, H = 170, TOP = 24, BOTTOM = 18, SIDE = 8
function Curve({ c, a, now, seek }) {
  const last = a.t[a.t.length - 1] || 1
  const x = t => SIDE + t / last * (W - 2 * SIDE)
  // A little room beyond 0 and 1: the percentiles cut the extremes, so the curve goes past them.
  const y = v => TOP + (1.12 - Math.max(-0.12, Math.min(1.12, v))) / 1.24 * (H - TOP - BOTTOM)
  const line = useMemo(() => a.curve.map((v, i) => `${i ? 'L' : 'M'}${x(a.t[i] ?? 0).toFixed(1)} ${y(v).toFixed(1)}`).join(''), [a]) // eslint-disable-line react-hooks/exhaustive-deps
  const T = i => a.t[i] ?? 0
  const at = Math.min(a.curve.length - 1, Math.round(now * LIMITS.sampleFps))
  const [hover, setHover] = useState(null)
  const timeAt = e => {
    const box = e.currentTarget.getBoundingClientRect()
    return Math.max(0, Math.min(last, ((e.clientX - box.left) / box.width * W - SIDE) / (W - 2 * SIDE) * last))
  }
  const shown = hover == null ? at : Math.min(a.curve.length - 1, Math.round(hover * LIMITS.sampleFps))
  const every = last > 30 ? 10 : last > 12 ? 5 : 2
  return <section className="card tools-card">
    <h2 className="tools-h"><Icon name="chartLine" />{c.curve}<span className="fc-read">{secs(T(shown))} s · {pct(a.curve[shown] ?? 0)}%</span></h2>
    <svg className="fc-curve" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={c.curveAlt(a.reps.length, a.misses.length)}
      onPointerMove={e => setHover(timeAt(e))} onPointerLeave={() => setHover(null)} onClick={e => seek(timeAt(e))}>
      {a.reps.map((r, i) => <g key={r.start}>
        <rect className="fc-rep" x={x(T(r.start))} y={TOP - 6} width={x(T(r.end)) - x(T(r.start))} height={H - TOP - BOTTOM + 6} rx="3" />
        <text className="fc-n" x={(x(T(r.start)) + x(T(r.end))) / 2} y={13}>{i + 1}</text>
      </g>)}
      {a.misses.map(m => <g key={m.start}>
        <rect className="fc-miss" x={x(T(m.start))} y={TOP - 6} width={Math.max(2, x(T(m.end)) - x(T(m.start)))} height={H - TOP - BOTTOM + 6} rx="3" />
        <text className="fc-n miss" x={(x(T(m.start)) + x(T(m.end))) / 2} y={13}>✕</text>
      </g>)}
      {[LIMITS.repTop, LIMITS.repBottom].map(v => <line key={v} className="fc-limit" x1={SIDE} x2={W - SIDE} y1={y(v)} y2={y(v)} />)}
      <path className="fc-line" d={line} />
      <line className="fc-now" x1={x(T(shown))} x2={x(T(shown))} y1={TOP - 6} y2={H - BOTTOM} />
      <circle className="fc-dot" cx={x(T(shown))} cy={y(a.curve[shown] ?? 0)} r="4" />
      {Array.from({ length: Math.floor(last / every) + 1 }, (_, i) => i * every).map(s => <text key={s} className="fc-tick" x={x(s)} y={H - 4} textAnchor={s ? 'middle' : 'start'}>{s} s</text>)}
    </svg>
    <p className="small dim">{c.curveHint}</p>
  </section>
}

function RepTable({ c, a }) {
  return <section className="card tools-card">
    <h2 className="tools-h"><Icon name="list" />{c.table}</h2>
    <table className="reptable tools-table fc-table">
      <thead><tr><th scope="col">{c.rep}</th><th scope="col">{c.up}</th><th scope="col">{c.hold}</th><th scope="col">{c.down}</th><th scope="col">{c.score}</th></tr></thead>
      {a.reps.map((r, i) => {
        const lost = lossesOf(r)
        return <tbody key={r.start}>
          <tr><th scope="row">{i + 1}</th><td>{secs(r.up)} s</td><td>{secs(r.pause)} s</td><td>{secs(r.down)} s</td><td><b>{r.score ?? '–'}</b></td></tr>
          <tr className="fc-why"><td colSpan={5}>
            {r.score != null && <div>{lost.length ? lost.map(l => c.lost(c.losses[l.id], Math.round(l.lost))).join(', ') : c.lostNothing}</div>}
            <div className="dim">{c.amplitude(Math.round(r.amplitudeDeg), r.amplitudeCm == null ? null : Math.round(r.amplitudeCm))}</div>
            {r.unmeasured.length > 0 && <div className="dim">{c.notMeasured(r.unmeasured.map(u => c.losses[u]).join(', '))}</div>}
          </td></tr>
        </tbody>
      })}
    </table>
  </section>
}

// ------------------------------------------------------------------------------- history
function History({ c, exercise, setExercise }) {
  const [all, setAll] = useState(() => loadChecks())
  const mine = all.filter(x => x.exercise === exercise)
  const day = ms => { const d = new Date(ms); return fmtDate(isoOf(d), false, true) + ', ' + d.toLocaleTimeString(getLang(), { hour: '2-digit', minute: '2-digit' }) }
  const clear = () => confirmSheet({ title: c.clearAsk, message: c.clearText, confirmText: c.clear, cancelText: c.keep, danger: true, onConfirm: () => { clearChecks(); setAll([]) } })
  const csv = () => { saveCSV(checksCSV(all, id => c.names[id]), `daygym-form-${todayISO()}.csv`).catch(() => { /* share sheet dismissed */ }) }
  return <>
    <ExercisePicker c={c} exercise={exercise} setExercise={setExercise} />
    <section className="card tools-card" aria-label={c.tabHistory}>
      <h2 className="tools-h"><Icon name="history" />{c.names[exercise]}</h2>
      {!mine.length && <p className="dim">{c.historyEmpty}</p>}
      {mine.map(x => <div key={x.id} className="fc-past">
        <div className="fc-past-h"><span><b>{day(x.at)}</b><br /><span className="small dim">{c.reps(x.reps.length)}{x.missed ? ', ' + c.notCounted(x.missed) : ''}</span></span><b className="tools-big">{x.average ?? '–'}</b></div>
        <table className="reptable tools-table">
          <thead><tr><th scope="col">{c.rep}</th><th scope="col">{c.up}</th><th scope="col">{c.hold}</th><th scope="col">{c.down}</th><th scope="col">{c.score}</th></tr></thead>
          <tbody>{x.reps.map((r, i) => <tr key={i}><th scope="row">{i + 1}</th><td>{secs(r.up)} s</td><td>{secs(r.pause)} s</td><td>{secs(r.down)} s</td><td>{r.score ?? '–'}</td></tr>)}</tbody>
        </table>
      </div>)}
      <p className="small dim">{c.historyNote}</p>
      {all.length > 0 && <div className="fc-acts">
        <button type="button" className="btn tinted" onClick={csv}><Icon name="download" /><span>{c.csv}</span></button>
        <button type="button" className="btn danger" onClick={clear}><Icon name="trash" /><span>{c.clear}</span></button>
      </div>}
    </section>
  </>
}
