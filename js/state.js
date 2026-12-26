// js/state.js — project state, history (undo/redo), persistence, helpers.

import { makeTheme, THEME_PRESETS, SOUND_SLOTS, fontMeta, ANIM_PRESETS } from './presets.js';
import { defaultProps, defaultStyle, COMPONENTS } from './components.js';

const STORAGE_KEY = 'vanta-ui-studio.project.v1';

export const uid = (prefix = 'el') => `${prefix}_${Math.random().toString(36).slice(2, 8)}`;

export const clone = (v) => JSON.parse(JSON.stringify(v));

export function safeIdent(name) {
  const s = String(name || '').trim().replace(/[^A-Za-z0-9_]/g, '_').replace(/^(\d)/, '_$1');
  return s || 'element';
}

function animFromPreset(presetId, name) {
  const found = presetById(presetId);
  if (!found) return null;
  const a = clone(found);
  delete a.id;
  return { id: uid('anim'), name: name || a.name, trigger: a.trigger, duration: a.duration, delay: 0, loop: a.trigger === 'loop', tracks: a.tracks };
}

function presetById(id) {
  return ANIM_PRESETS.find((p) => p.id === id);
}

function defaultSounds() {
  const map = {};
  for (const s of SOUND_SLOTS) map[s.key] = s.def;
  return { enabled: true, volume: 0.5, map };
}

export function makeWindow() {
  return {
    title: 'VANTA HUB', subtitle: 'Season 4  •  v2.1.0', width: 780, height: 530, sidebarWidth: 178,
    topbarHeight: 62, showProfile: true, showSearch: true, showFooter: true, footer: 'v1.4.2  •  Crafted with Vanta Studio',
    showClose: true, showMinimize: true, showAccent: true, glow: 0.75, gradientAngle: 135, background: '',
    toggleKey: 'RightShift', locked: false, anims: [],
  };
}

export function makeElement(type, propsOverride = {}, extra = {}) {
  return {
    id: uid('el'), type, props: { ...defaultProps(type), ...propsOverride }, style: defaultStyle(),
    bind: null, anims: [], ...extra,
  };
}

export function sampleProject() {
  const setStyle = (el, s) => { Object.assign(el.style, s); return el; };
  const vars = [
    { name: 'silent_aim', type: 'bool', default: true, note: 'Master switch for silent aim' },
    { name: 'aimbot_fov', type: 'number', default: 140, note: 'FOV radius in pixels' },
    { name: 'aimbot_smoothing', type: 'number', default: 0.18, note: 'Smoothing factor' },
    { name: 'esp_enabled', type: 'bool', default: false, note: 'Draw ESP boxes' },
    { name: 'esp_color', type: 'color', default: '#ff4d6d', note: 'Enemy highlight color' },
    { name: 'aim_key', type: 'key', default: 'E', note: 'Hold to aim' },
    { name: 'config_name', type: 'string', default: 'default', note: 'Active config name' },
  ];

  const overview = {
    id: uid('tab'), name: 'Overview', icon: 'box', anims: [animFromPreset('fade', 'Page Fade')],
    elements: [
      { ...makeElement('section', { label: 'Command center', subtitle: 'Live session overview', icon: 'layers' }) },
      setStyle(makeElement('profile', { fallbackName: 'VantaDev', statusText: 'Executing', layout: 'card' }), { span: 'half' }),
      setStyle(makeElement('stat', { label: 'Tracked players', value: '128', icon: 'crosshair', trend: '+12%', tone: 'accent' }), { span: 'half' }),
      setStyle(makeElement('progress', { label: 'Module sync', value: 86, max: 100, suffix: '%', icon: 'cpu' }), { span: 'half' }),
      setStyle(makeElement('stat', { label: 'Latency', value: '42 ms', icon: 'signal', trend: 'stable', tone: 'success' }), { span: 'half', glow: 0.15 }),
      { ...makeElement('callout', { title: 'v2.1 is live', text: 'New projectile solver, silent aim rewrite and a faster config loader. Rejoin your server after updating.', tone: 'accent', icon: 'sparkles' }) },
      { ...makeElement('section', { label: 'Quick actions', subtitle: 'One-click routines', icon: 'zap' }) },
      { ...makeElement('button', { label: 'Reload configuration', icon: 'undo', variant: 'ghost', desc: '' }) },
      setStyle(makeElement('button', { label: 'Panic — disable everything', icon: 'shield', variant: 'danger', desc: '' }), { span: 'half' }),
      setStyle(makeElement('button', { label: 'Save settings', icon: 'save', variant: 'accent', desc: '' }), { span: 'half' }),
    ],
  };

  const aimbot = {
    id: uid('tab'), name: 'Aimbot', icon: 'crosshair', anims: [animFromPreset('slide-up', 'Page Slide')],
    elements: [
      { ...makeElement('section', { label: 'Targeting', subtitle: 'Who gets hit and how', icon: 'crosshair' }) },
      { ...makeElement('toggle', { label: 'Silent aim', desc: 'Redirects shots without moving your camera', icon: 'crosshair', default: true }, { bind: 'silent_aim', anims: [animFromPreset('hover-lift')] }) },
      { ...makeElement('dropdown', { label: 'Target priority', options: ['Closest to crosshair', 'Lowest health', 'Nearest player', 'Highest threat'], default: 'Closest to crosshair', icon: 'dot' }) },
      { ...makeElement('slider', { label: 'FOV radius', min: 10, max: 500, step: 1, default: 140, suffix: ' px', decimals: 0, icon: 'gauge' }, { bind: 'aimbot_fov' }) },
      { ...makeElement('slider', { label: 'Smoothing', min: 0.01, max: 1, step: 0.01, default: 0.18, suffix: '', decimals: 2, icon: 'activity' }, { bind: 'aimbot_smoothing' }) },
      { ...makeElement('toggle', { label: 'Team check', desc: 'Skip teammates and party members', icon: 'shield', default: true }) },
      { ...makeElement('keybind', { label: 'Aim key', default: 'E', mode: 'Hold', icon: 'keyboard' }, { bind: 'aim_key' }) },
      { ...makeElement('section', { label: 'Hitscan', subtitle: 'Projectile behaviour', icon: 'zap' }) },
      { ...makeElement('dropdown', { label: 'Hit part', options: ['Head', 'Torso', 'Nearest visible'], default: 'Head', icon: 'hash' }) },
      { ...makeElement('badge', { text: 'BETA', tone: 'warning', icon: 'sparkles' }) },
    ],
  };

  const visuals = {
    id: uid('tab'), name: 'Visuals', icon: 'eye', anims: [animFromPreset('slide-up', 'Page Slide')],
    elements: [
      { ...makeElement('section', { label: 'ESP', subtitle: 'Draw players through geometry', icon: 'eye' }) },
      { ...makeElement('toggle', { label: 'Box ESP', desc: '2D bounding boxes with health bars', icon: 'box', default: false }, { bind: 'esp_enabled' }) },
      setStyle(makeElement('colorpicker', { label: 'Enemy color', default: '#ff4d6d', icon: 'palette' }, { bind: 'esp_color' }), { span: 'half' }),
      setStyle(makeElement('colorpicker', { label: 'Team color', default: '#39d98a', icon: 'palette' }), { span: 'half' }),
      { ...makeElement('slider', { label: 'Max distance', min: 100, max: 3000, step: 50, default: 800, suffix: ' studs', decimals: 0, icon: 'signal' }) },
      { ...makeElement('toggle', { label: 'Skeleton', desc: 'Draw limb lines using character joints', icon: 'activity', default: true }) },
      { ...makeElement('callout', { title: 'Visibility note', text: 'ESP renders on top of walls. In tournament servers expect admins to review clips.', tone: 'warning', icon: 'info' }) },
    ],
  };

  const config = {
    id: uid('tab'), name: 'Config', icon: 'settings', anims: [animFromPreset('fade', 'Page Fade')],
    elements: [
      { ...makeElement('section', { label: 'Profiles', subtitle: 'Save and share your setup', icon: 'folder' }) },
      { ...makeElement('input', { label: 'Config name', placeholder: 'e.g. ranked-legit', default: 'default', icon: 'type' }, { bind: 'config_name' }) },
      { ...makeElement('textarea', { label: 'Notes', placeholder: 'What changed in this preset?', default: 'Legit settings for ranked.\nSmoothing 0.22, FOV 96.', lines: 3, icon: 'align' }) },
      setStyle(makeElement('button', { label: 'Save config', icon: 'save', variant: 'accent', desc: '' }), { span: 'half' }),
      setStyle(makeElement('button', { label: 'Load config', icon: 'folder', variant: 'outline', desc: '' }), { span: 'half' }),
      setStyle(makeElement('button', { label: 'Delete profile', icon: 'trash', variant: 'danger', desc: '' }), { span: 'half' }),
      setStyle(makeElement('button', { label: 'Copy share code', icon: 'copy', variant: 'ghost', desc: '' }), { span: 'half' }),
      { ...makeElement('image', { src: '', height: 96, fit: 'cover', caption: 'Drop an image asset ID to show a banner here.' }) },
    ],
  };

  return {
    meta: { name: 'Vanta Example Hub', author: 'yourname', version: '1.0.0', description: 'Example project — replace every element with your own.', repo: '', repoUser: 'yourname', repoName: 'my-hub-ui', branch: 'main', pageUrl: '' },
    theme: makeTheme('aurora'),
    window: { ...makeWindow(), anims: [animFromPreset('pop', 'Window Open')] },
    sounds: defaultSounds(),
    variables: vars,
    tabs: [overview, aimbot, visuals, config],
  };
}

export function emptyProject() {
  return {
    meta: { name: 'Untitled Hub', author: 'yourname', version: '1.0.0', description: '', repo: '', repoUser: 'yourname', repoName: 'my-hub-ui', branch: 'main', pageUrl: '' },
    theme: makeTheme('neverlose'), window: makeWindow(), sounds: defaultSounds(), variables: [],
    tabs: [{ id: uid('tab'), name: 'Main', icon: 'box', anims: [], elements: [] }],
  };
}

// ---------------------------------------------------------------------------
// Runtime state
// ---------------------------------------------------------------------------

export const state = {
  project: null,
  activeTabId: null,
  selectedId: 'window',
  ui: {
    zoom: 1, preview: false, timelineOpen: true, railTab: 'elements',
    animId: null, keySel: null, playhead: 0, playing: false,
    themeFocus: false, paletteSearch: '', leftCollapsed: false, rightCollapsed: false,
  },
  history: { undo: [], redo: [], lastKey: '', lastTime: 0 },
};

export const MAX_HISTORY = 80;

const listeners = new Set();
export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
export function emit(...kinds) { for (const fn of listeners) fn(kinds); }

export function snapshot() { return JSON.stringify(projectData()); }
export function projectData() {
  const p = state.project;
  return { meta: p.meta, theme: p.theme, window: p.window, sounds: p.sounds, variables: p.variables, tabs: p.tabs };
}

/** Mutate the project, push undo history (coalesced by key), autosave, notify. */
export function commit(label, fn, opts = {}) {
  const { kinds = ['canvas', 'structure', 'inspector', 'timeline'], coalesce = '', history = true } = opts;
  const before = snapshot();
  fn(state.project);
  if (history) pushUndo(before, coalesce || label);
  saveLocal();
  emit(...kinds);
}

function pushUndo(snap, key) {
  const h = state.history;
  const now = Date.now();
  if (key && h.lastKey === key && now - h.lastTime < 700) { h.lastTime = now; return; }
  h.undo.push({ snap, label: key || 'edit' });
  if (h.undo.length > MAX_HISTORY) h.undo.shift();
  h.redo.length = 0;
  h.lastKey = key || '';
  h.lastTime = now;
}

export function undo() {
  const h = state.history;
  if (!h.undo.length) return;
  const entry = h.undo.pop();
  h.redo.push({ snap: snapshot(), label: entry.label });
  applyRestore(entry.snap);
  h.lastKey = '';
}
export function redo() {
  const h = state.history;
  if (!h.redo.length) return;
  const entry = h.redo.pop();
  h.undo.push({ snap: snapshot(), label: entry.label });
  applyRestore(entry.snap);
  h.lastKey = '';
}
function applyRestore(snap) {
  state.project = JSON.parse(snap);
  ensureSelection();
  saveLocal();
  emit('canvas', 'structure', 'inspector', 'timeline', 'history');
}

export function ensureSelection() {
  const p = state.project;
  if (!p.tabs.find((t) => t.id === state.activeTabId)) state.activeTabId = p.tabs[0]?.id || null;
  const sel = state.selectedId;
  if (sel && sel.startsWith('el:')) {
    if (!findElement(sel.slice(3))) state.selectedId = 'window';
  } else if (sel && sel.startsWith('tab:')) {
    if (!p.tabs.find((t) => t.id === sel.slice(4))) state.selectedId = 'window';
  }
}

export function saveLocal() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(projectData())); } catch { /* quota / private mode */ }
}

export function loadLocal() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    return migrate(data);
  } catch { return null; }
}

export function migrate(data) {
  const base = sampleProject();
  const out = { ...base, ...data };
  out.meta = { ...base.meta, ...(data.meta || {}) };
  out.window = { ...makeWindow(), ...(data.window || {}) };
  out.sounds = { enabled: true, volume: 0.5, ...(data.sounds || {}), map: { ...defaultSounds().map, ...((data.sounds || {}).map || {}) } };
  out.theme = { ...makeTheme('aurora'), ...(data.theme || {}) };
  out.variables = Array.isArray(data.variables) ? data.variables : [];
  out.tabs = Array.isArray(data.tabs) ? data.tabs.map((t) => ({ anims: [], ...t, elements: (t.elements || []).map((el) => ({ anims: [], bind: null, ...el, props: { ...(COMPONENTS[el.type]?.defaults || {}), ...(el.props || {}) }, style: { ...defaultStyle(), ...(el.style || {}) } })) })) : base.tabs;
  if (!out.tabs.length) out.tabs = base.tabs.slice(0, 1);
  return out;
}

export function initState() {
  const saved = loadLocal();
  state.project = saved || sampleProject();
  state.activeTabId = state.project.tabs[0].id;
  state.selectedId = 'window';
  state.history = { undo: [], redo: [], lastKey: '', lastTime: 0 };
}

export function replaceProject(data, label = 'import') {
  const before = snapshot();
  state.project = migrate(clone(data));
  pushUndo(before, label);
  state.activeTabId = state.project.tabs[0]?.id || null;
  state.selectedId = 'window';
  state.ui.animId = null; state.ui.keySel = null;
  saveLocal();
  emit('canvas', 'structure', 'inspector', 'timeline', 'history');
}

// ---------------------------------------------------------------------------
// Selection + lookups
// ---------------------------------------------------------------------------

export function activeTab() {
  return state.project.tabs.find((t) => t.id === state.activeTabId) || state.project.tabs[0];
}
export function findElement(id) {
  for (const t of state.project.tabs) {
    const el = t.elements.find((e) => e.id === id);
    if (el) return { tab: t, el };
  }
  return null;
}
export function selectedNode() {
  const sel = state.selectedId;
  if (sel === 'window') return { kind: 'window', node: state.project.window, title: 'Window' };
  if (sel.startsWith('tab:')) {
    const tab = state.project.tabs.find((t) => t.id === sel.slice(4));
    if (tab) return { kind: 'tab', node: tab, tab, title: `Tab · ${tab.name}` };
  }
  if (sel.startsWith('el:')) {
    const hit = findElement(sel.slice(3));
    if (hit) return { kind: 'el', node: hit.el, el: hit.el, tab: hit.tab, title: `Element · ${hit.el.type}` };
  }
  return { kind: 'window', node: state.project.window, title: 'Window' };
}

export function select(id) {
  if (state.selectedId === id) return;
  state.selectedId = id;
  state.ui.animId = null; state.ui.keySel = null; state.ui.playhead = 0;
  emit('inspector', 'structure', 'canvas', 'timeline');
}

export function setActiveTab(id) {
  if (state.activeTabId === id) return;
  state.activeTabId = id;
  emit('canvas', 'structure');
}

// ---------------------------------------------------------------------------
// Element + tab operations
// ---------------------------------------------------------------------------

export function addElement(type) {
  const tab = activeTab();
  if (!tab) return;
  const el = makeElement(type);
  const sel = state.selectedId;
  commit(`Add ${type}`, (p) => {
    const t = p.tabs.find((x) => x.id === tab.id);
    t.elements.push(el);
  });
  select('el:' + el.id);
}

export function insertElementAt(el, index) {
  const tab = activeTab();
  commit('Insert element', (p) => {
    const t = p.tabs.find((x) => x.id === tab.id);
    t.elements.splice(Math.max(0, Math.min(t.elements.length, index)), 0, el);
  });
  select('el:' + el.id);
}

export function deleteElement(id) {
  const hit = findElement(id);
  if (!hit) return;
  commit('Delete element', (p) => {
    const t = p.tabs.find((x) => x.id === hit.tab.id);
    t.elements = t.elements.filter((e) => e.id !== id);
  });
  select('window');
}

export function duplicateElement(id) {
  const hit = findElement(id);
  if (!hit) return;
  const copy = clone(hit.el);
  copy.id = uid('el');
  copy.anims = (copy.anims || []).map((a) => ({ ...clone(a), id: uid('anim') }));
  const idx = hit.tab.elements.findIndex((e) => e.id === id);
  commit('Duplicate element', (p) => {
    const t = p.tabs.find((x) => x.id === hit.tab.id);
    t.elements.splice(idx + 1, 0, copy);
  });
  select('el:' + copy.id);
}

export function moveElement(id, dir) {
  const hit = findElement(id);
  if (!hit) return;
  const idx = hit.tab.elements.findIndex((e) => e.id === id);
  const next = idx + dir;
  if (next < 0 || next >= hit.tab.elements.length) return;
  commit('Move element', (p) => {
    const t = p.tabs.find((x) => x.id === hit.tab.id);
    const [el] = t.elements.splice(idx, 1);
    t.elements.splice(next, 0, el);
  });
}

export function reorderElement(id, toIndex) {
  const hit = findElement(id);
  if (!hit) return;
  const from = hit.tab.elements.findIndex((e) => e.id === id);
  let to = toIndex;
  if (to > from) to -= 1;
  to = Math.max(0, Math.min(hit.tab.elements.length, to));
  if (to === from) return;
  commit('Reorder element', (p) => {
    const t = p.tabs.find((x) => x.id === hit.tab.id);
    const [el] = t.elements.splice(from, 1);
    t.elements.splice(to, 0, el);
  });
}

export function moveElementToTab(id, tabId) {
  const hit = findElement(id);
  if (!hit || hit.tab.id === tabId) return;
  commit('Move to tab', (p) => {
    const from = p.tabs.find((x) => x.id === hit.tab.id);
    const to = p.tabs.find((x) => x.id === tabId);
    from.elements = from.elements.filter((e) => e.id !== id);
    to.elements.push(hit.el);
  });
  state.activeTabId = tabId;
  emit('canvas');
}

export function addTab() {
  const tab = { id: uid('tab'), name: 'New Tab', icon: 'box', anims: [], elements: [] };
  commit('Add tab', (p) => { p.tabs.push(tab); });
  state.activeTabId = tab.id;
  state.selectedId = 'tab:' + tab.id;
  state.ui.animId = null;
  emit('canvas', 'structure', 'inspector', 'timeline');
}

export function deleteTab(id) {
  const p = state.project;
  if (p.tabs.length <= 1) return;
  const idx = p.tabs.findIndex((t) => t.id === id);
  commit('Delete tab', (pp) => { pp.tabs = pp.tabs.filter((t) => t.id !== id); });
  if (state.activeTabId === id) state.activeTabId = p.tabs[Math.max(0, idx - 1)]?.id || p.tabs[0].id;
  if (state.selectedId === 'tab:' + id || (state.selectedId.startsWith('el:') && !findElement(state.selectedId.slice(3)))) state.selectedId = 'window';
  state.ui.animId = null;
  ensureSelection();
  emit('canvas', 'structure', 'inspector', 'timeline');
}

export function moveTab(id, dir) {
  commit('Reorder tab', (p) => {
    const idx = p.tabs.findIndex((t) => t.id === id);
    const next = idx + dir;
    if (next < 0 || next >= p.tabs.length) return;
    const [t] = p.tabs.splice(idx, 1);
    p.tabs.splice(next, 0, t);
  });
}

// ---------------------------------------------------------------------------
// Variables
// ---------------------------------------------------------------------------

export function ensureUniqueVarName(name, ignoreIndex = -1) {
  let base = safeIdent(name);
  if (!/^[A-Za-z_]/.test(base)) base = '_' + base;
  let candidate = base;
  let n = 2;
  while (state.project.variables.some((v, i) => i !== ignoreIndex && v.name === candidate)) candidate = `${base}_${n++}`;
  return candidate;
}

export function addVariable() {
  const name = ensureUniqueVarName('new_var');
  commit('Add variable', (p) => { p.variables.push({ name, type: 'bool', default: false, note: '' }); });
}
export function deleteVariable(idx) {
  const v = state.project.variables[idx];
  if (!v) return;
  commit('Delete variable', (p) => {
    p.variables.splice(idx, 1);
    for (const t of p.tabs) for (const el of t.elements) if (el.bind === v.name) el.bind = null;
  });
}

// ---------------------------------------------------------------------------
// Theme helpers
// ---------------------------------------------------------------------------

export function setThemePreset(id) {
  if (!THEME_PRESETS[id]) return;
  commit('Theme preset', (p) => { p.theme = makeTheme(id); }, { kinds: ['canvas', 'inspector'] });
}

export function resolvedTheme() {
  const t = state.project.theme;
  return { ...t, fontCss: fontMeta(t.font).css, fontInfo: fontMeta(t.font) };
}

// ---------------------------------------------------------------------------
// Animation helpers
// ---------------------------------------------------------------------------

export function nodeAnims(kind, node) {
  if (!node) return [];
  if (!node.anims) node.anims = [];
  return node.anims;
}

export function addAnimToSelected(presetId) {
  const sel = selectedNode();
  if (!sel.node) return;
  const anim = animFromPreset(presetId);
  if (!anim) return;
  commit('Add animation', () => {
    if (!sel.node.anims) sel.node.anims = [];
    sel.node.anims.push(anim);
  });
  state.ui.animId = anim.id;
  state.ui.keySel = null;
  state.ui.playhead = 0;
  emit('inspector', 'timeline', 'structure');
}

export function removeAnim(node, animId) {
  commit('Remove animation', () => {
    node.anims = (node.anims || []).filter((a) => a.id !== animId);
  });
  if (state.ui.animId === animId) { state.ui.animId = null; state.ui.keySel = null; }
  emit('inspector', 'timeline');
}

export function currentAnim(node) {
  const anims = node?.anims || [];
  return anims.find((a) => a.id === state.ui.animId) || anims[0] || null;
}

export function updateThemeColor(key, value) {
  commit('Theme color', (p) => { p.theme[key] = value; }, { coalesce: 'theme:' + key, kinds: ['canvas', 'inspector'] });
}
