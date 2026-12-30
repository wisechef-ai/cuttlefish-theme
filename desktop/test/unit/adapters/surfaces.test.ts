// Unit contract of what the plugin mounts: the row marks, the words, the theme and the per-chat reporter.
import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import type { PluginContext } from '@hermes/plugin-sdk'
import { hexToRgb } from '../../../src/domain/index.ts'
import { applyEnv, applyFeed, initialView, type CfView } from '../../../src/adapters/view.ts'
import type { Chat } from '../../../src/adapters/panes.ts'
import { CUTTLEFISH_THEME } from '../../../src/skin/theme.ts'

interface Node { type: string; props: Record<string, unknown> & { children: unknown[]; style: Record<string, unknown> } }
interface Host { sdk: { overlay: { now: unknown } }; expand(node: unknown): { tree: unknown; effects: Array<() => unknown> } }
const hostPath = '../host.mjs'
const { sdk, expand } = await import(hostPath) as Host
const { labelOf, markKey, registerSurfaces } = await import('../../../src/adapters/surfaces.ts')

function mount(v: CfView, report: (key: object, chat: Chat | null) => void = () => {}) {
  const byId = new Map<string, { area: string; data?: unknown; render?: () => unknown }>()
  registerSurfaces({ register: (c: { id: string; area: string }) => { byId.set(c.id, c); return () => {} } } as unknown as PluginContext, v, report)
  return { byId, strip: () => expand(byId.get('strip')!.render!()).tree as Node | null }
}
const view = (): CfView => initialView({ ground: '#141416', reducedMotion: false }, { load: () => null, save() {} })
const focus = (v: CfView, stored: string): void =>
  applyFeed(v, { kind: 'state', t: 0, session: 'a', payload: { gateway: 'open', focused_session_id: 'a', focused_stored_session_id: stored } })
const needsYou = (v: CfView, id: string): void =>
  applyFeed(v, { kind: 'plugin.cuttlefish-theme.needs_you', t: 1, session: null, payload: { session_id: id, request_id: 'r1', active: true } })

test('surfaces: four doors, and nothing in the composer or the title bar', () => {
  assert.deepEqual([...mount(view()).byId.values()].map(c => c.area), ['chat.overlay', 'sessionRow.leading', 'statusBar.right', 'themes'])
})

test('surfaces: the strip says the focused state in words, in one row that fits the 20 px bar, and is silent with no session', () => {
  const v = view(), { strip } = mount(v)
  assert.equal(strip(), null)
  focus(v, 'SA')
  assert.equal(strip()!.props.children[1], 'resting', 'a state without a label says its name')
  needsYou(v, 'SA')
  const chip = strip()!
  assert.equal(chip.props.children[1], 'needs you')
  assert.deepEqual([chip.props.style.display, chip.props.style.whiteSpace, (chip.props.children[0] as Node).props.height], ['inline-flex', 'nowrap', 14])
  assert.equal(labelOf(v, 'a_state_no_settings_name'), 'a state no settings name')
})

test('surfaces: a mark re-renders only for its own session\'s state; settings and ground move every mark', () => {
  const v = view()
  focus(v, 'SA')
  const [a, b] = [markKey(v, 'SA'), markKey(v, 'SB')]
  needsYou(v, 'SB')
  assert.equal(markKey(v, 'SA'), a)
  assert.notEqual(markKey(v, 'SB'), b)
  applyEnv(v, { ground: '#fafafa' })
  assert.notEqual(markKey(v, 'SA'), a)
})

test('surfaces: the overlay entry draws nothing, reports its chat, and says when it is gone', () => {
  const said: Array<[object, Chat | null]> = [], { byId } = mount(view(), (key, chat) => { said.push([key, chat]) })
  sdk.overlay.now = { sessionId: 'a', busy: false, focused: true, landing: false, scrolledUp: false, width: 900, height: 700, composer: { left: 70, top: 600, width: 760 } }
  const { tree, effects } = expand(byId.get('chat')!.render!())
  assert.equal(tree, null)
  const undo = effects.map(run => run())
  assert.deepEqual(said.map(s => s[1]), [{ sessionId: 'a', width: 900, height: 700, composer: { top: 600, width: 760 }, landing: false }])
  for (const u of undo) if (typeof u === 'function') u()
  assert.deepEqual([said[1][0] === said[0][0], said[1][1]], [true, null])
})

test('the theme: every text pair reads at 4.5:1 or better, in light and in dark', () => {
  const lum = (hex: string): number => {
    const { r, g, b } = hexToRgb(hex) as unknown as { r: number; g: number; b: number }
    const f = (c: number): number => { const x = c > 1 ? c / 255 : c; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4 }
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
  }
  const ratio = (a: string, b: string): number => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }
  const pairs = [['foreground', 'background'], ['cardForeground', 'card'], ['popoverForeground', 'popover'], ['mutedForeground', 'background'], ['mutedForeground', 'muted'],
    ['primaryForeground', 'primary'], ['secondaryForeground', 'secondary'], ['accentForeground', 'accent'], ['destructiveForeground', 'destructive'], ['foreground', 'userBubble'], ['foreground', 'sidebarBackground']] as const
  assert.ok(ratio('#ffffff', '#000000') > 20.9, 'the ruler itself')
  for (const colors of [CUTTLEFISH_THEME.colors, CUTTLEFISH_THEME.darkColors]) for (const [text, ground] of pairs) {
    assert.ok(ratio(colors[text], colors[ground]) >= 4.5, `${text} on ${ground}: ${ratio(colors[text], colors[ground]).toFixed(2)}`)
  }
})
