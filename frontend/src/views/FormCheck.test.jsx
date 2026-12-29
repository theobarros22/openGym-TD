// @vitest-environment happy-dom
// Tools → Video form check: the screen around lib/form-analysis.ts, with invented frames in place of a video.
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import FormCheck from './FormCheck.jsx'
import Tools from './Tools.jsx'
import { DEF, useStore } from '../store/useStore.js'
import { setLang } from '../lib/i18n.js'
import { PoseError, readPoses } from '../lib/pose-video.ts'
import { FORM_HISTORY_KEY, loadChecks } from '../lib/form-history.ts'
import { makeSet } from '../lib/form-synthetic.js'

vi.mock('../lib/api.js', () => ({ api: vi.fn(() => Promise.resolve({})) }))
vi.mock('../lib/pose-video.ts', async load => ({ ...await load(), readPoses: vi.fn(), closePose: vi.fn() }))
globalThis.IS_REACT_ACT_ENVIRONMENT = true

let root, box
const rep = { first: 1.5, pause: 0.3, second: 1.5 }
const button = text => [...box.querySelectorAll('button')].find(b => b.textContent.trim() === text)
const click = el => act(async () => { el.click() })
async function mount(View = FormCheck, S = {}) {
  await act(() => setLang('pt-BR'))
  useStore.setState({ S: { ...structuredClone(DEF), ...S }, user: null })
  box = document.body.appendChild(document.createElement('div'))
  root = createRoot(box)
  await act(async () => root.render(<MemoryRouter><View /></MemoryRouter>))
}
async function choose(file = new File(['x'], 'serie.mp4', { type: 'video/mp4' })) {
  const input = box.querySelector('input[type=file]')
  Object.defineProperty(input, 'files', { value: [file], configurable: true })
  await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })) })
}
beforeEach(() => { localStorage.removeItem(FORM_HISTORY_KEY); readPoses.mockReset() })
afterEach(async () => { if (root) await act(async () => root.unmount()); box?.remove(); root = null; await act(() => setLang('en')) })

describe('video form check', () => {
  it('Tools links to it and keeps its own cards', async () => {
    await mount(Tools)
    expect([...box.querySelectorAll('.lrow')].some(r => r.textContent.includes('Análise por vídeo'))).toBe(true)
    expect(box.querySelector('[aria-labelledby="tools-pct"]')).toBeTruthy()
  })
  it('offers nine exercises and says where to film each from', async () => {
    await mount()
    expect(box.querySelectorAll('.fc-pick .chip')).toHaveLength(9)
    expect(box.querySelector('.fc-view').textContent).toBe('Filme de lado.')
    await click(button('Barra fixa')); expect(box.querySelector('.fc-view').textContent).toBe('Filme de costas.')
    await click(button('Elevação lateral')); expect(box.querySelector('.fc-view').textContent).toBe('Filme de frente.')
    expect(button('Analisar') && box.querySelector('.btn.primary').disabled).toBe(true)
  })
  it('shows reps, the left-out one with its reason, and keeps the numbers', async () => {
    readPoses.mockResolvedValue(makeSet('squat', [rep, { ...rep, peak: 0.55 }, rep]))
    await mount(FormCheck, { heightCm: 180 })
    await choose(); await click(box.querySelector('.btn.primary'))
    expect(box.querySelector('.fc-count').textContent).toBe('2 repetições contadas, 1 ficou de fora')
    expect(box.querySelectorAll('.fc-table tbody')).toHaveLength(2)
    expect(box.querySelector('.fc-misses').textContent).toMatch(/Chegou a 5\d% do caminho/)
    expect(box.querySelectorAll('.fc-rep')).toHaveLength(2)
    expect(box.querySelectorAll('.fc-miss')).toHaveLength(1)
    expect(box.textContent).toContain('Não é orientação de saúde')
    expect(loadChecks()).toMatchObject([{ exercise: 'squat', missed: 1 }])
    await click(button('Histórico'))
    expect(box.querySelectorAll('.fc-past')).toHaveLength(1)
    await click(button('Rosca direta'))
    expect(box.textContent).toContain('Nenhuma análise deste exercício ainda.')
  })
  it('warns without a score when the body was not seen, and stores nothing', async () => {
    readPoses.mockResolvedValue(makeSet('squat', [rep]).map(f => ({ t: f.t, pts: null })))
    await mount(); await choose(); await click(box.querySelector('.btn.primary'))
    expect(box.querySelector('[role=alert]').textContent).toContain('só apareceram em 0% do vídeo')
    expect(box.querySelector('.fc-score')).toBeNull()
    expect(loadChecks()).toEqual([])
  })
  it('explains a failed download, a wrong file, and refuses a silly height', async () => {
    readPoses.mockRejectedValue(new PoseError('hash'))
    await mount(); await choose(); await click(box.querySelector('.btn.primary'))
    expect(box.querySelector('[role=alert]').textContent).toContain('não é o esperado')
    await choose(new File(['x'], 'a.pdf', { type: 'application/pdf' }))
    expect(box.querySelector('[role=alert]').textContent).toContain('não é um vídeo')
    const h = box.querySelector('.fc-height input')
    await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(h, '18'); h.dispatchEvent(new Event('input', { bubbles: true })) })
    expect(box.querySelector('.fc-bad')).toBeTruthy()
    expect(useStore.getState().S.heightCm).toBeUndefined()
  })
  it('cancels, and stops reading when the screen closes', async () => {
    let signal
    readPoses.mockImplementation((_, o) => { signal = o.signal; o.onProgress({ step: 'video', share: 0.4 }); return new Promise((_, no) => o.signal.addEventListener('abort', () => no(o.signal.reason))) })
    await mount(); await choose(); await click(box.querySelector('.btn.primary'))
    expect(box.querySelector('.fc-prog').textContent).toContain('40%')
    await click(button('Cancelar'))
    expect(signal.aborted).toBe(true)
    expect(box.querySelector('.fc-prog')).toBeNull()
    expect(box.querySelector('[role=alert]')).toBeNull()
    await click(box.querySelector('.btn.primary'))
    await act(async () => root.unmount()); root = null
    expect(signal.aborted).toBe(true)
  })
})
