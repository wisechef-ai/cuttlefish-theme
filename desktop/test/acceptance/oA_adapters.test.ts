// @ts-nocheck — exercises the JS fakes under ./fake; behaviour, not types, is the contract here.
// ACCEPTANCE CONTRACT — the SHIPPED bundle desktop/plugin.js under a fake host: what it mounts, applies, polls and gives back.
import { strict as assert } from 'node:assert'
import { test } from 'node:test'

import { loadPlugin } from './fake/harness.mjs'
import {
  animationsOf, boot, busy, currentCss, failed, fakeDocument, flush, focus, needsYou, openChat, ownStyles, setReducedMotion, skinJobs, skinOf,
  stripText, swatchRoot,
} from './fake/probe.mjs'

const PATTERN = { mottle: 0, clouds: 1, zebra: 2, blanch: 3, eyespot: 4 }
const WAVE_MS = 1400
const start = rt => ({ type: 'message.start', session_id: rt, payload: {} })
const done = (rt, status = 'complete') => ({ type: 'message.complete', session_id: rt, payload: { status } })
const state = (h, id) => swatchRoot(h, id).props['data-cf-state']
const lastPattern = workers => skinJobs(workers).at(-1).params.pattern

async function chat(opts) {
  const b = await boot(opts)
  focus(b.sdk, 'a', 'SA')
  b.close = await openChat(b.h, b.sdk, 'a')
  return b
}

test('A1 the bundle is one self-contained ESM plugin with the right id', async () => {
  const { mod, h } = await loadPlugin()
  assert.equal(mod.default.id, 'cuttlefish-theme')
  assert.equal(typeof mod.default.register, 'function')
  assert.ok(typeof mod.default.name === 'string' && mod.default.name.length > 0)
  h.dispose()
})

test('A2 surfaces: the chat overlay, one row slot, a status strip and a theme to pick; nothing else', async () => {
  const { h } = await boot()
  assert.deepEqual(h.live(() => true).map(c => c.area).sort(), ['chat.overlay', 'sessionRow.leading', 'statusBar.right', 'themes'])
  h.dispose()
})

test('A3 every session row gets a mark that tracks its own state', async () => {
  const { h, sdk } = await boot()
  focus(sdk, 'a', 'SA')
  sdk.fake.emit({ type: 'session.info', session_id: 'b', payload: { stored_session_id: 'SB' } })
  for (const id of ['SA', 'SB', 'never-seen-before']) assert.equal(state(h, id), 'resting')
  busy(sdk, { b: true })
  sdk.fake.emit(start('b'))
  assert.equal(state(h, 'SB'), 'working')
  sdk.fake.emit(needsYou('SB', true))
  assert.equal(state(h, 'SB'), 'needs_you')
  assert.equal(state(h, 'SA'), 'resting', 'never leaks into another row')
  assert.equal(swatchRoot(h, 'SB').type, 'svg')
  h.dispose()
})

test('A4 the open chat wears its skin, and each state is painted as its own pattern', async () => {
  const { h, sdk, workers } = await chat()
  assert.equal(ownStyles().length, 1, 'exactly one owned <style>')
  const worn = { resting: skinOf(currentCss(), 'workspace') }
  assert.ok(worn.resting, 'the open chat has no skin')
  assert.equal(lastPattern(workers), PATTERN.mottle)
  const step = async (name, pattern, ...events) => {
    for (const e of events) typeof e === 'function' ? e() : sdk.fake.emit(e)
    await h.advance(WAVE_MS + 200)
    assert.equal(lastPattern(workers), pattern, `${name} is painted as pattern ${lastPattern(workers)}`)
    worn[name] = skinOf(currentCss(), 'workspace')
  }
  await step('working', PATTERN.clouds, () => busy(sdk, { a: true }), start('a'))
  await step('needs_you', PATTERN.zebra, needsYou('SA', true))
  await step('error', PATTERN.blanch, () => busy(sdk, {}), needsYou('SA', false), failed('SA'))
  assert.equal(new Set(Object.values(worn)).size, 4, 'two states show the same picture')
  h.dispose()
})

test('A5 motion: still at rest, one wave per change, clouds only while working; none when the user or the system says so; never a loop', async () => {
  const { h, sdk, box } = await chat()
  const moving = () => animationsOf(currentCss(), 'workspace').map(n => n.replace(/-[01]$/, ''))
  assert.deepEqual(moving(), [], 'at rest nothing moves')
  busy(sdk, { a: true })
  sdk.fake.emit(start('a'))
  await flush()
  assert.deepEqual([...new Set(moving())], ['cf-wave'], 'the change crosses the skin')
  await h.advance(WAVE_MS + 200)
  assert.deepEqual(moving(), ['cf-drift'], 'then the clouds pass')
  setReducedMotion(true)
  assert.deepEqual(moving(), [], 'prefers-reduced-motion, live')
  sdk.fake.emit(needsYou('SA', true))
  await flush()
  assert.deepEqual(moving(), [], 'and a change does not wave')
  sdk.fake.emit(needsYou('SA', false))
  setReducedMotion(false)
  await h.advance(WAVE_MS + 200)
  assert.deepEqual(moving(), ['cf-drift'])
  box.settings = { motion: 'off' }
  box.mtime = 2
  await h.advance(5000)
  assert.deepEqual(moving(), [], 'motion: off from the config')
  assert.match(currentCss(), /prefers-reduced-motion:reduce/, 'the stylesheet itself honours the system too')
  assert.equal(sdk.calls.loops.length, 0, 'the plugin runs a loop')
  h.dispose()
})

test('A6 the Python half off: active_list polling at least 3 s apart finds needs-you; on: no polling', async () => {
  const off = await boot({ health: false })
  focus(off.sdk, 'a', 'SA')
  off.box.sessions = [{ id: 'b', session_key: 'SB', status: 'waiting' }]
  await off.h.advance(20_000)
  const polls = b => b.sdk.calls.requests.filter(r => r.method === 'session.active_list').length
  assert.ok(polls(off) >= 2 && polls(off) <= 7, `${polls(off)} polls in 20 s (3-10 s apart expected)`)
  assert.equal(state(off.h, 'SB'), 'needs_you', 'the poll alone drives needs-you')
  for (const t of off.h.state.timers.filter(x => x.kind === 'interval' && x.live)) assert.ok(t.ms >= 2000, `an interval of ${t.ms} ms is faster than the SDK allows`)
  off.h.dispose()
  const on = await boot({ health: true })
  await on.h.advance(20_000)
  assert.equal(polls(on), 0)
  on.h.dispose()
})

test('A7 config applies live: an mtime change refetches /config; mark and skin follow without re-registering', async () => {
  const { h, sdk, box, workers } = await chat()
  sdk.fake.emit(needsYou('SA', true))
  await h.advance(WAVE_MS + 200)
  const before = JSON.stringify(swatchRoot(h, 'SA')), registered = h.state.contributions.length
  assert.equal(lastPattern(workers), PATTERN.zebra)
  box.settings = { states: { needs_you: { pattern: 'clouds' } } }
  box.mtime = 2
  await h.advance(5000)
  assert.notEqual(JSON.stringify(swatchRoot(h, 'SA')), before, 'the remapped pattern shows on the mark')
  assert.equal(lastPattern(workers), PATTERN.clouds, 'and on the skin')
  assert.equal(h.state.contributions.length, registered, 'applied in place')
  h.dispose()
})

test('A8 the user owns colours and theme: no setColor, no requestTheme, no accent override', async () => {
  const { h, sdk } = await chat()
  busy(sdk, { a: true })
  sdk.fake.emit(start('a'))
  await h.advance(10_000)
  assert.deepEqual([sdk.calls.setColor, sdk.calls.requestTheme, sdk.calls.accent], [[], [], []])
  h.dispose()
})

test('A9 dispose gives everything back: style, worker, bitmaps, timers, listeners, contributions', async () => {
  const { h, sdk, workers } = await chat({ health: false })
  busy(sdk, { a: true })
  sdk.fake.emit(start('a'))
  await h.advance(15_000)
  assert.ok(workers.urls.size > 0 && workers.made.length === 1)
  h.dispose()
  await flush()
  assert.equal(ownStyles().length, 0, 'the style survived')
  assert.equal(workers.urls.size, 0, 'a bitmap survived')
  assert.ok(workers.made.every(w => !w.live), 'the worker survived')
  assert.ok(h.state.timers.every(t => !t.live), 'a timer survived')
  assert.ok(h.state.listeners.every(l => !l.live), 'a DOM listener survived')
  assert.equal(sdk.fake.listenerCount(), 0, 'a host listener survived')
  assert.equal(h.live(() => true).length, 0, 'a contribution survived')
  assert.deepEqual(Object.keys(fakeDocument.documentElement.attributes).filter(k => k.startsWith('data-cf')), [])
})

test('A10 the status strip says the focused state in words, one phrase per state', async () => {
  const { h, sdk } = await boot()
  assert.equal(stripText(h), '', 'no session, no words')
  focus(sdk, 'a', 'SA')
  const said = [stripText(h)]
  busy(sdk, { a: true })
  sdk.fake.emit(start('a'))
  said.push(stripText(h))
  sdk.fake.emit(needsYou('SA', true))
  said.push(stripText(h))
  busy(sdk, {})
  sdk.fake.emit(needsYou('SA', false))
  sdk.fake.emit(failed('SA'))
  said.push(stripText(h))
  assert.deepEqual(said, ['resting', 'working', 'needs you', 'error'])
  h.dispose()
})

test('A11 a turn that ends out of sight is marked until the session is looked at', async () => {
  const { h, sdk } = await boot()
  focus(sdk, 'b', 'SB')
  focus(sdk, 'a', 'SA')
  sdk.fake.emit(start('b'))
  sdk.fake.emit(done('b'))
  assert.equal(state(h, 'SB'), 'finished_unseen')
  focus(sdk, 'b', 'SB')
  assert.equal(state(h, 'SB'), 'resting')
  h.dispose()
})

test('A12 two chats side by side wear two skins; closing one leaves the other', async () => {
  const { h, sdk, close } = await chat()
  sdk.fake.emit({ type: 'session.info', session_id: 'b', payload: { stored_session_id: 'SB' } })
  const closeTile = await openChat(h, sdk, 'b')
  const [main, tile] = [skinOf(currentCss(), 'workspace'), skinOf(currentCss(), 'session-tile:SB')]
  assert.ok(main && tile && main !== tile)
  closeTile()
  await h.advance(200)
  assert.equal(skinOf(currentCss(), 'session-tile:SB'), null)
  assert.equal(skinOf(currentCss(), 'workspace'), main)
  close()
  h.dispose()
})

test('A13 a host that blocks workers costs the skin only: the marks and the strip still speak', async () => {
  const Real = globalThis.Worker, warn = console.warn
  globalThis.Worker = class { constructor() { throw new Error('blocked by policy') } }
  console.warn = () => {}
  try {
    const { h, sdk, workers } = await chat()
    assert.equal(state(h, 'SA'), 'resting')
    assert.equal(stripText(h), 'resting')
    assert.equal(skinOf(currentCss(), 'workspace'), null)
    h.dispose()
    assert.equal(workers.urls.size, 0)
    void sdk
  } finally { globalThis.Worker = Real; console.warn = warn }
})

test('A14 a waiting status learned from the poll is dropped once the Python half speaks; if it goes quiet, polling resumes', async () => {
  const { h, sdk, box } = await boot({ health: false })
  focus(sdk, 'a', 'SA')
  box.sessions = [{ id: 'b', session_key: 'SB', status: 'waiting' }]
  await h.advance(6000)
  assert.equal(state(h, 'SB'), 'needs_you')
  box.health = true
  box.sessions = []
  await h.advance(6000)
  assert.equal(state(h, 'SB'), 'resting', 'nobody would ever clear it')
  sdk.fake.emit(needsYou('SA', true))
  sdk.fake.emit(needsYou('SA', false))
  box.health = false
  box.sessions = [{ id: 'b', session_key: 'SB', status: 'waiting' }]
  await h.advance(12_000)
  assert.equal(state(h, 'SB'), 'needs_you', 'the half is gone: poll again')
  h.dispose()
})

test('A15 intensity is the skin behind the chat: at 0 there is none, and the marks stay as solid as ever', async () => {
  const at = async intensity => {
    const { h, sdk, workers } = await chat({ settings: { intensity } })
    const out = [JSON.stringify(swatchRoot(h, 'SA')), skinJobs(workers).at(-1)?.params.gain]
    h.dispose()
    void sdk
    return out
  }
  const [full, faint, off] = [await at(1), await at(0.1), await at(0)]
  assert.equal(faint[0], full[0])
  assert.equal(off[0], full[0])
  assert.deepEqual([full[1], faint[1], off[1]], [1, 0.1, 0])
})
