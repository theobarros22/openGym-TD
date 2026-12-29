import { beforeEach, describe, expect, it } from 'vitest'
import { FORM_HISTORY_KEY, checksCSV, clearChecks, loadChecks, saveCheck } from './form-history.ts'
import { analyse } from './form-analysis.ts'
import { makeSet } from './form-synthetic.js'

const store = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) } }
const set = id => analyse(makeSet(id, [{ first: 1.5, second: 1.5 }, { first: 1.5, second: 1.5 }]), id)
const NOON = new Date(2026, 11, 29, 12, 5).getTime()

describe('form check history', () => {
  let s
  beforeEach(() => { s = store() })
  it('keeps the numbers, newest first, and no points or video', () => {
    expect(saveCheck(set('squat'), NOON, s)).toBe(true)
    expect(saveCheck(set('curl'), NOON + 1000, s)).toBe(true)
    const all = loadChecks(s)
    expect(all.map(c => c.exercise)).toEqual(['curl', 'squat'])
    expect(Object.keys(all[0]).sort()).toEqual(['at', 'average', 'exercise', 'id', 'missed', 'reps'])
    expect(all[0].reps).toHaveLength(2)
    expect(s.getItem(FORM_HISTORY_KEY).length).toBeLessThan(1000)
  })
  it('one CSV row per rep, names quoted when they need it', () => {
    saveCheck(set('squat'), NOON, s)
    const lines = checksCSV(loadChecks(s), () => 'Squat, side').replace('\ufeff', '').trim().split('\r\n')
    expect(lines).toHaveLength(3)
    expect(lines[0]).toBe('date,time,exercise,rep,score,up_s,pause_s,down_s,set_average,not_counted')
    expect(lines[1]).toMatch(/^2026-12-29,12:05,"Squat, side",1,\d+,1\.\d+,[\d.]+,1\.\d+,\d+,0$/)
  })
  it('clears, and survives a broken or missing store', () => {
    saveCheck(set('squat'), NOON, s); clearChecks(s)
    expect(loadChecks(s)).toEqual([])
    s.setItem(FORM_HISTORY_KEY, '{oops'); expect(loadChecks(s)).toEqual([])
    s.setItem(FORM_HISTORY_KEY, '[{"id":"x"},null,3]'); expect(loadChecks(s)).toEqual([])
    expect(loadChecks(null)).toEqual([])
    expect(saveCheck(set('squat'), NOON, null)).toBe(false)
    expect(saveCheck(set('squat'), NOON, { ...s, setItem() { throw new Error('full') } })).toBe(false)
  })
})
