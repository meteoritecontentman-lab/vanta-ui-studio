// js/agent-config.js — agent settings kept in this browser's localStorage only.

const KEY = 'vanta.agent.config.v1';

export function defaultConfig() {
  return {
    provider: 'anthropic',
    model: 'claude-sonnet-4-5',
    apiKey: '',
    baseUrl: 'https://api.openai.com/v1',
    anthropicUrl: 'https://api.anthropic.com/v1/messages',
    wsUrl: 'ws://127.0.0.1:4877',
  };
}

export function getConfig() {
  const base = defaultConfig();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return base;
    const data = JSON.parse(raw);
    return { ...base, ...(data && typeof data === 'object' ? data : {}) };
  } catch { return base; }
}

export function saveConfig(cfg) {
  try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch { /* ignore */ }
}
