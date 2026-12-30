// The cuttlefish desktop domain's one public door (contract/README.md "API the domain must export").
// Everything the adapter layer may use is re-exported here, and nothing under desktop/src/domain
// is reachable except through it (test_S2). The domain is PURE: no SDK, no DOM, no clock, no
// randomness: time arrives as an argument.
export {
  blake2b, seededStream, utf8,
} from './blake2b.ts'
export {
  allocate, ARC_END, ARC_START, hueDistance, hueOfSlot, preferredSlot, SLOTS, type Allocation,
} from './identity.ts'
export { renderStrip, renderSwatch } from './marks.ts'
export {
  contrast, inkFor, palette, type Palette,
} from './ink.ts'
export {
  GLYPH_H, GLYPH_W, glyphExtras, glyphOf, type GlyphDot, type GlyphExtra, type Shape, STRIP_K,
} from './glyph.ts'
export {
  acceptResolved, DEFAULT_SETTINGS, patternOf, resolveSettings, stateFor,
} from './settings.ts'
export {
  initialFeed, knownSessions, POLL_INTERVAL_MS, pollPlan, reduceFeed, signalsOf,
  type FeedInput, type FeedModel, type SessionRec,
} from './feed.ts'
export {
  configPlan, initialConfigWatch, type ConfigWatch,
} from './configwatch.ts'
export {
  hexToRgb, oklchToHex, rgbToHex, rgbToOklab, type Lab, type Lch, type Rgb,
} from './oklch.ts'
export type {
  Dot, Motion, PatternKind, PatternSpec, Settings, Signal, StateSpec, SwatchInput, Warning,
} from './types.ts'
export { PATTERN_KINDS, SIGNALS } from './types.ts'
