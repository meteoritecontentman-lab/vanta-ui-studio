// js/canvas.js — renders the live UI preview (edit + interactive preview mode) and handles canvas events.

import {
  state, activeTab, select, setActiveTab, findElement, resolvedTheme, makeElement, insertElementAt,
  reorderElement, duplicateElement, deleteElement, moveElement,
} from './state.js';
import { icon } from './icons.js';
import { playTrigger, playDOMAnim, stopAnims } from './anim.js';
import { synth, SLOT_SYNTH } from './sfx.js';
import { toast } from './toast.js';

const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));

let root = null;
let sliderDrag = null;
let lastHover = null;

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

function toneClass(tone) {
  return ['accent', 'success', 'warning', 'danger', 'neutral'].includes(tone) ? `tone-${tone}` : 'tone-accent';
}

function browserAssetUrl(src) {
  if (!src) return '';
  const s = String(src).trim();
  const idMatch = s.match(/^rbxassetid:\/\/(\d+)$/) || s.match(/^(\d+)$/);
  if (idMatch) return `https://www.roblox.com/asset-thumbnail/image?assetId=${idMatch[1]}&width=420&height=420&format=png`;
  if (/^https?:\/\//.test(s)) return s;
  return '';
}

function fmtNum(n, decimals = 0) {
  const v = Number(n) || 0;
  return decimals > 0 ? v.toFixed(decimals) : String(Math.round(v));
}

export function initialValue(el) {
  const p = el.props || {};
  const variable = el.bind ? state.project.variables.find((v) => v.name === el.bind) : null;
  const def = variable ? variable.default : undefined;
  switch (el.type) {
    case 'toggle': return typeof def === 'boolean' ? def : !!p.default;
    case 'slider': {
      const min = Number(p.min) || 0, max = Number(p.max) || 100;
      const raw = typeof def === 'number' ? def : Number(p.default) || 0;
      return clamp(raw, Math.min(min, max), Math.max(min, max));
    }
    case 'dropdown': {
      const opts = Array.isArray(p.options) ? p.options : [];
      if (typeof def === 'string' && opts.includes(def)) return def;
      if (opts.includes(p.default)) return p.default;
      return opts[0] || '';
    }
    case 'input':
    case 'textarea': return typeof def === 'string' ? def : (p.default || '');
    case 'keybind': return typeof def === 'string' && def ? def : (p.default || 'RightShift');
    case 'colorpicker': return /^#[0-9a-f]{3,8}$/i.test(def || '') ? def : (p.default || '#7c5cff');
    case 'progress': return Number(p.value) || 0;
    default: return undefined;
  }
}

export function previewVal(el) {
  if (state.ui.previewVals && Object.prototype.hasOwnProperty.call(state.ui.previewVals, el.id)) {
    const v = state.ui.previewVals[el.id];
    if (el.type === 'input' || el.type === 'textarea') return String(v ?? '');
    if (el.type === 'slider' || el.type === 'progress') return Number(v) || 0;
    return v;
  }
  return initialValue(el);
}

function setPreviewValue(el, value) {
  state.ui.previewVals[el.id] = value;
  if (el.bind) {
    state.ui.liveVars[el.bind] = value;
    updateHUD(el.bind, value);
  }
}

function slotSound(kind) {
  const s = state.project.sounds;
  if (!s || s.enabled === false) return;
  synth(SLOT_SYNTH[kind] || SLOT_SYNTH.click);
}

function previewTab() {
  return state.project.tabs.find((t) => t.id === state.ui.previewTabId) || state.project.tabs[0];
}

function fmtVar(v, val) {
  if (v.type === 'bool') return val ? 'true' : 'false';
  if (v.type === 'string') return `"${val}"`;
  if (v.type === 'color') return String(val || '#000');
  return String(val ?? '');
}

function updateHUD(name, value) {
  if (!root) return;
  const varDef = state.project.variables.find((v) => v.name === name);
  const chip = root.querySelector(`.pv-var[data-var="${CSS.escape(name)}"] .pv-var-val`);
  if (chip && varDef) chip.textContent = fmtVar(varDef, value);
}

// ---------------------------------------------------------------------------
// element markup
// ---------------------------------------------------------------------------

function elementVars(el) {
  const s = el.style || {};
  const out = [];
  if (s.accent) out.push(`--accent:${s.accent}`);
  if (s.bg) out.push(`--el-bg:${s.bg}`);
  if (s.text) out.push(`--el-text:${s.text}`);
  if (s.radius !== null && s.radius !== undefined && s.radius !== '') out.push(`--radius:${Number(s.radius)}px`);
  if (s.borderW > 0) { out.push(`--el-bw:${Number(s.borderW)}px`); out.push(`--el-border:${s.border || 'var(--stroke)'}`); }
  else if (s.border) out.push(`--el-border:${s.border}`);
  if (s.padding !== null && s.padding !== undefined && s.padding !== '') out.push(`--el-pad:${Number(s.padding)}px`);
  if (s.fontSize !== null && s.fontSize !== undefined && s.fontSize !== '') out.push(`--el-fs:${Number(s.fontSize)}px`);
  if (s.fontWeight) out.push(`--el-fw:${s.fontWeight}`);
  if (s.opacity !== undefined && s.opacity !== null && Number(s.opacity) !== 1) out.push(`opacity:${Number(s.opacity)}`);
  if (s.glow > 0) out.push(`--el-glow:${Number(s.glow)}`);
  return out.join(';');
}

function labelRow(title, desc, ic, rightPad = 76) {
  return `<div class="row-txt" style="padding-right:${rightPad}px">
    <div class="row-title">${ic ? `<span class="row-ic">${icon(ic, 13)}</span>` : ''}${esc(title)}</div>
    ${desc ? `<div class="row-desc">${esc(desc)}</div>` : ''}
  </div>`;
}

function profileHTML(p) {
  const layout = p.layout || 'card';
  const name = p.fallbackName || 'RobloxPlayer';
  const initial = (name.trim().charAt(0) || 'R').toUpperCase();
  const avatar = p.showAvatar ? `<span class="pf-av"><b>${esc(initial)}</b>${Number(p.userId) > 0 ? `<img src="https://www.roblox.com/headshot-thumbnail/image?userId=${Number(p.userId)}&width=150&height=150&format=png" alt="" onerror="this.remove()">` : ''}</span>` : '';
  const dot = p.showStatus !== false ? `<span class="pf-dot"></span>` : '';
  if (layout === 'compact') {
    return `<div class="pf pf-compact">${avatar}<span class="pf-name">${esc(p.showDisplay !== false ? name : '@' + name.toLowerCase())}</span>${dot}</div>`;
  }
  const rows = [];
  if (p.showDisplay !== false) rows.push(`<div class="pf-name">${esc(name)}</div>`);
  if (p.showUsername !== false) rows.push(`<div class="pf-user">@${esc(name.toLowerCase().replace(/\s+/g, ''))}</div>`);
  if (p.showStatus !== false) rows.push(`<div class="pf-status">${dot}<span>${esc(p.statusText || 'Online')}</span></div>`);
  if (p.showId && Number(p.userId) > 0) rows.push(`<div class="pf-id">ID ${Number(p.userId)}</div>`);
  return `<div class="pf pf-${layout}">${avatar}<div class="pf-txt">${rows.join('')}</div>${p.showBadges !== false ? `<span class="pf-badge">ROBLOX</span>` : ''}</div>`;
}

function innerElement(el, pv) {
  const p = el.props || {};
  switch (el.type) {
    case 'section':
      return `<div class="sec">
        <span class="sec-ic">${icon(p.icon || 'layers', 15)}</span>
        <div class="sec-txt"><div class="sec-title">${esc(p.label)}</div>${p.subtitle ? `<div class="sec-sub">${esc(p.subtitle)}</div>` : ''}</div>
        <div class="sec-line"></div>
      </div>`;
    case 'divider':
      return `<div class="dv">${p.label ? `<span class="dv-label">${esc(p.label)}</span>` : ''}</div>`;
    case 'label':
      return `<div class="lab">${p.icon ? icon(p.icon, 15) : ''}<span>${esc(p.text)}</span></div>`;
    case 'paragraph':
      return `<div class="para"><div class="para-title">${esc(p.title)}</div><div class="para-text">${esc(p.text).replace(/\n/g, '<br>')}</div></div>`;
    case 'callout':
      return `<div class="callout ${toneClass(p.tone)}"><span class="co-ic">${icon(p.icon || 'info', 14)}</span><div class="co-txt"><div class="co-title">${esc(p.title)}</div><div class="co-text">${esc(p.text)}</div></div></div>`;
    case 'badge':
      return `<span class="badge ${toneClass(p.tone)}"><span class="badge-dot"></span>${esc(p.text)}</span>`;
    case 'image': {
      const url = browserAssetUrl(p.src);
      const media = url
        ? `<img src="${esc(url)}" alt="" style="object-fit:${p.fit === 'contain' ? 'contain' : 'cover'}" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'"><div class="img-ph" style="display:none">${icon('image', 22)}<span>Image failed to load in the designer — it works in-game via asset ID</span></div>`
        : `<div class="img-ph">${icon('image', 22)}<span>IMAGE  ·  set an asset ID in the inspector</span></div>`;
      return `<div class="img-box" style="height:${Number(p.height) || 120}px">${media}</div>${p.caption ? `<div class="img-cap">${esc(p.caption)}</div>` : ''}`;
    }
    case 'stat':
      return `<div class="stat ${toneClass(p.tone)}">
        <div class="stat-top"><span class="stat-label">${esc(p.label)}</span><span class="stat-trend">${esc(p.trend || '')}</span></div>
        <div class="stat-mid"><span class="stat-value">${esc(p.value)}</span><span class="stat-chip">${icon(p.icon || 'activity', 15)}</span></div>
        <div class="stat-bar"></div>
      </div>`;
    case 'profile':
      return profileHTML(p);
    case 'progress': {
      const max = Number(p.max) || 100;
      const val = pv ? previewVal(el) : (Number(p.value) || 0);
      const frac = clamp(val / Math.max(1e-6, max), 0, 1);
      return `<div class="prog">
        <div class="prog-top"><span class="prog-label">${p.icon ? icon(p.icon, 13) : ''}${esc(p.label)}</span><span class="prog-val">${fmtNum(val)}${esc(p.suffix || '')}</span></div>
        <div class="prog-track"><div class="prog-fill" style="width:${frac * 100}%"></div></div>
      </div>`;
    }
    case 'button':
      return `<button class="btn variant-${p.variant || 'accent'} ${p.desc ? 'has-desc' : ''}" type="button">
        <span class="btn-dot"></span>
        <span class="btn-txt"><span class="btn-label">${esc(p.label)}</span>${p.desc ? `<span class="btn-desc">${esc(p.desc)}</span>` : ''}</span>
      </button>`;
    case 'toggle': {
      const on = pv ? !!previewVal(el) : !!initialValue(el);
      return `<div class="row">${labelRow(p.label, p.desc, p.icon)}<div class="switch ${on ? 'on' : ''}"><span class="knob"></span></div></div>`;
    }
    case 'slider': {
      const min = Number(p.min) || 0;
      let max = Number(p.max) || 100;
      if (max <= min) max = min + 1;
      const decimals = Number(p.decimals) || 0;
      const val = pv ? previewVal(el) : initialValue(el);
      const frac = clamp((val - min) / (max - min), 0, 1);
      return `<div class="sl"><div class="sl-top"><span class="sl-label">${p.icon ? icon(p.icon, 13) : ''}${esc(p.label)}</span><span class="sl-val">${fmtNum(val, decimals)}${esc(p.suffix || '')}</span></div>
        <div class="sl-track"><div class="sl-fill" style="width:${frac * 100}%"></div><div class="sl-knob" style="left:${frac * 100}%"></div></div></div>`;
    }
    case 'dropdown': {
      const val = pv ? previewVal(el) : initialValue(el);
      const opts = Array.isArray(p.options) ? p.options : [];
      return `<div class="dd"><div class="dd-top"><span class="dd-label">${p.icon ? icon(p.icon, 13) : ''}${esc(p.label)}</span>
          <button class="dd-box" type="button"><span class="dd-value">${esc(val)}</span><span class="dd-chev">${icon('chevron', 14)}</span></button></div>
        ${pv ? `<div class="dd-menu">${opts.map((o) => `<button type="button" class="dd-option ${o === val ? 'sel' : ''}" data-value="${esc(o)}">${esc(o)}</button>`).join('')}</div>` : ''}
      </div>`;
    }
    case 'keybind': {
      const val = pv ? previewVal(el) : initialValue(el);
      return `<div class="kb"><span class="kb-label">${p.icon ? icon(p.icon, 13) : ''}${esc(p.label)}</span><button class="kb-chip" type="button">${esc(val)}</button></div>`;
    }
    case 'input': {
      const val = pv ? previewVal(el) : initialValue(el);
      return `<div class="inp"><span class="inp-label">${p.icon ? icon(p.icon, 13) : ''}${esc(p.label)}</span>
        ${pv ? `<div class="inp-box"><input class="pv-input" type="text" value="${esc(val)}" placeholder="${esc(p.placeholder || '')}" ${p.clearOnFocus ? 'data-clear="1"' : ''} spellcheck="false" autocomplete="off"></div>`
        : `<div class="inp-box" data-placeholder="${esc(p.placeholder || '')}"><span class="${val ? '' : 'ph'}">${esc(val || p.placeholder || '')}</span></div>`}
      </div>`;
    }
    case 'textarea': {
      const val = pv ? previewVal(el) : initialValue(el);
      const lines = Number(p.lines) || 3;
      return `<div class="ta"><span class="ta-label">${p.icon ? icon(p.icon, 13) : ''}${esc(p.label)}</span>
        ${pv ? `<textarea class="pv-input pv-textarea" style="height:${lines * 18 + 14}px" placeholder="${esc(p.placeholder || '')}" spellcheck="false">${esc(val)}</textarea>`
        : `<div class="ta-box" style="height:${lines * 18 + 14}px">${val ? esc(val).replace(/\n/g, '<br>') : `<span class="ph">${esc(p.placeholder || '')}</span>`}</div>`}
      </div>`;
    }
    case 'colorpicker': {
      const val = pv ? previewVal(el) : initialValue(el);
      return `<div class="cp"><span class="cp-label">${p.icon ? icon(p.icon, 13) : ''}${esc(p.label)}</span>
        ${pv ? `<label class="swatch" style="background:${esc(val)}"><input class="pv-color" type="color" value="${esc(val)}"></label>` : `<span class="swatch" style="background:${esc(val)}"></span>`}
      </div>`;
    }
    default:
      return `<div class="lab"><span>${esc(el.type)}</span></div>`;
  }
}

function elementHTML(el, pv, selected) {
  const s = el.style || {};
  const span = s.span === 'half' ? 'half' : 'full';
  const align = s.align || 'left';
  const cls = ['el', `el-${el.type}`, `span-${span}`, `align-${align}`];
  if (selected) cls.push('selected');
  if (pv) cls.push('pv');
  const vars = elementVars(el);
  const bindChip = !pv && el.bind ? `<span class="bind-chip">var · ${esc(el.bind)}</span>` : '';
  const tools = !pv ? `<span class="el-tools">
      <button class="el-tool" data-act="up" title="Move up">${icon('arrowUp', 12)}</button>
      <button class="el-tool" data-act="down" title="Move down">${icon('arrowDown', 12)}</button>
      <button class="el-tool" data-act="dup" title="Duplicate">${icon('copy', 12)}</button>
      <button class="el-tool danger" data-act="del" title="Delete">${icon('trash', 12)}</button>
    </span>` : '';
  const drag = !pv ? 'draggable="true"' : '';
  return `<div class="${cls.join(' ')}" data-id="${el.id}" data-type="${el.type}" ${drag} style="${vars}">
    ${bindChip}${tools}${innerElement(el, pv)}
  </div>`;
}

function themeVars(theme) {
  const f = theme.fontInfo;
  return [
    `--accent:${theme.accent}`, `--accent2:${theme.accent2}`, `--accent-ink:${theme.accentInk || '#fff'}`,
    `--bg:${theme.bg}`, `--panel:${theme.panel}`, `--surface:${theme.surface}`, `--el:${theme.element}`,
    `--el-hover:${theme.elementHover}`, `--stroke:${theme.stroke}`, `--text:${theme.text}`, `--muted:${theme.muted}`,
    `--danger:${theme.danger}`, `--success:${theme.success}`, `--warning:${theme.warning}`, `--radius:${theme.radius}px`,
    `--glow:${theme.glow}`, `--grad:${theme.angle}deg`, `--font:${f.css}`, `--fw:${f.weight}`, `--hw:${f.headingWeight}`,
  ].join(';');
}

function windowHTML(theme, pv) {
  const proj = state.project;
  const w = proj.window;
  const tab = pv ? previewTab() : activeTab();
  const selectedWindow = !pv && state.selectedId === 'window';
  const tabs = proj.tabs;

  const sideTabs = tabs.map((t) => {
    const active = t.id === tab?.id;
    const sel = !pv && state.selectedId === 'tab:' + t.id;
    return `<button class="side-tab ${active ? 'active' : ''} ${sel ? 'tab-selected' : ''}" data-tab="${t.id}" type="button">
      <span class="side-pill"></span><span class="side-ic">${icon(t.icon || 'box', 15)}</span><span class="side-name">${esc(t.name)}</span>
    </button>`;
  }).join('');

  const elements = tab ? tab.elements : [];
  const pageHTML = elements.length
    ? elements.map((el) => elementHTML(el, pv, !pv && state.selectedId === 'el:' + el.id)).join('')
    : `<div class="empty-page">
        <div class="empty-ic">${icon('layers', 26)}</div>
        <div class="empty-title">${pv ? 'This tab is empty' : 'Drop components here'}</div>
        <div class="empty-sub">${pv ? 'Add elements to this tab in the designer.' : 'Click a component on the left, or drag one into this tab. Half-width elements sit two per row.'}</div>
      </div>`;

  const searchHTML = w.showSearch === false ? '' : (pv
    ? `<div class="app-search"><span class="search-ic">${icon('search', 13)}</span><input class="pv-search" type="text" placeholder="Search elements..." spellcheck="false" autocomplete="off"></div>`
    : `<div class="app-search"><span class="search-ic">${icon('search', 13)}</span><span class="search-ph">Search elements...</span></div>`);

  const profileHTMLTop = w.showProfile === false ? '' : `<div class="win-profile">
      <span class="wp-av">V</span>
      <span class="wp-txt"><b>VantaDev</b><i>@local_player</i></span>
    </div>`;

  const minHTML = w.showMinimize === false ? '' : `<button class="win-btn app-min" type="button" title="Minimize"><span class="min-bar"></span></button>`;
  const closeHTML = w.showClose === false ? '' : `<button class="win-btn app-close" type="button" title="Close"><span class="x-bar a"></span><span class="x-bar b"></span></button>`;
  const bgUrl = browserAssetUrl(w.background);

  return `<div class="app-window ${pv ? 'is-preview' : ''} ${selectedWindow ? 'sel-window' : ''}" id="app-window"
      style="width:${Number(w.width) || 780}px;height:${Number(w.height) || 530}px;${themeVars(theme)};--w-glow:${Number(w.glow) ?? 0.75};--grad:${Number(w.gradientAngle) || theme.angle}deg;--sidew:${Number(w.sidebarWidth) || 178}px">
    <div class="app-glow" aria-hidden="true"></div>
    <div class="app-shadow" aria-hidden="true"></div>
    <div class="app-shell" data-node="window">
      ${bgUrl ? `<div class="app-bgimg" style="background-image:url('${esc(bgUrl)}')"></div>` : ''}
      <header class="app-top">
        ${w.showAccent !== false ? '<div class="app-accentline"></div>' : ''}
        <div class="app-titles">
          <div class="app-title">${esc(w.title)}</div>
          <div class="app-sub">${esc(w.subtitle)}</div>
        </div>
        <div class="app-top-right">
          ${searchHTML}${profileHTMLTop}${minHTML}${closeHTML}
        </div>
      </header>
      <div class="app-body">
        <nav class="app-side">
          <div class="side-label">NAVIGATION</div>
          <div class="side-tabs">${sideTabs}</div>
          ${w.showFooter !== false ? `<div class="side-foot">${esc(w.footer)}</div>` : ''}
        </nav>
        <main class="app-content">
          <div class="page" data-tab="${tab ? tab.id : ''}">${pageHTML}</div>
        </main>
      </div>
    </div>
  </div>`;
}

function hudHTML() {
  const vars = state.project.variables;
  if (!vars.length) return `<div class="pv-hud"><span class="pv-hud-label">PREVIEW</span><span class="pv-hud-note">Add variables to bind controls. Click buttons, drag sliders, flip switches — this is the live behavior.</span></div>`;
  return `<div class="pv-hud"><span class="pv-hud-label">LIVE VARIABLES</span>${vars.map((v) => {
    const val = state.ui.liveVars && v.name in state.ui.liveVars ? state.ui.liveVars[v.name] : v.default;
    const sw = v.type === 'color' ? `<span class="pv-var-sw" style="background:${esc(String(val))}"></span>` : '';
    return `<span class="pv-var" data-var="${esc(v.name)}">${sw}<span class="pv-var-name">${esc(v.name)}</span><span class="pv-var-val">${esc(fmtVar(v, val))}</span></span>`;
  }).join('')}</div>`;
}

export function renderCanvas() {
  const plane = document.getElementById('stage-plane');
  if (!plane) return;
  root = plane;
  const theme = resolvedTheme();
  const pv = state.ui.preview;
  const zoom = Number(state.ui.zoom) || 1;
  const wrap = document.getElementById('stage-wrap');
  if (wrap) wrap.style.setProperty('--zoom', zoom);
  plane.innerHTML = windowHTML(theme, pv) + `<button class="reopen-btn" type="button">${icon('monitor', 14)} Reopen window</button>` + (pv ? hudHTML() : '');
}

// ---------------------------------------------------------------------------
// preview mode
// ---------------------------------------------------------------------------

export function enterPreview() {
  const vals = {};
  state.ui.liveVars = {};
  for (const t of state.project.tabs) for (const el of t.elements) vals[el.id] = initialValue(el);
  for (const v of state.project.variables) state.ui.liveVars[v.name] = v.default;
  state.ui.previewVals = vals;
  state.ui.previewTabId = state.activeTabId;
  state.ui.listeningEl = null;
  state.ui.preview = true;
  renderCanvas();
  requestAnimationFrame(() => playPreviewAnims(true));
}

export function exitPreview() {
  state.ui.preview = false;
  state.ui.listeningEl = null;
  lastHover = null;
  renderCanvas();
}

export function playPreviewAnims(includeWindow) {
  if (!state.ui.preview) return;
  const win = document.getElementById('app-window');
  if (!win) return;
  if (includeWindow) playTrigger(win, state.project.window, 'open');
  const tab = previewTab();
  if (!tab) return;
  const page = win.querySelector('.page');
  playTrigger(page, tab, 'open');
  for (const el of tab.elements) {
    const dom = win.querySelector(`.el[data-id="${CSS.escape(el.id)}"]`);
    if (!dom) continue;
    playTrigger(dom, el, 'open');
    playTrigger(dom, el, 'loop');
  }
}

// ---------------------------------------------------------------------------
// events
// ---------------------------------------------------------------------------

function onClick(e) {
  if (!root) return;
  const pv = state.ui.preview;

  if (pv && e.target.closest('.reopen-btn')) {
    const win = document.getElementById('app-window');
    if (win) { win.classList.remove('win-away'); slotSound('open'); playTrigger(win, state.project.window, 'open'); }
    return;
  }
  const win = e.target.closest('#app-window');
  if (!win) return;

  const tabBtn = e.target.closest('.side-tab');
  if (tabBtn) {
    const id = tabBtn.dataset.tab;
    if (pv) {
      state.ui.previewTabId = id;
      state.ui.listeningEl = null;
      renderCanvas();
      requestAnimationFrame(() => playPreviewAnims(false));
      slotSound('click');
    } else {
      setActiveTab(id);
      select('tab:' + id);
    }
    return;
  }

  if (pv) {
    handlePreviewClick(e, win);
    return;
  }

  // edit mode: element tool buttons
  const tool = e.target.closest('.el-tool');
  if (tool) {
    e.stopPropagation();
    const dom = tool.closest('.el');
    const id = dom.dataset.id;
    const act = tool.dataset.act;
    if (act === 'up') moveElement(id, -1);
    else if (act === 'down') moveElement(id, 1);
    else if (act === 'dup') duplicateElement(id);
    else if (act === 'del') deleteElement(id);
    return;
  }

  const elDom = e.target.closest('.el');
  if (elDom) {
    select('el:' + elDom.dataset.id);
    return;
  }
  select('window');
}

function handlePreviewClick(e, win) {
  if (e.target.closest('.app-close')) {
    win.classList.add('win-away');
    slotSound('close');
    return;
  }
  if (e.target.closest('.app-min')) {
    win.classList.toggle('minimized');
    slotSound('click');
    return;
  }

  const opt = e.target.closest('.dd-option');
  if (opt) {
    const dom = opt.closest('.el-dropdown');
    const hit = dom && findElement(dom.dataset.id);
    if (!hit) return;
    const val = opt.dataset.value;
    state.ui.previewVals[hit.el.id] = val;
    dom.querySelector('.dd-value').textContent = val;
    dom.querySelectorAll('.dd-option').forEach((o) => o.classList.toggle('sel', o === opt));
    dom.classList.remove('open');
    setPreviewValue(hit.el, val);
    slotSound('click');
    playTrigger(dom, hit.el, 'click');
    toast(`${hit.el.id} → ${hit.el.bind || 'value'} = ${val}`, { duration: 1600 });
    return;
  }
  const ddBox = e.target.closest('.dd-box');
  if (ddBox) {
    const dom = ddBox.closest('.el-dropdown');
    document.querySelectorAll('.el-dropdown.open').forEach((d) => { if (d !== dom) d.classList.remove('open'); });
    dom.classList.toggle('open');
    slotSound('click');
    return;
  }

  const kbChip = e.target.closest('.kb-chip');
  if (kbChip) {
    const dom = kbChip.closest('.el');
    state.ui.listeningEl = dom.dataset.id;
    kbChip.classList.add('listening');
    kbChip.textContent = 'Press a key…';
    slotSound('click');
    return;
  }

  const btn = e.target.closest('.el-button');
  if (btn) {
    const dom = btn.closest('.el');
    const hit = findElement(dom.dataset.id);
    if (!hit) return;
    slotSound('click');
    playTrigger(dom, hit.el, 'click');
    btn.classList.remove('btn-flash');
    void btn.offsetWidth;
    btn.classList.add('btn-flash');
    toast(`Event fired · ${hit.el.id} → Click "${hit.el.props.label || ''}"`, { duration: 1900 });
    return;
  }

  const tog = e.target.closest('.el-toggle');
  if (tog) {
    const dom = tog.closest('.el');
    const hit = findElement(dom.dataset.id);
    if (!hit) return;
    const next = !previewVal(hit.el);
    state.ui.previewVals[hit.el.id] = next;
    dom.querySelector('.switch')?.classList.toggle('on', next);
    setPreviewValue(hit.el, next);
    slotSound(next ? 'toggleOn' : 'toggleOff');
    playTrigger(dom, hit.el, 'click');
    if (hit.el.bind) toast(`${hit.el.bind} → ${next}`, { duration: 1400 });
    return;
  }

  if (e.target.closest('.el-colorpicker')) {
    slotSound('click');
  }
}

function updateSliderFromEvent(ev) {
  if (!sliderDrag) return;
  const { dom, el, track } = sliderDrag;
  const p = el.props;
  const min = Number(p.min) || 0;
  let max = Number(p.max) || 100;
  if (max <= min) max = min + 1;
  const step = Number(p.step) || 1;
  const decimals = Number(p.decimals) || 0;
  const rect = track.getBoundingClientRect();
  const frac = clamp((ev.clientX - rect.left) / Math.max(1, rect.width), 0, 1);
  let v = min + (max - min) * frac;
  if (step > 0) v = min + Math.round((v - min) / step) * step;
  v = clamp(v, Math.min(min, max), Math.max(min, max));
  const mult = 10 ** decimals;
  v = Math.round(v * mult) / mult;
  state.ui.previewVals[el.id] = v;
  dom.querySelector('.sl-fill').style.width = `${frac * 100}%`;
  dom.querySelector('.sl-knob').style.left = `${frac * 100}%`;
  dom.querySelector('.sl-val').textContent = `${fmtNum(v, decimals)}${p.suffix || ''}`;
  setPreviewValue(el, v);
}

function onPointerDown(e) {
  if (!state.ui.preview || !root) return;
  const track = e.target.closest('.sl-track');
  if (!track) return;
  const dom = track.closest('.el');
  const hit = findElement(dom.dataset.id);
  if (!hit) return;
  e.preventDefault();
  sliderDrag = { dom, el: hit.el, track };
  slotSound('click');
  updateSliderFromEvent(e);
  playTrigger(dom, hit.el, 'click');
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp, { once: true });
}
function onPointerMove(e) {
  if (sliderDrag) updateSliderFromEvent(e);
}
function onPointerUp() {
  if (sliderDrag) {
    const { el } = sliderDrag;
    if (el.bind) toast(`${el.bind} → ${state.ui.previewVals[el.id]}`, { duration: 1400 });
  }
  sliderDrag = null;
  window.removeEventListener('pointermove', onPointerMove);
}

function filterPage(q) {
  const query = q.toLowerCase().trim();
  document.querySelectorAll('#app-window .page .el').forEach((dom) => {
    dom.classList.toggle('filtered-out', query !== '' && !dom.textContent.toLowerCase().includes(query));
  });
}

function onInput(e) {
  if (!state.ui.preview) return;
  const t = e.target;
  if (t.classList.contains('pv-search')) { filterPage(t.value); return; }
  if (!t.classList.contains('pv-input') && !t.classList.contains('pv-color')) return;
  const dom = t.closest('.el');
  if (!dom) return;
  const hit = findElement(dom.dataset.id);
  if (!hit) return;
  if (t.classList.contains('pv-color')) {
    const sw = t.closest('.swatch');
    if (sw) sw.style.background = t.value;
  }
  state.ui.previewVals[hit.el.id] = t.value;
  setPreviewValue(hit.el, t.value);
}

function onKeyDown(e) {
  if (!state.ui.preview || !state.ui.listeningEl) return;
  const dom = root.querySelector(`.el[data-id="${CSS.escape(state.ui.listeningEl)}"]`);
  if (!dom) { state.ui.listeningEl = null; return; }
  e.preventDefault();
  e.stopPropagation();
  const hit = findElement(dom.dataset.id);
  const chip = dom.querySelector('.kb-chip');
  const id = state.ui.listeningEl;
  state.ui.listeningEl = null;
  chip.classList.remove('listening');
  if (!hit) return;
  if (e.key === 'Escape' || e.key === 'Backspace') { chip.textContent = previewVal(hit.el); return; }
  let key;
  if (e.key === ' ') key = 'Space';
  else if (e.key.length === 1) key = e.key.toUpperCase();
  else key = e.key;
  state.ui.previewVals[hit.el.id] = key;
  chip.textContent = key;
  setPreviewValue(hit.el, key);
  slotSound('click');
  if (hit.el.bind) toast(`${hit.el.bind} → ${key}`, { duration: 1400 });
}

function onMouseOver(e) {
  if (!state.ui.preview) return;
  const dom = e.target.closest('.el');
  if (!dom) return;
  const from = e.relatedTarget && e.relatedTarget.closest ? e.relatedTarget.closest('.el') : null;
  if (from === dom) return;
  lastHover = dom;
  const hit = findElement(dom.dataset.id);
  if (!hit) return;
  if (['button', 'toggle', 'dropdown', 'slider', 'keybind', 'input', 'colorpicker', 'textarea'].includes(hit.el.type)) slotSound('hover');
  for (const a of hit.el.anims || []) if ((a.trigger || 'open') === 'hover') playDOMAnim(dom, a);
}
function onMouseOut(e) {
  if (!state.ui.preview) return;
  const dom = e.target.closest('.el');
  if (!dom) return;
  const to = e.relatedTarget && e.relatedTarget.closest ? e.relatedTarget.closest('.el') : null;
  if (to === dom) return;
  if (lastHover === dom) lastHover = null;
  const hit = findElement(dom.dataset.id);
  if (!hit) return;
  for (const a of hit.el.anims || []) if ((a.trigger || 'open') === 'hover') playDOMAnim(dom, a, { reverse: true });
}

// ---------------------------------------------------------------------------
// drag & drop (edit mode)
// ---------------------------------------------------------------------------

function clearDropUi() {
  root?.querySelectorAll('.drop-before, .drop-after, .drop-end, .drag-src').forEach((d) => d.classList.remove('drop-before', 'drop-after', 'drop-end', 'drag-src'));
  root?.querySelectorAll('.drop-end').forEach((d) => d.classList.remove('drop-end'));
  const page = root?.querySelector('.page');
  if (page) page.classList.remove('drop-end');
}

function onDragStart(e) {
  if (state.ui.preview) return;
  const dom = e.target.closest('.el');
  if (!dom || e.target.closest('.el-tool')) { e.preventDefault(); return; }
  state.ui.dragging = { kind: 'move', id: dom.dataset.id };
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', dom.dataset.id);
  dom.classList.add('drag-src');
}

function onDragOver(e) {
  const drag = state.ui.dragging;
  if (!drag || state.ui.preview) return;
  const win = e.target.closest('#app-window');
  if (!win) return;
  const target = e.target.closest('.el');
  clearDropUi();
  if (target) {
    if (drag.kind === 'move' && target.dataset.id === drag.id) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = drag.kind === 'move' ? 'move' : 'copy';
    const rect = target.getBoundingClientRect();
    const after = e.clientY > rect.top + rect.height / 2;
    target.classList.add(after ? 'drop-after' : 'drop-before');
    state.ui.dropTarget = { id: target.dataset.id, after };
  } else if (e.target.closest('.page') || e.target.closest('.app-content')) {
    e.preventDefault();
    e.dataTransfer.dropEffect = drag.kind === 'move' ? 'move' : 'copy';
    win.querySelector('.page')?.classList.add('drop-end');
    state.ui.dropTarget = { page: true };
  }
}

function onDragLeave(e) {
  if (!state.ui.dragging) return;
  if (!e.relatedTarget || !root.contains(e.relatedTarget)) {
    clearDropUi();
    state.ui.dropTarget = null;
  }
}

function onDrop(e) {
  const drag = state.ui.dragging;
  if (!drag || state.ui.preview) return;
  e.preventDefault();
  const win = e.target.closest('#app-window');
  let target = null;
  const elDom = e.target.closest('.el');
  if (elDom) {
    const rect = elDom.getBoundingClientRect();
    target = { id: elDom.dataset.id, after: e.clientY > rect.top + rect.height / 2 };
  } else if (win || e.target.closest('.page')) {
    target = { page: true };
  }
  clearDropUi();
  state.ui.dragging = null;
  state.ui.dropTarget = null;
  if (!target) return;

  const tab = activeTab();
  if (!tab) return;
  const targetIndex = target.page ? tab.elements.length : Math.max(0, tab.elements.findIndex((x) => x.id === target.id));
  if (drag.kind === 'move') {
    if (target.id === drag.id) return;
    const from = tab.elements.findIndex((x) => x.id === drag.id);
    if (from < 0) return;
    let to = target.page ? tab.elements.length : targetIndex + (target.after ? 1 : 0);
    reorderElement(drag.id, to);
  } else if (drag.kind === 'new') {
    let index = target.page ? tab.elements.length : targetIndex + (target.after ? 1 : 0);
    index = clamp(index, 0, tab.elements.length);
    insertElementAt(makeElement(drag.type), index);
  }
}

function onDragEnd() {
  clearDropUi();
  state.ui.dragging = null;
  state.ui.dropTarget = null;
}

export function initCanvasEvents() {
  const host = document.getElementById('viewport');
  if (!host) return;
  host.addEventListener('click', onClick);
  host.addEventListener('pointerdown', onPointerDown);
  host.addEventListener('input', onInput);
  host.addEventListener('change', onInput);
  window.addEventListener('keydown', onKeyDown, true);
  host.addEventListener('mouseover', onMouseOver);
  host.addEventListener('mouseout', onMouseOut);
  host.addEventListener('dragstart', onDragStart);
  host.addEventListener('dragover', onDragOver);
  host.addEventListener('dragleave', onDragLeave);
  host.addEventListener('drop', onDrop);
  host.addEventListener('dragend', onDragEnd);
}

export function elementDom(id) {
  return document.querySelector(`#app-window .el[data-id="${CSS.escape(id)}"]`);
}

export function targetDomFor(node, kind) {
  if (kind === 'window') return document.getElementById('app-window');
  if (kind === 'tab') return document.querySelector('#app-window .page');
  if (kind === 'el') return elementDom(node.id);
  return null;
}

export { stopAnims };
