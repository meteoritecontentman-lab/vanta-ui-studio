// js/luagen.js — turns a Vanta Studio project into Luau source, README, hosting page and export bundle.

import { RUNTIME_LUA, RUNTIME_VERSION } from './runtime-lua.js';
import { COMPONENTS, DEFAULT_STYLE } from './components.js';
import { THEME_KEYS, SOUND_SLOTS, FONTS } from './presets.js';

const LUA_KEYWORDS = new Set(['and', 'break', 'do', 'else', 'elseif', 'end', 'false', 'for', 'function', 'goto', 'if', 'in', 'local', 'nil', 'not', 'or', 'repeat', 'return', 'then', 'true', 'until', 'while', 'continue']);
const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;

export function luaString(s) {
  const esc = String(s ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\t/g, '\\t')
    .replace(/[\u0000-\u001f]/g, (c) => '\\' + c.charCodeAt(0).toString().padStart(3, '0'));
  return `"${esc}"`;
}

export function luaNumber(n) {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '0';
  if (Object.is(n, -0)) return '0';
  if (Number.isInteger(n)) return String(n);
  let s = String(n);
  if (s.includes('e') || s.includes('E')) s = n.toFixed(6).replace(/0+$/, '').replace(/\.$/, '');
  return s;
}

function luaKey(k) {
  return IDENT.test(k) && !LUA_KEYWORDS.has(k) ? k : `[${luaString(k)}]`;
}

function isPrimitive(v) { return v === null || v === undefined || ['string', 'number', 'boolean'].includes(typeof v); }

export function toLua(value, indent = 0) {
  const pad = '  '.repeat(indent);
  const pad1 = '  '.repeat(indent + 1);
  if (value === null || value === undefined) return 'nil';
  if (typeof value === 'string') return luaString(value);
  if (typeof value === 'number') return luaNumber(value);
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (Array.isArray(value)) {
    if (!value.length) return '{}';
    if (value.every(isPrimitive)) {
      const inline = `{ ${value.map((v) => toLua(v, 0)).join(', ')} }`;
      if (inline.length <= 78) return inline;
    }
    return `{\n${value.map((v) => pad1 + toLua(v, indent + 1)).join(',\n')}\n${pad}}`;
  }
  const entries = Object.entries(value).filter(([, v]) => v !== undefined);
  if (!entries.length) return '{}';
  if (entries.every(([, v]) => isPrimitive(v))) {
    const inline = `{ ${entries.map(([k, v]) => `${luaKey(k)} = ${toLua(v, 0)}`).join(', ')} }`;
    if (inline.length <= 86) return inline;
  }
  return `{\n${entries.map(([k, v]) => `${pad1}${luaKey(k)} = ${toLua(v, indent + 1)}`).join(',\n')}\n${pad}}`;
}

function cleanAnims(anims) {
  if (!Array.isArray(anims) || !anims.length) return null;
  return anims.map((a) => ({
    id: a.id,
    name: a.name || 'Animation',
    trigger: a.trigger || 'open',
    duration: Number(a.duration) || 0.4,
    delay: Number(a.delay) || 0,
    loop: (a.trigger || 'open') === 'loop',
    tracks: (a.tracks || []).map((t) => ({
      prop: t.prop,
      keys: (t.keys || []).slice().sort((x, y) => x.t - y.t).map((k) => ({ t: Math.round((Number(k.t) || 0) * 1000) / 1000, v: k.v, ease: k.ease || 'QuadOut' })),
    })),
  }));
}

function cleanStyle(style) {
  const out = {};
  for (const [k, v] of Object.entries(style || {})) {
    if (v === null || v === undefined || v === '') continue;
    if (v === DEFAULT_STYLE[k]) continue;
    out[k] = v;
  }
  return Object.keys(out).length ? out : undefined;
}

/** Plain JS object mirroring the Lua spec table. */
export function buildSpecObj(project) {
  const p = project;
  const w = p.window || {};
  const t = p.theme || {};
  const s = p.sounds || {};
  const theme = {};
  for (const k of [...THEME_KEYS, 'accentInk']) theme[k] = t[k];
  theme.radius = Number(t.radius) || 0;
  theme.glow = Number(t.glow) || 0;
  theme.angle = Number(t.angle) || 0;
  theme.font = t.font || 'Gotham';

  const sounds = { enabled: s.enabled !== false, volume: s.volume ?? 0.5 };
  for (const slot of SOUND_SLOTS) {
    const id = (s.map && s.map[slot.key]) || '';
    if (id) sounds[slot.key] = id;
  }

  const variables = (p.variables || []).map((v) => {
    let def = v.default;
    if (v.type === 'list') def = Array.isArray(def) ? def : String(def ?? '').split(',').map((s) => s.trim()).filter(Boolean);
    return { name: v.name, type: v.type, default: def, note: v.note || '' };
  });

  const tabs = (p.tabs || []).map((tab) => {
    const tObj = { id: tab.id, name: tab.name, icon: tab.icon || 'box' };
    const ta = cleanAnims(tab.anims);
    if (ta) tObj.anims = ta;
    tObj.elements = (tab.elements || []).map((el) => {
      const e = { id: el.id, type: el.type, props: el.props || {} };
      const st = cleanStyle(el.style);
      if (st) e.style = st;
      if (el.bind) e.bind = el.bind;
      const ea = cleanAnims(el.anims);
      if (ea) e.anims = ea;
      return e;
    });
    return tObj;
  });

  const win = {
    title: w.title || 'Vanta Hub',
    subtitle: w.subtitle || '',
    width: Number(w.width) || 780,
    height: Number(w.height) || 530,
    sidebarWidth: Number(w.sidebarWidth) || 178,
    topbarHeight: Number(w.topbarHeight) || 62,
    showProfile: w.showProfile !== false,
    showSearch: w.showSearch !== false,
    showFooter: w.showFooter !== false,
    footer: w.footer || '',
    showMinimize: w.showMinimize !== false,
    showClose: w.showClose !== false,
    showAccent: w.showAccent !== false,
    glow: w.glow ?? 0.75,
    gradientAngle: Number(w.gradientAngle) || 135,
    background: w.background || '',
    toggleKey: w.toggleKey || 'RightShift',
  };
  const wa = cleanAnims(w.anims);
  if (wa) win.anims = wa;

  return {
    meta: { name: p.meta.name || 'Untitled Hub', author: p.meta.author || '', version: p.meta.version || '1.0.0', description: p.meta.description || '' },
    window: win,
    theme,
    sounds,
    variables,
    tabs,
  };
}

export function generateSpecLua(project) {
  const spec = buildSpecObj(project);
  return `--!nocheck
--[[
  UI.lua — generated by Vanta Studio
  Project : ${spec.meta.name} ${spec.meta.version}
  Author  : ${spec.meta.author || 'unknown'}
  Built   : ${new Date().toISOString()}
  This is the declarative spec consumed by VantaUI.lua (lib/VantaUI.lua).
  Edit freely — or re-import project.json into Vanta Studio and re-export.
]]
return ${toLua(spec)}
`;
}

function rawBase(project) {
  const m = project.meta || {};
  const user = (m.repoUser || '').trim() || 'YOUR_GITHUB_USER';
  const repo = (m.repoName || '').trim() || 'YOUR_REPO';
  const branch = (m.branch || '').trim() || 'main';
  return { user, repo, branch, raw: `https://raw.githubusercontent.com/${user}/${repo}/${branch}`, pages: (m.pageUrl || '').trim() || `https://${user}.github.io/${repo}/` };
}

export function generateMainLua(project) {
  const spec = buildSpecObj(project);
  const base = rawBase(project);
  const lines = [];
  lines.push('--!nocheck');
  lines.push('--[[');
  lines.push(`  main.lua — ${spec.meta.name} ${spec.meta.version}`);
  lines.push('  Loads VantaUI + the generated spec from your GitHub raw URLs, then wires up');
  lines.push('  every interactive element. Edit the handlers below — they are ordinary Luau.');
  lines.push('  VantaUI only draws and animates the interface; the behaviour inside each');
  lines.push('  handler is yours to write.');
  lines.push('');
  lines.push('  If you have not uploaded this folder to GitHub yet, read README.md first');
  lines.push('  (section "Host the UI online"). The three values under here are the only');
  lines.push('  thing you must change before running it from an executor.');
  lines.push(']]');
  lines.push('');
  lines.push(`local GITHUB_USER = ${luaString(base.user)}`);
  lines.push(`local REPO        = ${luaString(base.repo)}`);
  lines.push(`local BRANCH      = ${luaString(base.branch)}`);
  lines.push('');
  lines.push('local RAW = "https://raw.githubusercontent.com/" .. GITHUB_USER .. "/" .. REPO .. "/" .. BRANCH');
  lines.push('');
  lines.push('-- 1. Library + generated UI spec ------------------------------------------------');
  lines.push('local Vanta = loadstring(game:HttpGet(RAW .. "/lib/VantaUI.lua"))()');
  lines.push('local spec  = loadstring(game:HttpGet(RAW .. "/lib/UI.lua"))()');
  lines.push('');
  lines.push('-- 2. Build the window -----------------------------------------------------------');
  lines.push('local Win = Vanta:Create(spec)');
  lines.push('getgenv().VantaWindow = Win   -- handy for poking at it from the executor console');
  lines.push('getgenv().VantaConfig = Win.Config');
  lines.push('');
  if (spec.variables.length) {
    lines.push('-- 3. Variables (also reachable as Win.Config.<name>) -----------------------------');
    for (const v of spec.variables) {
      const def = v.type === 'color' ? luaString(v.default) : v.type === 'key' ? luaString(v.default) : v.type === 'bool' ? (v.default ? 'true' : 'false') : v.type === 'number' ? luaNumber(Number(v.default) || 0) : v.type === 'list' ? toLua(Array.isArray(v.default) ? v.default : String(v.default ?? '').split(',').map((s) => s.trim()).filter(Boolean), 0) : luaString(v.default ?? '');
      lines.push(`--   ${v.name.padEnd(22)} ${String(v.type).padEnd(7)} default ${def}${v.note ? '   — ' + v.note.replace(/\n/g, ' ') : ''}`);
    }
    lines.push('-- Example of overriding a value from code before/after creation:');
    const firstNum = spec.variables.find((v) => v.type === 'number');
    if (firstNum) lines.push(`-- Win:SetVar(${luaString(firstNum.name)}, ${luaNumber(Number(firstNum.default) || 0)})`);
    else lines.push('-- Win:SetVar("some_var", true)');
    lines.push('');
  }
  lines.push('-- 4. Event handlers ---------------------------------------------------------------');
  lines.push('-- Every control fires "Changed" (value controls) or "Click" (buttons).');
  lines.push('-- The first argument is the element id; wire as many handlers as you like.');
  lines.push('');

  let any = false;
  for (const tab of spec.tabs) {
    const evs = tab.elements.filter((el) => ['button', 'toggle', 'slider', 'dropdown', 'input', 'textarea', 'keybind', 'colorpicker'].includes(el.type));
    if (!evs.length) continue;
    any = true;
    lines.push(`-- ── ${tab.name} ${'─'.repeat(Math.max(4, 58 - tab.name.length))}`);
    for (const el of evs) {
      const label = (el.props.label || el.props.text || el.type).replace(/\n/g, ' ');
      const bindNote = el.bind ? `  [binds Win.Config.${el.bind}]` : '';
      lines.push(`-- ${label} (${el.type})${bindNote}`);
      if (el.type === 'button') {
        lines.push(`Win:On(${luaString(el.id)}, "Click", function()`);
        lines.push(`    print(${luaString(`[${spec.meta.name}] ${label} clicked`)})`);
        lines.push(`    Win:Notify({ title = ${luaString(spec.meta.name)}, text = ${luaString(label + ' triggered.')}, duration = 3, tone = "accent" })`);
        lines.push('    -- TODO: your code here');
        lines.push('end)');
      } else if (el.type === 'toggle') {
        lines.push(`Win:On(${luaString(el.id)}, "Changed", function(enabled)`);
        lines.push(`    print(${luaString(label)} .. " -> " .. tostring(enabled))`);
        lines.push('    -- TODO: your code here');
        lines.push('end)');
      } else if (el.type === 'keybind') {
        lines.push(`Win:On(${luaString(el.id)}, "Changed", function(key)`);
        lines.push(`    print(${luaString(label)} .. " bound to " .. tostring(key))`);
        lines.push('end)');
      } else if (el.type === 'colorpicker') {
        lines.push(`Win:On(${luaString(el.id)}, "Changed", function(color)`);
        lines.push(`    print(${luaString(label)} .. " -> " .. tostring(color))`);
        lines.push('end)');
      } else {
        lines.push(`Win:On(${luaString(el.id)}, "Changed", function(value)`);
        lines.push(`    print(${luaString(label)} .. " -> " .. tostring(value))`);
        lines.push('    -- TODO: your code here');
        lines.push('end)');
      }
      lines.push('');
    }
  }
  if (!any) {
    lines.push('-- No interactive elements yet — add some in Vanta Studio and re-export.');
    lines.push('');
  }
  lines.push('-- 5. Runtime API quick reference --------------------------------------------------');
  lines.push('-- Win:Notify({ title = "Title", text = "Message", duration = 4, tone = "accent" })');
  lines.push('-- Win:SelectTab(spec.tabs[2].id)          jump to a tab by id');
  lines.push('-- Win:SetVar("name", value) / Win:GetVar("name")');
  lines.push('-- Win:SetValue("element_id", value)       update a control from code');
  lines.push('-- Win:SetTitle("New title", "New subtitle") / Win:SetAccent("#22d3ee")');
  lines.push('-- Win:Toggle() / Win:Show() / Win:Hide() / Win:Minimize(true)');
  lines.push('-- Win:Destroy()                            remove the GUI entirely');
  lines.push('');
  lines.push(`Win:Notify({ title = ${luaString(spec.meta.name)}, text = ${luaString(`UI loaded. Press ${spec.window.toggleKey} to show or hide the window.`)}, duration = 4 })`);
  lines.push('');
  lines.push('return Win');
  return lines.join('\n') + '\n';
}

export function generateStandaloneLua(project) {
  const spec = buildSpecObj(project);
  const libBody = RUNTIME_LUA.replace(/\nreturn Vanta\s*$/, '\n');
  return `--!nocheck
--[[
  standalone.lua — ${spec.meta.name} ${spec.meta.version}
  Single-file build: VantaUI runtime + generated spec in one script.
  Use this when you want loadstring(game:HttpGet("<raw url>/standalone.lua"))()
  to return a ready window with no second request. Handlers are not included;
  copy your Win:On(...) blocks from main.lua, or keep using main.lua + lib/.
]]
local Vanta = (function()
${libBody.replace(/\n$/, '')}
return Vanta
end)()

local spec = ${toLua(spec)}

return Vanta:Create(spec)
`;
}

function metaBlock(project) {
  return buildSpecObj(project).meta;
}

export function generateReadme(project) {
  const spec = buildSpecObj(project);
  const base = rawBase(project);
  const m = spec.meta;
  const counts = { elements: 0, half: 0, anims: 0, keys: 0, vars: spec.variables.length };
  for (const t of spec.tabs) {
    counts.anims += (t.anims || []).length + 0;
    for (const el of t.elements) {
      counts.elements++;
      if ((el.style || {}).span === 'half') counts.half++;
      for (const a of el.anims || []) { counts.anims++; for (const tr of a.tracks) counts.keys += tr.keys.length; }
    }
  }
  for (const a of spec.window.anims || []) { counts.anims++; for (const tr of a.tracks) counts.keys += tr.keys.length; }
  const fontInfo = FONTS.find((f) => f.id === spec.theme.font) || FONTS[0];

  const elementRows = [];
  for (const tab of spec.tabs) {
    for (const el of tab.elements) {
      const meta = COMPONENTS[el.type] || { name: el.type };
      const label = el.props.label || el.props.title || el.props.text || el.props.caption || '—';
      const events = el.type === 'button' ? 'Click' : ['toggle', 'slider', 'dropdown', 'input', 'textarea', 'keybind', 'colorpicker'].includes(el.type) ? 'Changed' : '—';
      const anims = (el.anims || []).map((a) => `${a.name} (${a.trigger})`).join(', ') || '—';
      elementRows.push(`| \`${el.id}\` | ${meta.name} | ${tab.name} | ${String(label).replace(/\|/g, '\\|').slice(0, 34)} | ${el.bind ? '`' + el.bind + '`' : '—'} | ${events} | ${anims} |`);
    }
  }

  const varRows = spec.variables.map((v) => `| \`${v.name}\` | ${v.type} | \`${typeof v.default === 'string' ? v.default : String(v.default)}\` | ${(v.note || '').replace(/\|/g, '\\|')} |`).join('\n');
  const tabRows = spec.tabs.map((t) => `| ${t.name} | \`${t.id}\` | ${t.icon} | ${t.elements.length} |`).join('\n');
  const soundRows = SOUND_SLOTS.map((sl) => `| ${sl.label} | \`${spec.sounds[sl.key] || '—'}\` |`).join('\n');

  return `# ${m.name} ${m.version ? '· v' + m.version : ''}

> Roblox UI built with **Vanta Studio**${m.author ? ' by ' + m.author : ''}.${m.description ? '\n> ' + m.description : ''}

A complete, ready-to-host Roblox **user interface**: rounded window, live Roblox profile chip, sidebar tabs, animated elements, variables, themes and UI sounds — all generated from your design.

> **UI only.** Nothing in this package is game logic. \`VantaUI.lua\` draws the window, handles input, plays animations and sounds; the handler functions in \`main.lua\` are empty stubs where *you* decide what each control does.

| Tabs | Elements | Animations | Keyframes | Variables |
| --- | --- | --- | --- | --- |
| ${spec.tabs.length} | ${counts.elements} | ${counts.anims} | ${counts.keys} | ${counts.vars} |

---

## 1. What is in this folder

\`\`\`
.
├── main.lua            ← run this: loads the library + UI and wires every handler
├── lib/
│   ├── VantaUI.lua     ← runtime library (the whole GUI engine, ~2,500 lines)
│   └── UI.lua          ← YOUR design converted to a declarative Luau spec
├── standalone.lua      ← optional single-file build (library + spec in one script)
├── index.html          ← optional landing / link page — host it with GitHub Pages
├── project.json        ← re-import this into Vanta Studio to keep editing
└── README.md           ← you are here
\`\`\`

Everything is plain text. No build step, no package manager, no obfuscation.

---

## 2. 60-second quick start (local test)

1. Open Roblox and attach your executor to a game.
2. Put this folder somewhere your executor can read, **or** just host it (section 3) — hosting is the recommended path.
3. With a hosted URL, run a single line:

\`\`\`lua
loadstring(game:HttpGet("${base.raw}/main.lua"))()
\`\`\`

For a purely local test, paste \`standalone.lua\` into your executor's script editor and run it (or save and \`loadstring(readfile(".../standalone.lua"))()\`). \`standalone.lua\` returns the window object but has no \`Win:On\` handlers — use \`main.lua\` once hosted.

The interface appears centred on screen. Press **${spec.window.toggleKey}** to show / hide it.

---

## 3. Host the UI online (GitHub raw — recommended)

Raw files in a public GitHub repository are your "hosting". Executors fetch them with \`game:HttpGet\`.

1. Create a new **public** repository on GitHub (for example \`${base.repo === 'YOUR_REPO' ? 'my-hub-ui' : base.repo}\`).
2. Upload **everything in this folder** to the repository root (drag & drop in the GitHub web UI works; keep the \`lib/\` folder).
3. Commit to the \`${base.branch}\` branch.
4. Your raw base URL is:

   \`\`\`
   ${base.raw}
   \`\`\`

5. Make sure the three constants at the top of \`main.lua\` match your repo (they were prefilled from Vanta Studio; if you uploaded somewhere else, edit them):

   \`\`\`lua
   local GITHUB_USER = "${base.user}"
   local REPO        = "${base.repo}"
   local BRANCH      = "${base.branch}"
   \`\`\`

6. Run the loader from any executor that supports \`HttpGet\` + \`loadstring\`:

   \`\`\`lua
   loadstring(game:HttpGet("${base.raw}/main.lua"))()
   \`\`\`

**Alternative CDNs** (same files, cached): replace \`https://raw.githubusercontent.com/USER/REPO/BRANCH\` with \`https://cdn.jsdelivr.net/gh/USER/REPO@BRANCH\`.

| File | Raw URL |
| --- | --- |
| Runtime library | \`${base.raw}/lib/VantaUI.lua\` |
| Generated UI spec | \`${base.raw}/lib/UI.lua\` |
| Loader + handlers | \`${base.raw}/main.lua\` |
| Single file build | \`${base.raw}/standalone.lua\` |

### Host the landing page / designer with GitHub Pages

1. Repository → **Settings → Pages**.
2. Source: **Deploy from a branch** → branch \`${base.branch}\`, folder \`/ (root)\` → Save.
3. After a minute the page is live at **${base.pages}** (it serves \`index.html\` from this folder).
4. Want to publish the Vanta Studio designer itself? Push the designer folder to the same repo (or a separate repo) and point Pages at it. Your project can then be shared as \`project.json\` next to the site.

> Raw URLs only work for **public** repositories. If the repo is private, the executor gets a 404.

---

## 4. Using it in your scripts

\`main.lua\` already builds the window and contains one handler per interactive element. The library does the interface work; your handlers supply the behaviour. The pattern:

\`\`\`lua
local Vanta = loadstring(game:HttpGet(RAW .. "/lib/VantaUI.lua"))()
local spec  = loadstring(game:HttpGet(RAW .. "/lib/UI.lua"))()
local Win   = Vanta:Create(spec)

Win:On("element_id", "Changed", function(value)
    print("value is now", value)
end)

Win:On("element_id", "Click", function()
    Win:Notify({ title = "Done", text = "It ran." })
end)
\`\`\`

### Runtime API

| Call | What it does |
| --- | --- |
| \`Win:On(id, "Click" \\| "Changed", fn)\` | Subscribe to an element event. \`Changed\` receives the new value. |
| \`Win.Config.name\` | Current value of a variable. Colour variables are \`Color3\`, keybind variables are \`Enum.KeyCode\`. |
| \`Win:GetVar(name)\` / \`Win:SetVar(name, value)\` | Read / write a variable; \`SetVar\` also updates bound controls. |
| \`Win:GetValue(id)\` / \`Win:SetValue(id, value)\` | Read / set any interactive element directly. |
| \`Win:Notify({ title, text, duration, tone })\` | Toast in the top-right. \`tone\` = accent \\| success \\| warning \\| danger. |
| \`Win:SelectTab(tabId)\` | Jump to a tab (ids below). |
| \`Win:SetTitle(title, subtitle)\` / \`Win:SetAccent("#22d3ee")\` | Rebrand at runtime. |
| \`Win:Show()\` / \`Win:Hide()\` / \`Win:Toggle()\` / \`Win:Minimize(bool)\` | Window visibility and collapse. |
| \`Win:Destroy()\` | Disconnect everything and remove the GUI. |
| \`Win.Config\` / \`getgenv().VantaWindow\` | Global handles set by \`main.lua\`. |

### Tabs in this build

| Tab | id | Icon | Elements |
| --- | --- | --- | --- |
${tabRows}

### Variables

| Name | Type | Default | Note |
| --- | --- | --- | --- |
${varRows || '| — | — | — | — |'}

### Elements

| id | Type | Tab | Label | Bound variable | Events | Animations |
| --- | --- | --- | --- | --- | --- | --- |
${elementRows.join('\n') || '| — | — | — | — | — | — | — |'}

---

## 5. Theming, animations & sounds

- **Theme** — colours, radius, glow and font live in the \`theme = { ... }\` table inside \`lib/UI.lua\`. Change \`accent\` and \`accent2\` for an instant re-skin. Current theme: **${spec.theme.font}** font, radius ${spec.theme.radius}px, glow ${spec.theme.glow}.
- **Animations** — each element's \`anims\` list is interpreted by the runtime: trigger \`open\`, \`hover\`, \`click\` or \`loop\`; tracks animate \`opacity\`, \`offsetX\`, \`offsetY\`, \`scale\`, \`rotation\` and \`glow\` using Roblox \`TweenService\` easing names (\`QuadOut\`, \`BackOut\`, \`ElasticOut\`, \`SineInOut\`, …). Every animation in this project was authored in the Vanta Studio timeline.
- **Sounds** — slot asset IDs are in the \`sounds = { ... }\` table and played through \`SoundService\` on hover, click, toggle, open, close and notification. Replace an ID with any Roblox audio asset (\`rbxassetid://…\`) you own or that is public; adjust \`volume\` (0–1) or set \`enabled = false\`.

| Sound slot | Roblox asset |
| --- | --- |
${soundRows}

---

## 6. Images & icons

- Image elements and the window background accept a Roblox asset ID (\`rbxassetid://1234567890\`, or just the digits) or a direct https image URL. The runtime applies them with \`ImageLabel\` / \`ScaleType\`.
- Element **icons** are part of the designer preview and are stored in the spec; the runtime deliberately avoids external icon atlases (asset moderation breaks them) and renders clean accent markers instead, so the UI can never break from a missing icon sheet.
- The profile card and the top-bar chip pull the **live Roblox user** with \`Players:GetUserThumbnailAsync\`, \`LocalPlayer.DisplayName\` and \`LocalPlayer.Name\`. Set a \`userId\` on a Profile Card element to show another player instead.

---

## 7. Keep editing in Vanta Studio

1. Open Vanta Studio (your GitHub Pages site or locally \`index.html\`).
2. Top bar → **Import project** → choose \`project.json\` from this folder.
3. Edit, then **Export ZIP** again. Element ids stay stable, so your \`Win:On(...)\` handlers in \`main.lua\` keep working as long as you keep ids.

---

## 8. Troubleshooting

| Symptom | Fix |
| --- | --- |
| \`HttpGet\` returns nil / 404 | Repo must be public; check username, repo, branch and that files sit at the repo root; open the raw URL in a browser first. |
| \`attempt to call a nil value\` near \`loadstring\` | Your executor is missing \`HttpGet\` or \`loadstring\`; use \`standalone.lua\` pasted directly, or an executor that supports them. |
| Window does not appear | Press **${spec.window.toggleKey}**. If your game blocks \`CoreGui\`/\`gethui\`, the library falls back to \`PlayerGui\`. |
| Sound silent | Roblox audio IDs can be moderated or region-locked — swap in another asset ID from the Sounds panel. |
| Avatar not loading | \`GetUserThumbnailAsync\` failed (rate limit / offline) — initials placeholder stays visible. |
| UI overlaps a game GUI | Change \`DisplayOrder\` on the \`VantaUI_*\` ScreenGui inside \`lib/VantaUI.lua\` (\`Create\` → \`create("ScreenGui", {... DisplayOrder = 100 ...})\`). |
| Dropdown / colour picker clipped | The window is fixed size: keep the content area scrollable (default) and avoid placing popups over the very last pixel row. |

---

## 9. Credits

- **Design & export:** Vanta Studio — Roblox UI library designer.
- **Runtime:** VantaUI.lua v${RUNTIME_VERSION}.
- **Style preset:** ${project.theme?.preset || 'custom'} (original implementation; preset names simply reference scenes devs recognise).

Built ${new Date().toISOString().slice(0, 10)}. ${m.author ? '© ' + m.author : ''}
`;
}

export function generateHostingPage(project) {
  const spec = buildSpecObj(project);
  const base = rawBase(project);
  const m = spec.meta;
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(m.name)} — UI Hub</title>
<style>
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; font-family: Inter, system-ui, sans-serif; color: #eef1ff; background: #07080d; background-image: radial-gradient(900px 500px at 15% -10%, ${esc(spec.theme.accent)}33, transparent 60%), radial-gradient(800px 500px at 100% 0%, ${esc(spec.theme.accent2)}22, transparent 55%); display: grid; place-items: center; padding: 40px 20px; }
  .card { width: min(760px, 100%); border: 1px solid #222a46; border-radius: 22px; background: rgba(12, 15, 26, 0.86); backdrop-filter: blur(14px); padding: 34px; box-shadow: 0 40px 100px rgba(0,0,0,.55), 0 0 60px ${esc(spec.theme.accent)}22; }
  .badge { display: inline-flex; align-items: center; gap: 8px; height: 28px; padding: 0 12px; border-radius: 99px; background: ${esc(spec.theme.accent)}22; border: 1px solid ${esc(spec.theme.accent)}66; color: ${esc(spec.theme.accent)}; font-size: 11px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; }
  h1 { margin: 18px 0 8px; font-size: 34px; letter-spacing: -0.02em; line-height: 1.05; }
  h1 span { color: #8b94b8; font-weight: 500; font-size: 16px; margin-left: 8px; }
  p.lead { margin: 0 0 24px; color: #aab4d6; line-height: 1.65; font-size: 14.5px; }
  .stats { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 26px; }
  .stat { padding: 10px 14px; border-radius: 12px; background: #0f1322; border: 1px solid #1e253d; min-width: 96px; }
  .stat b { display: block; font-size: 20px; }
  .stat span { font-size: 10px; color: #7f89ad; letter-spacing: .1em; text-transform: uppercase; }
  h2 { font-size: 12px; letter-spacing: .14em; text-transform: uppercase; color: #7f89ad; margin: 26px 0 10px; }
  .cmd { display: flex; gap: 8px; align-items: stretch; }
  pre { flex: 1; margin: 0; padding: 14px 16px; border-radius: 12px; background: #060911; border: 1px solid #1c2338; overflow-x: auto; font-family: 'JetBrains Mono', ui-monospace, monospace; font-size: 12px; line-height: 1.6; color: #bfe9ff; white-space: pre-wrap; word-break: break-all; }
  button.copy { flex: none; padding: 0 16px; border-radius: 12px; border: 0; background: linear-gradient(135deg, ${esc(spec.theme.accent)}, ${esc(spec.theme.accent2)}); color: #071018; font-weight: 700; font-size: 12.5px; cursor: pointer; }
  .links { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  a.link { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 12px 14px; border-radius: 11px; background: #0f1322; border: 1px solid #1e253d; color: #dfe6ff; text-decoration: none; font-size: 13px; }
  a.link:hover { border-color: ${esc(spec.theme.accent)}; }
  a.link small { color: #7f89ad; font-family: 'JetBrains Mono', monospace; font-size: 10.5px; }
  .tabs { display: flex; flex-wrap: wrap; gap: 6px; }
  .tabs span { padding: 6px 11px; border-radius: 8px; background: #101527; border: 1px solid #1e253d; font-size: 12px; color: #b8c2e4; }
  footer { margin-top: 28px; padding-top: 16px; border-top: 1px solid #1a2136; color: #6c769a; font-size: 11.5px; display: flex; justify-content: space-between; flex-wrap: wrap; gap: 8px; }
  @media (max-width: 640px) { .links { grid-template-columns: 1fr; } .card { padding: 24px; } }
</style>
</head>
<body>
  <main class="card">
    <span class="badge">Roblox UI · Vanta Studio</span>
    <h1>${esc(m.name)}<span>v${esc(m.version)}</span></h1>
    <p class="lead">${esc(m.description || 'A script-hub interface exported from Vanta Studio. Run the loader in any executor that supports HttpGet and loadstring.')}</p>
    <div class="stats">
      <div class="stat"><b>${spec.tabs.length}</b><span>Tabs</span></div>
      <div class="stat"><b>${spec.tabs.reduce((n, t) => n + t.elements.length, 0)}</b><span>Elements</span></div>
      <div class="stat"><b>${spec.variables.length}</b><span>Variables</span></div>
      <div class="stat"><b>${esc(spec.window.toggleKey)}</b><span>Toggle key</span></div>
    </div>
    <h2>Run it</h2>
    <div class="cmd">
      <pre id="cmd">loadstring(game:HttpGet("${esc(base.raw)}/main.lua"))()</pre>
      <button class="copy" type="button" onclick="navigator.clipboard.writeText(document.getElementById('cmd').innerText);this.textContent='Copied'">Copy</button>
    </div>
    <h2>Files</h2>
    <div class="links">
      <a class="link" href="${esc(base.raw)}/main.lua" target="_blank" rel="noopener">Loader + handlers <small>main.lua</small></a>
      <a class="link" href="${esc(base.raw)}/lib/VantaUI.lua" target="_blank" rel="noopener">Runtime library <small>lib/VantaUI.lua</small></a>
      <a class="link" href="${esc(base.raw)}/lib/UI.lua" target="_blank" rel="noopener">Generated UI spec <small>lib/UI.lua</small></a>
      <a class="link" href="${esc(base.raw)}/standalone.lua" target="_blank" rel="noopener">Single-file build <small>standalone.lua</small></a>
      <a class="link" href="${esc(base.raw)}/README.md" target="_blank" rel="noopener">Full guide <small>README.md</small></a>
      <a class="link" href="${esc(base.raw)}/project.json" target="_blank" rel="noopener">Designer project <small>project.json</small></a>
    </div>
    <h2>Tabs</h2>
    <div class="tabs">${spec.tabs.map((t) => `<span>${esc(t.name)}</span>`).join('')}</div>
    <footer>
      <span>${esc(m.author ? 'by ' + m.author : 'Built with Vanta Studio')} · v${esc(m.version)}</span>
      <span>Hosted on GitHub Pages · <a href="https://github.com/${esc(base.user)}/${esc(base.repo)}" style="color:inherit">source</a></span>
    </footer>
  </main>
</body>
</html>
`;
}

export function exportBundle(project) {
  const slug = ((project.meta.repoName || project.meta.name || 'vanta-ui').toLowerCase().replace(/[^a-z0-9-_]+/g, '-').replace(/^-+|-+$/g, '')) || 'vanta-ui';
  const files = [
    { path: 'README.md', data: generateReadme(project) },
    { path: 'index.html', data: generateHostingPage(project) },
    { path: 'main.lua', data: generateMainLua(project) },
    { path: 'standalone.lua', data: generateStandaloneLua(project) },
    { path: 'lib/VantaUI.lua', data: RUNTIME_LUA },
    { path: 'lib/UI.lua', data: generateSpecLua(project) },
    { path: 'project.json', data: JSON.stringify({ format: 'vanta-studio-project', version: 1, exportedAt: new Date().toISOString(), project }, null, 2) + '\n' },
  ];
  return { slug, files };
}

/** Lightweight summary used by the export modal. */
export function bundleSummary(project) {
  const spec = buildSpecObj(project);
  let elements = 0, anims = (spec.window.anims || []).length, keys = 0, binds = 0;
  for (const t of spec.tabs) {
    anims += (t.anims || []).length;
    for (const el of t.elements) {
      elements++;
      if (el.bind) binds++;
      for (const a of el.anims || []) { anims++; for (const tr of a.tracks) keys += tr.keys.length; }
    }
  }
  for (const a of spec.window.anims || []) for (const tr of a.tracks) keys += tr.keys.length;
  return { tabs: spec.tabs.length, elements, variables: spec.variables.length, anims, keys, binds, sounds: Object.keys(spec.sounds).filter((k) => !['enabled', 'volume'].includes(k)).length };
}
