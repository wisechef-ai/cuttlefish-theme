/// <reference path="./sdk.d.ts" />
// The wiring: one attach(ctx) owns everything the plugin keeps alive (the view, the one owned <style>, the skin
// renderer, the host feed, the config watch, the reduced-motion listener, the surfaces) and one disposer undoes it.
// There is no animation loop: the skins are bitmaps and the stylesheet's own stepped CSS animations move the masks over them.
import { host, type PluginContext } from '@hermes/plugin-sdk'
import { acceptResolved, pollPlan, type FeedInput } from '../domain/index.ts'
import { skinCss } from '../skin/css.ts'
import { createRenderer } from '../skin/render.ts'
import { wireWatch } from './configwatch.ts'
import { eventToFeed, stateSnapshot, type StateAtoms } from './feedmap.ts'
import { parseGround } from './ground.ts'
import { createPanes } from './panes.ts'
import { registerSurfaces } from './surfaces.ts'
import { applyEnv, applyFeed, applySettings, initialView, type CfView } from './view.ts'

const FALLBACK_GROUND = '#0b0c12'
const REDUCE_QUERY = '(prefers-reduced-motion: reduce)'
const SLOTS_KEY = 'slots.v1'

const isRec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** The user's own chat ground, as the engine RESOLVES it on a thrown-away probe of ours (the variable itself reads back as
 *  its authored tokens). */
function sampleGround(): string {
  const probe = document.createElement('div')
  probe.style.setProperty('background-color', 'var(--ui-chat-surface-background)')
  document.body.appendChild(probe)
  const ground = parseGround(getComputedStyle(probe).backgroundColor)
  probe.remove()
  return ground ?? FALLBACK_GROUND
}

function wireFeed(ctx: PluginContext, atoms: StateAtoms, onInput: (input: FeedInput) => void): void {
  for (const atom of Object.values(atoms)) ctx.onDispose(atom.listen(() => onInput(stateSnapshot(atoms, Date.now()))))
  ctx.onEvent('*', event => {
    const input = eventToFeed(event, Date.now())
    if (input !== null) onInput(input)
  })
}

function wireReduce(ctx: PluginContext, v: CfView): void {
  const media = matchMedia(REDUCE_QUERY)
  const onChange = (event: { matches: boolean }): void => applyEnv(v, { reducedMotion: event.matches })
  media.addEventListener('change', onChange)
  ctx.onDispose(() => media.removeEventListener('change', onChange))
}

export function attach(ctx: PluginContext): void {
  const v = initialView({ ground: sampleGround(), reducedMotion: matchMedia(REDUCE_QUERY).matches }, {
    load: () => ctx.storage.get<unknown>(SLOTS_KEY, null),
    save: slots => ctx.storage.set(SLOTS_KEY, slots),
  })
  const renderer = createRenderer(() => paint()), panes = createPanes(v, renderer)
  const style = document.createElement('style')
  document.head.appendChild(style)
  ctx.onDispose(() => { style.remove(); renderer.dispose() })

  // Every change repaints; so does the end of a running wave (that takes its animation out of the sheet again).
  let settle: (() => void) | null = null
  const paint = (): void => {
    const { panes: open, settleIn } = panes.current(Date.now(), window.devicePixelRatio), css = skinCss(open)
    if (css !== style.textContent) style.textContent = css
    renderer.prune(url => css.includes(url))
    settle?.()
    settle = settleIn === null ? null : ctx.setTimeout(paint, settleIn + 40)
  }
  ctx.onDispose(v.listen(paint))

  const atoms: StateAtoms = {
    activeSessionId: host.state.activeSessionId, busy: host.state.busy, busyBySession: host.state.busyBySession,
    focusedSessionId: host.state.focusedSessionId, focusedStoredSessionId: host.state.focusedStoredSessionId, gateway: host.state.gateway,
  }
  wireFeed(ctx, atoms, input => applyFeed(v, input))
  ctx.onDispose(wireWatch(
    {
      request: (method, params) => host.request(method, params), rest: path => ctx.rest(path),
      setTimeout: (fn, ms) => ctx.setTimeout(fn, ms), setInterval: (fn, ms) => ctx.setInterval(fn, ms), now: () => Date.now(),
    },
    {
      onFeed: input => applyFeed(v, input),
      onSettings: config => applySettings(v, acceptResolved(isRec(config) ? config.settings : undefined)),
      onTick: () => { const ground = sampleGround(); if (ground !== v.ground) applyEnv(v, { ground }) }, // a live theme switch
      pollWanted: () => pollPlan(v.feed, Date.now()).pollActiveList,
    },
  ))
  wireReduce(ctx, v)
  // A window drag reports a new size per frame: skins are drawn for the size it ends on, and stretch until then.
  let resized: (() => void) | null = null
  registerSurfaces(ctx, v, (key, chat) => {
    panes.report(key, chat)
    resized?.()
    resized = ctx.setTimeout(paint, 90)
  })
  applyFeed(v, stateSnapshot(atoms, Date.now()))
  paint()
}
