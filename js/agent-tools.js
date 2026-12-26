// js/agent-tools.js — executes agent tool calls against the live studio state.
// Used by the MCP bridge (calls arriving over WebSocket) and the built-in copilot.

import {
  state, commit, emit, activeTab, findElement, select, selectMany, deselect, setActiveTab, makeElement, makeElement as mkElement,
  uid, ensureUniqueVarName, beginHistoryGroup, endHistoryGroup, projectData, snapshot, activeTab as getActiveTab,
} from './state.js';
import { COMPONENTS, DEFAULT_STYLE } from './components.js';
import { THEME_PRESETS, THEME_KEYS, FONTS, ANIM_PRESETS, ANIM_TRIGGERS, VARIABLE_TYPES, SOUND_SLOTS, makeTheme } from './presets.js';
import { ICON_NAMES } from './icons.js';
import { generateSpecLua, generateMainLua, generateReadme, exportBundle, bundleSummary } from './luagen.js';
import { makeZip, downloadBlob } from './zip.js';
import { TOOL_DEFS } from './agent-schema.js';

const clone = (v) => JSON.parse(JSON.stringify(v));
const ANIM_PROPS = ['opacity', 'offsetX', 'offsetY', 'scale', 'rotation', 'glow'];
const TRIGGERS = ['open', 'hover', 'click', 'loop'];
const WIN_KEYS = ['title', 'subtitle', 'footer', 'width', 'height', 'sidebarWidth', 'glow', 'gradientAngle', 'background', 'toggleKey', 'showProfile', 'showSearch', 'showFooter', 'showMinimize', 'showClose', 'showAccent'];
const META_KEYS = ['name', 'author', 'version', 'description', 'repoUser', 'repoName', 'branch'];
const ALL_STYLE_KEYS = Object.keys(DEFAULT_STYLE);

// ---------------------------------------------------------------------------
// lookups + validation helpers
// ---------------------------------------------------------------------------

function findTab(ref, fallbackActive = true) {
  const tabs = state.project.tabs;
  if (ref === undefined || ref === null || ref === '') {
    if (fallbackActive) return activeTab();
    return null;
  }
  const s = String(ref).toLowerCase();
  const t = tabs.find((x) => x.id === ref) || tabs.find((x) => x.name.toLowerCase() === s);
  if (!t) throw new Error(`Tab "${ref}" not found. Tabs: ${tabs.map((x) => `${x.name} (${x.id})`).join(', ')}.`);
  return t;
}

function findEl(id) {
  if (!id) throw new Error('Missing element id.');
  const hit = findElement(String(id));
  if (hit) return hit;
  const all = [];
  for (const t of state.project.tabs) for (const e of t.elements) if (e.id === 'el_' + id || e.id.endsWith('_' + id) || e.id.endsWith(String(id))) all.push({ tab: t, el: e });
  if (all.length === 1) return all[0];
  throw new Error(`Element "${id}" not found. Call get_project to list element ids.`);
}

function labelOf(el) {
  const p = el.props || {};
  return String(p.label ?? p.title ?? p.text ?? p.caption ?? p.placeholder ?? p.button ?? '').replace(/\s+/g, ' ').slice(0, 60);
}

function normalizeProps(type, incoming) {
  const comp = COMPONENTS[type];
  if (!comp) throw new Error(`Unknown component type "${type}". Call list_components for valid types.`);
  const defs = comp.defaults;
  const schema = comp.schema || [];
  const out = {};
  const unknown = [];
  for (const [k, raw] of Object.entries(incoming || {})) {
    if (!(k in defs)) { unknown.push(k); continue; }
    const f = schema.find((x) => x.key === k);
    let v = raw;
    if (f?.kind === 'lines') {
      if (typeof v === 'string') v = v.split('\n').map((s) => s.trim()).filter(Boolean);
      if (!Array.isArray(v)) throw new Error(`Prop "${k}" must be an array of strings (or newline-separated text).`);
      v = v.map((s) => String(s));
    } else if (typeof defs[k] === 'number') {
      const n = Number(v);
      if (!Number.isFinite(n)) throw new Error(`Prop "${k}" must be a number.`);
      v = n;
    } else if (typeof defs[k] === 'boolean') {
      if (v === 'true') v = true; else if (v === 'false') v = false;
      v = !!v;
    } else if (typeof defs[k] === 'string') {
      v = v === null || v === undefined ? '' : String(v);
    } else if (Array.isArray(defs[k])) {
      if (typeof v === 'string') v = v.split('\n').map((s) => s.trim()).filter(Boolean);
      if (!Array.isArray(v)) throw new Error(`Prop "${k}" must be an array of strings.`);
      v = v.map((s) => String(s));
    }
    out[k] = v;
  }
  if (unknown.length) throw new Error(`Unknown prop(s) for ${type}: ${unknown.join(', ')}. Valid props: ${Object.keys(defs).join(', ')}.`);
  return out;
}

function normalizeStyle(incoming) {
  const out = {};
  for (const [k, raw] of Object.entries(incoming || {})) {
    if (!ALL_STYLE_KEYS.includes(k)) throw new Error(`Unknown style key "${k}". Valid style keys: ${ALL_STYLE_KEYS.join(', ')}.`);
    if (raw === null || raw === '' || raw === undefined) { out[k] = DEFAULT_STYLE[k]; continue; }
    if (['borderW', 'radius', 'padding', 'fontSize', 'opacity', 'glow'].includes(k)) {
      const n = Number(raw);
      if (!Number.isFinite(n)) throw new Error(`style.${k} must be a number or null.`);
      out[k] = n;
    } else {
      out[k] = String(raw);
    }
  }
  if (out.span !== undefined && !['full', 'half'].includes(out.span)) throw new Error('style.span must be "full" or "half".');
  if (out.align !== undefined && !['left', 'center', 'right'].includes(out.align)) throw new Error('style.align must be "left", "center" or "right".');
  if (out.icon !== undefined && out.icon !== '' && !ICON_NAMES.includes(out.icon)) throw new Error(`style.icon "${out.icon}" is not a studio icon. Examples: ${ICON_NAMES.slice(0, 14).join(', ')}.`);
  return out;
}

function animFromPresetId(presetId, opts = {}) {
  const p = ANIM_PRESETS.find((x) => x.id === presetId);
  if (!p) throw new Error(`Unknown animation preset "${presetId}". Presets: ${ANIM_PRESETS.map((x) => x.id).join(', ')}.`);
  const a = clone(p);
  delete a.id;
  const trig = opts.trigger || a.trigger;
  if (!TRIGGERS.includes(trig)) throw new Error(`trigger must be one of: ${TRIGGERS.join(', ')}.`);
  return { id: uid('anim'), name: opts.name || a.name, trigger: trig, duration: a.duration, delay: 0, loop: trig === 'loop', tracks: a.tracks };
}

function presetList(v) {
  if (!v) return [];
  return Array.isArray(v) ? v : [v];
}

function normalizeAnims(list) {
  if (!Array.isArray(list)) throw new Error('animations must be an array.');
  return list.map((a, ai) => {
    const trigger = a.trigger || 'open';
    if (!TRIGGERS.includes(trigger)) throw new Error(`Animation ${ai}: trigger must be one of ${TRIGGERS.join(', ')}.`);
    if (!Array.isArray(a.tracks) || !a.tracks.length) throw new Error(`Animation ${ai}: tracks must be a non-empty array.`);
    return {
      id: uid('anim'),
      name: String(a.name || `Animation ${ai + 1}`),
      trigger,
      duration: Number(a.duration) > 0 ? Number(a.duration) : 0.45,
      delay: Number(a.delay) > 0 ? Number(a.delay) : 0,
      loop: trigger === 'loop',
      tracks: a.tracks.map((tr, ti) => {
        if (!ANIM_PROPS.includes(tr.prop)) throw new Error(`Animation ${ai} track ${ti}: prop must be one of ${ANIM_PROPS.join(', ')}.`);
        if (!Array.isArray(tr.keys) || !tr.keys.length) throw new Error(`Animation ${ai} track ${ti}: keys must be a non-empty array like [{t:0,v:0},{t:0.4,v:1}].`);
        return { prop: tr.prop, keys: tr.keys.map((k) => ({ t: Number(k.t) || 0, v: Number(k.v) || 0, ease: String(k.ease || 'QuadOut') })).sort((x, y) => x.t - y.t) };
      }),
    };
  });
}

function resolveTargetNode(target) {
  if (!target || !target.kind) throw new Error('target must be {kind:"window"|"tab"|"element", id?}.');
  if (target.kind === 'window') return { node: state.project.window, label: 'the window', focus: [], tab: null, kind: 'window' };
  if (target.kind === 'tab') {
    const t = findTab(target.id, false);
    if (!t) throw new Error('target.id must be a tab id or name for kind "tab".');
    return { node: t, label: `tab "${t.name}"`, focus: [], tab: t, kind: 'tab' };
  }
  if (target.kind === 'element') {
    const hit = findEl(target.id);
    return { node: hit.el, label: `${hit.el.type} "${labelOf(hit.el) || hit.el.id}"`, focus: [hit.el.id], tab: hit.tab, kind: 'element' };
  }
  throw new Error('target.kind must be "window", "tab" or "element".');
}

function upsertVariable(p, v) {
  const rawName = String(v.name || '').trim();
  if (!rawName) throw new Error('Variable name is required.');
  let name = rawName;
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) {
    name = ensureUniqueVarName(name, -1);
  }
  let idx = p.variables.findIndex((x) => x.name === name);
  if (idx < 0 && !/^[A-Za-z_][A-Za-z0-9_]*$/.test(rawName)) {
    // renamed to a sanitised version — see if a variable with that sanitised name already exists
    idx = p.variables.findIndex((x) => x.name === name);
  }
  const existing = idx >= 0 ? p.variables[idx] : null;
  const type = v.type || existing?.type || 'bool';
  if (!VARIABLE_TYPES.some((t) => t.id === type)) throw new Error(`Variable "${name}": type must be one of ${VARIABLE_TYPES.map((t) => t.id).join(', ')}.`);
  let def = v.default !== undefined ? v.default : (existing ? existing.default : VARIABLE_TYPES.find((t) => t.id === type)?.def);
  if (type === 'bool') def = def === true || def === 'true';
  else if (type === 'number') { def = Number(def); if (!Number.isFinite(def)) throw new Error(`Variable "${name}": default must be a number.`); }
  else if (type === 'color') { def = String(def || '#ff5c1c'); if (!/^#[0-9a-fA-F]{6}$/.test(def)) throw new Error(`Variable "${name}": color default must look like "#ff5c1c".`); }
  else if (type === 'key') def = String(def || 'RightShift');
  else if (type === 'list') {
    if (typeof def === 'string') def = def.split(',').map((s) => s.trim()).filter(Boolean);
    if (!Array.isArray(def)) def = [];
    def = def.map((s) => String(s));
  } else def = String(def ?? '');
  const note = v.note !== undefined ? String(v.note) : (existing?.note || '');
  if (existing) p.variables[idx] = { name, type, default: def, note };
  else p.variables.push({ name, type, default: def, note });
  return name;
}

// ---------------------------------------------------------------------------
// handlers
// ---------------------------------------------------------------------------

const handlers = {
  async get_project(args) {
    const p = state.project;
    const detail = args.detail === 'full' ? 'full' : 'summary';
    const tabFilter = args.tab ? findTab(args.tab).id : null;
    const pickTheme = {};
    for (const k of [...THEME_KEYS, 'accentInk', 'radius', 'glow', 'angle', 'font']) pickTheme[k] = p.theme[k];
    const tabs = p.tabs.filter((t) => !tabFilter || t.id === tabFilter).map((t) => ({
      id: t.id, name: t.name, icon: t.icon, active: t.id === state.activeTabId,
      anims: (t.anims || []).map((a) => `${a.name} (${a.trigger})`),
      elements: t.elements.map((el) => detail === 'full'
        ? { id: el.id, type: el.type, props: el.props, style: el.style, bind: el.bind || null, anims: el.anims || [] }
        : { id: el.id, type: el.type, label: labelOf(el), bind: el.bind || undefined, anims: (el.anims || []).map((a) => `${a.name} (${a.trigger})`) }),
    }));
    const w = p.window;
    const totalEls = p.tabs.reduce((n, t) => n + t.elements.length, 0);
    return {
      meta: { name: p.meta.name, description: p.meta.description, author: p.meta.author, version: p.meta.version, hosting: { repoUser: p.meta.repoUser, repoName: p.meta.repoName, branch: p.meta.branch } },
      theme: { preset: p.theme.preset, ...pickTheme },
      window: {
        title: w.title, subtitle: w.subtitle, footer: w.footer, width: w.width, height: w.height, sidebarWidth: w.sidebarWidth,
        glow: w.glow, gradientAngle: w.gradientAngle, background: w.background, toggleKey: w.toggleKey,
        showProfile: w.showProfile, showSearch: w.showSearch, showFooter: w.showFooter, showMinimize: w.showMinimize, showClose: w.showClose, showAccent: w.showAccent,
        anims: (w.anims || []).map((a) => `${a.name} (${a.trigger})`),
      },
      activeTabId: state.activeTabId,
      tabs,
      variables: p.variables.map((v) => ({ ...v })),
      sounds: { enabled: p.sounds.enabled !== false, volume: p.sounds.volume, slots: { ...p.sounds.map } },
      selection: { ids: [...(state.ui.multi || [])], preview: state.ui.preview },
      history: { undo: state.history.undo.length, redo: state.history.redo.length },
      message: `Project "${p.meta.name}" — ${tabs.length} tab(s) shown, ${totalEls} element(s) total, ${p.variables.length} variable(s), theme "${p.theme.preset}".`,
    };
  },

  async list_components(args) {
    let list = Object.values(COMPONENTS);
    if (args.type) list = list.filter((c) => c.type === args.type);
    if (args.group) list = list.filter((c) => c.group.toLowerCase() === String(args.group).toLowerCase());
    if (!list.length) throw new Error(`No component matches${args.type ? ` type "${args.type}"` : ''}${args.group ? ` group "${args.group}"` : ''}. Call list_components without filters.`);
    return {
      components: list.map((c) => ({ type: c.type, name: c.name, group: c.group, hint: c.hint, defaults: c.defaults })),
      styleKeys: ALL_STYLE_KEYS,
      message: `${list.length} component(s) listed.`,
    };
  },

  async list_themes() {
    return {
      current: { preset: state.project.theme.preset, accent: state.project.theme.accent, bg: state.project.theme.bg, text: state.project.theme.text, font: state.project.theme.font, radius: state.project.theme.radius, glow: state.project.theme.glow },
      presets: Object.entries(THEME_PRESETS).map(([id, t]) => ({ id, name: t.name, mood: t.tag })),
      fonts: FONTS.map((f) => f.id),
      colorTokens: [...THEME_KEYS, 'accentInk'],
      message: `${Object.keys(THEME_PRESETS).length} themes available; current preset "${state.project.theme.preset}".`,
    };
  },

  async set_theme(args) {
    const tokens = args.tokens || {};
    for (const [k, v] of Object.entries(tokens)) {
      if (![...THEME_KEYS, 'accentInk'].includes(k)) throw new Error(`Unknown colour token "${k}". Tokens: ${[...THEME_KEYS, 'accentInk'].join(', ')}.`);
      if (!/^#[0-9a-fA-F]{6}$/.test(String(v))) throw new Error(`Token "${k}" must be a hex colour like "#ff5c1c".`);
    }
    if (args.preset && !THEME_PRESETS[args.preset]) throw new Error(`Unknown theme preset "${args.preset}". See list_themes.`);
    if (args.font && !FONTS.some((f) => f.id === args.font)) throw new Error(`Unknown font "${args.font}". Fonts: ${FONTS.map((f) => f.id).join(', ')}.`);
    const changed = [];
    commit('Agent: set theme', (p) => {
      if (args.preset) { p.theme = makeTheme(args.preset); changed.push(`preset ${THEME_PRESETS[args.preset].name}`); }
      for (const [k, v] of Object.entries(tokens)) { p.theme[k] = String(v).toLowerCase(); changed.push(k); }
      if (args.font) { p.theme.font = args.font; changed.push('font'); }
      if (args.radius !== undefined) { p.theme.radius = Math.max(0, Math.min(30, Number(args.radius) || 0)); changed.push('radius'); }
      if (args.glow !== undefined) { p.theme.glow = Math.max(0, Math.min(1, Number(args.glow) || 0)); changed.push('glow'); }
      if (args.angle !== undefined) { p.theme.angle = Math.max(0, Math.min(360, Number(args.angle) || 0)); changed.push('angle'); }
    }, { kinds: ['canvas', 'inspector'] });
    if (!changed.length) throw new Error('Nothing to change: pass preset, tokens, font, radius, glow or angle.');
    return { message: `Theme updated: ${changed.join(', ')}.` };
  },

  async set_window(args) {
    const changed = [];
    const unknown = Object.keys(args).filter((k) => !WIN_KEYS.includes(k));
    if (unknown.length) throw new Error(`Unknown window field(s): ${unknown.join(', ')}. Valid fields: ${WIN_KEYS.join(', ')}.`);
    commit('Agent: update window', (p) => {
      const w = p.window;
      for (const [k, raw] of Object.entries(args)) {
        if (raw === undefined) continue;
        if (['width', 'height', 'sidebarWidth', 'glow', 'gradientAngle'].includes(k)) {
          let n = Number(raw);
          if (!Number.isFinite(n)) throw new Error(`window.${k} must be a number.`);
          if (k === 'width') n = Math.max(560, Math.min(1100, n));
          if (k === 'height') n = Math.max(380, Math.min(820, n));
          if (k === 'sidebarWidth') n = Math.max(130, Math.min(240, n));
          if (k === 'glow') n = Math.max(0, Math.min(1.5, n));
          if (k === 'gradientAngle') n = Math.max(0, Math.min(360, n));
          w[k] = n;
        } else if (typeof w[k] === 'boolean') {
          w[k] = raw === true || raw === 'true';
        } else if (k === 'toggleKey') {
          w.toggleKey = String(raw).replace(/\s+/g, '') || 'RightShift';
        } else {
          w[k] = String(raw ?? '');
        }
        changed.push(k);
      }
    }, { kinds: ['canvas', 'inspector'] });
    if (!changed.length) throw new Error('No window fields supplied.');
    return { message: `Window updated: ${changed.join(', ')}.` };
  },

  async set_meta(args) {
    const unknown = Object.keys(args).filter((k) => !META_KEYS.includes(k));
    if (unknown.length) throw new Error(`Unknown meta field(s): ${unknown.join(', ')}. Valid: ${META_KEYS.join(', ')}.`);
    const changed = META_KEYS.filter((k) => args[k] !== undefined);
    if (!changed.length) throw new Error('No meta fields supplied.');
    commit('Agent: update project info', (p) => {
      for (const k of changed) p.meta[k] = String(args[k] ?? '');
    }, { kinds: ['inspector'] });
    return { message: `Project info updated: ${changed.join(', ')}.` };
  },

  async add_tab(args) {
    const name = String(args.name || '').trim();
    if (!name) throw new Error('Tab name is required.');
    if (state.project.tabs.some((t) => t.name.toLowerCase() === name.toLowerCase())) throw new Error(`A tab named "${name}" already exists.`);
    const icon = args.icon ? String(args.icon) : 'box';
    if (!ICON_NAMES.includes(icon)) throw new Error(`Unknown icon "${icon}". Use one from list: ${ICON_NAMES.slice(0, 20).join(', ')}, …`);
    const tab = { id: uid('tab'), name, icon, anims: [], elements: [] };
    commit('Agent: add tab', (p) => { p.tabs.push(tab); });
    state.activeTabId = tab.id;
    select('tab:' + tab.id);
    return { id: tab.id, message: `Added tab "${name}" (${tab.id}).` };
  },

  async update_tab(args) {
    const tab = findTab(args.tab, false);
    if (!tab) throw new Error('tab is required (id or name).');
    if (args.name !== undefined) {
      const nm = String(args.name).trim();
      if (!nm) throw new Error('Tab name cannot be empty.');
      if (state.project.tabs.some((t) => t.id !== tab.id && t.name.toLowerCase() === nm.toLowerCase())) throw new Error(`A tab named "${nm}" already exists.`);
    }
    if (args.icon !== undefined && !ICON_NAMES.includes(String(args.icon))) throw new Error(`Unknown icon "${args.icon}". Use a studio icon name.`);
    commit('Agent: update tab', (p) => {
      const t = p.tabs.find((x) => x.id === tab.id);
      if (args.name !== undefined) t.name = String(args.name).trim();
      if (args.icon !== undefined) t.icon = String(args.icon);
    });
    if (state.selectedId === 'tab:' + tab.id) emit('inspector');
    return { id: tab.id, message: `Updated tab "${args.name || tab.name}".` };
  },

  async delete_tab(args) {
    const tab = findTab(args.tab, false);
    if (!tab) throw new Error('tab is required (id or name).');
    if (state.project.tabs.length <= 1) throw new Error('Cannot delete the only tab. The project needs at least one.');
    const idx = state.project.tabs.findIndex((t) => t.id === tab.id);
    commit('Agent: delete tab', (p) => { p.tabs = p.tabs.filter((t) => t.id !== tab.id); });
    if (state.activeTabId === tab.id) state.activeTabId = state.project.tabs[Math.max(0, idx - 1)].id;
    if (state.selectedId === 'tab:' + tab.id) state.selectedId = 'window';
    state.ui.multi = [];
    ensureSelection();
    emit('canvas', 'structure', 'inspector', 'timeline');
    return { message: `Deleted tab "${tab.name}".` };
  },

  async set_active_tab(args) {
    const tab = findTab(args.tab, false);
    if (!tab) throw new Error('tab is required (id or name).');
    setActiveTab(tab.id);
    select('tab:' + tab.id);
    return { tab: tab.id, message: `Viewing tab "${tab.name}".` };
  },

  async add_element(args) {
    const type = String(args.type || '');
    const comp = COMPONENTS[type];
    if (!comp) throw new Error(`Unknown component type "${type}". Call list_components for valid types.`);
    const tab = findTab(args.tab);
    const props = normalizeProps(type, args.props);
    const style = normalizeStyle(args.style);
    let bind = null;
    if (args.bind !== undefined && args.bind !== null && args.bind !== '') {
      bind = String(args.bind);
      if (!state.project.variables.some((v) => v.name === bind)) throw new Error(`Variable "${bind}" does not exist. Existing: ${state.project.variables.map((v) => v.name).join(', ') || '(none)'}. Create it with set_variables first.`);
    }
    const anims = presetList(args.animPreset).map((pid) => animFromPresetId(pid));
    let index = null;
    if (args.index !== undefined) {
      const n = Number(args.index);
      if (!Number.isInteger(n)) throw new Error('index must be an integer (0-based).');
      index = n;
    }
    const el = makeElement(type, props);
    Object.assign(el.style, style);
    el.bind = bind;
    el.anims = anims;
    commit(`Agent: add ${type}`, (p) => {
      const t = p.tabs.find((x) => x.id === tab.id);
      if (index === null || index >= t.elements.length) t.elements.push(el);
      else t.elements.splice(Math.max(0, index), 0, el);
    });
    state.activeTabId = tab.id;
    select('el:' + el.id);
    return { id: el.id, tab: tab.name, type, __focus: [el.id], message: `Added ${type} "${labelOf(el) || type}" (${el.id}) to ${tab.name}${el.bind ? `, bound to ${el.bind}` : ''}.` };
  },

  async update_element(args) {
    const hit = findEl(args.id);
    const elId = hit.el.id;
    const props = args.props !== undefined ? normalizeProps(hit.el.type, args.props) : {};
    const style = args.style !== undefined ? normalizeStyle(args.style) : {};
    let bindChange = null;
    if (args.bind !== undefined) {
      if (args.bind === null || args.bind === '') bindChange = '';
      else {
        const bn = String(args.bind);
        if (!state.project.variables.some((v) => v.name === bn)) throw new Error(`Variable "${bn}" does not exist. Existing: ${state.project.variables.map((v) => v.name).join(', ') || '(none)'}.`);
        bindChange = bn;
      }
    }
    const anims = presetList(args.animPreset).map((pid) => animFromPresetId(pid));
    const hasChange = Object.keys(props).length || Object.keys(style).length || bindChange !== null || anims.length;
    if (!hasChange) throw new Error('Nothing to update: pass props, style, bind and/or animPreset.');
    commit('Agent: update element', (p) => {
      for (const t of p.tabs) {
        const el = t.elements.find((e) => e.id === elId);
        if (!el) continue;
        Object.assign(el.props, props);
        Object.assign(el.style, style);
        if (bindChange !== null) el.bind = bindChange || null;
        if (anims.length) el.anims = [...(el.anims || []), ...anims];
      }
    });
    state.activeTabId = hit.tab.id;
    select('el:' + elId);
    const bits = [];
    if (Object.keys(props).length) bits.push(`props(${Object.keys(props).join(', ')})`);
    if (Object.keys(style).length) bits.push(`style(${Object.keys(style).join(', ')})`);
    if (bindChange !== null) bits.push(bindChange ? `bound to ${bindChange}` : 'unbound');
    if (anims.length) bits.push(`+${anims.length} anim`);
    return { id: elId, __focus: [elId], message: `Updated ${hit.el.type} "${labelOf(hit.el) || elId}": ${bits.join(', ')}.` };
  },

  async delete_elements(args) {
    const ids = Array.isArray(args.ids) ? args.ids : [];
    if (!ids.length) throw new Error('ids must be a non-empty array.');
    const hits = ids.map((id) => findEl(id));
    const idSet = new Set(hits.map((h) => h.el.id));
    commit('Agent: delete elements', (p) => {
      for (const t of p.tabs) t.elements = t.elements.filter((e) => !idSet.has(e.id));
    });
    select('window');
    return { deleted: [...idSet], message: `Deleted ${idSet.size} element(s).` };
  },

  async duplicate_elements(args) {
    const ids = Array.isArray(args.ids) ? [...new Set(args.ids.map(String))] : [];
    if (!ids.length) throw new Error('ids must be a non-empty array.');
    const hits = ids.map((id) => findEl(id));
    const firstTabId = hits[0].tab.id;
    const newByTab = {};
    commit('Agent: duplicate elements', (p) => {
      const byTab = new Map();
      for (const h of hits) {
        if (!byTab.has(h.tab.id)) byTab.set(h.tab.id, []);
        byTab.get(h.tab.id).push(h.el.id);
      }
      for (const [tabId, tabIds] of byTab) {
        const tab = p.tabs.find((t) => t.id === tabId);
        const created = [];
        for (const id of tabIds) {
          const srcIdx = tab.elements.findIndex((e) => e.id === id);
          if (srcIdx < 0) continue;
          const copy = clone(tab.elements[srcIdx]);
          copy.id = uid('el');
          copy.anims = (copy.anims || []).map((a) => ({ ...clone(a), id: uid('anim') }));
          tab.elements.splice(srcIdx + 1, 0, copy);
          created.push(copy.id);
        }
        newByTab[tabId] = created;
      }
    });
    const newIds = newByTab[firstTabId] || [];
    if (state.activeTabId !== firstTabId) { state.ui.multi = []; setActiveTab(firstTabId); }
    selectMany(newIds);
    return { ids: newIds, __focus: newIds, message: `Duplicated ${hits.length} element(s): ${newIds.join(', ')}.` };
  },

  async move_elements(args) {
    const ids = Array.isArray(args.ids) ? args.ids : [];
    if (!ids.length) throw new Error('ids must be a non-empty array.');
    const hits = ids.map((id) => findEl(id));
    if (args.tab !== undefined && args.tab !== null && args.tab !== '') {
      const target = findTab(args.tab, false);
      if (!target) throw new Error(`Tab "${args.tab}" not found.`);
      const idSet = new Set(hits.map((h) => h.el.id));
      if (hits.every((h) => h.tab.id === target.id)) return { message: `Elements are already on tab "${target.name}".` };
      commit('Agent: move elements to tab', (p) => {
        const moving = [];
        for (const t of p.tabs) {
          if (t.id === target.id) continue;
          for (const el of t.elements) if (idSet.has(el.id)) moving.push(el);
          t.elements = t.elements.filter((e) => !idSet.has(e.id));
        }
        p.tabs.find((x) => x.id === target.id).elements.push(...moving);
      });
      state.activeTabId = target.id;
      selectMany(hits.map((h) => h.el.id).filter((id) => state.project.tabs.find((t) => t.id === target.id).elements.some((e) => e.id === id)));
      return { __focus: hits.map((h) => h.el.id), message: `Moved ${hits.length} element(s) to tab "${target.name}".` };
    }
    const tab = hits[0].tab;
    if (!hits.every((h) => h.tab.id === tab.id)) throw new Error('All ids must be on the same tab to reorder. Pass tab to move them between tabs.');
    const arr = tab.elements;
    let insertAt = arr.length;
    if (args.index !== undefined) {
      const n = Number(args.index);
      if (!Number.isInteger(n)) throw new Error('index must be an integer (0-based).');
      insertAt = Math.max(0, Math.min(arr.length, n));
    } else if (args.before) {
      const idx = arr.findIndex((e) => e.id === findEl(args.before).el.id);
      if (idx < 0) throw new Error(`before element "${args.before}" is not on tab "${tab.name}".`);
      insertAt = idx;
    } else if (args.after) {
      const idx = arr.findIndex((e) => e.id === findEl(args.after).el.id);
      if (idx < 0) throw new Error(`after element "${args.after}" is not on tab "${tab.name}".`);
      insertAt = idx + 1;
    } else {
      throw new Error('Specify tab, index, before or after.');
    }
    const idSet = new Set(hits.map((h) => h.el.id));
    const moving = arr.filter((e) => idSet.has(e.id));
    const remaining = arr.filter((e) => !idSet.has(e.id));
    let k = 0;
    for (let i = 0; i < Math.min(insertAt, arr.length); i++) if (!idSet.has(arr[i].id)) k++;
    remaining.splice(k, 0, ...moving);
    if (!remaining.every((e, i) => e.id === arr[i].id)) {
      commit('Agent: reorder elements', (p) => { p.tabs.find((t) => t.id === tab.id).elements = remaining; });
    }
    state.activeTabId = tab.id;
    selectMany(moving.map((e) => e.id));
    return { __focus: moving.map((e) => e.id), message: `Moved ${moving.length} element(s) into position ${k} on "${tab.name}".` };
  },

  async set_selection(args) {
    const ids = Array.isArray(args.ids) ? args.ids.map(String) : [];
    if (!ids.length || ids.includes('window')) { select('window'); return { message: 'Selection cleared (window selected).' }; }
    const hits = ids.map((id) => findEl(id));
    const tab = hits[0].tab;
    const validIds = hits.filter((h) => h.tab.id === tab.id).map((h) => h.el.id);
    if (state.activeTabId !== tab.id) { state.ui.multi = []; setActiveTab(tab.id); }
    selectMany(validIds, validIds[0]);
    return { ids: validIds, __focus: validIds, message: `Selected ${validIds.length} element(s) on "${tab.name}".` };
  },

  async set_variables(args) {
    const list = Array.isArray(args.variables) ? args.variables : [];
    if (!list.length) throw new Error('variables must be a non-empty array of {name, type, default}.');
    const names = [];
    commit('Agent: set variables', (p) => {
      for (const v of list) names.push(upsertVariable(p, v));
    });
    return { names, message: `Variables ready: ${names.map((n) => `${n} (${state.project.variables.find((v) => v.name === n)?.type})`).join(', ')}.` };
  },

  async delete_variable(args) {
    const name = String(args.name || '');
    const idx = state.project.variables.findIndex((v) => v.name === name);
    if (idx < 0) throw new Error(`Variable "${name}" not found. Variables: ${state.project.variables.map((v) => v.name).join(', ') || '(none)'}.`);
    commit('Agent: delete variable', (p) => {
      p.variables.splice(idx, 1);
      for (const t of p.tabs) for (const el of t.elements) if (el.bind === name) el.bind = null;
    });
    return { message: `Deleted variable "${name}" and cleared its bindings.` };
  },

  async bind_variable(args) {
    const ids = Array.isArray(args.ids) ? args.ids : [];
    if (!ids.length) throw new Error('ids must be a non-empty array.');
    const hits = ids.map((id) => findEl(id));
    let name = args.name === undefined || args.name === null || args.name === '' ? null : String(args.name);
    if (name && !state.project.variables.some((v) => v.name === name)) throw new Error(`Variable "${name}" does not exist. Existing: ${state.project.variables.map((v) => v.name).join(', ') || '(none)'}. Create it with set_variables first.`);
    const idSet = new Set(hits.map((h) => h.el.id));
    commit(name ? 'Agent: bind variable' : 'Agent: unbind variable', (p) => {
      for (const t of p.tabs) for (const el of t.elements) if (idSet.has(el.id)) el.bind = name;
    });
    emit('inspector');
    return { __focus: [...idSet], message: name ? `Bound ${idSet.size} element(s) to variable "${name}".` : `Cleared bindings on ${idSet.size} element(s).` };
  },

  async add_preset_animation(args) {
    const t = resolveTargetNode(args.target);
    const anim = animFromPresetId(args.preset, { trigger: args.trigger, name: args.name });
    commit('Agent: add animation', (p) => {
      const node = t.kind === 'window' ? p.window : t.kind === 'tab' ? p.tabs.find((x) => x.id === t.tab.id) : findEl(t.focus[0]).el;
      if (!node.anims) node.anims = [];
      node.anims.push(anim);
    });
    if (t.tab) state.activeTabId = t.tab.id;
    if (t.kind === 'element') select('el:' + t.focus[0]);
    else if (t.kind === 'tab') { setActiveTab(t.tab.id); select('tab:' + t.tab.id); }
    state.ui.timelineOpen = true;
    emit('timeline', 'inspector');
    return { id: anim.id, __focus: t.focus, message: `Added "${anim.name}" (${anim.trigger}) to ${t.label}.` };
  },

  async set_animations(args) {
    const t = resolveTargetNode(args.target);
    const anims = normalizeAnims(args.animations);
    commit('Agent: set animations', (p) => {
      const node = t.kind === 'window' ? p.window : t.kind === 'tab' ? p.tabs.find((x) => x.id === t.tab.id) : findEl(t.focus[0]).el;
      node.anims = anims;
    });
    if (t.tab) state.activeTabId = t.tab.id;
    if (t.kind === 'element') select('el:' + t.focus[0]);
    else if (t.kind === 'tab') { setActiveTab(t.tab.id); select('tab:' + t.tab.id); }
    state.ui.timelineOpen = true;
    emit('timeline', 'inspector');
    return { count: anims.length, __focus: t.focus, message: `Set ${anims.length} animation(s) on ${t.label}.` };
  },

  async set_sounds(args) {
    const slots = args.slots || {};
    const valid = SOUND_SLOTS.map((s) => s.key);
    const unknown = Object.keys(slots).filter((k) => !valid.includes(k));
    if (unknown.length) throw new Error(`Unknown sound slot(s): ${unknown.join(', ')}. Valid slots: ${valid.join(', ')}.`);
    commit('Agent: set sounds', (p) => {
      if (args.enabled !== undefined) p.sounds.enabled = args.enabled === true || args.enabled === 'true';
      if (args.volume !== undefined) p.sounds.volume = Math.max(0, Math.min(1, Number(args.volume) || 0));
      for (const [k, v] of Object.entries(slots)) p.sounds.map[k] = String(v ?? '');
    }, { kinds: ['inspector'] });
    const bits = [];
    if (args.enabled !== undefined) bits.push(`enabled=${args.enabled}`);
    if (args.volume !== undefined) bits.push(`volume=${args.volume}`);
    if (Object.keys(slots).length) bits.push(`slots ${Object.keys(slots).join(', ')}`);
    if (!bits.length) throw new Error('Nothing to change: pass enabled, volume and/or slots.');
    return { message: `Sounds updated: ${bits.join('; ')}.` };
  },

  async set_preview(args) {
    const want = args.on === true || args.on === 'true';
    if (state.ui.preview !== want) window.dispatchEvent(new CustomEvent('vanta:command', { detail: { cmd: 'toggle-preview', arg: want } }));
    return { preview: want, message: want ? 'Interactive preview is on.' : 'Interactive preview is off.' };
  },

  async get_lua(args) {
    const file = String(args.file || 'spec');
    if (file === 'spec') return { file, content: generateSpecLua(state.project), message: 'Returned lib/UI.lua (the UI spec in Luau).' };
    if (file === 'main') return { file, content: generateMainLua(state.project), message: 'Returned main.lua (loader + handler stubs).' };
    if (file === 'readme') return { file, content: generateReadme(state.project), message: 'Returned the export README.' };
    throw new Error('file must be "spec", "main" or "readme".');
  },

  async export_zip() {
    const { slug, files } = exportBundle(state.project);
    const blob = makeZip(files);
    downloadBlob(blob, `${slug}.zip`);
    const bytes = Math.round(files.reduce((n, f) => n + (f.data.length || 0), 0));
    return { filename: `${slug}.zip`, files: files.map((f) => f.path), bytes, summary: bundleSummary(state.project), message: `Exported ${slug}.zip (${files.length} files, ~${Math.round(bytes / 1024)} KB) — download started in the browser.` };
  },

  async save_project_json() {
    const slug = ((state.project.meta.repoName || state.project.meta.name || 'vanta-ui').toLowerCase().replace(/[^a-z0-9-_]+/g, '-').replace(/^-+|-+$/g, '')) || 'vanta-ui';
    const payload = { format: 'vanta-studio-project', version: 1, exportedAt: new Date().toISOString(), project: projectData() };
    downloadBlob(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }), `${slug}.json`);
    return { filename: `${slug}.json`, message: `Saved ${slug}.json — download started in the browser.` };
  },

  async undo() {
    window.dispatchEvent(new CustomEvent('vanta:command', { detail: { cmd: 'undo' } }));
    return { undo: state.history.undo.length, message: 'Undone.' };
  },

  async redo() {
    window.dispatchEvent(new CustomEvent('vanta:command', { detail: { cmd: 'redo' } }));
    return { redo: state.history.redo.length, message: 'Redone.' };
  },

  async batch(args) {
    const calls = Array.isArray(args.calls) ? args.calls : [];
    if (!calls.length) throw new Error('calls must be a non-empty array of {tool, args}.');
    if (calls.some((c) => c && c.tool === 'batch')) throw new Error('Nested batch calls are not allowed.');
    beginHistoryGroup();
    const results = [];
    const focus = [];
    let failed = 0;
    try {
      for (let i = 0; i < calls.length; i++) {
        const c = calls[i] || {};
        const tool = String(c.tool || '');
        try {
          const fn = handlers[tool];
          if (!fn) throw new Error(`Unknown tool "${tool}".`);
          const res = await fn(c.args || {});
          if (Array.isArray(res?.__focus)) focus.push(...res.__focus);
          results.push({ index: i, tool, ok: true, message: res?.message || 'ok', id: res?.id });
        } catch (err) {
          failed++;
          results.push({ index: i, tool, ok: false, error: String(err.message || err) });
          if (args.stopOnError !== false) break;
        }
      }
    } finally {
      endHistoryGroup(`Agent batch (${results.filter((r) => r.ok).length} calls)`);
    }
    const okCount = results.filter((r) => r.ok).length;
    return { results, failed, __focus: [...new Set(focus)], message: `Batch finished: ${okCount}/${calls.length} call(s) ok${failed ? `, ${failed} failed (see results)` : ''}.` };
  },
};

// ---------------------------------------------------------------------------
// executor
// ---------------------------------------------------------------------------

let seq = 0;
const listeners = new Set();
export function onAgentEvent(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emitEvent(ev) { for (const fn of [...listeners]) { try { fn(ev); } catch { /* listener error */ } } }

function argPreview(args) {
  const bits = [];
  for (const k of ['type', 'name', 'tab', 'id', 'preset', 'file', 'on']) {
    if (args && args[k] !== undefined) bits.push(`${k}=${String(args[k]).slice(0, 28)}`);
  }
  if (Array.isArray(args?.ids)) bits.push(`ids=${args.ids.length}`);
  if (Array.isArray(args?.calls)) bits.push(`${args.calls.length} calls`);
  if (args?.target) bits.push(`${args.target.kind}${args.target.id ? ' ' + String(args.target.id).slice(0, 16) : ''}`);
  return bits.join(' · ');
}

/** Execute a tool by name; never throws — returns {ok, result|error}. */
export async function executeTool(name, args = {}, opts = {}) {
  const def = TOOL_DEFS.find((t) => t.name === name);
  const id = `call_${++seq}_${Date.now().toString(36)}`;
  const startedAt = (typeof performance !== 'undefined' ? performance.now() : Date.now());
  emitEvent({ type: 'call-start', id, name, title: def?.title || name, category: def?.category || 'build', args: args || {}, argPreview: argPreview(args || {}), source: opts.source || 'mcp' });
  try {
    if (!def) throw new Error(`Unknown tool "${name}". Available: ${TOOL_DEFS.map((t) => t.name).join(', ')}.`);
    const handler = handlers[name];
    if (!handler) throw new Error(`Tool "${name}" is not implemented in this build.`);
    const raw = await handler(args || {});
    const focus = Array.isArray(raw?.__focus) ? raw.__focus.filter(Boolean) : [];
    const result = raw && typeof raw === 'object' ? { ...raw } : raw;
    if (result && typeof result === 'object') delete result.__focus;
    const ms = Math.round(((typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt));
    emitEvent({ type: 'call-end', id, name, title: def.title, category: def.category, ok: true, ms, summary: raw?.message || 'done', focus, resultPreview: safePreview(result) });
    if (focus.length && typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('vanta:agent-focus', { detail: { ids: focus } }));
    return { ok: true, result };
  } catch (err) {
    const ms = Math.round(((typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt));
    const message = String(err?.message || err);
    emitEvent({ type: 'call-end', id, name, title: def?.title || name, category: def?.category || 'build', ok: false, ms, error: message });
    return { ok: false, error: message };
  }
}

function safePreview(v) {
  try {
    const s = JSON.stringify(v);
    return s && s.length > 700 ? s.slice(0, 700) + '…' : (s || '');
  } catch { return ''; }
}

export { handlers as _handlers };
