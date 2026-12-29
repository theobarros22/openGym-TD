// Invented sets for the form check's tests: a stick figure that moves with known times, as the 33
// points MediaPipe would give. Test material only, nothing in the app imports it.
import { EXERCISES, JOINTS } from './form-analysis.ts'

const rad = d => d * Math.PI / 180
// From a point, `len` along `deg`: 0° is up, 90° is towards +x.
const go = (p, deg, len) => ({ x: p.x + Math.sin(rad(deg)) * len, y: p.y - Math.cos(rad(deg)) * len })
export const LEN = { torso: 150, thigh: 130, shin: 120, upper: 90, fore: 80 }

// Joint positions at `c` (0 = starting position, 1 = far end of the rep).
const POSES = {
  squat(c, o) {
    const ankle = { x: 300, y: 600 }, knee = go(ankle, 25 * c, LEN.shin), hip = go(knee, 25 * c - 100 * c, LEN.thigh)
    const shoulder = go(hip, (o.lean ?? 35) * c, LEN.torso), elbow = go(shoulder, 200, LEN.upper)
    return { ankle, knee, hip, shoulder, elbow, wrist: go(elbow, 20, LEN.fore) }
  },
  deadlift(c, o) {
    const k = 1 - c
    const ankle = { x: 300, y: 600 }, knee = go(ankle, 10 * k, LEN.shin), hip = go(knee, -30 * k, LEN.thigh)
    const shoulder = go(hip, (o.lean ?? 65) * k, LEN.torso), elbow = go(shoulder, 180, LEN.upper)
    return { ankle, knee, hip, shoulder, elbow, wrist: go(elbow, 180, LEN.fore) }
  },
  bench(c, o) {
    const shoulder = { x: 300, y: 400 }, hip = go(shoulder, 90 - (o.hipLift || 0) * c, LEN.torso)
    const knee = go(hip, 80, LEN.thigh), ankle = go(knee, 180, LEN.shin)
    const elbow = go(shoulder, 95 * c, LEN.upper)
    return { ankle, knee, hip, shoulder, elbow, wrist: go(elbow, (o.forearm || 0) * c, LEN.fore) }
  },
  press(c, o) {
    const ankle = { x: 300, y: 600 }, knee = go(ankle, 0, LEN.shin), hip = go(knee, 0, LEN.thigh)
    const shoulder = go(hip, -(o.swing || 0) * c, LEN.torso), elbow = go(shoulder, 150 * (1 - c), LEN.upper)
    return { ankle, knee, hip, shoulder, elbow, wrist: go(elbow, 0, LEN.fore) }
  },
  pushup(c, o) {
    const wrist = { x: 300, y: 600 }, elbow = go(wrist, -20 * c, LEN.fore), shoulder = go(elbow, 70 * c, LEN.upper)
    const hip = go(shoulder, 105 + (o.sag || 0) * c, LEN.torso), knee = go(hip, 105 - (o.sag || 0) * c, LEN.thigh)
    return { wrist, elbow, shoulder, hip, knee, ankle: go(knee, 105, LEN.shin) }
  },
  curl(c, o) {
    const ankle = { x: 300, y: 600 }, knee = go(ankle, 0, LEN.shin), hip = go(knee, 0, LEN.thigh)
    const shoulder = go(hip, -(o.swing || 0) * c, LEN.torso), upper = 180 - (o.elbow || 0) * c, elbow = go(shoulder, upper, LEN.upper)
    return { ankle, knee, hip, shoulder, elbow, wrist: go(elbow, upper - 8 - 125 * c, LEN.fore) }
  },
  row(c, o) {
    const ankle = { x: 300, y: 600 }, knee = go(ankle, 10, LEN.shin), hip = go(knee, -25, LEN.thigh)
    const shoulder = go(hip, 60 - (o.swing || 0) * c, LEN.torso), elbow = go(shoulder, 180 + 70 * c, LEN.upper)
    return { ankle, knee, hip, shoulder, elbow, wrist: go(elbow, 175 - 25 * c, LEN.fore) }
  },
}
// Both arms, seen from behind or from the front; `lag` leaves one arm behind.
const FRONT = {
  pullup(c, o) {
    const hang = 200
    return s => {
      const sign = s ? 1 : -1, k = c * (s && o.lag ? 1 - o.lag : 1)
      const wrist = { x: 300 + sign * 90, y: hang }, elbow = go(wrist, 180 + sign * -15 * k, LEN.fore)
      const shoulder = go(elbow, 180 + sign * 115 * k, LEN.upper)
      const mid = { x: 300 + (o.sway || 0) * c, y: shoulder.y }
      const hip = { x: mid.x + sign * 25, y: mid.y + LEN.torso }, knee = go(hip, 180, LEN.thigh)
      return { wrist, elbow, shoulder, hip, knee, ankle: go(knee, 180, LEN.shin) }
    }
  },
  lateral(c, o) {
    return s => {
      const sign = s ? 1 : -1, k = c * (s && o.lag ? 1 - o.lag : 1)
      const hip = { x: 300 + sign * 25, y: 350 }, shoulder = { x: 300 + sign * 40 + (o.sway || 0) * c, y: 350 - LEN.torso }
      const raise = 180 - sign * (8 + 80 * k), elbow = go(shoulder, raise, LEN.upper), knee = go(hip, 180, LEN.thigh)
      return { hip, shoulder, elbow, wrist: go(elbow, raise - sign * ((o.bend || 5) * c), LEN.fore), knee, ankle: go(knee, 180, LEN.shin) }
    }
  },
}

const ease = x => (1 - Math.cos(Math.PI * Math.max(0, Math.min(1, x)))) / 2

/**
 * A set as frames. `reps`: [{ first, pause, second, rest, peak, low }] in seconds; `peak` is how far
 * the rep goes and `low` where it comes back to (both 0 to 1). `still` is the second before and after.
 */
export function makeSet(exercise, reps, { fps = 30, still = 1, noise = 0, hide = () => false, visibility = 0.95, pose = {} } = {}) {
  const parts = []
  let level = 0, T = 0
  const add = (dur, to) => { if (dur > 0) parts.push({ from: T, dur, a: level, b: to }); T += dur; level = to }
  add(still, 0)
  for (const r of reps) { add(r.first, r.peak ?? 1); add(r.pause ?? 0, level); add(r.second, r.low ?? 0); add(r.rest ?? 0.5, level) }
  add(still, level)
  let seed = 7
  const shake = () => { seed = (seed * 16807) % 2147483647; return (seed / 2147483647 - 0.5) * 2 * noise }
  const frames = []
  for (let i = 0; i / fps <= T + 1e-9; i++) {
    const t = i / fps
    const p = parts.findLast(x => x.from <= t + 1e-9)
    const c = p.a + (p.b - p.a) * ease((t - p.from) / p.dur)
    const repNo = parts.slice(0, parts.indexOf(p) + 1).length
    const o = typeof pose === 'function' ? pose(repNo, t) : pose
    const pts = Array.from({ length: 33 }, () => ({ x: 300, y: 100, v: visibility }))
    const front = FRONT[exercise]?.(c, o)
    for (const s of [0, 1]) {
      const body = front ? front(s) : POSES[exercise](c, o)
      for (const [j, ids] of Object.entries(JOINTS)) {
        // Filmed from the side, the far half of the body is mostly guessed.
        const v = hide(j, t, s) ? 0.1 : EXERCISES[exercise].view === 'side' && s === 0 ? 0.3 : visibility
        pts[ids[s]] = { x: body[j].x + shake(), y: body[j].y + shake(), v }
      }
    }
    frames.push({ t, pts })
  }
  return frames
}
