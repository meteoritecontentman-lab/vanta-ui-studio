// scripts/test-luau-smoke.mjs — runs the generated standalone.lua against a mocked Roblox API
// using the luau CLI. Set LUAU=/path/to/luau to run it. Catches runtime errors inside VantaUI.lua
// (nil indexes, bad field names, builder crashes) that a compile check cannot see.

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const LUAU = process.env.LUAU || '/private/var/folders/0s/ch6k_70x7qs8_wbv10qd7n8w0000gn/T/opencode/luau/luau';

globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };

const state = await import('../js/state.js');
const { exportBundle } = await import('../js/luagen.js');
const { COMPONENTS } = await import('../js/components.js');

const mock = fs.readFileSync(path.join(here, 'mock-roblox.lua'), 'utf8');
const driver = fs.readFileSync(path.join(here, 'smoke-driver.lua'), 'utf8');

function runCase(name, project) {
  const files = exportBundle(project).files;
  const standalone = files.find((f) => f.path === 'standalone.lua').data;
  const harness = `${mock}\nlocal __Win = (function()\n${standalone}\nend)()\n${driver.replace('BUILD_WINDOW_PLACEHOLDER', '__Win')}\n`;
  const tmp = path.join(os.tmpdir(), `vanta-smoke-${name}.luau`);
  fs.writeFileSync(tmp, harness);
  try {
    const out = execFileSync(LUAU, [tmp], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 30000 });
    console.log(`[${name}]`, out.trim().split('\n').slice(-3).join(' | '));
    if (!out.includes('SMOKE_OK')) throw new Error('SMOKE_OK marker missing: ' + out.slice(0, 600));
  } catch (e) {
    console.error(`[${name}] FAILED`);
    console.error(String(e.stdout || '').slice(-3000));
    console.error(String(e.stderr || e.message).slice(-3000));
    process.exitCode = 1;
  }
}

// 1. the example project
const sample = state.sampleProject();
runCase('sample', sample);

// 2. one of every component type, every theme preset, bound variables
const stress = state.emptyProject();
stress.meta.name = 'Stress Hub';
const types = Object.keys(COMPONENTS);
const vars = [];
for (const type of types) {
  const el = state.makeElement(type);
  const bind = `v_${type}`;
  if (type === 'toggle') { el.props.default = true; el.bind = bind; vars.push({ name: bind, type: 'bool', default: false, note: '' }); }
  if (type === 'slider') { el.props.default = 25; el.bind = bind; vars.push({ name: bind, type: 'number', default: 60, note: '' }); }
  if (type === 'dropdown') { el.bind = bind; vars.push({ name: bind, type: 'string', default: 'Option B', note: '' }); }
  if (type === 'input' || type === 'textarea' || type === 'search') { el.props.default = 'hello'; el.bind = bind; vars.push({ name: bind, type: 'string', default: 'from var', note: '' }); }
  if (type === 'keybind') { el.bind = bind; vars.push({ name: bind, type: 'key', default: 'G', note: '' }); }
  if (type === 'colorpicker') { el.bind = bind; vars.push({ name: bind, type: 'color', default: '#22d3ee', note: '' }); }
  if (type === 'checkbox') { el.bind = bind; vars.push({ name: bind, type: 'bool', default: true, note: '' }); }
  if (type === 'radiogroup' || type === 'segmented') { el.bind = bind; vars.push({ name: bind, type: 'string', default: el.props.options[2], note: '' }); }
  if (type === 'multiselect' || type === 'tags') { el.bind = bind; vars.push({ name: bind, type: 'list', default: [el.props.options[1]], note: '' }); }
  if (type === 'stepper' || type === 'rating') { el.bind = bind; vars.push({ name: bind, type: 'number', default: 3, note: '' }); }
  if (['button', 'toggle', 'slider', 'dropdown'].includes(type)) {
    const src = state.sampleProject();
    const findAnim = (t, id) => src.tabs.flatMap((x) => x.elements).find((e) => e.type === t)?.anims?.[0];
    const a = src.tabs[1].elements.find((e) => e.type === 'toggle')?.anims?.[0];
    if (a) el.anims.push(JSON.parse(JSON.stringify(a)));
    const b = src.window.anims[0];
    if (b) el.anims.push({ ...JSON.parse(JSON.stringify(b)), id: 'anim_t_' + type, trigger: 'loop' });
  }
  stress.tabs[0].elements.push(el);
}
stress.variables = vars;
stress.tabs[0].elements.push(state.makeElement('toggle', { label: 'Unbound toggle' }));
runCase('all-components', stress);
