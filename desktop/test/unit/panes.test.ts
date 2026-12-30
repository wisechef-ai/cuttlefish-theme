// Which skin a pane wears, when it waves, and the stylesheet that says so.
import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { createPanes, roomOf, type Chat } from '../../src/adapters/panes.ts'
import { applyEnv, applyFeed, applySettings, initialView, type CfView } from '../../src/adapters/view.ts'
import { resolveSettings } from '../../src/domain/index.ts'
import { SKIN_PATTERNS } from '../../src/skin/paint.ts'
import { skinCss, WAVE_MS } from '../../src/skin/css.ts'
import type { Layer, Room, SkinLook } from '../../src/skin/render.ts'

const chat = (sessionId: string | null, over: Partial<Chat> = {}): Chat =>
  ({ sessionId, width: 1000, height: 800, composer: { top: 700, width: 760 }, landing: false, ...over })
function setup() {
  const v = initialView({ ground: '#070a10', reducedMotion: false }, { load: () => null, save() {} })
  const gate = { ready: true }
  const panes = createPanes(v, { get: (look: SkinLook, _room: Room, layer: Layer) => (gate.ready ? `${layer}-${SKIN_PATTERNS[look.pattern]}-${look.seed}` : null) })
  return { v, panes, gate, at: (now: number) => panes.current(now, 1) }
}
const show = (v: CfView, rt: string, stored: string, busy = false): void => applyFeed(v, {
  kind: 'state', t: 0, session: rt, payload: { gateway: 'open', focused_session_id: rt, focused_stored_session_id: stored, busyBySession: { [rt]: busy } },
})

test('a new empty chat wears the newborn skin; a session wears its own', () => {
  const { v, panes, at } = setup()
  panes.report({}, chat(null, { landing: true }))
  const newborn = at(0).panes[0]
  assert.equal(newborn.anchor, 'workspace')
  show(v, 'a', 'SA')
  panes.report(panes, chat('a'))
  const own = at(1).panes.at(-1)!
  assert.notEqual(own.skin, newborn.skin)
  assert.equal(own.wave, null, 'another body is not a state change')
})

test('a state change waves once, from the old skin to the new, and settles', () => {
  const { v, panes, at } = setup()
  show(v, 'a', 'SA')
  panes.report({}, chat('a'))
  const rest = at(0).panes[0]
  assert.deepEqual([rest.wave, rest.drift], [null, null], 'at rest nothing moves')
  show(v, 'a', 'SA', true)
  const { panes: [working], settleIn } = at(100)
  assert.equal(working.wave?.was, rest.skin)
  assert.match(working.skin, /clouds/)
  assert.equal(settleIn, WAVE_MS)
  assert.equal(at(100 + WAVE_MS - 1).panes[0].wave?.n, 1, 'still the same wave')
  const settled = at(100 + WAVE_MS)
  assert.equal(settled.panes[0].wave, null)
  assert.equal(settled.settleIn, null)
  assert.equal(settled.panes[0].drift?.busy, true, 'and the clouds pass')
})

test('while a skin is being drawn the session keeps its last one, and never shows another session\'s', () => {
  const { v, panes, gate, at } = setup()
  show(v, 'a', 'SA')
  panes.report({}, chat('a'))
  const rest = at(0).panes[0]
  gate.ready = false
  show(v, 'a', 'SA', true)
  assert.equal(at(1).panes[0].skin, rest.skin)
  show(v, 'b', 'SB')
  const key = {}
  panes.report(key, chat('b'))
  assert.ok(at(2).panes.every(p => p.skin !== rest.skin))
})

test('a wave ends on time even if the next skin never arrives; a pane out of sight does not wave when it comes back', () => {
  const { v, panes, gate, at } = setup(), key = {}
  show(v, 'a', 'SA')
  panes.report(key, chat('a'))
  at(0)
  show(v, 'a', 'SA', true)
  assert.ok(at(10).panes[0].wave)
  gate.ready = false
  assert.ok(at(20).panes[0].wave, 'still running')
  assert.deepEqual([at(10 + WAVE_MS).panes[0].wave, at(10 + WAVE_MS).settleIn], [null, null])
  gate.ready = true
  panes.report(key, null)
  at(5000)
  show(v, 'a', 'SA')
  panes.report(key, chat('a'))
  assert.equal(at(5001).panes[0].wave, null)
})

test('a tile wears its own session; a chat whose session is unknown wears nothing; a closed one is gone', () => {
  const { v, panes, at } = setup(), tile = {}
  show(v, 'a', 'SA')
  panes.report({}, chat('a'))
  panes.report(tile, chat('b'))
  assert.deepEqual(at(0).panes.map(p => p.anchor), ['workspace'])
  applyFeed(v, { kind: 'session.info', t: 1, session: 'b', payload: { stored_session_id: 'SB' } })
  assert.deepEqual(at(1).panes.map(p => p.anchor), ['workspace', 'session-tile:SB'])
  panes.report(tile, null)
  assert.deepEqual(at(2).panes.map(p => p.anchor), ['workspace'])
})

test('reduced motion and motion: off change the skin without a wave or a cloud; alive drifts at rest', () => {
  const quiet = [(v: CfView) => applyEnv(v, { reducedMotion: true }), (v: CfView) => applySettings(v, resolveSettings({ motion: 'off' }).settings)]
  for (const still of quiet) {
    const { v, panes, at } = setup()
    still(v)
    show(v, 'a', 'SA')
    panes.report({}, chat('a'))
    at(0)
    show(v, 'a', 'SA', true)
    const [p] = at(1).panes
    assert.match(p.skin, /clouds/)
    assert.deepEqual([p.wave, p.drift], [null, null])
  }
  const { v, panes, at } = setup()
  applySettings(v, resolveSettings({ motion: 'alive' }).settings)
  show(v, 'a', 'SA')
  panes.report({}, chat('a'))
  assert.equal(at(0).panes[0].drift?.busy, false)
})

test('typing does not redraw: the composer counts in coarse steps, and a landing has no dock', () => {
  const room = (top: number, landing = false) => roomOf(chat('a', { composer: { top, width: 760.4 }, landing }), 3)
  assert.deepEqual(room(700), room(690))
  assert.notEqual(room(700).dock, room(620).dock)
  assert.equal(room(700, true).dock, 0)
  assert.equal(room(700).dpr, 2, 'capped')
})

test('the stylesheet: rules per pane, a second wave restarts, a hostile id gets no rule, reduced motion wins', () => {
  const pane = { anchor: 'workspace', skin: 'blob:x', drift: null, wave: null }
  assert.match(skinCss([pane]), /\[data-session-anchor="workspace"\]::before\{content:"";background-image:url\("blob:x"\)\}/)
  assert.match(skinCss([pane]), /\[data-session-anchor="workspace"\] \[data-slot="aui_thread-viewport"\]\{background:none!important\}/, 'the default theme\'s sheet')
  assert.ok(!/data-session-anchor|aui_thread/.test(skinCss([])), 'no skin, nothing of core\'s is touched')
  const wave = (n: number): string => /animation:(cf-wave-\d)/.exec(skinCss([{ ...pane, wave: { was: 'w', open: 'o', n } }]))![1]
  assert.notEqual(wave(1), wave(2))
  assert.equal(skinCss([{ ...pane, anchor: 'x"]{}body{display:none}' }]), skinCss([]))
  assert.match(skinCss([pane]), /prefers-reduced-motion:reduce/)
})

test('switching motion off ends a wave that is already running', () => {
  const { v, panes, at } = setup()
  show(v, 'a', 'SA')
  panes.report({}, chat('a'))
  at(0)
  show(v, 'a', 'SA', true)
  assert.ok(at(10).panes[0].wave)
  applySettings(v, resolveSettings({ motion: 'off' }).settings)
  assert.deepEqual([at(20).panes[0].wave, at(20).settleIn], [null, null])
})
