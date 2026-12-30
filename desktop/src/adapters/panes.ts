// Which skin each open chat pane wears. Core mounts one `chat.overlay` entry per visible chat and tells it that chat's size,
// composer and session; from those, and the session's state, comes the pane's look. The renderer draws it; when the new
// skin is ready the pane changes over, with a wave if it is the same session in a new state.
import { SKIN_PATTERNS } from '../skin/paint.ts'
import { WAVE_MS, type Pane } from '../skin/css.ts'
import { pigments } from '../skin/pigments.ts'
import type { Renderer, Room, SkinLook } from '../skin/render.ts'
import { allocate, type PatternKind } from '../domain/index.ts'
import { hueFor, safePattern, stateOf, type CfView } from './view.ts'

/** What core tells one overlay entry about its chat. */
export interface Chat { sessionId: string | null; width: number; height: number; composer: { top: number; width: number }; landing: boolean }

/** The skin of a chat with no session yet. */
const NEWBORN = 'cuttlefish'
const MAX_DPR = 2

/** A stable small number from an id: where its sacs lie. */
export function seedOf(id: string): number {
  let h = 2166136261
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619)
  return (h >>> 0) % 100000
}

export function lookOf(v: CfView, stored: string | null): SkinLook {
  const spec = safePattern(v.settings, stateOf(v, stored))
  return {
    ...pigments(stored === null ? allocate(NEWBORN, []).hue_deg : hueFor(v, stored), v.ground), seed: seedOf(stored ?? NEWBORN),
    pattern: SKIN_PATTERNS.indexOf(spec.base as PatternKind), gain: v.settings.intensity * spec.contrast, density: spec.density, scale: spec.scale,
  }
}

/** The room to draw for. The composer grows with every typed line, so its height counts in coarse steps. */
export function roomOf(c: Chat, dpr: number): Room {
  return {
    width: Math.round(c.width), height: Math.round(c.height), column: Math.round(c.composer.width), dpr: Math.min(MAX_DPR, dpr),
    dock: c.landing ? 0 : Math.max(0, Math.ceil((c.height - c.composer.top) / 32) * 32), landing: c.landing ? 1 : 0,
  }
}

interface Shown { seed: number; pattern: number; skin: string; wave: { was: string; open: string; n: number; until: number } | null; n: number }

export interface Panes {
  /** A chat's overlay entry reports; null when it is gone. `key` names the entry. */
  report(key: object, chat: Chat | null): void
  /** The panes to show now, and when the next running wave settles (ms from now), or null. */
  current(now: number, dpr: number): { panes: Pane[]; settleIn: number | null }
}

export function createPanes(v: CfView, renderer: Pick<Renderer, 'get'>): Panes {
  const chats = new Map<object, Chat>(), shown = new Map<string, Shown>()

  /** Core's pane anchor and the stored session of a chat, or null while its session is still unknown. */
  const placeOf = (c: Chat): { anchor: string; stored: string | null } | null => {
    if (c.sessionId === v.primaryRt) return { anchor: 'workspace', stored: v.primaryStored }
    const stored = c.sessionId !== null && Object.hasOwn(v.feed.storedOf, c.sessionId) ? v.feed.storedOf[c.sessionId] : null
    return stored === null ? null : { anchor: `session-tile:${stored}`, stored }
  }

  const paneOf = (c: Chat, now: number, dpr: number): Pane | null => {
    const place = placeOf(c)
    if (place === null) return null
    const look = lookOf(v, place.stored), room = roomOf(c, dpr), before = shown.get(place.anchor)
    const still = v.settings.motion === 'off' || v.reducedMotion, busy = SKIN_PATTERNS[look.pattern] === 'clouds'
    const skin = renderer.get(look, room, 'pattern'), open = still ? null : renderer.get(look, room, 'open')
    const running = !still && before?.wave != null && before.wave.until > now && before.seed === look.seed ? before.wave : null
    const changed = before !== undefined && before.seed === look.seed && before.pattern !== look.pattern
    if (skin === null || (changed && !still && open === null)) { // not drawn yet: this session's last skin stays, another's never shows
      return before !== undefined && before.seed === look.seed ? { anchor: place.anchor, skin: before.skin, drift: null, wave: running } : null
    }
    const n = (before?.n ?? 0) + (changed ? 1 : 0)
    const wave = changed && open !== null ? { was: before.skin, open, n, until: now + WAVE_MS } : running
    shown.set(place.anchor, { seed: look.seed, pattern: look.pattern, skin, wave, n })
    const mask = !still && (busy || v.settings.motion === 'alive') ? renderer.get(look, room, 'cloud') : null
    return { anchor: place.anchor, skin, wave, drift: open !== null && mask !== null ? { open, mask, busy } : null }
  }

  return {
    report(key, chat) {
      if (chat === null) chats.delete(key)
      else chats.set(key, chat)
    },
    current(now, dpr) {
      const panes = [...chats.values()].filter(c => c.width >= 40 && c.height >= 40).map(c => paneOf(c, now, dpr)).filter(p => p !== null)
      for (const anchor of shown.keys()) if (!panes.some(p => p.anchor === anchor)) shown.delete(anchor) // out of sight: its bitmap may be forgotten
      const ends = [...shown.values()].map(s => (s.wave === null ? 0 : s.wave.until - now)).filter(ms => ms > 0)
      return { panes, settleIn: ends.length > 0 ? Math.min(...ends) : null }
    },
  }
}
