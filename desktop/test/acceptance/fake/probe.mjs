// ACCEPTANCE CONTRACT — driving and observing the shipped plugin under the fake host.
import { setReducedMotion, document as fakeDocument } from './dom.mjs'
import { flush, loadPlugin } from './harness.mjs'
import { expand, walk } from './react.mjs'
import { resolveSettings } from '../../../src/domain/index.ts'

export { setReducedMotion, fakeDocument, flush, expand, walk }

/** Load the shipped plugin.js; `settings` is what /config answers (mutable through the returned box). */
export async function boot({ settings = {}, health = true } = {}) {
  const { h, sdk, workers } = await loadPlugin()
  const box = { settings, mtime: 1, health, sessions: [] }
  h.respondRest(path => answerRest(box, path))
  sdk.fake.responder = (method, params) => {
    if (method === 'config.get' && params?.key === 'mtime') return { mtime: box.mtime }
    if (method === 'session.active_list') return { sessions: box.sessions }
    return {}
  }
  await h.advance(100)
  return { h, sdk, box, workers }
}

const resolved = raw => resolveSettings(raw).settings

function answerRest(box, path) {
  if (path === '/health') {
    if (!box.health) throw new Error('404')
    return { ok: true, version: '2.2.0' }
  }
  if (path === '/config') return { settings: resolved(box.settings), warnings: [], rev: String(box.mtime) } // the Python half answers with every state and pattern named
  throw new Error(`unexpected rest ${path}`)
}

export function focus(sdk, rt, stored) {
  sdk.host.state.focusedSessionId.set(rt)
  sdk.host.state.focusedStoredSessionId.set(stored)
  sdk.host.state.activeSessionId.set(rt)
  sdk.fake.emit({ type: 'session.info', session_id: rt, payload: { stored_session_id: stored } })
}
export const busy = (sdk, map) => sdk.host.state.busyBySession.set(map)
export const needsYou = (id, active, rid = 'r1') => ({ type: 'plugin.cuttlefish-theme.needs_you', session_id: '',
  payload: { session_id: id, session_key: id, request_id: rid, kind: 'approval', active } })
export const failed = id => ({ type: 'plugin.cuttlefish-theme.error', session_id: '', payload: { session_id: id, session_key: id, retryable: false } })

/** Core mounts one chat.overlay entry per visible chat. Mounts it for runtime `sessionId`; returns its unmount. */
export async function openChat(h, sdk, sessionId, size = {}) {
  const entry = h.live('chat.overlay')[0]
  if (!entry) throw new Error('no chat.overlay contribution')
  sdk.overlay.now = { sessionId, busy: false, focused: true, landing: false, scrolledUp: false, width: 1000, height: 800,
    composer: { left: 120, top: 700, width: 760 }, ...size }
  const cleanups = expand(entry.render()).effects.map(run => run()).filter(c => typeof c === 'function')
  sdk.overlay.now = null
  await h.advance(200)
  return () => { for (const c of cleanups) c() }
}

export const ownStyles = () => fakeDocument.head.children.filter(c => c.tagName === 'STYLE')
/** All CSS the plugin currently owns (connected <style> elements, concatenated). */
export const currentCss = () => ownStyles().map(s => s.textContent).join('\n')
/** The skin jobs a worker was given: what the plugin asked to have painted. */
export const skinJobs = workers => workers.made.flatMap(w => w.jobs).filter(j => j.layer === 'pattern')

export function swatchRoot(h, sessionId) {
  const rows = h.live(a => a === 'sessionRow.leading' || a === 'sessionRow.trailing')
  if (rows.length !== 1) throw new Error(`exactly one session-row slot, got ${rows.length}`)
  const out = rows[0].data.render({ sessionId })
  if (!out) throw new Error(`the row slot rendered nothing for ${sessionId}`)
  const root = walk(expand(out).tree).find(e => e.props?.['data-cf-session'] !== undefined)
  if (!root) throw new Error('the swatch root carries data-cf-session')
  return root
}

/** Every string/number leaf under a rendered tree, joined: the words a person could read. */
export function textOf(tree) {
  if (tree === null || tree === undefined || typeof tree === 'boolean') return ''
  if (typeof tree === 'string' || typeof tree === 'number') return String(tree)
  if (Array.isArray(tree)) return tree.map(textOf).filter(Boolean).join(' ')
  return textOf(tree.props?.children)
}

/** The status-bar items' readable text (what a person reads in the strip), whitespace-normalised. */
export function stripText(h) {
  const items = h.live(a => a.startsWith('statusBar.'))
  return items.map(s => textOf(expand(s.render ? s.render() : s.data).tree)).join(' ').replace(/\s+/g, ' ').trim()
}

// ---- CSS -----------------------------------------------------------------------------------------------------------

export const stripCssComments = css => css.replace(/\/\*[\s\S]*?\*\//g, '')

/** Indexes of the characters of `text` (from `from`) that sit outside quotes and parentheses: data URIs carry `;` `(` `)` `'` `"`. */
function* topLevel(text, from = 0) {
  let depth = 0
  let quote = ''
  for (let i = from; i < text.length; i++) {
    const ch = text[i]
    if (quote) { if (ch === quote) quote = ''; continue }
    if (ch === '"' || ch === "'") { quote = ch; continue }
    if (ch === '(') { depth++; continue }
    if (ch === ')') { depth--; continue }
    if (depth === 0) yield i
  }
}

/** Split `a:b;c:d` at top-level semicolons. */
function splitDeclarations(body) {
  const out = []
  let start = 0
  for (const i of topLevel(body)) {
    if (body[i] !== ';') continue
    out.push(body.slice(start, i))
    start = i + 1
  }
  if (body.slice(start).trim()) out.push(body.slice(start))
  return out
}

/** Find the `}` that closes the block opened just before `from`. */
function matchBrace(text, from) {
  let depth = 1
  for (const i of topLevel(text, from)) {
    if (text[i] === '{') depth++
    if (text[i] === '}' && --depth === 0) return i
  }
  throw new Error('unbalanced braces in css')
}

/** Rules of a stylesheet (comments already stripped): [{ selectors: string[], decls: {prop: value}[], at: string|null }]. */
export function parseRules(css, at = null) {
  const rules = []
  let i = 0
  while (i < css.length) {
    const open = css.indexOf('{', i)
    if (open < 0) break
    const head = css.slice(i, open).trim()
    const close = matchBrace(css, open + 1)
    const body = css.slice(open + 1, close)
    if (head.startsWith('@')) rules.push(...parseRules(body, head))
    else {
      const decls = splitDeclarations(body).map(d => {
        const at2 = d.indexOf(':')
        return at2 < 0 ? null : { prop: d.slice(0, at2).trim().toLowerCase(), value: d.slice(at2 + 1).trim() }
      }).filter(Boolean)
      rules.push({ selectors: head.split(',').map(s => s.trim()).filter(Boolean), decls, at })
    }
    i = close + 1
  }
  return rules
}

/** The rules that paint one chat, by core's own anchor (`workspace`, or `session-tile:<stored id>`). */
export const rulesOf = (css, anchor) =>
  parseRules(stripCssComments(css)).filter(r => r.at === null && r.selectors.some(s => s.includes(`[data-session-anchor="${anchor}"]`)))

/** The bitmap a chat wears now, or null. */
export function skinOf(css, anchor) {
  const rule = rulesOf(css, anchor).find(r => r.selectors[0].endsWith('::before'))
  return /url\("(blob:[^"]+)"\)/.exec(rule?.decls.find(d => d.prop === 'background-image')?.value ?? '')?.[1] ?? null
}

/** The names of the CSS animations running on a chat. */
export const animationsOf = (css, anchor) =>
  rulesOf(css, anchor).flatMap(r => r.decls).filter(d => d.prop === 'animation').map(d => d.value.split(' ')[0])
