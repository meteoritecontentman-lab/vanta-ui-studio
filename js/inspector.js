// js/inspector.js — schema-driven property inspector for window, tabs and elements.

import {
  state, selectedNode, select, commit, emit, deleteElement, duplicateElement, addTab, deleteTab, moveTab,
  setThemePreset, addVariable, deleteVariable, ensureUniqueVarName, addAnimToSelected, removeAnim, currentAnim,
  ensureSelection, findElement, isMultiSelected, selectedElements, toggleInSelection, setSelectionSpan, bindSelection,
  moveSelectionToTab, moveSelection, duplicateSelected, deleteSelected, copySelected, activeTab,
} from './state.js';
import { COMPONENTS, STYLE_SCHEMA, GROUPS, elementLabel } from './components.js';
import { THEME_PRESETS, THEME_KEYS, FONTS, ANIM_PRESETS, ANIM_TRIGGERS, SOUND_SLOTS, SOUND_LIBRARY, VARIABLE_TYPES } from './presets.js';
import { icon, ICON_NAMES } from './icons.js';
import { previewSlot } from './sfx.js';
import { toast } from './toast.js';

const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const KEY_LIST = ['RightShift', 'LeftShift', 'RightControl', 'LeftControl', 'Insert', 'Delete', 'Home', 'End', 'PageUp', 'PageDown', 'Tab', 'Backspace', 'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'P', 'K', 'J', 'G', 'H', 'M', 'B', 'X', 'Z'];

let root = null;
const openSections = new Set(['content', 'binding', 'style', 'anims', 'identity', 'layout', 'topbar', 'background', 'colors', 'geometry', 'sounds', 'vars', 'project', 'hosting', 'tab', 'theme']);

// ---------------------------------------------------------------------------
// control builders
// ---------------------------------------------------------------------------

function row(label, control, opts = {}) {
  return `<div class="f-row ${opts.stack ? 'stack' : ''}">${label ? `<div class="f-label">${label}${opts.hint ? `<small>${opts.hint}</small>` : ''}</div>` : ''}<div class="f-ctl ${opts.wide ? 'wide' : ''}">${control}</div></div>`;
}
const attrs = (scope, path, extra = '') => `data-scope="${scope}" data-path="${path}" ${extra}`;

function inp(scope, path, value, opts = {}) {
  return `<input class="f-input" ${attrs(scope, path)} data-kind="text" value="${esc(value ?? '')}" placeholder="${esc(opts.placeholder || '')}" spellcheck="false" autocomplete="off">`;
}
function area(scope, path, value, opts = {}) {
  return `<textarea class="f-area" ${attrs(scope, path)} data-kind="text" placeholder="${esc(opts.placeholder || '')}" spellcheck="false" rows="${opts.rows || 3}">${esc(value ?? '')}</textarea>`;
}
function num(scope, path, value, opts = {}) {
  const extra = `data-kind="number" ${opts.nullable ? 'data-nullable="1"' : ''}`;
  return `<input class="f-num" type="number" ${attrs(scope, path, extra)} value="${value === null || value === undefined ? '' : value}" min="${opts.min ?? ''}" max="${opts.max ?? ''}" step="${opts.step ?? 1}" placeholder="${opts.placeholder || ''}">`;
}
function rng(scope, path, value, opts = {}) {
  const v = value === null || value === undefined ? '' : value;
  const min = opts.min ?? 0, max = opts.max ?? 1, step = opts.step ?? 0.05;
  return `<div class="f-range"><input type="range" ${attrs(scope, path)} data-kind="number" data-range="1" min="${min}" max="${max}" step="${step}" value="${v === '' ? min : v}"><input class="f-num" type="number" ${attrs(scope, path)} data-kind="number" data-mirror="1" min="${min}" max="${max}" step="${step}" value="${v}"></div>`;
}
function sel(scope, path, value, options, opts = {}) {
  const optsHtml = options.map((o) => {
    const [val, label] = Array.isArray(o) ? o : [o, o];
    return `<option value="${esc(val)}" ${String(val) === String(value ?? '') ? 'selected' : ''}>${esc(label)}</option>`;
  }).join('');
  return `<select class="f-select" ${attrs(scope, path)} data-kind="${opts.kind || 'select'}" ${opts.changeOnly ? 'data-change-only="1"' : ''}>${optsHtml}</select>`;
}
function sw(scope, path, checked) {
  return `<label class="f-switch"><input type="checkbox" ${attrs(scope, path)} data-kind="bool" ${checked ? 'checked' : ''}><span></span></label>`;
}
function color(scope, path, value, opts = {}) {
  const hex = /^#[0-9a-f]{6}$/i.test(value || '') ? value : '#ff5c1c';
  return `<div class="f-color"><input type="color" ${attrs(scope, path)} data-kind="color" value="${hex}"><input class="f-hex" type="text" data-color-text="${scope}|${path}" value="${esc(value ?? '')}" placeholder="${esc(opts.placeholder || '#rrggbb')}" spellcheck="false"></div>`;
}
function lines(scope, path, arr, opts = {}) {
  return `<textarea class="f-area" ${attrs(scope, path)} data-kind="lines" placeholder="${esc(opts.placeholder || '')}" spellcheck="false" rows="${opts.rows || 4}">${esc((arr || []).join('\n'))}</textarea>`;
}

function fieldControl(field, value, scope, prefix = '') {
  const path = prefix + field.key;
  const full = `${scope}`;
  const ph = field.placeholder || '';
  switch (field.kind) {
    case 'text': return inp(full, path, value, { placeholder: ph });
    case 'textarea': return row(null, area(full, path, value, { placeholder: ph }), { wide: true, stack: true });
    case 'number': return num(full, path, value, { min: field.min, max: field.max, step: field.step, nullable: field.nullable, placeholder: field.nullable ? 'theme' : ph });
    case 'range': return rng(full, path, value, { min: field.min, max: field.max, step: field.step });
    case 'color': return color(full, path, value, { placeholder: ph });
    case 'bool': return sw(full, path, !!value);
    case 'select': return sel(full, path, value, field.options || []);
    case 'icon': return sel(full, path, value ?? '', (field.options || ['', ...ICON_NAMES]).map((n) => [n, n === '' ? '— none —' : n]));
    case 'lines': return row(null, lines(full, path, value), { wide: true, stack: true });
    default: return inp(full, path, value);
  }
}

function fieldRow(field, value, scope, prefix = '') {
  const needsStack = field.kind === 'textarea' || field.kind === 'lines';
  if (needsStack) return fieldControl(field, value, scope, prefix);
  return row(esc(field.label), fieldControl(field, value, scope, prefix));
}

function section(id, title, body, opts = {}) {
  const open = openSections.has(id) && !opts.closed;
  return `<div class="is-sec ${open ? 'open' : ''}" data-section="${id}">
    <button class="is-head" type="button" data-sec-toggle="${id}">${icon('chevron', 12)}${esc(title)}</button>
    <div class="is-body">${body}</div>
  </div>`;
}

function triggerLabel(t) { return ANIM_TRIGGERS.find((x) => x.id === t)?.label || t; }
function triggerIcon(t) { return t === 'hover' ? icon('pointer', 13) : t === 'click' ? 'mouse' : t === 'loop' ? 'undo' : 'play'; }

function animsBlock(node) {
  const anims = node.anims || [];
  const cur = currentAnim(node);
  const cards = anims.length ? anims.map((a) => {
    const dur = Math.max(0.05, Number(a.duration) || 0);
    const tracks = (a.tracks || []).length;
    return `<div class="anim-card ${a.id === cur?.id ? 'on' : ''}" data-action="anim-select" data-id="${a.id}">
      <span class="ac-ic">${typeof triggerIcon(a.trigger) === 'string' ? icon(triggerIcon(a.trigger), 13) : triggerIcon(a.trigger)}</span>
      <span class="ac-txt"><div class="ac-name">${esc(a.name || 'Animation')}</div><div class="ac-meta">${esc(triggerLabel(a.trigger))} · ${dur.toFixed(2)}s · ${tracks} track${tracks === 1 ? '' : 's'}</div></span>
      <button class="icon-btn danger" type="button" data-action="anim-del" data-id="${a.id}" title="Delete animation">${icon('x', 12)}</button>
    </div>`;
  }).join('') : `<div class="f-note">No animations yet. Pick a preset below — it lands in the timeline at the bottom of the canvas, where you can add tracks, drag keyframes and scrub.</div>`;
  const presets = ANIM_PRESETS.map((p) => `<button class="preset-chip" type="button" data-action="anim-add" data-id="${p.id}" title="${esc(triggerLabel(p.trigger))} · ${p.duration}s">${esc(p.name)}</button>`).join('');
  return `${cards}<div class="preset-grid" style="margin-top:8px">${presets}</div>`;
}

// ---------------------------------------------------------------------------
// panels
// ---------------------------------------------------------------------------

function elementPanel(sel_) {
  const el = sel_.el;
  const meta = COMPONENTS[el.type] || { name: el.type, icon: 'box', schema: [] };
  const events = el.type === 'button' ? ['Click'] : ['Changed'];
  const vars = state.project.variables;

  const content = meta.schema.map((f) => fieldRow(f, el.props?.[f.key], 'node', 'props.')).join('') || `<div class="f-note">This element has no content fields.</div>`;

  const bindInfo = el.bind
    ? (() => { const v = vars.find((x) => x.name === el.bind); return v ? `<div class="f-note">Bound to <b style="color:var(--s-accent2);font-family:var(--s-mono)">${esc(v.name)}</b> (${esc(VARIABLE_TYPES.find((t) => t.id === v.type)?.label || v.type)}). The runtime reads the variable default and writes every change back into <code style="font-family:var(--s-mono)">Win.Config.${esc(v.name)}</code>.</div>` : ''; })()
    : `<div class="f-note">Not bound. Pick a variable so the runtime loads this control's state from <code style="font-family:var(--s-mono)">Win.Config</code> and stores changes there.</div>`;
  const returnsTable = ['multiselect', 'tags'].includes(el.type) && !(el.type === 'tags' && el.props.multi === false);
  const binding = `
    ${row('Variable', sel('node', 'bind', el.bind || '', [['', '— not bound —'], ...vars.map((v) => [v.name, `${v.name} · ${v.type}`])], { changeOnly: true }))}
    ${bindInfo}
    ${returnsTable ? `<div class="f-note">This control returns a table of selected options — bind it to a <b>List</b> variable so the runtime stores the selection in <code style="font-family:var(--s-mono)">Win.Config</code>.</div>` : ''}
    <div class="f-note">Events: ${events.map((e) => `<code style="font-family:var(--s-mono);color:var(--s-accent2)">${e}</code>`).join(', ')} — handled in <code style="font-family:var(--s-mono)">main.lua</code>: <code style="font-family:var(--s-mono)">Win:On("${esc(el.id)}", "${events[0]}", function(value) ... end)</code></div>`;

  const style = STYLE_SCHEMA.map((f) => fieldRow(f, el.style?.[f.key], 'node', 'style.')).join('');

  return `
    <div class="insp-body">
      ${section('content', 'Content', content)}
      ${section('binding', 'Binding & events', binding)}
      ${section('style', 'Style overrides', `<div class="f-note" style="padding-top:0">Every field here overrides the active theme for this element only.</div>${style}`)}
      ${section('anims', 'Animations', animsBlock(el))}
    </div>`;
}

function multiPanel() {
  const els = selectedElements();
  const n = els.length;
  const vars = state.project.variables;
  const otherTabs = state.project.tabs.filter((t) => t.id !== state.activeTabId);
  const rows = els.map((el) => {
    const meta = COMPONENTS[el.type] || { icon: 'box', name: el.type };
    const isPrimary = state.selectedId === 'el:' + el.id;
    return `<div class="multi-row ${isPrimary ? 'primary' : ''}" data-action="bulk-focus" data-id="${el.id}" title="Click to edit only this element">
      <span class="mr-ic">${icon(meta.icon, 13)}</span>
      <span class="mr-txt"><b>${esc(elementLabel(el))}</b><i>${esc(meta.name)}${el.bind ? ' · var ' + esc(el.bind) : ''}</i></span>
      ${isPrimary ? '<span class="mr-tag">primary</span>' : ''}
      <button class="icon-btn" type="button" data-action="bulk-remove" data-id="${el.id}" title="Remove from selection">${icon('x', 11)}</button>
    </div>`;
  }).join('');
  return `
    <div class="insp-body">
      ${section('content', `Selection · ${n} elements`, `<div class="multi-list">${rows}</div>
        <div class="f-note">Shift-click elements on the canvas to add or remove them. Drag any selected element to move the whole group. The timeline below edits the primary element.</div>`)}
      ${section('binding', 'Bulk actions', `
        <div class="multi-actions">
          <button class="btn-s" type="button" data-action="bulk-dup">${icon('copy', 13)} Duplicate</button>
          <button class="btn-s" type="button" data-action="bulk-up">${icon('arrowUp', 13)} Move up</button>
          <button class="btn-s" type="button" data-action="bulk-down">${icon('arrowDown', 13)} Move down</button>
          <button class="btn-s" type="button" data-action="bulk-copy">${icon('copy', 13)} Copy</button>
          <button class="btn-s ghost" type="button" data-action="bulk-span" data-span="full">Full width</button>
          <button class="btn-s ghost" type="button" data-action="bulk-span" data-span="half">Half width</button>
          <button class="btn-s danger" type="button" data-action="bulk-del">${icon('trash', 13)} Delete</button>
        </div>
        <div style="height:8px"></div>
        ${row('Bind all to', sel('bulk', 'bind', '', [['', '— not bound —'], ...vars.map((v) => [v.name, `${v.name} · ${v.type}`])]))}
        ${otherTabs.length ? row('Move all to tab', sel('bulk', 'movetab', '', [['', '— choose a tab —'], ...otherTabs.map((t) => [t.id, t.name])])) : '<div class="f-note">Only one tab exists — add another from the + button above the canvas.</div>'}
        <div class="f-note">Content, style and animation overrides are edited one element at a time: click a row above to focus it.</div>
      `)}
    </div>`;
}

function tabPanel(sel_) {
  const tab = sel_.tab;
  const count = tab.elements.length;
  return `<div class="insp-body">
    ${section('tab', 'Tab', `
      ${row('Tab name', inp('node', 'name', tab.name, { placeholder: 'Main' }))}
      ${row('Icon', sel('node', 'icon', tab.icon || 'box', ICON_NAMES.map((n) => [n, n])))}
      <div class="f-note">${count} element${count === 1 ? '' : 's'} on this page. Drag the sidebar on the runtime window to switch tabs; in preview mode click a tab to replay its open animation.</div>
    `)}
    ${section('anims', 'Page animations', `<div class="f-note" style="padding-top:0">These run on the page container each time the tab is opened.</div>${animsBlock(tab)}`)}
  </div>`;
}

function themePanel() {
  const theme = state.project.theme;
  const cards = Object.entries(THEME_PRESETS).map(([id, p]) => `
    <button class="theme-card ${theme.preset === id ? 'on' : ''}" type="button" data-action="theme-preset" data-id="${id}" title="${esc(p.name)} — ${esc(p.tag)}">
      <span class="theme-swatches"><i style="background:${p.bg}"></i><i style="background:${p.panel}"></i><i style="background:${p.element}"></i><i style="background:${p.accent}"></i><i style="background:${p.accent2}"></i><i style="background:${p.text}"></i></span>
      <span class="theme-name">${esc(p.name)}</span><span class="theme-tag">${esc(p.tag)}</span>
    </button>`).join('');
  const colors = [...THEME_KEYS, 'accentInk'].map((k) => row(k.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase()), color('theme', k, theme[k]))).join('');
  const geometry = [
    row('Corner radius', rng('theme', 'radius', theme.radius, { min: 0, max: 30, step: 1 })),
    row('Glow intensity', rng('theme', 'glow', theme.glow, { min: 0, max: 1, step: 0.05 })),
    row('Gradient angle', rng('theme', 'angle', theme.angle, { min: 0, max: 360, step: 5 })),
    row('Font (Roblox Enum.Font)', sel('theme', 'font', theme.font, FONTS.map((f) => [f.id, f.label]), { changeOnly: true })),
  ].join('');
  return `
    ${section('theme', 'Theme presets', `<div class="f-note" style="padding-top:0">${Object.keys(THEME_PRESETS).length} visual languages modelled on the styles script hubs love. One click re-skins the window, every element and the exported theme table.</div><div class="theme-grid">${cards}</div>`)}
    ${section('colors', 'Color tokens', colors)}
    ${section('geometry', 'Geometry & feel', geometry)}
  `;
}

function soundsPanel() {
  const s = state.project.sounds;
  const slots = SOUND_SLOTS.map((slot) => {
    const cur = (s.map && s.map[slot.key]) || '';
    const lib = SOUND_LIBRARY.map((l) => `<option value="${l.src}" ${cur === l.src ? 'selected' : ''}>${esc(l.name)} · ${l.src.replace('rbxassetid://', '')}</option>`).join('');
    return `<div class="var-card">
      <div class="snd-row"><span class="snd-name">${esc(slot.label)}</span>
        <input class="snd-id" data-sound-slot="${slot.key}" value="${esc(cur)}" placeholder="rbxassetid://..." spellcheck="false">
        <button class="snd-act" type="button" data-action="sound-preview" data-slot="${slot.key}" title="Synthetic preview">${icon('play', 12)}</button>
      </div>
      <div class="snd-row" style="margin-bottom:0"><select class="f-select" style="width:100%;height:28px;font-size:11px" data-sound-library="${slot.key}"><option value="">Pick from library…</option>${lib}</select></div>
    </div>`;
  }).join('');
  return `
    ${section('sounds', 'UI sound effects', `
      ${row('Enable sounds', sw('sounds', 'enabled', s.enabled !== false))}
      ${row('Volume', rng('sounds', 'volume', s.volume ?? 0.5, { min: 0, max: 1, step: 0.05 }))}
      <div class="f-note">Slot IDs are Roblox audio assets, played by the runtime through <code style="font-family:var(--s-mono)">SoundService</code>. Preview tones here are synthesized in your browser; paste any Roblox sound ID (or pick a library entry) and it plays in-game.</div>
    `)}
    ${section('soundslots', 'Sound slots', slots)}
  `;
}

function varsPanel() {
  const vars = state.project.variables;
  const cards = vars.map((v, i) => {
    const bound = [];
    for (const t of state.project.tabs) for (const el of t.elements) if (el.bind === v.name) bound.push(`${t.name}/${el.type}`);
    const defCtl = v.type === 'bool' ? sw('vars', 'default', v.default === true)
      : v.type === 'number' ? num('vars', 'default', v.default, { step: 0.1 })
      : v.type === 'color' ? color('vars', 'default', typeof v.default === 'string' ? v.default : '#ff5c1c')
      : v.type === 'list' ? inp('vars', 'default', Array.isArray(v.default) ? v.default.join(', ') : String(v.default ?? ''), { placeholder: 'one, two, three' })
      : inp('vars', 'default', v.default, { placeholder: 'value' });
    return `<div class="var-card" data-var-index="${i}">
      <div class="var-top">
        <input class="f-input" data-var-field="name" data-index="${i}" value="${esc(v.name)}" spellcheck="false" title="Variable name (Lua identifier)">
        <select class="f-select" data-var-field="type" data-index="${i}">${VARIABLE_TYPES.map((t) => `<option value="${t.id}" ${t.id === v.type ? 'selected' : ''}>${t.label}</option>`).join('')}</select>
        <button class="icon-btn danger" type="button" data-action="var-del" data-index="${i}" title="Delete variable">${icon('trash', 12)}</button>
      </div>
      <div class="f-row" style="min-height:28px"><span class="f-label">Default</span><span class="f-ctl" data-var-def data-index="${i}">${defCtl}</span></div>
      <input class="f-input var-note" data-var-field="note" data-index="${i}" value="${esc(v.note || '')}" placeholder="Note — what is this variable for?" spellcheck="false">
      <div class="f-note" style="padding:6px 0 0">${bound.length ? `Used by: ${esc(bound.slice(0, 4).join(', '))}${bound.length > 4 ? ` +${bound.length - 4}` : ''}` : 'Not bound to any control yet.'}</div>
    </div>`;
  }).join('') || `<div class="f-note">No variables yet. Variables become a <code style="font-family:var(--s-mono)">Config</code> table in the export: <code style="font-family:var(--s-mono)">Win.Config.name</code>.</div>`;
  return `${cards}<button class="btn-s ghost" type="button" data-action="var-add" style="width:100%;margin-top:4px">${icon('plus', 13)} Add variable</button>
    <div class="f-note">Names must be valid Lua identifiers (letters, digits, underscore). Bind a control to a variable from the element's “Binding” section. Types: <code style="font-family:var(--s-mono)">bool</code>, <code style="font-family:var(--s-mono)">number</code>, <code style="font-family:var(--s-mono)">string</code>, <code style="font-family:var(--s-mono)">Color3</code>, <code style="font-family:var(--s-mono)">KeyCode</code>, <code style="font-family:var(--s-mono)">list</code> (table — for Multi Select and Tag Select; default values are comma separated).</div>`;
}

function projectPanel() {
  const m = state.project.meta;
  return `
    ${section('project', 'Project', `
      ${row('Project name', inp('meta', 'name', m.name))}
      ${row('Author', inp('meta', 'author', m.author))}
      ${row('Version', inp('meta', 'version', m.version))}
      ${row('Description', inp('meta', 'description', m.description))}
    `)}
    ${section('hosting', 'Hosting on GitHub', `
      ${row('GitHub username', inp('meta', 'repoUser', m.repoUser, { placeholder: 'yourname' }))}
      ${row('Repository', inp('meta', 'repoName', m.repoName, { placeholder: 'my-hub-ui' }))}
      ${row('Branch', inp('meta', 'branch', m.branch, { placeholder: 'main' }))}
      ${row('Pages URL', inp('meta', 'pageUrl', m.pageUrl, { placeholder: 'optional — https://user.github.io/repo/' }))}
      <div class="f-note">These fill the generated README, <code style="font-family:var(--s-mono)">main.lua</code> and the hosting page with your real raw URLs. You can leave them blank and edit later.</div>
    `)}
    ${section('danger', 'Project actions', `
      <div class="var-foot">
        <button class="btn-s" type="button" data-cmd="export-zip">${icon('download', 13)} Export ZIP</button>
        <button class="btn-s" type="button" data-cmd="open-code">${icon('code', 13)} View Lua</button>
        <button class="btn-s ghost" type="button" data-cmd="export-json">${icon('save', 13)} Save .json</button>
        <button class="btn-s ghost" type="button" data-cmd="import-json">${icon('upload', 13)} Load .json</button>
        <button class="btn-s ghost" type="button" data-cmd="reset-sample">${icon('sparkles', 13)} Load example</button>
        <button class="btn-s ghost" type="button" data-cmd="new-project">${icon('plus', 13)} New empty project</button>
      </div>
    `)}
  `;
}

const INSP_TABS = [['window', 'Window'], ['theme', 'Theme'], ['sounds', 'Sounds'], ['vars', 'Variables'], ['project', 'Project']];

function windowPanel() {
  const w = state.project.window;
  const ui = state.ui;
  if (!ui.inspTab) ui.inspTab = 'window';
  let body = '';
  if (ui.inspTab === 'window') {
    body = `
      ${section('identity', 'Identity', `
        ${row('Title', inp('project', 'window.title', w.title))}
        ${row('Subtitle', inp('project', 'window.subtitle', w.subtitle))}
        ${row('Footer text', inp('project', 'window.footer', w.footer))}
      `)}
      ${section('layout', 'Layout & window', `
        ${row('Width (px)', rng('project', 'window.width', w.width, { min: 560, max: 1100, step: 2 }))}
        ${row('Height (px)', rng('project', 'window.height', w.height, { min: 380, max: 820, step: 2 }))}
        ${row('Sidebar width', rng('project', 'window.sidebarWidth', w.sidebarWidth, { min: 130, max: 240, step: 2 }))}
        ${row('Outer glow', rng('project', 'window.glow', w.glow, { min: 0, max: 1.5, step: 0.05 }))}
        ${row('Gradient angle', rng('project', 'window.gradientAngle', w.gradientAngle, { min: 0, max: 360, step: 5 }))}
        ${row('Background image', inp('project', 'window.background', w.background, { placeholder: 'rbxassetid://… or https://…' }), { hint: 'Roblox asset ID or direct image URL — shown behind the window at low opacity' })}
      `)}
      ${section('topbar', 'Top bar & sidebar', `
        ${row('Profile chip (live Roblox user)', sw('project', 'window.showProfile', w.showProfile !== false))}
        ${row('Search box', sw('project', 'window.showSearch', w.showSearch !== false))}
        ${row('Footer', sw('project', 'window.showFooter', w.showFooter !== false))}
        ${row('Minimize button', sw('project', 'window.showMinimize', w.showMinimize !== false))}
        ${row('Close button', sw('project', 'window.showClose', w.showClose !== false))}
        ${row('Accent line', sw('project', 'window.showAccent', w.showAccent !== false))}
      `)}
      ${section('background', 'Toggle key', `
        ${row('Show / hide GUI key', sel('project', 'window.toggleKey', w.toggleKey, KEY_LIST.map((k) => [k, k]), { changeOnly: true }))}
        <div class="f-note">The runtime listens for this key with <code style="font-family:var(--s-mono)">UserInputService</code> and toggles the whole window.</div>
      `)}
      ${section('anims', 'Window animations', `<div class="f-note" style="padding-top:0">Applied to the entire window frame — open it with a pop, slide or glow.</div>${animsBlock(w)}`)}
    `;
  } else if (ui.inspTab === 'theme') body = themePanel();
  else if (ui.inspTab === 'sounds') body = soundsPanel();
  else if (ui.inspTab === 'vars') body = varsPanel();
  else if (ui.inspTab === 'project') body = projectPanel();

  const head = `<div class="insp-head">
      <span class="insp-ic">${icon(ui.inspTab === 'theme' ? 'palette' : ui.inspTab === 'sounds' ? 'volume' : ui.inspTab === 'vars' ? 'hash' : ui.inspTab === 'project' ? 'folder' : 'monitor', 16)}</span>
      <div class="insp-titles"><div class="insp-title">${ui.inspTab === 'window' ? 'Window' : INSP_TABS.find((t) => t[0] === ui.inspTab)?.[1]}</div><div class="insp-sub">${esc(state.project.meta.name)} · select an element to edit it</div></div>
      <button class="icon-btn" type="button" data-cmd="open-code" title="View generated Lua">${icon('code', 15)}</button>
      <button class="icon-btn" type="button" data-cmd="export-zip" title="Export ZIP">${icon('download', 15)}</button>
    </div>
    <div class="insp-tabs">${INSP_TABS.map(([id, label]) => `<button class="insp-tab ${ui.inspTab === id ? 'on' : ''}" type="button" data-insp-tab="${id}">${label}</button>`).join('')}</div>`;
  return head + `<div class="insp-body">${body}</div>`;
}

export function renderInspector() {
  root = document.getElementById('inspector');
  if (!root) return;
  const sel_ = selectedNode();
  let html;
  if (sel_.kind === 'window') html = windowPanel();
  else if (sel_.kind === 'tab') {
    html = `<div class="insp-head">
        <span class="insp-ic">${icon(sel_.tab.icon || 'box', 16)}</span>
        <div class="insp-titles"><div class="insp-title">Tab · ${esc(sel_.tab.name)}</div><div class="insp-sub">${esc(sel_.tab.id)}</div></div>
        <button class="icon-btn" type="button" data-action="tab-left" title="Move left">${icon('undo', 14)}</button>
        <button class="icon-btn" type="button" data-action="tab-right" title="Move right">${icon('redo', 14)}</button>
        <button class="icon-btn danger" type="button" data-action="tab-del" title="Delete tab">${icon('trash', 14)}</button>
      </div>${tabPanel(sel_)}`;
  } else if (isMultiSelected()) {
    const count = selectedElements().length;
    html = `<div class="insp-head">
        <span class="insp-ic">${icon('cursorBox', 16)}</span>
        <div class="insp-titles"><div class="insp-title">${count} elements selected</div><div class="insp-sub">multi-selection · ${esc(activeTab()?.name || '')}</div></div>
        <button class="icon-btn" type="button" data-action="bulk-dup" title="Duplicate selected (Ctrl/Cmd+D)">${icon('copy', 14)}</button>
        <button class="icon-btn danger" type="button" data-action="bulk-del" title="Delete selected (Del)">${icon('trash', 14)}</button>
      </div>${multiPanel()}`;
  } else {
    const meta = COMPONENTS[sel_.el.type] || { name: sel_.el.type, icon: 'box' };
    html = `<div class="insp-head">
        <span class="insp-ic">${icon(meta.icon, 16)}</span>
        <div class="insp-titles"><div class="insp-title">${esc(meta.name)}</div><div class="insp-sub">${esc(sel_.el.id)}${sel_.el.bind ? ' · var ' + esc(sel_.el.bind) : ''}</div></div>
        <button class="icon-btn" type="button" data-action="el-dup" title="Duplicate">${icon('copy', 14)}</button>
        <button class="icon-btn danger" type="button" data-action="el-del" title="Delete">${icon('trash', 14)}</button>
      </div>${elementPanel(sel_)}`;
  }
  root.innerHTML = html;
  root.scrollTop = 0;
}

// ---------------------------------------------------------------------------
// data plumbing
// ---------------------------------------------------------------------------

function scopeRoot(scope) {
  switch (scope) {
    case 'project': return state.project;
    case 'node': return selectedNode().node;
    case 'theme': return state.project.theme;
    case 'meta': return state.project.meta;
    case 'sounds': return state.project.sounds;
    case 'vars': return state.project.variables;
    default: return state.project;
  }
}

function setPath(obj, path, value) {
  const parts = path.split('.');
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    if (cur[parts[i]] === undefined || cur[parts[i]] === null) cur[parts[i]] = {};
    cur = cur[parts[i]];
  }
  cur[parts[parts.length - 1]] = value;
}

function readControl(el) {
  const kind = el.dataset.kind;
  if (kind === 'bool') return el.checked;
  if (kind === 'number') {
    if (el.value === '') return el.dataset.nullable ? null : 0;
    const n = Number(el.value);
    return Number.isFinite(n) ? n : 0;
  }
  if (kind === 'lines') return el.value.split('\n').map((s) => s.trim()).filter((s) => s.length);
  return el.value;
}

function commitFromControl(el, opts = {}) {
  const scope = el.dataset.scope;
  const path = el.dataset.path;
  if (!scope || !path) return;
  let value = readControl(el);
  if (el.type === 'range' || el.classList.contains('f-num')) value = value === null ? null : Number(value);
  // clamp numeric fields with min/max when present
  if (el.type === 'range') {
    const min = el.min === '' ? -Infinity : Number(el.min);
    const max = el.max === '' ? Infinity : Number(el.max);
    value = Math.min(max, Math.max(min, value));
  }
  const coalesce = `${scope}:${path}`;
  const kinds = scope === 'node' ? ['canvas', 'structure', 'timeline'] : ['canvas', 'timeline'];
  commit(`Edit ${path}`, (p) => {
    setPath(scopeRoot(scope), path, value);
  }, { kinds, coalesce });
  // mirror controls bound to the same path
  if (root) {
    root.querySelectorAll(`[data-scope="${scope}"][data-path="${path}"]`).forEach((other) => {
      if (other === el) return;
      if (other.type === 'checkbox') other.checked = !!value;
      else if (other.type === 'range' && value === null) other.value = other.min;
      else other.value = value === null ? '' : value;
    });
    if (el.dataset.kind === 'color') {
      const hex = root.querySelector(`[data-color-text="${scope}|${path}"]`);
      if (hex) hex.value = value;
    }
  }
  if (opts.rerender) emit('inspector');
}

function onInput(e) {
  const t = e.target;
  // color hex text: only commit valid hex
  if (t.dataset.colorText) {
    const [scope, path] = t.dataset.colorText.split('|');
    const v = t.value.trim();
    if (/^#[0-9a-fA-F]{6}$/.test(v)) {
      const hex = v.toLowerCase();
      if (scope === 'vars') {
        const card = t.closest('[data-var-index]');
        const index = Number(card?.dataset.varIndex);
        if (Number.isFinite(index) && state.project.variables[index]) {
          commit('Variable default', (p) => { p.variables[index].default = hex; }, { kinds: ['canvas', 'timeline'], coalesce: 'var:' + index });
          const picker = card.querySelector('input[type="color"]');
          if (picker) picker.value = hex;
        }
      } else {
        const kinds = scope === 'node' ? ['canvas', 'structure', 'timeline'] : ['canvas', 'timeline'];
        commit('Edit color', () => setPath(scopeRoot(scope), path, hex), { kinds, coalesce: `${scope}:${path}` });
        const picker = root.querySelector(`[data-scope="${scope}"][data-path="${path}"][type="color"]`);
        if (picker) picker.value = hex;
      }
    }
    return;
  }
  // variables
  if (t.dataset.varField) return; // handled on change
  if (t.dataset.soundSlot || t.dataset.soundLibrary) return; // handled on change
  if (t.dataset.soundSlot) return;
  // lines only commit on change (blur) so typing newlines doesn't drop the caret
  if (t.dataset.kind === 'lines') return;
  if (t.dataset.scope && t.dataset.path) commitFromControl(t);
}

function onChange(e) {
  const t = e.target;
  if (t.dataset.scope === 'bulk') {
    if (t.dataset.path === 'bind') {
      bindSelection(t.value || null);
      toast(t.value ? `Bound ${selectedElements().length} elements to ${t.value}` : 'Cleared variable binding', { duration: 1500 });
    } else if (t.dataset.path === 'movetab' && t.value) {
      moveSelectionToTab(t.value);
    }
    return;
  }
  if (t.dataset.varField) { handleVarChange(t); return; }
  if (t.dataset.soundSlot) {
    const key = t.dataset.soundSlot;
    const v = t.value.trim();
    commit('Sound slot', (p) => { p.sounds.map[key] = v; }, { kinds: ['canvas', 'timeline', 'inspector'], coalesce: 'sound:' + key });
    return;
  }
  if (t.dataset.soundLibrary) {
    const key = t.dataset.soundLibrary;
    if (!t.value) return;
    commit('Sound library', (p) => { p.sounds.map[key] = t.value; }, { kinds: ['inspector'], coalesce: 'sound:' + key });
    previewSlot({ key });
    return;
  }
  if (t.dataset.colorText) return;
  if (t.dataset.kind === 'lines') { commitFromControl(t); return; }
  if (t.tagName === 'SELECT' || t.type === 'checkbox' || t.type === 'color') { commitFromControl(t); return; }
  if (t.dataset.scope && t.dataset.path) commitFromControl(t);
  if (t.dataset.scope === 'node' && t.dataset.path === 'bind') emit('inspector');
}

function handleVarChange(t) {
  const field = t.dataset.varField;
  const index = Number(t.dataset.index);
  const v = state.project.variables[index];
  if (!v) return;
  if (field === 'name') {
    const old = v.name;
    const nn = ensureUniqueVarName(t.value || 'var', index);
    commit('Rename variable', (p) => {
      for (const tab of p.tabs) for (const el of tab.elements) if (el.bind === old) el.bind = nn;
      p.variables[index].name = nn;
    }, { kinds: ['inspector', 'canvas', 'structure', 'timeline'], coalesce: 'varname:' + index });
    return;
  }
  if (field === 'type') {
    const type = t.value;
    const def = VARIABLE_TYPES.find((x) => x.id === type)?.def;
    commit('Variable type', (p) => { p.variables[index].type = type; p.variables[index].default = def; }, { kinds: ['inspector', 'canvas', 'timeline'] });
    return;
  }
  if (field === 'default') {
    const el = root.querySelector(`[data-var-index="${index}"] [data-scope="vars"]`);
    if (!el) return;
    let value = readControl(el);
    if (el.type === 'range' || el.classList.contains('f-num')) value = Number(value) || 0;
    commit('Variable default', (p) => { p.variables[index].default = value; }, { kinds: ['canvas', 'timeline'], coalesce: 'var:' + index });
    if (state.ui.preview) { /* preview values re-init on next entry */ }
    return;
  }
  if (field === 'note') {
    commit('Variable note', (p) => { p.variables[index].note = t.value; }, { kinds: ['timeline'], coalesce: 'varnote:' + index });
  }
}

// Variable "default" controls carry scope "vars" + path "default"; they are intercepted before
// commitFromControl (which would otherwise write project.variables.default) — see handleVarDefaultInput.

const ACTIONS = {
  'theme-preset': (el) => setThemePreset(el.dataset.id),
  'var-add': () => addVariable(),
  'var-del': (el) => deleteVariable(Number(el.dataset.index)),
  'sound-preview': (el) => previewSlot({ key: el.dataset.slot }),
  'anim-add': (el) => { state.ui.timelineOpen = true; addAnimToSelected(el.dataset.id); emit('inspector', 'timeline'); },
  'anim-select': (el) => { state.ui.animId = el.dataset.id; state.ui.keySel = null; state.ui.playhead = 0; state.ui.timelineOpen = true; emit('inspector', 'timeline'); },
  'anim-del': (el) => { el.stopPropagation(); const s = selectedNode(); removeAnim(s.node, el.dataset.id); },
  'el-dup': () => { const s = selectedNode(); if (s.el) duplicateElement(s.el.id); },
  'el-del': () => { const s = selectedNode(); if (s.el) deleteElement(s.el.id); },
  'tab-left': () => { const s = selectedNode(); if (s.tab) moveTab(s.tab.id, -1); },
  'tab-right': () => { const s = selectedNode(); if (s.tab) moveTab(s.tab.id, 1); },
  'tab-del': () => { const s = selectedNode(); if (s.tab) deleteTab(s.tab.id); },
  'bulk-focus': (el) => { if (el.dataset.id) select('el:' + el.dataset.id); },
  'bulk-remove': (el) => { if (el.dataset.id) toggleInSelection(el.dataset.id); },
  'bulk-dup': () => { const n = duplicateSelected(); if (n) toast(`Duplicated ${n} element${n === 1 ? '' : 's'}`, { duration: 1300 }); },
  'bulk-del': () => { const n = deleteSelected(); if (n) toast(`Deleted ${n} element${n === 1 ? '' : 's'}`, { duration: 1300 }); },
  'bulk-up': () => moveSelection(-1),
  'bulk-down': () => moveSelection(1),
  'bulk-copy': () => { const n = copySelected(); if (n) toast(`Copied ${n} element${n === 1 ? '' : 's'} — paste with Ctrl/Cmd+V`, { duration: 1700 }); },
  'bulk-span': (el) => { setSelectionSpan(el.dataset.span); },
};

function onClick(e) {
  const cmd = e.target.closest('[data-cmd]');
  if (cmd) {
    window.dispatchEvent(new CustomEvent('vanta:command', { detail: { cmd: cmd.dataset.cmd } }));
    return;
  }
  const tab = e.target.closest('[data-insp-tab]');
  if (tab) {
    state.ui.inspTab = tab.dataset.inspTab;
    renderInspector();
    root.scrollTop = 0;
    return;
  }
  const secToggle = e.target.closest('[data-sec-toggle]');
  if (secToggle) {
    const id = secToggle.dataset.secToggle;
    if (openSections.has(id)) openSections.delete(id); else openSections.add(id);
    secToggle.parentElement.classList.toggle('open');
    return;
  }
  const act = e.target.closest('[data-action]');
  if (act) {
    const fn = ACTIONS[act.dataset.action];
    if (fn) fn(act);
  }
}

export function initInspector() {
  root = document.getElementById('inspector');
  if (!root) return;
  root.addEventListener('click', onClick);
  root.addEventListener('input', (e) => {
    const t = e.target;
    if (t.dataset.varField) return;
    if (t.dataset.scope === 'vars' && t.dataset.path === 'default') { handleVarDefaultInput(t); return; }
    onInput(e);
  });
  root.addEventListener('change', (e) => {
    const t = e.target;
    if (t.dataset.scope === 'vars' && t.dataset.path === 'default') { handleVarDefaultInput(t); return; }
    onChange(e);
  });
}

function handleVarDefaultInput(t) {
  const card = t.closest('[data-var-index]');
  if (!card) return;
  const index = Number(card.dataset.varIndex);
  const v = state.project.variables[index];
  if (!v) return;
  const kind = t.dataset.kind;
  let value;
  if (kind === 'bool') value = t.checked;
  else if (kind === 'number') value = Number(t.value) || 0;
  else if (v.type === 'list') value = String(t.value || '').split(',').map((s) => s.trim()).filter(Boolean);
  else value = t.value;
  commit('Variable default', (p) => { p.variables[index].default = value; }, { kinds: ['canvas', 'timeline'], coalesce: 'var:' + index });
  // mirror color text/picker
  if (kind === 'color' && root) {
    const hex = card.querySelector('[data-color-text]');
    if (hex) hex.value = value;
  }
}

export { esc };
