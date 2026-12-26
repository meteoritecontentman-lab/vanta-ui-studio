// js/agent-schema.js — shared tool contract for every AI surface:
//   • the built-in copilot (browser, js/agent.js)
//   • the MCP bridge (Node, mcp/vanta-mcp.mjs — imports this same file)
// Keep this file dependency-free: it runs in both browsers and Node.

const target = {
  type: 'object',
  description: 'What to target: kind "window", a tab, or an element.',
  properties: {
    kind: { type: 'string', enum: ['window', 'tab', 'element'] },
    id: { type: 'string', description: 'Element id, or tab id/name. Omit for window.' },
  },
  required: ['kind'],
};

const animSpec = {
  type: 'array',
  description: 'Keyframe animations. Each track animates one property; keys are {t (seconds), v (number), ease?}. Easing names: Linear, SineIn/Out/InOut, QuadIn/Out/InOut, CubicIn/Out/InOut, QuartOut, ExpoOut, BackIn/Out, ElasticOut, BounceOut.',
  items: {
    type: 'object',
    properties: {
      name: { type: 'string' },
      trigger: { type: 'string', enum: ['open', 'hover', 'click', 'loop'] },
      duration: { type: 'number', description: 'Seconds, e.g. 0.45' },
      delay: { type: 'number' },
      tracks: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            prop: { type: 'string', enum: ['opacity', 'offsetX', 'offsetY', 'scale', 'rotation', 'glow'] },
            keys: {
              type: 'array',
              items: {
                type: 'object',
                properties: { t: { type: 'number' }, v: { type: 'number' }, ease: { type: 'string' } },
                required: ['t', 'v'],
              },
            },
          },
          required: ['prop', 'keys'],
        },
      },
    },
    required: ['trigger', 'tracks'],
  },
};

const PRESETS_NOTE = 'Preset ids: fade, slide-up, slide-right, pop, blur-in, hover-lift, click-press, pulse, float, glow-loop, shimmer, spin.';

export const TOOL_DEFS = [
  {
    name: 'get_project',
    category: 'read',
    title: 'Read project',
    description: 'Read the current project: meta, theme, window settings, tabs and their elements, variables, sounds, selection and recent history info. Use this first to learn element ids and the current layout. detail:"summary" (default) lists each element with id, type, label, bind and animation names; detail:"full" returns complete props/style/animations.',
    inputSchema: {
      type: 'object',
      properties: {
        tab: { type: 'string', description: 'Optional: only return this tab (id or name).' },
        detail: { type: 'string', enum: ['summary', 'full'] },
      },
    },
  },
  {
    name: 'list_components',
    category: 'read',
    title: 'List components',
    description: 'List the 34 available UI component types with group, description, default props and the names of their editable props. Call before add_element/update_element so prop names are exact.',
    inputSchema: {
      type: 'object',
      properties: {
        group: { type: 'string', enum: ['Layout', 'Controls', 'Inputs', 'Display'], description: 'Optional group filter.' },
        type: { type: 'string', description: 'Optional single component type.' },
      },
    },
  },
  {
    name: 'list_themes',
    category: 'read',
    title: 'List themes',
    description: 'List the available theme presets (id, name, mood) and the current theme tokens.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'set_theme',
    category: 'style',
    title: 'Set theme',
    description: 'Change the project theme. Use preset to apply a named theme (see list_themes) or tokens to edit individual colour tokens (accent, accent2, bg, panel, surface, element, elementHover, stroke, text, muted, danger, success, warning, accentInk), plus font, radius (0-30), glow (0-1) and angle (gradient angle 0-360). Preset + tokens can be combined (preset first, tokens override).',
    inputSchema: {
      type: 'object',
      properties: {
        preset: { type: 'string' },
        tokens: { type: 'object', additionalProperties: { type: 'string' } },
        font: { type: 'string', description: 'Gotham, GothamBold, BuilderSans, SourceSans, Roboto, RobotoMono, Ubuntu, FredokaOne, Rajdhani or Orbitron.' },
        radius: { type: 'number' },
        glow: { type: 'number' },
        angle: { type: 'number' },
      },
    },
  },
  {
    name: 'set_window',
    category: 'style',
    title: 'Update window',
    description: 'Update window shell settings: title, subtitle, footer, width (560-1100), height (380-820), sidebarWidth (130-240), glow (0-1.5), gradientAngle (0-360), background (asset id or URL), toggleKey (Roblox KeyCode name e.g. RightShift), showProfile, showSearch, showFooter, showMinimize, showClose, showAccent.',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string' }, subtitle: { type: 'string' }, footer: { type: 'string' },
        width: { type: 'number' }, height: { type: 'number' }, sidebarWidth: { type: 'number' },
        glow: { type: 'number' }, gradientAngle: { type: 'number' }, background: { type: 'string' }, toggleKey: { type: 'string' },
        showProfile: { type: 'boolean' }, showSearch: { type: 'boolean' }, showFooter: { type: 'boolean' },
        showMinimize: { type: 'boolean' }, showClose: { type: 'boolean' }, showAccent: { type: 'boolean' },
      },
    },
  },
  {
    name: 'set_meta',
    category: 'project',
    title: 'Update project info',
    description: 'Update project metadata: name, author, version, description, and hosting details repoUser (GitHub username), repoName, branch. Hosting details fill the exported README and main.lua raw URLs.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string' }, author: { type: 'string' }, version: { type: 'string' }, description: { type: 'string' },
        repoUser: { type: 'string' }, repoName: { type: 'string' }, branch: { type: 'string' },
      },
    },
  },
  {
    name: 'add_tab',
    category: 'layout',
    title: 'Add tab',
    description: 'Create a new page/tab. icon is one of the studio icon names (box, sliders, palette, settings, eye, shield, zap, star, user, folder, layers, info, crosshair, flame, globe, heart? — prefer: box, sliders, palette, settings, eye, shield, zap, star, user, folder, layers, info, grid, terminal, chart, clock, rocket, sparkles, code, volume, image, badge, activity). Returns the new tab id.',
    inputSchema: {
      type: 'object',
      properties: { name: { type: 'string' }, icon: { type: 'string' } },
      required: ['name'],
    },
  },
  {
    name: 'update_tab',
    category: 'layout',
    title: 'Update tab',
    description: 'Rename a tab or change its icon. tab can be a tab id or tab name.',
    inputSchema: {
      type: 'object',
      properties: { tab: { type: 'string' }, name: { type: 'string' }, icon: { type: 'string' } },
      required: ['tab'],
    },
  },
  {
    name: 'delete_tab',
    category: 'layout',
    title: 'Delete tab',
    description: 'Delete a tab (project keeps at least one). tab can be a tab id or tab name.',
    inputSchema: { type: 'object', properties: { tab: { type: 'string' } }, required: ['tab'] },
  },
  {
    name: 'set_active_tab',
    category: 'layout',
    title: 'Show tab on canvas',
    description: 'Switch the designer to a tab (and pick it in the sidebar) so the user watches that page being edited. tab can be a tab id or tab name.',
    inputSchema: { type: 'object', properties: { tab: { type: 'string' } }, required: ['tab'] },
  },
  {
    name: 'add_element',
    category: 'build',
    title: 'Add element',
    description: 'Append (or insert) a component on a tab. type must be a component type from list_components. props are merged over the component defaults — only valid prop names for that type are accepted (wrong names return a helpful error). style accepts span ("full" | "half") plus any style override (bg, accent, text, border, borderW, radius, padding, fontSize, fontWeight, icon, opacity, glow, align). bind is a variable name. animPreset accepts one preset id or an array of ids (e.g. ["hover-lift"]). tab defaults to the active tab. index is 0-based insertion position (omit to append). The new element is selected and flashed on the canvas. Returns {id}.',
    inputSchema: {
      type: 'object',
      properties: {
        type: { type: 'string' },
        tab: { type: 'string' },
        props: { type: 'object', description: 'Component props, e.g. {label, desc, default, min, max, options, ...}.' },
        style: { type: 'object', description: 'Style overrides, e.g. {span:"half", glow:0.4, accent:"#ff5c1c"}.' },
        bind: { type: 'string' },
        animPreset: { description: 'A preset id, or an array of preset ids. ' + PRESETS_NOTE },
        index: { type: 'integer' },
      },
      required: ['type'],
    },
  },
  {
    name: 'update_element',
    category: 'build',
    title: 'Update element',
    description: 'Edit an existing element by id. props are merged into the element props (valid prop names only); style is merged into style overrides (set a key to null to clear an override, e.g. radius:null); bind sets or clears (null/"") the variable binding; animPreset adds preset animations. The element is selected and flashed.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string' },
        props: { type: 'object' },
        style: { type: 'object' },
        bind: { type: ['string', 'null'] },
        animPreset: { description: 'Preset id or array of ids to add. ' + PRESETS_NOTE },
      },
      required: ['id'],
    },
  },
  {
    name: 'delete_elements',
    category: 'build',
    title: 'Delete elements',
    description: 'Delete one or more elements by id.',
    inputSchema: { type: 'object', properties: { ids: { type: 'array', items: { type: 'string' } } }, required: ['ids'] },
  },
  {
    name: 'duplicate_elements',
    category: 'build',
    title: 'Duplicate elements',
    description: 'Duplicate elements by id; copies are inserted right after their sources and selected.',
    inputSchema: { type: 'object', properties: { ids: { type: 'array', items: { type: 'string' } } }, required: ['ids'] },
  },
  {
    name: 'move_elements',
    category: 'build',
    title: 'Move elements',
    description: 'Move elements: either reorder within their tab (index, or before/after an element id) or move them to another tab (tab). ids is an array (keeps relative order).',
    inputSchema: {
      type: 'object',
      properties: {
        ids: { type: 'array', items: { type: 'string' } },
        tab: { type: 'string', description: 'Move the elements to this tab (id or name).' },
        index: { type: 'integer', description: 'Insertion index in the current tab (0-based).' },
        before: { type: 'string', description: 'Insert before this element id.' },
        after: { type: 'string', description: 'Insert after this element id.' },
      },
      required: ['ids'],
    },
  },
  {
    name: 'set_selection',
    category: 'view',
    title: 'Select elements',
    description: 'Select elements (ids) on their tab so the inspector shows them and they are highlighted on the canvas. Empty array or ["window"] clears element selection. The user can see exactly what is being worked on.',
    inputSchema: { type: 'object', properties: { ids: { type: 'array', items: { type: 'string' } } }, required: ['ids'] },
  },
  {
    name: 'set_variables',
    category: 'state',
    title: 'Add / update variables',
    description: 'Create or update state variables. Each item: {name, type, default, note?}. type: bool, number, string, color (hex "#rrggbb"), key (Roblox key name) or list (default is an array of strings, e.g. ["Auto save"]). Existing variables with the same name are updated. Bind controls to variables with add_element.bind / update_element.bind.',
    inputSchema: {
      type: 'object',
      properties: {
        variables: {
          type: 'array',
          items: {
            type: 'object',
            properties: { name: { type: 'string' }, type: { type: 'string', enum: ['bool', 'number', 'string', 'color', 'key', 'list'] }, default: {}, note: { type: 'string' } },
            required: ['name', 'type'],
          },
        },
      },
      required: ['variables'],
    },
  },
  {
    name: 'delete_variable',
    category: 'state',
    title: 'Delete variable',
    description: 'Delete a variable by name and clear it from any element bindings.',
    inputSchema: { type: 'object', properties: { name: { type: 'string' } }, required: ['name'] },
  },
  {
    name: 'bind_variable',
    category: 'state',
    title: 'Bind elements to a variable',
    description: 'Bind one or more elements to a variable (name), or clear their bindings (name null/""). The variable should exist — create it with set_variables first.',
    inputSchema: {
      type: 'object',
      properties: { ids: { type: 'array', items: { type: 'string' } }, name: { type: ['string', 'null'] } },
      required: ['ids'],
    },
  },
  {
    name: 'add_preset_animation',
    category: 'animate',
    title: 'Add preset animation',
    description: 'Attach a ready-made keyframe preset animation to the window, a tab, or an element. target {kind, id}. ' + PRESETS_NOTE,
    inputSchema: {
      type: 'object',
      properties: { target, preset: { type: 'string' }, trigger: { type: 'string', enum: ['open', 'hover', 'click', 'loop'] }, name: { type: 'string' } },
      required: ['target', 'preset'],
    },
  },
  {
    name: 'set_animations',
    category: 'animate',
    title: 'Set custom animations',
    description: 'Replace all animations on the window, a tab, or an element with custom keyframe animations. target {kind, id}.',
    inputSchema: {
      type: 'object',
      properties: { target, animations: animSpec },
      required: ['target', 'animations'],
    },
  },
  {
    name: 'set_sounds',
    category: 'style',
    title: 'Set UI sounds',
    description: 'Configure UI sound slots: enabled (bool), volume (0-1), and slots mapping. Slot keys: hover, click, toggleOn, toggleOff, open, close, notify, error, success. Values are Roblox asset strings like "rbxassetid://10066931761" or "" to disable a slot.',
    inputSchema: {
      type: 'object',
      properties: { enabled: { type: 'boolean' }, volume: { type: 'number' }, slots: { type: 'object', additionalProperties: { type: 'string' } } },
    },
  },
  {
    name: 'set_preview',
    category: 'view',
    title: 'Toggle interactive preview',
    description: 'Turn the interactive preview on (on:true) or off. In preview the canvas behaves like the exported runtime.',
    inputSchema: { type: 'object', properties: { on: { type: 'boolean' } }, required: ['on'] },
  },
  {
    name: 'get_lua',
    category: 'read',
    title: 'Read generated Lua',
    description: 'Return generated output text: file "spec" (lib/UI.lua — your design as Luau), "main" (main.lua loader + handler stubs) or "readme" (the README that ships in the ZIP).',
    inputSchema: { type: 'object', properties: { file: { type: 'string', enum: ['spec', 'main', 'readme'] } }, required: ['file'] },
  },
  {
    name: 'export_zip',
    category: 'project',
    title: 'Export ZIP',
    description: 'Build and download the complete export ZIP in the browser (runtime library, UI.lua, main.lua, standalone.lua, README.md, index.html, project.json) and return the file list.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'save_project_json',
    category: 'project',
    title: 'Save project JSON',
    description: 'Download the project .json (re-importable in Vanta Studio) and return its filename.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'undo',
    category: 'history',
    title: 'Undo',
    description: 'Undo the last change.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'redo',
    category: 'history',
    title: 'Redo',
    description: 'Redo the last undone change.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'batch',
    category: 'batch',
    title: 'Batch calls',
    description: 'Run several tools in order inside a single undo step. Each call is {tool, args}. Stops collecting on the first error but always returns per-call results. Use batch to build or restyle a whole page in one go.',
    inputSchema: {
      type: 'object',
      properties: {
        calls: { type: 'array', items: { type: 'object', properties: { tool: { type: 'string' }, args: { type: 'object' } }, required: ['tool'] } },
        stopOnError: { type: 'boolean' },
      },
      required: ['calls'],
    },
  },
];

// Schema for the Claude Messages API (input_schema instead of inputSchema)
export const anthropicTools = () => TOOL_DEFS.map((t) => ({ name: t.name, description: t.description, input_schema: t.inputSchema }));

// Schema for OpenAI-compatible chat completions
export const openaiTools = () => TOOL_DEFS.map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.inputSchema } }));

export const AGENT_SYSTEM_PROMPT = `You are the studio agent inside Vanta Studio, a browser-based designer for Roblox user interfaces (script-hub menus, dashboards, control panels). You operate the studio through tools: you read the project, add and edit components, style themes, bind variables, animate elements, and export.

Rules of the craft:
- This is UI only. Never write or suggest game logic, cheats or exploits; the export is an interface library with empty handler stubs for the developer.
- Begin by calling get_project (and list_components when you need exact prop names). Do not guess element ids or prop names.
- Work in batches: for a multi-step build, call batch with several add_element / add_tab / set_variables calls so the user sees the page come together in one undo step. Select tabs with set_active_tab while working on them; added and updated elements are selected automatically.
- Prefer consistency with the active theme. Use list_themes and set_theme to change the look instead of hard-coding colours on every element, unless the user asks for per-element overrides.
- Components: use half width (style.span="half") to pair compact controls two per row. Every interactive control (toggle, slider, dropdown, multiselect, radiogroup, segmented, tags, checkbox, stepper, search, rating, keybind, colorpicker, input, textarea) can bind to a variable; create the variable first with set_variables (type list for multiselect/tags).
- Keep copy real: short, plain labels. No lorem ipsum.
- When you finish, give a brief summary of what changed. If the user asks to ship, run export_zip or get_lua.
- If a tool returns an error, read it, fix the arguments and continue.`;

export const SUGGESTIONS = [
  'Build a settings hub with a Profile card, toggles, sliders and a config tab',
  'Apply the Neverlose theme and add a bar chart + console panel to a new Stats tab',
  'Add hover-lift to the toggles and a pop-in animation to the window',
  'Bind the controls to variables and export the ZIP',
];
