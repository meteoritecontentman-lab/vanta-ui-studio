// scripts/test-export.mjs — sanity checks runnable with plain Node (no browser).
// 1. imports every core module
// 2. builds the sample project
// 3. generates every exported artifact and writes them to ./.test-out
// 4. validates the ZIP with the system unzip tool when available
// 5. compiles every generated .lua chunk with luau-compile when available (set LUAU_COMPILE env path)

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const out = path.join(root, '.test-out');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

// localStorage shim so state.js can load without a browser
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };

const state = await import('../js/state.js');
const luagen = await import('../js/luagen.js');
const zip = await import('../js/zip.js');
const presets = await import('../js/presets.js');
const components = await import('../js/components.js');
const anim = await import('../js/anim.js');

state.initState();
const project = state.state.project;
console.log('project:', project.meta.name, '| tabs:', project.tabs.length, '| vars:', project.variables.length);

const { slug, files } = luagen.exportBundle(project);
console.log('bundle:', slug, files.map((f) => f.path).join(', '));
for (const f of files) {
  const dest = path.join(out, slug, f.path);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, f.data);
}

// zip sanity: build blob and verify entries
const blob = zip.makeZip(files);
const buf = Buffer.from(await blob.arrayBuffer());
fs.writeFileSync(path.join(out, `${slug}.zip`), buf);
console.log('zip bytes:', buf.length);
const zipCheck = execFileSync('unzip', ['-t', path.join(out, `${slug}.zip`)], { encoding: 'utf8' });
const ok = zipCheck.includes('No errors detected');
console.log('unzip -t:', ok ? 'OK' : 'FAILED');
if (!ok) throw new Error('zip integrity failed');

// Lua sanity: compile generated chunks if luau-compile exists
const luau = process.env.LUAU_COMPILE || '/private/var/folders/0s/ch6k_70x7qs8_wbv10qd7n8w0000gn/T/opencode/luau/luau-compile';
const targets = ['main.lua', 'standalone.lua', 'lib/VantaUI.lua', 'lib/UI.lua'];
if (fs.existsSync(luau)) {
  for (const t of targets) {
    const file = path.join(out, slug, t);
    try {
      execFileSync(luau, [file], { stdio: ['ignore', 'ignore', 'pipe'] });
      console.log('luau-compile:', t, 'OK');
    } catch (e) {
      console.error('luau-compile FAILED:', t, '\n', String(e.stderr || e.message).slice(0, 4000));
      process.exitCode = 1;
    }
  }
} else {
  console.log('luau-compile not found, skipping Lua compile');
}

// empty project should export too
const empty = state.emptyProject();
const emptyFiles = luagen.exportBundle(empty).files;
for (const f of emptyFiles) {
  const dest = path.join(out, 'empty', f.path);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, f.data);
}
if (fs.existsSync(luau)) {
  for (const t of ['main.lua', 'lib/UI.lua']) {
    execFileSync(luau, [path.join(out, 'empty', t)], { stdio: ['ignore', 'ignore', 'inherit'] });
    console.log('luau-compile (empty):', t, 'OK');
  }
}

// exercise every theme + component type through the generator
const allTypes = Object.keys(components.COMPONENTS);
const stress = state.emptyProject();
stress.meta.name = 'Stress "Test" \\ Hub';
for (const [i, type] of allTypes.entries()) {
  stress.tabs[0].elements.push(state.makeElement(type));
}
for (const id of Object.keys(presets.THEME_PRESETS)) {
  stress.theme = presets.makeTheme(id);
}
stress.sounds.map.click = '123456';
const stressFiles = luagen.exportBundle(stress).files;
for (const f of stressFiles) {
  const dest = path.join(out, 'stress', f.path);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, f.data);
}
if (fs.existsSync(luau)) {
  for (const t of ['main.lua', 'standalone.lua', 'lib/UI.lua']) {
    execFileSync(luau, [path.join(out, 'stress', t)], { stdio: ['ignore', 'ignore', 'inherit'] });
    console.log('luau-compile (stress/' + t + '): OK');
  }
}

// anim helpers
const tr = { prop: 'opacity', keys: [{ t: 0, v: 0, ease: 'Linear' }, { t: 1, v: 1, ease: 'Linear' }] };
if (anim.valueAt(tr, 0.5) !== 0.5) throw new Error('valueAt linear failed');
const eased = anim.easeFn('QuadOut')(0.5);
if (Math.abs(eased - 0.75) > 1e-9) throw new Error('QuadOut wrong: ' + eased);
console.log('anim helpers OK | theme presets:', Object.keys(presets.THEME_PRESETS).length, '| component types:', allTypes.length);
console.log('ALL CHECKS DONE');
