// js/presets.js — themes, fonts, easings, animation presets, sound library.

export const BASE_THEME = {
  accent: '#7c5cff', accent2: '#22d3ee', bg: '#0a0c17', panel: '#0f1322', surface: '#141a2e',
  element: '#192038', elementHover: '#232b4c', stroke: '#2a3358', text: '#f1f4ff', muted: '#8b94b8',
  danger: '#ff4d6d', success: '#39d98a', warning: '#ffb547',
  radius: 14, glow: 0.5, font: 'Gotham', angle: 135, density: 'comfortable',
};

// Style presets modelled on the visual language of popular Roblox script-hub UIs.
// Names are style references only; Vanta is an independent, original implementation.
const P = (name, tag, o) => ({ name, tag, ...BASE_THEME, ...o });

export const THEME_PRESETS = {
  vanta:       P('Vanta', 'Ink & signal orange', { accent: '#ff5c1c', accent2: '#ff8f3f', bg: '#121210', panel: '#171715', surface: '#1b1b18', element: '#20201d', elementHover: '#2a2a25', stroke: '#33332d', text: '#ecebe4', muted: '#96938a', radius: 8, glow: 0.22, angle: 135, accentInk: '#1a0b04' }),
  aurora:      P('Aurora Glass', 'Hero frost', {}),
  compkiller:  P('Compkiller', 'CS2-style crimson', { accent: '#ff3b4e', accent2: '#ff7a45', bg: '#0a0a0c', panel: '#101013', surface: '#151519', element: '#1b1b21', elementHover: '#26262e', stroke: '#2d2d36', muted: '#8a8a96', radius: 6, glow: 0.7, angle: 0 }),
  fluent:      P('Fluent', 'Frosted win11', { accent: '#0a84ff', accent2: '#4cc2ff', bg: '#16191d', panel: '#1e2227', surface: '#252a30', element: '#2c3239', elementHover: '#363d46', stroke: '#424a54', muted: '#a5b0bd', radius: 8, glow: 0.25, angle: 90 }),
  gamesense:   P('Gamesense', 'Olive & green', { accent: '#4ade80', accent2: '#16a34a', bg: '#0d0f0e', panel: '#121513', surface: '#171b18', element: '#1c211d', elementHover: '#242b26', stroke: '#2b342d', text: '#e8f2ea', muted: '#829688', radius: 4, glow: 0.35, angle: 180 }),
  luna:        P('Luna', 'Pastel nebula', { accent: '#ff6ad5', accent2: '#a78bfa', bg: '#100b1d', panel: '#160f29', surface: '#1d1436', element: '#251a44', elementHover: '#31235a', stroke: '#3b2b6b', text: '#f8f0ff', muted: '#a394c9', radius: 18, glow: 0.8, angle: 160 }),
  neverlose:   P('Neverlose', 'Electric blue', { accent: '#0e9bff', accent2: '#14bfff', bg: '#07090d', panel: '#0a0f17', surface: '#0e1521', element: '#121b2b', elementHover: '#1a2740', stroke: '#1f3350', text: '#eaf4ff', muted: '#7d93b3', radius: 5, glow: 1, angle: 90 }),
  obsidian:    P('Obsidian', 'Violet prism', { accent: '#a855f7', accent2: '#6366f1', bg: '#0b0a0f', panel: '#121018', surface: '#181521', element: '#1f1b2b', elementHover: '#2a2439', stroke: '#322a45', text: '#f3efff', muted: '#958cb0', radius: 8, glow: 0.6 }),
  tokyo:       P('Tokyo Night', 'Indigo dusk', { accent: '#7aa2f7', accent2: '#bb9af7', bg: '#16161e', panel: '#1a1b26', surface: '#1f2335', element: '#24283b', elementHover: '#2f3549', stroke: '#3b4261', text: '#c0caf5', muted: '#737aa2', radius: 10, glow: 0.4 }),
  informant:   P('Informant', 'Terminal mint', { accent: '#34d399', accent2: '#10b981', bg: '#07110f', panel: '#0b1916', surface: '#0f221e', element: '#132b26', elementHover: '#1a3a33', stroke: '#1f4a40', text: '#e6fff7', muted: '#7fb3a3', radius: 6, glow: 0.5, font: 'RobotoMono', angle: 90 }),
  abyss:       P('Abyss', 'Deep sea blue', { accent: '#3b82f6', accent2: '#06b6d4', bg: '#050914', panel: '#081020', surface: '#0c172c', element: '#101e38', elementHover: '#17294b', stroke: '#1e3a66', text: '#e6f0ff', muted: '#7f97bd', radius: 10, glow: 0.55 }),
  akiri:       P('Akiri', 'Orchid velvet', { accent: '#c084fc', accent2: '#f472b6', bg: '#0e0a16', panel: '#150f20', surface: '#1c142c', element: '#241a38', elementHover: '#30234a', stroke: '#3d2d5e', text: '#f6efff', muted: '#9d8fbd', radius: 12, glow: 0.6 }),
  atlas:       P('Atlas', 'Amber navigation', { accent: '#f59e0b', accent2: '#fbbf24', bg: '#0b0f1a', panel: '#101626', surface: '#151d31', element: '#1a243d', elementHover: '#243152', stroke: '#2d3d63', text: '#f5f3ea', muted: '#98a0b8', radius: 8, glow: 0.4 }),
  bracket:     P('Bracket', 'Swiss mono', { accent: '#e5e7eb', accent2: '#9ca3af', bg: '#0c0c0e', panel: '#121214', surface: '#17171a', element: '#1c1c21', elementHover: '#27272e', stroke: '#2c2c34', text: '#f4f4f5', muted: '#8c8c96', radius: 3, glow: 0.15, angle: 0 }),
  center:      P('Center', 'Cyan instrument', { accent: '#22d3ee', accent2: '#38bdf8', bg: '#06090d', panel: '#0a1016', surface: '#0e1720', element: '#12202c', elementHover: '#182c3c', stroke: '#1c3648', text: '#e8f8ff', muted: '#7e9bb0', radius: 10, glow: 0.65 }),
  cerberus:    P('Cerberus', 'Molten red', { accent: '#ef4444', accent2: '#f97316', bg: '#0d0808', panel: '#150d0d', surface: '#1c1212', element: '#241717', elementHover: '#301f1f', stroke: '#3a2525', text: '#fff0ee', muted: '#b18e8a', radius: 8, glow: 0.7 }),
  criminality: P('Criminality', 'Hazard yellow', { accent: '#facc15', accent2: '#fde047', bg: '#0b0b0a', panel: '#121210', surface: '#181815', element: '#1e1e1a', elementHover: '#2a2a23', stroke: '#33332a', text: '#fafaf0', muted: '#a1a18c', radius: 6, glow: 0.45, angle: 0 }),
  discord:     P('Discord', 'Chat-client gray', { accent: '#5865f2', accent2: '#7983f5', bg: '#1e1f22', panel: '#2b2d31', surface: '#313338', element: '#383a40', elementHover: '#404249', stroke: '#4e5058', text: '#f2f3f5', muted: '#b5bac1', radius: 8, glow: 0.25 }),
  elerium:     P('Elerium', 'Dear ImGui gold', { accent: '#f0b429', accent2: '#ffd166', bg: '#0a0a0b', panel: '#111113', surface: '#17171a', element: '#1d1d21', elementHover: '#27272d', stroke: '#2e2e36', text: '#f2f2f2', muted: '#93939c', radius: 2, glow: 0.3, font: 'Roboto', angle: 0 }),
  engo:        P('Engo', 'Seafoam', { accent: '#2dd4bf', accent2: '#5eead4', bg: '#08110f', panel: '#0c1815', surface: '#10201c', element: '#142823', elementHover: '#1b352f', stroke: '#21423b', text: '#e7fbf6', muted: '#84b3a9', radius: 12, glow: 0.5 }),
  finity:      P('Finity', 'Acid lime', { accent: '#a3e635', accent2: '#65a30d', bg: '#0a0d06', panel: '#10150a', surface: '#151c0e', element: '#1a2412', elementHover: '#24311a', stroke: '#2c3b21', text: '#f3f9e7', muted: '#9aa983', radius: 8, glow: 0.45 }),
  flux:        P('Flux', 'Sunset coral', { accent: '#ff7b54', accent2: '#ffb86b', bg: '#100c0c', panel: '#171111', surface: '#1e1616', element: '#261b1b', elementHover: '#332424', stroke: '#3f2d2d', text: '#fff3ec', muted: '#b5968f', radius: 14, glow: 0.55 }),
  gamesneeze:  P('GameSneeze', 'Glacier blue', { accent: '#60a5fa', accent2: '#93c5fd', bg: '#0a0f1a', panel: '#0f1626', surface: '#141e33', element: '#192640', elementHover: '#223457', stroke: '#2b4169', text: '#eff6ff', muted: '#8fa3c2', radius: 9, glow: 0.4 }),
  hydra:       P('Hydra', 'Emerald tide', { accent: '#10b981', accent2: '#06b6d4', bg: '#06100e', panel: '#0a1815', surface: '#0e211d', element: '#122b25', elementHover: '#18382f', stroke: '#1f473b', text: '#e9fff8', muted: '#82b5a5', radius: 10, glow: 0.55 }),
  jan:         P('Jan', 'Silver monochrome', { accent: '#e2e8f0', accent2: '#94a3b8', bg: '#0d0f12', panel: '#14171c', surface: '#1a1e24', element: '#21262e', elementHover: '#2c333d', stroke: '#343c48', text: '#f8fafc', muted: '#94a3b8', radius: 8, glow: 0.3, accentInk: '#0b0d10' }),
  ligma:        P('Ligma', 'Old gold', { accent: '#d4af37', accent2: '#f5d77a', bg: '#0c0b08', panel: '#13110c', surface: '#1a1710', element: '#211d14', elementHover: '#2d271b', stroke: '#3a3222', text: '#faf5e6', muted: '#b0a585', radius: 6, glow: 0.5, accentInk: '#141008' }),
  linoria:     P('Linoria', 'Royal violet', { accent: '#a78bfa', accent2: '#f0abfc', bg: '#15131c', panel: '#1c1926', surface: '#242031', element: '#2b263c', elementHover: '#373049', stroke: '#443a5c', text: '#f1ecff', muted: '#a193bd', radius: 6, glow: 0.45 }),
  luminosity:  P('Luminosity', 'Neon bloom', { accent: '#e879f9', accent2: '#818cf8', bg: '#0f0d1a', panel: '#151327', surface: '#1c1933', element: '#231f40', elementHover: '#2f2953', stroke: '#3a3268', text: '#f7f2ff', muted: '#9f95c7', radius: 16, glow: 0.7 }),
  mercury:     P('Mercury', 'Liquid chrome', { accent: '#94a3b8', accent2: '#38bdf8', bg: '#0b0e12', panel: '#11161d', surface: '#171d26', element: '#1d2530', elementHover: '#27313f', stroke: '#303c4d', text: '#eef2f7', muted: '#8c9aae', radius: 10, glow: 0.4 }),
  octernal:    P('Octernal', 'Ultraviolet + teal', { accent: '#8b5cf6', accent2: '#2dd4bf', bg: '#090b12', panel: '#0f1320', surface: '#141a2b', element: '#192136', elementHover: '#222d4a', stroke: '#29385c', text: '#eff2ff', muted: '#8793b8', radius: 10, glow: 0.5 }),
  orion:       P('Orion', 'Starfield navy', { accent: '#60a5fa', accent2: '#e0f2fe', bg: '#070b14', panel: '#0c1220', surface: '#111a2e', element: '#162240', elementHover: '#1e2e54', stroke: '#263a68', text: '#eef6ff', muted: '#8298bf', radius: 12, glow: 0.6 }),
  pphud:       P('PPHud', 'HUD rose', { accent: '#f43f5e', accent2: '#fb7185', bg: '#0b0909', panel: '#120e0e', surface: '#181212', element: '#1f1717', elementHover: '#2a1f1f', stroke: '#352525', text: '#fff1f2', muted: '#b39096', radius: 4, glow: 0.6, angle: 0 }),
  pepsi:       P('Pepsi', 'Cobalt & red', { accent: '#2563eb', accent2: '#ef4444', bg: '#0a0e17', panel: '#0f1522', surface: '#141d2f', element: '#19263e', elementHover: '#223350', stroke: '#2b3f63', text: '#eff4ff', muted: '#8a9bbb', radius: 12, glow: 0.5 }),
  rayfield:    P('Rayfield', 'Friendly indigo', { accent: '#7c6cff', accent2: '#4f9cff', bg: '#0e0e12', panel: '#141418', surface: '#1a1a20', element: '#212128', elementHover: '#2b2b34', stroke: '#33333e', text: '#f2f2f7', muted: '#8f8f9f', radius: 10, glow: 0.5 }),
  shadow:      P('Shadow', 'Blackout violet', { accent: '#8b5cf6', accent2: '#5b21b6', bg: '#050506', panel: '#0a0a0d', surface: '#101014', element: '#15151b', elementHover: '#1e1e26', stroke: '#252530', text: '#f1efff', muted: '#85819c', radius: 8, glow: 0.8 }),
  splix:       P('Splix', 'Lime + cyan', { accent: '#84cc16', accent2: '#22d3ee', bg: '#08100c', panel: '#0c1711', surface: '#112018', element: '#16291f', elementHover: '#1d382b', stroke: '#244536', text: '#f0fdf4', muted: '#8fb3a0', radius: 10, glow: 0.5 }),
  vanis:       P('Vanis', 'Noir gold', { accent: '#eab308', accent2: '#fde68a', bg: '#08080a', panel: '#0e0e11', surface: '#141418', element: '#1a1a1f', elementHover: '#24242b', stroke: '#2c2c35', text: '#faf8ef', muted: '#9c9786', radius: 6, glow: 0.55, accentInk: '#141008' }),
  venus:       P('Venus', 'Rose quartz', { accent: '#f472b6', accent2: '#fb7185', bg: '#120a0f', panel: '#1a0f16', surface: '#22141d', element: '#2a1925', elementHover: '#38212f', stroke: '#452a3b', text: '#fff1f7', muted: '#b891a7', radius: 16, glow: 0.6 }),
  void:        P('Void', 'Monochrome static', { accent: '#ffffff', accent2: '#a1a1aa', bg: '#060607', panel: '#0c0c0e', surface: '#111114', element: '#17171b', elementHover: '#212127', stroke: '#292930', text: '#fafafa', muted: '#8e8e98', radius: 2, glow: 0.5, accentInk: '#08080a', angle: 0 }),
  yun:         P('Yun', 'Sakura dusk', { accent: '#f9a8d4', accent2: '#c4b5fd', bg: '#110c1a', panel: '#181122', surface: '#1f162d', element: '#271c39', elementHover: '#33254a', stroke: '#402e5c', text: '#fdf2ff', muted: '#a794c2', radius: 14, glow: 0.6, accentInk: '#1a0f1c' }),
  xsx:         P('XSX', 'Signal red', { accent: '#ff2d55', accent2: '#ff375f', bg: '#070708', panel: '#0d0d0f', surface: '#131316', element: '#19191d', elementHover: '#232329', stroke: '#2a2a31', text: '#f5f5f7', muted: '#8a8a94', radius: 4, glow: 0.85, angle: 0 }),
  hologram:    P('Hologram', 'Iridescent glass', { accent: '#67e8f9', accent2: '#c084fc', bg: '#060d14', panel: '#0a1620', surface: '#0f1f2d', element: '#13283a', elementHover: '#1a354c', stroke: '#20425f', text: '#e8fbff', muted: '#7ea6bd', radius: 14, glow: 0.9, accentInk: '#06131c' }),
  synthwave:   P('Synthwave', 'Retro magenta', { accent: '#ff2d95', accent2: '#00e5ff', bg: '#12061f', panel: '#1a0a2c', surface: '#220e3a', element: '#2b1348', elementHover: '#3a1a60', stroke: '#472478', text: '#fff0ff', muted: '#b48bd0', radius: 8, glow: 0.9, angle: 180 }),
  carbon:      P('Carbon', 'Race orange', { accent: '#f97316', accent2: '#facc15', bg: '#0a0a0b', panel: '#101012', surface: '#161618', element: '#1c1c20', elementHover: '#27272c', stroke: '#2f2f36', text: '#f4f4f5', muted: '#8d8d95', radius: 6, glow: 0.4, angle: 0 }),
  prism:       P('Prism', 'Sky to rose', { accent: '#38bdf8', accent2: '#f472b6', bg: '#0a0e18', panel: '#101625', surface: '#161f33', element: '#1c2842', elementHover: '#263657', stroke: '#2f4369', text: '#f0f7ff', muted: '#8aa0c2', radius: 14, glow: 0.65 }),
  ember:       P('Midnight Ember', 'Warm dark', { accent: '#ff6b35', accent2: '#ffd166', bg: '#0d0a0f', panel: '#141017', surface: '#1b1520', element: '#221a29', elementHover: '#2e2338', stroke: '#3a2c47', text: '#fff4ed', muted: '#b399a8', radius: 12, glow: 0.6 }),
};

export const THEME_KEYS = ['accent', 'accent2', 'bg', 'panel', 'surface', 'element', 'elementHover', 'stroke', 'text', 'muted', 'danger', 'success', 'warning'];

export const FONTS = [
  { id: 'Gotham', label: 'Gotham — Roblox default', css: "'Instrument Sans', 'Gotham', system-ui, sans-serif", weight: 500, headingWeight: 700 },
  { id: 'GothamBold', label: 'Gotham Bold — chunky', css: "'Instrument Sans', 'Gotham', system-ui, sans-serif", weight: 700, headingWeight: 800 },
  { id: 'BuilderSans', label: 'Builder Sans — tech', css: "'Space Grotesk', 'Instrument Sans', sans-serif", weight: 500, headingWeight: 700 },
  { id: 'SourceSans', label: 'Source Sans — fluent', css: "'Roboto', 'Segoe UI', sans-serif", weight: 500, headingWeight: 700 },
  { id: 'Roboto', label: 'Roboto — android', css: "'Roboto', system-ui, sans-serif", weight: 500, headingWeight: 700 },
  { id: 'RobotoMono', label: 'Roboto Mono — terminal', css: "'DM Mono', 'Roboto Mono', monospace", weight: 500, headingWeight: 700 },
  { id: 'Ubuntu', label: 'Ubuntu — linux', css: "'Ubuntu', 'Instrument Sans', sans-serif", weight: 500, headingWeight: 700 },
  { id: 'FredokaOne', label: 'Fredoka — playful', css: "'Fredoka', 'Instrument Sans', sans-serif", weight: 500, headingWeight: 600 },
  { id: 'Rajdhani', label: 'Rajdhani — HUD', css: "'Rajdhani', 'Instrument Sans', sans-serif", weight: 600, headingWeight: 700 },
  { id: 'Orbitron', label: 'Orbitron — sci-fi', css: "'Orbitron', 'Instrument Sans', sans-serif", weight: 500, headingWeight: 800 },
];

export const fontMeta = (id) => FONTS.find((f) => f.id === id) || FONTS[0];

// Easing names match the runtime's parser: <Style><Direction>.
export const EASINGS = ['Linear', 'SineIn', 'SineOut', 'SineInOut', 'QuadIn', 'QuadOut', 'QuadInOut', 'CubicIn', 'CubicOut', 'CubicInOut', 'QuartOut', 'ExpoOut', 'BackIn', 'BackOut', 'ElasticOut', 'BounceOut'];

export const ANIM_TRIGGERS = [
  { id: 'open', label: 'On open' },
  { id: 'hover', label: 'On hover' },
  { id: 'click', label: 'On click' },
  { id: 'loop', label: 'Loop forever' },
];

export const ANIM_PROPS = [
  { id: 'opacity', label: 'Opacity', min: 0, max: 1, step: 0.01, def: 0 },
  { id: 'offsetY', label: 'Offset Y (px)', min: -200, max: 200, step: 1, def: 24 },
  { id: 'offsetX', label: 'Offset X (px)', min: -200, max: 200, step: 1, def: 24 },
  { id: 'scale', label: 'Scale', min: 0.2, max: 3, step: 0.01, def: 0.9 },
  { id: 'rotation', label: 'Rotation (deg)', min: -360, max: 360, step: 1, def: 0 },
  { id: 'glow', label: 'Glow (0–1)', min: 0, max: 1, step: 0.01, def: 0 },
];

// Keyframe times are stored in seconds relative to animation start.
const tr = (prop, pairs, ease = 'QuadOut') => ({ prop, keys: pairs.map(([t, v]) => ({ t, v, ease })) });

export const ANIM_PRESETS = [
  { id: 'fade', name: 'Fade In', trigger: 'open', duration: 0.45, tracks: [tr('opacity', [[0, 0], [0.45, 1]])] },
  { id: 'slide-up', name: 'Slide Up', trigger: 'open', duration: 0.5, tracks: [tr('opacity', [[0, 0], [0.3, 1]]), tr('offsetY', [[0, 26], [0.5, 0]], 'QuartOut')] },
  { id: 'slide-right', name: 'Slide In From Left', trigger: 'open', duration: 0.5, tracks: [tr('opacity', [[0, 0], [0.3, 1]]), tr('offsetX', [[0, -30], [0.5, 0]], 'QuartOut')] },
  { id: 'pop', name: 'Pop In', trigger: 'open', duration: 0.45, tracks: [tr('opacity', [[0, 0], [0.18, 1]]), tr('scale', [[0, 0.82], [0.3, 1.04, 'BackOut'], [0.45, 1, 'SineOut']], 'QuadOut')] },
  { id: 'blur-in', name: 'Glow Up', trigger: 'open', duration: 0.6, tracks: [tr('opacity', [[0, 0], [0.4, 1]]), tr('glow', [[0, 0], [0.35, 1], [0.6, 0.2]], 'SineOut')] },
  { id: 'hover-lift', name: 'Hover Lift', trigger: 'hover', duration: 0.22, tracks: [tr('offsetY', [[0, 0], [0.22, -4], [0.22, -4]], 'QuadOut'), tr('glow', [[0, 0], [0.22, 0.8]], 'SineOut')] },
  { id: 'click-press', name: 'Click Press', trigger: 'click', duration: 0.18, tracks: [tr('scale', [[0, 1], [0.07, 0.95], [0.18, 1]], 'QuadOut')] },
  { id: 'pulse', name: 'Pulse Loop', trigger: 'loop', duration: 1.4, tracks: [tr('scale', [[0, 1], [0.7, 1.03], [1.4, 1]], 'SineInOut')] },
  { id: 'float', name: 'Float Loop', trigger: 'loop', duration: 2.4, tracks: [tr('offsetY', [[0, 0], [1.2, -5], [2.4, 0]], 'SineInOut')] },
  { id: 'glow-loop', name: 'Glow Pulse Loop', trigger: 'loop', duration: 1.8, tracks: [tr('glow', [[0, 0.1], [0.9, 0.9], [1.8, 0.1]], 'SineInOut')] },
  { id: 'shimmer', name: 'Sweep Loop', trigger: 'loop', duration: 2.2, tracks: [tr('offsetX', [[0, -6], [1.1, 6], [2.2, -6]], 'SineInOut')] },
  { id: 'spin', name: 'Slow Spin Loop', trigger: 'loop', duration: 6, tracks: [tr('rotation', [[0, 0], [6, 360]], 'Linear')] },
];

export const SOUND_LIBRARY = [
  { id: 'hover-soft', name: 'Soft hover tick', src: 'rbxassetid://10066931761', synth: { f: 980, to: 1150, d: 0.05, g: 0.05, w: 'sine' } },
  { id: 'click-crisp', name: 'Crisp click', src: 'rbxassetid://6895079853', synth: { f: 620, to: 380, d: 0.07, g: 0.1, w: 'triangle' } },
  { id: 'popup', name: 'Popup / notification', src: 'rbxassetid://225320558', synth: { f: 520, to: 780, d: 0.16, g: 0.08, w: 'sine' } },
  { id: 'classic-click', name: 'Classic click (2008)', src: 'rbxassetid://12221967', synth: { f: 440, to: 440, d: 0.04, g: 0.1, w: 'square' } },
  { id: 'modern-hover', name: 'Modern hover swell', src: 'rbxassetid://13149356536', synth: { f: 300, to: 520, d: 0.09, g: 0.06, w: 'sine' } },
  { id: 'soft-thud', name: 'Deep thud', src: 'rbxassetid://12222017', synth: { f: 150, to: 70, d: 0.16, g: 0.14, w: 'sine' } },
];

export const SOUND_SLOTS = [
  { key: 'hover', label: 'Hover', def: 'rbxassetid://10066931761', synth: SOUND_LIBRARY[0].synth },
  { key: 'click', label: 'Click', def: 'rbxassetid://6895079853', synth: SOUND_LIBRARY[1].synth },
  { key: 'toggleOn', label: 'Toggle On', def: 'rbxassetid://6895079853', synth: { f: 520, to: 820, d: 0.09, g: 0.08, w: 'triangle' } },
  { key: 'toggleOff', label: 'Toggle Off', def: 'rbxassetid://6895079853', synth: { f: 700, to: 380, d: 0.09, g: 0.08, w: 'triangle' } },
  { key: 'open', label: 'Window Open', def: 'rbxassetid://13149356536', synth: { f: 280, to: 620, d: 0.22, g: 0.08, w: 'sine' } },
  { key: 'close', label: 'Window Close', def: 'rbxassetid://10066931761', synth: { f: 520, to: 200, d: 0.2, g: 0.08, w: 'sine' } },
  { key: 'notify', label: 'Notification', def: 'rbxassetid://225320558', synth: SOUND_LIBRARY[2].synth },
  { key: 'error', label: 'Error', def: 'rbxassetid://12222017', synth: { f: 200, to: 120, d: 0.2, g: 0.12, w: 'sawtooth' } },
  { key: 'success', label: 'Success', def: 'rbxassetid://225320558', synth: { f: 520, to: 1040, d: 0.22, g: 0.08, w: 'sine' } },
];

export const VARIABLE_TYPES = [
  { id: 'bool', label: 'Boolean', def: false },
  { id: 'number', label: 'Number', def: 0 },
  { id: 'string', label: 'String', def: '' },
  { id: 'color', label: 'Color3', def: '#ff5c1c' },
  { id: 'key', label: 'KeyCode', def: 'RightShift' },
  { id: 'list', label: 'List (table)', def: [] },
];

export function makeTheme(presetId) {
  const p = THEME_PRESETS[presetId] || THEME_PRESETS.vanta;
  const theme = { preset: presetId in THEME_PRESETS ? presetId : 'vanta' };
  for (const k of Object.keys(BASE_THEME)) theme[k] = p[k];
  if (p.accentInk) theme.accentInk = p.accentInk; else theme.accentInk = '#ffffff';
  return theme;
}
