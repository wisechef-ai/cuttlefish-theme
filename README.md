# Cuttlefish for Hermes Desktop

[![Hermes 1.0.4 or later](https://img.shields.io/badge/Hermes-1.0.4%2B-2b6cb0)](#requirements)
[![MIT license](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

**Four agents are running. Which one needs you?**

A cuttlefish talks with its skin. This plugin gives [Hermes](https://github.com/NousResearch/hermes-agent) Desktop one: every chat has its own colour, and the pattern shows what its agent is doing.

[![Four chats side by side. The striped one is waiting for approval; after one click its skin calms down. Then the other patterns: clouds for working, pale for failed, an eye for finished.](docs/img/film.webp)](https://github.com/wisechef-ai/cuttlefish-theme/releases/download/v2.2.0/cuttlefish-theme-2.2.0.mp4)

*Real app, real agent, sped up. The opening wall is four recordings edited together. [Watch it with sound (23 s)](https://github.com/wisechef-ai/cuttlefish-theme/releases/download/v2.2.0/cuttlefish-theme-2.2.0.mp4).*

## The language

| &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Skin&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; | What it means |
|:---:|---|
| <img src="docs/img/needs-you.webp" width="220" alt="Bold diagonal stripes"> | **Stripes: needs you**<br>The agent is waiting for your approval or your answer. |
| <img src="docs/img/working.webp" width="220" alt="Bright clouds over a dark skin"> | **Clouds: working**<br>A turn is running. Leave it alone. |
| <img src="docs/img/error.webp" width="220" alt="A grey skin with no colour left"> | **Pale: error**<br>A turn or a model call failed. |
| <img src="docs/img/finished.webp" width="220" alt="One eye on a quiet skin"> | **An eye: finished**<br>It finished while you were in another chat. The eye goes when you look. |
| <img src="docs/img/resting.webp" width="220" alt="A calm mottled skin"> | **Mottle: resting**<br>Nothing is happening. |

**The colour is the chat. The pattern is the state.** A chat keeps its colour for life; only an error drains it. All five pictures above are the same chat.

## Install

### In Hermes Desktop

1. Open **Hermes Market** and press **+** (*Install from Git*) at the top right.
2. Paste `https://github.com/wisechef-ai/cuttlefish-theme`, then choose **Review repository** and **Install**.

That's all: it turns on right away. It also works when your Desktop is connected to Hermes on another machine.

Hermes marks the plugin as *Unverified* because it isn't from the reviewed catalog. The code is all here if you want to read it first. In the classic layout, Hermes Market is called **Capabilities**.

### In a terminal

If Hermes and the Desktop run on the same computer:

```bash
hermes plugins install wisechef-ai/cuttlefish-theme --enable
hermes gateway restart
```

Then switch **Cuttlefish** on in **Hermes Market → Installed**.

### Requirements

Hermes 1.0.4 or later. Tested on 1.1.2.

## Where you see it

- **Behind every open chat**, side-by-side chats included. The skin is calm under the text and empty under the composer. When the state changes, a wave crosses it.
- **In the sidebar**: a small mark on every row, in that chat's colour. The shapes differ too, so you don't need the colour to read them.
- **In the status bar**: the state of the current chat, in words.
- **As a theme, if you want one**: *Cuttlefish*, light and dark, under **Settings → Appearance**. The skin works over any other theme, and the plugin never changes yours.

![The sidebar marks in a light, a dark and a Nord theme: a small oval, a cloud, a striped chip, a broken grey square and an eye](docs/img/marks.png)

*From top to bottom: resting, working, needs you, error, finished.*

## Settings

Change how loud it is and how much it moves:

```bash
hermes plugins config cuttlefish-theme
```

Or edit `plugins.entries.cuttlefish-theme.settings` in `config.yaml`. Changes apply without a restart.

```yaml
plugins:
  entries:
    cuttlefish-theme:
      settings:
        intensity: 0.7          # 0 to 2. 1 is as designed; 0 leaves only the marks and the status bar
        motion: still           # still | alive | off
        states:
          finished_unseen: null # remove a state you don't want
          compacting:           # or add your own
            when: compacting
            pattern: clouds
            priority: 70
            label: compacting
```

| `motion` | What moves |
|---|---|
| `still` (default) | One wave when the state changes, and clouds while the agent works. At rest, nothing. |
| `alive` | A faint cloud passes at rest too. |
| `off` | Nothing. |

If your system asks for reduced motion, nothing moves, whatever the setting.

A wrong value never breaks anything: it is ignored, and `hermes cuttlefish doctor` tells you why. All signals, patterns and rules are in [the language guide](docs/LANGUAGE.md).

## Privacy and performance

- **It shares state, never text.** The part beside the agent reports that a chat is waiting or has failed. It never sends your prompts, commands or error messages.
- **It makes no connections of its own.** It talks only to the Hermes your Desktop is connected to.
- **It paints behind the chat.** It uses the public plugin SDK, and its stylesheet can't cover, move or recolour the conversation. The tests check every rule in it.
- **It draws each skin once**, in a background worker. After that only a CSS mask moves; there is no animation loop.

## If you don't see it

1. Check that **Cuttlefish** is on in **Hermes Market → Installed**.
2. Restart Hermes.
3. Run `hermes cuttlefish doctor` on the machine where Hermes runs. It prints the version, your settings and any warnings.

The plugin has two parts: one runs in the Desktop, one beside the agent. Without the agent part you still get the skins, with the default settings. "Needs you" can then take a few seconds longer to appear.

To remove the plugin, use **Hermes Market → Installed**, or run `hermes plugins remove cuttlefish-theme`.

## In the classic terminal

There is a matching colour skin for the Hermes CLI. It doesn't move and doesn't show states.

```bash
hermes cuttlefish skin
hermes config set display.skin cuttlefish
```

## Development

```bash
make setup    # .venv and desktop/node_modules
make test     # lint, unit tests, acceptance contract
make build    # desktop/src -> desktop/plugin.js
```

[CONTRIBUTING.md](CONTRIBUTING.md) has the ground rules, and the [acceptance contract](contract/README.md) says what the plugin promises. Found a security problem? See [SECURITY.md](SECURITY.md).

Made by [WiseChef](https://wisechef.ai). [MIT license](LICENSE).
