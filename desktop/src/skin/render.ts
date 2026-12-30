// Drawing skins off the main thread. A worker holds the painter and answers each job with a PNG; the bitmap's object URL is
// what the stylesheet shows. A skin is drawn once per look and size and kept while there is room, so coming back to a chat is free.
import { CLOUD_PERIOD, skinEngine, type SkinLayer, type SkinParams } from './paint.ts'

export type SkinLook = Omit<SkinParams, 'column' | 'landing' | 'dock'>
/** The room a skin is drawn for, in CSS px (whole numbers), and the screen's pixel density. */
export interface Room { width: number; height: number; column: number; dock: number; landing: number; dpr: number }
export type Layer = SkinLayer | 'cloud'
export interface Job { id: number; layer: Layer; width: number; height: number; dpr: number; params: SkinParams }

/** The cloud mask is blurry by nature: a small bitmap, stretched. */
const CLOUD_DPR = 0.25
/** Room for skins nobody is looking at, in bytes of PNG. */
export const SPARE_BYTES = 48 * 2 ** 20

/** The worker's whole script. */
export function workerSource(): string {
  return `const engine = (${skinEngine.toString()})();
onmessage = async ({ data: { id, layer, width, height, dpr, params } }) => {
  const began = performance.now();
  try {
    const canvas = new OffscreenCanvas(Math.max(1, Math.round(width * dpr)), Math.max(1, Math.round(height * dpr)));
    const ctx = canvas.getContext('2d', { willReadFrequently: true }); // drawn on this thread, never on the app's GPU
    ctx.scale(dpr, dpr);
    if (layer === 'cloud') engine.cloud(ctx, width, params.seed);
    else engine.skin(ctx, width, height, params, layer);
    postMessage({ id, ms: Math.round(performance.now() - began), blob: await canvas.convertToBlob({ type: 'image/png' }) });
  } catch (error) { postMessage({ id, error: String(error) }); }
};`
}

export interface Renderer {
  /** The bitmap's URL when it is ready, else null (and it is being drawn: `onReady` follows). */
  get(look: SkinLook, room: Room, layer: Layer): string | null
  /** Forget the least recently used skins beyond the spare room; never one that is still shown. */
  prune(shown: (url: string) => boolean): void
  dispose(): void
}

/** The painter's worker, or null where the host will not start one: the chats stay bare, the marks and the strip carry on. */
function startWorker(source: string): Worker | null {
  try { return new Worker(source) } catch (error) {
    console.warn('cuttlefish: no skin behind the chats, the painter could not start:', error)
    return null
  }
}

export function createRenderer(onReady: () => void): Renderer {
  const source = URL.createObjectURL(new Blob([workerSource()], { type: 'text/javascript' }))
  const skins = new Map<string, { url: string; bytes: number } | null>(), jobs = new Map<number, string>()
  let next = 0
  const worker = startWorker(source)
  let dead = worker === null
  if (worker !== null) worker.onmessage = ({ data }: MessageEvent<{ id: number; blob?: Blob; error?: string }>) => {
    const key = jobs.get(data.id)
    jobs.delete(data.id)
    if (key === undefined) return
    if (data.blob === undefined) { console.warn('cuttlefish: a skin could not be drawn:', data.error); return } // stays null: not retried
    skins.set(key, { url: URL.createObjectURL(data.blob), bytes: data.blob.size })
    onReady()
  }
  if (worker !== null) worker.onerror = event => {
    dead = true
    worker.terminate()
    jobs.clear()
    console.warn('cuttlefish: the skin painter stopped:', event.message)
  }
  return {
    get(look, room, layer) {
      const cloud = layer === 'cloud'
      const job = cloud
        ? { width: room.width, height: CLOUD_PERIOD, dpr: CLOUD_DPR, params: { ...look, column: 0, landing: 0, dock: 0 } }
        : { width: room.width, height: room.height, dpr: room.dpr, params: { ...look, column: room.column, landing: room.landing, dock: room.dock } }
      const key = cloud ? `cloud|${room.width}|${look.seed}` : JSON.stringify([layer, job])
      const hit = skins.get(key)
      if (hit !== undefined) {
        skins.delete(key); skins.set(key, hit) // most recently used last
        return hit?.url ?? null
      }
      if (dead || worker === null) return null
      skins.set(key, null)
      jobs.set(++next, key)
      worker.postMessage({ id: next, layer, ...job } satisfies Job)
      return null
    },
    prune(shown) {
      const spare = [...skins].filter((e): e is [string, { url: string; bytes: number }] => e[1] !== null && !shown(e[1].url))
      let bytes = spare.reduce((n, [, skin]) => n + skin.bytes, 0)
      for (const [key, skin] of spare) {
        if (bytes <= SPARE_BYTES) return
        bytes -= skin.bytes
        skins.delete(key)
        URL.revokeObjectURL(skin.url)
      }
    },
    dispose() {
      worker?.terminate()
      URL.revokeObjectURL(source)
      for (const skin of skins.values()) if (skin !== null) URL.revokeObjectURL(skin.url)
      skins.clear()
    },
  }
}
