// THE SKIN: the chromatophore field that lies behind a conversation, drawn once per look into a bitmap.
//
// `skinEngine` is one self-contained function on purpose: the renderer ships its source text into a worker
// (`skinEngine.toString()`), so it may use nothing from outside its body. The same function runs under node in the tests
// with a recording context. Deterministic: equal arguments paint equal pixels (the cache only saves work).
//
// How it works, like the animal. Two layers of pigment sacs (a fine one, and a sparse coarse one above it) lie over a
// soft iridescent sheen. Each sac always sits in the same place: that is identity. A pattern only says how far each sac
// is OPEN. Under the reading column the sacs contract, so text sits on calm skin.
// Motion never redraws the sacs. The skin exists twice, as its pattern and wide open, and a mask moves over the open one:
// a passing cloud is a drifting mask, a state change a ring that leaves the composer.

/** Pattern ids, in the order the painter knows them. */
export const SKIN_PATTERNS = ['mottle', 'clouds', 'zebra', 'blanch', 'eyespot'] as const

/** What one layer draws: a state's pattern, or the same skin with every sac wide open (seen only through a moving mask). */
export type SkinLayer = 'pattern' | 'open'

export interface SkinParams {
  seed: number
  /** Pattern id. */
  pattern: number
  /** The user's intensity dial times the pattern's own contrast. 1 = as designed; 2 and above = as loud as text allows. */
  gain: number
  /** The pattern's dials: how far its sacs open, and how large its figure is drawn. 1 = as designed. */
  density: number; scale: number
  /** Width of the reading column in px (centred), and 1 on a new chat's landing (only the title to read). */
  column: number; landing: number
  /** Height of the docked composer in px: core paints an opaque floor under it, so the skin fades out before its edges. */
  dock: number
  /** Pigments, opaque '#rrggbb': the identity tones deep → bright, the warm umber sac, the ink, the blanched leucophore, the sheen. */
  deep: string; mid: string; bright: string; umber: string; pin: string; pale: string; sheen: string
  /** 1 on a light ground. */
  light: number
}

export interface SkinGradient { addColorStop(at: number, color: string): void }
export interface SkinContext {
  fillStyle: unknown; globalAlpha: number
  beginPath(): void; moveTo(x: number, y: number): void; fill(): void; rect(x: number, y: number, w: number, h: number): void
  ellipse(x: number, y: number, rx: number, ry: number, turn: number, a: number, b: number): void
  createRadialGradient(x0: number, y0: number, r0: number, x1: number, y1: number, r1: number): SkinGradient
  createLinearGradient(x0: number, y0: number, x1: number, y1: number): SkinGradient
}
export interface SkinEngine {
  /** One full layer of skin. Costly (some ten thousand sacs), so it is drawn once per look and never per frame. */
  skin(ctx: SkinContext, w: number, h: number, p: SkinParams, layer: SkinLayer): void
  /** The passing cloud as a mask, `w` by CLOUD_PERIOD px, seamless top to bottom: it is only ever slid, never redrawn. */
  cloud(ctx: SkinContext, w: number, seed: number): void
}
/** The cloud mask repeats after this many px. */
export const CLOUD_PERIOD = 1240

export function skinEngine(): SkinEngine {
  const TAU = Math.PI * 2
  const LEVELS = 5
  /** Side of one square patch of skin. Patches are made once per seed and kept, so a resize only makes the new ones. */
  const PATCH = 256
  /** Per sac: x, y, relief, fine noise, size, tone, turn, stretch, wander. */
  const F = 9
  const patches = new Map<string, Float32Array>()

  const hash = (i: number, j: number, k: number): number => {
    let n = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 2147483647)) | 0
    n = Math.imul(n ^ (n >>> 13), 1274126177)
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296
  }
  const smooth = (a: number, b: number, x: number): number => {
    const u = Math.min(1, Math.max(0, (x - a) / (b - a)))
    return u * u * (3 - 2 * u)
  }
  const noise = (x: number, y: number, k: number): number => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy)
    const a = hash(xi, yi, k), b = hash(xi + 1, yi, k), c = hash(xi, yi + 1, k), d = hash(xi + 1, yi + 1, k)
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy
  }
  /** The body's own relief: noise bent by noise, so blotches come out ragged like skin and not round like clouds. */
  const relief = (x: number, y: number, k: number): number => {
    const u = x + (noise(x / 150, y / 150, k + 11) - 0.5) * 190, v = y + (noise(x / 150, y / 150, k + 12) - 0.5) * 190
    return 0.64 * noise(u / 165, v / 120, k + 3) + 0.27 * noise(u / 58, v / 46, k + 4) + 0.09 * noise(x / 21, y / 21, k + 5)
  }
  const patchAt = (px: number, py: number, seed: number): Float32Array => {
    const key = `${seed}|${px}|${py}`
    const hit = patches.get(key)
    if (hit !== undefined) return hit
    const out: number[] = []
    const layer = (pitch: number, k: number, keep: number, size: number): void => {
      const row = pitch * 0.866
      for (let r = Math.ceil((py * PATCH) / row); r * row < (py + 1) * PATCH; r++) {
        for (let c = Math.ceil((px * PATCH) / pitch); c * pitch < (px + 1) * PATCH; c++) {
          if (hash(c, r, k + 6) > keep) continue
          const x = (c + (r & 1) * 0.5 + (hash(c, r, k) - 0.5) * 0.95) * pitch, y = r * row + (hash(c, r, k + 1) - 0.5) * 0.95 * pitch
          const q = hash(c, r, k + 2), z = hash(c, r, k + 7)
          const tone = size > 5 ? (q < 0.82 ? 1 : 3) : q < 0.58 ? 0 : q < 0.915 ? 1 : q < 0.965 ? 3 : 2
          out.push(x, y, relief(x, y, seed), noise(x / 24, y / 24, seed + 8), size * (0.62 + 0.62 * z * z), tone,
            noise(x / 210, y / 210, seed + 9) * TAU, 0.68 + 0.32 * hash(c, r, k + 5), noise(x / 90, y / 130, seed + 21) - 0.5)
        }
      }
    }
    layer(7.6, seed, 0.97, 3.5)
    layer(24, seed + 100, 0.55, 6.4)
    const made = Float32Array.from(out)
    if (patches.size > 220) patches.clear()
    patches.set(key, made)
    return made
  }

  /** How far a sac at (x, y) is open under a pattern, 0..1. No sac ever shuts completely: the skin is one surface. */
  const openness = (pattern: number, x: number, y: number, n: number, m: number): number => {
    if (pattern === 1) return 0.18 + 0.12 * smooth(0.50, 0.62, n) + 0.06 * m // between clouds: low, even skin
    if (pattern === 2) {
      // zebra: bold bent stripes with crisp borders
      const s = Math.sin(((x * 0.62 + y * 0.78) / 128 + (n - 0.5) * 1.5) * TAU)
      return 0.10 + (0.70 + 0.20 * m) * smooth(-0.05, 0.16, s)
    }
    if (pattern === 3) return 0.13 + 0.34 * smooth(0.55, 0.80, m) // blanch: the sacs shut, the pale skin shows through
    // mottle: ragged blotches with crisp borders over a calm fine grain (the quiet one also carries the eye)
    return 0.17 + (pattern === 4 ? 0.34 : 0.60) * smooth(0.515, 0.60, n) * (0.60 + 0.40 * m) + 0.08 * m
  }

  const skin: SkinEngine['skin'] = (ctx, w, h, p, layer) => {
    if (!(p.gain > 0) || w < 40 || h < 40) return
    const seed = Math.floor(p.seed) | 0, loud = p.gain <= 1 ? p.gain : 1 + 0.3 * Math.min(1, p.gain - 1)
    const cx = w / 2, side = Math.max(0, (w - p.column) / 2)
    /** 0 = under text, 1 = open skin. The edge wanders, so the column never shows as a box. */
    const openAt = (x: number, y: number, wander: number): number => p.landing > 0
      ? 0.25 + 0.75 * smooth(0.6, 1.6, Math.hypot((x - cx) / (p.column * 0.42), (y - h * 0.47) / (h * 0.20)))
      : smooth(side + 70, side - 80, Math.min(x, w - x) + wander * 130)
    /** 0 on the composer's floor, 1 from a hand's breadth away: the skin sinks under the composer instead of being cut by it. */
    const shore = (x: number, y: number, reach = 80): number => p.landing > 0 || p.dock <= 0 ? 1
      : smooth(4, 4 + reach, Math.hypot(Math.max(0, Math.abs(x - cx) - p.column / 2 - 5), Math.max(0, h - p.dock - y)))
    const at = (x: number, y: number, n: number, m: number): number =>
      layer === 'open' ? 0.72 + 0.28 * m : p.density * openness(p.pattern, x / p.scale, y / p.scale, n, m)
    // the eye (finished, unseen): one ocellus made of the sacs themselves, in the right gutter
    const er = p.pattern === 4 && layer === 'pattern' ? Math.max(24, Math.min(58, side * 0.40)) : 0, ex = w - Math.max(36, side * 0.5), ey = h * 0.40

    // 1. the sheen: a faint glow of the body's colour under the open skin; under an error it is the pale skin itself
    const pale = p.pattern === 3 && layer === 'pattern'
    for (let gy = 0; gy < h + 110; gy += 112) for (let gx = 0; gx < w + 110; gx += 124) {
      const i = Math.round(gx), j = Math.round(gy)
      const x = gx + (hash(i, j, seed + 31) - 0.5) * 90, y = gy + (hash(i, j, seed + 32) - 0.5) * 90
      const o = pale ? 0.85 : at(x, y, relief(x, y, seed), 0.5)
      const a = o * (0.40 + 0.60 * openAt(x, y, 0)) * (pale ? 0.13 : p.light ? 0.20 : 0.15) * loud * smooth(0.3, 1, shore(x, y, 190))
      if (a < 0.012) continue
      const g = ctx.createRadialGradient(x, y, 0, x, y, 150), ink = pale ? p.pale : p.sheen
      g.addColorStop(0, ink); g.addColorStop(1, ink + '00')
      ctx.fillStyle = g; ctx.globalAlpha = Math.min(1, a)
      ctx.beginPath(); ctx.rect(x - 150, y - 150, 300, 300); ctx.fill()
    }

    // 2. the sacs, sorted into one bucket per (tone, level), so the ink changes a few dozen times and not twenty thousand
    const small: number[][] = Array.from({ length: 6 * LEVELS }, () => []), big: number[][] = Array.from({ length: 6 * LEVELS }, () => [])
    for (let py = 0; py * PATCH < h; py++) for (let px = 0; px * PATCH < w; px++) {
      const s = patchAt(px, py, seed)
      for (let i = 0; i < s.length; i += F) {
        const x = s[i], y = s[i + 1]
        if (x > w + 6 || y > h + 6) continue
        const land = shore(x, y)
        if (land <= 0.02) continue
        const open = openAt(x, y, s[i + 8])
        let o = Math.min(1, at(x, y, s[i + 2], s[i + 3])) * (0.50 + 0.50 * open) * (0.35 + 0.65 * land), tone = s[i + 5], lit = o
        if (s[i + 4] > 5.2 && (o < 0.30 || open < 0.35)) continue // a shut coarse sac is out of sight, and none ever sits under text
        if (tone === 2 && o < 0.55) tone = 1
        if (pale) tone = 4
        if (er > 0) {
          const d = Math.hypot(x - ex, (y - ey) * 1.18) / er
          if (d < 1.25) {
            if (d < 0.52) { tone = 5; o = 1; lit = 1 } // the pupil: ink
            else if (d < 0.96) { tone = 2; o = 0.80; lit = 0.95 } // the bright iris ring
            else { tone = 0; o = 0.12; lit = 0.2 } // a moat of shut sacs, so the ring stands clear
          }
        }
        const r = 0.45 + s[i + 4] * o
        const b = tone * LEVELS + Math.min(LEVELS - 1, Math.floor((0.16 + 0.84 * lit) * (0.52 + 0.48 * open) * land * LEVELS))
        if (r < 1.25) small[b].push(x, y, r * 0.9); else big[b].push(x, y, r, r * s[i + 7], s[i + 6])
      }
    }
    const inks = [p.deep, p.mid, p.bright, p.umber, p.pale, p.pin]
    for (const tone of [0, 3, 1, 4, 5, 2]) {
      for (let l = 0; l < LEVELS; l++) {
        const a = small[tone * LEVELS + l], q = big[tone * LEVELS + l]
        if (a.length + q.length === 0) continue
        ctx.fillStyle = inks[tone]
        ctx.globalAlpha = Math.min(1, ((l + 1) / LEVELS) * (p.light ? 0.72 : 0.92) * loud)
        // few sacs per path: a rasteriser's cost grows with the edges it must keep in hand (one path for all: 40 times slower)
        for (let i = 0; i < a.length;) {
          ctx.beginPath()
          for (const end = Math.min(a.length, i + 3 * 32); i < end; i += 3) ctx.rect(a[i] - a[i + 2], a[i + 1] - a[i + 2], 2 * a[i + 2], 2 * a[i + 2])
          ctx.fill()
        }
        for (let i = 0; i < q.length;) {
          ctx.beginPath()
          for (const end = Math.min(q.length, i + 5 * 16); i < end; i += 5) {
            const turn = q[i + 4]
            ctx.moveTo(q[i] + q[i + 2] * Math.cos(turn), q[i + 1] + q[i + 2] * Math.sin(turn))
            ctx.ellipse(q[i], q[i + 1], q[i + 2], q[i + 3], turn, 0, TAU)
          }
          ctx.fill()
        }
      }
    }
    ctx.globalAlpha = 1
  }

  const cloud: SkinEngine['cloud'] = (ctx, w, seed) => {
    const STRIP = 4, STOPS = 62, PERIOD = 1240 // one strip is one pixel of the small mask bitmap: no steps to see
    ctx.globalAlpha = 1
    for (let x = 0; x < w; x += STRIP) {
      const g = ctx.createLinearGradient(0, 0, 0, PERIOD)
      for (let i = 0; i <= STOPS; i++) {
        // two bands per period, a steep front and a long tail, bent by a relief that closes on itself
        const y = (i / STOPS) * PERIOD, k = i / STOPS
        const n = (1 - k) * relief(x, y, seed) + k * relief(x, y - PERIOD, seed)
        const u = x / 1700 + (2 * y) / PERIOD + (n - 0.5) * 0.9, f = u - Math.floor(u)
        const band = f > 0.80 ? smooth(1, 0.84, f) : smooth(0.12, 0.80, f)
        g.addColorStop(k, `rgba(0,0,0,${(band * band).toFixed(3)})`)
      }
      ctx.fillStyle = g
      ctx.beginPath(); ctx.rect(x, 0, STRIP, PERIOD); ctx.fill()
    }
  }
  return { skin, cloud }
}
