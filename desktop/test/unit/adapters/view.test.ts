// Unit contract of the adapter view-model: each session's state through the domain, its identity hue for life, live
// settings, and the subscribe channel the surfaces and the skin ride.
import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { allocate, DEFAULT_SETTINGS, hueDistance, resolveSettings } from '../../../src/domain/index.ts'
import { applyEnv, applyFeed, applySettings, hueFor, initialView, safePattern, stateOf, type SlotStore } from '../../../src/adapters/view.ts'

const store = (kept: unknown = null): SlotStore & { kept: unknown } => ({ kept, load() { return this.kept }, save(slots) { this.kept = slots } })
const view = (s: SlotStore = store()) => initialView({ ground: '#141416', reducedMotion: false }, s)
const focus = (rt: string, stored: string | null, busy = false) => ({
  kind: 'state', t: 0, session: rt, payload: { gateway: 'open', focused_session_id: rt, focused_stored_session_id: stored, busyBySession: { [rt]: busy } },
})
const needsYou = (id: string) => ({ kind: 'plugin.cuttlefish-theme.needs_you', t: 1, session: null, payload: { session_id: id, request_id: 'r1', active: true } })

test('view: first sight is resting, with nobody focused; the focus and its state follow the feed', () => {
  const v = view()
  assert.deepEqual([v.focusedStored, v.primaryStored, v.focusedState, v.version], [null, null, 'resting', 1])
  applyFeed(v, focus('a', 'SA', true))
  assert.deepEqual([v.focusedStored, v.primaryStored, v.focusedState], ['SA', 'SA', 'working'])
  applyFeed(v, needsYou('SA'))
  assert.equal(v.focusedState, 'needs_you')
})

test('view: a new empty chat after a working one is nobody\'s: it rests, and the main pane has no session', () => {
  const v = view()
  applyFeed(v, focus('a', 'SA', true))
  applyFeed(v, { kind: 'state', t: 2, session: null, payload: { gateway: 'open', focused_stored_session_id: null, busyBySession: { a: true } } })
  assert.deepEqual([v.focusedStored, v.primaryStored, v.focusedState], [null, null, 'resting'])
  assert.equal(stateOf(v, 'SA'), 'working', 'which goes on working out of sight')
})

test('view: settings apply in place: a user state reaches the view, and its removal falls back', () => {
  const v = view()
  applyFeed(v, focus('a', 'SA'))
  applySettings(v, resolveSettings({
    states: { tidy: { when: 'compacting', pattern: 'ripple', priority: 70, label: 'tidying up' } },
    patterns: { ripple: { base: 'clouds', density: 2, contrast: 1.5, scale: 1 } },
  }).settings)
  assert.deepEqual(safePattern(v.settings, 'tidy'), { base: 'clouds', density: 2, contrast: 1.5, scale: 1 })
  applyFeed(v, { kind: 'status.update', t: 4, session: 'a', payload: { kind: 'compacting' } })
  assert.equal(v.focusedState, 'tidy')
  applySettings(v, DEFAULT_SETTINGS)
  assert.equal(v.focusedState, 'resting')
})

test('view: safePattern degrades to mottle: unknown state, dangling pattern', () => {
  assert.deepEqual(safePattern(DEFAULT_SETTINGS, 'no_such_state'), DEFAULT_SETTINGS.patterns.mottle)
  const gap = structuredClone(DEFAULT_SETTINGS)
  gap.states.ghost = { when: 'idle', pattern: 'no_such_pattern', priority: 10, label: '' }
  assert.deepEqual(safePattern(gap, 'ghost'), DEFAULT_SETTINGS.patterns.mottle)
})

test('view: 200 host events that leave every state as it was notify nobody; a real change notifies once', () => {
  const v = view()
  applyFeed(v, focus('a', 'SA', true))
  const { version, styleKey } = v
  let heard = 0
  const off = v.listen(() => { heard += 1 })
  for (let i = 0; i < 200; i++) {
    const kind = ['message.start', 'tool.start', 'tool.complete', 'status.update', 'nonsense'][i % 5]
    applyFeed(v, i % 7 === 0 ? focus('a', 'SA', true) : { kind, t: i, session: 'a', payload: { tool_call_id: `t${i % 2}`, kind: 'busy' } })
  }
  assert.deepEqual([heard, v.version, v.styleKey], [0, version, styleKey])
  applyFeed(v, needsYou('SA'))
  assert.equal(heard, 1)
  applyEnv(v, { ground: '#fafafa' })
  assert.deepEqual([heard, v.styleKey, v.ground, v.reducedMotion], [2, styleKey + 1, '#fafafa', false])
  off()
  applyEnv(v, { reducedMotion: true })
  assert.equal(heard, 2)
})

test('hue: up to 5 live sessions are at least 34.5° apart, 7 at least 23°, 19 never equal', () => {
  const hues = (n: number, trial: number): number[] => {
    const v = view(), ids = Array.from({ length: n }, (_, i) => `s-${trial}-${i * 7919}`)
    applyFeed(v, { kind: 'active_list', t: 1, session: null, payload: { sessions: ids.map(k => ({ id: `rt-${k}`, session_key: k, status: 'running' })) } })
    return ids.map(id => hueFor(v, id))
  }
  for (const [n, floor] of [[2, 34.5], [5, 34.5], [7, 23]] as const) for (let trial = 0; trial < 100; trial++) {
    const h = hues(n, trial)
    for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) assert.ok(hueDistance(h[i], h[j]) >= floor, `${n} sessions, trial ${trial}`)
  }
  assert.equal(new Set(hues(19, 0)).size, 19)
})

test('hue: a session keeps its hue when others come and go, and across a restart; a broken store is ignored', () => {
  const s = store(), v = view(s), before = hueFor(v, 'a')
  assert.equal(before, allocate('a', []).hue_deg)
  for (let i = 0; i < 12; i++) { applyFeed(v, needsYou(`x${i}`)); hueFor(v, `x${i}`) }
  assert.equal(hueFor(v, 'a'), before)
  const x3 = hueFor(v, 'x3')
  assert.equal(hueFor(view(store(JSON.parse(JSON.stringify(s.kept)))), 'x3'), x3)
  for (const junk of ['nope', 7, { a: 'red' }, { a: 99 }]) assert.equal(hueFor(view(store(junk)), 'a'), before)
})

test('hue: the memory is bounded', () => {
  const s = store(), v = view(s)
  for (let i = 0; i < 450; i++) hueFor(v, `s${i}`)
  assert.equal(Object.keys(s.kept as object).length, 400)
})

test('view: a session in use keeps its hue past the memory of 400; an empty id is a hue, not a crash', () => {
  const s = store(), v = view(s), hue = hueFor(v, 'mine')
  for (let i = 0; i < 900; i++) { hueFor(v, `other-${i}`); hueFor(v, 'mine') }
  assert.equal(hueFor(v, 'mine'), hue)
  assert.ok(Object.hasOwn(s.kept as object, 'mine'), 'it was evicted and allocated again')
  assert.equal(typeof hueFor(v, ''), 'number')
})
