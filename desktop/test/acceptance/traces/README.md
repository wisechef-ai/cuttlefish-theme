# Recorded host events

Event traces of a real Hermes Desktop, recorded in a throwaway home: one JSON object per line, sorted by `t`, header first.
The state tests replay them, so the reducer is held to what the host really sends.

| trace | what happens | states |
|---|---|---|
| `desktop-main` | a plain turn, a clarify answered by a click, an approval rejected | rest, work, needs you, work, rest |
| `desktop-error` | the model endpoint is dead: the turn ends with `message.complete {status: error}` | rest, work, error (sticky) |
| `desktop-kill` | the backend is killed mid-turn; the gateway comes back | rest, work, offline, work, rest |

`desktop.event` lines come from `host.onEvent('*')`, `desktop.state` lines are `host.state` snapshots. A payload carries only
ids, statuses and flags. Prompts, tool arguments, model output, paths and user names were never written.
