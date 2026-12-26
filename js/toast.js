// js/toast.js — small transient notices for the studio itself (not the Roblox UI).

let root = null;
function ensureRoot() {
  if (!root) root = document.getElementById('toast-root');
  return root;
}

export function toast(text, opts = {}) {
  const host = ensureRoot();
  if (!host) return;
  const el = document.createElement('div');
  el.className = 'toast' + (opts.tone ? ' toast-' + opts.tone : '');
  el.innerHTML = `<span class="toast-dot"></span><span class="toast-text"></span>`;
  el.querySelector('.toast-text').textContent = text;
  host.appendChild(el);
  requestAnimationFrame(() => el.classList.add('in'));
  setTimeout(() => {
    el.classList.remove('in');
    el.classList.add('out');
    setTimeout(() => el.remove(), 320);
  }, opts.duration || 2400);
  // cap stack
  while (host.children.length > 4) host.firstElementChild.remove();
}
