// js/timeline.js — keyframe / animation editor drawer.

import { state, selectedNode, commit, emit, currentAnim, addAnimToSelected, removeAnim } from './state.js';
import { icon } from './icons.js';
import { ANIM_PRESETS, ANIM_TRIGGERS } from './presets.js';
import { playDOMAnim, applyAnimAt, valueAt, animDuration, clearAnimStyles, PROP_DEFAULTS } from './anim.js';
import { elementDom, targetDomFor } from './canvas.js';

const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));

const PROPS = {
  opacity: { label: 'Opacity', min: 0, max: 1, step: 0.01 },
  offsetX: { label: 'Offset X (px)', min: -200, max: 200, step: 1 },
  offsetY: { label: 'Offset Y (px)', min: -200, max: 200, step: 1 },
  scale: { label: 'Scale', min: 0.2, max: 3, step: 0.01 },
  rotation: { label: 'Rotation (deg)', min: -360, max: 360, step: 1 },
  glow: { label: 'Glow (0–1)', min: 0, max: 1, step: 0.01 },
};
const EASINGS = ['Linear', 'SineIn', 'SineOut', 'SineInOut', 'QuadIn', 'QuadOut', 'QuadInOut', 'CubicIn', 'CubicOut', 'CubicInOut', 'QuartOut', 'ExpoOut', 'BackIn', 'BackOut', 'ElasticOut', 'BounceOut'];
const triggerLabel = (t) => ANIM_TRIGGERS.find((x) => x.id === t)?.label || t;

let root = null;
let drag = null;
let playing = null;
let rafId = 0;
let suppressClickUntil = 0;

function round(n, p = 2) { const m = 10 ** p; return Math.round(n * m) / m; }
function durOf(anim) { return animDuration(anim); }

function tickMarks(dur) {
  const ticks = 4;
  let html = '';
  for (let i = 0; i <= ticks; i++) {
    const p = (i / ticks) * 100;
    html += `<span class="tl-tick" style="left:${p}%">${((dur * i) / ticks).toFixed(dur < 1 ? 2 : 1)}s</span>`;
  }
  return html;
}

function keyEditorHTML(anim, ui) {
  const sel = ui.keySel;
  const track = sel && anim.tracks[sel.track];
  const key = track && track.keys[sel.key];
  if (!track || !key) {
    return `<div class="tl-ke-title">Selection</div>
      <div class="tl-ke-empty">Click a lane to drop a keyframe.<br>Drag diamonds to retime them.<br>Select a key to edit value and easing here.</div>
      <div class="tl-meta" style="margin-top:14px">Easing on a key controls the segment from that key to the next one. The last key's easing is used when a hover animation plays in reverse.</div>`;
  }
  const meta = PROPS[track.prop] || PROPS.opacity;
  const dur = durOf(anim);
  return `<div class="tl-ke-title">Keyframe</div>
    <div class="tl-ke-prop">${esc(meta.label)}</div>
    <div class="tl-field"><label>Time <b>${Number(key.t).toFixed(2)}s</b></label>
      <div class="tl-slider-row"><input type="range" data-key-field="t" min="0" max="${dur}" step="0.01" value="${key.t}"><input type="number" data-key-field="t" min="0" max="${dur}" step="0.01" value="${round(key.t, 2)}"></div></div>
    <div class="tl-field"><label>Value <b>${round(key.v, 3)}</b></label>
      <div class="tl-slider-row"><input type="range" data-key-field="v" min="${meta.min}" max="${meta.max}" step="${meta.step}" value="${key.v}"><input type="number" data-key-field="v" min="${meta.min}" max="${meta.max}" step="${meta.step}" value="${round(key.v, 3)}"></div></div>
    <div class="tl-field"><label>Easing to next key</label>
      <select data-key-field="ease" style="width:100%;height:28px;border-radius:7px;border:1px solid var(--s-line2);background:#181816;font-size:11.5px;padding:0 8px">${EASINGS.map((e) => `<option ${e === (key.ease || 'QuadOut') ? 'selected' : ''}>${e}</option>`).join('')}</select></div>
    <button class="tl-btn danger" type="button" data-tl-act="del-key" style="width:100%;justify-content:center">${icon('trash', 12)} Delete keyframe</button>`;
}

export function renderTimeline() {
  root = document.getElementById('timeline-drawer');
  if (!root) return;
  const ui = state.ui;
  const node = selectedNode();
  const anims = node.node?.anims || [];
  const cur = currentAnim(node.node);
  root.classList.toggle('closed', !ui.timelineOpen);

  const toggleBtn = `<button class="tl-btn tl-toggle-btn" type="button" data-tl-act="toggle-drawer" title="${ui.timelineOpen ? 'Collapse timeline' : 'Expand timeline'}">${icon(ui.timelineOpen ? 'chevron' : 'arrowUp', 13)} ${ui.timelineOpen ? 'Hide' : 'Timeline'}</button>`;

  if (!cur) {
    root.innerHTML = `<div class="tl-head">
        <span class="tl-title">${icon('play', 13)} Timeline <span style="color:var(--s-dim);font-weight:500;text-transform:none;letter-spacing:0">· ${esc(node.title)}</span></span>
        <span class="spacer"></span>${toggleBtn}
      </div>
      <div class="tl-body"><div class="tl-tracks"><div class="tl-empty">
        <b>No animations on ${esc(node.title)} yet</b>
        <span>Pick a one-click preset — it becomes editable keyframes immediately.</span>
        <div class="preset-row">${ANIM_PRESETS.map((p) => `<button class="preset-chip" type="button" data-tl-act="preset-add" data-id="${p.id}">${esc(p.name)}</button>`).join('')}</div>
        <span style="font-size:10.5px;color:var(--s-dim)">Advanced mode: add tracks, drag diamonds, per-key easing. Play it on the live canvas.</span>
      </div></div></div>`;
    return;
  }

  const dur = durOf(cur);
  const playhead = clamp(Number(ui.playhead) || 0, 0, dur);
  const selKey = ui.keySel;
  const usedProps = new Set(cur.tracks.map((t) => t.prop));
  const freeProps = Object.keys(PROPS).filter((p) => !usedProps.has(p));

  const animOptions = anims.map((a) => `<option value="${a.id}" ${a.id === cur.id ? 'selected' : ''}>${esc(a.name || 'Animation')} (${triggerLabel(a.trigger)})</option>`).join('');

  const head = `<div class="tl-head">
      <span class="tl-title">${icon('play', 13)} Timeline</span>
      <select data-tl-anim-select title="Active animation">${animOptions}</select>
      <input type="text" data-anim-field="name" value="${esc(cur.name || '')}" title="Animation name" spellcheck="false">
      <select data-anim-field="trigger" title="Trigger">${ANIM_TRIGGERS.map((t) => `<option value="${t.id}" ${t.id === (cur.trigger || 'open') ? 'selected' : ''}>${esc(t.label)}</option>`).join('')}</select>
      <span class="tl-meta">duration</span><input type="number" data-anim-field="duration" min="0.05" max="20" step="0.05" value="${round(Number(cur.duration) || 0.5, 2)}" title="Duration (seconds)">
      <span class="tl-meta">delay</span><input type="number" data-anim-field="delay" min="0" max="10" step="0.05" value="${round(Number(cur.delay) || 0, 2)}" title="Delay (seconds)">
      <button class="tl-btn play" type="button" data-tl-act="play">${icon('play', 12)} Play</button>
      <button class="tl-btn" type="button" data-tl-act="stop">${icon('x', 12)} Stop</button>
      <input type="range" data-tl-scrub min="0" max="${dur}" step="0.01" value="${playhead}" title="Scrub" style="width:92px">
      <select data-tl-newtrack title="Add a track">${freeProps.length ? freeProps.map((p) => `<option value="${p}">${PROPS[p].label}</option>`).join('') : '<option value="">All tracks used</option>'}</select>
      <button class="tl-btn" type="button" data-tl-act="add-track" ${freeProps.length ? '' : 'disabled'}>${icon('plus', 12)} Track</button>
      <button class="tl-btn danger" type="button" data-tl-act="del-anim">${icon('trash', 12)} Delete anim</button>
      ${toggleBtn}
    </div>`;

  const rows = cur.tracks.length ? cur.tracks.map((tr, ti) => {
    const meta = PROPS[tr.prop] || PROPS.opacity;
    const keys = (tr.keys || []).map((k, ki) => {
      const selected = selKey && selKey.track === ti && selKey.key === ki;
      const left = clamp((Number(k.t) / dur) * 100, 0, 100);
      return `<button type="button" class="kf ${selected ? 'sel' : ''}" data-track="${ti}" data-key="${ki}" style="left:${left}%" title="${esc(meta.label)} · t=${round(k.t, 2)}s · v=${round(k.v, 3)} · ${esc(k.ease || 'QuadOut')}"></button>`;
    }).join('');
    return `<div class="tl-track-row">
        <div class="tl-track-name"><span class="tn">${esc(meta.label)}</span><button class="tl-track-del" type="button" data-tl-act="del-track" data-track="${ti}" title="Remove track">${icon('x', 11)}</button></div>
        <div class="tl-lane" data-track="${ti}">${keys}<div class="tl-playhead" style="left:${(playhead / dur) * 100}%"></div></div>
      </div>`;
  }).join('') : `<div class="tl-meta" style="padding:14px 2px">No tracks yet. Add one from the selector in the header, then click its lane to place keyframes.</div>`;

  const body = `<div class="tl-body">
      <div class="tl-tracks">
        <div class="tl-ruler-row"><div class="tl-name-col">${dur.toFixed(2)}s · ${cur.tracks.length} track${cur.tracks.length === 1 ? '' : 's'} · ${(cur.tracks.reduce((n, t) => n + (t.keys || []).length, 0))} keys</div>
          <div class="tl-lane-col"><div class="tl-ruler">${tickMarks(dur)}</div></div></div>
        ${rows}
      </div>
      <div class="tl-key-editor">${keyEditorHTML(cur, ui)}</div>
    </div>`;

  root.innerHTML = head + body;
}

// ---------------------------------------------------------------------------
// live preview helpers
// ---------------------------------------------------------------------------

function previewAt(t) {
  const node = selectedNode();
  const anim = currentAnim(node.node);
  const target = targetDomFor(node.node, node.kind);
  if (!anim || !target) return;
  applyAnimAt(target, anim, clamp(t, 0, durOf(anim)));
}

function updatePlayheads() {
  if (!root) return;
  const node = selectedNode();
  const anim = currentAnim(node.node);
  if (!anim) return;
  const dur = durOf(anim);
  const pct = (clamp(Number(state.ui.playhead) || 0, 0, dur) / dur) * 100;
  root.querySelectorAll('.tl-playhead').forEach((el) => { el.style.left = pct + '%'; });
  const scrub = root.querySelector('[data-tl-scrub]');
  if (scrub) scrub.value = String(clamp(Number(state.ui.playhead) || 0, 0, dur));
}

function stopPlaying(clearTarget = true) {
  if (playing) {
    try { playing.cancel(); } catch { /* noop */ }
    playing = null;
  }
  cancelAnimationFrame(rafId);
  if (clearTarget) {
    const node = selectedNode();
    const target = targetDomFor(node.node, node.kind);
    if (target) clearAnimStyles(target);
  }
}

function playCurrent() {
  const node = selectedNode();
  const anim = currentAnim(node.node);
  const target = targetDomFor(node.node, node.kind);
  if (!anim || !target) return;
  stopPlaying(false);
  clearAnimStyles(target);
  const dur = durOf(anim);
  const loop = (anim.trigger || 'open') === 'loop';
  const delay = Number(anim.delay) || 0;
  state.ui.playhead = 0;
  playing = playDOMAnim(target, anim, { loop, onDone: () => { playing = null; state.ui.playhead = dur; updatePlayheads(); } });
  const t0 = performance.now();
  const tick = (now) => {
    if (!playing) return;
    let t = (now - t0) / 1000 - delay;
    t = Math.max(0, t);
    if (loop) t = t % dur; else t = Math.min(dur, t);
    state.ui.playhead = t;
    updatePlayheads();
    if (loop || t < dur) rafId = requestAnimationFrame(tick);
  };
  rafId = requestAnimationFrame(tick);
}

// ---------------------------------------------------------------------------
// mutations
// ---------------------------------------------------------------------------

function currentContext() {
  const node = selectedNode();
  const anim = currentAnim(node.node);
  return { node, anim };
}

function mutateAnim(label, fn, coalesce = '') {
  const { node, anim } = currentContext();
  if (!anim) return;
  commit(label, () => fn(anim, state.project), { kinds: ['inspector', 'timeline'], coalesce });
}

function addTrack(prop) {
  const { anim } = currentContext();
  if (!anim || !prop || !PROPS[prop]) return;
  if (anim.tracks.some((t) => t.prop === prop)) return;
  const dur = durOf(anim);
  const v = PROP_DEFAULTS[prop] ?? 0;
  mutateAnim('Add track', (a) => { a.tracks.push({ prop, keys: [{ t: 0, v, ease: 'QuadOut' }, { t: dur, v, ease: 'QuadOut' }] }); });
  root.querySelector('[data-tl-newtrack]')?.blur();
}

function addKeyAt(trackIndex, t) {
  const { anim } = currentContext();
  const track = anim?.tracks?.[trackIndex];
  if (!track) return;
  const meta = PROPS[track.prop] || PROPS.opacity;
  let v = valueAt(track, t);
  v = clamp(round(v, 4), meta.min, meta.max);
  track.keys.push({ t: round(t, 2), v, ease: 'QuadOut' });
  state.ui.keySel = { track: trackIndex, key: track.keys.length - 1 };
  state.ui.playhead = round(t, 2);
  commit('Add keyframe', () => { /* mutated above */ }, { kinds: ['inspector', 'timeline'] });
  previewAt(t);
}

function deleteKey() {
  const { anim } = currentContext();
  const sel = state.ui.keySel;
  if (!anim || !sel) return;
  const track = anim.tracks[sel.track];
  if (!track) return;
  commit('Delete keyframe', () => { track.keys.splice(sel.key, 1); }, { kinds: ['inspector', 'timeline'] });
  state.ui.keySel = null;
  emit('inspector', 'timeline');
}

// ---------------------------------------------------------------------------
// events
// ---------------------------------------------------------------------------

function onClick(e) {
  if (!root) return;
  const actEl = e.target.closest('[data-tl-act]');
  const { node, anim } = currentContext();
  if (actEl) {
    const act = actEl.dataset.tlAct;
    if (act === 'toggle-drawer') { state.ui.timelineOpen = !state.ui.timelineOpen; stopPlaying(); emit('timeline'); return; }
    if (act === 'preset-add') { state.ui.timelineOpen = true; addAnimToSelected(actEl.dataset.id); return; }
    if (act === 'play') { playCurrent(); return; }
    if (act === 'stop') { stopPlaying(true); return; }
    if (act === 'del-anim') { if (anim) { stopPlaying(); removeAnim(node.node, anim.id); state.ui.animId = null; state.ui.keySel = null; emit('inspector', 'timeline'); } return; }
    if (act === 'add-track') { addTrack(root.querySelector('[data-tl-newtrack]')?.value); return; }
    if (act === 'del-track') { const ti = Number(actEl.dataset.track); mutateAnim('Remove track', (a) => { a.tracks.splice(ti, 1); }); state.ui.keySel = null; emit('inspector', 'timeline'); return; }
    if (act === 'del-key') { deleteKey(); return; }
    return;
  }
  if (e.target.closest('.kf')) return;
  const lane = e.target.closest('.tl-lane');
  if (lane) {
    if (performance.now() < suppressClickUntil) return;
    if (!anim) return;
    if (state.ui.playingAuto) return;
    const ti = Number(lane.dataset.track);
    const rect = lane.getBoundingClientRect();
    const frac = clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 1);
    const t = round(frac * durOf(anim), 2);
    addKeyAt(ti, t);
  }
}

function onInput(e) {
  const t = e.target;
  const { node, anim } = currentContext();
  if (!anim) return;

  if (t.dataset.tlScrub !== undefined) {
    stopPlaying(false);
    state.ui.playhead = Number(t.value) || 0;
    previewAt(state.ui.playhead);
    updatePlayheads();
    return;
  }
  if (t.dataset.animField) {
    const f = t.dataset.animField;
    // Header fields commit without re-rendering the timeline, so focus and caret stay put.
    if (f === 'duration') {
      const v = clamp(Number(t.value) || 0.05, 0.05, 60);
      commit('Duration', () => { anim.duration = v; }, { kinds: ['inspector'], coalesce: 'anim:dur:' + anim.id });
      return;
    }
    if (f === 'delay') {
      const v = clamp(Number(t.value) || 0, 0, 30);
      commit('Delay', () => { anim.delay = v; }, { kinds: ['inspector'], coalesce: 'anim:delay:' + anim.id });
      return;
    }
    if (f === 'name') {
      commit('Animation name', () => { anim.name = t.value; }, { kinds: ['inspector'], coalesce: 'anim:name:' + anim.id });
      return;
    }
  }
  if (t.dataset.keyField) {
    const sel = state.ui.keySel;
    const track = sel && anim.tracks[sel.track];
    const key = track && track.keys[sel.key];
    if (!key) return;
    const f = t.dataset.keyField;
    if (f === 't') {
      const dur = durOf(anim);
      const v = clamp(Number(t.value) || 0, 0, dur);
      key.t = round(v, 2);
      commit('Move keyframe', () => {}, { kinds: [], coalesce: 'kf:t:' + anim.id + ':' + sel.track + ':' + sel.key });
      state.ui.playhead = key.t;
      previewAt(key.t);
    } else if (f === 'v') {
      const meta = PROPS[track.prop] || PROPS.opacity;
      key.v = clamp(Number(t.value) || 0, meta.min, meta.max);
      commit('Key value', () => {}, { kinds: [], coalesce: 'kf:v:' + anim.id + ':' + sel.track + ':' + sel.key });
      previewAt(state.ui.playhead);
    }
    // mirror inputs + keyframe DOM with the same field
    const sameFields = root.querySelectorAll(`[data-key-field="${f}"]`);
    sameFields.forEach((o) => { if (o !== t) o.value = t.value; });
    const kf = root.querySelector(`.kf[data-track="${sel.track}"][data-key="${sel.key}"]`);
    if (kf && f === 't') kf.style.left = clamp((key.t / durOf(anim)) * 100, 0, 100) + '%';
    if (kf) kf.title = `t=${round(key.t, 2)}s · v=${round(key.v, 3)}`;
  }
}

function onChange(e) {
  const t = e.target;
  const { anim } = currentContext();
  if (!anim) return;
  if (t.dataset.animField === 'trigger') {
    mutateAnim('Trigger', (a) => { a.trigger = t.value; a.loop = (t.value === 'loop'); });
    emit('inspector', 'timeline');
    return;
  }
  if (t.dataset.tlAnimSelect !== undefined) {
    state.ui.animId = t.value;
    state.ui.keySel = null;
    state.ui.playhead = 0;
    emit('inspector', 'timeline');
    return;
  }
  if (t.dataset.keyField === 'ease') {
    const sel = state.ui.keySel;
    const track = sel && anim.tracks[sel.track];
    const key = track && track.keys[sel.key];
    if (!key) return;
    key.ease = t.value;
    commit('Key easing', () => {}, { kinds: ['inspector', 'timeline'] });
    previewAt(state.ui.playhead);
    return;
  }
  if (t.dataset.keyField === 't' || t.dataset.keyField === 'v') {
    emit('inspector', 'timeline');
    return;
  }
  if (t.dataset.animField === 'duration') {
    emit('inspector', 'timeline');
    return;
  }
}

function onPointerDown(e) {
  const kf = e.target.closest('.kf');
  if (!kf || !root.contains(kf)) return;
  e.preventDefault();
  suppressClickUntil = performance.now() + 140;
  const { anim } = currentContext();
  if (!anim) return;
  const ti = Number(kf.dataset.track);
  const ki = Number(kf.dataset.key);
  state.ui.keySel = { track: ti, key: ki };
  const key = anim.tracks[ti]?.keys?.[ki];
  if (!key) return;
  state.ui.playhead = Number(key.t) || 0;
  stopPlaying(false);
  emit('inspector', 'timeline');
  previewAt(state.ui.playhead);
  drag = { ti, ki };
  window.addEventListener('pointermove', onKeyDragMove);
  window.addEventListener('pointerup', onKeyDragUp, { once: true });
}

function onKeyDragMove(e) {
  if (!drag) return;
  const { anim } = currentContext();
  if (!anim) return;
  const lane = root.querySelector(`.tl-lane[data-track="${drag.ti}"]`);
  const key = anim.tracks[drag.ti]?.keys?.[drag.ki];
  if (!lane || !key) return;
  const rect = lane.getBoundingClientRect();
  const dur = durOf(anim);
  const frac = clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 1);
  key.t = round(frac * dur, 2);
  state.ui.keySel = { track: drag.ti, key: drag.ki };
  state.ui.playhead = key.t;
  commit('Move keyframe', () => {}, { kinds: ['timeline'], coalesce: 'kf:drag:' + anim.id + ':' + drag.ti + ':' + drag.ki });
  previewAt(key.t);
}

function onKeyDragUp() {
  window.removeEventListener('pointermove', onKeyDragMove);
  drag = null;
  suppressClickUntil = performance.now() + 140;
  emit('inspector', 'timeline');
}

export function initTimeline() {
  root = document.getElementById('timeline-drawer');
  if (!root) return;
  root.addEventListener('click', onClick);
  root.addEventListener('input', onInput);
  root.addEventListener('change', onChange);
  root.addEventListener('pointerdown', onPointerDown);
}
