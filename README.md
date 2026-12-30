# cuttlefish-theme

Each of your [Hermes](https://github.com/NousResearch/hermes-agent) Desktop sessions keeps its own hue, and its state speaks in skin patterns — so a glance at the sidebar tells you which session is which, and which one is blocked on you.

![A Hermes Desktop with cuttlefish-theme](docs/img/hero.png)

One plugin in two halves: a Desktop plugin that paints the surfaces you see, and a small Python half that turns approval, clarify and error hooks into plugin events so "needs you" reaches the Desktop the moment it happens. The classic CLI gets a static colour skin — explicit, opt-in, unanimated.

## Learn the language in 10 seconds

| state | pattern | row mark (24×16 chip) | what it means |
|---|---|---|---|
| `resting` | calm mottle | one small, soft oval | idle; the session's quiet hue |
| `working` | slow passing clouds | a large solid cloud, flat bottom | busy; leave it alone |
| `needs you` | high-contrast zebra stripes | a **filled** chip cut by two bold bars (loudest) | blocked on your answer (approval or clarify) |
| `error` | blanching to pale | a pale **grey hollow square** with a big missing corner (no hue left) | something failed — an errored turn or model call |
| `finished` (unseen) | one eye | an open eye with one dark pupil | a turn completed in a session you are not looking at |

![The five marks on light and dark](docs/img/marks.png)

Behind the chat, the same five patterns are painted as living skin: thousands of pigment sacs, each always in the same place, that open and close. It is calm under the text, sinks away under the composer, and is richest in the margins.

Hue is **which session** — its identity, held for the session's life. Pattern and brightness are **its state**. A state change never touches the hue.

The full vocabulary — signals, precedence, adding your own states, motion — is in [docs/LANGUAGE.md](docs/LANGUAGE.md).

## Where it shows

- **Sidebar row swatches** — every session at a glance: one small state glyph per session row (the pictures in the table above), in that session's hue. The shape is the state; the hue is the session.
- **Every open chat**: a skin of its own behind the conversation, tiles included, over your own background colour. Clouds pass over it while the session works; a state change runs across it as one wave from the composer.
- **The status bar**: the focused session's state in words (`resting`, `working`, `needs you`, `error`).
- **A theme, if you want it**: *Cuttlefish* in **Settings → Appearance**, deep water and sepia, light and dark. The skin works over any other theme too.

All of it sits **beside** core's own amber/emerald status dots. The plugin never hides or replaces them, and never switches your theme or accent colour: picking *Cuttlefish* is up to you.

## Motion

- `still` (default) — at rest, nothing moves. Slow passing clouds run only while the session is working, and a state change is one wave of 1.4 seconds.
- `alive` — a faint cloud passes at rest as well.
- `off` — static frames only, nothing animates.

The plugin honours `prefers-reduced-motion`: under it, nothing animates regardless of config. The skins are finished images, drawn once in a worker; what moves is a mask over them, run by CSS. The plugin has no animation loop.

## Install

```bash
hermes plugins install wisechef-ai/cuttlefish-theme
```

1. Enable the Desktop plugin in **Settings → Plugins** (`cuttlefish-theme`).
2. For the Python half, run `hermes plugins enable cuttlefish-theme`. It makes "needs you" arrive in real time and serves your settings. Without it, the Desktop polls the session list every few seconds and uses the default settings.

If your Desktop connects to Hermes on another machine, install the plugin there too: that is where the Python half runs.

Classic CLI (optional):

```bash
hermes cuttlefish skin                      # install the static colour skin (explicit, never auto-selected)
hermes config set display.skin cuttlefish   # then select it yourself
hermes cuttlefish doctor                    # version, config location, settings summary, warnings, skin state
hermes cuttlefish legend                    # the vocabulary, as your config resolves it right now
```

## Settings

Config file only — there is no settings UI. Everything lives under `plugins.entries.cuttlefish-theme.settings` in `<hermes home>/config.yaml`, and an edit applies **without a restart**: the Desktop re-reads the file when it changes.

```yaml
plugins:
  entries:
    cuttlefish-theme:
      settings:
        intensity: 1.2        # 0..2: how loud the skin is. 1 is as designed, 0 switches the skin behind the chat off (the marks stay)
        motion: still          # still | alive | off
        states:
          # remap a preset — any field you give replaces its default
          needs_you:
            pattern: mottle
          # add a state — a signal, a known pattern, a priority
          compacting:
            when: compacting
            pattern: zebra
            priority: 50
            label: compacting
```

The rules are the same in both halves (they share one set of test vectors): a rejected field keeps its default; a new state or pattern that lacks a valid required field is dropped whole; `null` removes a preset (the `resting` state cannot be removed); every miss produces a warning, never a crash. `hermes cuttlefish doctor` prints a summary and any warnings; `hermes cuttlefish legend` prints every state as your config resolves it. Keys and semantics: [contract/README.md](contract/README.md) and `contract/config-vectors.json`.

## Privacy and safety

- **No connections of its own.** The plugin talks only to the Hermes your Desktop is connected to.
- **No core override.** The Desktop half uses the plugin SDK only (`@hermes/plugin-sdk`, `react`, `react/jsx-runtime`) and never reaches into core's DOM; its one stylesheet paints behind the chat and, where it does, clears the default theme's own sheet under the transcript; the Python half writes no core attributes.
- **State, never text.** The Python half broadcasts session state only — never prompt, command or error text, which is where secrets live.

## Requirements

- Hermes 1.0.4 or later. Tested on 1.1.2.
- The Desktop surfaces need the Hermes Desktop; the classic-CLI skin works everywhere else.

## Development

```bash
make setup    # .venv and desktop/node_modules
make test     # lint, unit tests, acceptance contract
make build    # desktop/src -> desktop/plugin.js
```

The [acceptance contract](contract/README.md) says what the plugin promises. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT — see [LICENSE](LICENSE).
