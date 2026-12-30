# Changelog

## 2.2.0

First public release of the Desktop plugin.

- **Every open chat wears its own skin.** A dense chromatophore field lies behind the conversation, edge to edge, side-by-side chats included.
  The hue is the session, the pattern is its state.
- **Five states**: resting (calm mottle), working (passing clouds), needs you (zebra stripes), error (blanched), finished and unseen (one eye).
  They also show as a mark on every sidebar row and in words in the status bar.
- **State changes travel.** A wave leaves the composer and crosses the skin.
- **Drawn once, off the main thread.** A worker paints each skin into an image; only a mask moves. There is no animation loop.
- **A Cuttlefish theme** in Settings, Appearance, light and dark. Optional: the skin works over any theme.
- **Settings in `config.yaml`**, applied without a restart: intensity, motion, and your own states and patterns.
- **Python half**: approval, clarify and error hooks reach the Desktop as events that carry state only, never text.
- **Classic CLI**: a static colour skin (`hermes cuttlefish skin`), plus `doctor` and `legend`.
- The animated terminal engine of 0.x is gone.
- Needs Hermes 1.0.4 or later.
