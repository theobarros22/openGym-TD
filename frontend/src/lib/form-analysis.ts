// The form check (views/FormCheck.jsx): from the body points MediaPipe finds in each video frame
// to counted reps, phase times and a score. Pure and framework-free; lib/pose-video.ts supplies
// the frames, and form-analysis.test.js runs invented sets with known times through all of it.

// ------------------------------------------------------------------------------- thresholds
// Every number that decides something is here. They are starting points picked by hand, not
// measured truth: change one, run the test, watch a real video.
export const LIMITS = {
  sampleFps: 30,          // frames read per second of video
  minVisibility: 0.5,     // a point the model is less sure of than this counts as hidden
  minSeen: 0.8,           // the working joints must be seen in this share of the video, or no score
  minRepSeen: 0.7,        // and in this share of a single rep, or that rep gets no score
  smoothFrames: 5,        // moving average over the points
  minAngleRange: 35,      // degrees; a video that moves less than this holds no rep
  lowPct: 5, highPct: 95, // the percentiles that become 0 and 1 of the curve
  repTop: 0.7,            // a rep counts once the curve passes this…
  repBottom: 0.3,         // …and then comes back under this
  missPeak: 0.4,          // a movement that gets this far without counting is shown as left out
  missDip: 0.15,          // turning round above repBottom by at least this much is shown too
  phaseEndSpeed: 0.1,     // a phase ends where the speed falls under this share of its peak
  jumpTorso: 0.5,         // a hip or shoulder moving this many torso lengths in one frame "jumped"
  maxJumps: 0.01,         // more jumps than this share of the frames: warn about the tracking
  heightShare: 0.78,      // torso + thigh + shin as a share of body height

  points: { amplitude: 30, descent: 30, posture: 40 },
  amplitude: { full: 0.95, zero: 0.6 }, // of the largest rep of the set
  descent: { full: 1.5, zero: 0.5 },    // seconds
}

// The stricter descent, for the biceps curl only (3 s instead of 1.5 s for full points).
export const DESCENT_FULL_S: Partial<Record<ExerciseId, number>> = { curl: 3 }

// Posture, 40 points per exercise split over the checks below. At `full` or better a check gives all
// its points, at `zero` or worse none, in between in proportion. Degrees, or torso lengths (tl).
const POSTURE: Record<ExerciseId, readonly Check[]> = {
  // Leaning is part of a squat and a deadlift, so it is only compared with the other reps.
  squat: [{ id: 'leanVsSet', max: 40, full: 5, zero: 20 }],
  deadlift: [{ id: 'leanVsSet', max: 40, full: 5, zero: 20 }],
  // Proposed: forearm upright at the bottom (hand over elbow), and hips that stay on the bench.
  bench: [{ id: 'forearm', max: 20, full: 10, zero: 35 }, { id: 'hipLift', max: 20, full: 0.06, zero: 0.2 }],
  // Proposed: no leaning back to push, and hands that finish over the shoulders.
  press: [{ id: 'torsoSwing', max: 20, full: 8, zero: 25 }, { id: 'lockout', max: 20, full: 0.15, zero: 0.45 }],
  // Proposed: shoulder, hip and knee in one line, and that line does not change during the rep.
  pushup: [{ id: 'bodyLine', max: 20, full: 12, zero: 35 }, { id: 'bodyLineChange', max: 20, full: 8, zero: 25 }],
  curl: [{ id: 'torsoSwing', max: 20, full: 8, zero: 25 }, { id: 'elbowDrift', max: 20, full: 0.12, zero: 0.35 }],
  row: [{ id: 'torsoSwing', max: 40, full: 10, zero: 30 }],
  pullup: [{ id: 'bodySway', max: 20, full: 0.1, zero: 0.4 }, { id: 'sides', max: 20, full: 12, zero: 35 }],
  lateral: [{ id: 'torsoSwing', max: 14, full: 5, zero: 18 }, { id: 'sides', max: 13, full: 12, zero: 35 }, { id: 'elbowBend', max: 13, full: 30, zero: 70 }],
}

// ------------------------------------------------------------------------------- exercises
export type ExerciseId = 'squat' | 'deadlift' | 'bench' | 'press' | 'pushup' | 'curl' | 'row' | 'pullup' | 'lateral'
export type CheckId = 'leanVsSet' | 'forearm' | 'hipLift' | 'torsoSwing' | 'lockout' | 'bodyLine' | 'bodyLineChange' | 'elbowDrift' | 'bodySway' | 'sides' | 'elbowBend'
interface Check { id: CheckId; max: number; full: number; zero: number }

type Joint = 'shoulder' | 'elbow' | 'wrist' | 'hip' | 'knee' | 'ankle'
interface Exercise {
  view: 'side' | 'back' | 'front'
  /** The main angle, at the middle joint. */
  angle: readonly [Joint, Joint, Joint]
  /** Where the angle sits before the first rep: open (straight) or closed. */
  startsOpen: boolean
  /** Which way the first phase of a rep goes. */
  first: 'down' | 'up'
  /** The joint whose path gives the approximate centimetres. */
  travel: Joint
}
const ELBOW = ['shoulder', 'elbow', 'wrist'] as const
export const EXERCISES: Record<ExerciseId, Exercise> = {
  squat: { view: 'side', angle: ['hip', 'knee', 'ankle'], startsOpen: true, first: 'down', travel: 'hip' },
  deadlift: { view: 'side', angle: ['shoulder', 'hip', 'knee'], startsOpen: false, first: 'up', travel: 'shoulder' },
  bench: { view: 'side', angle: ELBOW, startsOpen: true, first: 'down', travel: 'wrist' },
  press: { view: 'side', angle: ELBOW, startsOpen: false, first: 'up', travel: 'wrist' },
  pushup: { view: 'side', angle: ELBOW, startsOpen: true, first: 'down', travel: 'shoulder' },
  curl: { view: 'side', angle: ELBOW, startsOpen: true, first: 'up', travel: 'wrist' },
  row: { view: 'side', angle: ELBOW, startsOpen: true, first: 'up', travel: 'wrist' },
  pullup: { view: 'back', angle: ELBOW, startsOpen: true, first: 'up', travel: 'shoulder' },
  lateral: { view: 'front', angle: ['hip', 'shoulder', 'elbow'], startsOpen: false, first: 'up', travel: 'wrist' },
}
export const EXERCISE_IDS = Object.keys(EXERCISES) as ExerciseId[]
export const isExerciseId = (v: unknown): v is ExerciseId => typeof v === 'string' && Object.hasOwn(EXERCISES, v)

// MediaPipe's 33 points: [left, right] of each joint.
export const JOINTS: Record<Joint, readonly [number, number]> = {
  shoulder: [11, 12], elbow: [13, 14], wrist: [15, 16], hip: [23, 24], knee: [25, 26], ankle: [27, 28],
}

// ------------------------------------------------------------------------------- types
/** A body point in video pixels, with how sure the model is that it is visible (0 to 1). */
export interface Point { x: number; y: number; v: number }
/** One frame: its time in seconds and the 33 points, or null when nobody was found. */
export interface Frame { t: number; pts: readonly Point[] | null }

export interface CheckResult { id: CheckId; got: number; max: number }
export interface Rep {
  /** Frame indexes: first phase from `start` to `topStart`, second from `topEnd` to `end`. */
  start: number; topStart: number; topEnd: number; end: number
  up: number; pause: number; down: number
  amplitudeDeg: number
  amplitudeCm: number | null
  /** 0 to 100, or null when the joints were hidden for too much of the rep. */
  score: number | null
  amplitude: number
  descent: number
  posture: CheckResult[]
  /** Posture checks that could not be measured; the score is then out of the rest. */
  unmeasured: CheckId[]
}
export type MissReason = 'short' | 'noReturn' | 'cutStart' | 'cutEnd'
/** A movement that was not counted, with how far the curve got (0 to 1) and why. */
export interface Miss { start: number; end: number; peak: number; low: number; reason: MissReason }
export type LossId = 'amplitude' | 'descent' | CheckId
export type Warning = 'jumps' | 'noScale' | 'noHeight' | 'unmeasured' | 'hiddenRep'

export interface Analysis {
  ok: true
  exercise: ExerciseId
  t: number[]
  curve: number[]
  /** The smoothed points the numbers come from, for the overlay. */
  points: (Point[] | null)[]
  seen: number
  reps: Rep[]
  misses: Miss[]
  average: number | null
  /** What cost the most points over the set, or null when nothing did. */
  mainLoss: LossId | null
  warnings: Warning[]
}
export interface Failure { ok: false; reason: 'hidden' | 'still' | 'noReps'; seen: number; range: number; analysis?: Analysis }

// ------------------------------------------------------------------------------- small maths
const at = <T,>(a: readonly T[], i: number): T => a[Math.max(0, Math.min(a.length - 1, i))] as T
const mean = (a: readonly number[]) => a.reduce((s, x) => s + x, 0) / a.length
export function percentile(values: readonly number[], pct: number): number {
  const s = [...values].sort((a, b) => a - b)
  const i = (s.length - 1) * pct / 100
  const lo = at(s, Math.floor(i))
  return lo + (at(s, Math.ceil(i)) - lo) * (i - Math.floor(i))
}
const median = (a: readonly number[]) => percentile(a, 50)
// Range without the outermost 5%, so one shaky frame does not decide a posture check.
const spread = (a: readonly number[]) => percentile(a, 95) - percentile(a, 5)
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

/** The angle at b, in degrees (0 to 180). */
export function angleAt(a: Point, b: Point, c: Point): number {
  const d = Math.abs(Math.atan2(a.y - b.y, a.x - b.x) - Math.atan2(c.y - b.y, c.x - b.x)) * 180 / Math.PI
  return d > 180 ? 360 - d : d
}
/** How far a→b is from vertical, in degrees, signed by the way it leans. */
const lean = (a: Point, b: Point) => Math.atan2(b.x - a.x, a.y - b.y) * 180 / Math.PI

/** Points for a value: all of `max` at `full`, none at `zero`, in proportion between. */
export function grade(value: number, { full, zero, max }: { full: number; zero: number; max: number }): number {
  const share = (value - zero) / (full - zero)
  return max * Math.max(0, Math.min(1, share))
}

// ------------------------------------------------------------------------------- points
// Holes are bridged in a straight line, then each point is averaged over smoothFrames. The
// visibility is kept as the model gave it, so a bridged stretch still counts as hidden.
function smoothPoints(frames: readonly Frame[]): (Point[] | null)[] {
  const n = frames.length
  const found = frames.flatMap((f, i) => (f.pts ? [i] : []))
  if (!found.length) return frames.map(() => null)
  let k = 0
  const filled = frames.map((f, i): readonly Point[] => {
    if (f.pts) return f.pts
    while (k < found.length - 1 && at(found, k + 1) <= i) k++
    const a = at(found, k), b = at(found, a > i ? k : k + 1)
    const A = at(frames, a).pts as readonly Point[], B = at(frames, b).pts as readonly Point[]
    const w = b > a ? Math.max(0, Math.min(1, (i - a) / (b - a))) : 0
    return A.map((p, j) => ({ x: p.x + (at(B, j).x - p.x) * w, y: p.y + (at(B, j).y - p.y) * w, v: 0 }))
  })
  const half = (LIMITS.smoothFrames - 1) / 2
  return filled.map((pts, i) => pts.map((p, j) => {
    // A shorter window at the ends, kept symmetric so it never drags the curve sideways.
    const h = Math.min(half, i, n - 1 - i)
    let x = 0, y = 0
    for (let d = -h; d <= h; d++) { const q = at(at(filled, i + d), j); x += q.x; y += q.y }
    return { x: x / (2 * h + 1), y: y / (2 * h + 1), v: p.v }
  }))
}

type Side = 0 | 1
const joint = (pts: readonly Point[], j: Joint, s: Side): Point => at(pts, JOINTS[j][s])
const middle = (pts: readonly Point[], j: Joint): Point => {
  const a = joint(pts, j, 0), b = joint(pts, j, 1)
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, v: Math.min(a.v, b.v) }
}
const CHECK_JOINTS: Record<CheckId, readonly Joint[]> = {
  leanVsSet: ['shoulder', 'hip'], torsoSwing: ['shoulder', 'hip'], bodySway: ['shoulder', 'hip'],
  forearm: ['elbow', 'wrist'], hipLift: ['shoulder', 'hip'], lockout: ['shoulder', 'hip', 'wrist'],
  bodyLine: ['shoulder', 'hip', 'knee'], bodyLineChange: ['shoulder', 'hip', 'knee'],
  elbowDrift: ['shoulder', 'elbow', 'hip'], sides: ['shoulder', 'elbow'], elbowBend: ELBOW,
}

// ------------------------------------------------------------------------------- reps
interface Found { start: number; topStart: number; topEnd: number; end: number }

/** Reps and left-out movements of a normalised curve (0 = starting position, 1 = far end). */
export function findReps(curve: readonly number[], t: readonly number[]): { reps: Found[]; misses: Miss[] } {
  const { repTop, repBottom, missPeak, missDip, phaseEndSpeed } = LIMITS
  const n = curve.length
  const c = (i: number) => at(curve, i)
  // Speed over four frames: one frame of shake must not end a phase.
  const speed = curve.map((_, i) => {
    const a = Math.max(0, i - 2), b = Math.min(n - 1, i + 2)
    return (c(b) - c(a)) / Math.max(1e-6, at(t, b) - at(t, a))
  })
  const reps: Found[] = []
  const misses: Miss[] = []
  let i = 0
  while (i < n) {
    if (c(i) < repBottom) { i++; continue }
    const from = i
    while (i < n && c(i) >= repBottom) i++
    const to = i - 1
    const part = curve.slice(from, to + 1)
    const peak = Math.max(...part)
    if (peak < missPeak) continue
    const miss = (reason: MissReason, start = from, end = to, low = 0) => misses.push({ start, end, peak, low, reason })
    if (from === 0) { miss('cutStart'); continue }
    if (peak < repTop) { miss('short'); continue }
    if (to === n - 1) { miss('cutEnd'); continue }

    // First and last time over the top line; between the two crossings a phase never ends early
    // (a sticking point slows down in the middle of a lift without finishing it).
    const over = from + part.findIndex(v => v >= repTop)
    let back = to
    while (c(back) < repTop) back--
    let rise = 0, fall = 0
    for (let k = from; k <= over; k++) rise = Math.max(rise, speed[k] as number)
    for (let k = back; k <= to; k++) fall = Math.max(fall, -(speed[k] as number))
    let start = from, topStart = over, topEnd = back, end = to
    while (start > 0 && (speed[start] as number) > rise * phaseEndSpeed) start--
    while (topStart < back && (speed[topStart] as number) > rise * phaseEndSpeed) topStart++
    while (topEnd > topStart && -(speed[topEnd] as number) > fall * phaseEndSpeed) topEnd--
    while (end < n - 1 && -(speed[end] as number) > fall * phaseEndSpeed) end++
    reps.push({ start, topStart, topEnd, end })

    // Turned round before the starting position and went again: one rep counted, one left out.
    let lowAt = -1
    for (let k = over; k < back; k++) if (c(k) < repTop - missDip && (lowAt < 0 || c(k) < c(lowAt))) lowAt = k
    if (lowAt >= 0) miss('noReturn', lowAt, to, c(lowAt))
  }
  return { reps, misses }
}

// ------------------------------------------------------------------------------- the analysis
export function analyse(frames: readonly Frame[], exercise: ExerciseId, heightCm: number | null = null): Analysis | Failure {
  const ex = EXERCISES[exercise]
  const both = ex.view !== 'side'
  const n = frames.length
  const vis = (i: number, j: Joint, s: Side) => { const p = at(frames, i).pts; return p ? joint(p, j, s).v : 0 }

  // Side view: the side the model sees best, for the whole video.
  const sideScore = (s: Side) => mean(frames.map((_, i) => mean([...ex.angle, 'hip' as const, 'shoulder' as const].map(j => vis(i, j, s)))))
  const side: Side = n && sideScore(1) > sideScore(0) ? 1 : 0
  const sides: Side[] = both ? [0, 1] : [side]
  const sees = (i: number, joints: readonly Joint[]) => joints.every(j => sides.every(s => vis(i, j, s) >= LIMITS.minVisibility))
  const seenShare = (a: number, b: number, joints: readonly Joint[]) => {
    let k = 0
    for (let i = a; i <= b; i++) if (sees(i, joints)) k++
    return k / Math.max(1, b - a + 1)
  }

  const seen = n ? seenShare(0, n - 1, ex.angle) : 0
  if (seen < LIMITS.minSeen) return { ok: false, reason: 'hidden', seen, range: 0 }

  const points = smoothPoints(frames)
  const P = points as Point[][]   // seen ≥ 80%, so every hole was bridged
  const t = frames.map(f => f.t)
  const armAngle = (pts: readonly Point[], [a, b, c]: readonly [Joint, Joint, Joint], s: Side) => angleAt(joint(pts, a, s), joint(pts, b, s), joint(pts, c, s))
  const main = P.map(pts => mean(sides.map(s => armAngle(pts, ex.angle, s))))

  const lo = percentile(main, LIMITS.lowPct), hi = percentile(main, LIMITS.highPct)
  const range = hi - lo
  if (range < LIMITS.minAngleRange) return { ok: false, reason: 'still', seen, range }
  const curve = main.map(a => (ex.startsOpen ? hi - a : a - lo) / range)

  const { reps: found, misses } = findReps(curve, t)

  // Side view works on the seen side; front and back on the middle of both.
  const spot = (pts: readonly Point[], j: Joint) => (both ? middle(pts, j) : joint(pts, j, side))
  const torso = median(P.map(pts => dist(spot(pts, 'shoulder'), spot(pts, 'hip')))) || 1

  // Centimetres need the whole body and a height. Without the legs: angles and times only.
  const legFrames = P.filter((_, i) => sees(i, ['shoulder', 'hip', 'knee', 'ankle']))
  const legsSeen = legFrames.length >= n / 2
  const bodyPx = legsSeen ? median(legFrames.map(pts => dist(spot(pts, 'shoulder'), spot(pts, 'hip'))
    + dist(spot(pts, 'hip'), spot(pts, 'knee')) + dist(spot(pts, 'knee'), spot(pts, 'ankle')))) : 0
  const cmPerPx = heightCm && heightCm > 0 && bodyPx > 0 ? heightCm * LIMITS.heightShare / bodyPx : null

  const torsoLean = (pts: readonly Point[]) => lean(spot(pts, 'hip'), spot(pts, 'shoulder'))
  const mostLean = (r: Found) => Math.max(...P.slice(r.start, r.end + 1).map(p => Math.abs(torsoLean(p))))
  const setLean = found.length > 1 ? median(found.map(mostLean)) : null

  const measure = (id: CheckId, r: Found): number | null => {
    const part = P.slice(r.start, r.end + 1)
    const top = P.slice(r.topStart, r.topEnd + 1)
    if (seenShare(r.start, r.end, CHECK_JOINTS[id]) < LIMITS.minRepSeen) return null
    const line = (p: readonly Point[]) => angleAt(spot(p, 'shoulder'), spot(p, 'hip'), spot(p, 'knee'))
    switch (id) {
      case 'leanVsSet': return setLean == null ? null : Math.abs(mostLean(r) - setLean)
      case 'torsoSwing': return spread(part.map(torsoLean))
      // The hand side of the forearm: up from the elbow is 0°.
      case 'forearm': return Math.abs(median(top.map(p => lean(spot(p, 'elbow'), spot(p, 'wrist')))))
      case 'hipLift': return spread(part.map(p => spot(p, 'hip').y - spot(p, 'shoulder').y)) / torso
      case 'lockout': return Math.abs(median(top.map(p => spot(p, 'wrist').x - spot(p, 'shoulder').x))) / torso
      case 'bodyLine': return 180 - percentile(part.map(line), 5)
      case 'bodyLineChange': return spread(part.map(line))
      case 'elbowDrift': return spread(part.map(p => spot(p, 'elbow').x - spot(p, 'shoulder').x)) / torso
      case 'bodySway': return spread(part.map(p => spot(p, 'hip').x)) / torso
      case 'sides': return percentile(part.map(p => Math.abs(armAngle(p, ex.angle, 0) - armAngle(p, ex.angle, 1))), 90)
      // Bent at all, or bending on the way, whichever is worse.
      case 'elbowBend': {
        const e = part.map(p => mean([armAngle(p, ELBOW, 0), armAngle(p, ELBOW, 1)]))
        return Math.max(180 - percentile(e, 5), 2 * spread(e))
      }
    }
  }

  const amplitudes = found.map(r => {
    const part = main.slice(r.start, r.end + 1)
    return Math.max(...part) - Math.min(...part)
  })
  const largest = Math.max(...amplitudes)
  const descentFull = DESCENT_FULL_S[exercise] ?? LIMITS.descent.full
  const { points: worth } = LIMITS

  const reps = found.map((r, k): Rep => {
    const secs = (a: number, b: number) => at(t, b) - at(t, a)
    const one = secs(r.start, r.topStart), two = secs(r.topEnd, r.end)
    const [down, up] = ex.first === 'down' ? [one, two] : [two, one]
    const amplitude = grade(at(amplitudes, k) / largest, { ...LIMITS.amplitude, max: worth.amplitude })
    const descent = grade(down, { full: descentFull, zero: LIMITS.descent.zero, max: worth.descent })
    const posture: CheckResult[] = [], unmeasured: CheckId[] = []
    for (const check of POSTURE[exercise]) {
      const v = measure(check.id, r)
      if (v == null) unmeasured.push(check.id)
      else posture.push({ id: check.id, got: grade(v, check), max: check.max })
    }
    const got = amplitude + descent + posture.reduce((s, p) => s + p.got, 0)
    const of = worth.amplitude + worth.descent + posture.reduce((s, p) => s + p.max, 0)
    const path = P.slice(r.start, r.end + 1).map(p => spot(p, ex.travel))
    const a = at(path, 0)
    return {
      ...r, up, down, pause: Math.max(0, secs(r.topStart, r.topEnd)),
      amplitudeDeg: at(amplitudes, k),
      amplitudeCm: cmPerPx ? Math.max(...path.map(p => dist(a, p))) * cmPerPx : null,
      score: seenShare(r.start, r.end, ex.angle) >= LIMITS.minRepSeen ? Math.round(got / of * 100) : null,
      amplitude, descent, posture, unmeasured,
    }
  })

  let jumps = 0
  for (let i = 1; i < n; i++) {
    const a = at(frames, i - 1).pts, b = at(frames, i).pts
    if (a && b && (['shoulder', 'hip'] as const).some(j => dist(spot(a, j), spot(b, j)) > LIMITS.jumpTorso * torso)) jumps++
  }
  const warnings: Warning[] = []
  if (jumps / n > LIMITS.maxJumps) warnings.push('jumps')
  if (!legsSeen) warnings.push('noScale')
  else if (!cmPerPx) warnings.push('noHeight')
  if (reps.some(r => r.score != null && r.unmeasured.length)) warnings.push('unmeasured')
  if (reps.some(r => r.score == null)) warnings.push('hiddenRep')

  const scored = reps.filter(r => r.score != null)
  const analysis: Analysis = {
    ok: true, exercise, t, curve, points, seen, reps, misses, warnings,
    average: scored.length ? Math.round(mean(scored.map(r => r.score as number))) : null,
    mainLoss: worstLoss(scored),
  }
  return reps.length ? analysis : { ok: false, reason: 'noReps', seen, range, analysis }
}

/** Where a rep lost points, most first; under two points is not worth a word. */
export function lossesOf(r: Rep): { id: LossId; lost: number }[] {
  const all: { id: LossId; lost: number }[] = [
    { id: 'amplitude', lost: LIMITS.points.amplitude - r.amplitude },
    { id: 'descent', lost: LIMITS.points.descent - r.descent },
    ...r.posture.map(p => ({ id: p.id, lost: p.max - p.got })),
  ]
  return all.filter(x => x.lost >= 2).sort((a, b) => b.lost - a.lost)
}

function worstLoss(reps: readonly Rep[]): LossId | null {
  const sum = new Map<LossId, number>()
  for (const r of reps) for (const l of lossesOf(r)) sum.set(l.id, (sum.get(l.id) || 0) + l.lost)
  const [first] = [...sum].sort((a, b) => b[1] - a[1])
  return first && first[1] / reps.length >= 2 ? first[0] : null
}
