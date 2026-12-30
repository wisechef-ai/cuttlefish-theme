# Acceptance contract

What cuttlefish-theme promises, as tests. The desktop tests load the **shipped** bundle (`desktop/plugin.js`) under a fake
host; the Python tests load the plugin the way Hermes does. Change the promise here first, then the code.

```
make contract          # desktop/test/acceptance/*.test.ts, then tests/acceptance
```

`hermes plugins validate` runs against a throwaway `HERMES_HOME`. With `CF_STRICT=1` (the default) a missing Hermes is a
failure; `CF_STRICT=0` skips that one test.

## The words

- **stored id**: the durable session id a sidebar row gets. **runtime id**: the id that gateway events carry.
- **signal**: a detectable condition: `idle busy tool needs_input failed unseen compacting subagents offline`.
- **state**: a named entry of `settings.states`, chosen by signal and priority. The presets: `resting working needs_you error
  finished_unseen`.
- **pattern**: `{base, density, contrast, scale}`, with base one of `mottle clouds zebra blanch eyespot`.

`config-vectors.json` holds the settings rules (defaults, ranges, warning codes). Both halves are tested against it.

## Feed inputs (`kind`)
| kind | from | payload / session |
|---|---|---|
| `state` | `host.state` snapshot | session = runtime id or null; `{gateway, busy?, stored_session_id?, busyBySession?, focused_session_id?, focused_stored_session_id?}` (a `busyBySession` map REPLACES the per-runtime busy set) |
| `session.info` | `host.onEvent` | session = runtime id, `{stored_session_id}` |
| `message.start` / `message.complete` | `host.onEvent` | session = runtime id; complete carries `{status: 'complete'|'error'|'interrupted'}` |
| `tool.start` / `tool.complete` | `host.onEvent` | session = runtime id |
| `status.update` | `host.onEvent` | session = runtime id, `{kind}` (`compacting` → signal) |
| `subagent.start` / `subagent.complete` | `host.onEvent` | session = runtime id |
| `plugin.cuttlefish-theme.needs_you` | Python half | `{session_id /*stored*/, session_key, request_id, kind, active: bool}` |
| `plugin.cuttlefish-theme.error` | Python half | `{session_id /*stored*/, session_key, retryable: false}` |
| `python.health` | `ctx.rest('/health')` result | `{ok: bool}` |
| `active_list` | `session.active_list` poll | `{sessions: [{id /*runtime*/, session_key /*stored*/, status}]}` |

Semantics pinned by the tests: **busy** comes only from host busy state (per-runtime `busy` or a `busyBySession` map);
`message.start` alone never makes a session busy (a killed backend leaves a start with no complete). While the gateway is
not `open` a session carries `offline` and never `busy`. `failed` is sticky until the next `message.start` of that session.
`unseen` = a turn completed (`status: complete`) while another session was focused; focusing clears it. A needs-you
request is cleared by its own resolve (`active: false`, same `request_id`) or by the session's `message.complete`.

## Desktop half

- One self-contained ESM file. It imports only `@hermes/plugin-sdk`, `react` and `react/jsx-runtime`, and equals a fresh build.
- It mounts four things: a `chat.overlay` entry that draws nothing and reports its chat's size, one `sessionRow.leading` mark, one
  `statusBar.right` strip, and a theme that is offered and never applied.
- A mark is an SVG with `data-cf-session` and `data-cf-state`, for every session. The strip says the focused state in words.
- Every open chat wears its own session's skin, painted in a worker and shown by the one `<style>` the plugin owns.
- That stylesheet paints **behind** the conversation only. `oA_stylesheet.test.ts` checks every selector and property against an
  allowlist. It names one piece of core markup, `aui_thread-viewport`, to clear the sheet that Hermes' default theme lays there.
- Hue is identity: a state never changes it. The five patterns are told apart on 20 identities and 3 grounds, text lies on calm
  skin, and nothing is painted under the composer.
- Motion is one wave per state change, and clouds while working. None of it runs under `prefers-reduced-motion` or `motion: off`. There
  is no animation loop.
- Polling goes through `ctx.setInterval`, at least 2 s apart. `session.active_list` is asked every 3 to 10 s, only while the Python half is off.
- Never `setColor`, `requestTheme` or `setAccentOverride`. Dispose gives everything back.

## Python half

- Five observer hooks (approval pre and post, human input request and resolved, API error) become `plugin.cuttlefish-theme.needs_you` and
  `plugin.cuttlefish-theme.error`. They never raise, and never carry prompt, command or error text.
- `dashboard/plugin_api.py` serves `GET /config` (`{settings, warnings, rev}`) and `GET /health` (`{ok, version}`).
- The classic-CLI skin is installed by an explicit command only.
