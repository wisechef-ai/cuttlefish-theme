// The marks: one small picture per state, for a sidebar row (S) and for the status strip (M, the same mark at STRIP_K).
// Pure: same input, same picture, bit for bit. (The chat's own skin is painted elsewhere: see ../skin/.)
import { GLYPH_H, GLYPH_W, glyphExtras, glyphOf, STRIP_K, type GlyphExtra, type Shape } from './glyph.ts'
import { palette, type Palette } from './ink.ts'
import type { Dot, SwatchInput } from './types.ts'

/** What a mark is drawn with: the pigment's colour, and the shape's paint at the mark's scale (`k`). */
function shapeOf(e: GlyphExtra, pal: Palette, k: number): Shape {
  const colour = pal[e.pigment]
  const paint: Record<string, number | string> = e.stroke !== undefined
    ? { fill: 'none', stroke: colour, 'stroke-width': e.stroke * k, 'stroke-linejoin': 'miter' }
    : { fill: colour, 'fill-opacity': e.alpha ?? 1 }
  const geometry: Record<string, number | string> = e.k === 'rect'
    ? { x: (e.x ?? 0) * k, y: (e.y ?? 0) * k, width: (e.w ?? 0) * k, height: (e.h ?? 0) * k, rx: (e.rx ?? 0) * k }
    : e.k === 'ellipse'
      ? { cx: (e.cx ?? 0) * k, cy: (e.cy ?? 0) * k, rx: (e.rx ?? 0) * k, ry: (e.ry ?? 0) * k }
      : { d: (e.d ?? '').replace(/-?\d*\.?\d+/g, m => String(Number(m) * k)) }
  return { tag: e.k, attrs: { ...geometry, ...paint }, above: e.above === true }
}

/** A mark at scale k (1: the row swatch, 24×16; STRIP_K: the status strip, 21×14). Always solid: the intensity dial is the
 *  skin's, and a faint mark would be an unreadable one. */
function renderMark(input: SwatchInput, k: number): { dots: Dot[]; width: number; height: number; extras: Shape[] } {
  const pal = palette(input.hueDeg, input.ground)
  const dots = glyphOf(input.pattern.base).map((g): Dot => ({
    x: g.x * k, y: g.y * k, r: g.r * k, color: pal[g.pigment], alpha: 1,
    role: g.pigment === 'spot' ? 'eyespot' : 'organ',
  }))
  const extras = glyphExtras(input.pattern.base).map(e => shapeOf(e, pal, k))
  return { dots, width: GLYPH_W * k, height: GLYPH_H * k, extras }
}

/** The sidebar row swatch: the state's mark in the session's hue, legible at a glance. */
export function renderSwatch(input: SwatchInput): { dots: Dot[]; width: number; height: number; extras: Shape[] } {
  return renderMark(input, 1)
}

/** The status-bar strip: the same mark at ×0.875, once, beside its words. */
export function renderStrip(input: SwatchInput): { dots: Dot[]; width: number; height: number; extras: Shape[] } {
  return renderMark(input, STRIP_K)
}
