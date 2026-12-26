#!/usr/bin/env node
// mcp/vanta-mcp.mjs — Vanta Studio MCP bridge (stdio MCP server + local WebSocket relay).
// Zero dependencies. Requires Node 18+.
//
//   node mcp/vanta-mcp.mjs            run as an MCP stdio server
//   VANTA_MCP_PORT=4880 node mcp/vanta-mcp.mjs   use another bridge port
//
// Your MCP client (Claude Desktop, Claude Code, Cursor, …) launches this file and talks
// JSON-RPC over stdio. The bridge listens on ws://127.0.0.1:4877 and the open Vanta Studio
// page connects to it. Tool calls are forwarded to the page and executed against the live
// project; the results come back here and are returned to the model.

import http from 'node:http';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { TOOL_DEFS } from '../js/agent-schema.js';

const __filename = fileURLToPath(import.meta.url);
const ABS = path.resolve(__filename);
const STUDIO_ROOT = path.resolve(path.dirname(ABS), '..');
const PORT = Number(process.env.VANTA_MCP_PORT || 4877);
const VERSION = '2.0.0';
const SERVER_NAME = 'vanta-studio';

const log = (...a) => { try { process.stderr.write(`[vanta-mcp] ${a.join(' ')}\n`); } catch { /* ignore */ } };

// ---------------------------------------------------------------------------
// Minimal WebSocket server (RFC 6455, text frames, no extensions)
// ---------------------------------------------------------------------------

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

function encodeFrame(opcode, payload) {
  const data = Buffer.isBuffer(payload) ? payload : Buffer.from(payload || '', 'utf8');
  const len = data.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  header[0] = 0x80 | opcode;
  return Buffer.concat([header, data]);
}

class Peer {
  constructor(socket) {
    this.socket = socket;
    this.buf = Buffer.alloc(0);
    this.fragOpcode = null;
    this.fragChunks = [];
    this.open = true;
    this.onmessage = null;
    this.onclose = null;
    socket.on('data', (chunk) => this._data(chunk));
    socket.on('close', () => this._closed());
    socket.on('error', () => this._closed());
  }
  _closed() {
    if (!this.open) return;
    this.open = false;
    try { this.onclose?.(); } catch { /* ignore */ }
  }
  send(text) {
    if (!this.open) return;
    try { this.socket.write(encodeFrame(0x1, text)); } catch { this._closed(); }
  }
  ping() { if (this.open) { try { this.socket.write(encodeFrame(0x9, Buffer.alloc(0))); } catch { /* ignore */ } } }
  close(code = 1000) {
    if (!this.open) return;
    try { this.socket.write(encodeFrame(0x8, Buffer.from([(code >> 8) & 0xff, code & 0xff]))); } catch { /* ignore */ }
    try { this.socket.end(); } catch { /* ignore */ }
    this._closed();
  }
  _data(chunk) {
    this.buf = Buffer.concat([this.buf, chunk]);
    while (true) {
      if (this.buf.length < 2) return;
      const b0 = this.buf[0], b1 = this.buf[1];
      const fin = (b0 & 0x80) !== 0;
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let len = b1 & 0x7f;
      let off = 2;
      if (len === 126) { if (this.buf.length < off + 2) return; len = this.buf.readUInt16BE(off); off += 2; }
      else if (len === 127) { if (this.buf.length < off + 8) return; const big = this.buf.readBigUInt64BE(off); off += 8; if (big > 64n * 1024n * 1024n) { this.close(1009); return; } len = Number(big); }
      let mask = null;
      if (masked) { if (this.buf.length < off + 4) return; mask = this.buf.subarray(off, off + 4); off += 4; }
      if (this.buf.length < off + len) return;
      let payload = Buffer.from(this.buf.subarray(off, off + len));
      this.buf = this.buf.subarray(off + len);
      if (mask) for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];

      if (opcode === 0x8) { this.close(1000); return; }
      if (opcode === 0x9) { try { this.socket.write(encodeFrame(0xA, payload)); } catch { /* ignore */ } continue; }
      if (opcode === 0xA) continue;
      if (opcode === 0x0) {
        if (this.fragOpcode === null) continue;
        this.fragChunks.push(payload);
        if (!fin) continue;
        payload = Buffer.concat(this.fragChunks);
        this.fragChunks = [];
        const op = this.fragOpcode;
        this.fragOpcode = null;
        if (op === 0x1) { try { this.onmessage?.(payload.toString('utf8')); } catch (e) { log('message handler error', e?.message || e); } }
        continue;
      }
      if (opcode === 0x1) {
        if (!fin) { this.fragOpcode = 0x1; this.fragChunks = [payload]; continue; }
        try { this.onmessage?.(payload.toString('utf8')); } catch (e) { log('message handler error', e?.message || e); }
      }
      // binary frames (0x2) are ignored — the protocol is JSON text
    }
  }
}

// ---------------------------------------------------------------------------
// Bridge state
// ---------------------------------------------------------------------------

let peer = null;
let clientInfo = null;
let clientConnectedAt = 0;
let bridgeListening = false;
let listenError = '';
let callSeq = 0;
const pending = new Map(); // callId -> { resolve, timer }
const waiters = [];        // resolve callbacks waiting for a page to connect

function bridgeUp() { return bridgeListening; }

function onPageMessage(text) {
  let msg;
  try { msg = JSON.parse(text); } catch { return; }
  if (!msg || typeof msg !== 'object') return;
  if (msg.type === 'hello') {
    clientInfo = { client: msg.client || 'unknown', page: msg.page || '', tools: Array.isArray(msg.tools) ? msg.tools.length : 0 };
    clientConnectedAt = Date.now();
    log(`page connected: ${clientInfo.client} (${clientInfo.page || 'unknown page'})`);
    while (waiters.length) { try { waiters.shift()(); } catch { /* ignore */ } }
  } else if (msg.type === 'result') {
    const p = pending.get(msg.id);
    if (!p) return;
    clearTimeout(p.timer);
    pending.delete(msg.id);
    p.resolve(msg);
  } else if (msg.type === 'pong') {
    // ignore
  } else if (msg.type === 'status') {
    // ignore
  }
}

function waitForPage(timeoutMs) {
  if (peer && peer.open) return Promise.resolve(true);
  return new Promise((resolve) => {
    let done = false;
    const finish = (ok) => { if (done) return; done = true; clearTimeout(timer); resolve(ok); };
    const timer = setTimeout(() => finish(!!(peer && peer.open)), timeoutMs);
    waiters.push(() => finish(true));
  });
}

async function callPage(name, args) {
  const def = TOOL_DEFS.find((t) => t.name === name);
  if (!def) return { ok: false, error: `Unknown tool "${name}". Available tools: ${TOOL_DEFS.map((t) => t.name).join(', ')}.` };
  if (!bridgeUp()) {
    return { ok: false, error: `The Vanta Studio bridge could not open port ${PORT} (${listenError || 'not listening'}). Start the studio with "node mcp/vanta-mcp.mjs" once, or set VANTA_MCP_PORT.` };
  }
  const hadPage = !!(peer && peer.open);
  if (!hadPage) log(`tool "${name}" is waiting for the studio page to connect…`);
  const ok = await waitForPage(hadPage ? 50 : 6000);
  if (!ok || !peer || !peer.open) {
    return { ok: false, error: `No Vanta Studio page is connected. Open the studio in a browser (for example https://meteoritecontentman-lab.github.io/vanta-ui-studio/ or a local copy), then open the Agent panel and press Connect — or leave it open: it links to ws://127.0.0.1:${PORT} automatically.` };
  }
  const id = `mcp_${++callSeq}_${Date.now().toString(36)}`;
  const payload = JSON.stringify({ type: 'call', id, name, args: args && typeof args === 'object' ? args : {} });
  return await new Promise((resolve) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      resolve({ ok: false, error: `The studio page did not answer tool "${name}" within 180s. Check the Agent panel in the browser — an error may be shown there.` });
    }, 180000);
    pending.set(id, { timer, resolve: (msg) => resolve(msg.ok ? { ok: true, result: msg.result } : { ok: false, error: msg.error || 'Tool failed in the page.' }) });
    peer.send(payload);
  });
}

// ---------------------------------------------------------------------------
// HTTP + WebSocket listener
// ---------------------------------------------------------------------------

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.md': 'text/markdown; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
  '.lua': 'text/plain; charset=utf-8', '.map': 'application/json',
};

// Serve the studio itself from the repo so http://127.0.0.1:PORT/ is same-origin with the bridge.
function serveStatic(req, res) {
  try {
    const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
    let rel = decodeURIComponent(url.pathname);
    if (rel === '/' || rel === '') rel = '/index.html';
    const filePath = path.resolve(STUDIO_ROOT, '.' + rel);
    if (filePath !== STUDIO_ROOT && !filePath.startsWith(STUDIO_ROOT + path.sep)) { res.writeHead(403); res.end('Forbidden'); return; }
    if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) { res.writeHead(404, { 'content-type': 'text/plain' }); res.end('Not found'); return; }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'content-type': MIME[ext] || 'application/octet-stream', 'cache-control': 'no-store' });
    if (req.method === 'HEAD') { res.end(); return; }
    fs.createReadStream(filePath).pipe(res);
  } catch (err) {
    res.writeHead(500, { 'content-type': 'text/plain' });
    res.end('Error: ' + (err?.message || err));
  }
}

function startBridge(onListening) {
  const server = http.createServer((req, res) => {
    if (req.url === '/health' || req.url === '/health/') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true, server: SERVER_NAME, version: VERSION, port: PORT, page: peer && peer.open ? clientInfo : null, pending: pending.size }));
      return;
    }
    if (req.method === 'GET' || req.method === 'HEAD') serveStatic(req, res);
    else { res.writeHead(405, { 'content-type': 'text/plain' }); res.end('Method not allowed'); }
  });

  server.on('upgrade', (req, socket) => {
    const key = req.headers['sec-websocket-key'];
    if (!key || String(req.headers.upgrade || '').toLowerCase() !== 'websocket') { socket.destroy(); return; }
    const accept = crypto.createHash('sha1').update(key + GUID).digest('base64');
    socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' + `Sec-WebSocket-Accept: ${accept}\r\n\r\n`);
    socket.setNoDelay(true);
    const old = peer;
    const p = new Peer(socket);
    peer = p;
    clientInfo = null;
    clientConnectedAt = 0;
    if (old && old.open) old.close(1001); // newest page wins
    p.onmessage = onPageMessage;
    p.onclose = () => {
      if (peer !== p) return;
      peer = null;
      log('page disconnected');
      for (const [id, pend] of pending) {
        clearTimeout(pend.timer);
        pending.delete(id);
        pend.resolve({ ok: false, error: 'The studio page closed before answering.' });
      }
    };
    // ping every 25s so dead pages are noticed
    const iv = setInterval(() => { if (p.open) p.ping(); else clearInterval(iv); }, 25000);
    if (iv.unref) iv.unref();
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      listenError = `port ${PORT} is already in use by another bridge`;
      log(`port ${PORT} is already in use — another Vanta MCP bridge may be running. This process will still answer MCP but tool calls will report the port conflict. Use VANTA_MCP_PORT=4880 (and set the same URL in the Agent panel) if you need a second bridge.`);
    } else {
      listenError = err.message;
      log('bridge listen error:', err.message);
    }
    bridgeListening = false;
    onListening?.();
  });

  server.listen(PORT, '127.0.0.1', () => {
    bridgeListening = true;
    listenError = '';
    log(`bridge listening on ws://127.0.0.1:${PORT}`);
    log(`LOCAL STUDIO (links instantly, same origin): http://127.0.0.1:${PORT}/`);
    log(`health check: http://127.0.0.1:${PORT}/health`);
    onListening?.();
  });
  return server;
}

// ---------------------------------------------------------------------------
// MCP over stdio (newline-delimited JSON-RPC 2.0)
// ---------------------------------------------------------------------------

function send(obj) { try { process.stdout.write(JSON.stringify(obj) + '\n'); } catch { /* ignore */ } }
function sendResult(id, result) { send({ jsonrpc: '2.0', id, result }); }
function sendError(id, code, message, data) { send({ jsonrpc: '2.0', id, error: { code, message, ...(data ? { data } : {}) } }); }

const mcpTools = TOOL_DEFS.map((t) => ({ name: t.name, description: t.description, inputSchema: t.inputSchema, annotations: { title: t.title } }));

async function handleRpc(msg) {
  const { id, method, params } = msg || {};
  const isNotification = id === undefined || id === null;
  if (typeof method !== 'string') { if (!isNotification) sendError(id, -32600, 'Invalid Request'); return; }
  try {
    switch (method) {
      case 'initialize': {
        const protocolVersion = params?.protocolVersion || '2025-06-18';
        sendResult(id, {
          protocolVersion,
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: SERVER_NAME, title: 'Vanta Studio', version: VERSION },
          instructions: 'Vanta Studio designs Roblox user interfaces and exports a Luau UI library. This is UI only — no game logic. Call get_project first to see the current project and element ids, then list_components before adding/editing elements. Use batch to make several changes in one undo step. When the user asks to ship, call export_zip. Tool calls run in the open Vanta Studio browser page and the user watches every step there.',
        });
        return;
      }
      case 'notifications/initialized':
      case 'notifications/cancelled':
      case 'notifications/roots/list_changed':
        return;
      case 'ping':
        sendResult(id, {});
        return;
      case 'tools/list':
        sendResult(id, { tools: mcpTools });
        return;
      case 'tools/call': {
        const name = params?.name;
        const args = params?.arguments && typeof params.arguments === 'object' ? params.arguments : {};
        log(`tools/call ${name}`);
        const res = await callPage(name, args);
        if (res.ok) {
          let text;
          try { text = JSON.stringify(res.result ?? null); } catch { text = String(res.result); }
          if (text.length > 200000) text = text.slice(0, 200000) + '… (truncated)';
          sendResult(id, { content: [{ type: 'text', text }], structuredContent: { ok: true, result: res.result ?? null }, isError: false });
        } else {
          sendResult(id, { content: [{ type: 'text', text: `Error: ${res.error}` }], isError: true });
        }
        return;
      }
      case 'resources/list':
        sendResult(id, { resources: [] });
        return;
      case 'resources/templates/list':
        sendResult(id, { resourceTemplates: [] });
        return;
      case 'prompts/list':
        sendResult(id, { prompts: [] });
        return;
      case 'logging/setLevel':
        sendResult(id, {});
        return;
      default:
        if (isNotification) return;
        sendError(id, -32601, `Method not found: ${method}`);
    }
  } catch (err) {
    if (!isNotification) sendError(id, -32603, err?.message || 'Internal error');
  }
}

let stdioBuf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  stdioBuf += chunk;
  let nl;
  while ((nl = stdioBuf.indexOf('\n')) >= 0) {
    const line = stdioBuf.slice(0, nl).trim();
    stdioBuf = stdioBuf.slice(nl + 1);
    if (!line) continue;
    let msg;
    try { msg = JSON.parse(line); } catch { log('ignoring non-JSON line on stdin'); continue; }
    if (Array.isArray(msg)) { for (const m of msg) handleRpc(m); } else handleRpc(msg);
  }
});
process.stdin.on('end', () => { setTimeout(() => process.exit(0), 50); });
process.on('SIGINT', () => process.exit(0));
process.on('SIGTERM', () => process.exit(0));
process.on('uncaughtException', (err) => { log('uncaught:', err?.stack || err); });

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------

log(`Vanta Studio MCP bridge v${VERSION}`);
log(`file: ${ABS}`);
log(`open the local studio (served by this process): http://127.0.0.1:${PORT}/`);
log('--- register with Claude Code (run inside the studio repo) ---');
log(`  claude mcp add vanta -- node "${ABS}"`);
log('--- register with Claude Desktop / Cursor / Windsurf (mcpServers JSON) ---');
log(`  { "mcpServers": { "vanta": { "command": "node", "args": [${JSON.stringify(ABS)}] } } }`);

startBridge();
