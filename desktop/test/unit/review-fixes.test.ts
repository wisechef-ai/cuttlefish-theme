// Regressions found in review: behaviours the first build got wrong or never pinned.
import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { DEFAULT_SETTINGS, initialFeed, patternOf, reduceFeed, resolveSettings, signalsOf } from '../../src/domain/index.ts'

const NAMES = ['__proto__', 'constructor', 'prototype', 'toString', 'valueOf', 'hasOwnProperty', 'isPrototypeOf']

test('F2 prototype-named event kinds, runtime ids and stored ids are ignored or handled as plain ids, never thrown', () => {
  const base = initialFeed()
  for (const k of NAMES) {
    assert.deepEqual(reduceFeed(base, { kind: k, t: 1, payload: {} }), base, `kind ${k} must be an unknown kind`)
    const evs = [
      { kind: 'plugin.cuttlefish-theme.needs_you', t: 1, payload: { session_id: k, request_id: 'r', active: true } },
      { kind: 'plugin.cuttlefish-theme.error', t: 1, payload: { session_id: k, retryable: false } },
      { kind: 'state', t: 1, session: k, payload: { stored_session_id: 's', busy: true } },
      { kind: 'message.start', t: 1, session: k, payload: {} },
      { kind: 'message.complete', t: 1, session: k, payload: { status: 'complete' } },
      { kind: 'tool.start', t: 1, session: k, payload: { tool_call_id: 'a' } },
      { kind: 'subagent.start', t: 1, session: k, payload: {} },
      { kind: 'active_list', t: 1, payload: { sessions: [{ id: k, session_key: k, status: 'waiting' }] } },
    ]
    let m = base
    for (const e of evs) assert.doesNotThrow(() => { m = reduceFeed(m, e) }, `${k}: ${e.kind}`)
    assert.doesNotThrow(() => signalsOf(m, k))
    assert.equal(typeof m, 'object')
  }
  // a fresh, unrelated prototype-named stored id has no signals but idle
  assert.deepEqual([...signalsOf(base, 'toString')], [])
})

test('F3 a state may not point at an inherited name; patternOf then cannot throw for any resolved state', () => {
  for (const k of NAMES) {
    const r = resolveSettings({ states: { x: { when: 'busy', pattern: k, priority: 3 }, resting: { pattern: k } } })
    assert.ok(r.warnings.some(w => w.code === 'unknown' && w.path.endsWith('pattern')), `${k}: no unknown-pattern warning`)
    assert.equal(r.settings.states.x, undefined, `${k}: state with an undefined pattern must be dropped`)
    assert.equal(r.settings.states.resting.pattern, DEFAULT_SETTINGS.states.resting.pattern)
    for (const s of Object.keys(r.settings.states)) assert.doesNotThrow(() => patternOf(r.settings, s), `${k}/${s}`)
    // a state NAMED like a prototype member is a new state (needs its own fields), not a phantom preset
    const n = resolveSettings({ states: { [k]: { when: 'busy', pattern: 'clouds' } } })
    if (k !== '__proto__' && k !== 'constructor' && k !== 'prototype') {
      assert.equal(Object.hasOwn(n.settings.states, k), false, `${k}: a new state without priority is dropped`)
      assert.ok(n.warnings.some(w => w.path === `states.${k}.priority`), `${k}: priority missing warning`)
    }
    const pat = resolveSettings({ patterns: { [k]: { density: 0.5 } } })
    if (!['__proto__', 'constructor', 'prototype'].includes(k)) assert.ok(pat.warnings.some(w => w.path === `patterns.${k}.base`), `${k}: new pattern needs a base`)
  }
})
