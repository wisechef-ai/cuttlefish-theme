/// <reference path="./sdk.d.ts" />
// What the plugin mounts: every sidebar row's mark, the status strip that says the focused state in words, the theme, and
// an empty overlay entry per chat that only reports that chat's size and session. The live ones subscribe to the view and
// re-render only when their own derived key moved.
import { useEffect, useRef, useSyncExternalStore } from 'react'
import { jsx } from 'react/jsx-runtime'
import { CHAT_OVERLAY_AREA, SESSION_ROW_AREAS, STATUSBAR_AREAS, THEMES_AREA, useChatOverlay, type PluginContext, type SessionRowSlotProps } from '@hermes/plugin-sdk'
import { renderStrip, renderSwatch } from '../domain/index.ts'
import { CUTTLEFISH_THEME } from '../skin/theme.ts'
import type { Chat } from './panes.ts'
import { svgElement } from './svg.ts'
import { hueFor, safePattern, stateOf, type CfView } from './view.ts'

/** Re-render when, and only when, this surface's own derived key changes (React compares the snapshot by value). */
function useLive(v: CfView, key: () => string): void {
  useSyncExternalStore((cb: () => void) => v.listen(cb), key)
}

/** A mark's whole input: one session's own state, and how things look. Another session's change leaves it alone. */
export const markKey = (v: CfView, stored: string | null): string => `${stored ?? ''}|${stateOf(v, stored)}|${v.styleKey}`

const markInput = (v: CfView, stored: string, state: string) => ({
  seed: stored, hueDeg: hueFor(v, stored), ground: v.ground, pattern: safePattern(v.settings, state),
})

function SwatchView({ v, sessionId }: { v: CfView } & SessionRowSlotProps): unknown {
  useLive(v, () => markKey(v, sessionId))
  const state = stateOf(v, sessionId), out = renderSwatch(markInput(v, sessionId, state))
  return svgElement(jsx, out, { 'data-cf-session': sessionId, 'data-cf-state': state, 'aria-hidden': true }, out.dots, out.extras)
}

/** The state in words; a state without a label says its own name. */
export function labelOf(v: CfView, state: string): string {
  return v.settings.states[state]?.label || state.replaceAll('_', ' ')
}

function StripView({ v }: { v: CfView }): unknown {
  useLive(v, () => markKey(v, v.focusedStored))
  if (v.focusedStored === null) return null
  const state = v.focusedState, out = renderStrip(markInput(v, v.focusedStored, state))
  return jsx('div', {
    'data-cf-state': state, 'data-cf-strip': 'cuttlefish',
    style: { display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap', lineHeight: 1, flexShrink: 0 },
    children: [svgElement(jsx, out, { style: { display: 'block', flexShrink: 0 }, 'aria-hidden': true }, out.dots, out.extras), labelOf(v, state)],
  })
}

/** Draws nothing: tells the skin about this chat, and that it is gone. */
function Reporter({ report }: { report: (key: object, chat: Chat | null) => void }): null {
  const { sessionId, width, height, composer: { top, width: column }, landing } = useChatOverlay(), key = useRef({}).current
  useEffect(() => report(key, { sessionId, width, height, composer: { top, width: column }, landing }), [report, key, sessionId, width, height, top, column, landing])
  useEffect(() => () => report(key, null), [report, key])
  return null
}

export function registerSurfaces(ctx: PluginContext, v: CfView, report: (key: object, chat: Chat | null) => void): void {
  ctx.register({ id: 'chat', area: CHAT_OVERLAY_AREA, render: () => jsx(Reporter, { report }) })
  ctx.register({ id: 'swatch', area: SESSION_ROW_AREAS.leading, order: 0, data: { render: ({ sessionId }: SessionRowSlotProps) => jsx(SwatchView, { v, sessionId }) } })
  ctx.register({ id: 'strip', area: STATUSBAR_AREAS.right, order: 0, render: () => jsx(StripView, { v }) })
  ctx.register({ id: 'theme', area: THEMES_AREA, data: CUTTLEFISH_THEME })
}
