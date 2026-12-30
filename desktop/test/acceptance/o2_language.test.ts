// ACCEPTANCE CONTRACT — O2: the colour-pattern language at mark size. Identity is the hue, state is the picture.
// The skin behind the chat is held to the same language in o2_skin.test.ts.
import { strict as assert } from 'node:assert'
import { test } from 'node:test'

import { GROUNDS, PRESETS, ROOTS } from './corpus.ts'
import { type Dot, dotDeltaL, hueDistance, lchOf, lightnessStats, meanChroma, spotRatios } from './instruments.ts'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Domain = any
const loaded: { mod?: Domain; err?: unknown } = {}
try { loaded.mod = await import('../../src/domain/index.ts') } catch (e) { loaded.err = e }
const D = (): Domain => {
  if (!loaded.mod) throw new Error(`desktop/src/domain/index.ts did not load: ${String(loaded.err)}`)
  return loaded.mod
}

const hueFor = (root: string): number => D().allocate(root, []).hue_deg

test('O2.5 identities: hues stay in [110°, 340°) (never amber/red) and 20 live sessions get 20 distinct hues', () => {
  const held: number[] = []
  const hues: number[] = []
  for (const root of ROOTS) {
    const a = D().allocate(root, held)
    assert.ok(a.hue_deg >= 110 && a.hue_deg < 340, `${root}: hue ${a.hue_deg} outside [110, 340)`)
    assert.equal(a.crowded, false)
    held.push(a.slot)
    hues.push(a.hue_deg)
  }
  assert.equal(new Set(held).size, 20, 'slots collide')
  const two = [D().allocate(ROOTS[0], []), D().allocate(ROOTS[1], [D().allocate(ROOTS[0], []).slot])]
  assert.ok(hueDistance(two[0].hue_deg, two[1].hue_deg) >= 30, 'two live sessions must be told apart by hue (≥ 30°)')
  assert.equal(D().allocate(ROOTS[3], []).slot, D().allocate(ROOTS[3], []).slot, 'deterministic')
  assert.throws(() => D().allocate('', []), 'an empty lineage root is refused, never guessed')
})

test('O2.9 the swatch and the strip speak the same language at their own scale', () => {
  const s = D().DEFAULT_SETTINGS
  for (const which of ['renderSwatch', 'renderStrip'] as const) {
    for (const root of ROOTS.slice(0, 10)) {
      for (const ground of GROUNDS) {
        const ink = new Map<string, number[]>()
        for (const p of PRESETS) {
          const out = D()[which]({ seed: root, hueDeg: hueFor(root), ground, pattern: D().patternOf(s, p) })
          const maxW = which === 'renderSwatch' ? 28 : 64
          assert.ok(out.width <= maxW && out.height <= 16, `${which} ${out.width}×${out.height} too big`)
          for (const d of out.dots) {
            assert.ok(d.x - d.r >= -0.5 && d.x + d.r <= out.width + 0.5 && d.y - d.r >= -0.5 && d.y + d.r <= out.height + 0.5,
              `${which} dot leaves its box`)
          }
          const lit = lightnessStats(out.dots, ground)
          assert.ok(lit.mean >= 0.08, `${which}/${p}@${ground}: mean ΔL ${lit.mean.toFixed(3)} — a row swatch must be visible`)
          if (p === 'error') assert.ok(meanChroma(out.dots) <= 0.03, `${which} error must blanch`)
          else {
            const organs = out.dots.filter((d: Dot) => d.role === 'organ' && d.alpha > 0)
            const worst = Math.max(...organs.map((d: Dot) => hueDistance(lchOf(d.color).h, hueFor(root))))
            assert.ok(worst <= 10, `${which}/${p}: hue drift ${worst}`)
          }
          if (p === 'finished_unseen') assert.ok(spotRatios(out.dots).first >= 2, `${which} eye-spot missing`)
          // ink per organ slot in a canonical order: comparable across presets because organs never move
          ink.set(p, [...out.dots].sort((a: Dot, b: Dot) => a.x - b.x || a.y - b.y).map((d: Dot) => dotDeltaL(d, ground) * d.r * d.r))
        }
        for (let i = 0; i < PRESETS.length; i++) {
          for (let j = i + 1; j < PRESETS.length; j++) {
            const a = ink.get(PRESETS[i])!, b = ink.get(PRESETS[j])!
            const n = Math.max(a.length, b.length)
            let diff = 0, tot = 0
            for (let k = 0; k < n; k++) { diff += Math.abs((a[k] ?? 0) - (b[k] ?? 0)); tot += Math.max(a[k] ?? 0, b[k] ?? 0) }
            assert.ok(diff >= 0.2 * tot, `${which} ${PRESETS[i]} vs ${PRESETS[j]} @${ground}/${root}: only ${(100 * diff / tot).toFixed(1)}% different`)
          }
        }
      }
    }
  }
})
