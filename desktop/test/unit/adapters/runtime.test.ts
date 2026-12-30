// Unit contract of the wiring: attach(ctx) against the fake host. What reaches the owned <style>, when it is written, and
// that a dispose leaves nothing behind.
import { strict as assert } from 'node:assert'
import { beforeEach, test } from 'node:test'
import type { PluginContext } from '@hermes/plugin-sdk'

interface Element { tagName: string; textContent: string }
interface Atom { get(): unknown; set(v: unknown): void; lc: number }
interface Ctx {
  ctx: PluginContext; advance(ms: number): Promise<void>; dispose(): void; respondRest(fn: (path: string) => unknown): void
  state: { contributions: Array<{ id: string; live: boolean; render?: () => unknown }>; timers: Array<{ live: boolean }> }
}
interface Host {
  document: { head: { children: Element[] }; body: { children: unknown[] } }
  dom: { ground: string; mediaListeners: Set<unknown> }
  flush(): Promise<void>; makeCtx(): Ctx; setReducedMotion(on: boolean): void
  workers: { made: Array<{ jobs: Array<{ layer: string; params: { pattern: number; deep: string } }>; live: boolean }>; auto: boolean }
  sdk: { host: { state: Record<string, Atom> }; overlay: { now: unknown }; fake: { reset(): void; emit(e: unknown): void; listenerCount(): number; responder: unknown }; calls: { loops: unknown[] } }
  expand(node: unknown): { effects: Array<() => unknown> }
}
const hostPath = '../host.mjs'
const { document, dom, expand, flush, makeCtx, sdk, setReducedMotion, workers } = await import(hostPath) as Host
const { attach } = await import('../../../src/adapters/runtime.ts')
const { WAVE_MS } = await import('../../../src/skin/css.ts')

// the wave is timed by the wall clock, the timers by the fake one: keep the two together
let now = 1_000_000
Date.now = () => now
const styles = (): Element[] => document.head.children.filter(c => c.tagName === 'STYLE')
const { state } = sdk.host

const { resolveSettings } = await import('../../../src/domain/index.ts')
/** The Python half answers with resolved settings: every state and pattern named. */
const answer = (config: unknown): unknown => ({ settings: resolveSettings((config as { settings: unknown }).settings).settings })

async function boot(config: () => unknown = () => ({ settings: {} }), mtime = () => 1) {
  sdk.fake.reset()
  sdk.fake.responder = (method: string) => (method === 'config.get' ? { mtime: mtime() } : { sessions: [] })
  const h = makeCtx()
  h.respondRest(path => (path === '/config' ? answer(config()) : { ok: true }))
  attach(h.ctx)
  sdk.overlay.now = { sessionId: 'a', busy: false, focused: true, landing: false, scrolledUp: false, width: 1000, height: 800, composer: { left: 120, top: 700, width: 760 } }
  for (const run of expand(h.state.contributions.find(c => c.id === 'chat')!.render!()).effects) run()
  state.focusedSessionId.set('a'); state.focusedStoredSessionId.set('SA'); state.activeSessionId.set('a')
  const pass = async (ms: number): Promise<void> => { now += ms; await h.advance(ms) }
  await pass(200)
  return { h, pass, css: () => styles().at(-1)!.textContent }
}
beforeEach(() => { workers.made.length = 0; dom.ground = 'rgb(20, 20, 22)' })

test('runtime: the open chat gets its skin; a state change waves, then the clouds pass, with no loop of ours', async () => {
  const { h, pass, css } = await boot()
  assert.match(css(), /\[data-session-anchor="workspace"\]::before\{content:"";background-image:url\("blob:/)
  assert.ok(!/animation:cf-/.test(css()), 'at rest nothing moves')
  state.busyBySession.set({ a: true })
  await flush()
  assert.match(css(), /animation:cf-wave-1/)
  await pass(WAVE_MS + 100)
  assert.ok(!/animation:cf-wave/.test(css()) && /animation:cf-drift/.test(css()))
  assert.equal(sdk.calls.loops.length, 0)
  h.dispose()
})

test('runtime: at rest nothing is written: polls, repeated values and foreign events leave the style alone', async () => {
  const { h, pass } = await boot()
  await pass(6000)
  const el = styles().at(-1)!, text = el.textContent
  let writes = 0
  Object.defineProperty(el, 'textContent', { get: () => text, set: () => { writes += 1 } })
  state.focusedStoredSessionId.set('SA')
  sdk.fake.emit({ type: 'gateway.something', session_id: 'a', payload: {} })
  await pass(12_000)
  assert.equal(writes, 0)
  h.dispose()
})

test('runtime: a live theme switch and a live config edit redraw the skin; reduced motion stops the clouds', async () => {
  let mtime = 1, settings = {}
  const { h, pass, css } = await boot(() => ({ settings }), () => mtime)
  const inks = (): string[] => [...new Set(workers.made[0].jobs.map(j => j.params.deep))]
  assert.equal(inks().length >= 1, true)
  const before = inks().length, dark = css()
  dom.ground = 'rgb(250, 249, 247)'
  await pass(4000)
  assert.ok(inks().length > before)
  assert.notEqual(css(), dark)
  state.busyBySession.set({ a: true })
  await flush() // the new skin is drawn, the wave starts
  await pass(WAVE_MS + 100)
  assert.match(css(), /animation:cf-drift/)
  setReducedMotion(true)
  assert.ok(!/animation:cf-drift/.test(css()))
  setReducedMotion(false)
  assert.match(css(), /animation:cf-drift/)
  settings = { states: { working: { pattern: 'zebra' } } }
  mtime = 2
  await pass(4000)
  assert.equal(workers.made[0].jobs.findLast(j => j.layer === 'pattern')!.params.pattern, 2)
  h.dispose()
})

test('runtime: dispose leaves no style, worker, timer, listener or contribution; a second life never doubles', async () => {
  const listeners = (): number[] => Object.values(state).map(a => a.lc)
  const atoms = listeners(), media = dom.mediaListeners.size, body = document.body.children.length
  for (let life = 0; life < 2; life++) {
    const { h } = await boot()
    assert.equal(styles().length, 1)
    h.dispose()
    assert.equal(styles().length, 0)
    assert.ok(workers.made.every(w => !w.live))
    assert.ok(h.state.timers.every(t => !t.live) && h.state.contributions.every(c => !c.live))
    assert.deepEqual([sdk.fake.listenerCount(), dom.mediaListeners.size, document.body.children.length, ...listeners()], [0, media, body, ...atoms])
  }
})
