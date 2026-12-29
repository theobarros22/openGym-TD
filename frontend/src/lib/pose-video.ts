// Finds the body in each frame of a video, on the device. MediaPipe Pose Landmarker is not bundled
// (it would add 20 MB to the app for a screen few open): it is fetched the first time, checked
// against the SHA-256 values below, and kept in Cache Storage. A file that does not match never
// runs. The video itself is only ever drawn to a canvas here; nothing uploads it.
//
// 0.10.35 on purpose: it is the last release without usage metrics. From 1.0.0 on the library
// reports to odml.pa.googleapis.com, and this app sends no telemetry. Do not bump it past that
// without checking the bundle for it.
import { LIMITS } from './form-analysis.ts'
import type { Frame, Point } from './form-analysis.ts'

const CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35/'
export const POSE_FILES = {
  bundle: { url: CDN + 'vision_bundle.mjs', type: 'text/javascript', bytes: 136993, sha256: 'VderYk+7cNzFrcSubX6pz8tWkTnT2/vysd6vy5ZrwP4=' },
  loader: { url: CDN + 'wasm/vision_wasm_internal.js', type: 'text/javascript', bytes: 322044, sha256: '5/2YWOjo8iHZuW7dwR+OB38mPgt7vXnTy+iCsTQnT4w=' },
  wasm: { url: CDN + 'wasm/vision_wasm_internal.wasm', type: 'application/wasm', bytes: 11153617, sha256: 'alxkWEwqthx2O24gSvvbx84cr39SFhhzIryo35T2Rrw=' },
  model: {
    url: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task',
    type: 'application/octet-stream', bytes: 9398198, sha256: 'UTSjqtJ6WLk9oAiNQx82baNitE48z740YrOCeoOQEbE=',
  },
} as const
type PoseFile = typeof POSE_FILES[keyof typeof POSE_FILES]
export const POSE_BYTES = Object.values(POSE_FILES).reduce((s, f) => s + f.bytes, 0)
export const MAX_SECONDS = 60
const CACHE = 'opengym-pose-0.10.35'

export type PoseErrorCode = 'insecure' | 'download' | 'hash' | 'start' | 'video' | 'long'
export class PoseError extends Error {
  code: PoseErrorCode
  constructor(code: PoseErrorCode, cause?: unknown) { super(code, { cause }); this.code = code }
}

// The few parts of the library used here (it is loaded at runtime, so there is no package to type it).
interface Landmarker {
  detectForVideo(image: HTMLCanvasElement, ms: number): { landmarks: { x: number; y: number; visibility?: number }[][] }
  close(): void
}
interface Vision {
  PoseLandmarker: { createFromOptions(files: { wasmLoaderPath: string; wasmBinaryPath: string }, options: object): Promise<Landmarker> }
}

const base64 = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b)))
export async function matches(bytes: ArrayBuffer, sha256: string): Promise<boolean> {
  return base64(await crypto.subtle.digest('SHA-256', bytes)) === sha256
}

async function fetchChecked(file: PoseFile, onBytes: (n: number) => void, signal: AbortSignal): Promise<Blob> {
  // No Cache Storage (private mode, quota) only means downloading again next time.
  const cache = await globalThis.caches?.open(CACHE).catch(() => null)
  const kept = await cache?.match(file.url).catch(() => undefined)
  if (kept) {
    const bytes = await kept.arrayBuffer()
    if (await matches(bytes, file.sha256)) { onBytes(file.bytes); return new Blob([bytes], { type: file.type }) }
    await cache?.delete(file.url)
  }
  const chunks: Uint8Array<ArrayBuffer>[] = []
  try {
    const res = await fetch(file.url, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' })
    if (!res.ok || !res.body) throw new Error('HTTP ' + res.status)
    const reader = res.body.getReader()
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      chunks.push(value)
      onBytes(value.length)
    }
  } catch (e) {
    signal.throwIfAborted()
    throw new PoseError('download', e)
  }
  const blob = new Blob(chunks, { type: file.type })
  if (!await matches(await blob.arrayBuffer(), file.sha256)) throw new PoseError('hash')
  await cache?.put(file.url, new Response(blob)).catch(() => {})
  return blob
}

type Delegate = 'GPU' | 'CPU'
interface Kit { vision: Vision; files: { wasmLoaderPath: string; wasmBinaryPath: string }; model: Uint8Array }
let kit: Kit | null = null
let current: { marker: Landmarker; delegate: Delegate } | null = null

async function loadKit(onProgress: (share: number) => void, signal: AbortSignal): Promise<Kit> {
  if (kit) return kit
  if (!globalThis.crypto?.subtle) throw new PoseError('insecure')
  let got = 0
  const load = (f: PoseFile) => fetchChecked(f, n => { got += n; onProgress(Math.min(1, got / POSE_BYTES)) }, signal)
  const [bundle, loader, wasm, model] = await Promise.all([load(POSE_FILES.bundle), load(POSE_FILES.loader), load(POSE_FILES.wasm), load(POSE_FILES.model)])
  const bundleUrl = URL.createObjectURL(bundle)
  try {
    const vision = await import(/* @vite-ignore */ bundleUrl) as Vision
    // These two stay: MediaPipe reads them again when the landmarker is made anew on the CPU.
    kit = { vision, files: { wasmLoaderPath: URL.createObjectURL(loader), wasmBinaryPath: URL.createObjectURL(wasm) }, model: new Uint8Array(await model.arrayBuffer()) }
    return kit
  } catch (e) { throw new PoseError('start', e) } finally { URL.revokeObjectURL(bundleUrl) }
}

async function start(k: Kit, delegate: Delegate): Promise<Landmarker> {
  current?.marker.close()
  current = null
  // A copy of the model: the library may hand its buffer over to the wasm side.
  const marker = await k.vision.PoseLandmarker.createFromOptions(k.files, { baseOptions: { modelAssetBuffer: k.model.slice(), delegate }, runningMode: 'VIDEO', numPoses: 1 })
  current = { marker, delegate }
  return marker
}
async function startAny(k: Kit): Promise<Landmarker> {
  if (current) return current.marker
  try { return await start(k, 'GPU') } catch { /* no usable GPU: the CPU does it, slower */ }
  try { return await start(k, 'CPU') } catch (e) { throw new PoseError('start', e) }
}

// MediaPipe wants every timestamp above the last, across videos too, while the landmarker lives.
let clock = 0
/** Milliseconds for the frame at `t` of a video that began at `base`: always above the last one given. */
export function nextStamp(base: number, t: number): number {
  clock = Math.max(clock + 1, base + Math.round(t * 1000))
  return clock
}

function once(video: HTMLVideoElement, event: string, signal: AbortSignal, act: () => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const end = (fn: () => void) => () => {
      clearTimeout(timer)
      video.removeEventListener(event, ok); video.removeEventListener('error', bad); signal.removeEventListener('abort', stop)
      fn()
    }
    const ok = end(resolve), bad = end(() => reject(new PoseError('video', video.error))), stop = end(() => reject(signal.reason))
    const timer = setTimeout(bad, 15000)
    video.addEventListener(event, ok); video.addEventListener('error', bad); signal.addEventListener('abort', stop)
    if (signal.aborted) stop(); else act()
  })
}
async function seek(video: HTMLVideoElement, t: number, signal: AbortSignal) {
  // Already there: some browsers send no `seeked` for that.
  if (Math.abs(video.currentTime - t) < 1e-4 && video.readyState >= 2) return
  await once(video, 'seeked', signal, () => { video.currentTime = t })
}

/** Open a video file far enough to know its length and size. The caller revokes `video.src`. */
export async function openVideo(file: Blob, signal: AbortSignal): Promise<HTMLVideoElement> {
  const video = document.createElement('video')
  video.muted = true; video.playsInline = true; video.preload = 'auto'
  await once(video, 'loadeddata', signal, () => { video.src = URL.createObjectURL(file); video.load() })
  // A clip recorded in a browser has no length until it was read to the end.
  if (!Number.isFinite(video.duration)) { await once(video, 'durationchange', signal, () => { video.currentTime = 1e7 }); await seek(video, 0, signal) }
  if (!(video.duration > 0) || !video.videoWidth) throw new PoseError('video')
  if (video.duration > MAX_SECONDS + 0.5) throw new PoseError('long')
  return video
}

const LONG_SIDE = 640 // plenty for a model that works on 256 px
export type Progress = { step: 'download' | 'start' | 'video'; share: number }

export async function readPoses(file: Blob, { onProgress, signal }: { onProgress: (p: Progress) => void; signal: AbortSignal }): Promise<Frame[]> {
  const video = await openVideo(file, signal)
  try {
    const k = await loadKit(share => onProgress({ step: 'download', share }), signal)
    onProgress({ step: 'start', share: 0 })
    let marker = await startAny(k)
    const { videoWidth: w, videoHeight: h, duration } = video
    const scale = Math.min(1, LONG_SIDE / Math.max(w, h))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale)
    const ctx = canvas.getContext('2d', { willReadFrequently: false })
    if (!ctx) throw new PoseError('start')
    const base = clock + 1000
    const frames: Frame[] = []
    const count = Math.max(1, Math.floor(duration * LIMITS.sampleFps))
    for (let i = 0; i < count; i++) {
      signal.throwIfAborted()
      const t = i / LIMITS.sampleFps
      await seek(video, t, signal)
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
      let found
      try { found = marker.detectForVideo(canvas, nextStamp(base, t)) } catch (e) {
        // Some GPUs accept the model and then fail on it: carry on from this frame on the CPU.
        if (current?.delegate !== 'GPU') throw new PoseError('start', e)
        try { marker = await start(k, 'CPU'); found = marker.detectForVideo(canvas, nextStamp(base, t)) } catch (e2) { throw new PoseError('start', e2) }
      }
      const body = found.landmarks[0]
      frames.push({ t, pts: body ? body.map((p): Point => ({ x: p.x * w, y: p.y * h, v: p.visibility ?? 0 })) : null })
      onProgress({ step: 'video', share: (i + 1) / count })
    }
    return frames
  } finally {
    URL.revokeObjectURL(video.src)
    video.removeAttribute('src'); video.load()
  }
}

/** Free the model's memory when the screen closes; the files stay in the cache. */
export function closePose(): void { current?.marker.close(); current = null }
