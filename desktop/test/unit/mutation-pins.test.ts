// Unit: mutation pins. Each test here kills a specific mutant that survived a mutation run: behaviours that were true of the domain but that no earlier test could
// DISTINGUISH from a near-miss — exact stream values, exact range boundaries, tie-break
// order, junk-key purity, buffer caps, and golden digests of the marks.
import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { blake2b, seededStream, utf8 } from '../../src/domain/blake2b.ts'
import { initialFeed, knownSessions, reduceFeed, signalsOf, type FeedInput } from '../../src/domain/feed.ts'
import { allocate, DEFAULT_SETTINGS, hueDistance, hueOfSlot, patternOf, renderStrip, renderSwatch, resolveSettings, stateFor } from '../../src/domain/index.ts'
import { GROUNDS, ROOTS } from '../acceptance/corpus.ts'

const ev = (kind: string, session: string | null, payload: Record<string, unknown> | null, t = 0): FeedInput =>
  ({ kind, t, session, payload })

test('seededStream: the first eight draws are pinned exactly (the reproducibility contract)', () => {
  const next = seededStream('cuttlefish-test-seed', 'cloud-ink')
  const draws: number[] = []
  for (let i = 0; i < 8; i++) draws.push(next())
  assert.deepEqual(draws.map(d => d.toFixed(9)), [
    '0.082596206', '0.350804601', '0.152384750', '0.545330347',
    '0.396200533', '0.072732081', '0.360761559', '0.855772481',
  ])
})

test('the unmapped-runtime buffer is capped at exactly 64 buffered events', () => {
  let m = initialFeed()
  for (let i = 0; i < 70; i++) m = reduceFeed(m, ev('message.complete', 'rt-x', {}, i))
  assert.equal((m.buffered['rt-x'] ?? []).length, 64)
})

test('status.update raises compacting only for kind "compacting"', () => {
  let m = initialFeed()
  m = reduceFeed(m, ev('state', 'rt-1', { gateway: 'open' }))
  m = reduceFeed(m, ev('session.info', 'rt-1', { stored_session_id: 's1' }))
  m = reduceFeed(m, ev('status.update', 'rt-1', { kind: 'other' }))
  assert.ok(!signalsOf(m, 's1').has('compacting'))
  m = reduceFeed(m, ev('status.update', 'rt-1', { kind: 'compacting' }))
  assert.ok(signalsOf(m, 's1').has('compacting'))
})

test('a busy snapshot without a session id leaves no junk keys behind', () => {
  let m = initialFeed()
  m = reduceFeed(m, ev('state', 'rt-1', { gateway: 'open' }))
  m = reduceFeed(m, ev('state', null, { gateway: 'open', busy: true }))
  assert.deepEqual(knownSessions(m), [])
  assert.deepEqual(Object.keys(m.busyRt), [])
})

test('needs_you: resolving one of two open requests keeps the other open', () => {
  let m = initialFeed()
  m = reduceFeed(m, ev('state', 'rt-1', { gateway: 'open' }))
  for (const q of ['q1', 'q2']) m = reduceFeed(m, ev('plugin.cuttlefish-theme.needs_you', null, { session_id: 's1', request_id: q, active: true }))
  m = reduceFeed(m, ev('plugin.cuttlefish-theme.needs_you', null, { session_id: 's1', request_id: 'q2', active: false }))
  assert.ok(signalsOf(m, 's1').has('needs_input'), 'q1 must survive q2 resolving')
  m = reduceFeed(m, ev('plugin.cuttlefish-theme.needs_you', null, { session_id: 's1', request_id: 'q1', active: false }))
  assert.ok(!signalsOf(m, 's1').has('needs_input'))
})

test('range endpoints are inclusive: intensity 2 and a 24-char label are accepted', () => {
  const a = resolveSettings({ intensity: 2 })
  assert.equal(a.settings.intensity, 2)
  assert.equal(a.warnings.filter(w => w.path === 'intensity').length, 0)
  const b = resolveSettings({ states: { working: { label: 'x'.repeat(24) } } })
  assert.equal(b.settings.states.working.label, 'x'.repeat(24))
  assert.equal(b.warnings.filter(w => w.path === 'states.working.label').length, 0)
  const c = resolveSettings({ states: { working: { label: 'x'.repeat(25) } } })
  assert.equal(c.settings.states.working.label, 'working')
  assert.ok(c.warnings.some(w => w.path === 'states.working.label' && w.code === 'range'))
})

test('a partial preset keeps its own defaults: resting keeps the empty label, working keeps its pattern', () => {
  const a = resolveSettings({ states: { resting: { when: 'idle' } } })
  assert.equal(a.settings.states.resting.label, '')
  const b = resolveSettings({ states: { working: {} } })
  assert.equal(b.settings.states.working.pattern, 'clouds')
  assert.equal(b.settings.states.working.priority, 60)
})

test('a new state with a junk priority is dropped whole; a preset keeps its own', () => {
  const a = resolveSettings({ states: { night: { when: 'idle', pattern: 'mottle', priority: 'junk' } } })
  assert.equal(a.settings.states.night, undefined, 'a new state with a bad priority dies')
  assert.ok(a.warnings.some(w => w.path === 'states.night.priority'))
  const b = resolveSettings({ states: { working: { priority: 'junk' } } })
  assert.equal(b.settings.states.working.priority, 60, 'a preset keeps its own priority')
})

test('stateFor breaks priority ties alphabetically regardless of definition order', () => {
  const s = resolveSettings({
    states: {
      zz_first: { when: 'busy', pattern: 'mottle', priority: 500, label: '' },
      aa_second: { when: 'busy', pattern: 'zebra', priority: 500, label: '' },
    },
  }).settings
  assert.equal(stateFor(s, new Set(['busy'])), 'aa_second')
})

test('hueDistance is the shortest angular distance, in either direction', () => {
  assert.equal(hueDistance(350, 10), 20)
  assert.equal(hueDistance(10, 350), 20)
  assert.equal(hueDistance(180, 0), 180)
  assert.equal(hueDistance(110, 340), 130)
})

test('hueOfSlot names the exact legal range in its rejection', () => {
  assert.throws(() => hueOfSlot(20), /0\.\.19/)
})

test('swatch and strip radii are exactly their tuned deterministic ranges', () => {
  const hue = allocate(ROOTS[0], []).hue_deg
  const radii = (dots: { r: number; alpha: number }[]): number[] =>
    dots.filter(d => d.alpha > 0).map(d => d.r).sort((a, b) => a - b)
  const sw = radii(renderSwatch({ seed: ROOTS[0], hueDeg: hue, ground: GROUNDS[0], pattern: patternOf(DEFAULT_SETTINGS, 'working') }).dots)
  // the cloud lobes are 3.3/4.4/3.1
  assert.equal(sw[0].toFixed(3), '3.100', 'the working mark: smallest lobe')
  assert.equal(sw[sw.length - 1].toFixed(3), '4.400', 'the working mark: largest lobe')
  const st = radii(renderStrip({ seed: ROOTS[0], hueDeg: hue, ground: GROUNDS[0], pattern: patternOf(DEFAULT_SETTINGS, 'working') }).dots)
  assert.equal(st.length, 3, 'the strip carries the glyph once')
  assert.equal(st[0].toFixed(3), '2.712')
  assert.equal(st[st.length - 1].toFixed(3), '3.850')
})


test('needs_you: after one of two requests resolves, the record holds exactly the other id', () => {
  let m = initialFeed()
  m = reduceFeed(m, ev('state', 'rt-1', { gateway: 'open' }))
  for (const q of ['q1', 'q2']) m = reduceFeed(m, ev('plugin.cuttlefish-theme.needs_you', null, { session_id: 's1', request_id: q, active: true }))
  m = reduceFeed(m, ev('plugin.cuttlefish-theme.needs_you', null, { session_id: 's1', request_id: 'q2', active: false }))
  assert.deepEqual(m.sessions['s1']?.needsYou, ['q1'], 'q1 alone survives q2 resolving')
})

test('focus: a runtime id resolves through storedOf, and snapshots without focus fields leave focus untouched', () => {
  let m = initialFeed()
  for (const [rt, s] of [['rt-1', 's1'], ['rt-2', 's2']] as const) {
    m = reduceFeed(m, ev('state', rt, { gateway: 'open' }))
    m = reduceFeed(m, ev('session.info', rt, { stored_session_id: s }))
  }
  m = reduceFeed(m, ev('state', 'rt-2', { gateway: 'open', focused_stored_session_id: 's2', focused_session_id: 'rt-2' }))
  assert.equal(m.focusedStored, 's2')
  // a bare state snapshot carries no focus fields: focus must not move and no junk key may appear
  m = reduceFeed(m, ev('state', 'rt-2', { gateway: 'open' }))
  assert.equal(m.focusedStored, 's2')
  assert.deepEqual(Object.keys(m.sessions).sort(), ['s1', 's2'])
  // runtime focus id alone resolves through the learned mapping
  m = reduceFeed(m, ev('state', 'rt-2', { gateway: 'open', focused_session_id: 'rt-1' }))
  assert.equal(m.focusedStored, 's1')
  // dangerous stored id + unmapped runtime id: unresolvable, so focus holds
  m = reduceFeed(m, ev('state', 'rt-2', { gateway: 'open', focused_stored_session_id: '__proto__', focused_session_id: 'rt-x' }))
  assert.equal(m.focusedStored, 's1')
  assert.deepEqual(Object.keys(m.sessions).sort(), ['s1', 's2'])
})

test('active_list: an entry with a dangerous id creates no session at all', () => {
  let m = initialFeed()
  m = reduceFeed(m, ev('state', 'rt-1', { gateway: 'open' }))
  m = reduceFeed(m, ev('active_list', null, { sessions: [{ id: 'rt-9', session_key: 's9', status: 'running' }] }))
  assert.deepEqual(knownSessions(m), ['s9'])
  m = reduceFeed(m, ev('active_list', null, { sessions: [{ id: '__proto__', session_key: 's99', status: 'running' }] }))
  assert.deepEqual(knownSessions(m), ['s9'], 'a dangerous runtime id disqualifies the whole entry')
})

test('renderSwatch golden digests: working clouds and resting mottle', () => {
  const base = { seed: ROOTS[0], hueDeg: allocate(ROOTS[0], []).hue_deg, ground: GROUNDS[0] }
  const clouds = Buffer.from(blake2b(utf8(JSON.stringify(renderSwatch({ ...base, pattern: patternOf(DEFAULT_SETTINGS, 'working') }).dots)), 32)).toString('hex')
  assert.equal(clouds, '59ba20269457688fe82eac8eed68d79322350197e168a52c66929b620c971355')
  const mottle = Buffer.from(blake2b(utf8(JSON.stringify(renderSwatch({ ...base, pattern: patternOf(DEFAULT_SETTINGS, 'resting') }).dots)), 32)).toString('hex')
  // the resting mark is the oval (re-pinned from the same input)
  assert.equal(mottle, '14869a97f01c92a69b79e976584e56e81976fe3e4d7f7799094ecb2bcc9a2e51')
})

