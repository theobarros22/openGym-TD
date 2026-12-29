// The form check's history: numbers only, never the video. It has its own localStorage key and is
// not part of the synced profile, so sync and backups do not know it (and do not carry it).
import { csvField } from './export-csv.js'
import { isExerciseId } from './form-analysis.ts'
import type { Analysis, ExerciseId } from './form-analysis.ts'

export const FORM_HISTORY_KEY = 'gym_form_v1'
const MAX = 500 // newest kept; about 200 KB at most

export interface SavedRep { score: number | null; up: number; pause: number; down: number }
export interface SavedCheck { id: string; at: number; exercise: ExerciseId; average: number | null; missed: number; reps: SavedRep[] }

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
const local = (): Store | null => { try { return globalThis.localStorage ?? null } catch { return null } }

const isSaved = (x: unknown): x is SavedCheck => {
  const c = x as Partial<SavedCheck> | null
  return !!c && typeof c === 'object' && typeof c.id === 'string' && Number.isFinite(c.at) && isExerciseId(c.exercise)
    && Array.isArray(c.reps) && c.reps.every(r => r && [r.up, r.pause, r.down].every(Number.isFinite))
}

/** Every saved check, newest first. Anything unreadable is left out. */
export function loadChecks(store = local()): SavedCheck[] {
  try {
    const raw: unknown = JSON.parse(store?.getItem(FORM_HISTORY_KEY) || '[]')
    return Array.isArray(raw) ? raw.filter(isSaved) : []
  } catch { return [] }
}

const hundredth = (n: number) => Math.round(n * 100) / 100
/** Add one analysis. False when the browser would not keep it (private mode, storage full). */
export function saveCheck(a: Analysis, now = Date.now(), store = local()): boolean {
  const check: SavedCheck = {
    id: `${now}-${Math.random().toString(36).slice(2, 8)}`, at: now, exercise: a.exercise, average: a.average, missed: a.misses.length,
    reps: a.reps.map(r => ({ score: r.score, up: hundredth(r.up), pause: hundredth(r.pause), down: hundredth(r.down) })),
  }
  try {
    if (!store) return false
    store.setItem(FORM_HISTORY_KEY, JSON.stringify([check, ...loadChecks(store)].slice(0, MAX)))
    return true
  } catch { return false }
}

export function clearChecks(store = local()): void {
  try { store?.removeItem(FORM_HISTORY_KEY) } catch { /* nothing kept, nothing to clear */ }
}

/** One row per rep, with dot decimals like the app's other CSV files. */
export function checksCSV(checks: readonly SavedCheck[], nameOf: (id: ExerciseId) => string): string {
  const two = (n: number) => String(n).padStart(2, '0')
  const rows = checks.flatMap(c => {
    const d = new Date(c.at)
    const day = `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`, time = `${two(d.getHours())}:${two(d.getMinutes())}`
    return c.reps.map((r, i) => [day, time, nameOf(c.exercise), i + 1, r.score, r.up, r.pause, r.down, c.average, c.missed])
  })
  const header = ['date', 'time', 'exercise', 'rep', 'score', 'up_s', 'pause_s', 'down_s', 'set_average', 'not_counted']
  return '\ufeff' + [header, ...rows].map(r => r.map(csvField).join(',')).join('\r\n') + '\r\n'
}
