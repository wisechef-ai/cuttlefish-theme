# The cuttlefish language

How cuttlefish-theme says things with skin. The rules are held by the [acceptance contract](../contract/README.md) and [config-vectors.json](../contract/config-vectors.json); this page is the plain-language mirror.

Two channels, and they never mix:

- **Hue = identity.** Which session this is. Allocated per session, held for the session's life, and spread as far apart as it can be: up to 20 live sessions each get their own, the first few at least 30° apart. From the 21st on, hues repeat. Hues avoid the amber/red part of the wheel on purpose, so the skin never competes with core's own alarm colours.
- **Pattern + brightness = state.** What the session is doing right now. A state change is a pattern change (carried by one wave); it is never a hue change.

## Signals

A signal is a condition the plugin can detect on a session. There are nine:

| signal | means | where it comes from |
|---|---|---|
| `idle` | nothing happening | the absence of the others; the baseline |
| `busy` | a turn is running | the host's own busy state |
| `tool` | a tool call is running | `tool.start` / `tool.complete` events |
| `needs_input` | the session is blocked on you | the Python half's approval/clarify hooks |
| `failed` | a model call failed | a non-retryable API error (Python half) or an errored turn |
| `unseen` | a turn finished while you were elsewhere | a turn completed while another session was focused |
| `compacting` | the session is compacting | a `status.update` event |
| `subagents` | subagents are running | `subagent.start` / `subagent.complete` events |
| `offline` | the gateway connection is down | the host state snapshot |

A session can carry several signals at once. Which one speaks is decided by priority, next.

## From signals to state

A **state** is a named entry of `settings.states`: `{when, pattern, priority, label}`. `when` is the signal that triggers it. Among the signals a session currently carries, the state with the **highest priority** is the one shown. With the default presets that gives:

```
needs you (100)  >  error (80)  >  working (60)  >  finished unseen (40)  >  resting (0)
```

So a session that needs you beats everything else — that is the point of the ladder — and a session that is both busy and compacting shows `working`, because no default state listens to `compacting` (add one, as below, and its priority decides).

## The five presets

The states that ship, exactly as they resolve from an empty config:

| state | `when` | pattern | priority | label |
|---|---|---|---|---|
| `resting` | `idle` | `mottle` | 0 | *(empty — nothing to say)* |
| `working` | `busy` | `clouds` | 60 | working |
| `needs_you` | `needs_input` | `zebra` | 100 | needs you |
| `error` | `failed` | `blanch` | 80 | error |
| `finished_unseen` | `unseen` | `eyespot` | 40 | done |

The label is what the status-bar strip says in words.

## The five pattern kinds

`mottle`, `clouds`, `zebra`, `blanch`, `eyespot` — the whole visual vocabulary. Resting is a **calm mottle**, working is **slow passing clouds**, needs you is **high-contrast zebra stripes**, error is **blanching to pale**, finished-unseen is **one dark eye-spot**. Clouds and zebra stripes run along one of the four canonical orientations (0/45/90/135°), which is part of what lets the acceptance tests tell them apart by reading pixels.

A **pattern** is a kind plus three dials: `{base, density, contrast, scale}`. Ranges: `density` 0.25–4, `contrast` 0–2, `scale` 0.25–4; all default to 1.

## The pictures

Every plugin surface draws the same five pictures. The shape is the state; the hue is the session; and every mark is dark enough on its row to pass WCAG 2.2 SC 1.4.11 (≥ 3:1 against the row, selected or not, light or dark).

![The five marks, sidebar rows on light, dark and Nord grounds](img/marks.png)

| state | sidebar mark (24×16) | skin (behind every open chat) | status strip |
|---|---|---|---|
| resting | one small, soft, quiet blob (never separate dots) | calm, ragged blotches | the mark + "resting" |
| working | a large solid cloud, flat bottom, three lobes | clouds pass down a low, even skin | cloud + "working" |
| needs you | a **filled** chip with two bold bars (the loudest mark) | bold bent stripes | stripes chip + "needs you" |
| error | pale **hollow** grey square with a **big missing corner**, no hue | every sac shut and pale: no hue left | grey broken square + "error" |
| finished (unseen) | **an open eye** with one dark pupil | one eye in the right margin, made of the sacs themselves | eye + "done" |

Rules the pictures obey:

1. **Coarse silhouette, not hue.** Visible at 1×, next to core's own grey bullet: small oval / large cloud / filled striped chip / hollow square / open eye. A grey-scale screenshot still reads.
2. **Error is the only grey, angular, hollow mark.** Blanching *is* the loss of hue, so error is drawn in the near-achromatic pigment, as a square frame that is broken on one side; every other mark is filled or round.
3. **Rest is small, not faint.** The resting mark is one small oval at the quietest ink that still passes 3:1 — quiet because there is little of it.
4. **One body per session.** A sac never moves: a state only opens or closes it. That is why two sessions in the same state still look different.
5. **The skin never smothers text.** Under the reading column the sacs contract to under half the ink of the margins; under the composer there are none.
6. **Whole or not at all.** Where the skin shows it covers the pane from edge to edge, on every theme.
7. **A seen, finished session is resting.** The eye appears only while a finished turn is unseen.


## Remapping and adding states

Under `plugins.entries.cuttlefish-theme.settings.states` in `config.yaml`:

**Remap a preset** — give any of its four fields; the ones you don't give keep their defaults:

```yaml
states:
  needs_you:
    pattern: mottle      # calmer "needs you", same priority and label
```

**Add a state** — it needs three things: a `when` (a known signal), a `pattern` (a known pattern), and a `priority` (−1000…1000). The `label` is optional and defaults to the state's name; it is capped at 24 characters:

```yaml
states:
  compacting:
    when: compacting
    pattern: zebra
    priority: 50         # beats finished-unseen (40), loses to working (60)
    label: compacting
```

**Remove a preset** — set it to `null`. `resting` cannot be removed: something must always show at rest.

What happens to a mistake is fixed by the shared test vectors, and it is never fatal:

- a rejected **field** keeps its default (a bad priority on `working` leaves 60 in place);
- a **new** state or pattern without a valid required field is dropped whole;
- an empty value (`label:` with nothing after it) counts as not given;
- unknown keys are reported as warnings, not errors;
- garbage anywhere still yields a usable config plus one warning per miss.

`hermes cuttlefish doctor` prints a summary of your settings and every warning; `hermes cuttlefish legend` prints the state table as your config resolves it right now.

## Patterns: tuning and adding

Under `...settings.patterns`:

```yaml
patterns:
  mottle:
    contrast: 1.3        # tune a built-in: the dials change, the base is fixed
  dense:
    base: mottle         # add one: a base is required, the dials default to 1
    density: 1.5
```

A state may point at a user-added pattern (`needs_you: {pattern: dense}`); a preset pointed at an unknown pattern keeps its own, with a warning. Built-in patterns cannot change their base, and cannot be removed — the five kinds are the vocabulary.

## Motion and the wave

`motion` has three modes, and `prefers-reduced-motion` outranks all of them:

| mode | at rest | while working | on a state change |
|---|---|---|---|
| `still` (default) | nothing moves | slow passing clouds | one wave (1.4 s) |
| `alive` | a faint passing cloud | slow passing clouds | one wave (1.4 s) |
| `off` | nothing moves | nothing moves | nothing moves |

The **wave** is how a change announces itself: it leaves the composer and crosses the body; behind it the sacs follow the new pattern, ahead of it the old one. Switching to another session is not a change of state, so nothing waves.

Each skin is drawn once, in a worker, and shown as an image. All that moves is a mask over it, stepped by CSS (12 steps a second while working): the plugin runs no loop.

## How state arrives

**From the Desktop host** (always on): the host state snapshot, session info, message start/complete, tool start/complete, status updates, subagent start/complete.

**From the Python half** (needs `cuttlefish-theme` in `plugins.enabled`): five observer hooks — approval pre/post, human-input request/resolved, API-request error — become two plugin events, `plugin.cuttlefish-theme.needs_you` and `plugin.cuttlefish-theme.error`, and the Desktop asks the half's `/health` route whether it is there. The events carry session identity and state only; never prompt, command or error text.

**By polling** (the fallback, Python half off or unknown): the Desktop asks for `session.active_list` every 3–10 seconds, and only while it has no healthy Python half.

Semantics the tests pin:

- `busy` comes only from the host's busy state; a message starting alone never makes a session busy (a killed backend leaves a start with no complete).
- while the gateway is not `open`, a session carries `offline` and never `busy`;
- `failed` is sticky until that session's next message starts;
- `unseen` means a turn completed while another session was focused; focusing that session clears it;
- a needs-you request clears when it is answered (its own resolve) or when that session's message completes.
