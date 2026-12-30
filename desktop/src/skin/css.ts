// The skin as one stylesheet. Every chat pane carries core's own `data-session-anchor`, so each pane wears its own session's
// skin: the main chat, and every tile beside it. The layers are the chat surface's own background and its two
// pseudo-elements at z-index -1: core isolates the surface, so they lie above its ground and below everything in it (text,
// cards, controls). The ground stays the user's own theme colour.
//
//   ::before   the session's skin in its state's pattern
//   ::after    the same skin wide open, seen only through a moving mask: the passing clouds, or the crest of a state change
//   the surface's own background   during a state change only: the skin as it was, until the front has passed over it
//
// The skins are finished bitmaps. All that moves is a mask, in steps, from CSS animations: the plugin runs no loop, at rest
// nothing runs at all, and reduced motion switches everything off.
import { CLOUD_PERIOD } from './paint.ts'

/** One state change: the front leaves the composer and crosses the body. */
export const WAVE_MS = 1400
const WAVE_STEPS = 42
/** One cloud cycle and its steps per second. */
const CLOUD_S = 26, CLOUD_FPS = 12, BREATH_FPS = 6

export interface Pane {
  /** Core's `data-session-anchor`. */
  anchor: string
  skin: string
  /** The passing clouds (`busy`), or their slow echo at rest (motion: alive). */
  drift: { open: string; mask: string; busy: boolean } | null
  /** A running state change: the skin before it, and a count (its parity names the keyframes, so a second change restarts the front). */
  wave: { was: string; open: string; n: number } | null
}

const ANCHOR = /^[\w:.@-]+$/
/** The front's distance from the composer, and the masks it makes: a growing disc, and the thin ring at its edge. */
const FRONT = 'calc(var(--cf-wave)*125vmax)'
const AT = 'circle at 50% 100%'
const DISC = `radial-gradient(${AT},#000 calc(${FRONT} - 90px),transparent ${FRONT})`
const RING = `radial-gradient(${AT},transparent calc(${FRONT} - 190px),#000 calc(${FRONT} - 60px),transparent calc(${FRONT} + 10px))`

const image = (url: string): string => `background-image:url("${url}")`

function rules(p: Pane): string[] {
  const at = `[data-chat-surface][data-session-anchor="${p.anchor}"]`
  return [
    // Hermes' own default theme lays an opaque sheet under the transcript: clear it where there is a skin to see (a documented hook)
    `${at} [data-slot="aui_thread-viewport"]{background:none!important}`,
    ...layers(at, p),
  ]
}

function layers(at: string, p: Pane): string[] {
  if (p.wave !== null) {
    const run = `animation:cf-wave-${p.wave.n % 2} ${WAVE_MS}ms steps(${WAVE_STEPS}) both`
    return [
      `${at}{${image(p.wave.was)};background-size:100% 100%}`,
      `${at}::before{content:"";${image(p.skin)};background-color:var(--cf-ground);mask-image:${DISC};${run}}`,
      `${at}::after{content:"";${image(p.wave.open)};opacity:.9;mask-image:${RING};${run}}`,
    ]
  }
  const out = [`${at}::before{content:"";${image(p.skin)}}`]
  if (p.drift !== null) {
    const steps = CLOUD_S * (p.drift.busy ? CLOUD_FPS : BREATH_FPS)
    out.push(`${at}::after{content:"";${image(p.drift.open)};opacity:${p.drift.busy ? 1 : 0.3};mask:url("${p.drift.mask}") 0 0/100% ${CLOUD_PERIOD}px repeat-y;animation:cf-drift ${CLOUD_S}s steps(${steps}) infinite}`)
  }
  return out
}

export function skinCss(panes: readonly Pane[]): string {
  return [
    '@property --cf-wave{syntax:"<number>";inherits:false;initial-value:1}',
    '@keyframes cf-wave-0{from{--cf-wave:0}to{--cf-wave:1}}',
    '@keyframes cf-wave-1{from{--cf-wave:0}to{--cf-wave:1}}',
    `@keyframes cf-drift{to{mask-position:0 ${CLOUD_PERIOD}px}}`,
    ':root{--cf-ground:var(--ui-chat-surface-background)}',
    '[data-chat-surface]::before,[data-chat-surface]::after{position:absolute;inset:0;z-index:-1;pointer-events:none;background-size:100% 100%;will-change:transform}',
    // the classic shell fills the chat with the surface colour one element further in: let it through, over the same ground
    ':root:not([data-shell]) [data-chat-surface]{--ui-chat-surface-background:transparent;background-color:var(--cf-ground)}',
    ...panes.filter(p => ANCHOR.test(p.anchor)).flatMap(rules),
    '@media (prefers-reduced-motion:reduce){[data-chat-surface]{background-image:none!important}[data-chat-surface]::before{animation:none!important;mask:none!important}[data-chat-surface]::after{display:none!important}}',
    '@media (forced-colors:active){[data-chat-surface]::before,[data-chat-surface]::after{display:none!important}}',
  ].join('\n')
}
