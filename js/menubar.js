// js/menubar.js — desktop-style menu bar (Project / Edit / View / UI / Help).

import { state, activeTab, selectedElements } from './state.js';
import { COMPONENTS } from './components.js';
import { icon } from './icons.js';

const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hasSel = () => state.selectedId.startsWith('el:');
const compName = (t) => COMPONENTS[t]?.name || t;
const compIcon = (t) => COMPONENTS[t]?.icon || 'box';

let root = null;
let openId = null;

function menus() {
  const ui = state.ui;
  const tab = activeTab();
  const clipN = ui.clipboard ? ui.clipboard.length : 0;
  return [
    {
      id: 'project', label: 'Project', items: [
        { label: 'New UI project (blank)', icon: 'plus', cmd: 'new-project', note: 'blank' },
        { label: 'New from example', icon: 'sparkles', cmd: 'reset-sample' },
        { sep: true },
        { label: 'Open project…', kbd: 'Ctrl O', icon: 'folder', cmd: 'open-json' },
        { label: 'Save project (.json)', kbd: 'Ctrl S', icon: 'save', cmd: 'save-json' },
        { sep: true },
        { label: 'Export UI bundle (.zip)…', kbd: 'Ctrl E', icon: 'download', cmd: 'export-zip' },
        { label: 'Download standalone.lua', icon: 'code', cmd: 'export-standalone' },
        { sep: true },
        { label: 'Project & hosting settings', icon: 'settings', cmd: 'focus-insp:project' },
        { label: 'View VantaUI runtime', icon: 'terminal', cmd: 'open-code-runtime' },
      ],
    },
    {
      id: 'edit', label: 'Edit', items: [
        { label: 'Undo', kbd: 'Ctrl Z', icon: 'undo', cmd: 'undo', disabled: !state.history.undo.length },
        { label: 'Redo', kbd: 'Shift Ctrl Z', icon: 'redo', cmd: 'redo', disabled: !state.history.redo.length },
        { sep: true },
        { label: 'Copy', kbd: 'Ctrl C', icon: 'copy', cmd: 'copy-selection', disabled: !hasSel() },
        { label: clipN ? `Paste (${clipN})` : 'Paste', kbd: 'Ctrl V', icon: 'layers', cmd: 'paste', disabled: !clipN },
        { label: 'Duplicate', kbd: 'Ctrl D', icon: 'copy', cmd: 'duplicate-selection', disabled: !hasSel() },
        { label: 'Delete', kbd: 'Del', icon: 'trash', cmd: 'delete-selection', danger: true, disabled: !hasSel() },
        { sep: true },
        { label: 'Select all elements', kbd: 'Ctrl A', icon: 'cursorBox', cmd: 'select-all', disabled: !(tab && tab.elements.length) },
        { label: 'Deselect', kbd: 'Esc', icon: 'x', cmd: 'deselect', disabled: !hasSel() },
        { sep: true },
        { label: 'Move up', kbd: '←', icon: 'arrowUp', cmd: 'move-up', disabled: !hasSel() },
        { label: 'Move down', kbd: '→', icon: 'arrowDown', cmd: 'move-down', disabled: !hasSel() },
        { sep: true },
        { label: 'Clear current page', icon: 'trash', cmd: 'clear-tab', danger: true, disabled: !(tab && tab.elements.length) },
      ],
    },
    {
      id: 'view', label: 'View', items: [
        { label: 'Zoom in', kbd: 'Wheel up', icon: 'plus', cmd: 'zoom-in' },
        { label: 'Zoom out', kbd: 'Wheel down', icon: 'minus', cmd: 'zoom-out' },
        { label: 'Zoom to fit', kbd: 'Ctrl 0', icon: 'monitor', cmd: 'zoom-fit' },
        { label: 'Actual size (100%)', kbd: 'Ctrl 1', icon: 'search', cmd: 'zoom-100' },
        { sep: true },
        { label: 'Interactive preview', icon: ui.preview ? 'check' : 'play', cmd: 'toggle-preview', checked: ui.preview },
        { label: 'Timeline drawer', icon: ui.timelineOpen ? 'check' : 'clock', cmd: 'toggle-timeline', checked: ui.timelineOpen },
        { sep: true },
        { label: 'Components rail', icon: ui.leftCollapsed ? 'plus' : 'check', cmd: 'toggle-left', checked: !ui.leftCollapsed },
        { label: 'Inspector rail', icon: ui.rightCollapsed ? 'plus' : 'check', cmd: 'toggle-right', checked: !ui.rightCollapsed },
      ],
    },
    {
      id: 'ui', label: 'UI', items: [
        { label: 'Component browser…', icon: 'grid', cmd: 'open-components' },
        { label: 'Add tab', icon: 'plus', cmd: 'add-tab' },
        { sep: true },
        { label: 'Window settings', icon: 'monitor', cmd: 'focus-insp:window' },
        { label: 'Theme presets & colors', icon: 'palette', cmd: 'focus-insp:theme' },
        { label: 'Sound effects', icon: 'volume', cmd: 'focus-insp:sounds' },
        { label: 'Variables', icon: 'hash', cmd: 'focus-insp:vars' },
        { sep: true },
        { head: 'Quick add to current page' },
        ...['section', 'button', 'toggle', 'slider', 'dropdown', 'colorpicker', 'profile'].map((type) => ({ label: compName(type), icon: compIcon(type), cmd: 'add-element', arg: type })),
      ],
    },
    {
      id: 'help', label: 'Help', items: [
        { label: 'Guided tour', icon: 'rocket', cmd: 'open-tour' },
        { label: 'Keyboard & mouse shortcuts', kbd: '?', icon: 'keyboard', cmd: 'open-shortcuts' },
        { label: 'Field guide', icon: 'info', cmd: 'open-docs' },
        { label: 'Generated README', icon: 'align', cmd: 'open-code-readme' },
        { sep: true },
        { label: 'About Vanta Studio', icon: 'sparkles', cmd: 'open-about' },
      ],
    },
  ];
}

function renderItem(item) {
  if (item.sep) return '<div class="menu-sep"></div>';
  if (item.head) return `<div class="menu-head">${esc(item.head)}</div>`;
  const ic = item.checked ? 'check' : (item.icon || 'dot');
  return `<button class="menu-entry ${item.danger ? 'danger' : ''}" type="button" data-menu-cmd="${item.cmd}" data-arg="${esc(item.arg || '')}" ${item.disabled ? 'disabled' : ''}>
    <span class="me-ic">${icon(ic, 13)}</span><span class="me-label">${esc(item.label)}</span>${item.kbd ? `<span class="me-kbd">${esc(item.kbd)}</span>` : ''}
  </button>`;
}

export function renderMenubar() {
  if (!root) root = document.getElementById('menubar');
  if (!root) return;
  root.innerHTML = menus().map((m) => `<div class="menu-item ${openId === m.id ? 'open' : ''}" data-menu="${m.id}">
      <button class="menu-title" type="button" data-menu-title="${m.id}">${esc(m.label)}</button>
      <div class="menu-drop">${m.items.map(renderItem).join('')}</div>
    </div>`).join('') + `<div class="menubar-hints">
      <span><b>Wheel</b> zoom</span><span><kbd>Space</kbd> + drag pan</span><span><b>MB1 drag</b> on empty canvas = box select</span><span><kbd>Shift</kbd> click to multi-select</span>
    </div>`;
}

export function closeMenus() {
  if (openId === null) return false;
  openId = null;
  renderMenubar();
  return true;
}

function onClick(e) {
  const title = e.target.closest('[data-menu-title]');
  if (title) {
    const id = title.dataset.menuTitle;
    openId = openId === id ? null : id;
    renderMenubar();
    return;
  }
  const entry = e.target.closest('[data-menu-cmd]');
  if (entry) {
    if (entry.disabled) return;
    const cmd = entry.dataset.menuCmd;
    const arg = entry.dataset.arg || undefined;
    openId = null;
    renderMenubar();
    window.dispatchEvent(new CustomEvent('vanta:command', { detail: { cmd, arg } }));
  }
}

function onOver(e) {
  if (openId === null) return;
  const item = e.target.closest('.menu-item');
  if (!item || item.dataset.menu === openId) return;
  openId = item.dataset.menu;
  renderMenubar();
}

function onDocDown(e) {
  if (openId === null) return;
  if (root && root.contains(e.target)) return;
  openId = null;
  renderMenubar();
}

export function initMenubar() {
  root = document.getElementById('menubar');
  if (!root) return;
  renderMenubar();
  root.addEventListener('click', onClick);
  root.addEventListener('mouseover', onOver);
  document.addEventListener('mousedown', onDocDown, true);
  window.addEventListener('keydown', (e) => {
    if (openId !== null && e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      openId = null;
      renderMenubar();
    }
  }, true);
}
