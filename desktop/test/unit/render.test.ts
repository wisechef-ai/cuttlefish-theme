// The renderer: draws once, forgets the oldest, gives everything back.
import { strict as assert } from 'node:assert'
import { beforeEach, test } from 'node:test'
import type { SkinLook } from '../../src/skin/render.ts'

interface FakeWorker { jobs: Array<{ id: number; layer: string }>; live: boolean; answer(job: unknown, data?: unknown): void }
const hostPath = './host.mjs'
const { workers } = await import(hostPath) as { workers: { made: FakeWorker[]; auto: boolean } }
const { createRenderer, SPARE_BYTES } = await import('../../src/skin/render.ts')

const live = new Set<string>()
const make = URL.createObjectURL, drop = URL.revokeObjectURL
URL.createObjectURL = blob => { const url = make.call(URL, blob); live.add(url); return url }
URL.revokeObjectURL = url => { live.delete(url); drop.call(URL, url) }
const look = (seed: number, pattern = 0) => ({ seed, pattern }) as SkinLook
const room = { width: 1000, height: 800, column: 760, dock: 96, landing: 0, dpr: 1 }

beforeEach(() => { workers.made.length = 0; workers.auto = false; live.clear() })

test('one look is one job; ready is announced; the cloud mask is shared by every pattern of a session', () => {
  let ready = 0
  const r = createRenderer(() => { ready += 1 }), [w] = workers.made
  assert.equal(r.get(look(1), room, 'pattern'), null)
  assert.equal(r.get(look(1), room, 'pattern'), null)
  assert.equal(w.jobs.length, 1, 'asked twice, drawn once')
  w.answer(w.jobs[0])
  assert.equal(ready, 1)
  assert.match(r.get(look(1), room, 'pattern')!, /^blob:/)
  r.get(look(1, 0), room, 'cloud')
  r.get(look(1, 2), { ...room, dock: 128 }, 'cloud')
  assert.equal(w.jobs.length, 2)
  r.dispose()
})

test('a skin that cannot be drawn is reported once and not retried', () => {
  const warn = console.warn, said: unknown[] = []
  console.warn = (...a: unknown[]) => { said.push(a) }
  try {
    const r = createRenderer(() => assert.fail('nothing is ready')), [w] = workers.made
    r.get(look(1), room, 'pattern')
    w.answer(w.jobs[0], { error: 'no canvas' })
    assert.equal(r.get(look(1), room, 'pattern'), null)
    assert.deepEqual([w.jobs.length, said.length], [1, 1])
    r.dispose()
  } finally { console.warn = warn }
})

test('spare skins are bounded in bytes, oldest first; one that is still shown is never revoked; dispose gives everything back', () => {
  const r = createRenderer(() => {}), [w] = workers.made
  const draw = (seed: number): string => {
    r.get(look(seed), room, 'pattern')
    w.answer(w.jobs.at(-1), { blob: Object.defineProperty(new Blob(['x']), 'size', { value: SPARE_BYTES / 4 }) })
    return r.get(look(seed), room, 'pattern')!
  }
  const urls = Array.from({ length: 10 }, (_, i) => draw(i)) // number 0 is on screen and never asked for again
  r.prune(url => url === urls[0])
  assert.deepEqual(urls.map(u => live.has(u)), [true, false, false, false, false, false, true, true, true, true])
  assert.equal(r.get(look(0), room, 'pattern'), urls[0])
  assert.equal(r.get(look(1), room, 'pattern'), null, 'a forgotten one is drawn again')
  r.dispose()
  assert.equal(live.size, 0)
  assert.equal(w.live, false)
})

test('a worker that dies is said once, and nothing more is queued for it', () => {
  const warn = console.warn, said: unknown[] = []
  console.warn = (...a: unknown[]) => { said.push(a) }
  try {
    const r = createRenderer(() => assert.fail('nothing is ready')), w = workers.made[0] as FakeWorker & { onerror(e: unknown): void }
    r.get(look(1), room, 'pattern')
    w.onerror({ message: 'blocked by policy' })
    for (let i = 0; i < 5; i++) assert.equal(r.get(look(i), room, 'pattern'), null)
    assert.deepEqual([w.jobs.length, said.length, w.live], [1, 1, false])
    r.dispose()
  } finally { console.warn = warn }
})
