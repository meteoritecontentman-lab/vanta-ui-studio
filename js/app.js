// js/app.js — studio shell: palette, structure, tabs, zoom/pan, menus, context menu, modals, shortcuts.

import {
  state, initState, subscribe, commit, undo, redo, select, setActiveTab, activeTab, findElement,
  addElement, addTab, projectData, replaceProject, sampleProject, emptyProject,
  deleteSelected, duplicateSelected, copySelected, pasteClipboard, selectAllInTab, deselect, moveSelection,
  clearActiveTab, setSelectionSpan, moveSelectionToTab, isMultiSelected, selectedElements, selectedNode,
} from './state.js';
import { COMPONENTS, COMPONENT_LIST, GROUPS, elementLabel } from './components.js';
import { THEME_PRESETS } from './presets.js';
import { TOOL_DEFS } from './agent-schema.js';
import { icon } from './icons.js';
import { renderCanvas, initCanvasEvents, enterPreview, exitPreview } from './canvas.js';
import { renderInspector, initInspector } from './inspector.js';
import { renderTimeline, initTimeline } from './timeline.js';
import { initMenubar, renderMenubar, closeMenus } from './menubar.js';
import { startTour, TOUR_SEEN_KEY } from './tour.js';
import { initAgent, toggleAgentPanel, isAgentOpen, agentStatus } from './agent.js';
import { makeZip, downloadBlob } from './zip.js';
import {
  exportBundle, bundleSummary, generateSpecLua, generateMainLua, generateStandaloneLua, generateReadme, generateHostingPage,
} from './luagen.js';
import { RUNTIME_LUA } from './runtime-lua.js';
import { toast } from './toast.js';

const $ = (id) => document.getElementById(id);
const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const MIN_ZOOM = 0.3;
const MAX_ZOOM = 2.5;

let ctxEl = null;

function isTypingTarget(t) {
  return !!(t && t.closest && t.closest('input, textarea, select, [contenteditable="true"]'));
}

// ---------------------------------------------------------------------------
// palette
// ---------------------------------------------------------------------------

function renderPalette() {
  const host = $('palette');
  const filters = $('pal-filters');
  if (!host) return;
  const grp = state.ui.paletteGroup || 'all';
  if (filters) {
    filters.innerHTML = [['all', 'All'], ...GROUPS.map((g) => [g, g])].map(([id, label]) => {
      const count = id === 'all' ? COMPONENT_LIST.length : COMPONENT_LIST.filter((c) => c.group === id).length;
      return `<button class="pal-filter ${grp === id ? 'on' : ''}" type="button" data-pal-group="${id}">${label} <span style="opacity:.55">${count}</span></button>`;
    }).join('');
  }
  const q = (state.ui.paletteSearch || '').trim().toLowerCase();
  const list = COMPONENT_LIST.filter((c) => (grp === 'all' || c.group === grp) && (!q || c.name.toLowerCase().includes(q) || c.type.includes(q) || c.hint.toLowerCase().includes(q) || (c.schema || []).some((f) => String(f.label).toLowerCase().includes(q))));
  if (!list.length) {
    host.innerHTML = `<div style="padding:18px 6px;color:var(--s-dim);font-size:12px;line-height:1.6">No component matches “${esc(q)}”.<br>Try “slider”, “profile”, “chart”…</div>`;
    return;
  }
  host.innerHTML = GROUPS.map((g) => {
    const items = list.filter((c) => c.group === g);
    if (!items.length) return '';
    return `<div class="pal-group"><div class="pal-title">${esc(g)} <span style="opacity:.6;letter-spacing:0">· ${items.length}</span></div>${items.map((c) => `
      <button class="pal-item" type="button" draggable="true" data-add="${c.type}" title="${esc(c.hint)} — click to add, or drag onto the canvas">
        <span class="pal-ic">${icon(c.icon, 14)}</span><span class="pal-name">${esc(c.name)}</span><span class="pal-plus">${icon('plus', 13)}</span>
      </button>`).join('')}</div>`;
  }).join('') + `<button class="pal-browse" type="button" data-pal-browse>${icon('grid', 13)} Browse all ${COMPONENT_LIST.length} components</button>`;
}

function initPalette() {
  const host = $('palette');
  const search = $('palette-search');
  search.placeholder = `Search ${COMPONENT_LIST.length} components...`;
  search.addEventListener('input', () => { state.ui.paletteSearch = search.value; renderPalette(); });
  $('pal-filters').addEventListener('click', (e) => {
    const chip = e.target.closest('[data-pal-group]');
    if (!chip) return;
    state.ui.paletteGroup = chip.dataset.palGroup;
    renderPalette();
  });
  host.addEventListener('click', (e) => {
    if (e.target.closest('[data-pal-browse]')) { openComponentsModal(); return; }
    const btn = e.target.closest('[data-add]');
    if (!btn) return;
    if (state.ui.preview) { togglePreview(); }
    addElement(btn.dataset.add);
    toast(`Added ${COMPONENTS[btn.dataset.add].name}`, { duration: 1300 });
  });
  host.addEventListener('dragstart', (e) => {
    const btn = e.target.closest('[data-add]');
    if (!btn) return;
    state.ui.dragging = { kind: 'new', type: btn.dataset.add };
    e.dataTransfer.effectAllowed = 'copy';
    e.dataTransfer.setData('text/plain', btn.dataset.add);
  });
  host.addEventListener('dragend', () => { state.ui.dragging = null; });
}

// ---------------------------------------------------------------------------
// structure tree + tab chips
// ---------------------------------------------------------------------------

function renderStructure() {
  const host = $('structure');
  if (!host) return;
  const p = state.project;
  const selId = state.selectedId;
  const multi = state.ui.multi || [];
  const rows = [];
  rows.push(`<div class="tree-row ${selId === 'window' ? 'sel' : ''}" data-tree="window">${icon('monitor', 13)}<span class="tr-name">Window</span><span class="tr-meta">${p.window.width}×${p.window.height}</span></div>`);
  let count = 0;
  for (const tab of p.tabs) {
    rows.push(`<div class="tree-row depth-1 ${tab.id === state.activeTabId ? 'active-tab' : ''} ${selId === 'tab:' + tab.id ? 'sel' : ''}" data-tree="tab" data-id="${tab.id}">${icon(tab.icon || 'box', 13)}<span class="tr-name">${esc(tab.name)}</span><span class="tr-meta">${tab.elements.length}</span></div>`);
    for (const el of tab.elements) {
      count++;
      const meta = COMPONENTS[el.type] || { icon: 'box' };
      const inMulti = multi.length > 1 && multi.includes(el.id);
      rows.push(`<div class="tree-row depth-2 ${selId === 'el:' + el.id || inMulti ? 'sel' : ''}" data-tree="el" data-id="${el.id}" data-tab="${tab.id}">${icon(meta.icon, 12)}<span class="tr-name">${esc(elementLabel(el))}</span>${inMulti ? `<span class="tr-meta" title="in selection">◆</span>` : el.anims?.length ? `<span class="tr-meta" title="animations">${'◆'.repeat(Math.min(3, el.anims.length))}</span>` : ''}</div>`);
    }
  }
  host.innerHTML = rows.join('');
  const c = $('structure-count');
  if (c) c.textContent = `${p.tabs.length} tab${p.tabs.length === 1 ? '' : 's'} · ${count} el`;
}

function initStructure() {
  $('structure').addEventListener('click', (e) => {
    const row = e.target.closest('[data-tree]');
    if (!row) return;
    if (state.ui.preview) togglePreview();
    const kind = row.dataset.tree;
    if (kind === 'window') select('window');
    else if (kind === 'tab') { setActiveTab(row.dataset.id); select('tab:' + row.dataset.id); }
    else if (kind === 'el') {
      const tabId = row.dataset.tab;
      if (tabId && tabId !== state.activeTabId) setActiveTab(tabId);
      if (e.shiftKey) {
        const id = row.dataset.id;
        import('./state.js').then((m) => m.toggleInSelection(id));
      } else select('el:' + row.dataset.id);
    }
  });
}

function renderTabs() {
  const host = $('tab-chips');
  if (!host) return;
  const activeId = state.ui.preview ? state.ui.previewTabId : state.activeTabId;
  host.innerHTML = state.project.tabs.map((t) => `<button class="tab-chip ${t.id === activeId ? 'active' : ''}" type="button" data-tab-edit="${t.id}">${icon(t.icon || 'box', 13)}${esc(t.name)}</button>`).join('');
}

function initTabs() {
  $('tab-chips').addEventListener('click', (e) => {
    const chip = e.target.closest('[data-tab-edit]');
    if (!chip) return;
    const id = chip.dataset.tabEdit;
    if (state.ui.preview) togglePreview(false);
    setActiveTab(id);
    select('tab:' + id);
  });
  $('tab-add').addEventListener('click', () => {
    if (state.ui.preview) togglePreview(false);
    addTab();
    toast('Tab added — rename it in the inspector', { duration: 1600 });
  });
}

// ---------------------------------------------------------------------------
// canvas toolbar: zoom, fit, pan, preview
// ---------------------------------------------------------------------------

function setZoom(z) {
  state.ui.zoom = clamp(Math.round(z * 100) / 100, MIN_ZOOM, MAX_ZOOM);
  const wrap = $('stage-wrap');
  if (wrap) wrap.style.setProperty('--zoom', state.ui.zoom);
  const val = $('zoom-val');
  if (val) val.textContent = Math.round(state.ui.zoom * 100) + '%';
  const cw = $('canvas-wrap');
  if (cw) cw.style.setProperty('--tick', `${(28 * state.ui.zoom).toFixed(1)}px`);
  updateStatusbar();
}

function updateStatusbar() {
  const stateEl = $('sb-state'), dot = $('sb-dot'), sel = $('sb-sel'), cnt = $('sb-count'), zp = $('sb-zoom');
  if (!stateEl) return;
  const dirty = state.history.undo.length > 0;
  stateEl.textContent = dirty ? 'edited' : 'saved';
  if (dot) dot.classList.toggle('dirty', dirty);
  if (sel) {
    const s = selectedNode();
    if (s.kind === 'window') sel.textContent = 'window';
    else if (s.kind === 'tab') sel.textContent = `tab · ${s.tab.name}`;
    else {
      const n = (state.ui.multi || []).length;
      sel.textContent = n > 1 ? `${n} elements selected` : `${s.el.type} · ${s.el.id}`;
    }
  }
  if (cnt) {
    const tabs = state.project.tabs.length;
    const els = state.project.tabs.reduce((n, t) => n + t.elements.length, 0);
    cnt.textContent = `${tabs} page${tabs === 1 ? '' : 's'} · ${els} element${els === 1 ? '' : 's'} · ${COMPONENT_LIST.length} components`;
  }
  if (zp) zp.textContent = `${Math.round((state.ui.zoom || 1) * 100)}%`;
}

function zoomBy(factor, clientX, clientY) {
  const vp = $('viewport'), plane = $('stage-plane');
  const oldZ = state.ui.zoom || 1;
  const newZ = clamp(oldZ * factor, MIN_ZOOM, MAX_ZOOM);
  if (Math.abs(newZ - oldZ) < 1e-4) return;
  if (clientX === undefined || !vp || !plane) { setZoom(newZ); return; }
  const rect = plane.getBoundingClientRect();
  const px = (clientX - rect.left) / oldZ;
  const py = (clientY - rect.top) / oldZ;
  setZoom(newZ);
  const rect2 = plane.getBoundingClientRect();
  vp.scrollLeft += (rect2.left + px * newZ) - clientX;
  vp.scrollTop += (rect2.top + py * newZ) - clientY;
}

function fitZoom() {
  const vp = $('viewport');
  if (!vp) return;
  const w = Number(state.project.window.width) || 780;
  const h = Number(state.project.window.height) || 530;
  const availW = vp.clientWidth - 120;
  const availH = vp.clientHeight - (state.ui.preview ? 170 : 96);
  setZoom(clamp(Math.min(availW / w, availH / h), 0.45, 1.05));
}

function setPreviewUi(on) {
  const btn = $('mode-btn');
  if (!btn) return;
  btn.classList.toggle('active', on);
  btn.innerHTML = on ? `${icon('x', 13)} Exit preview` : `${icon('play', 13)} Preview`;
  document.body.classList.toggle('preview-on', on);
}

function togglePreview(force) {
  const next = force === undefined ? !state.ui.preview : !!force;
  if (next === state.ui.preview) return;
  if (next) {
    setPreviewUi(true);
    enterPreview();
    requestAnimationFrame(() => fitZoom());
    toast('Preview mode — click controls, switch tabs, watch animations play', { duration: 2600 });
  } else {
    setPreviewUi(false);
    exitPreview();
    fitZoom();
  }
  renderMenubar();
}

function initCanvasToolbar() {
  $('zoom-out').addEventListener('click', () => zoomBy(1 / 1.15));
  $('zoom-in').addEventListener('click', () => zoomBy(1.15));
  $('zoom-fit').addEventListener('click', fitZoom);
  $('mode-btn').addEventListener('click', () => togglePreview());
  const vp = $('viewport');
  const syncRulers = () => {
    const cw = $('canvas-wrap');
    if (!cw) return;
    cw.style.setProperty('--rx', `${Math.round(vp.scrollLeft)}px`);
    cw.style.setProperty('--ry', `${Math.round(vp.scrollTop)}px`);
  };
  vp.addEventListener('scroll', syncRulers, { passive: true });

  // scroll wheel = zoom toward the cursor (trackpad pinch sends ctrl+wheel too)
  vp.addEventListener('wheel', (e) => {
    if (modalOpen()) return;
    e.preventDefault();
    const intensity = e.ctrlKey ? 0.01 : 0.0016;
    const factor = Math.exp(-clamp(e.deltaY, -400, 400) * intensity);
    zoomBy(factor, e.clientX, e.clientY);
  }, { passive: false });

  // hold Space (or middle mouse) and drag to pan
  let spaceDown = false;
  window.addEventListener('keydown', (e) => {
    if (e.code !== 'Space' || isTypingTarget(e.target) || modalOpen()) return;
    if (!spaceDown) {
      spaceDown = true;
      vp.classList.add('pan-ready');
      if (!e.repeat) e.preventDefault();
    }
  });
  const releaseSpace = () => { if (!spaceDown) return; spaceDown = false; vp.classList.remove('pan-ready', 'panning'); };
  window.addEventListener('keyup', (e) => { if (e.code === 'Space') releaseSpace(); });
  window.addEventListener('blur', releaseSpace);

  vp.addEventListener('pointerdown', (e) => {
    const middle = e.button === 1;
    const withSpace = spaceDown && e.button === 0;
    if (!middle && !withSpace) return;
    e.preventDefault();
    const start = { x: e.clientX, y: e.clientY, sl: vp.scrollLeft, st: vp.scrollTop };
    vp.classList.add('panning');
    const move = (ev) => {
      vp.scrollLeft = start.sl - (ev.clientX - start.x);
      vp.scrollTop = start.st - (ev.clientY - start.y);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      vp.classList.remove('panning');
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up, { once: true });
  });

  let t = 0;
  window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(() => { if (!state.ui.preview) fitZoom(); }, 180); });
}

function applyRails() {
  document.body.classList.toggle('hide-left', !!state.ui.leftCollapsed);
  document.body.classList.toggle('hide-right', !!state.ui.rightCollapsed);
}

// ---------------------------------------------------------------------------
// top bar helpers
// ---------------------------------------------------------------------------

function updateHistoryButtons() {
  const u = $('btn-undo'), r = $('btn-redo');
  if (u) u.disabled = state.history.undo.length === 0;
  if (r) r.disabled = state.history.redo.length === 0;
  const dirty = $('proj-dirty');
  if (dirty) dirty.textContent = `${state.history.undo.length ? 'edited' : 'saved'} · autosave`;
  updateStatusbar();
}

function slugOf() {
  const m = state.project.meta;
  return ((m.repoName || m.name || 'vanta-ui').toLowerCase().replace(/[^a-z0-9-_]+/g, '-').replace(/^-+|-+$/g, '')) || 'vanta-ui';
}

function downloadProjectJson() {
  const payload = { format: 'vanta-studio-project', version: 1, exportedAt: new Date().toISOString(), project: projectData() };
  downloadBlob(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }), `${slugOf()}.json`);
  toast('Project JSON downloaded — re-import it any time', { tone: 'good' });
}

function importProjectJsonFile(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(String(reader.result));
      const proj = data.project || data;
      if (!proj.tabs || !Array.isArray(proj.tabs)) throw new Error('missing tabs array');
      if (state.ui.preview) togglePreview(false);
      replaceProject(proj, 'Import project');
      fitZoom();
      toast(`Imported ${proj.meta?.name || 'project'}`, { tone: 'good' });
    } catch (err) {
      toast('Could not read that file: ' + err.message, { tone: 'bad', duration: 3600 });
    }
  };
  reader.readAsText(file);
}

function bindOptional(id, event, fn) {
  const el = $(id);
  if (el) el.addEventListener(event, fn);
}

function initTopbar() {
  bindOptional('btn-undo', 'click', () => { if (state.ui.preview) togglePreview(false); undo(); });
  bindOptional('btn-redo', 'click', () => { if (state.ui.preview) togglePreview(false); redo(); });
  bindOptional('btn-import', 'click', () => $('file-json')?.click());
  bindOptional('file-json', 'change', (e) => {
    const f = e.target.files[0];
    if (f) importProjectJsonFile(f);
    e.target.value = '';
  });
  bindOptional('btn-json', 'click', downloadProjectJson);
  bindOptional('btn-code', 'click', () => openCodeModal());
  bindOptional('btn-export', 'click', openExportModal);
  bindOptional('btn-docs', 'click', openDocsModal);
  bindOptional('btn-tour', 'click', () => { closeModal(); closeMenus(); startTour(0); });
  const name = $('proj-name');
  if (name) {
    name.value = state.project.meta.name;
    name.addEventListener('input', () => {
      commit('Project name', (p) => { p.meta.name = name.value; }, { kinds: ['inspector'], coalesce: 'meta:name' });
    });
  }
  window.addEventListener('vanta:command', (e) => runCommand(e.detail?.cmd, e.detail?.arg));
}

function refreshAll() {
  renderCanvas();
  renderStructure();
  renderTabs();
  renderInspector();
  renderTimeline();
  renderMenubar();
  updateHistoryButtons();
}

function runCommand(cmd, arg) {
  if (!cmd) return;
  switch (cmd) {
    case 'refresh-all': refreshAll(); break;
    case 'undo': if (state.ui.preview) togglePreview(false); undo(); break;
    case 'redo': if (state.ui.preview) togglePreview(false); redo(); break;
    case 'new-project':
      if (state.ui.preview) togglePreview(false);
      $('proj-name')?.blur();
      replaceProject(emptyProject(), 'New project');
      fitZoom();
      toast('Blank project — drag components from the left onto the canvas', { tone: 'good', duration: 3000 });
      break;
    case 'reset-sample':
      if (state.ui.preview) togglePreview(false);
      $('proj-name')?.blur();
      replaceProject(sampleProject(), 'Load example');
      fitZoom();
      toast('Example project loaded — Ctrl/Cmd+Z brings your work back', { tone: 'good' });
      break;
    case 'open-json': $('file-json')?.click(); break;
    case 'save-json': downloadProjectJson(); break;
    case 'export-zip': openExportModal(); break;
    case 'export-standalone': {
      const slug = slugOf();
      downloadBlob(new Blob([generateStandaloneLua(state.project)], { type: 'text/plain' }), `${slug}.standalone.lua`);
      toast('standalone.lua downloaded — library + UI in one file', { tone: 'good' });
      break;
    }
    case 'focus-insp:window': case 'focus-insp:theme': case 'focus-insp:sounds': case 'focus-insp:vars': case 'focus-insp:project': {
      if (state.ui.preview) togglePreview(false);
      select('window');
      state.ui.inspTab = cmd.split(':')[1];
      if ($('inspector')) renderInspector();
      break;
    }
    case 'open-code-runtime': openCodeModal('runtime'); break;
    case 'open-code-readme': openCodeModal('readme'); break;
    case 'copy-selection': { const n = copySelected(); if (n) toast(`Copied ${n} element${n === 1 ? '' : 's'}`, { duration: 1400 }); break; }
    case 'paste': { const n = pasteClipboard(); if (n) toast(`Pasted ${n} element${n === 1 ? '' : 's'}`, { duration: 1400 }); else toast('Clipboard is empty — copy something first', { tone: 'warn', duration: 1800 }); break; }
    case 'duplicate-selection': { const n = duplicateSelected(); if (n) toast(`Duplicated ${n} element${n === 1 ? '' : 's'}`, { duration: 1400 }); break; }
    case 'delete-selection': { const n = deleteSelected(); if (n) toast(`Deleted ${n} element${n === 1 ? '' : 's'} — Ctrl/Cmd+Z to undo`, { duration: 1800 }); break; }
    case 'select-all': { const n = selectAllInTab(); if (n) toast(`${n} element${n === 1 ? '' : 's'} selected — Shift-click to adjust, drag to move the group`, { duration: 2200 }); break; }
    case 'deselect': deselect(); break;
    case 'move-up': moveSelection(-1); break;
    case 'move-down': moveSelection(1); break;
    case 'set-span': setSelectionSpan(arg); break;
    case 'move-to-tab': if (arg) moveSelectionToTab(arg); break;
    case 'clear-tab': { const n = clearActiveTab(); if (n) toast(`Cleared ${n} element${n === 1 ? '' : 's'} — Ctrl/Cmd+Z to undo`, { tone: 'warn', duration: 2600 }); break; }
    case 'zoom-in': zoomBy(1.15); break;
    case 'zoom-out': zoomBy(1 / 1.15); break;
    case 'zoom-fit': fitZoom(); break;
    case 'zoom-100': setZoom(1); break;
    case 'toggle-preview': togglePreview(arg === undefined ? undefined : (arg === true || arg === 'true')); break;
    case 'toggle-agent': toggleAgentPanel(); break;
    case 'preview-off': setPreviewUi(false); break;
    case 'toggle-timeline': state.ui.timelineOpen = !state.ui.timelineOpen; if ($('timeline-drawer')) renderTimeline(); renderMenubar(); if (!state.ui.preview) requestAnimationFrame(fitZoom); break;
    case 'toggle-left': state.ui.leftCollapsed = !state.ui.leftCollapsed; applyRails(); renderMenubar(); requestAnimationFrame(fitZoom); break;
    case 'toggle-right': state.ui.rightCollapsed = !state.ui.rightCollapsed; applyRails(); renderMenubar(); requestAnimationFrame(fitZoom); break;
    case 'add-tab':
      if (state.ui.preview) togglePreview(false);
      addTab();
      toast('Tab added — rename it in the inspector', { duration: 1600 });
      break;
    case 'add-element':
      if (arg && COMPONENTS[arg]) {
        if (state.ui.preview) togglePreview(false);
        addElement(arg);
        toast(`Added ${COMPONENTS[arg].name}`, { duration: 1300 });
      }
      break;
    case 'open-components': openComponentsModal(); break;
    case 'open-tour': closeModal(); closeMenus(); startTour(0); break;
    case 'open-shortcuts': openShortcutsModal(); break;
    case 'open-docs': openDocsModal(); break;
    case 'open-about': openAboutModal(); break;
    case 'quick-edit': focusFirstInspectorField(); break;
    default: break;
  }
}

// ---------------------------------------------------------------------------
// modals
// ---------------------------------------------------------------------------

function openModal(html) {
  const root = $('modal-root');
  root.innerHTML = `<div class="modal-back" data-modal-back>${html}</div>`;
  root.style.pointerEvents = 'auto';
  root.querySelector('[data-modal-back]')?.addEventListener('mousedown', (e) => { if (e.target === e.currentTarget) closeModal(); });
  root.querySelectorAll('[data-close-modal]').forEach((b) => b.addEventListener('click', closeModal));
}
function closeModal() {
  const root = $('modal-root');
  if (!root) return;
  root.innerHTML = '';
  root.style.pointerEvents = 'none';
}
function modalOpen() { return ($('modal-root')?.innerHTML || '').length > 0; }

// --- component browser -------------------------------------------------------

let browserState = { q: '', group: 'all' };

function browserCards() {
  const q = browserState.q.trim().toLowerCase();
  return COMPONENT_LIST.filter((c) => (browserState.group === 'all' || c.group === browserState.group)
    && (!q || c.name.toLowerCase().includes(q) || c.type.includes(q) || c.hint.toLowerCase().includes(q) || (c.schema || []).some((f) => String(f.label).toLowerCase().includes(q))));
}

function updateBrowserGrid() {
  const grid = document.getElementById('browser-grid');
  if (!grid) return;
  const list = browserCards();
  const count = document.getElementById('browser-count');
  if (count) count.textContent = `${list.length} of ${COMPONENT_LIST.length} components`;
  document.querySelectorAll('[data-browser-group]').forEach((b) => b.classList.toggle('on', b.dataset.browserGroup === browserState.group));
  grid.innerHTML = list.length ? list.map((c) => `<div class="browser-card" data-card-type="${c.type}">
      <div class="browser-card-top"><span class="browser-ic">${icon(c.icon, 16)}</span><div><div class="browser-name">${esc(c.name)}</div><div class="browser-group">${esc(c.group)}</div></div></div>
      <div class="browser-hint">${esc(c.hint)}</div>
      <div class="browser-foot"><span class="browser-props">${(c.schema || []).length} prop${(c.schema || []).length === 1 ? '' : 's'}</span><button class="btn-s primary" type="button" data-add-comp="${c.type}">${icon('plus', 12)} Add to page</button></div>
    </div>`).join('') : `<div style="grid-column:1/-1;padding:34px;text-align:center;color:var(--s-muted);font-size:12.5px">Nothing matches “${esc(browserState.q)}”. Try “toggle”, “table”, “color”…</div>`;
}

function openComponentsModal() {
  closeMenus();
  browserState = { q: '', group: 'all' };
  openModal(`<div class="modal wide">
    <div class="modal-head">
      <span class="modal-ic">${icon('grid', 17)}</span>
      <div style="flex:1;min-width:0"><div class="modal-title">Component browser</div><div class="modal-sub">Every building block in Vanta — ${COMPONENT_LIST.length} components across Layout, Controls, Inputs and Display</div></div>
      <button class="icon-btn" type="button" data-close-modal>${icon('x', 16)}</button>
    </div>
    <div class="modal-body">
      <div class="browser-toolbar">
        <input class="f-input" id="browser-search" type="text" placeholder="Search components, props, hints..." spellcheck="false" autocomplete="off">
        <button class="pal-filter on" type="button" data-browser-group="all">All</button>
        ${GROUPS.map((g) => `<button class="pal-filter" type="button" data-browser-group="${g}">${g}</button>`).join('')}
        <span class="browser-count" id="browser-count"></span>
      </div>
      <div class="browser-grid" id="browser-grid"></div>
    </div>
  </div>`);
  const root = $('modal-root');
  updateBrowserGrid();
  const search = document.getElementById('browser-search');
  search.focus();
  search.addEventListener('input', () => { browserState.q = search.value; updateBrowserGrid(); });
  root.addEventListener('click', (e) => {
    const grp = e.target.closest('[data-browser-group]');
    if (grp) { browserState.group = grp.dataset.browserGroup; updateBrowserGrid(); return; }
    const add = e.target.closest('[data-add-comp]');
    if (add) {
      const type = add.dataset.addComp;
      closeModal();
      if (state.ui.preview) togglePreview(false);
      addElement(type);
      toast(`Added ${COMPONENTS[type].name} to ${activeTab()?.name || 'page'}`, { tone: 'good', duration: 1600 });
    }
  });
}

// --- shortcuts ---------------------------------------------------------------

const SHORTCUT_GROUPS = [
  ['Canvas & selection', [
    ['Click element', ['Select it']],
    ['Shift + click', ['Add / remove from selection']],
    ['Hold MB1 + drag on empty canvas', ['Selection box']],
    ['Drag selected element', ['Move it / the whole selection']],
    ['Double-click element', ['Jump to its settings']],
    ['Right-click element / canvas', ['Context menu']],
    ['Scroll wheel', ['Zoom toward cursor']],
    ['Space + drag / middle-drag', ['Pan the canvas']],
    ['Delete / Backspace', ['Delete selection']],
    ['Arrow keys', ['Move selection up / down']],
  ]],
  ['Editing', [
    ['Ctrl / Cmd + Z', ['Undo']],
    ['Shift + Ctrl / Cmd + Z', ['Redo']],
    ['Ctrl / Cmd + C / V', ['Copy / paste elements']],
    ['Ctrl / Cmd + D', ['Duplicate selection']],
    ['Ctrl / Cmd + A', ['Select all on page']],
    ['Esc', ['Deselect / close dialog']],
  ]],
  ['Project & view', [
    ['Ctrl / Cmd + S', ['Save project .json']],
    ['Ctrl / Cmd + O', ['Open project .json']],
    ['Ctrl / Cmd + E', ['Export ZIP']],
    ['Ctrl / Cmd + 0', ['Zoom to fit']],
    ['Ctrl / Cmd + 1', ['Zoom 100%']],
    ['?', ['Shortcut sheet']],
  ]],
];

function openShortcutsModal() {
  closeMenus();
  openModal(`<div class="modal">
    <div class="modal-head">
      <span class="modal-ic">${icon('keyboard', 17)}</span>
      <div style="flex:1;min-width:0"><div class="modal-title">Keyboard & mouse shortcuts</div><div class="modal-sub">Ctrl keys are Cmd on macOS</div></div>
      <button class="icon-btn" type="button" data-close-modal>${icon('x', 16)}</button>
    </div>
    <div class="modal-body">
      <div class="shortcut-grid">
        ${SHORTCUT_GROUPS.map(([title, rows]) => `<div class="shortcut-col"><h4>${esc(title)}</h4>${rows.map(([k, d]) => `<div class="shortcut-row"><span>${esc(d[0])}</span><span>${k.split(' + ').map((part) => `<kbd class="k">${esc(part)}</kbd>`).join('')}</span></div>`).join('')}</div>`).join('')}
      </div>
    </div>
    <div class="modal-foot"><button class="btn-s primary" type="button" data-close-modal>Close</button></div>
  </div>`);
}

// --- code viewer -----------------------------------------------------------

const LUA_KW = new Set(['and', 'break', 'do', 'else', 'elseif', 'end', 'false', 'for', 'function', 'goto', 'if', 'in', 'local', 'nil', 'not', 'or', 'repeat', 'return', 'then', 'true', 'until', 'while', 'continue']);

function hlLuaLine(line, inBlock) {
  let out = '';
  let i = 0;
  if (inBlock.on) {
    const end = line.indexOf(']]');
    if (end === -1) return `<span class="cm">${esc(line)}</span>`;
    out += `<span class="cm">${esc(line.slice(0, end + 2))}</span>`;
    i = end + 2; inBlock.on = false;
  }
  while (i < line.length) {
    const rest = line.slice(i);
    if (rest.startsWith('--[[') || rest.startsWith('--[=[') || rest.startsWith('--[==[')) {
      const eq = /^--\[(=*)\[/.exec(rest);
      const close = ']' + eq[1] + ']';
      const end = rest.indexOf(close, eq[0].length);
      if (end === -1) { out += `<span class="cm">${esc(rest)}</span>`; inBlock.on = true; break; }
      out += `<span class="cm">${esc(rest.slice(0, end + close.length))}</span>`;
      i += end + close.length;
      continue;
    }
    if (rest.startsWith('--')) { out += `<span class="cm">${esc(rest)}</span>`; break; }
    const eqStr = /^\[(=*)\[/.exec(rest);
    if (eqStr) {
      const close = ']' + eqStr[1] + ']';
      const end = rest.indexOf(close, eqStr[0].length);
      const take = end === -1 ? rest.length : end + close.length;
      out += `<span class="str">${esc(rest.slice(0, take))}</span>`;
      i += take;
      continue;
    }
    const str = /^"(?:\\.|[^"\\])*"?|^'(?:\\.|[^'\\])*'?/.exec(rest);
    if (str) { out += `<span class="str">${esc(str[0])}</span>`; i += str[0].length; continue; }
    const num = /^0x[0-9a-fA-F]+|^\d+\.?\d*(?:[eE][+-]?\d+)?/.exec(rest);
    if (num) { out += `<span class="num">${esc(num[0])}</span>`; i += num[0].length; continue; }
    const word = /^[A-Za-z_][A-Za-z0-9_]*/.exec(rest);
    if (word) {
      const w = word[0];
      if (LUA_KW.has(w)) out += `<span class="kw">${w}</span>`;
      else if (rest[word[0].length] === '(') out += `<span class="fn">${w}</span>`;
      else out += esc(w);
      i += w.length;
      continue;
    }
    out += esc(line[i]);
    i++;
  }
  return out;
}

function codeHTML(src, lua = true) {
  const lines = String(src).split('\n');
  const flag = { on: false };
  return lines.map((line, i) => `<span class="ln">${i + 1}</span>${lua ? hlLuaLine(line, flag) : esc(line)}`).join('\n');
}

function codeFiles() {
  const p = state.project;
  return [
    { id: 'ui', name: 'lib/UI.lua', lang: 'Lua', src: generateSpecLua(p) },
    { id: 'main', name: 'main.lua', lang: 'Lua', src: generateMainLua(p) },
    { id: 'runtime', name: 'lib/VantaUI.lua', lang: 'Lua', src: RUNTIME_LUA },
    { id: 'standalone', name: 'standalone.lua', lang: 'Lua', src: generateStandaloneLua(p) },
    { id: 'readme', name: 'README.md', lang: 'Markdown', src: generateReadme(p) },
    { id: 'host', name: 'index.html', lang: 'HTML', src: generateHostingPage(p) },
  ];
}

let codeState = { tab: 'ui', files: null };

function openCodeModal(tab) {
  closeMenus();
  codeState.files = codeFiles();
  if (tab) codeState.tab = tab;
  const file = codeState.files.find((f) => f.id === codeState.tab) || codeState.files[0];
  openModal(`<div class="modal wide">
    <div class="modal-head">
      <span class="modal-ic">${icon('code', 17)}</span>
      <div style="flex:1;min-width:0"><div class="modal-title">Generated code</div><div class="modal-sub">Live view of what the ZIP contains — ${codeState.files.length} files, interface code only</div></div>
      <button class="btn-s" type="button" id="code-copy">${icon('copy', 13)} Copy file</button>
      <button class="btn-s primary" type="button" id="code-export">${icon('download', 13)} Export ZIP</button>
      <button class="icon-btn" type="button" data-close-modal>${icon('x', 16)}</button>
    </div>
    <div class="modal-body">
      <div class="code-wrap">
        <div class="code-bar">${codeState.files.map((f) => `<button class="code-tab ${f.id === file.id ? 'on' : ''}" type="button" data-code-tab="${f.id}">${esc(f.name)}</button>`).join('')}</div>
        <pre class="code-pre" id="code-pre">${codeHTML(file.src, file.id !== 'readme' && file.id !== 'host')}</pre>
      </div>
    </div>
  </div>`);
  const root = $('modal-root');
  root.querySelectorAll('[data-code-tab]').forEach((b) => b.addEventListener('click', () => openCodeModal(b.dataset.codeTab)));
  $('code-copy')?.addEventListener('click', async () => {
    const f = codeState.files.find((x) => x.id === codeState.tab) || codeState.files[0];
    try { await navigator.clipboard.writeText(f.src); toast(`Copied ${f.name}`, { tone: 'good' }); }
    catch { toast('Clipboard blocked by the browser — select and copy manually', { tone: 'warn' }); }
  });
  $('code-export')?.addEventListener('click', () => { closeModal(); openExportModal(); });
}

// --- export ----------------------------------------------------------------

function openExportModal() {
  closeMenus();
  const p = state.project;
  const s = bundleSummary(p);
  const m = p.meta;
  const files = [
    ['L', 'lib/VantaUI.lua', 'Runtime library — the whole GUI engine (themes, elements, animations, sounds, notifications).'],
    ['L', 'lib/UI.lua', `Your design as a Luau spec — ${s.tabs} tabs, ${s.elements} elements, ${s.variables} variables.`],
    ['L', 'main.lua', 'Loader: fetches library + spec, builds the window and wires every event handler.'],
    ['L', 'standalone.lua', 'Single-file build: runtime + spec in one script, returns the window.'],
    ['MD', 'README.md', 'Complete guide: hosting on GitHub / Pages, executor usage, API reference, troubleshooting.'],
    ['<>', 'index.html', 'Landing page with copyable loader command and raw links — GitHub Pages ready.'],
    ['{}', 'project.json', 'Re-importable Vanta Studio project file.'],
  ];
  openModal(`<div class="modal wide">
    <div class="modal-head">
      <span class="modal-ic">${icon('download', 17)}</span>
      <div style="flex:1;min-width:0"><div class="modal-title">Export “${esc(m.name)}”</div><div class="modal-sub">A complete, hostable Roblox UI bundle — 7 files, no build step</div></div>
      <button class="icon-btn" type="button" data-close-modal>${icon('x', 16)}</button>
    </div>
    <div class="modal-body">
      <div class="exp-summary">
        <div class="exp-stat"><b>${s.tabs}</b><span>Tabs</span></div>
        <div class="exp-stat"><b>${s.elements}</b><span>Elements</span></div>
        <div class="exp-stat"><b>${s.variables}</b><span>Variables</span></div>
        <div class="exp-stat"><b>${s.anims}</b><span>Animations</span></div>
        <div class="exp-stat"><b>${s.keys}</b><span>Keyframes</span></div>
        <div class="exp-stat"><b>${s.sounds}</b><span>Sounds</span></div>
      </div>
      <div class="exp-grid">
        <div>
          <div class="exp-box"><h4>Inside the ZIP</h4>
            ${files.map(([tag, name, desc]) => `<div class="exp-file"><span class="ef-ic">${tag}</span><div class="ef-txt"><div class="ef-name">${esc(name)}</div><div class="ef-desc">${esc(desc)}</div></div></div>`).join('')}
          </div>
          <div class="exp-box" style="margin-bottom:0"><h4>One-line loader after hosting</h4>
            <pre class="code-pre" style="max-height:none;padding:11px 12px;border-radius:9px;background:#0d0d0c;border:1px solid #24241f;font-size:10.5px;white-space:pre-wrap;word-break:break-all">loadstring(game:HttpGet("https://raw.githubusercontent.com/${esc((m.repoUser || 'USER').trim() || 'USER')}/${esc((m.repoName || 'REPO').trim() || 'REPO')}/${esc((m.branch || 'main').trim() || 'main')}/main.lua"))()</pre>
          </div>
        </div>
        <div>
          <div class="exp-box"><h4>Hosting details (saved in project)</h4>
            <div class="f-row"><span class="f-label">GitHub username</span><span class="f-ctl"><input class="f-input" id="exp-user" value="${esc(m.repoUser || '')}" placeholder="yourname" style="width:140px" spellcheck="false"></span></div>
            <div class="f-row"><span class="f-label">Repository</span><span class="f-ctl"><input class="f-input" id="exp-repo" value="${esc(m.repoName || '')}" placeholder="my-hub-ui" style="width:140px" spellcheck="false"></span></div>
            <div class="f-row"><span class="f-label">Branch</span><span class="f-ctl"><input class="f-input" id="exp-branch" value="${esc(m.branch || 'main')}" placeholder="main" style="width:140px" spellcheck="false"></span></div>
            <div class="exp-note" style="margin-top:6px">These fill the README, main.lua and the landing page with real raw URLs. You can also edit them later in Inspector → Project.</div>
          </div>
          <div class="exp-box"><h4>What you get</h4>
            <div class="exp-note">
              • <b style="color:#ecebe4">Live interface in Lua</b> — every tab, element, style override, animation, sound and variable converted to Luau.<br>
              • <b style="color:#ecebe4">UI only</b> — handler stubs in main.lua wait for your own code; the library ships no game logic.<br>
              • <b style="color:#ecebe4">Hosting guide</b> — GitHub raw, jsDelivr and GitHub Pages steps in README + a landing page.<br>
              • <b style="color:#ecebe4">Round trip</b> — project.json re-imports into Vanta Studio with ids intact.
            </div>
          </div>
          <button class="btn-s primary good" type="button" id="exp-go" style="width:100%;height:44px;font-size:13.5px">${icon('download', 16)} Download ${esc(slugOf())}.zip</button>
          <div class="exp-note" style="text-align:center;margin-top:8px">Files are generated locally in your browser — nothing is uploaded.</div>
        </div>
      </div>
    </div>
  </div>`);
  $('exp-go').addEventListener('click', () => {
    const user = $('exp-user').value.trim();
    const repo = $('exp-repo') ? $('exp-repo').value.trim() : '';
    const branch = $('exp-branch').value.trim() || 'main';
    commit('Hosting settings', (pp) => { pp.meta.repoUser = user; pp.meta.repoName = repo; pp.meta.branch = branch; }, { kinds: ['inspector'] });
    doExportZip();
    const btn = $('exp-go');
    btn.innerHTML = `${icon('check', 16)} Downloaded — now follow the README`;
    btn.disabled = true;
  });
}

function doExportZip() {
  try {
    const { slug, files } = exportBundle(state.project);
    const blob = makeZip(files);
    downloadBlob(blob, `${slug}.zip`);
    const kb = Math.round(files.reduce((n, f) => n + (f.data.length || 0), 0) / 1024);
    toast(`${slug}.zip downloaded · ${files.length} files · ~${kb} KB`, { tone: 'good', duration: 3200 });
  } catch (err) {
    toast('Export failed: ' + err.message, { tone: 'bad', duration: 4200 });
  }
}

// --- docs ------------------------------------------------------------------

function openDocsModal() {
  closeMenus();
  openModal(`<div class="modal wide">
    <div class="modal-head">
      <span class="modal-ic">${icon('rocket', 17)}</span>
      <div style="flex:1;min-width:0"><div class="modal-title">Vanta Studio — field guide</div><div class="modal-sub">Design → animate → bind variables → export a hostable Roblox UI</div></div>
      <button class="icon-btn" type="button" data-close-modal>${icon('x', 16)}</button>
    </div>
    <div class="modal-body docs">
      <div class="doc-grid">
        <div class="doc-card"><b>1 · Compose</b><span>Click or drag any of the ${COMPONENT_LIST.length} components from the left rail, or open the Component browser. Hold MB1 on empty canvas to draw a selection box.</span></div>
        <div class="doc-card"><b>2 · Style & animate</b><span>Select the Window in the structure tree for Theme, Sounds, Variables and Project. Every element has per-element overrides and keyframe animations.</span></div>
        <div class="doc-card"><b>3 · Preview & export</b><span>Test it in Interactive preview, then export a ZIP with the runtime library, your Luau UI and a hosting README.</span></div>
      </div>
      <h3>Canvas & selection</h3>
      <ul>
        <li><b>Click</b> an element to select it; <b>Shift-click</b> to add or remove it from a multi-selection. The inspector switches to bulk actions when several are selected.</li>
        <li><b>Hold MB1 on empty canvas and drag</b> to draw a selection box. Everything the box touches is selected.</li>
        <li><b>Drag</b> any selected element to move it — dragging one element of a multi-selection moves the whole group together.</li>
        <li><b>Delete / Backspace</b> deletes the selection. <b>Arrow keys</b> nudge it up or down. <b>Double-click</b> an element to jump straight to its first setting.</li>
        <li><b>Scroll wheel</b> zooms toward the cursor. <b>Space + drag</b> (or middle-mouse drag) pans. <b>Ctrl/Cmd + 0</b> fits, <b>Ctrl/Cmd + 1</b> is 100%.</li>
        <li><b>Right-click</b> an element for duplicate, copy, paste, move, width, move-to-tab and delete. Right-click empty canvas for add, select all, paste and view toggles.</li>
        <li><b>Tabs</b>: add with “+”; select a tab in the preview sidebar or structure tree to rename it, change its icon, reorder it or animate its pages.</li>
      </ul>
      <h3>Components</h3>
      <p>${COMPONENT_LIST.length} components in four groups: <b>Layout</b> (section, divider, label, paragraph, callout, spacer), <b>Controls</b> (button, toggle, checkbox, slider, dropdown, multi select, radio group, segmented control, tag select, keybind), <b>Inputs</b> (text input, textarea, search bar, number stepper, star rating, color picker) and <b>Display</b> (badge, image, stat card, live profile card, progress bar, key-value rows, table, code block, console log, loading spinner, promo card, bar chart).</p>
      <ul>
        <li><b>Half-width</b> elements pair up two per row. Every element exposes content fields, binding to a variable, ${13} style overrides and animations.</li>
        <li><b>Search & filters</b>: filter the palette by group, search by name or property, or open <b>UI → Component browser</b> for cards with descriptions and property counts.</li>
        <li><b>Profile cards and the top-bar chip</b> render the Roblox user (avatar, display name, @username, status). Point a profile card at any <code>userId</code>.</li>
      </ul>
      <h3>Variables & binding</h3>
      <p>Open <b>UI → Variables</b> and add entries. A variable has a name (Lua identifier), a type — <code>bool</code>, <code>number</code>, <code>string</code>, <code>Color3</code>, <code>KeyCode</code> or <code>list</code> (a table, for multi select and tag select) — a default and a note. Select an element → <b>Binding &amp; events</b> → pick the variable. At runtime the control initialises from <code>Win.Config.name</code> and writes every change back.</p>
      <pre>Win:On("el_ab12cd", "Changed", function(value)
    print("ui_scale is now", value)
end)</pre>
      <h3>Animations & keyframes</h3>
      <ul>
        <li><b>Easy:</b> select any element, tab or the window, then click a preset (Fade In, Slide Up, Slide In From Left, Pop In, Glow Up, Hover Lift, Click Press, Pulse Loop, Float Loop, Glow Pulse Loop, Sweep Loop, Slow Spin Loop). Presets are real keyframes — edit them immediately.</li>
        <li><b>Advanced:</b> the timeline drawer edits the selected animation. Add <i>tracks</i> (opacity, offset X/Y, scale, rotation, glow), click a lane to drop keyframes, drag diamonds to retime, and tune time / value / easing per key. Triggers: <code>open</code>, <code>hover</code>, <code>click</code>, <code>loop</code>.</li>
        <li><b>Play &amp; scrub</b> applies the animation to the real canvas element using the same values the Lua runtime tweens. Loop animations also run when you enter interactive preview.</li>
      </ul>
      <h3>Sounds & themes</h3>
      <p><b>UI → Sounds</b> sets one Roblox asset ID per slot (hover, click, toggle on/off, open, close, notification, error, success). Pick from the built-in library or paste any Roblox audio ID; the play button previews a synthesised tone in the browser, the runtime plays the real asset through <code>SoundService</code>. <b>UI → Theme</b> offers ${Object.keys(THEME_PRESETS).length} presets (Vanta, Aurora Glass, Compkiller, Fluent, Gamesense, Luna, Neverlose, Obsidian, Tokyo, Informant, Abyss, Akiri, Atlas, Bracket, Center, Cerberus, Criminality, Discord, Elerium, Engo, Finity, Flux, GameSneeze, Hydra, Jan, Ligma, Linoria, Luminosity, Mercury, Octernal, Orion, PPHud, Pepsi, Rayfield, Shadow, Splix, Vanis, Venus, Void, Yun, XSX, Hologram, Synthwave, Carbon, Prism, Midnight Ember) with every colour token, radius, glow, gradient angle and font editable.</p>
      <h3>Agent — connect Claude, MCP clients or use the built-in copilot</h3>
      <p>The <b>AI</b> button in the title bar opens the Agent panel: a live activity feed, connection settings and a chat. Every tool call an AI makes appears there in real time and the touched elements flash on the canvas.</p>
      <ul>
        <li><b>MCP bridge</b> (Connect → MCP bridge): run <code>node mcp/vanta-mcp.mjs</code> from the studio repo (Node 18+), then register it with Claude Desktop, Claude Code, Cursor, Windsurf or any MCP client — the bridge prints the exact command and JSON to paste. The page links to <code>ws://127.0.0.1:4877</code> automatically; the repo already contains a <code>.mcp.json</code> for Claude Code. ${TOOL_DEFS.length} tools: read the project, add tabs and elements, edit props and styles, bind variables, add keyframe animations, set themes and sounds, run batches as one undo step, read generated Lua, export ZIP.</li>
        <li><b>Built-in copilot</b> (Connect → Built-in copilot): paste an Anthropic API key or an OpenAI-compatible base URL + key (OpenAI, OpenRouter, a local server). The model streams its reply and calls the same tools from the Chat tab. Keys live in this browser's localStorage only and are sent straight to the endpoint you configure.</li>
        <li><b>Safety of state:</b> agent edits go through the same undo history as your own (Ctrl/Cmd+Z reverts a batch); everything stays UI-only — the tools cannot write game logic, only interface code and handler stubs.</li>
      </ul>
      <h3>Interactive preview</h3>
      <p>“Interactive preview” (canvas toolbar, or <b>View</b> menu) makes the canvas behave like the runtime: toggles and checkboxes flip, sliders drag, dropdowns and multi-selects open, radio and segmented options switch, tags toggle, steppers step, star ratings rate, keybinds capture your next key, colour swatches open your OS picker, buttons fire click animations and open / loop timelines run. The live-variables strip under the window shows bound values changing.</p>
      <h3>Export & hosting</h3>
      <ol>
        <li>Click <b>Export ZIP</b> (top bar, Project menu or Ctrl/Cmd+E), fill in GitHub username / repository / branch, then <b>Download .zip</b>.</li>
        <li>Create a public GitHub repo and upload every file from the ZIP (keep the <code>lib/</code> folder).</li>
        <li>Run in an executor: <code>loadstring(game:HttpGet("https://raw.githubusercontent.com/USER/REPO/BRANCH/main.lua"))()</code>.</li>
        <li>Optional: enable GitHub Pages (Settings → Pages → main / root) to publish the landing page from the ZIP’s <code>index.html</code>. The README inside the ZIP covers hosting, the runtime API, theming, sounds and troubleshooting.</li>
      </ol>
      <div class="doc-call">Vanta builds the <b>interface</b> only. The exported <code>main.lua</code> gives every control an empty handler stub; the library never contains game logic. Your project autosaves to this browser’s localStorage after every change — use <b>Project → Save project</b> for a portable backup.</div>
      <h3>Runtime notes</h3>
      <ul>
        <li>The exported library is <b>VantaUI.lua</b>, a self-contained Luau runtime: it builds a ScreenGui (via <code>gethui()</code> with CoreGui / PlayerGui fallbacks), lays out elements, applies themes, tweens animations, plays sounds and exposes the API in the README.</li>
        <li>Profile cards and the top-bar chip read the real Roblox user (<code>LocalPlayer.DisplayName</code>, <code>LocalPlayer.Name</code>, <code>GetUserThumbnailAsync</code>).</li>
        <li>Theme preset names (Compkiller, Fluent, Gamesense, Luna, Neverlose, Obsidian, Rayfield, …) are style references only — every theme, line of code and the runtime are original and unaffiliated with those projects.</li>
      </ul>
    </div>
    <div class="modal-foot"><button class="btn-s" type="button" data-cmd="open-tour">${icon('rocket', 13)} Guided tour</button><button class="btn-s primary" type="button" data-close-modal>Back to building</button></div>
  </div>`);
  $('modal-root').querySelectorAll('.modal-foot [data-cmd]').forEach((b) => b.addEventListener('click', () => { closeModal(); runCommand(b.dataset.cmd); }));
}

function openAboutModal() {
  closeMenus();
  openModal(`<div class="modal" style="width:min(560px,100%)">
    <div class="modal-head">
      <span class="modal-ic">${icon('sparkles', 17)}</span>
      <div style="flex:1;min-width:0"><div class="modal-title">Vanta Studio</div><div class="modal-sub">Roblox UI-only designer · v2</div></div>
      <button class="icon-btn" type="button" data-close-modal>${icon('x', 16)}</button>
    </div>
    <div class="modal-body docs">
      <p>A browser workshop for designing <b>Roblox user interfaces</b> — script-hub menus, dashboards and control panels — and exporting them as a hostable Luau UI library.</p>
      <ul>
        <li><b>${COMPONENT_LIST.length} components</b>, ${Object.keys(THEME_PRESETS).length} themes, 12 animation presets, keyframe timeline, nine sound slots, variables and binding.</li>
        <li><b>Canvas:</b> wheel zoom, Space/middle-drag pan, marquee selection, multi-select, drag-move, context menu, undo/redo.</li>
        <li><b>Export:</b> runtime library, generated spec, loader with handler stubs, single-file build, landing page and README. Interface code only — no game logic.</li>
      </ul>
      <div class="doc-call">Everything runs locally in your browser. Projects autosave to localStorage; nothing is uploaded. Theme preset names are style homages, not affiliations.</div>
    </div>
    <div class="modal-foot"><button class="btn-s" type="button" data-cmd="open-tour">${icon('rocket', 13)} Take the tour</button><button class="btn-s primary" type="button" data-close-modal>Close</button></div>
  </div>`);
  $('modal-root').querySelectorAll('.modal-foot [data-cmd]').forEach((b) => b.addEventListener('click', () => { closeModal(); runCommand(b.dataset.cmd); }));
}

// ---------------------------------------------------------------------------
// context menu
// ---------------------------------------------------------------------------

function ctxItem(ic, label, cmd, arg = '', opts = {}) {
  return `<button class="menu-entry ${opts.danger ? 'danger' : ''}" type="button" data-ctx-cmd="${cmd}" data-arg="${esc(arg)}" ${opts.disabled ? 'disabled' : ''}>
    <span class="me-ic">${icon(ic, 13)}</span><span class="me-label">${esc(label)}</span>${opts.kbd ? `<span class="me-kbd">${esc(opts.kbd)}</span>` : ''}
  </button>`;
}

function closeCtx() {
  if (ctxEl) { ctxEl.remove(); ctxEl = null; }
}

function openCtx(x, y, html) {
  closeCtx();
  ctxEl = document.createElement('div');
  ctxEl.className = 'ctx-menu';
  ctxEl.innerHTML = html;
  document.body.appendChild(ctxEl);
  const r = ctxEl.getBoundingClientRect();
  ctxEl.style.left = Math.max(6, Math.min(x, window.innerWidth - r.width - 8)) + 'px';
  ctxEl.style.top = Math.max(6, Math.min(y, window.innerHeight - r.height - 8)) + 'px';
}

function initContextMenu() {
  const vp = $('viewport');
  vp.addEventListener('contextmenu', (e) => {
    if (state.ui.preview || modalOpen()) return;
    if (!e.target.closest('#viewport')) return;
    e.preventDefault();
    closeMenus();
    const elDom = e.target.closest('.el');
    if (elDom) {
      const id = elDom.dataset.id;
      const multi = state.ui.multi || [];
      if (!(multi.length > 1 && multi.includes(id))) {
        if (!(state.selectedId === 'el:' + id && multi.length === 1)) select('el:' + id);
      }
      const hit = findElement(id);
      if (!hit) return;
      const otherTabs = state.project.tabs.filter((t) => t.id !== hit.tab.id);
      const isMulti = (state.ui.multi || []).length > 1;
      const head = isMulti ? `${state.ui.multi.length} elements selected` : elementLabel(hit.el);
      let html = `<div class="menu-head">${esc(String(head).slice(0, 40))}</div>`;
      if (!isMulti) html += ctxItem('sliders', 'Edit properties', 'quick-edit', '', { kbd: 'Dbl-click' });
      html += ctxItem('copy', 'Duplicate', 'duplicate-selection', '', { kbd: 'Ctrl D' });
      html += ctxItem('copy', 'Copy', 'copy-selection', '', { kbd: 'Ctrl C' });
      html += ctxItem('layers', 'Paste', 'paste', '', { kbd: 'Ctrl V', disabled: !(state.ui.clipboard && state.ui.clipboard.length) });
      html += '<div class="menu-sep"></div>';
      html += ctxItem('arrowUp', 'Move up', 'move-up', '', { kbd: '←' });
      html += ctxItem('arrowDown', 'Move down', 'move-down', '', { kbd: '→' });
      html += '<div class="menu-head">Set width</div>';
      html += ctxItem('panel', 'Full width', 'set-span', 'full') + ctxItem('panel', 'Half width', 'set-span', 'half');
      if (otherTabs.length) html += `<div class="menu-head">Move to tab</div>${otherTabs.map((t) => ctxItem(t.icon || 'box', t.name, 'move-to-tab', t.id)).join('')}`;
      html += `<div class="menu-sep"></div>${ctxItem('trash', isMulti ? 'Delete selection' : 'Delete', 'delete-selection', '', { kbd: 'Del', danger: true })}`;
      openCtx(e.clientX, e.clientY, html);
    } else if (e.target.closest('#app-window') || e.target.closest('#stage-wrap')) {
      const clipN = state.ui.clipboard ? state.ui.clipboard.length : 0;
      const html = `<div class="menu-head">Canvas</div>
        ${ctxItem('grid', 'Add component…', 'open-components')}
        ${ctxItem('cursorBox', 'Select all elements', 'select-all', '', { kbd: 'Ctrl A' })}
        ${ctxItem('layers', clipN ? `Paste (${clipN})` : 'Paste', 'paste', '', { kbd: 'Ctrl V', disabled: !clipN })}
        <div class="menu-sep"></div>
        ${ctxItem('monitor', 'Window settings', 'focus-insp:window')}
        ${ctxItem('palette', 'Theme presets', 'focus-insp:theme')}
        ${ctxItem(state.ui.preview ? 'x' : 'play', state.ui.preview ? 'Exit preview' : 'Interactive preview', 'toggle-preview')}
        <div class="menu-sep"></div>
        ${ctxItem('rocket', 'Guided tour', 'open-tour')}`;
      openCtx(e.clientX, e.clientY, html);
    }
  });
  document.addEventListener('pointerdown', (e) => { if (ctxEl && !ctxEl.contains(e.target)) closeCtx(); }, true);
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ctx-cmd]');
    if (!b || b.disabled) return;
    const cmd = b.dataset.ctxCmd;
    const arg = b.dataset.arg || undefined;
    closeCtx();
    runCommand(cmd, arg);
  });
  vp.addEventListener('scroll', closeCtx, true);
  vp.addEventListener('wheel', closeCtx, { passive: true });
}

function focusFirstInspectorField() {
  const zone = document.querySelector('#inspector .is-sec.open .is-body');
  const field = zone ? zone.querySelector('input[data-scope="node"], textarea[data-scope="node"], select[data-scope="node"]') : null;
  if (!field) return;
  field.scrollIntoView({ block: 'nearest' });
  field.focus({ preventScroll: true });
  if (field.tagName === 'INPUT' && field.type === 'text' && field.select) field.select();
}

function initQuickEdit() {
  // canvas.js detects the double-click (it survives the re-render between clicks)
  window.addEventListener('vanta:quick-edit', () => {
    requestAnimationFrame(() => requestAnimationFrame(() => focusFirstInspectorField()));
  });
  // fallback for double-clicks on the page background (no re-render happens there)
  $('viewport').addEventListener('dblclick', (e) => {
    if (state.ui.preview) return;
    const elDom = e.target.closest('.el') || document.elementFromPoint(e.clientX, e.clientY)?.closest('.el');
    if (!elDom) return;
    e.preventDefault();
    const id = elDom.dataset.id;
    if (!(state.selectedId === 'el:' + id && (state.ui.multi || []).length === 1)) select('el:' + id);
    requestAnimationFrame(() => requestAnimationFrame(() => focusFirstInspectorField()));
  });
}

// ---------------------------------------------------------------------------
// keyboard shortcuts
// ---------------------------------------------------------------------------

function initShortcuts() {
  window.addEventListener('keydown', (e) => {
    const typing = isTypingTarget(e.target);
    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); downloadProjectJson(); return; }
    if (mod && e.key.toLowerCase() === 'e') { e.preventDefault(); openExportModal(); return; }
    if (e.key === 'Escape') {
      if (ctxEl) { closeCtx(); return; }
      if (closeMenus()) return;
      if (modalOpen()) { closeModal(); return; }
      if (state.ui.preview) { togglePreview(false); return; }
      if (typing) { e.target.blur(); return; }
      if (isAgentOpen()) { toggleAgentPanel(false); return; }
      deselect();
      return;
    }
    if (typing || modalOpen()) return;
    if (e.key === '?') { e.preventDefault(); openShortcutsModal(); return; }
    if (mod && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (state.ui.preview) togglePreview(false);
      if (e.shiftKey) redo(); else undo();
      return;
    }
    if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); if (state.ui.preview) togglePreview(false); redo(); return; }
    if (mod && e.key.toLowerCase() === 'a') {
      if (e.target.closest && e.target.closest('#app-window')) return;
      e.preventDefault();
      runCommand('select-all');
      return;
    }
    if (mod && e.key.toLowerCase() === 'c') { e.preventDefault(); runCommand('copy-selection'); return; }
    if (mod && e.key.toLowerCase() === 'v') { e.preventDefault(); runCommand('paste'); return; }
    if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); runCommand('duplicate-selection'); return; }
    if (mod && e.key.toLowerCase() === 'o') { e.preventDefault(); runCommand('open-json'); return; }
    if (mod && e.key === '0') { e.preventDefault(); fitZoom(); return; }
    if (mod && e.key === '1') { e.preventDefault(); setZoom(1); return; }
    if (state.ui.preview) return;
    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (state.selectedId.startsWith('el:')) { e.preventDefault(); runCommand('delete-selection'); }
      return;
    }
    if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      if (state.selectedId.startsWith('el:')) { e.preventDefault(); moveSelection(-1); }
      return;
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
      if (state.selectedId.startsWith('el:')) { e.preventDefault(); moveSelection(1); }
    }
  });
}

// ---------------------------------------------------------------------------
// boot
// ---------------------------------------------------------------------------

function onRender(kinds) {
  if (kinds.includes('canvas')) renderCanvas();
  if (kinds.includes('structure')) { renderStructure(); renderTabs(); }
  if (kinds.includes('inspector')) { renderInspector(); const name = $('proj-name'); if (name && document.activeElement !== name) name.value = state.project.meta.name; }
  if (kinds.includes('timeline')) renderTimeline();
  updateHistoryButtons();
  updateStatusbar();
  renderMenubar();
}

function boot() {
  initState();
  initCanvasEvents();

  subscribe((kinds) => onRender(kinds));

  initMenubar();
  initPalette();
  initStructure();
  initTabs();
  initCanvasToolbar();
  initTopbar();
  initContextMenu();
  initQuickEdit();
  initInspector();
  initTimeline();
  initShortcuts();
  initAgent();
  bindOptional('btn-agent', 'click', () => toggleAgentPanel());
  window.addEventListener('vanta:agent-status', (e) => {
    const st = e.detail || agentStatus();
    const led = $('agent-led'), btn = $('btn-agent');
    if (led) { led.classList.toggle('on', !!(st.bridge || st.apiKey)); led.classList.toggle('busy', !!st.busy); }
    if (btn) btn.classList.toggle('agent-on', !!st.open);
  });

  applyRails();
  renderPalette();
  renderInspector();
  renderStructure();
  renderTabs();
  renderTimeline();
  renderCanvas();
  renderMenubar();
  updateHistoryButtons();
  const name = $('proj-name');
  if (name) name.value = state.project.meta.name;
  requestAnimationFrame(() => fitZoom());

  // First visit: launch the guided tour shortly after the studio settles.
  let seen = '1';
  try { seen = localStorage.getItem(TOUR_SEEN_KEY) || ''; } catch { /* ignore */ }
  if (seen !== '1') setTimeout(() => { if (!modalOpen() && !state.ui.preview) startTour(0); }, 850);

  document.body.classList.add('ready');
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
