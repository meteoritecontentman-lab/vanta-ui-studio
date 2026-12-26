// js/state.js — project state, history (undo/redo), persistence, helpers.

import { makeTheme, THEME_PRESETS, SOUND_SLOTS, fontMeta, ANIM_PRESETS } from './presets.js';
import { defaultProps, defaultStyle, COMPONENTS } from './components.js';

const STORAGE_KEY = 'vanta-ui-studio.project.v3';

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
    title: 'VANTA HUB', subtitle: 'build 2.1  ·  stable', width: 780, height: 530, sidebarWidth: 178,
    topbarHeight: 62, showProfile: true, showSearch: true, showFooter: true, footer: 'local build  ·  data stays in this browser',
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
    { name: 'animations_enabled', type: 'bool', default: true, note: 'Smooth control animations' },
    { name: 'sounds_enabled', type: 'bool', default: true, note: 'UI sound effects' },
    { name: 'glass_glow', type: 'bool', default: true, note: 'Outer glow around the window' },
    { name: 'ui_scale', type: 'number', default: 1, note: 'Interface scale multiplier' },
    { name: 'ui_volume', type: 'number', default: 0.5, note: 'UI sound volume (0-1)' },
    { name: 'corner_radius', type: 'number', default: 14, note: 'Corner radius in pixels' },
    { name: 'accent_color', type: 'color', default: '#ff5c1c', note: 'Primary accent color' },
    { name: 'accent_secondary', type: 'color', default: '#ff8f3f', note: 'Secondary accent color' },
    { name: 'toggle_key', type: 'key', default: 'RightShift', note: 'Key that shows and hides the interface' },
    { name: 'profile_name', type: 'string', default: 'default', note: 'Active profile name' },
  ];

  const home = {
    id: uid('tab'), name: 'Home', icon: 'box', anims: [animFromPreset('fade', 'Page Fade')],
    elements: [
      makeElement('section', { label: 'Session', subtitle: 'Overview', icon: 'layers' }),
      setStyle(makeElement('profile', { fallbackName: 'VantaDev', statusText: 'Online', layout: 'card' }), { span: 'half' }),
      setStyle(makeElement('stat', { label: 'Modules loaded', value: '12', icon: 'cpu', trend: '+2 today', tone: 'accent' }), { span: 'half' }),
      setStyle(makeElement('progress', { label: 'Startup progress', value: 86, max: 100, suffix: '%', icon: 'activity' }), { span: 'half' }),
      setStyle(makeElement('stat', { label: 'Session time', value: '00:42:17', icon: 'clock', trend: 'live', tone: 'success' }), { span: 'half', glow: 0.15 }),
      makeElement('callout', { title: 'Changelog 2.1', text: 'Timeline presets, element search and six new input controls. Reload the interface after updating.', tone: 'accent', icon: 'info' }),
      makeElement('section', { label: 'Actions', subtitle: 'Common tasks', icon: 'zap' }),
      makeElement('button', { label: 'Reload interface', icon: 'undo', variant: 'ghost', desc: '' }),
      setStyle(makeElement('button', { label: 'Export layout', icon: 'download', variant: 'outline', desc: '' }), { span: 'half' }),
      setStyle(makeElement('button', { label: 'Save settings', icon: 'save', variant: 'accent', desc: '' }), { span: 'half' }),
    ],
  };

  const controls = {
    id: uid('tab'), name: 'Controls', icon: 'sliders', anims: [animFromPreset('slide-up', 'Page Slide')],
    elements: [
      makeElement('section', { label: 'Interface behaviour', subtitle: 'How the window feels', icon: 'sliders' }),
      makeElement('toggle', { label: 'Smooth animations', desc: 'Tween every control state and page transition', icon: 'sparkles', default: true }, { bind: 'animations_enabled', anims: [animFromPreset('hover-lift')] }),
      makeElement('toggle', { label: 'Compact rows', desc: 'Trim padding for dense menus', icon: 'panel', default: false }),
      makeElement('toggle', { label: 'Glass glow', desc: 'Soft outer glow around the window', icon: 'box', default: true }, { bind: 'glass_glow' }),
      makeElement('dropdown', { label: 'Startup tab', options: ['Home', 'Controls', 'Appearance', 'Config'], default: 'Home', icon: 'layers' }),
      makeElement('slider', { label: 'Interface scale', min: 0.8, max: 1.4, step: 0.05, default: 1, suffix: 'x', decimals: 2, icon: 'monitor' }, { bind: 'ui_scale' }),
      makeElement('slider', { label: 'Sound volume', min: 0, max: 1, step: 0.05, default: 0.5, suffix: '', decimals: 2, icon: 'volume' }, { bind: 'ui_volume' }),
      makeElement('keybind', { label: 'Toggle interface', default: 'RightShift', mode: 'Toggle', icon: 'keyboard' }, { bind: 'toggle_key' }),
      makeElement('callout', { title: 'Layout tip', text: 'Half-width elements sit two per row. Everything here is bound to a variable - watch the live values in preview mode.', tone: 'accent', icon: 'info' }),
    ],
  };

  const appearance = {
    id: uid('tab'), name: 'Appearance', icon: 'palette', anims: [animFromPreset('slide-up', 'Page Slide')],
    elements: [
      makeElement('section', { label: 'Colors', subtitle: 'Tune the accent palette', icon: 'palette' }),
      setStyle(makeElement('colorpicker', { label: 'Accent color', default: '#ff5c1c', icon: 'palette' }, { bind: 'accent_color' }), { span: 'half' }),
      setStyle(makeElement('colorpicker', { label: 'Secondary color', default: '#ff8f3f', icon: 'palette' }, { bind: 'accent_secondary' }), { span: 'half' }),
      makeElement('slider', { label: 'Corner radius', min: 0, max: 24, step: 1, default: 14, suffix: ' px', decimals: 0, icon: 'box' }, { bind: 'corner_radius' }),
      makeElement('dropdown', { label: 'Accent style', options: ['Gradient', 'Solid', 'Subtle'], default: 'Gradient', icon: 'palette' }),
      makeElement('section', { label: 'About this design', subtitle: 'Display elements showcase', icon: 'info' }),
      makeElement('badge', { text: 'NEW', tone: 'accent', icon: 'sparkles' }),
      makeElement('divider', { label: 'Version 2.1' }),
      makeElement('paragraph', { title: 'Built with Vanta Studio', text: 'Every tab, control, colour and animation in this window was composed in the browser and exported as Luau. Bind variables in the designer, then handle their changes in main.lua.' }),
      makeElement('image', { src: '', height: 96, fit: 'cover', caption: 'Drop an image asset ID to show a banner here.' }),
    ],
  };

  const config = {
    id: uid('tab'), name: 'Config', icon: 'settings', anims: [animFromPreset('fade', 'Page Fade')],
    elements: [
      makeElement('section', { label: 'Profiles', subtitle: 'Save and share your setup', icon: 'folder' }),
      makeElement('input', { label: 'Profile name', placeholder: 'e.g. daily-driver', default: 'default', icon: 'type' }, { bind: 'profile_name' }),
      makeElement('textarea', { label: 'Notes', placeholder: 'What changed in this preset?', default: 'Clean layout for everyday use.\nAnimations on, compact rows off.', lines: 3, icon: 'align' }),
      setStyle(makeElement('button', { label: 'Save profile', icon: 'save', variant: 'accent', desc: '' }), { span: 'half' }),
      setStyle(makeElement('button', { label: 'Load profile', icon: 'folder', variant: 'outline', desc: '' }), { span: 'half' }),
      setStyle(makeElement('button', { label: 'Duplicate profile', icon: 'copy', variant: 'ghost', desc: '' }), { span: 'half' }),
      setStyle(makeElement('button', { label: 'Delete profile', icon: 'trash', variant: 'danger', desc: '' }), { span: 'half' }),
    ],
  };

  return {
    meta: { name: 'Vanta Example Hub', author: 'yourname', version: '1.0.0', description: 'Example interface - swap every element for your own. UI only: your handlers live in main.lua.', repo: '', repoUser: 'yourname', repoName: 'my-hub-ui', branch: 'main', pageUrl: '' },
    theme: makeTheme('vanta'),
    window: { ...makeWindow(), anims: [animFromPreset('pop', 'Window Open')] },
    sounds: defaultSounds(),
    variables: vars,
    tabs: [home, controls, appearance, config],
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
    themeFocus: false, paletteSearch: '', paletteGroup: 'all', leftCollapsed: false, rightCollapsed: false,
    multi: [], clipboard: null, previewVals: {}, liveVars: {}, previewTabId: null, listeningEl: null,
    inspTab: 'window', dragging: null, dropTarget: null,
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
  if (history && !historyGroupOpen) pushUndo(before, coalesce || label);
  saveLocal();
  emit(...kinds);
}

// Agent batches collapse into one undo step.
let historyGroupOpen = false;
let historyGroupSnap = null;
export function beginHistoryGroup() {
  historyGroupSnap = snapshot();
  historyGroupOpen = true;
}
export function endHistoryGroup(label = 'Agent batch') {
  historyGroupOpen = false;
  if (historyGroupSnap && snapshot() !== historyGroupSnap) {
    pushUndo(historyGroupSnap, label);
    saveLocal();
    emit('structure');
  }
  historyGroupSnap = null;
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
  const tab = activeTab();
  const valid = new Set((tab?.elements || []).map((e) => e.id));
  state.ui.multi = (state.ui.multi || []).filter((id) => valid.has(id));
  if (state.selectedId.startsWith('el:')) {
    const primary = state.selectedId.slice(3);
    if (valid.has(primary) && !state.ui.multi.includes(primary)) state.ui.multi = [primary, ...state.ui.multi];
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
  out.theme = { ...makeTheme('vanta'), ...(data.theme || {}) };
  out.variables = Array.isArray(data.variables) ? data.variables.map((v) => {
    if (v.type === 'list' && !Array.isArray(v.default)) {
      return { ...v, default: String(v.default ?? '').split(',').map((s) => s.trim()).filter(Boolean) };
    }
    return v;
  }) : [];
  out.tabs = Array.isArray(data.tabs) ? data.tabs.map((t) => ({ anims: [], ...t, elements: (t.elements || []).map((el) => ({ anims: [], bind: null, ...el, props: { ...(COMPONENTS[el.type]?.defaults || {}), ...(el.props || {}) }, style: { ...defaultStyle(), ...(el.style || {}) } })) })) : base.tabs;
  if (!out.tabs.length) out.tabs = base.tabs.slice(0, 1);
  return out;
}

export function initState() {
  const saved = loadLocal();
  state.project = saved || sampleProject();
  state.activeTabId = state.project.tabs[0].id;
  state.selectedId = 'window';
  state.ui.multi = [];
  state.ui.clipboard = null;
  state.history = { undo: [], redo: [], lastKey: '', lastTime: 0 };
}

export function replaceProject(data, label = 'import') {
  const before = snapshot();
  state.project = migrate(clone(data));
  pushUndo(before, label);
  state.activeTabId = state.project.tabs[0]?.id || null;
  state.selectedId = 'window';
  state.ui.multi = [];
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
  const nextMulti = id.startsWith('el:') ? [id.slice(3)] : [];
  const same = state.selectedId === id && state.ui.multi.length === nextMulti.length && state.ui.multi.every((x, i) => x === nextMulti[i]);
  if (same) return;
  state.selectedId = id;
  state.ui.multi = nextMulti;
  state.ui.animId = null; state.ui.keySel = null; state.ui.playhead = 0;
  emit('inspector', 'structure', 'canvas', 'timeline');
}

/** Select several elements on the active tab (marquee, Select all, paste…). */
export function selectMany(ids, primaryId = null) {
  const tab = activeTab();
  if (!tab) return;
  const valid = new Set(tab.elements.map((e) => e.id));
  const list = [...new Set(ids)].filter((id) => valid.has(id));
  if (!list.length) { select('window'); return; }
  const primary = primaryId && list.includes(primaryId) ? primaryId : list[0];
  state.selectedId = 'el:' + primary;
  state.ui.multi = list;
  state.ui.animId = null; state.ui.keySel = null; state.ui.playhead = 0;
  emit('inspector', 'structure', 'canvas', 'timeline');
}

/** Shift-click behaviour: add or remove one element from the current selection. */
export function toggleInSelection(id) {
  const hit = findElement(id);
  if (!hit) return;
  if (hit.tab.id !== state.activeTabId) { setActiveTab(hit.tab.id); select('el:' + id); return; }
  if (!state.selectedId.startsWith('el:')) { select('el:' + id); return; }
  const multi = state.ui.multi.length ? [...state.ui.multi] : [state.selectedId.slice(3)];
  const idx = multi.indexOf(id);
  if (idx >= 0) {
    multi.splice(idx, 1);
    if (!multi.length) { select('window'); return; }
    const primary = state.selectedId === 'el:' + id ? multi[multi.length - 1] : state.selectedId.slice(3);
    state.ui.multi = multi;
    state.selectedId = 'el:' + primary;
    state.ui.animId = null; state.ui.keySel = null;
    emit('inspector', 'structure', 'canvas', 'timeline');
  } else {
    state.ui.multi = [...multi, id];
    state.selectedId = 'el:' + id;
    state.ui.animId = null; state.ui.keySel = null; state.ui.playhead = 0;
    emit('inspector', 'structure', 'canvas', 'timeline');
  }
}

export function isMultiSelected() {
  return state.selectedId.startsWith('el:') && (state.ui.multi || []).length > 1;
}

export function selectedElements() {
  const tab = activeTab();
  if (!tab || !state.selectedId.startsWith('el:')) return [];
  const set = new Set(state.ui.multi && state.ui.multi.length ? state.ui.multi : [state.selectedId.slice(3)]);
  return tab.elements.filter((e) => set.has(e.id));
}

export function selectAllInTab() {
  const tab = activeTab();
  if (!tab || !tab.elements.length) return 0;
  selectMany(tab.elements.map((e) => e.id));
  return tab.elements.length;
}

export function deselect() {
  if (state.selectedId === 'window' && !(state.ui.multi || []).length) return;
  select('window');
}

export function setActiveTab(id) {
  if (state.activeTabId === id) return;
  state.activeTabId = id;
  state.ui.multi = [];
  emit('canvas', 'structure');
}

// ---------------------------------------------------------------------------
// Multi-selection operations (toolbar, Edit menu, context menu, shortcuts)
// ---------------------------------------------------------------------------

function freshCopy(el) {
  const copy = clone(el);
  copy.id = uid('el');
  copy.anims = (copy.anims || []).map((a) => ({ ...clone(a), id: uid('anim') }));
  return copy;
}

export function deleteSelected() {
  const els = selectedElements();
  if (!els.length) return 0;
  const tab = activeTab();
  const ids = new Set(els.map((e) => e.id));
  commit(els.length > 1 ? `Delete ${els.length} elements` : 'Delete element', (p) => {
    const t = p.tabs.find((x) => x.id === tab.id);
    t.elements = t.elements.filter((e) => !ids.has(e.id));
  });
  select('window');
  return els.length;
}

export function duplicateSelected() {
  const els = selectedElements();
  if (!els.length) return 0;
  const tab = activeTab();
  const copies = els.map(freshCopy);
  commit(els.length > 1 ? `Duplicate ${els.length} elements` : 'Duplicate element', (p) => {
    const t = p.tabs.find((x) => x.id === tab.id);
    // insert each copy right after its source
    for (let i = copies.length - 1; i >= 0; i--) {
      const srcIdx = t.elements.findIndex((e) => e.id === els[i].id);
      t.elements.splice(srcIdx + 1, 0, copies[i]);
    }
  });
  selectMany(copies.map((c) => c.id));
  return copies.length;
}

export function copySelected() {
  const els = selectedElements();
  if (!els.length) return 0;
  state.ui.clipboard = els.map((e) => clone(e));
  emit('structure');
  return els.length;
}

export function pasteClipboard() {
  const clip = state.ui.clipboard;
  if (!clip || !clip.length) return 0;
  const tab = activeTab();
  const copies = clip.map(freshCopy);
  commit(copies.length > 1 ? `Paste ${copies.length} elements` : 'Paste element', (p) => {
    const t = p.tabs.find((x) => x.id === tab.id);
    t.elements.push(...copies);
  });
  selectMany(copies.map((c) => c.id));
  return copies.length;
}

export function moveSelection(dir) {
  const tab = activeTab();
  if (!tab || !state.selectedId.startsWith('el:')) return false;
  const set = new Set(state.ui.multi.length ? state.ui.multi : [state.selectedId.slice(3)]);
  const arr = tab.elements;
  let moved = false;
  if (dir < 0) {
    for (let i = 0; i < arr.length; i++) {
      if (set.has(arr[i].id) && i > 0 && !set.has(arr[i - 1].id)) {
        [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]];
        moved = true;
      }
    }
  } else {
    for (let i = arr.length - 1; i >= 0; i--) {
      if (set.has(arr[i].id) && i < arr.length - 1 && !set.has(arr[i + 1].id)) {
        [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]];
        moved = true;
      }
    }
  }
  if (moved) {
    commit(dir < 0 ? 'Move up' : 'Move down', () => {});
    emit('inspector');
  }
  return moved;
}

export function setSelectionSpan(span) {
  const els = selectedElements();
  if (!els.length) return;
  commit(`Set width ${span}`, (p) => {
    for (const t of p.tabs) for (const e of t.elements) {
      if (els.some((x) => x.id === e.id)) e.style.span = span === 'half' ? 'half' : 'full';
    }
  });
  emit('inspector');
}

export function bindSelection(name) {
  const els = selectedElements();
  if (!els.length) return;
  const ids = new Set(els.map((e) => e.id));
  commit('Bind variable', (p) => {
    for (const t of p.tabs) for (const e of t.elements) if (ids.has(e.id)) e.bind = name || null;
  });
  emit('inspector');
}

export function moveSelectionToTab(tabId, scope) {
  const els = selectedElements();
  if (!els.length) return;
  const target = state.project.tabs.find((t) => t.id === tabId);
  if (!target || tabId === state.activeTabId) return;
  const ids = new Set(els.map((e) => e.id));
  commit(`Move to ${target.name}`, (p) => {
    const from = p.tabs.find((t) => t.id === state.activeTabId);
    const to = p.tabs.find((t) => t.id === tabId);
    const moving = from.elements.filter((e) => ids.has(e.id));
    from.elements = from.elements.filter((e) => !ids.has(e.id));
    to.elements.push(...moving);
  });
  state.activeTabId = target.id;
  selectMany(els.map((e) => e.id));
  emit('canvas', 'structure');
}

export function clearActiveTab() {
  const tab = activeTab();
  if (!tab || !tab.elements.length) return 0;
  const n = tab.elements.length;
  commit('Clear page', (p) => { p.tabs.find((x) => x.id === tab.id).elements = []; });
  select('window');
  return n;
}

/** Reorder a dragged group. toIndex is the insertion point in the pre-move array. */
export function reorderGroup(ids, toIndex) {
  const tab = activeTab();
  if (!tab) return;
  const set = new Set(ids);
  const arr = tab.elements;
  if (!arr.some((e) => set.has(e.id))) return;
  const moving = arr.filter((e) => set.has(e.id));
  let insertAt = 0;
  for (let i = 0; i < Math.min(toIndex, arr.length); i++) if (!set.has(arr[i].id)) insertAt++;
  const remaining = arr.filter((e) => !set.has(e.id));
  remaining.splice(insertAt, 0, ...moving);
  if (remaining.every((e, i) => e.id === arr[i].id)) return;
  commit(ids.length > 1 ? `Reorder ${ids.length} elements` : 'Reorder element', (p) => {
    p.tabs.find((x) => x.id === tab.id).elements = remaining;
  });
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
