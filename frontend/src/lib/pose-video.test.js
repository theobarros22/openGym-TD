import { describe, expect, it } from 'vitest'
import { POSE_BYTES, POSE_FILES, matches, nextStamp } from './pose-video.ts'

describe('pose files', () => {
  it('are pinned to one version, each with a SHA-256', () => {
    for (const f of Object.values(POSE_FILES)) {
      expect(f.url).toMatch(/^https:\/\/(cdn\.jsdelivr\.net\/npm\/@mediapipe\/tasks-vision@0\.10\.35|storage\.googleapis\.com\/mediapipe-models)\//)
      expect(atob(f.sha256)).toHaveLength(32)
    }
    expect(POSE_BYTES).toBeLessThan(22e6)
  })
  it('a changed file does not pass', async () => {
    const bytes = new TextEncoder().encode('abc').buffer
    expect(await matches(bytes, 'ungWv48Bz+pBQUDeXa4iI7ADYaOWF3qctBD/YfIAFa0=')).toBe(true)
    expect(await matches(new TextEncoder().encode('abd').buffer, 'ungWv48Bz+pBQUDeXa4iI7ADYaOWF3qctBD/YfIAFa0=')).toBe(false)
  })
})

it('timestamps always go up, also into a second video', () => {
  const seen = []
  for (let video = 0; video < 2; video++) {
    const base = (seen.at(-1) ?? 0) + 1000
    for (let i = 0; i < 90; i++) seen.push(nextStamp(base, i / 30))
  }
  // A base left behind the clock still may not go back.
  seen.push(nextStamp(0, 0))
  for (let i = 1; i < seen.length; i++) expect(seen[i]).toBeGreaterThan(seen[i - 1])
})
