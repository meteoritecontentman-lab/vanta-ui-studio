// js/agent.js — Agent panel: live activity feed, MCP bridge client, and built-in AI copilot.
// External AIs (Claude Desktop / Claude Code / Cursor / any MCP client) reach the studio through
// mcp/vanta-mcp.mjs, which relays tool calls to this page over WebSocket. The copilot talks to
// Anthropic or any OpenAI-compatible endpoint directly from the browser using the same tools.

import { state, selectMany, setActiveTab, findElement } from './state.js';
import { icon } from './icons.js';
import { TOOL_DEFS, anthropicTools, openaiTools, AGENT_SYSTEM_PROMPT, SUGGESTIONS } from './agent-schema.js';
import { executeTool, onAgentEvent } from './agent-tools.js';
import { getConfig, saveConfig, defaultConfig } from './agent-config.js';

const $ = (id) => document.getElementById(id);
const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const TOOL_BY_NAME = Object.fromEntries(TOOL_DEFS.map((t) => [t.name, t]));

let cfg = defaultConfig();
let panelEl = null;
let panelOpen = false;
let activeTab = 'activity';
let activity = [];
let pendingCalls = 0;
let copilotRunning = false;
let abortCtrl = null;

// chat model (rendered only when the Chat tab is active)
let chatView = [];
const anthropicHistory = [];
const openaiHistory = [];

// bridge
let ws = null;
let wsState = 'idle'; // idle | connecting | open | closed | error
let wsError = '';
let bridgeWanted = false;
let reconnectTimer = 0;

const STATUS_KEY = 'vanta.agent.status';

// ---------------------------------------------------------------------------
// config + status
// ---------------------------------------------------------------------------

function providerLabel() {
  if (cfg.provider === 'anthropic') return `Claude · ${cfg.model || 'claude-sonnet-4-5'}`;
  return `OpenAI-compatible · ${cfg.model || 'gpt-4.1'}`;
}

export function agentStatus() {
  return {
    open: panelOpen,
    ws: wsState,
    bridge: wsState === 'open',
    provider: cfg.provider,
    apiKey: !!cfg.apiKey,
    model: cfg.model,
    busy: copilotRunning || pendingCalls > 0,
    pendingCalls,
    copilotRunning,
  };
}

function broadcastStatus() {
  const st = agentStatus();
  try { window.dispatchEvent(new CustomEvent('vanta:agent-status', { detail: st })); } catch { /* ignore */ }
  try { localStorage.setItem(STATUS_KEY, JSON.stringify({ ws: wsState, hasKey: !!cfg.apiKey, provider: cfg.provider })); } catch { /* ignore */ }
  updateHeader();
}

function headerSub() {
  const bits = [];
  if (wsState === 'open') bits.push('MCP bridge linked');
  else if (wsState === 'connecting') bits.push('linking bridge…');
  else if (wsState === 'error') bits.push('bridge offline');
  if (cfg.apiKey) bits.push(providerLabel());
  if (!bits.length) bits.push('not connected');
  return bits.join('  ·  ');
}

function updateHeader() {
  if (!panelEl) return;
  const sub = panelEl.querySelector('#agent-sub');
  const busy = copilotRunning || pendingCalls > 0;
  panelEl.classList.toggle('busy', busy);
  if (sub) sub.textContent = busy ? (`working${pendingCalls ? ` · ${pendingCalls} call${pendingCalls === 1 ? '' : 's'}` : ''}`) : headerSub();
  const badge = panelEl.querySelector('#agent-badge');
  if (badge) {
    const n = pendingCalls;
    badge.textContent = n ? `${n} running` : '';
    badge.classList.toggle('on', n > 0);
  }
}

function addInfo(text, kind = 'info') {
  activity.push({ type: 'info', id: 'info_' + Math.random().toString(36).slice(2), kind, text, ts: Date.now() });
  if (activity.length > 400) activity.splice(0, activity.length - 400);
  if (activeTab === 'activity') renderActivity();
}

// ---------------------------------------------------------------------------
// activity feed
// ---------------------------------------------------------------------------

onAgentEvent((ev) => {
  if (ev.type === 'call-start') {
    pendingCalls++;
    activity.push({ type: 'call', id: ev.id, name: ev.name, title: ev.title, category: ev.category, args: ev.args, argPreview: ev.argPreview, source: ev.source, status: 'running', startedAt: Date.now() });
    if (activity.length > 400) activity.splice(0, activity.length - 400);
    if (activeTab === 'activity') renderActivity();
    updateHeader();
  } else if (ev.type === 'call-end') {
    pendingCalls = Math.max(0, pendingCalls - 1);
    const item = activity.find((a) => a.id === ev.id);
    if (item) {
      item.status = ev.ok ? 'ok' : 'error';
      item.ms = ev.ms;
      item.summary = ev.summary || '';
      item.error = ev.error || '';
      item.focus = ev.focus || [];
      item.resultPreview = ev.resultPreview || '';
    }
    if (activeTab === 'activity') renderActivity();
    updateHeader();
  }
});

const CAT_ICON = { read: 'search', style: 'palette', project: 'folder', layout: 'layers', build: 'plus', view: 'eye', state: 'hash', animate: 'play', history: 'undo', batch: 'grid' };

function activityItemHTML(a) {
  if (a.type === 'info') return `<div class="act-info ${esc(a.kind)}"><span class="act-info-dot"></span><span>${esc(a.text)}</span></div>`;
  const ic = a.status === 'running' ? '<span class="act-spin"></span>' : icon(a.status === 'ok' ? 'check' : 'x', 11);
  const src = a.source === 'copilot' ? 'chat' : a.source === 'mcp' ? 'mcp' : (a.source || '');
  const focus = (a.focus || []).join(',');
  return `<div class="act-item ${a.status} ${focus ? 'focusable' : ''}" data-act-id="${esc(a.id)}" data-focus="${esc(focus)}" ${focus ? 'title="Click to select"' : ''}>
    <span class="act-ic">${ic}</span>
    <div class="act-main">
      <div class="act-top"><span class="act-title">${esc(a.title || a.name)}</span>${src ? `<span class="act-src">${esc(src)}</span>` : ''}${a.status !== 'running' ? `<span class="act-ms">${a.ms}ms</span>` : ''}</div>
      <div class="act-tool">${esc(a.name)}${a.argPreview ? ` · ${esc(a.argPreview)}` : ''}</div>
      ${a.status === 'ok' ? `<div class="act-sum">${esc(a.summary || 'done')}</div>` : a.status === 'error' ? `<div class="act-sum err">${esc(a.error || 'failed')}</div>` : ''}
    </div>
  </div>`;
}

function renderActivity() {
  const host = panelEl?.querySelector('#agent-activity');
  if (!host) return;
  if (!activity.length) {
    host.innerHTML = `<div class="agent-empty">
      <div class="ae-title">Nothing here yet</div>
      <p>When Claude (or any MCP client) drives the studio — or when you use the built-in chat — every tool call lands here in real time. Touched elements flash on the canvas.</p>
      <div class="agent-empty-actions">
        <button class="btn-s primary" type="button" data-agent-tab-jump="connect">${icon('cpu', 13)} Connect an AI</button>
        <button class="btn-s" type="button" data-agent-tab-jump="chat">${icon('sparkles', 13)} Open chat</button>
      </div>
    </div>`;
    return;
  }
  host.innerHTML = activity.map(activityItemHTML).join('');
  host.scrollTop = host.scrollHeight;
}

// ---------------------------------------------------------------------------
// connect tab
// ---------------------------------------------------------------------------

function copyBtn(text) {
  return `<button class="ag-copy" type="button" data-copy="${esc(text)}">${icon('copy', 11)} Copy</button>`;
}

function connectHTML() {
  const bridgeOn = wsState === 'open';
  const bridgeLine = wsState === 'open' ? `<span class="st-ok">Linked to ${esc(cfg.wsUrl)} — listening for agents.</span>`
    : wsState === 'connecting' ? `<span class="st-wait">Linking to ${esc(cfg.wsUrl)}…</span>`
    : wsState === 'error' ? `<span class="st-err">No bridge at ${esc(cfg.wsUrl)}. Run <code>node mcp/vanta-mcp.mjs</code>, open <code>http://127.0.0.1:4877/</code>, then press Connect.</span>`
    : (location.protocol === 'https:' ? `<span class="st-idle">Not linked. This page is https — open the local studio at <code>http://127.0.0.1:4877/</code> (served by the bridge) to link.</span>` : `<span class="st-idle">Not linked. Run <code>node mcp/vanta-mcp.mjs</code> and open <code>http://127.0.0.1:4877/</code> — it links automatically.</span>`);
  const claudeCode = `claude mcp add vanta -- node /absolute/path/to/vanta-ui-studio/mcp/vanta-mcp.mjs`;
  const desktopCfg = `{
  "mcpServers": {
    "vanta": {
      "command": "node",
      "args": ["/absolute/path/to/vanta-ui-studio/mcp/vanta-mcp.mjs"]
    }
  }
}`;
  return `
  <div class="ag-section">
    <div class="ag-sec-head"><span class="ag-kicker">01 · MCP bridge</span><span class="ag-tag">Claude Desktop · Claude Code · Cursor · any MCP client</span></div>
    <p class="ag-p">The bridge is a tiny Node script in this repo. It speaks MCP on stdio to your AI client, relays every tool call to this page over a local WebSocket, and serves this studio itself so the two share one origin.</p>
    <div class="ag-code"><pre>node mcp/vanta-mcp.mjs</pre>${copyBtn('node mcp/vanta-mcp.mjs')}</div>
    <p class="ag-p">Then open the local studio the bridge serves — it links instantly:</p>
    <div class="ag-code"><pre>http://127.0.0.1:4877/</pre>${copyBtn('http://127.0.0.1:4877/')}</div>
    <p class="ag-p dim">Reading this on the public https site? Browsers block <code>ws://localhost</code> from https pages, so the bridge can't reach across. Use the local URL above (same files, same project — your work lives in this browser, so open it once there while you work with an agent).</p>
    <p class="ag-p">Register the bridge with your client (the bridge prints these exact lines with your absolute path when it starts):</p>
    <div class="ag-code"><pre>${esc(claudeCode)}</pre>${copyBtn(claudeCode)}</div>
    <div class="ag-code"><pre>${esc(desktopCfg)}</pre>${copyBtn(desktopCfg)}</div>
    <p class="ag-p dim">Claude Desktop / Cursor / Windsurf: paste the JSON into the client's MCP config (claude_desktop_config.json, .cursor/mcp.json, …) and restart the client. Claude Code: run the <code>claude mcp add</code> line inside the repo, or just open the repo — a <code>.mcp.json</code> is already included.</p>
    <div class="ag-ws-row">
      <input class="f-input ag-ws-input" id="agent-ws-url" value="${esc(cfg.wsUrl)}" spellcheck="false" autocomplete="off" placeholder="ws://127.0.0.1:4877">
      ${bridgeOn
        ? `<button class="btn-s danger" type="button" id="agent-ws-disconnect">Disconnect</button>`
        : `<button class="btn-s primary" type="button" id="agent-ws-connect">${icon('zap', 12)} Connect</button>`}
    </div>
    <div class="ag-status-line" id="agent-ws-status">${bridgeLine}</div>
    <p class="ag-p dim">The bridge binds to 127.0.0.1 only. Run <code>node mcp/vanta-mcp.mjs</code> from the repo, keep <code>http://127.0.0.1:4877/</code> open, and add the same <code>mcpServers</code> entry to every client that should drive the studio.</p>
  </div>

  <div class="ag-section">
    <div class="ag-sec-head"><span class="ag-kicker">02 · Built-in copilot</span><span class="ag-tag">no install — key stays in this browser</span></div>
    <p class="ag-p">Or bring an API key and chat with the model right here. It gets the same tools as MCP, streams its reply, and every call shows up live in Activity.</p>
    <div class="ag-form">
      <label class="ag-field"><span>Provider</span>
        <select class="f-select" id="agent-provider">
          <option value="anthropic" ${cfg.provider === 'anthropic' ? 'selected' : ''}>Anthropic (Claude)</option>
          <option value="openai" ${cfg.provider === 'openai' ? 'selected' : ''}>OpenAI-compatible</option>
        </select>
      </label>
      <label class="ag-field"><span>Model</span>
        <input class="f-input" id="agent-model" value="${esc(cfg.model)}" spellcheck="false" autocomplete="off" placeholder="${cfg.provider === 'anthropic' ? 'claude-sonnet-4-5' : 'gpt-4.1'}">
      </label>
      <label class="ag-field"><span>API key</span>
        <input class="f-input" id="agent-key" type="password" value="${esc(cfg.apiKey)}" spellcheck="false" autocomplete="off" placeholder="sk-…">
      </label>
      ${cfg.provider === 'openai' ? `<label class="ag-field"><span>Base URL</span>
        <input class="f-input" id="agent-base" value="${esc(cfg.baseUrl)}" spellcheck="false" autocomplete="off" placeholder="https://api.openai.com/v1">
      </label>` : `<label class="ag-field"><span>Endpoint</span>
        <input class="f-input" id="agent-anthropic-url" value="${esc(cfg.anthropicUrl)}" spellcheck="false" autocomplete="off">
      </label>`}
      <div class="ag-form-actions">
        <button class="btn-s primary" type="button" id="agent-save">${icon('save', 12)} Save</button>
        <button class="btn-s" type="button" id="agent-open-chat">${icon('sparkles', 12)} Open chat</button>
      </div>
      <div class="ag-status-line" id="agent-key-status">${cfg.apiKey ? '<span class="st-ok">Key saved in this browser only.</span>' : '<span class="st-idle">No key yet.</span>'}</div>
    </div>
    <p class="ag-p dim">Anthropic requests use <code>anthropic-dangerous-direct-browser-access</code>; OpenAI-compatible works with api.openai.com, OpenRouter, or a local server. Keys are kept in localStorage and sent only to the endpoint above.</p>
  </div>

  <div class="ag-section">
    <div class="ag-sec-head"><span class="ag-kicker">${TOOL_DEFS.length} tools exposed</span><span class="ag-tag">read · build · style · animate · export</span></div>
    <div class="ag-toolgrid">${TOOL_DEFS.map((t) => `<span class="ag-tool" title="${esc(t.description.split('.')[0])}">${esc(t.name)}</span>`).join('')}</div>
  </div>`;
}

function bindConnect() {
  const host = panelEl?.querySelector('#agent-connect');
  if (!host) return;
  host.querySelector('#agent-ws-connect')?.addEventListener('click', () => {
    const url = host.querySelector('#agent-ws-url')?.value.trim() || cfg.wsUrl;
    connectBridge(url, false);
  });
  host.querySelector('#agent-ws-disconnect')?.addEventListener('click', () => { bridgeWanted = false; closeBridge(); setWsState('idle'); });
  host.querySelector('#agent-provider')?.addEventListener('change', (e) => {
    const prev = cfg.provider;
    cfg.provider = e.target.value;
    if (!cfg.model || cfg.model === 'claude-sonnet-4-5' || cfg.model === 'gpt-4.1') {
      cfg.model = cfg.provider === 'anthropic' ? 'claude-sonnet-4-5' : 'gpt-4.1';
    }
    saveConfig(cfg);
    renderTabBody();
    broadcastStatus();
    if (prev !== cfg.provider) { /* provider changed: form re-rendered */ }
  });
  host.querySelector('#agent-save')?.addEventListener('click', () => {
    readFormIntoConfig(host);
    saveConfig(cfg);
    const st = host.querySelector('#agent-key-status');
    if (st) st.innerHTML = cfg.apiKey ? '<span class="st-ok">Saved. Key stays in this browser only.</span>' : '<span class="st-idle">Saved without a key.</span>';
    broadcastStatus();
  });
  host.querySelector('#agent-open-chat')?.addEventListener('click', () => { readFormIntoConfig(host); saveConfig(cfg); setTab('chat'); });
}

function readFormIntoConfig(host) {
  const v = (id) => host.querySelector('#' + id)?.value;
  if (host.querySelector('#agent-provider')) cfg.provider = host.querySelector('#agent-provider').value;
  if (v('agent-model') !== undefined) cfg.model = v('agent-model').trim();
  if (v('agent-key') !== undefined) cfg.apiKey = v('agent-key').trim();
  if (v('agent-base') !== undefined) cfg.baseUrl = v('agent-base').trim() || 'https://api.openai.com/v1';
  if (v('agent-anthropic-url') !== undefined) cfg.anthropicUrl = v('agent-anthropic-url').trim() || 'https://api.anthropic.com/v1/messages';
  if (v('agent-ws-url') !== undefined) cfg.wsUrl = v('agent-ws-url').trim() || 'ws://127.0.0.1:4877';
}

function updateConnectStatus() {
  const host = panelEl?.querySelector('#agent-connect');
  if (!host) return;
  const st = host.querySelector('#agent-ws-status');
  const on = wsState === 'open';
  if (st) {
    st.innerHTML = wsState === 'open' ? `<span class="st-ok">Linked to ${esc(cfg.wsUrl)} — listening for agents.</span>`
      : wsState === 'connecting' ? `<span class="st-wait">Linking to ${esc(cfg.wsUrl)}…</span>`
      : wsState === 'error' ? `<span class="st-err">No bridge at ${esc(cfg.wsUrl)}. Run <code>node mcp/vanta-mcp.mjs</code>, open <code>http://127.0.0.1:4877/</code>, then press Connect.</span>`
      : (location.protocol === 'https:' ? `<span class="st-idle">Not linked. This page is https — open the local studio at <code>http://127.0.0.1:4877/</code> to link.</span>` : `<span class="st-idle">Not linked. Run <code>node mcp/vanta-mcp.mjs</code> and open <code>http://127.0.0.1:4877/</code> — it links automatically.</span>`);
  }
  const row = host.querySelector('.ag-ws-row');
  if (row) {
    const btn = row.querySelector('button');
    if (btn) {
      if (on && btn.id !== 'agent-ws-disconnect') { btn.id = 'agent-ws-disconnect'; btn.className = 'btn-s danger'; btn.textContent = 'Disconnect'; }
      else if (!on && btn.id !== 'agent-ws-connect') { btn.id = 'agent-ws-connect'; btn.className = 'btn-s primary'; btn.innerHTML = `${icon('zap', 12)} Connect`; }
    }
  }
}

// ---------------------------------------------------------------------------
// chat tab (copilot)
// ---------------------------------------------------------------------------

function chatEmptyHTML() {
  return `<div class="agent-empty chat-intro">
    <div class="ae-title">Ask the model to build with you</div>
    <p>It reads the project, edits components, styles themes, binds variables, animates and exports — through the same ${TOOL_DEFS.length} tools the MCP bridge exposes. Every call streams into Activity and flashes on the canvas.</p>
    <div class="chat-suggest">${SUGGESTIONS.map((s) => `<button type="button" class="chat-suggest-btn" data-suggest="${esc(s)}">${esc(s)}</button>`).join('')}</div>
  </div>`;
}

function toolChipHTML(part) {
  const iconHtml = part.status === 'running' ? '<span class="act-spin"></span>' : icon(part.status === 'ok' ? 'check' : 'x', 10);
  return `<div class="chat-tool ${esc(part.status)}"><span class="ct-ic">${iconHtml}</span><b>${esc(part.title || part.name)}</b><span class="ct-sum">${esc(part.status === 'ok' ? (part.summary || '') : part.status === 'running' ? 'running…' : (part.error || 'failed'))}</span></div>`;
}

function renderChatMessages() {
  const host = panelEl?.querySelector('#chat-scroll');
  const ta = panelEl?.querySelector('#chat-input');
  const main = panelEl?.querySelector('.agent-body');
  if (!host) return;
  if (!chatView.length && !copilotRunning) {
    host.innerHTML = chatEmptyHTML();
    if (ta) ta.placeholder = 'Ask for a change…';
    return;
  }
  const html = chatView.map((m) => {
    if (m.role === 'user') return `<div class="chat-msg user"><div class="chat-bubble">${esc(m.text)}</div></div>`;
    if (m.role === 'notice') return `<div class="chat-notice ${esc(m.kind || 'notice')}">${esc(m.text)}</div>`;
    const parts = (m.parts || []).map((p) => p.type === 'text' ? (p.text ? `<div class="chat-text">${esc(p.text)}</div>` : '') : toolChipHTML(p)).join('');
    return `<div class="chat-msg assistant"><div class="chat-who">agent</div><div class="chat-bubble">${parts || '<div class="chat-text dim">…</div>'}</div></div>`;
  }).join('');
  host.innerHTML = html + (copilotRunning ? `<div class="chat-working"><span class="act-spin"></span>working…</div>` : '');
  host.scrollTop = host.scrollHeight;
}

function pushChat(item) {
  chatView.push(item);
  renderChatMessages();
  return item;
}

function appendNoticeBubble(text, kind = 'notice') {
  pushChat({ role: 'notice', text, kind });
  return null;
}

function ensureAssistantItem() {
  const last = chatView[chatView.length - 1];
  if (last && last.role === 'assistant') return last;
  return pushChat({ role: 'assistant', parts: [] });
}

function streamTextInto(item, fullText) {
  let part = item.parts[item.parts.length - 1];
  if (!part || part.type !== 'text') { part = { type: 'text', text: '' }; item.parts.push(part); }
  part.text = fullText;
  renderChatMessages();
}

function closeTextPart(item) {
  const part = item.parts[item.parts.length - 1];
  if (part && part.type === 'text' && !part.text.trim()) item.parts.pop();
}

function addToolPart(item, toolName) {
  closeTextPart(item);
  const def = TOOL_BY_NAME[toolName];
  const part = { type: 'tool', name: toolName, title: def?.title || toolName, status: 'running', summary: '', error: '' };
  item.parts.push(part);
  renderChatMessages();
  return part;
}

// ---- provider calls --------------------------------------------------------

async function anthropicConversation(bubbleItem) {
  const model = cfg.model || 'claude-sonnet-4-5';
  for (let turn = 0; turn < 14; turn++) {
    const res = await fetch(cfg.anthropicUrl || 'https://api.anthropic.com/v1/messages', {
      method: 'POST', signal: abortCtrl.signal,
      headers: { 'content-type': 'application/json', 'x-api-key': cfg.apiKey, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
      body: JSON.stringify({ model, max_tokens: 4096, system: AGENT_SYSTEM_PROMPT, tools: anthropicTools(), messages: anthropicHistory, stream: true }),
    });
    if (!res.ok) {
      const t = await res.text().catch(() => '');
      let msg = t.slice(0, 500);
      try { const j = JSON.parse(t); if (j.error?.message) msg = j.error.message; } catch { /* keep text */ }
      throw new Error(`Anthropic API ${res.status}: ${msg}`);
    }
    if (!res.body) throw new Error('Anthropic API returned no stream body.');
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    const blocks = {};
    let stopReason = null;
    let textSoFar = '';
    let newParagraph = true;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let nl;
      while ((nl = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (!line.startsWith('data:')) continue;
        const data = line.slice(5).trim();
        if (!data || data === '[DONE]') continue;
        let ev;
        try { ev = JSON.parse(data); } catch { continue; }
        if (ev.type === 'content_block_start') {
          const b = ev.content_block || {};
          if (b.type === 'text') { blocks[ev.index] = { type: 'text', text: '' }; newParagraph = true; }
          else if (b.type === 'tool_use') { blocks[ev.index] = { type: 'tool_use', id: b.id, name: b.name, inputJson: '' }; }
        } else if (ev.type === 'content_block_delta') {
          const b = blocks[ev.index];
          if (!b) continue;
          if (ev.delta?.type === 'text_delta') {
            if (newParagraph) { textSoFar = ''; closeTextPart(bubbleItem); newParagraph = false; }
            b.text += ev.delta.text || '';
            textSoFar += ev.delta.text || '';
            streamTextInto(bubbleItem, textSoFar);
          } else if (ev.delta?.type === 'input_json_delta') {
            b.inputJson += ev.delta.partial_json || '';
          }
        } else if (ev.type === 'content_block_stop') {
          const b = blocks[ev.index];
          if (b && b.type === 'tool_use') {
            try { b.input = b.inputJson ? JSON.parse(b.inputJson) : {}; } catch { b.input = {}; }
          }
        } else if (ev.type === 'message_delta' && ev.delta?.stop_reason) {
          stopReason = ev.delta.stop_reason;
        } else if (ev.type === 'error') {
          throw new Error('Anthropic stream error: ' + (ev.error?.message || JSON.stringify(ev.error)));
        }
      }
    }
    const ordered = Object.keys(blocks).sort((a, b) => Number(a) - Number(b)).map((k) => blocks[k]);
    const content = ordered.map((b) => b.type === 'text' ? { type: 'text', text: b.text } : { type: 'tool_use', id: b.id, name: b.name, input: b.input || {} });
    const toolCalls = content.filter((c) => c.type === 'tool_use');
    if (!toolCalls.length) {
      if (content.length) anthropicHistory.push({ role: 'assistant', content: content.filter((c) => c.type === 'text' && c.text) });
      return;
    }
    anthropicHistory.push({ role: 'assistant', content });
    const results = [];
    for (const tc of toolCalls) {
      const part = addToolPart(bubbleItem, tc.name);
      const res = await executeTool(tc.name, tc.input || {}, { source: 'copilot' });
      part.status = res.ok ? 'ok' : 'error';
      part.summary = res.ok ? (res.result?.message || 'done') : '';
      part.error = res.ok ? '' : res.error;
      renderChatMessages();
      results.push({ type: 'tool_result', tool_use_id: tc.id, content: res.ok ? JSON.stringify(res.result).slice(0, 8000) : ('Error: ' + res.error), is_error: !res.ok });
    }
    anthropicHistory.push({ role: 'user', content: results });
  }
  appendNoticeBubble('Stopped after 14 turns — ask for the next step to continue.', 'notice');
}

async function openaiConversation(bubbleItem) {
  const model = cfg.model || 'gpt-4.1';
  const base = (cfg.baseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '');
  const messages = [{ role: 'system', content: AGENT_SYSTEM_PROMPT }, ...openaiHistory];
  for (let turn = 0; turn < 14; turn++) {
    const res = await fetch(`${base}/chat/completions`, {
      method: 'POST', signal: abortCtrl.signal,
      headers: { 'content-type': 'application/json', authorization: `Bearer ${cfg.apiKey}` },
      body: JSON.stringify({ model, messages: [{ role: 'system', content: AGENT_SYSTEM_PROMPT }, ...openaiHistory], tools: openaiTools(), stream: true }),
    });
    if (!res.ok || !res.body) {
      const t = await res.text().catch(() => '');
      let msg = t.slice(0, 500);
      try { const j = JSON.parse(t); if (j.error?.message) msg = j.error.message; } catch { /* keep */ }
      throw new Error(`API ${res.status}: ${msg}`);
    }
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    let fullText = '';
    let newParagraph = true;
    const toolAcc = {};
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let nl;
      while ((nl = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (!line.startsWith('data:')) continue;
        const data = line.slice(5).trim();
        if (!data || data === '[DONE]') continue;
        let ev;
        try { ev = JSON.parse(data); } catch { continue; }
        const delta = ev.choices?.[0]?.delta;
        if (!delta) continue;
        if (delta.content) {
          if (newParagraph) { newParagraph = false; closeTextPart(bubbleItem); fullText = ''; }
          fullText += delta.content;
          streamTextInto(bubbleItem, fullText);
        }
        if (Array.isArray(delta.tool_calls)) {
          for (const tc of delta.tool_calls) {
            const idx = tc.index ?? 0;
            if (!toolAcc[idx]) toolAcc[idx] = { id: '', name: '', args: '' };
            if (tc.id) toolAcc[idx].id = tc.id;
            if (tc.function?.name) toolAcc[idx].name += tc.function.name;
            if (tc.function?.arguments) toolAcc[idx].args += tc.function.arguments;
          }
        }
      }
    }
    const toolCalls = Object.values(toolAcc).filter((t) => t.name).map((t) => {
      let input = {};
      try { input = t.args ? JSON.parse(t.args) : {}; } catch { input = {}; }
      return { id: t.id || ('call_' + Math.random().toString(36).slice(2)), name: t.name, argsRaw: t.args || '{}', input };
    });
    if (toolCalls.length) {
      openaiHistory.push({ role: 'assistant', content: fullText || null, tool_calls: toolCalls.map((t) => ({ id: t.id, type: 'function', function: { name: t.name, arguments: t.argsRaw } })) });
      for (const tc of toolCalls) {
        const part = addToolPart(bubbleItem, tc.name);
        const res = await executeTool(tc.name, tc.input, { source: 'copilot' });
        part.status = res.ok ? 'ok' : 'error';
        part.summary = res.ok ? (res.result?.message || 'done') : '';
        part.error = res.ok ? '' : res.error;
        renderChatMessages();
        openaiHistory.push({ role: 'tool', tool_call_id: tc.id, content: res.ok ? JSON.stringify(res.result).slice(0, 8000) : ('Error: ' + res.error) });
      }
    } else {
      openaiHistory.push({ role: 'assistant', content: fullText });
      return;
    }
  }
  appendNoticeBubble('Stopped after 14 turns — ask for the next step to continue.', 'notice');
}

async function sendChat(text) {
  const clean = String(text || '').trim();
  if (!clean || copilotRunning) return;
  if (!cfg.apiKey) {
    pushChat({ role: 'notice', kind: 'error', text: 'No API key yet. Add one in the Connect tab, or link an MCP client through the bridge.' });
    return;
  }
  copilotRunning = true;
  abortCtrl = new AbortController();
  updateHeader();
  pushChat({ role: 'user', text: clean });
  if (cfg.provider === 'anthropic') anthropicHistory.push({ role: 'user', content: clean });
  else openaiHistory.push({ role: 'user', content: clean });
  const bubble = pushChat({ role: 'assistant', parts: [] });
  renderChatMessages();
  try {
    if (cfg.provider === 'anthropic') await anthropicConversation(bubble);
    else await openaiConversation(bubble);
  } catch (err) {
    if (err?.name === 'AbortError') appendNoticeBubble('Stopped.', 'notice');
    else appendNoticeBubble(String(err?.message || err), 'error');
  } finally {
    copilotRunning = false;
    abortCtrl = null;
    updateHeader();
    renderChatMessages();
  }
}

function bindChat() {
  const host = panelEl?.querySelector('#agent-chat');
  if (!host) return;
  const input = host.querySelector('#chat-input');
  const send = () => { const v = input.value; if (!v.trim() || copilotRunning) return; input.value = ''; autosize(input); sendChat(v); };
  host.querySelector('#chat-send')?.addEventListener('click', send);
  input?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
  });
  input?.addEventListener('input', () => autosize(input));
  host.querySelector('#chat-new')?.addEventListener('click', () => {
    if (copilotRunning) { abortCtrl?.abort(); return; }
    chatView = []; anthropicHistory.length = 0; openaiHistory.length = 0;
    renderChatMessages();
    input?.focus();
  });
  renderChatMessages();
}

function autosize(ta) { if (!ta) return; ta.style.height = 'auto'; ta.style.height = Math.min(110, ta.scrollHeight) + 'px'; }

function chatTabHTML() {
  return `<div class="chat-scroll" id="chat-scroll"></div>
    <div class="chat-composer">
      <div class="chat-composer-row">
        <textarea id="chat-input" rows="1" placeholder="Ask for a change…" spellcheck="false"></textarea>
        <button class="chat-send" id="chat-send" type="button" title="Send (Enter)">${icon('play', 13)}</button>
      </div>
      <div class="chat-composer-foot">
        <span class="chat-model" id="chat-model">${esc(cfg.apiKey ? providerLabel() : 'no API key — see Connect')}</span>
        <button class="chat-new" id="chat-new" type="button">New chat</button>
      </div>
    </div>`;
}

// ---------------------------------------------------------------------------
// panel shell
// ---------------------------------------------------------------------------

function renderTabBody() {
  if (!panelEl) return;
  panelEl.querySelectorAll('[data-agent-tab]').forEach((b) => b.classList.toggle('on', b.dataset.agentTab === activeTab));
  const body = panelEl.querySelector('#agent-body');
  panelEl.classList.toggle('tab-chat', activeTab === 'chat');
  if (activeTab === 'activity') {
    body.innerHTML = `<div class="agent-activity" id="agent-activity"></div>`;
    renderActivity();
  } else if (activeTab === 'connect') {
    body.innerHTML = `<div class="agent-connect" id="agent-connect">${connectHTML()}</div>`;
    bindConnect();
  } else {
    body.innerHTML = `<div class="agent-chat" id="agent-chat">${chatTabHTML()}</div>`;
    bindChat();
  }
  updateHeader();
}

function setTab(tab) {
  if (!['activity', 'connect', 'chat'].includes(tab)) return;
  activeTab = tab;
  renderTabBody();
  if (tab === 'chat') requestAnimationFrame(() => panelEl?.querySelector('#chat-input')?.focus());
}

function buildPanel() {
  panelEl = document.createElement('aside');
  panelEl.className = 'agent-panel';
  panelEl.id = 'agent-panel';
  panelEl.innerHTML = `
    <header class="agent-head">
      <span class="agent-pulse" aria-hidden="true"><i></i><i></i><i></i></span>
      <div class="agent-titles"><div class="agent-name">Agent</div><div class="agent-sub" id="agent-sub">not connected</div></div>
      <button class="icon-btn" id="agent-close" type="button" title="Close (Esc)">${icon('x', 15)}</button>
    </header>
    <nav class="agent-tabs">
      <button type="button" data-agent-tab="activity">Activity</button>
      <button type="button" data-agent-tab="connect">Connect</button>
      <button type="button" data-agent-tab="chat">Chat</button>
      <span class="agent-badge" id="agent-badge"></span>
    </nav>
    <div class="agent-body" id="agent-body"></div>`;
  document.body.appendChild(panelEl);

  panelEl.addEventListener('click', (e) => {
    const tabBtn = e.target.closest('[data-agent-tab]');
    if (tabBtn) { setTab(tabBtn.dataset.agentTab); return; }
    const jump = e.target.closest('[data-agent-tab-jump]');
    if (jump) { setTab(jump.dataset.agentTabJump); return; }
    if (e.target.closest('#agent-close')) { toggleAgentPanel(false); return; }
    const copy = e.target.closest('[data-copy]');
    if (copy) {
      const text = copy.dataset.copy;
      const done = () => { const old = copy.innerHTML; copy.innerHTML = `${icon('check', 11)} Copied`; setTimeout(() => { if (copy.isConnected) copy.innerHTML = old; }, 1300); };
      if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(done).catch(() => {});
      return;
    }
    const sug = e.target.closest('[data-suggest]');
    if (sug) { const inp = panelEl.querySelector('#chat-input'); if (inp) { inp.value = sug.dataset.suggest; autosize(inp); inp.focus(); } return; }
    const act = e.target.closest('.act-item.focusable');
    if (act) {
      const ids = (act.dataset.focus || '').split(',').filter(Boolean);
      if (ids.length) focusIds(ids);
    }
  });
}

function focusIds(ids) {
  const hits = [];
  for (const id of ids) { const hit = findElement(id); if (hit) hits.push(hit); }
  if (!hits.length) return;
  const tab = hits[0].tab;
  if (state.ui.preview) window.dispatchEvent(new CustomEvent('vanta:command', { detail: { cmd: 'toggle-preview', arg: false } }));
  if (state.activeTabId !== tab.id) { state.ui.multi = []; setActiveTab(tab.id); }
  selectMany(hits.filter((h) => h.tab.id === tab.id).map((h) => h.el.id));
  window.dispatchEvent(new CustomEvent('vanta:agent-focus', { detail: { ids: hits.map((h) => h.el.id) } }));
}

export function isAgentOpen() { return panelOpen; }

export function toggleAgentPanel(force) {
  const next = force === undefined ? !panelOpen : !!force;
  if (next === panelOpen) return;
  panelOpen = next;
  if (!panelEl) buildPanel();
  panelEl.classList.toggle('open', panelOpen);
  document.body.classList.toggle('agent-open', panelOpen);
  if (panelOpen) {
    renderTabBody();
    // https pages cannot open ws://localhost, so only probe from http/file
    if (!ws && wsState !== 'connecting' && location.protocol !== 'https:') tryBridge(true);
  }
  broadcastStatus();
}

// ---------------------------------------------------------------------------
// MCP bridge (WebSocket client)
// ---------------------------------------------------------------------------

function sendWs(obj) {
  if (ws && ws.readyState === WebSocket.OPEN) { try { ws.send(JSON.stringify(obj)); } catch { /* ignore */ } }
}

function setWsState(s, err = '') {
  wsState = s;
  wsError = err;
  updateConnectStatus();
  broadcastStatus();
}

function closeBridge() {
  clearTimeout(reconnectTimer);
  if (ws) { const old = ws; ws = null; old.onclose = null; old.onerror = null; old.onmessage = null; try { old.close(); } catch { /* ignore */ } }
}

function scheduleReconnect() {
  clearTimeout(reconnectTimer);
  if (!bridgeWanted) return;
  reconnectTimer = setTimeout(() => { if (bridgeWanted && !ws) tryBridge(true); }, 4000);
}

function connectBridge(url, silent, fromAuto = false) {
  const target = url || cfg.wsUrl || 'ws://127.0.0.1:4877';
  cfg.wsUrl = target; saveConfig(cfg);
  closeBridge();
  wsState = 'connecting';
  wsError = '';
  if (!silent) { updateConnectStatus(); broadcastStatus(); }
  let sock;
  try { sock = new WebSocket(target); } catch (err) { wsState = silent ? 'idle' : 'error'; wsError = String(err?.message || err); scheduleReconnect(); broadcastStatus(); return; }
  ws = sock;
  let settled = false;
  const failTimer = setTimeout(() => {
    if (!settled && ws === sock) { settled = true; try { sock.close(); } catch { /* ignore */ } if (ws === sock) { ws = null; wsState = silent ? 'idle' : 'error'; wsError = 'timeout'; if (silent && panelOpen) updateConnectStatus(); broadcastStatus(); scheduleReconnect(); } }
  }, silent ? 1600 : 6000);
  sock.onopen = () => {
    settled = true; clearTimeout(failTimer);
    wsState = 'open';
    bridgeWanted = true;
    sendWs({ type: 'hello', client: 'vanta-studio', page: String(location.href), tools: TOOL_DEFS.map((t) => t.name) });
    addInfo('MCP bridge linked. Waiting for an agent to call a tool…', 'ok');
    updateConnectStatus();
    broadcastStatus();
  };
  sock.onmessage = async (e) => {
    let msg;
    try { msg = JSON.parse(e.data); } catch { return; }
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'call') {
      const res = await executeTool(String(msg.name || ''), msg.args && typeof msg.args === 'object' ? msg.args : {}, { source: 'mcp' });
      if (ws === sock) {
        if (res.ok) sendWs({ type: 'result', id: msg.id, ok: true, result: res.result ?? null });
        else sendWs({ type: 'result', id: msg.id, ok: false, error: res.error || 'Tool failed' });
      }
    } else if (msg.type === 'ping') {
      sendWs({ type: 'pong', id: msg.id });
    }
  };
  sock.onerror = () => { /* onclose follows; state handled there */ };
  sock.onclose = () => {
    if (ws !== sock) return;
    ws = null;
    clearTimeout(failTimer);
    const wasOpen = wsState === 'open';
    if (wasOpen) addInfo('MCP bridge disconnected.', 'warn');
    if (bridgeWanted) { wsState = 'closed'; if (panelOpen) updateConnectStatus(); broadcastStatus(); scheduleReconnect(); }
    else if (wsState !== 'idle') { wsState = silent ? 'idle' : 'error'; wsError = 'closed'; if (panelOpen) updateConnectStatus(); broadcastStatus(); }
  };
}

function tryBridge(auto) {
  if (ws || wsState === 'connecting') return;
  connectBridge(cfg.wsUrl || 'ws://127.0.0.1:4877', true, !!auto);
}

// bridge pushes tool calls handled above

// ---------------------------------------------------------------------------
// init
// ---------------------------------------------------------------------------

export function initAgent() {
  cfg = getConfig();
  buildPanel();
  onAgentEvent(() => { /* listener registered above handles activity; nothing else */ });
  window.addEventListener('vanta:agent-command', (e) => {
    const cmd = e.detail?.cmd;
    if (cmd === 'open') toggleAgentPanel(true);
    else if (cmd === 'close') toggleAgentPanel(false);
    else if (cmd === 'toggle') toggleAgentPanel();
  });
  // Try the local bridge quietly. If it is running, the studio links up on its own.
  // (https pages can't open ws://localhost in Chrome, so only probe from http/file.)
  setTimeout(() => { if (!ws && wsState === 'idle' && location.protocol !== 'https:') tryBridge(true); }, 500);
  // Refresh connection when the tab regains focus and a bridge was linked before.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && bridgeWanted && !ws) tryBridge(true);
  });
  broadcastStatus();
}

export { setTab as setAgentTab };
