// ACCEPTANCE CONTRACT — O2: the skin behind the chat speaks the same language, on every identity and ground.
// The painter runs here with a recording context: what is asserted is the ink it lays down, not how it does it.
import { strict as assert } from 'node:assert'
import { test } from 'node:test'

import { GROUNDS, H, ROOTS, W } from './corpus.ts'
import { banding, type Dot, hueDistance, lchOf } from './instruments.ts'
import { lookOf, roomOf } from '../../src/adapters/panes.ts'
import { hueFor, initialView } from '../../src/adapters/view.ts'
import { SKIN_PATTERNS, skinEngine, type SkinContext } from '../../src/skin/paint.ts'
import { pigments } from '../../src/skin/pigments.ts'

const COLUMN = 760
const room = roomOf({ sessionId: 'a', width: W, height: H, composer: { top: H - 96, width: COLUMN }, landing: false }, 1)
const engine = skinEngine()

/** The skin a session with this id wears in this pattern, as dots. */
function skin(root: string, ground: string, pattern: (typeof SKIN_PATTERNS)[number], gain = 1): Dot[] {
  const v = initialView({ ground, reducedMotion: false }, { load: () => null, save() {} })
  const dots: Dot[] = []
  const add = (x: number, y: number, area: number): void => {
    if (typeof ctx.fillStyle === 'string') dots.push({ x, y, r: Math.sqrt(area / Math.PI), color: ctx.fillStyle, alpha: ctx.globalAlpha, role: 'organ' })
  }
  const gradient = () => ({ addColorStop() {} })
  const ctx: SkinContext = {
    fillStyle: '', globalAlpha: 1, beginPath() {}, moveTo() {}, fill() {},
    rect: (x, y, w, h) => add(x + w / 2, y + h / 2, w * h), ellipse: (x, y, rx, ry) => add(x, y, Math.PI * rx * ry),
    createRadialGradient: gradient, createLinearGradient: gradient,
  }
  engine.skin(ctx, W, H, { ...lookOf(v, root), pattern: SKIN_PATTERNS.indexOf(pattern), gain, column: room.column, landing: 0, dock: room.dock }, 'pattern')
  return dots
}
const ink = (dots: readonly Dot[]): number => dots.reduce((n, d) => n + d.alpha * d.r * d.r, 0)
/** How unevenly the ink lies over the two gutters, tile by tile: a figure is uneven, plain skin is not. */
function relief(dots: readonly Dot[]): number {
  const sums = new Map<string, number>()
  for (const d of dots) {
    if ((d.x > 200 && d.x < W - 200) || d.y > H - 220) continue
    const tile = `${Math.floor(d.x / 40)},${Math.floor(d.y / 40)}`
    sums.set(tile, (sums.get(tile) ?? 0) + d.alpha * d.r * d.r)
  }
  const tiles = [...sums.values()], mean = tiles.reduce((a, b) => a + b, 0) / tiles.length
  return Math.sqrt(tiles.reduce((a, b) => a + (b - mean) ** 2, 0) / tiles.length) / mean
}

test('O2.1 every pattern shows its own sign, on every identity and ground (20 x 3)', () => {
  for (const ground of GROUNDS) for (const root of ROOTS) {
    const where = `${ground}/${root}`
    const v = initialView({ ground, reducedMotion: false }, { load: () => null, save() {} })
    const p = pigments(hueFor(v, root), ground)
    const inks = (dots: readonly Dot[]): Set<string> => new Set(dots.map(d => d.color))
    const [rest, work, need, error, eye] = SKIN_PATTERNS.map(name => skin(root, ground, name))
    assert.deepEqual([...inks(error)], [p.pale], `${where}: an error keeps some other colour`)
    for (const [name, dots] of Object.entries({ rest, work, need, eye })) assert.ok(!inks(dots).has(p.pale), `${where}: ${name} looks blanched`)
    assert.ok(eye.some(d => d.color === p.pin), `${where}: the eye has no pupil`)
    for (const [name, dots] of Object.entries({ rest, work, need })) assert.ok(!inks(dots).has(p.pin), `${where}: ${name} shows a pupil`)
    assert.ok(relief(need) > 1.2 * relief(work), `${where}: needs-you ${relief(need).toFixed(2)} is no bolder than working ${relief(work).toFixed(2)}`)
    assert.ok(ink(need) > 3 * ink(work), `${where}: needs-you is not the loud one`)
    assert.ok(ink(rest) > 1.7 * ink(work), `${where}: between clouds the working skin must be low`)
  }
})

test('O2.2 hue is identity: the body pigments stay by the session hue; a blanched skin has none', () => {
  for (const ground of GROUNDS) for (const root of ROOTS) {
    const v = initialView({ ground, reducedMotion: false }, { load: () => null, save() {} })
    const hue = hueFor(v, root), p = pigments(hue, ground)
    // the deep tone is most of the skin; the bright one is a sparse, near-white highlight that the sRGB gamut bends
    for (const [tone, most] of [[p.deep, 5], [p.mid, 15], [p.bright, 30]] as const) assert.ok(hueDistance(lchOf(tone).h, hue) <= most, `${ground}/${root}: ${tone} is ${hueDistance(lchOf(tone).h, hue).toFixed(0)} degrees off ${hue}`)
    assert.ok(lchOf(p.pale).C <= 0.03, `${ground}/${root}: the pale pigment has a hue`)
  }
})

test('O2.3 a state never moves a sac and never changes the body: same places, for every pattern', () => {
  for (const root of ROOTS.slice(0, 4)) {
    const places = (name: (typeof SKIN_PATTERNS)[number]): Set<string> => new Set(skin(root, GROUNDS[0], name).map(d => `${d.x.toFixed(1)},${d.y.toFixed(1)}`))
    const need = places('zebra')
    for (const name of ['mottle', 'clouds'] as const) {
      const shared = [...places(name)].filter(k => need.has(k)).length / need.size
      assert.ok(shared > 0.8, `${root}: only ${(shared * 100).toFixed(0)}% of the zebra sacs exist in ${name}`)
    }
  }
  const [a, b] = ROOTS.map(root => skin(root, GROUNDS[0], 'mottle'))
  assert.notDeepEqual(a.map(d => d.x), b.map(d => d.x), 'two sessions share one body')
})

test('O2.4 text lies on calm skin, and nothing is painted under the composer', () => {
  const mid = (d: Dot): boolean => Math.abs(d.x - W / 2) < COLUMN / 2 - 160 && d.y < H - 220
  const edge = (d: Dot): boolean => d.x < (W - COLUMN) / 2 - 60 && d.y < H - 220
  const areaMid = (COLUMN - 320) * (H - 220), areaEdge = ((W - COLUMN) / 2 - 60) * (H - 220)
  for (const root of ROOTS.slice(0, 6)) for (const name of SKIN_PATTERNS) {
    const dots = skin(root, GROUNDS[0], name)
    const text = ink(dots.filter(mid)) / areaMid, gutter = ink(dots.filter(edge)) / areaEdge
    assert.ok(text < 0.6 * gutter, `${root}/${name}: under text ${text.toFixed(3)}, in the gutter ${gutter.toFixed(3)}`)
    assert.equal(dots.filter(d => Math.abs(d.x - W / 2) < COLUMN / 2 && d.y > H - 92).length, 0, `${root}/${name}: ink under the composer`)
  }
})

test('O2.6 intensity scales the skin; 0 switches it off', () => {
  const at = (gain: number): number => ink(skin(ROOTS[0], GROUNDS[0], 'zebra', gain))
  assert.equal(at(0), 0)
  assert.ok(at(0.5) < at(1) && at(1) < at(1.3))
})

test('O2.7 the instrument can tell: stripes read as banding, an even scatter does not', () => {
  const grid = (alpha: (x: number) => number): Dot[] => Array.from({ length: 1600 }, (_, i) => ({ x: (i % 50) * 24 + 12, y: Math.floor(i / 50) * 24 + 12, r: 3, color: '#ffffff', alpha: alpha((i % 50) * 24), role: 'organ' as const }))
  assert.ok(banding(grid(x => (Math.floor(x / 200) % 2 ? 0.05 : 0.6)), '#000000', W, H).highK > 0.5)
  assert.ok(banding(grid(() => 0.3), '#000000', W, H).highK < 0.01)
})
