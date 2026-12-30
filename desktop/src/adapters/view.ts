// The adapter view-model: the ONE mutable thing the surfaces and the skin read. It folds three inputs: the feed (host
// state + events + polls), the settings (C5 live config) and the environment (ground, reduced motion). Out come each
// session's STATE, its identity HUE, and which session each chat pane shows. Surfaces subscribe to `version`.
import {
  allocate, hueOfSlot, knownSessions, DEFAULT_SETTINGS, initialFeed, reduceFeed, signalsOf, SLOTS, stateFor,
  type FeedInput, type FeedModel, type PatternSpec, type Settings,
} from '../domain/index.ts'

export interface CfEnv { ground: string; reducedMotion: boolean }

/** Where the hue slots live between launches: a session keeps its hue for its life, not for the app's. */
export interface SlotStore { load(): unknown; save(slots: Record<string, number>): void }

export interface CfView extends CfEnv {
  feed: FeedModel
  settings: Settings
  /** The stored ids of the focused chat and of the main chat pane; null while there is none (a new, empty chat). */
  focusedStored: string | null
  primaryStored: string | null
  /** The main chat pane's runtime id. */
  primaryRt: string | null
  focusedState: string
  /** Bumped when ANY derived output changed (a session's state, the focus, settings, environment). */
  version: number
  /** Bumped when how things LOOK changed (settings, ground, motion): a surface's memo key. */
  styleKey: number
  listen(fn: () => void): () => void
}

interface Private { subs: Set<() => void>; slots: Map<string, number>; store: SlotStore; print: string }
const PRIVATE = new WeakMap<CfView, Private>()
const mine = (v: CfView): Private => PRIVATE.get(v) as Private
const SLOTS_KEPT = 400

function readSlots(raw: unknown): Map<string, number> {
  const out = new Map<string, number>()
  if (typeof raw !== 'object' || raw === null) return out
  for (const [id, slot] of Object.entries(raw)) if (Number.isInteger(slot) && slot >= 0 && slot < SLOTS) out.set(id, slot)
  return out
}

/** A session's identity hue. The first time a session is seen it gets the free slot farthest from the sessions live right
 *  now; from then on the slot is its own, and it is remembered across launches. */
export function hueFor(v: CfView, id: string): number {
  if (id.trim() === '') return hueOfSlot(0) // a host slip, never a crash in its sidebar
  const { slots, store } = mine(v)
  const known = slots.get(id)
  if (known !== undefined) {
    slots.delete(id); slots.set(id, known) // most recently seen last: a chat in use is never the one forgotten
    return hueOfSlot(known)
  }
  const live = knownSessions(v.feed).map(k => slots.get(k)).filter(s => s !== undefined)
  const { slot } = allocate(id, live)
  slots.set(id, slot)
  while (slots.size > SLOTS_KEPT) slots.delete(slots.keys().next().value as string)
  store.save(Object.fromEntries(slots))
  return hueOfSlot(slot)
}

/** A stored session's state name (an unknown or absent session rests). */
export function stateOf(v: CfView, stored: string | null): string {
  return stateFor(v.settings, signalsOf(v.feed, stored ?? ''))
}

/** The pattern a state renders with, never throwing: an unknown state degrades to mottle. */
export function safePattern(settings: Settings, state: string): PatternSpec {
  const ref = settings.states[state]?.pattern
  return { ...((ref !== undefined ? settings.patterns[ref] : undefined) ?? settings.patterns.mottle) }
}

/** Every session's state plus who is shown where: the whole derived output of the feed, as one string. */
function fingerprint(v: CfView, primary: string | null): string {
  return [v.feed.focusedStored ?? '', v.primaryRt ?? '', primary ?? '', ...Object.keys(v.feed.sessions).sort().map(id => `${id}=${stateOf(v, id)}`)].join('|')
}

/** The main pane's stored id: its runtime's mapping, else the focused pair when that is the main pane. */
function primaryOf(v: CfView): string | null {
  const rt = v.primaryRt
  return rt !== null && Object.hasOwn(v.feed.storedOf, rt) ? v.feed.storedOf[rt] : null
}

/** Recompute the derived fields and tell everyone. */
function derive(v: CfView): void {
  const primary = primaryOf(v)
  mine(v).print = fingerprint(v, primary)
  v.focusedStored = v.feed.focusedStored
  v.primaryStored = primary
  v.focusedState = stateOf(v, v.focusedStored)
  touch(v)
}

/** One version bump, fanned out to the subscribers. */
export function touch(v: CfView): void {
  v.version += 1
  for (const fn of [...mine(v).subs]) fn()
}

export function initialView(env: CfEnv, store: SlotStore): CfView {
  const v: CfView = {
    ...env, feed: initialFeed(), settings: structuredClone(DEFAULT_SETTINGS) as Settings,
    focusedStored: null, primaryStored: null, primaryRt: null, focusedState: 'resting', version: 0, styleKey: 0,
    listen(fn) {
      const { subs } = mine(this)
      subs.add(fn)
      return () => { subs.delete(fn) }
    },
  }
  PRIVATE.set(v, { subs: new Set(), slots: readSlots(store.load()), store, print: '' })
  derive(v)
  return v
}

/** One feed input in. A burst of host events that leaves every state and pane as it was changes nothing: no version, no paint. */
export function applyFeed(v: CfView, input: FeedInput): void {
  if (input.kind === 'state') v.primaryRt = input.session ?? null
  v.feed = reduceFeed(v.feed, input)
  if (fingerprint(v, primaryOf(v)) !== mine(v).print) derive(v)
}

/** New settings, in place (C5). */
export function applySettings(v: CfView, settings: Settings): void {
  v.settings = settings
  v.styleKey += 1
  derive(v)
}

/** The environment moved (ground, reduced motion); the feed is untouched. */
export function applyEnv(v: CfView, patch: Partial<CfEnv>): void {
  Object.assign(v, patch)
  v.styleKey += 1
  touch(v)
}
