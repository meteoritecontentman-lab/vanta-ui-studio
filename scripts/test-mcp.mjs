// scripts/test-mcp.mjs — talks to mcp/vanta-mcp.mjs over stdio like an MCP client,
// and pretends to be the browser page over WebSocket. No dependencies (Node 22+ for global WebSocket).

import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const PORT = Number(process.env.TEST_MCP_PORT || 4899);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const server = spawn(process.execPath, [path.join(root, 'mcp/vanta-mcp.mjs')], {
  cwd: root,
  env: { ...process.env, VANTA_MCP_PORT: String(PORT) },
  stdio: ['pipe', 'pipe', 'pipe'],
});
let stderr = '';
server.stderr.on('data', (d) => { stderr += String(d); });
let buf = '';
const inbox = new Map();
const notifications = [];
server.stdout.on('data', (d) => {
  buf += String(d);
  let nl;
  while ((nl = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, nl).trim();
    buf = buf.slice(nl + 1);
    if (!line) continue;
    let msg;
    try { msg = JSON.parse(line); } catch { console.error('non-JSON from server:', line); continue; }
    if (msg.id !== undefined && inbox.has(msg.id)) { inbox.get(msg.id)(msg); inbox.delete(msg.id); } else notifications.push(msg);
  }
});
let seq = 0;
function rpc(method, params, timeoutMs = 20000) {
  const id = ++seq;
  const p = new Promise((resolve, reject) => {
    const t = setTimeout(() => { inbox.delete(id); reject(new Error(`timeout waiting for ${method}`)); }, timeoutMs);
    inbox.set(id, (msg) => { clearTimeout(t); resolve(msg); });
  });
  server.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
  return p;
}
function notify(method, params) { server.stdin.write(JSON.stringify({ jsonrpc: '2.0', method, params }) + '\n'); }
const assert = (cond, msg) => { if (!cond) { console.error('ASSERT FAILED:', msg); process.exitCode = 1; throw new Error(msg); } };

// wait for listener
for (let i = 0; i < 40; i++) { try { const r = await fetch(`http://127.0.0.1:${PORT}/health`); if (r.ok) break; } catch { /* retry */ } await sleep(100); }
const health = await (await fetch(`http://127.0.0.1:${PORT}/health`)).json();
assert(health.ok && health.port === PORT, 'health ok');
// the bridge also serves the studio itself (same origin as the WebSocket)
const home = await fetch(`http://127.0.0.1:${PORT}/`);
assert(home.ok && /Vanta/i.test(await home.text()), 'static index.html served');
const mod = await fetch(`http://127.0.0.1:${PORT}/js/agent-schema.js`);
assert(mod.ok && /javascript/.test(mod.headers.get('content-type') || '') && /TOOL_DEFS/.test(await mod.text()), 'static js module served with js mime');
const trav = await fetch(`http://127.0.0.1:${PORT}/..%2f..%2fetc/passwd`);
assert(trav.status === 403 || trav.status === 404, 'path traversal blocked: ' + trav.status);
console.log('static studio hosting OK');

// 1. MCP handshake
const init = await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
assert(init.result?.serverInfo?.name === 'vanta-studio', 'serverInfo.name');
notify('notifications/initialized', {});
const ping = await rpc('ping', {});
assert(ping.result && !ping.error, 'ping');

// 2. tools/list matches the shared schema
const schema = await import('../js/agent-schema.js');
const list = await rpc('tools/list', {});
assert(list.result.tools.length === schema.TOOL_DEFS.length, `tool count ${list.result.tools.length} vs ${schema.TOOL_DEFS.length}`);
const names = list.result.tools.map((t) => t.name);
for (const need of ['get_project', 'add_element', 'set_theme', 'batch', 'export_zip']) assert(names.includes(need), 'tool ' + need);
console.log('tools/list OK —', list.result.tools.length, 'tools');

// 3. no page connected → friendly tool error
const noPage = await rpc('tools/call', { name: 'get_project', arguments: {} }, 15000);
assert(noPage.result?.isError === true, 'expected isError without page');
assert(/no vanta studio page is connected/i.test(noPage.result.content[0].text), 'expected page hint: ' + noPage.result.content[0].text.slice(0, 120));
console.log('no-page error OK');

// 4. fake browser page
const ws = new WebSocket(`ws://127.0.0.1:${PORT}`);
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = (e) => reject(new Error('ws connect failed')); });
const calls = [];
ws.onmessage = (e) => {
  const msg = JSON.parse(e.data);
  if (msg.type !== 'call') return;
  calls.push(msg);
  if (msg.name === 'undo') ws.send(JSON.stringify({ type: 'result', id: msg.id, ok: false, error: 'boom from page' }));
  else ws.send(JSON.stringify({ type: 'result', id: msg.id, ok: true, result: { echo: msg.args, message: `handled ${msg.name}` } }));
};
ws.send(JSON.stringify({ type: 'hello', client: 'test-page', page: 'about:blank', tools: names.length }));
await sleep(150);

const res = await rpc('tools/call', { name: 'add_element', arguments: { type: 'button', props: { label: 'Hi' } } });
assert(res.result?.isError === false, 'add_element isError false');
const parsed = JSON.parse(res.result.content[0].text);
assert(parsed.echo.type === 'button' && parsed.message === 'handled add_element', 'forwarded args + result');
assert(calls[0].name === 'add_element' && calls[0].args.props.label === 'Hi', 'page received the call');
console.log('round-trip call OK');

const err = await rpc('tools/call', { name: 'undo', arguments: {} });
assert(err.result?.isError === true && /boom from page/.test(err.result.content[0].text), 'page error surfaced');
console.log('page error surfaced OK');

// 5. unknown method + unknown tool
const unk = await rpc('does/not/exist', {});
assert(unk.error?.code === -32601, 'unknown method -32601');
const badTool = await rpc('tools/call', { name: 'not_a_tool', arguments: {} });
assert(badTool.result?.isError === true && /Unknown tool/.test(badTool.result.content[0].text), 'unknown tool error');
console.log('protocol errors OK');

// 6. concurrent calls keep ids straight
const [a, b, c] = await Promise.all([
  rpc('tools/call', { name: 'add_element', arguments: { n: 1 } }),
  rpc('tools/call', { name: 'add_element', arguments: { n: 2 } }),
  rpc('tools/call', { name: 'add_element', arguments: { n: 3 } }),
]);
assert(JSON.parse(a.result.content[0].text).echo.n === 1 && JSON.parse(b.result.content[0].text).echo.n === 2 && JSON.parse(c.result.content[0].text).echo.n === 3, 'concurrent calls matched');
console.log('concurrent calls OK');

// 7. page disconnect → pending call errors, later call reports no page
ws.close();
await sleep(200);
const afterClose = await rpc('tools/call', { name: 'x', arguments: {} }, 15000);
assert(afterClose.result?.isError === true, 'no page after disconnect');

server.kill('SIGTERM');
await sleep(150);
const okStderr = /bridge listening/.test(stderr);
assert(okStderr, 'server logged listening on stderr');
console.log('ALL MCP BRIDGE TESTS PASSED');
process.exit(process.exitCode || 0);
