// The painter: one body per seed, five patterns, calm under the text, and nothing it needs from outside itself.
import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import vm from 'node:vm'
import { hexToRgb, rgbToOklab } from '../../src/domain/index.ts'
import { CLOUD_PERIOD, SKIN_PATTERNS, skinEngine, type SkinContext, type SkinLayer, type SkinParams } from '../../src/skin/paint.ts'
import { pigments } from '../../src/skin/pigments.ts'
import { workerSource } from '../../src/skin/render.ts'

const W = 1160, H = 900, COLUMN = 760, SIDE = (W - COLUMN) / 2
interface Sac { x: number; y: number; area: number; ink: string; alpha: number }

/** A context that keeps every sac (ellipse or small rect) and every gradient stop. */
function recorder(): { ctx: SkinContext; sacs: Sac[]; stops: string[]; edgesPerPath: number } {
  const out = { sacs: [] as Sac[], stops: [] as string[], edgesPerPath: 0 }
  let path = 0
  const add = (x: number, y: number, area: number): void => {
    path += 1
    out.edgesPerPath = Math.max(out.edgesPerPath, path)
    if (typeof ctx.fillStyle === 'string') out.sacs.push({ x, y, area, ink: ctx.fillStyle, alpha: ctx.globalAlpha })
  }
  const gradient = () => ({ addColorStop: (at: number, color: string) => { out.stops.push(`${at.toFixed(4)} ${color}`) } })
  const ctx: SkinContext = {
    fillStyle: '', globalAlpha: 1, beginPath: () => { path = 0 }, moveTo() {}, fill() {},
    rect: (x, y, w, h) => add(x + w / 2, y + h / 2, w * h), ellipse: (x, y, rx, ry) => add(x, y, Math.PI * rx * ry),
    createRadialGradient: gradient, createLinearGradient: gradient,
  }
  return Object.assign(out, { ctx })
}
const params = (over: Partial<SkinParams> = {}): SkinParams => ({
  ...pigments(195, '#070a10'), seed: 7, pattern: 0, gain: 1, density: 1, scale: 1, column: COLUMN, landing: 0, dock: 96, ...over,
})
function paint(over: Partial<SkinParams> = {}, layer: SkinLayer = 'pattern', engine = skinEngine()) {
  const r = recorder()
  engine.skin(r.ctx, W, H, params(over), layer)
  return r
}
/** Ink laid down, per 100 px² of the region. */
const ink = (sacs: Sac[], x0: number, x1: number, y0 = 0, y1 = H - 200): number =>
  sacs.filter(s => s.x >= x0 && s.x < x1 && s.y >= y0 && s.y < y1).reduce((n, s) => n + s.area * s.alpha, 0) / ((x1 - x0) * (y1 - y0)) * 100
const place = (s: Sac): string => `${s.x.toFixed(2)},${s.y.toFixed(2)}`

test('the same look paints the same skin, call after call and engine after engine; another seed is another body', () => {
  const engine = skinEngine(), a = paint({}, 'pattern', engine).sacs
  assert.ok(a.length > 5000)
  assert.deepEqual(paint({}, 'pattern', engine).sacs, a)
  assert.deepEqual(paint().sacs, a)
  assert.notDeepEqual(paint({ seed: 8 }).sacs, a)
})

test('a state never moves a sac: every pattern opens the same body', () => {
  const body = new Set(paint({}, 'open').sacs.map(place))
  for (const pattern of SKIN_PATTERNS.keys()) assert.ok(paint({ pattern }).sacs.every(s => body.has(place(s))), SKIN_PATTERNS[pattern])
})

test('text lies on calm skin: the middle of the reading column carries under half the ink of the gutters, in every pattern', () => {
  for (const pattern of [0, 1, 2]) {
    const { sacs } = paint({ pattern }), text = ink(sacs, SIDE + 160, W - SIDE - 160), gutter = ink(sacs, 0, SIDE - 60)
    assert.ok(text < gutter / 2, `${SKIN_PATTERNS[pattern]}: ${text.toFixed(1)} vs ${gutter.toFixed(1)}`)
  }
})

test('the skin sinks under the composer: nothing is painted on its floor, and all of it on a landing', () => {
  const floor = (s: Sac): boolean => Math.abs(s.x - W / 2) < COLUMN / 2 && s.y > H - 90
  assert.equal(paint().sacs.filter(floor).length, 0)
  assert.ok(paint({ landing: 1, dock: 0 }).sacs.filter(floor).length > 100)
})

test('the patterns differ where it counts: an error is pale, zebra has bare gaps, only the eyespot has a pupil', () => {
  const p = params(), of = (name: (typeof SKIN_PATTERNS)[number]): Sac[] => paint({ pattern: SKIN_PATTERNS.indexOf(name) }).sacs
  assert.deepEqual([...new Set(of('blanch').map(s => s.ink))], [p.pale], 'blanch: no identity colour is left')
  assert.ok(!of('mottle').some(s => s.ink === p.pale))
  assert.ok(of('eyespot').some(s => s.ink === p.pin) && !of('mottle').some(s => s.ink === p.pin))
  const spread = (sacs: Sac[]): number => { // how unevenly the gutter is inked, tile by tile
    const tiles = Array.from({ length: 20 }, (_, i) => ink(sacs, 0, 60, i * 35, i * 35 + 35)), mean = tiles.reduce((a, b) => a + b) / 20
    return Math.sqrt(tiles.reduce((a, b) => a + (b - mean) ** 2, 0) / 20) / mean
  }
  assert.ok(spread(of('zebra')) > 2 * spread(paint({}, 'open').sacs))
})

test('the dials: intensity 0 paints nothing, more is louder; density opens the sacs further', () => {
  assert.equal(paint({ gain: 0 }).sacs.length, 0)
  const all = (o: Partial<SkinParams>): number => ink(paint(o).sacs, 0, W)
  assert.ok(all({ gain: 0.5 }) < all({}) && all({}) < all({ gain: 1.3 }))
  assert.ok(all({ gain: 1.3 }) < all({ gain: 1.7 }) && all({ gain: 1.7 }) < all({ gain: 2 }), 'the whole 0..2 of the intensity dial does something')
  assert.ok(all({ density: 0.6 }) < all({}) && all({}) < all({ density: 1.4 }))
})

test('no path holds more than 32 sacs: the rasteriser takes seconds, not milliseconds, over one giant path', () => {
  assert.ok(paint({ pattern: 2 }).edgesPerPath <= 32)
})

test('the cloud mask closes on itself, so sliding it shows no seam', () => {
  const r = recorder()
  skinEngine().cloud(r.ctx, 8, 7) // two strips
  const strips = r.stops.length / 2, first = r.stops.slice(0, strips)
  assert.equal(first[0].split(' ')[1], first[strips - 1].split(' ')[1])
  assert.ok(new Set(first.map(s => s.split(' ')[1])).size > 10, 'and there is a cloud in it')
  assert.ok(skinEngine.toString().includes(`PERIOD = ${CLOUD_PERIOD}`), 'the painter cannot import the constant: it must agree with it')
})

test('the worker script stands alone: it draws with nothing but a worker\'s own globals', async () => {
  const sent: Array<{ id: number; blob?: unknown; error?: string }> = [], r = recorder()
  class OffscreenCanvas {
    getContext() { return Object.assign(r.ctx, { scale() {} }) }
    async convertToBlob() { return 'png' }
  }
  const scope = vm.createContext({ OffscreenCanvas, performance, postMessage: (m: never) => sent.push(m) }) as { onmessage(e: unknown): Promise<void> }
  vm.runInContext(workerSource(), scope as never)
  await scope.onmessage({ data: { id: 3, layer: 'pattern', width: W, height: H, dpr: 1, params: params() } })
  assert.equal(sent[0].error, undefined)
  assert.equal(sent[0].blob, 'png')
  assert.equal(r.sacs.length, paint().sacs.length)
})

test('pigments: ordered away from the ground on dark and on light, and the pale one is grey', () => {
  const L = (hex: string): number => rgbToOklab(hexToRgb(hex)).L
  for (const [ground, dir] of [['#070a10', 1], ['#f3f2ee', -1]] as const) for (const hue of [20, 110, 195, 330]) {
    const p = pigments(hue, ground), step = (hex: string): number => dir * (L(hex) - L(ground))
    assert.ok(0.1 < step(p.deep) && step(p.deep) < step(p.mid) && step(p.mid) < step(p.bright), `${ground} ${hue}`)
    const grey = rgbToOklab(hexToRgb(p.pale))
    assert.ok(Math.hypot(grey.a, grey.b) < 0.02)
  }
})
