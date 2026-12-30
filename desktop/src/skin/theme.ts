// The Cuttlefish theme: listed in Settings > Appearance, picked by the user, never applied by us. The chrome keeps to the
// colours no session can have (ink, leucophore white, sepia: the ink is where the genus gets its name), so the only hue on
// screen is the session's. Under any other theme the skin still paints, over that theme's own ground.
export const CUTTLEFISH_THEME = {
  name: 'cuttlefish-skin', // not `cuttlefish`: the classic-CLI skin of that name reaches the Desktop as a theme of its own
  label: 'Cuttlefish',
  description: 'Deep water and sepia. Each chat wears its own living skin.',
  colors: {
    background: '#f3f2ee', foreground: '#1b1a18', card: '#fbfaf7', cardForeground: '#1b1a18', muted: '#e7e5de', mutedForeground: '#5f5b53',
    popover: '#fbfaf7', popoverForeground: '#1b1a18', primary: '#6a4528', primaryForeground: '#fbf8f2', secondary: '#e5e3dc', secondaryForeground: '#33302b',
    accent: '#e7e5de', accentForeground: '#1b1a18', border: '#d6d3ca', input: '#c4c0b6', ring: '#6a4528', destructive: '#b3293d', destructiveForeground: '#ffffff',
    sidebarBackground: '#edebe5', sidebarBorder: '#d6d3ca', userBubble: '#e5e3dc', userBubbleBorder: '#d6d3ca',
  },
  darkColors: {
    background: '#070a10', foreground: '#ece8df', card: '#10141b', cardForeground: '#ece8df', muted: '#161a21', mutedForeground: '#a19d95',
    popover: '#0d1118', popoverForeground: '#ece8df', primary: '#d6b48c', primaryForeground: '#17110a', secondary: '#1a1e26', secondaryForeground: '#ece8df',
    accent: '#1d212a', accentForeground: '#ece8df', border: '#242933', input: '#333945', ring: '#d6b48c', destructive: '#f0949e', destructiveForeground: '#0e0e10',
    sidebarBackground: '#0a0d13', sidebarBorder: '#181c24', userBubble: '#141922', userBubbleBorder: '#1d232e',
  },
} as const
