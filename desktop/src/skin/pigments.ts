// The skin's pigments for one identity hue on one ground. The hue is the session; everything else is fixed distance from
// the ground, so the skin sits equally deep on any theme. The warm umber sac is the same in every session (the animal's own
// ink): it carries no identity and no state.
import { hexToRgb, oklchToHex, rgbToOklab } from '../domain/index.ts'
import type { SkinLook } from './render.ts'

export type Pigments = Pick<SkinLook, 'deep' | 'mid' | 'bright' | 'umber' | 'pin' | 'pale' | 'sheen' | 'light'>

const cache = new Map<string, Pigments>()

export function pigments(hue: number, ground: string): Pigments {
  const key = `${hue}|${ground}`
  const hit = cache.get(key)
  if (hit !== undefined) return hit
  const g = rgbToOklab(hexToRgb(ground)).L, light = g >= 0.5
  const at = (step: number, c: number, h: number): string => oklchToHex(Math.min(0.97, Math.max(0.04, g + step)), c, (h + 360) % 360)
  const made: Pigments = light
    ? { deep: at(-0.165, 0.065, hue), mid: at(-0.255, 0.09, hue - 12), bright: at(-0.365, 0.11, hue + 18), umber: at(-0.20, 0.05, 70), pin: at(-0.66, 0.04, hue), pale: at(-0.185, 0.006, hue), sheen: at(-0.145, 0.08, hue + 30), light: 1 }
    : { deep: at(0.24, 0.075, hue), mid: at(0.36, 0.10, hue - 12), bright: at(0.60, 0.085, hue + 18), umber: at(0.38, 0.075, 58), pin: at(-0.02, 0.02, hue), pale: at(0.56, 0.01, hue), sheen: at(0.41, 0.12, hue + 30), light: 0 }
  if (cache.size > 256) cache.clear()
  cache.set(key, made)
  return made
}
