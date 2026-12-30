// @ts-nocheck — exercises the JS fakes under ./fake; behaviour, not types, is the contract here.
// ACCEPTANCE CONTRACT — the owned <style> may only paint BEHIND the conversation. Every selector and every property it uses is
// checked against an allowlist, so no rule can hide, move or recolour the chat itself:
//   the chat surface            background layers and custom properties
//   its ::before / ::after      our two layers: always z-index -1 and never a pointer target (the base rule), then image, mask, motion
//   core's transcript viewport  `background: none`, only under a chat that wears a skin (Hermes' default theme lays an opaque sheet there)
import { strict as assert } from 'node:assert'
import { test } from 'node:test'

import { boot, busy, currentCss, failed, focus, needsYou, openChat, parseRules, stripCssComments } from './fake/probe.mjs'

const ANCHOR = '(\\[data-session-anchor="[\\w:.@-]+"\\])?'
const ROOT = /^:root$/
const SURFACE = new RegExp(`^(:root:not\\(\\[data-shell\\]\\) )?\\[data-chat-surface\\]${ANCHOR}$`)
const LAYER = new RegExp(`^\\[data-chat-surface\\]${ANCHOR}::(before|after)$`)
const SHEET = /^\[data-chat-surface\]\[data-session-anchor="[\w:.@-]+"\] \[data-slot="aui_thread-viewport"\]$/
const BACKGROUND = ['background-image', 'background-size', 'background-color']
const LAYER_PROPS = new Set([...BACKGROUND, 'content', 'position', 'inset', 'z-index', 'pointer-events', 'will-change', 'opacity', 'mask', 'mask-image', 'animation', 'display'])

/** Every departure of a stylesheet from the allowlist; [] when there is none. */
export function problems(rawCss) {
  const bad = [], rules = parseRules(stripCssComments(rawCss))
  for (const r of rules) {
    if (/^@(keyframes|property)/.test(r.at ?? '')) continue // a name of ours, applied only through the rules below
    for (const sel of r.selectors) for (const d of r.decls) {
      const custom = d.prop.startsWith('--')
      const fine = ROOT.test(sel) ? custom
        : SURFACE.test(sel) ? custom || BACKGROUND.includes(d.prop)
          : LAYER.test(sel) ? custom || LAYER_PROPS.has(d.prop)
            : SHEET.test(sel) && d.prop === 'background' && d.value === 'none!important'
      if (!fine) bad.push(`${sel} { ${d.prop}: ${d.value} }`)
      if (d.prop === 'background-color' && d.value !== 'var(--cf-ground)') bad.push(`${sel}: the ground must stay the user's own, not ${d.value}`)
      if ((d.prop === 'z-index' && d.value !== '-1') || (d.prop === 'pointer-events' && d.value !== 'none')) bad.push(`${sel}: a layer above the chat (${d.prop}: ${d.value})`)
    }
  }
  const base = rules.find(r => r.at === null && r.selectors.length === 2 && r.selectors.every(s => /^\[data-chat-surface\]::(before|after)$/.test(s)))
  const has = (prop, value) => base?.decls.some(d => d.prop === prop && d.value === value)
  if (!has('z-index', '-1') || !has('pointer-events', 'none')) bad.push('the layers are not pinned behind the chat')
  return bad
}

test('P7.0 the checker accepts our shape and rejects what could cover, hide or recolour the chat', () => {
  const good = ':root{--cf-ground:var(--x)}[data-chat-surface]::before,[data-chat-surface]::after{z-index:-1;pointer-events:none}'
    + '[data-chat-surface][data-session-anchor="workspace"]::before{content:"";background-image:url("blob:x")}'
  assert.deepEqual(problems(good), [])
  for (const extra of [
    '[data-chat-surface]{opacity:.9}', '[data-chat-surface]{visibility:hidden}', '[data-chat-surface]{color:red}', ':root{color:red}',
    '[data-chat-surface]{background-color:#111}', '[data-chat-surface]::after{z-index:9}', '[data-chat-surface]::after{pointer-events:auto}',
    '.message{color:red}', '[data-chat-surface] *{--a:1}', '[data-slot="composer-surface"]{background:none!important}',
    '[data-chat-surface][data-session-anchor="workspace"] [data-slot="aui_thread-viewport"]{display:none}', '@media all{.message{display:none}}',
  ]) assert.notDeepEqual(problems(good + extra), [], extra)
  assert.notDeepEqual(problems(good.replace('z-index:-1', 'x:1')), [], 'an unpinned layer')
  assert.deepEqual(problems(`/* .message{display:none} */${good}`), [], 'a comment declares nothing')
})

test('P7.1 the shipped plugin keeps to it with no chat, at rest, in a wave, working, waiting and failed', async () => {
  const { h, sdk } = await boot()
  const check = when => assert.deepEqual(problems(currentCss()), [], when)
  check('no chat')
  assert.doesNotMatch(currentCss(), /data-slot/, 'with no skin to show, nothing of core is touched')
  focus(sdk, 'a', 'SA')
  await openChat(h, sdk, 'a')
  check('at rest')
  busy(sdk, { a: true })
  sdk.fake.emit({ type: 'message.start', session_id: 'a', payload: {} })
  await h.advance(20)
  assert.match(currentCss(), /animation:cf-wave/)
  check('in a wave')
  await h.advance(2000)
  check('working')
  sdk.fake.emit(needsYou('SA', true))
  await h.advance(2000)
  check('waiting')
  sdk.fake.emit(needsYou('SA', false))
  sdk.fake.emit(failed('SA'))
  await h.advance(2000)
  check('failed')
  h.dispose()
})
