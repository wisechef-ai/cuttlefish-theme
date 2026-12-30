// The config watch and the Python-half poll (C5/C9), as one wiring over injected
// doors — pure decision logic lives in the domain (configPlan, pollPlan).
//   - the mtime watch fetches /config exactly when the file's mtime CHANGES,
//     first sight included, with an early kick so a config edited before the
//     first interval still counts as a change (never less than two sightings);
//   - the poll probes /health first on every tick and asks session.active_list
//     only while the domain's pollPlan wants it (the gateway open and the Python
//     half off/unknown) — the Python half's own broadcasts stop the polling.
// Everything survives a throw: a failed fetch keeps the last settings, a failed
// poll is one missed poll, and dispose stops every timer.
import { configPlan, initialConfigWatch, POLL_INTERVAL_MS, type ConfigWatch, type FeedInput } from '../domain/index.ts'

/** The first /config fetch happens promptly, not one watch interval in. */
export const FIRST_WATCH_MS = 50
/** The mtime watch cadence (the SDK floors plugin intervals at 2 s). */
export const WATCH_MS = 2000

export interface WatchDoors {
  request(method: string, params?: unknown): Promise<unknown>
  rest(path: string): Promise<unknown>
  setTimeout(fn: () => void, ms: number): () => void
  setInterval(fn: () => void, ms: number): () => void
  now?(): number
}

export interface WatchHooks {
  onFeed(input: FeedInput): void
  onSettings(config: unknown): void
  pollWanted(): boolean
  /** Called first on every mtime sighting (the existing watch tick); must never throw. */
  onTick?(): void
}

const isRec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** The mtime an answer carries, or null when the answer is not an object. */
function mtimeOf(answer: unknown): number | string | null {
  if (!isRec(answer)) return null
  return (answer.mtime as number | string | null | undefined) ?? null
}

/** One mtime sighting: fetch /config exactly when the mtime CHANGED (first sight included). */
async function mtimeTick(doors: WatchDoors, hooks: WatchHooks, cell: { watch: ConfigWatch; asking: boolean }): Promise<void> {
  try { hooks.onTick?.() } catch { /* a failed re-sample never costs the config sighting */ }
  if (cell.asking) return // a slow answer is waited for, never overtaken
  cell.asking = true
  try {
    const plan = configPlan(cell.watch, mtimeOf(await doors.request('config.get', { key: 'mtime' })))
    const config = plan.refetch ? await doors.rest('/config') : null
    cell.watch = plan.next // only now: a failed fetch is tried again on the next tick
    if (plan.refetch) hooks.onSettings(config)
  } catch {
    // an unreadable mtime or a failed fetch keeps the last settings
  } finally { cell.asking = false }
}

/** Is the Python half's health route answering? A throw means "no", never "stop". */
async function healthOk(doors: WatchDoors): Promise<boolean> {
  try {
    await doors.rest('/health')
    return true
  } catch {
    return false
  }
}

/** One poll tick: report the health probe, then ask for the list only while the domain wants it. */
async function pollTick(doors: WatchDoors, hooks: WatchHooks): Promise<void> {
  try {
    const t = doors.now?.() ?? 0
    hooks.onFeed({ kind: 'python.health', t, session: null, payload: { ok: await healthOk(doors) } })
    if (!hooks.pollWanted()) return
    const list = await doors.request('session.active_list')
    if (isRec(list)) hooks.onFeed({ kind: 'active_list', t, session: null, payload: list })
  } catch {
    // one missed poll never kills the watch
  }
}

/** Wire the watch + poll over `doors`. Returns the stop function (idempotent). */
export function wireWatch(doors: WatchDoors, hooks: WatchHooks): () => void {
  const cell = { watch: initialConfigWatch(), asking: false }
  const stopped: (() => void)[] = []
  const mtime = (): void => { void mtimeTick(doors, hooks, cell) }
  const poll = (): void => { void pollTick(doors, hooks) }
  stopped.push(doors.setTimeout(mtime, FIRST_WATCH_MS))
  stopped.push(doors.setInterval(mtime, WATCH_MS))
  stopped.push(doors.setInterval(poll, POLL_INTERVAL_MS))
  let live = true
  return () => {
    if (!live) return
    live = false
    for (const stop of stopped) stop()
  }
}
