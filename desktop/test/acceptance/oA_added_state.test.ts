// @ts-nocheck — exercises the JS fakes under ./fake; behaviour, not types, is the contract here.
// ACCEPTANCE CONTRACT — a state a USER ADDS in config is carried end to end: its name on the mark, its label in the strip, its
// own pattern on the mark and on the skin; live edits apply without a restart; a rejected addition changes nothing.
import { strict as assert } from 'node:assert'
import { test } from 'node:test'

import { boot, busy, focus, openChat, skinJobs, stripText, swatchRoot } from './fake/probe.mjs'

const ADDED = {
  states: { compacting_seen: { when: 'compacting', pattern: 'ripple', priority: 70, label: 'tidying up' } },
  patterns: { ripple: { base: 'clouds', density: 2, contrast: 1.5, scale: 1 } },
}
const compacting = rt => ({ type: 'status.update', session_id: rt, payload: { kind: 'compacting' } })
const state = (h, id) => swatchRoot(h, id).props['data-cf-state']

async function ready(settings) {
  const b = await boot({ settings })
  focus(b.sdk, 'a', 'SA')
  b.sdk.fake.emit({ type: 'session.info', session_id: 'b', payload: { stored_session_id: 'SB' } })
  await openChat(b.h, b.sdk, 'a')
  return b
}

test('P4.1 an added state reaches the mark and the strip of the focused session — and no other row', async () => {
  const { h, sdk } = await ready(ADDED)
  assert.equal(state(h, 'SA'), 'resting')
  const restingStrip = stripText(h)
  assert.ok(!restingStrip.includes('tidying up'))
  sdk.fake.emit(compacting('a'))
  await h.advance(1500)
  assert.equal(state(h, 'SA'), 'compacting_seen', 'the swatch names the added state')
  assert.match(stripText(h), /tidying up/, 'the strip says the added state\'s label in words')
  assert.equal(state(h, 'SB'), 'resting', 'another session\'s row is untouched')
  sdk.fake.emit({ type: 'message.complete', session_id: 'a', payload: { status: 'complete' } })
  await h.advance(1500)
  assert.equal(state(h, 'SA'), 'resting', 'a turn end clears compacting')
  assert.ok(!stripText(h).includes('tidying up'))
  h.dispose()
})

test('P4.2 priority is honoured end to end: 70 beats working (60); a live edit to 10 hands the row back to working', async () => {
  const { h, sdk, box } = await ready(ADDED)
  busy(sdk, { a: true })
  sdk.fake.emit({ type: 'message.start', session_id: 'a', payload: {} })
  sdk.fake.emit(compacting('a'))
  await h.advance(1500)
  assert.equal(state(h, 'SA'), 'compacting_seen')
  box.settings = { ...ADDED, states: { compacting_seen: { ...ADDED.states.compacting_seen, priority: 10, label: 'tidying' } } }
  box.mtime = 2
  await h.advance(12_000)
  assert.equal(state(h, 'SA'), 'working', 'priority 10 < 60: working wins now, with no restart')
  box.settings = { ...ADDED, states: { compacting_seen: { ...ADDED.states.compacting_seen, label: 'compacting now' } } }
  box.mtime = 3
  await h.advance(12_000)
  assert.equal(state(h, 'SA'), 'compacting_seen')
  assert.match(stripText(h), /compacting now/, 'a relabel applies live')
  h.dispose()
})

test('P4.3 the added state\'s own pattern is the one drawn (on the mark and on the skin, dials included)', async () => {
  const drawn = async settings => {
    const { h, sdk, workers } = await ready(settings)
    sdk.fake.emit(compacting('a'))
    await h.advance(3000)
    const { pattern, density, gain } = skinJobs(workers).at(-1).params
    const out = { swatch: JSON.stringify(swatchRoot(h, 'SA')), skin: { pattern, density, gain } }
    h.dispose()
    return out
  }
  const ripple = await drawn(ADDED)
  const zebra = await drawn({ ...ADDED, patterns: {}, states: { compacting_seen: { ...ADDED.states.compacting_seen, pattern: 'zebra' } } })
  assert.notEqual(ripple.swatch, zebra.swatch, 'the swatch ignores the added state\'s pattern')
  assert.deepEqual(ripple.skin, { pattern: 1, density: 2, gain: 1.5 }, 'the skin ignores the added pattern or its dials')
  assert.deepEqual(zebra.skin, { pattern: 2, density: 1, gain: 1 })
})

test('P4.4 a rejected addition changes nothing: unknown pattern / unknown signal / no priority leave the row resting', async () => {
  const bad = [
    { states: { oops: { when: 'compacting', pattern: 'plaid', priority: 70, label: 'oops' } } },
    { states: { oops: { when: 'sulking', pattern: 'zebra', priority: 70, label: 'oops' } } },
    { states: { oops: { when: 'compacting', pattern: 'zebra', label: 'oops' } } },
  ]
  for (const settings of bad) {
    const { h, sdk } = await ready(settings)
    sdk.fake.emit(compacting('a'))
    await h.advance(1500)
    assert.equal(state(h, 'SA'), 'resting', `${JSON.stringify(settings)} was applied`)
    assert.ok(!stripText(h).includes('oops'))
    h.dispose()
  }
})

test('P4.5 removing the addition live returns the row to resting; the five presets are still there', async () => {
  const { h, sdk, box } = await ready(ADDED)
  sdk.fake.emit(compacting('a'))
  await h.advance(1500)
  assert.equal(state(h, 'SA'), 'compacting_seen')
  box.settings = {}
  box.mtime = 2
  await h.advance(12_000)
  assert.equal(state(h, 'SA'), 'resting', 'the state is gone; compacting falls through to resting (O2c.4)')
  busy(sdk, { a: true })
  sdk.fake.emit({ type: 'message.start', session_id: 'a', payload: {} })
  await h.advance(1500)
  assert.equal(state(h, 'SA'), 'working')
  h.dispose()
})

test('P4.6 a preset removed in config (null) stays removed on the Desktop: its signal falls through', async () => {
  const { h, sdk } = await ready({ states: { working: null } })
  busy(sdk, { a: true })
  sdk.fake.emit({ type: 'message.start', session_id: 'a', payload: {} })
  await h.advance(1500)
  assert.equal(state(h, 'SA'), 'resting')
  assert.equal(stripText(h), 'resting')
  h.dispose()
})
