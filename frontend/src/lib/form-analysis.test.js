// The form check counted and timed on invented sets whose reps and times are known (form-synthetic.js).
// It proves the arithmetic, not how well the model sees a real person.
import { describe, expect, it } from 'vitest'
import { DESCENT_FULL_S, EXERCISES, EXERCISE_IDS, LIMITS, analyse, angleAt, findReps, grade, lossesOf, percentile } from './form-analysis.ts'
import { LEN, makeSet } from './form-synthetic.js'

// Seconds. The 10% rule trims the slow ends of a phase, shaky points a little more.
const TOL = { 0: 0.2, 1.5: 0.3 } // by shake, in pixels
const three = [
  { first: 2, pause: 0.5, second: 1 },
  { first: 1.5, pause: 0.3, second: 1.2 },
  { first: 1, pause: 1, second: 2 },
]
const HEIGHT = 180

describe('three reps with known times, every exercise', () => {
  it.each(EXERCISE_IDS)('%s', id => {
    for (const noise of [0, 1.5]) {
      const r = analyse(makeSet(id, three, { noise }), id, HEIGHT)
      expect(r.ok).toBe(true)
      expect(r.reps).toHaveLength(3)
      expect(r.misses).toEqual([])
      three.forEach((want, i) => {
        const got = r.reps[i]
        const [down, up] = EXERCISES[id].first === 'down' ? [want.first, want.second] : [want.second, want.first]
        expect(Math.abs(got.down - down), `down ${i} ${got.down}`).toBeLessThanOrEqual(TOL[noise])
        expect(Math.abs(got.up - up), `up ${i} ${got.up}`).toBeLessThanOrEqual(TOL[noise])
        expect(Math.abs(got.pause - want.pause), `pause ${i} ${got.pause}`).toBeLessThanOrEqual(TOL[noise])
        expect(got.score).toBeGreaterThanOrEqual(0)
        expect(got.score).toBeLessThanOrEqual(100)
        expect(got.unmeasured).toEqual([])
      })
    }
  })
  it('counts at other frame rates and with touching reps', () => {
    for (const fps of [15, 24, 60]) expect(analyse(makeSet('squat', three, { fps }), 'squat').reps).toHaveLength(3)
    const fast = Array.from({ length: 8 }, () => ({ first: 0.6, second: 0.6, rest: 0 }))
    expect(analyse(makeSet('curl', fast), 'curl').reps).toHaveLength(8)
  })
})

describe('what is not counted, and why', () => {
  const full = { first: 1.5, second: 1.5 }
  it('a rep that stops short', () => {
    const r = analyse(makeSet('squat', [full, { ...full, peak: 0.55 }, full]), 'squat')
    expect(r.reps).toHaveLength(2)
    expect(r.misses).toHaveLength(1)
    expect(r.misses[0].reason).toBe('short')
    expect(r.misses[0].peak).toBeCloseTo(0.55, 1)
    expect(r.t[r.misses[0].start]).toBeGreaterThan(r.t[r.reps[0].end])
  })
  it('a rep started before the last one was finished', () => {
    const r = analyse(makeSet('bench', [full, { ...full, low: 0.45, rest: 0 }, full, full]), 'bench')
    expect(r.reps).toHaveLength(3)
    expect(r.misses.map(m => m.reason)).toEqual(['noReturn'])
    expect(r.misses[0].low).toBeCloseTo(0.45, 1)
  })
  it('a video that starts or stops in the middle of a rep', () => {
    const f = makeSet('curl', [full, full, full])
    const start = analyse(f.slice(75), 'curl')
    expect(start.reps).toHaveLength(2)
    expect(start.misses.map(m => m.reason)).toEqual(['cutStart'])
    const end = analyse(f.slice(0, 30 + 105 * 2 + 50), 'curl')
    expect(end.reps).toHaveLength(2)
    expect(end.misses.map(m => m.reason)).toEqual(['cutEnd'])
  })
  it('a slow spot in the middle does not end the phase', () => {
    const t = Array.from({ length: 200 }, (_, i) => i / 30)
    const curve = t.map(x => (x < 1 ? 0 : x < 1.5 ? (x - 1) : x < 2 ? 0.5 : x < 2.5 ? x - 1.5 : x < 3 ? 1 : x < 4 ? 4 - x : 0))
    const { reps } = findReps(curve, t)
    expect(reps).toHaveLength(1)
    expect(t[reps[0].topStart] - t[reps[0].start]).toBeCloseTo(1.5, 0)
  })
})

describe('no score rather than a guess', () => {
  const ok = [{ first: 1.5, second: 1.5 }, { first: 1.5, second: 1.5 }]
  it('moves too little to hold a rep', () => {
    const still = makeSet('squat', []) // one second before, one after
    expect(analyse(still, 'squat')).toMatchObject({ ok: false, reason: 'still' })
    // The squat figure goes 0 to 100° at the knee, so a quarter is under the 35° limit.
    const small = analyse(makeSet('squat', ok.map(r => ({ ...r, peak: 0.25 }))), 'squat')
    expect(small).toMatchObject({ ok: false, reason: 'still' })
    expect(small.range).toBeLessThan(LIMITS.minAngleRange)
  })
  it('body hidden for more than a fifth of the video, or not there at all', () => {
    const r = analyse(makeSet('row', ok, { hide: (j, t) => t > 5 }), 'row')
    expect(r).toMatchObject({ ok: false, reason: 'hidden' })
    expect(r.seen).toBeLessThan(0.8)
    expect(analyse(makeSet('row', ok).map(f => ({ t: f.t, pts: null })), 'row')).toMatchObject({ ok: false, reason: 'hidden', seen: 0 })
    expect(analyse([], 'row')).toMatchObject({ ok: false, reason: 'hidden' })
  })
  it('one rep hidden: counted, not scored', () => {
    const reps = Array.from({ length: 5 }, () => ({ first: 1.5, second: 1.5 }))
    const r = analyse(makeSet('squat', reps, { hide: (j, t) => t > 5 && t < 7 }), 'squat')
    expect(r.reps).toHaveLength(5)
    expect(r.reps[1].score).toBeNull()
    expect(r.reps[0].score).not.toBeNull()
    expect(r.warnings).toContain('hiddenRep')
  })
  it('bridges a few lost frames', () => {
    const f = makeSet('squat', three).map((x, i) => (i % 9 === 0 ? { t: x.t, pts: null } : x))
    expect(analyse(f, 'squat').reps).toHaveLength(3)
  })
  it('legs hidden: angles and times, no centimetres', () => {
    const r = analyse(makeSet('curl', ok, { hide: j => j === 'knee' || j === 'ankle' }), 'curl', HEIGHT)
    expect(r.reps).toHaveLength(2)
    expect(r.reps[0].amplitudeCm).toBeNull()
    expect(r.warnings).toContain('noScale')
  })
  it('knees hidden in a push-up: scored without the body line, and said so', () => {
    const r = analyse(makeSet('pushup', ok, { hide: j => j === 'knee' }), 'pushup', HEIGHT)
    expect(r.reps[0].unmeasured).toEqual(['bodyLine', 'bodyLineChange'])
    expect(r.reps[0].posture).toEqual([])
    expect(r.reps[0].score).toBeGreaterThan(95) // out of the 60 points that were measured
    expect(r.warnings).toContain('unmeasured')
  })
  it('one squat has nothing to compare its lean with', () => {
    expect(analyse(makeSet('squat', [ok[0]]), 'squat').reps[0].unmeasured).toEqual(['leanVsSet'])
  })
  it('says when the points jump to someone else', () => {
    const f = makeSet('squat', ok).map((x, i) => (i % 20 < 3 ? { t: x.t, pts: x.pts.map(p => ({ ...p, x: p.x + 400 })) } : x))
    const r = analyse(f, 'squat')
    expect((r.analysis || r).warnings).toContain('jumps')
  })
})

describe('the score', () => {
  const slow = Array.from({ length: 3 }, () => ({ first: 2, pause: 0.3, second: 2 }))
  it('is full for a clean slow set, and the curl wants 3 s down', () => {
    for (const id of EXERCISE_IDS) {
      const r = analyse(makeSet(id, slow), id)
      if (id === 'curl') { expect(r.mainLoss).toBe('descent'); expect(r.average).toBeLessThan(95) } else expect(r.average, id).toBeGreaterThanOrEqual(98)
    }
    expect(DESCENT_FULL_S).toEqual({ curl: 3 })
    const three = slow.map(r => ({ ...r, second: 3.3 }))
    expect(analyse(makeSet('curl', three), 'curl').average).toBe(100)
  })
  it('takes the 30 descent points off a dropped weight', () => {
    const r = analyse(makeSet('bench', slow.map(x => ({ ...x, first: 0.4 }))), 'bench')
    expect(r.reps[0].descent).toBe(0)
    expect(r.mainLoss).toBe('descent')
  })
  it('compares amplitude with the largest rep', () => {
    const r = analyse(makeSet('squat', [slow[0], { ...slow[0], peak: 0.8 }, slow[0]]), 'squat')
    expect(r.reps[1].amplitude).toBeLessThan(r.reps[0].amplitude)
    expect(lossesOf(r.reps[1])[0].id).toBe('amplitude')
  })
  it.each([
    ['curl', { swing: 30 }, 'torsoSwing'], ['curl', { elbow: 45 }, 'elbowDrift'], ['row', { swing: 35 }, 'torsoSwing'],
    ['press', { swing: 30 }, 'torsoSwing'], ['bench', { forearm: 40 }, 'forearm'], ['bench', { hipLift: 15 }, 'hipLift'],
    ['pushup', { sag: 20 }, 'bodyLine'], ['pullup', { sway: 70 }, 'bodySway'], ['pullup', { lag: 0.4 }, 'sides'],
    ['lateral', { sway: 60 }, 'torsoSwing'], ['lateral', { lag: 0.5 }, 'sides'], ['lateral', { bend: 70 }, 'elbowBend'],
  ])('%s with %o loses %s', (id, pose, check) => {
    const clean = analyse(makeSet(id, slow), id).reps[1].posture.find(p => p.id === check)
    const bad = analyse(makeSet(id, slow, { pose }), id).reps[1].posture.find(p => p.id === check)
    expect(clean.got).toBeGreaterThan(clean.max * 0.95)
    expect(bad.got).toBeLessThan(bad.max * 0.6)
  })
  it.each(['squat', 'deadlift'])('%s: leaning costs nothing, leaning differently does', id => {
    expect(analyse(makeSet(id, slow, { pose: { lean: 60 } }), id).average).toBe(100)
    // Parts per rep: down, pause, up, rest. The last rep leans 25° more.
    const r = analyse(makeSet(id, slow, { pose: (_, t) => ({ lean: t > 10.6 ? 70 : 45 }) }), id)
    expect(r.reps[0].posture[0].got).toBe(40)
    expect(r.reps[2].posture[0].got).toBeLessThan(20)
  })
  it('gives centimetres from the height', () => {
    // Shoulder travel of the push-up figure, straight from its geometry.
    const r = analyse(makeSet('pushup', slow), 'pushup', HEIGHT)
    const cmPerPx = HEIGHT * LIMITS.heightShare / (LEN.torso + LEN.thigh + LEN.shin)
    const rad = Math.PI / 180
    const top = { x: 0, y: LEN.fore + LEN.upper }
    const low = { x: -Math.sin(20 * rad) * LEN.fore + Math.sin(70 * rad) * LEN.upper, y: Math.cos(20 * rad) * LEN.fore + Math.cos(70 * rad) * LEN.upper }
    expect(r.reps[0].amplitudeCm).toBeCloseTo(Math.hypot(top.x - low.x, top.y - low.y) * cmPerPx, -0.5)
    expect(analyse(makeSet('pushup', slow), 'pushup').warnings).toContain('noHeight')
  })
})

it('small maths', () => {
  expect(angleAt({ x: 0, y: 1 }, { x: 0, y: 0 }, { x: 1, y: 0 })).toBeCloseTo(90)
  expect(angleAt({ x: -1, y: 0.1 }, { x: 0, y: 0 }, { x: -1, y: -0.1 })).toBeCloseTo(11.4, 1)
  expect(percentile([1, 2, 3, 4], 50)).toBe(2.5)
  expect(grade(1, { full: 1.5, zero: 0.5, max: 30 })).toBe(15)
  expect(grade(9, { full: 1.5, zero: 0.5, max: 30 })).toBe(30)
})
