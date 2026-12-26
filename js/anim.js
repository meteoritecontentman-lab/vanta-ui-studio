// js/anim.js — easing + DOM animation playback for the designer preview and timeline.

const EASE_STYLES = {
  Linear: (t) => t,
  Sine: (t) => 1 - Math.cos((t * Math.PI) / 2),
  Quad: (t) => t * t,
  Cubic: (t) => t * t * t,
  Quart: (t) => t * t * t * t,
  Quint: (t) => t * t * t * t * t,
  Expo: (t) => (t === 0 ? 0 : Math.pow(2, 10 * t - 10)),
  Back: (t) => { const c1 = 1.70158, c3 = c1 + 1; return c3 * t * t * t - c1 * t * t; },
  Elastic: (t) => (t === 0 ? 0 : t === 1 ? 1 : -Math.pow(2, 10 * t - 10) * Math.sin((t * 10 - 10.75) * ((2 * Math.PI) / 3))),
  Bounce: (t) => {
    const n1 = 7.5625, d1 = 2.75;
    if (t < 1 / d1) return n1 * t * t;
    if (t < 2 / d1) return n1 * (t -= 1.5 / d1) * t + 0.75;
    if (t < 2.5 / d1) return n1 * (t -= 2.25 / d1) * t + 0.9375;
    return n1 * (t -= 2.625 / d1) * t + 0.984375;
  },
};

const cache = new Map();
export function easeFn(name) {
  const key = name || 'QuadOut';
  if (cache.has(key)) return cache.get(key);
  if (key === 'Linear') { const f = (t) => t; cache.set(key, f); return f; }
  const m = /^([A-Za-z]+?)(InOut|Out|In)$/.exec(key) || [];
  const style = EASE_STYLES[m[1]] || EASE_STYLES.Quad;
  const dir = m[2] || 'Out';
  let f;
  if (dir === 'In') f = style;
  else if (dir === 'Out') f = (t) => 1 - style(1 - t);
  else f = (t) => (t < 0.5 ? style(t * 2) / 2 : 1 - style((1 - t) * 2) / 2);
  cache.set(key, f);
  return f;
}

export const ANIM_DOM_PROPS = ['opacity', 'offsetX', 'offsetY', 'scale', 'rotation', 'glow'];
export const PROP_DEFAULTS = { opacity: 1, offsetX: 0, offsetY: 0, scale: 1, rotation: 0, glow: 0 };

export function sortedKeys(track) {
  return [...(track.keys || [])].sort((a, b) => a.t - b.t);
}

/** Value of a track at time t (seconds), with per-key easing on the outgoing segment. */
export function valueAt(track, t) {
  const keys = sortedKeys(track);
  if (!keys.length) return PROP_DEFAULTS[track.prop] ?? 0;
  if (t <= keys[0].t) return keys[0].v;
  const last = keys[keys.length - 1];
  if (t >= last.t) return last.v;
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1];
    if (t >= a.t && t <= b.t) {
      const span = Math.max(1e-6, b.t - a.t);
      const u = (t - a.t) / span;
      const e = easeFn(a.ease || 'QuadOut')(Math.max(0, Math.min(1, u)));
      return a.v + (b.v - a.v) * e;
    }
  }
  return last.v;
}

export function animDuration(anim) {
  let d = Number(anim.duration) || 0;
  for (const tr of anim.tracks || []) for (const k of tr.keys || []) d = Math.max(d, Number(k.t) || 0);
  return Math.max(0.05, d);
}

export function reverseAnim(anim) {
  const dur = animDuration(anim);
  return {
    ...anim,
    tracks: (anim.tracks || []).map((tr) => ({
      ...tr,
      keys: (tr.keys || []).map((k) => ({ ...k, t: Math.max(0, dur - k.t) })).sort((a, b) => a.t - b.t),
    })),
  };
}

/** Apply sampled values of an animation at time t directly onto a DOM element. */
export function applyAnimAt(el, anim, t) {
  for (const track of anim.tracks || []) {
    const v = valueAt(track, t);
    applyProp(el, track.prop, v);
  }
}

export function applyProp(el, prop, v) {
  switch (prop) {
    case 'opacity': el.style.opacity = String(Math.max(0, Math.min(1, v))); break;
    case 'offsetX': el.style.translate = `${v}px ${el.dataset.animY || 0}px`; el.dataset.animX = String(v); break;
    case 'offsetY': el.style.translate = `${el.dataset.animX || 0}px ${v}px`; el.dataset.animY = String(v); break;
    case 'scale': el.style.scale = String(v); break;
    case 'rotation': el.style.rotate = `${v}deg`; break;
    case 'glow': el.style.setProperty('--glow-live', String(v)); break;
    default: break;
  }
}

export function clearAnimStyles(el) {
  el.style.opacity = '';
  el.style.translate = '';
  el.style.scale = '';
  el.style.rotate = '';
  el.style.removeProperty('--glow-live');
  delete el.dataset.animX; delete el.dataset.animY;
}

// Per-element map of running animations keyed by animation id so loops and one-shots coexist.
const running = new WeakMap();
function slots(el) {
  let m = running.get(el);
  if (!m) { m = new Map(); running.set(el, m); }
  return m;
}

/**
 * Play an animation on a DOM element. Returns a handle { cancel }.
 * opts.reverse reverses keyframes, opts.loop repeats until cancelled, opts.delay extra delay (s).
 */
export function playDOMAnim(el, rawAnim, opts = {}) {
  if (!el || !rawAnim) return { cancel() {} };
  const key = rawAnim.id || 'anon';
  const map = slots(el);
  const prev = map.get(key);
  if (prev) prev.cancel();
  const anim = opts.reverse ? reverseAnim(rawAnim) : rawAnim;
  const dur = animDuration(anim);
  const delay = (Number(anim.delay) || 0) + (opts.delay || 0);
  const start = performance.now() + delay * 1000;
  let raf = 0;
  let cancelled = false;
  const token = {
    cancel() {
      cancelled = true;
      cancelAnimationFrame(raf);
      if (map.get(key) === token) map.delete(key);
    },
  };
  map.set(key, token);

  let loopStart = start;
  function frame(now) {
    if (cancelled) return;
    let t = (now - loopStart) / 1000;
    if (t < 0) t = 0;
    if (t > dur) t = dur;
    applyAnimAt(el, anim, t);
    if (now - loopStart >= dur * 1000) {
      if (opts.loop && !cancelled) {
        // Restart in place so the same handle still cancels the loop.
        loopStart = now + Math.max(0, Number(anim.delay) || 0) * 1000;
        applyAnimAt(el, anim, 0);
        raf = requestAnimationFrame(frame);
        return;
      }
      if (opts.clearOnEnd) {
        // Only wipe styles if nothing else is still animating this element.
        if (!map.size || (map.size === 1 && map.get(key) === token)) clearAnimStyles(el);
      }
      if (map.get(key) === token) map.delete(key);
      if (opts.onDone) opts.onDone();
      return;
    }
    raf = requestAnimationFrame(frame);
  }
  // Apply the first frame immediately so delayed animations still start from their first key.
  applyAnimAt(el, anim, 0);
  raf = requestAnimationFrame(frame);
  return token;
}

/** Play all animations on a node that match a trigger. */
export function playTrigger(el, node, trigger, opts = {}) {
  if (!el || !node || !node.anims) return;
  for (const anim of node.anims) {
    if ((anim.trigger || 'open') === trigger) {
      playDOMAnim(el, anim, { loop: trigger === 'loop', ...opts });
    }
  }
}

export function stopAnims(el) {
  if (!el) return;
  const map = running.get(el);
  if (map) { for (const t of [...map.values()]) t.cancel(); map.clear(); }
  clearAnimStyles(el);
}
