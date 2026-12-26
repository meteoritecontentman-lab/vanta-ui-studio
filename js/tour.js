// js/tour.js — spotlight guided tour of the studio.

import { state, select, setActiveTab } from './state.js';
import { THEME_PRESETS } from './presets.js';
import { icon } from './icons.js';
import { toast } from './toast.js';

export const TOUR_SEEN_KEY = 'vanta.tour.v1';

const send = (cmd, arg) => window.dispatchEvent(new CustomEvent('vanta:command', { detail: { cmd, arg } }));

function refresh() { send('refresh-all'); }
function leavePreviewIfNeeded() {
  if (state.ui.preview) { state.ui.preview = false; send('preview-off'); }
}
function firstTab() {
  const tab = state.project.tabs[0];
  if (tab && state.activeTabId !== tab.id) { state.ui.multi = []; setActiveTab(tab.id); }
  return tab;
}
function homeWindowSettings() {
  leavePreviewIfNeeded();
  firstTab();
  state.selectedId = 'window';
  state.ui.multi = [];
  state.ui.inspTab = 'window';
  state.ui.animId = null;
}

const STEPS = [
  {
    target: '.topbar', icon: 'sparkles', label: 'Welcome', placement: 'bottom',
    title: 'Meet Vanta Studio',
    before: () => { homeWindowSettings(); state.ui.timelineOpen = true; refresh(); },
    html: `<p>Vanta is a browser workshop for <b>Roblox user interfaces</b> — the windows, tabs and control panels script hubs run. You design the interface; export turns it into Luau plus a hosting guide.</p>
      <p>This tour takes about a minute. Leave any time with <b>Skip tour</b>; replay it later from <b>Help → Guided tour</b>.</p>`,
  },
  {
    target: '.left-rail', icon: 'layers', label: 'Components', placement: 'right',
    title: '34 components, one click away',
    before: () => { homeWindowSettings(); refresh(); },
    html: `<p>The palette holds every building block, grouped as <b>Layout</b>, <b>Controls</b>, <b>Inputs</b> and <b>Display</b> — from sections and toggles to tables, code blocks, bar charts and tag pickers.</p>
      <ul><li><b>Click</b> a component to append it to the current tab.</li><li><b>Drag</b> it onto the canvas to drop it exactly where you want.</li><li>Use the group chips to filter, or <b>Browse all components</b> for a card view with descriptions.</li></ul>`,
  },
  {
    target: '#app-window', icon: 'cursorBox', label: 'Canvas', placement: 'right',
    title: 'Select, move, zoom, box-select',
    before: () => { homeWindowSettings(); refresh(); },
    html: `<ul>
      <li><b>Click</b> an element to select it. <b>Shift-click</b> adds or removes elements from the selection.</li>
      <li>Hold <b>MB1 on empty canvas and drag</b> to draw a selection box — everything it touches gets selected.</li>
      <li><b>Drag</b> a selected element to move it: dragging the whole selection together moves the group in one go.</li>
      <li><b>Delete</b> removes everything selected. <b>Double-click</b> jumps straight into its settings.</li>
      <li>The <b>scroll wheel zooms</b> toward your cursor. <b>Space + drag</b> or middle-click drag pans around.</li>
    </ul>`,
  },
  {
    target: '#inspector', icon: 'sliders', label: 'Inspector', placement: 'left',
    title: 'Every property, one panel',
    before: () => {
      homeWindowSettings();
      const tab = firstTab();
      const el = tab?.elements.find((e) => e.type === 'toggle') || tab?.elements[0];
      if (el) { state.selectedId = 'el:' + el.id; state.ui.multi = [el.id]; state.ui.animId = null; }
      refresh();
    },
    html: `<p>Select one element, several elements, a tab, or the window — the inspector adapts.</p>
      <ul><li><b>Content</b> — the component's own fields.</li><li><b>Binding & events</b> — link the control to a variable so the runtime seeds it from <code>Win.Config</code>.</li><li><b>Style overrides</b> — background, accent, radius, glow, icons and more, for this element only.</li><li><b>Animations</b> — one-click presets that land in the timeline.</li></ul>
      <p>With several elements selected you get bulk actions: duplicate, delete, move, set width, bind, move to another tab.</p>`,
  },
  {
    target: '#app-window', icon: 'play', label: 'Preview', placement: 'right',
    title: 'The canvas is the real UI',
    before: () => { homeWindowSettings(); refresh(); },
    html: `<p>What you see is exactly what exports. Hit <b>Interactive preview</b> above the canvas to use it like the final Roblox window:</p>
      <ul><li>Toggles flip, sliders drag, dropdowns and multi-selects open, keybinds capture your next key.</li><li>Buttons fire click animations; pages replay their open animations.</li><li>The <b>live variables</b> strip under the window shows bound values changing in real time.</li></ul>
      <p>Tabs in the window sidebar are clickable both while editing and in preview.</p>`,
  },
  {
    target: '#timeline-drawer', icon: 'clock', label: 'Animation', placement: 'top',
    title: 'Keyframes, easy and advanced',
    before: () => { homeWindowSettings(); state.ui.timelineOpen = true; refresh(); },
    html: `<p><b>Easy:</b> select an element, tab or the window and click a preset — Fade In, Pop In, Hover Lift, Click Press, Pulse Loop, Sweep Loop and more.</p>
      <ul><li><b>Advanced:</b> add tracks for opacity, offset X/Y, scale, rotation and glow.</li><li><b>Click a lane</b> to drop a keyframe; <b>drag diamonds</b> to retime them; edit time, value and easing per key on the right.</li><li>Triggers: <b>open</b>, <b>hover</b>, <b>click</b>, <b>loop</b>. Press <b>Play</b> to watch it on the canvas.</li></ul>`,
  },
  {
    target: '#inspector', icon: 'palette', label: 'Theme', placement: 'left',
    title: `${Object.keys(THEME_PRESETS).length} themes, every token editable`,
    before: () => { homeWindowSettings(); state.ui.inspTab = 'theme'; refresh(); },
    html: `<p>Select the <b>Window</b> (click empty canvas or the structure tree) to reach Theme, Sounds, Variables and Project tabs.</p>
      <p><b>Theme</b> re-skins the window, every element and the exported theme table in one click. Fine-tune accent colors, surfaces, radius, glow, gradient angle and font — or override accent and background per element in the inspector.</p>`,
  },
  {
    target: '#inspector', icon: 'hash', label: 'Variables', placement: 'left',
    title: 'Variables hold the state',
    before: () => { homeWindowSettings(); state.ui.inspTab = 'vars'; refresh(); },
    html: `<p>Variables become <code>Win.Config</code> in the export. Add them here — <code>bool</code>, <code>number</code>, <code>string</code>, <code>Color3</code>, <code>KeyCode</code> or <code>list</code> (tables for Multi Select and Tag Select).</p>
      <p>Then open any control's <b>Binding</b> section and pick the variable. In Roblox the control starts from the variable's value and writes every change back.</p>`,
  },
  {
    target: '#menubar', icon: 'folder', label: 'Menus', placement: 'bottom',
    title: 'Project · Edit · View · UI · Help',
    before: () => { homeWindowSettings(); state.ui.timelineOpen = true; refresh(); },
    html: `<p>The menu bar works like any desktop design tool.</p>
      <ul><li><b>Project → New UI project</b> starts a blank canvas — drag components on and build from zero.</li><li><b>Edit</b>: undo, redo, copy, paste, duplicate, delete, select all, arrange.</li><li><b>View</b>: zoom, timeline, preview, collapse the side rails.</li><li><b>UI</b>: component browser, tabs, window, theme, sounds, variables. <b>Help</b>: this tour, shortcuts, guide.</li></ul>`,
  },
  {
    target: '#btn-export', icon: 'download', label: 'Export', placement: 'bottom',
    title: 'Export a hostable UI in one ZIP',
    before: () => { homeWindowSettings(); refresh(); },
    html: `<p><b>Export ZIP</b> bundles <code>lib/VantaUI.lua</code> (the runtime), <code>lib/UI.lua</code> (your design as Luau), <code>main.lua</code> (loader with a handler stub per control), <code>standalone.lua</code>, a landing page and a README covering GitHub hosting, Pages and the runtime API.</p>
      <p>Upload the unzipped folder to a public GitHub repo and run <code>loadstring(game:HttpGet("…/main.lua"))()</code>.</p>
      <p><b>Vanta builds the interface only</b> — the behaviour inside each handler is yours to write.</p>`,
  },
];

let layer = null;
let index = 0;
let active = false;
let resizeHandler = null;

function escHtml(s) { return s; }

function findTarget(step) {
  try { return step.target ? document.querySelector(step.target) : null; } catch { return null; }
}

function positionTip(tip, s, placement) {
  const vw = window.innerWidth, vh = window.innerHeight, m = 14, gap = 18;
  const tw = tip.offsetWidth, th = tip.offsetHeight;
  const clampX = (x) => Math.max(m, Math.min(vw - tw - m, x));
  const clampY = (y) => Math.max(m, Math.min(vh - th - m, y));
  const cands = {
    right: { x: s.x + s.w + gap, y: clampY(s.y + 8) },
    left: { x: s.x - tw - gap, y: clampY(s.y + 8) },
    bottom: { x: clampX(s.x + s.w / 2 - tw / 2), y: s.y + s.h + gap },
    top: { x: clampX(s.x + s.w / 2 - tw / 2), y: s.y - th - gap },
  };
  const order = [placement, 'bottom', 'right', 'left', 'top'].filter((p, i, a) => p && a.indexOf(p) === i);
  for (const p of order) {
    const c = cands[p];
    if (!c) continue;
    if (c.x >= m && c.y >= m && c.x + tw <= vw - m && c.y + th <= vh - m) { tip.style.left = c.x + 'px'; tip.style.top = c.y + 'px'; return; }
  }
  const c = cands.right;
  tip.style.left = clampX(c.x) + 'px';
  tip.style.top = clampY(c.y) + 'px';
}

function showStep(i) {
  if (!layer) return;
  index = Math.max(0, Math.min(STEPS.length - 1, i));
  const step = STEPS[index];
  try { step.before?.(); } catch (err) { console.warn('tour before()', err); }
  const target = findTarget(step);
  const spot = layer.querySelector('.tour-spot');
  const tip = layer.querySelector('.tour-tip');
  const last = index === STEPS.length - 1;

  tip.innerHTML = `<div class="tour-top">
      <span class="tour-ic">${icon(step.icon || 'sparkles', 17)}</span>
      <span class="tour-step-label">${escHtml(step.label || 'Step')}</span>
      <span class="tour-count">${String(index + 1).padStart(2, '0')} / ${String(STEPS.length).padStart(2, '0')}</span>
    </div>
    <div class="tour-title">${escHtml(step.title)}</div>
    <div class="tour-body">${step.html}</div>
    <div class="tour-progress"><i style="width:${((index + 1) / STEPS.length) * 100}%"></i></div>
    <div class="tour-foot">
      <button class="tour-skip" type="button" data-tour="skip">Skip tour</button>
      <span class="spacer"></span>
      <button class="tour-btn" type="button" data-tour="back" ${index === 0 ? 'disabled' : ''}>${icon('undo', 12)} Back</button>
      <button class="tour-btn primary" type="button" data-tour="next">${last ? 'Start building' : 'Next'} ${icon(last ? 'check' : 'redo', 12)}</button>
    </div>`;
  tip.style.left = '-9999px';
  tip.style.top = '0px';

  requestAnimationFrame(() => {
    if (!layer) return;
    if (target) {
      const r = target.getBoundingClientRect();
      const pad = 6;
      const s = { x: Math.max(2, r.left - pad), y: Math.max(2, r.top - pad), w: r.width + pad * 2, h: r.height + pad * 2 };
      spot.classList.remove('no-target');
      spot.style.left = s.x + 'px';
      spot.style.top = s.y + 'px';
      spot.style.width = s.w + 'px';
      spot.style.height = s.h + 'px';
      // force reflow so offsetWidth/Height are current, then place the tip
      const tw = tip.offsetWidth;
      if (tw > 0) positionTip(tip, s, step.placement || 'bottom');
    } else {
      spot.classList.add('no-target');
      spot.style.left = '0px'; spot.style.top = '0px'; spot.style.width = '0px'; spot.style.height = '0px';
      tip.style.left = Math.max(14, (window.innerWidth - tip.offsetWidth) / 2) + 'px';
      tip.style.top = Math.max(14, (window.innerHeight - tip.offsetHeight) / 2) + 'px';
    }
  });
}

export function endTour(markSeen = true) {
  if (!active) return;
  active = false;
  if (resizeHandler) window.removeEventListener('resize', resizeHandler);
  if (layer) { layer.remove(); layer = null; }
  if (markSeen) { try { localStorage.setItem(TOUR_SEEN_KEY, '1'); } catch { /* ignore */ } }
}

export function startTour(startIndex = 0) {
  if (active) endTour(false);
  layer = document.createElement('div');
  layer.className = 'tour-layer';
  layer.innerHTML = '<div class="tour-block"></div><div class="tour-spot"></div><div class="tour-tip"></div>';
  document.body.appendChild(layer);
  active = true;
  layer.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-tour]');
    if (!btn) return;
    const act = btn.dataset.tour;
    if (act === 'skip') { endTour(true); toast('Tour skipped — replay it from Help → Guided tour', { duration: 2400 }); }
    else if (act === 'back') showStep(index - 1);
    else if (act === 'next') {
      if (index >= STEPS.length - 1) {
        endTour(true);
        toast('Tour complete — you are ready to build. Try Project → New UI project.', { tone: 'good', duration: 3400 });
      } else showStep(index + 1);
    }
  });
  resizeHandler = () => { if (active) showStep(index); };
  window.addEventListener('resize', resizeHandler);
  showStep(startIndex);
}

// Capture-phase keys while the tour is open: arrows navigate, Esc leaves.
window.addEventListener('keydown', (e) => {
  if (!active) return;
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); endTour(true); }
  else if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (index >= STEPS.length - 1) endTour(true); else showStep(index + 1); }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); showStep(index - 1); }
}, true);
