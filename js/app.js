// js/app.js — studio shell: palette, structure tree, tabs, top bar, modals, export, shortcuts.

import {
  state, initState, subscribe, commit, undo, redo, select, setActiveTab, findElement,
  addElement, projectData, replaceProject, sampleProject, emptyProject, addTab,
} from './state.js';
import { COMPONENTS, COMPONENT_LIST, GROUPS, elementLabel } from './components.js';
import { icon, ICON_NAMES } from './icons.js';
import { renderCanvas, initCanvasEvents, enterPreview, exitPreview } from './canvas.js';
import { renderInspector, initInspector } from './inspector.js';
import { renderTimeline, initTimeline } from './timeline.js';
import { makeZip, downloadBlob } from './zip.js';
import {
  exportBundle, bundleSummary, generateSpecLua, generateMainLua, generateStandaloneLua, generateReadme, generateHostingPage,
} from './luagen.js';
import { RUNTIME_LUA } from './runtime-lua.js';
import { toast } from './toast.js';

const $ = (id) => document.getElementById(id);
const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));

let lastCanvasPreviewMode = false;

// ---------------------------------------------------------------------------
// palette
// ---------------------------------------------------------------------------

function renderPalette() {
  const host = $('palette');
  if (!host) return;
  const q = (state.ui.paletteSearch || '').trim().toLowerCase();
  const list = COMPONENT_LIST.filter((c) => !q || c.name.toLowerCase().includes(q) || c.type.includes(q) || c.hint.toLowerCase().includes(q));
  if (!list.length) {
    host.innerHTML = `<div style="padding:18px 6px;color:var(--s-dim);font-size:12px;line-height:1.6">No component matches “${esc(q)}”.<br>Try “slider”, “profile”, “toggle”…</div>`;
    return;
  }
  host.innerHTML = GROUPS.map((g) => {
    const items = list.filter((c) => c.group === g);
    if (!items.length) return '';
    return `<div class="pal-group"><div class="pal-title">${esc(g)}</div>${items.map((c) => `
      <button class="pal-item" type="button" draggable="true" data-add="${c.type}" title="${esc(c.hint)} — click to add, or drag onto the canvas">
        <span class="pal-ic">${icon(c.icon, 14)}</span><span class="pal-name">${esc(c.name)}</span><span class="pal-plus">${icon('plus', 13)}</span>
      </button>`).join('')}</div>`;
  }).join('');
}

function initPalette() {
  const host = $('palette');
  const search = $('palette-search');
  search.addEventListener('input', () => { state.ui.paletteSearch = search.value; renderPalette(); });
  host.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-add]');
    if (!btn) return;
    if (state.ui.preview) exitPreview();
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
  const rows = [];
  rows.push(`<div class="tree-row ${selId === 'window' ? 'sel' : ''}" data-tree="window">${icon('monitor', 13)}<span class="tr-name">Window</span><span class="tr-meta">${p.window.width}×${p.window.height}</span></div>`);
  let count = 0;
  for (const tab of p.tabs) {
    rows.push(`<div class="tree-row depth-1 ${tab.id === state.activeTabId ? 'active-tab' : ''} ${selId === 'tab:' + tab.id ? 'sel' : ''}" data-tree="tab" data-id="${tab.id}">${icon(tab.icon || 'box', 13)}<span class="tr-name">${esc(tab.name)}</span><span class="tr-meta">${tab.elements.length}</span></div>`);
    for (const el of tab.elements) {
      count++;
      const meta = COMPONENTS[el.type] || { icon: 'box' };
      rows.push(`<div class="tree-row depth-2 ${selId === 'el:' + el.id ? 'sel' : ''}" data-tree="el" data-id="${el.id}" data-tab="${tab.id}">${icon(meta.icon, 12)}<span class="tr-name">${esc(elementLabel(el))}</span>${el.anims?.length ? `<span class="tr-meta" title="animations">${'◆'.repeat(Math.min(3, el.anims.length))}</span>` : ''}</div>`);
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
    if (state.ui.preview) exitPreview();
    const kind = row.dataset.tree;
    if (kind === 'window') select('window');
    else if (kind === 'tab') { setActiveTab(row.dataset.id); select('tab:' + row.dataset.id); }
    else if (kind === 'el') {
      const id = row.dataset.tab;
      if (id && id !== state.activeTabId) setActiveTab(id);
      select('el:' + row.dataset.id);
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
    if (state.ui.preview) {
      exitPreview();
      state.ui.preview = false;
      setPreviewUi(false);
    }
    setActiveTab(id);
    select('tab:' + id);
  });
}

// ---------------------------------------------------------------------------
// canvas toolbar: zoom + preview
// ---------------------------------------------------------------------------

function setZoom(z) {
  state.ui.zoom = clamp(Math.round(z * 100) / 100, 0.4, 1.3);
  const wrap = $('stage-wrap');
  if (wrap) wrap.style.setProperty('--zoom', state.ui.zoom);
  const val = $('zoom-val');
  if (val) val.textContent = Math.round(state.ui.zoom * 100) + '%';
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
  btn.innerHTML = on ? `${icon('check', 14)} Preview on — click to exit` : `${icon('play', 14)} Interactive preview`;
  document.body.classList.toggle('preview-on', on);
}

function initCanvasToolbar() {
  $('zoom-out').addEventListener('click', () => setZoom((state.ui.zoom || 1) - 0.1));
  $('zoom-in').addEventListener('click', () => setZoom((state.ui.zoom || 1) + 0.1));
  $('zoom-fit').addEventListener('click', fitZoom);
  $('mode-btn').addEventListener('click', () => {
    if (state.ui.preview) {
      setPreviewUi(false);
      state.ui.preview = false;
      exitPreview();
      fitZoom();
    } else {
      setPreviewUi(true);
      enterPreview();
      requestAnimationFrame(() => fitZoom());
      toast('Preview mode — click controls, switch tabs, watch animations play', { duration: 2600 });
    }
  });
  let t = 0;
  window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(() => { if (!state.ui.preview) fitZoom(); }, 180); });
}

// ---------------------------------------------------------------------------
// top bar
// ---------------------------------------------------------------------------

function updateHistoryButtons() {
  const u = $('btn-undo'), r = $('btn-redo');
  if (u) u.disabled = state.history.undo.length === 0;
  if (r) r.disabled = state.history.redo.length === 0;
  const dirty = $('proj-dirty');
  if (dirty) dirty.textContent = `${state.history.undo.length ? 'edited' : 'saved'} · autosave`;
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
      if (state.ui.preview) { state.ui.preview = false; setPreviewUi(false); }
      replaceProject(proj, 'Import project');
      fitZoom();
      toast(`Imported ${proj.meta?.name || 'project'}`, { tone: 'good' });
    } catch (err) {
      toast('Could not read that file: ' + err.message, { tone: 'bad', duration: 3600 });
    }
  };
  reader.readAsText(file);
}

function initTopbar() {
  $('btn-undo').addEventListener('click', () => { if (state.ui.preview) { state.ui.preview = false; setPreviewUi(false); exitPreview(); } undo(); });
  $('btn-redo').addEventListener('click', () => { if (state.ui.preview) { state.ui.preview = false; setPreviewUi(false); exitPreview(); } redo(); });
  $('btn-import').addEventListener('click', () => $('file-json').click());
  $('file-json').addEventListener('change', (e) => {
    const f = e.target.files[0];
    if (f) importProjectJsonFile(f);
    e.target.value = '';
  });
  $('btn-json').addEventListener('click', downloadProjectJson);
  $('btn-code').addEventListener('click', openCodeModal);
  $('btn-export').addEventListener('click', openExportModal);
  $('btn-docs').addEventListener('click', openDocsModal);
  const name = $('proj-name');
  name.value = state.project.meta.name;
  name.addEventListener('input', () => {
    commit('Project name', (p) => { p.meta.name = name.value; }, { kinds: ['inspector'], coalesce: 'meta:name' });
  });

  window.addEventListener('vanta:command', (e) => {
    const cmd = e.detail?.cmd;
    if (cmd === 'export-zip') openExportModal();
    else if (cmd === 'open-code') openCodeModal();
    else if (cmd === 'export-json') downloadProjectJson();
    else if (cmd === 'import-json') $('file-json').click();
    else if (cmd === 'reset-sample') {
      state.ui.preview = false; setPreviewUi(false);
      replaceProject(sampleProject(), 'Load example');
      fitZoom();
      toast('Example project loaded — Ctrl/Cmd+Z brings your work back', { tone: 'good' });
    } else if (cmd === 'new-project') {
      state.ui.preview = false; setPreviewUi(false);
      replaceProject(emptyProject(), 'New project');
      fitZoom();
      toast('Fresh project', { tone: 'good' });
    }
  });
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

// --- code viewer -----------------------------------------------------------

const LUA_KW = new Set(['and', 'break', 'do', 'else', 'elseif', 'end', 'false', 'for', 'function', 'goto', 'if', 'in', 'local', 'nil', 'not', 'or', 'repeat', 'return', 'then', 'true', 'until', 'while', 'continue']);

function hlLuaLine(line, inBlock) {
  // minimal tokenizer; handles --[[ ]] block comments across lines via flag object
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
      if (end === -1) { out += `<span class="cm">${esc(rest)}</span>`; inBlock.on = true; inBlock.close = close; break; }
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
  codeState.files = codeFiles();
  if (tab) codeState.tab = tab;
  const file = codeState.files.find((f) => f.id === codeState.tab) || codeState.files[0];
  openModal(`<div class="modal wide">
    <div class="modal-head">
      <span class="modal-ic">${icon('code', 17)}</span>
      <div style="flex:1;min-width:0"><div class="modal-title">Generated code</div><div class="modal-sub">Live view of what the ZIP contains — ${codeState.files.length} files, ready for any Lua executor</div></div>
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
            <pre class="code-pre" style="max-height:none;padding:11px 12px;border-radius:9px;background:#070a12;border:1px solid #1c2338;font-size:10.5px;white-space:pre-wrap;word-break:break-all">loadstring(game:HttpGet("https://raw.githubusercontent.com/${esc((m.repoUser || 'USER').trim() || 'USER')}/${esc((m.repoName || 'REPO').trim() || 'REPO')}/${esc((m.branch || 'main').trim() || 'main')}/main.lua"))()</pre>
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
              • <b style="color:#dfe6ff">Live GUI in Lua</b> — every tab, element, style override, animation, sound and variable converted to Luau.<br>
              • <b style="color:#dfe6ff">Hosting guide</b> — GitHub raw, jsDelivr and GitHub Pages steps in README + a landing page.<br>
              • <b style="color:#dfe6ff">Handler stubs</b> — main.lua already contains a <code style="font-family:var(--s-mono)">Win:On(...)</code> block for each interactive element.<br>
              • <b style="color:#dfe6ff">Round trip</b> — project.json re-imports into Vanta Studio with ids intact.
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
  openModal(`<div class="modal wide">
    <div class="modal-head">
      <span class="modal-ic">${icon('rocket', 17)}</span>
      <div style="flex:1;min-width:0"><div class="modal-title">Vanta Studio — field guide</div><div class="modal-sub">Design → animate → bind variables → export a hostable Roblox UI</div></div>
      <button class="icon-btn" type="button" data-close-modal>${icon('x', 16)}</button>
    </div>
    <div class="modal-body docs">
      <div class="doc-grid">
        <div class="doc-card"><b>1 · Compose</b><span>Click or drag components from the left rail. Half-width elements pair up two per row. Drag elements on the canvas (or use the hover tools) to reorder.</span></div>
        <div class="doc-card"><b>2 · Style</b><span>Select the Window in the structure tree to reach Theme, Sounds, Variables and Project tabs. Every element has per-element style overrides.</span></div>
        <div class="doc-card"><b>3 · Animate & export</b><span>Add keyframe animations in the timeline, preview them interactively, then export a ZIP with the runtime library, your Lua and a hosting README.</span></div>
      </div>
      <h3>Designing the interface</h3>
      <ul>
        <li><b>Window</b> (click the empty canvas background or “Window” in the structure tree): title, subtitle, footer, size, sidebar width, glow, top-bar toggles, search box, profile chip, background image, toggle key.</li>
        <li><b>Tabs</b>: add with “+” in the canvas toolbar. Click a tab in the preview sidebar (or in the structure tree) to select it for renaming, icon changes, reordering and page-open animations.</li>
        <li><b>Elements</b>: 18 components across Layout, Controls, Inputs and Display. Selected elements show move / duplicate / delete tools and a <code>var · name</code> chip when bound.</li>
        <li><b>Search</b>: the window search field filters elements live in preview mode (and the runtime implements the same filter).</li>
      </ul>
      <h3>Variables & binding</h3>
      <p>Open <b>Window → Variables</b> and add entries. A variable has a name (Lua identifier), a type (<code>bool</code>, <code>number</code>, <code>string</code>, <code>Color3</code>, <code>KeyCode</code>), a default and a note. Select an element → <b>Binding &amp; events</b> → pick the variable. At runtime the control initialises from <code>Win.Config.name</code> and writes every change back into it.</p>
      <pre>Win:On("el_ab12cd", "Changed", function(value)
    print("ui_scale is now", value)
end)</pre>
      <h3>Animations & keyframes</h3>
      <ul>
        <li><b>Easy:</b> select any element, tab or the window, then click a preset (Fade In, Slide Up, Pop In, Hover Lift, Click Press, Pulse Loop, Float Loop, Glow Pulse, Sweep Loop, Spin…). Presets are real keyframes — edit them immediately.</li>
        <li><b>Advanced:</b> the timeline drawer at the bottom edits the selected animation. Add <i>tracks</i> (opacity, offset X/Y, scale, rotation, glow), click a lane to drop keyframes, drag diamonds to retime, and tune time / value / easing per key. Triggers: <code>open</code>, <code>hover</code>, <code>click</code>, <code>loop</code>.</li>
        <li><b>Play &amp; scrub</b> applies the animation to the real canvas element using the same values the Lua runtime tweens. Loop animations also run when you enter interactive preview.</li>
      </ul>
      <h3>Sounds</h3>
      <p>Window → <b>Sounds</b> sets one Roblox asset ID per slot (hover, click, toggle on/off, open, close, notification, error, success). Pick from the built-in library or paste any Roblox audio ID. The play button in the designer plays a synthetic browser tone that approximates the slot; the exported runtime plays the real asset through <code>SoundService</code>.</p>
      <h3>Interactive preview</h3>
      <p>“Interactive preview” disables editing and makes the canvas behave like the runtime: toggles flip, sliders drag, dropdowns open, keybinds capture your next key, colour swatches open your OS picker, buttons fire click animations and open animation / loop timelines run. The HUD under the window shows live variable values. Press <b>${esc(state.project.window.toggleKey)}</b> is not captured in the browser; test show/hide inside Roblox.</p>
      <h3>Export & hosting</h3>
      <ol>
        <li>Click <b>Export</b>, fill in GitHub username / repository / branch, then <b>Download .zip</b>.</li>
        <li>Create a public GitHub repo and upload every file from the ZIP (keep the <code>lib/</code> folder).</li>
        <li>Run in an executor: <code>loadstring(game:HttpGet("https://raw.githubusercontent.com/USER/REPO/BRANCH/main.lua"))()</code>.</li>
        <li>Optional: enable GitHub Pages (Settings → Pages → main / root) to publish the landing page at the ZIP’s <code>index.html</code>. The README inside the ZIP walks through all of it, plus the runtime API, theming, sounds and troubleshooting.</li>
      </ol>
      <h3>Shortcuts</h3>
      <ul>
        <li><code>Ctrl/Cmd + Z</code> undo · <code>Shift + Ctrl/Cmd + Z</code> redo · <code>Ctrl/Cmd + S</code> save project JSON · <code>Ctrl/Cmd + E</code> export</li>
        <li><code>Delete</code> removes the selected element · arrow keys nudge the selected element up/down in the flow · <code>Esc</code> leaves preview or closes a dialog</li>
      </ul>
      <div class="doc-call">Vanta builds the <b>interface</b> only. The exported <code>main.lua</code> gives every control an empty handler stub; the library never contains game logic. Your project autosaves to this browser’s localStorage after every change — use <b>Save .json</b> for a portable backup.</div>
      <h3>Runtime notes</h3>
      <ul>
        <li>The exported library is <b>VantaUI.lua</b>, a self-contained Luau runtime (~1800 lines): it builds a ScreenGui (via <code>gethui()</code> with CoreGui / PlayerGui fallbacks), lays out elements, applies themes, tweens animations, plays sounds and exposes the API in the README.</li>
        <li>Profile cards and the top-bar chip read the real Roblox user (<code>LocalPlayer.DisplayName</code>, <code>LocalPlayer.Name</code>, <code>GetUserThumbnailAsync</code>).</li>
        <li>Theme presets (Compkiller, Fluent, Gamesense, Luna, Neverlose, Obsidian, Tokyo, Informant, Abyss, Akiri, Atlas, Bracket, Center, Cerberus, Criminality, Discord, Elerium, Engo, Finity, Flux, GameSneeze, Hydra, Jan, Ligma, Linoria, Luminosity, Mercury, Octernal, Orion, PPHud, Pepsi, Rayfield, Shadow, Splix, Vanis, Venus, Void, Yun, XSX, … and more) are original style interpretations; they are not affiliated with those libraries.</li>
      </ul>
    </div>
    <div class="modal-foot"><button class="btn-s primary" type="button" data-close-modal>Got it — back to building</button></div>
  </div>`);
}

// ---------------------------------------------------------------------------
// keyboard shortcuts
// ---------------------------------------------------------------------------

function initShortcuts() {
  window.addEventListener('keydown', (e) => {
    const typing = e.target.closest && e.target.closest('input, textarea, select, [contenteditable="true"]');
    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); downloadProjectJson(); return; }
    if (mod && e.key.toLowerCase() === 'e') { e.preventDefault(); openExportModal(); return; }
    if (e.key === 'Escape') {
      if (modalOpen()) { closeModal(); return; }
      if (state.ui.preview) { state.ui.preview = false; setPreviewUi(false); exitPreview(); return; }
      if (typing) { e.target.blur(); return; }
      select('window');
      return;
    }
    if (typing || modalOpen()) return;
    if (mod && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (state.ui.preview) { state.ui.preview = false; setPreviewUi(false); exitPreview(); }
      if (e.shiftKey) redo(); else undo();
      return;
    }
    if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
    if (state.ui.preview) return;
    if (state.selectedId.startsWith('el:')) {
      const id = state.selectedId.slice(3);
      const hit = findElement(id);
      if (!hit) return;
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); window.dispatchEvent(new CustomEvent('vanta:delete-selected')); return; }
      if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); window.dispatchEvent(new CustomEvent('vanta:move-selected', { detail: { dir: -1 } })); return; }
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); window.dispatchEvent(new CustomEvent('vanta:move-selected', { detail: { dir: 1 } })); return; }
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
}

function boot() {
  initState();
  initCanvasEvents();

  subscribe((kinds) => onRender(kinds));

  initPalette();
  initStructure();
  initTabs();
  initCanvasToolbar();
  initTopbar();
  initInspector();
  initTimeline();
  initShortcuts();

  window.addEventListener('vanta:delete-selected', () => {
    const id = state.selectedId.slice(3);
    import('./state.js').then((m) => m.deleteElement(id));
  });
  window.addEventListener('vanta:move-selected', (e) => {
    const id = state.selectedId.slice(3);
    import('./state.js').then((m) => m.moveElement(id, e.detail.dir));
  });

  $('tab-add').addEventListener('click', () => {
    if (state.ui.preview) { state.ui.preview = false; setPreviewUi(false); exitPreview(); }
    addTab();
    toast('Tab added — rename it in the inspector', { duration: 1600 });
  });

  renderPalette();
  renderInspector();
  renderStructure();
  renderTabs();
  renderTimeline();
  renderCanvas();
  updateHistoryButtons();
  requestAnimationFrame(() => fitZoom());

  document.body.classList.add('ready');
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
