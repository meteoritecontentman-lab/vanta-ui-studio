// js/sfx.js — WebAudio synthetic previews for Roblox UI sound slots.
// Roblox audio assets only play inside Roblox; these tones approximate the slot so you can audition timing.

let ctx = null;
function audio() {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

export function synth(cfg) {
  const c = audio();
  if (!c || !cfg) return;
  try {
    const now = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = cfg.w || 'sine';
    osc.frequency.setValueAtTime(Math.max(30, cfg.f || 600), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, cfg.to || cfg.f || 600), now + (cfg.d || 0.08));
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, (cfg.g || 0.08) * 0.9), now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + (cfg.d || 0.08) + 0.04);
    osc.connect(gain).connect(c.destination);
    osc.start(now);
    osc.stop(now + (cfg.d || 0.08) + 0.08);
  } catch { /* audio unavailable */ }
}

export const SLOT_SYNTH = {
  hover: { f: 980, to: 1150, d: 0.05, g: 0.04, w: 'sine' },
  click: { f: 620, to: 380, d: 0.07, g: 0.08, w: 'triangle' },
  toggleOn: { f: 520, to: 820, d: 0.09, g: 0.07, w: 'triangle' },
  toggleOff: { f: 700, to: 380, d: 0.09, g: 0.07, w: 'triangle' },
  open: { f: 280, to: 620, d: 0.22, g: 0.07, w: 'sine' },
  close: { f: 520, to: 200, d: 0.2, g: 0.07, w: 'sine' },
  notify: { f: 520, to: 780, d: 0.16, g: 0.07, w: 'sine' },
  error: { f: 200, to: 120, d: 0.2, g: 0.1, w: 'sawtooth' },
  success: { f: 520, to: 1040, d: 0.22, g: 0.07, w: 'sine' },
};

export function previewSlot(slot) {
  if (slot && slot.synth) synth(slot.synth);
  else if (slot && slot.key && SLOT_SYNTH[slot.key]) synth(SLOT_SYNTH[slot.key]);
}
