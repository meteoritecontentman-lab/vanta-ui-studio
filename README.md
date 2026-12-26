# Vanta Studio — Roblox UI Library Designer

A browser-based studio for building **Roblox user interfaces** — the menu layer script hubs use, in the visual styles popularised by Rayfield, Fluent, Linoria, Neverlose, Gamesense, Luna, Obsidian and dozens more. Compose the window visually, animate it with real keyframes, bind variables, then export a complete, hostable bundle: a Luau UI runtime, your design converted to Luau, a loader with event stubs, a landing page and a README that walks you through hosting it online.

**UI only.** Vanta designs and exports interface code — windows, tabs, controls, animations, sounds, notifications and config state. It does not generate game logic: `main.lua` ships with an empty handler stub per control, and what those handlers do is up to the script developer.

Everything runs in the browser. No accounts, no server, no build step — it is a static site ready for GitHub Pages.

![Vanta Studio designer](assets/screenshot-designer.png)

The studio itself is drawn as a **workshop**, not a landing page: warm ink surfaces, hairline rules, a single signal orange, rulers around the dot-grid canvas, a menu bar and status bar like a desktop app. Type is Instrument Serif for the brand and headings, Instrument Sans for the interface and DM Mono for every number, ID and shortcut. The preview window's house theme, **Vanta**, carries the same ink-and-orange palette into the exported UI.

## What it does

### Canvas & editing
- **34 components** across Layout, Controls, Inputs and Display — see the list below.
- **Select & move like a design tool**: click to select, **Shift-click** to add or remove from a multi-selection, hold **MB1 on empty canvas and drag** to draw a **selection box**, **drag** any selected element to move it (the whole selection travels together), **Delete** removes the selection, arrow keys nudge it, **double-click** jumps straight to the element's first setting.
- **Scroll wheel zooms** toward your cursor; **Space + drag** or middle-mouse drag pans; Ctrl/Cmd+0 fits, Ctrl/Cmd+1 is 100%.
- **Right-click context menu** on elements (edit, duplicate, copy, paste, move, set width, move to tab, delete) and on empty canvas (add component, select all, paste, window settings, theme, preview, tour).
- **Multi-selection inspector** with bulk actions: duplicate, delete, move, full/half width, bind to a variable, move to another tab.
- **Copy / paste / duplicate** (Ctrl/Cmd+C, V, D), undo/redo history, autosave to localStorage, project JSON import/export, searchable palette with group filters, structure tree, and a **Component browser** (card grid with descriptions, property counts, search and filters).
- **Guided tour**: a 10-step spotlight walkthrough launches on first visit and can be replayed from **Help → Guided tour**.

### Components (34)
| Group | Components |
| --- | --- |
| **Layout** | section, divider, label, paragraph, callout, spacer |
| **Controls** | button, toggle, checkbox, slider, dropdown, multi select, radio group, segmented control, tag select, keybind |
| **Inputs** | text input, textarea, search bar, number stepper, star rating, color picker |
| **Display** | badge, image, stat card, **live Roblox profile card**, progress bar, key-value rows, table, code block, console log, loading spinner, promo card, bar chart |

Every element exposes content fields, variable binding, up to 14 style overrides (background, accent, text colour, border, radius, padding, font size/weight, icon, opacity, glow, alignment, full/half width) and animations. Half-width elements pair up two per row. Profile cards and the top-bar chip render the Roblox user (avatar via `GetUserThumbnailAsync`, display name, `@username`, status dot, optional user ID and badge chips); point a profile card at any `userId`.

### Look & feel
- **46 theme presets** with original visual languages. The house theme is **Vanta** (warm ink + signal orange); the rest are inspired by the libraries above (Compkiller, Fluent, Gamesense, Luna, Neverlose, Obsidian, Tokyo, Informant, Abyss, Akiri, Atlas, Bracket, Center, Cerberus, Criminality, Discord, Elerium, Engo, Finity, Flux, GameSneeze, Hydra, Jan, Ligma, Linoria, Luminosity, Mercury, Octernal, Orion, PPHud, Pepsi, Rayfield, Shadow, Splix, Vanis, Venus, Void, Yun, XSX, … plus Hologram, Synthwave, Carbon, Prism, Midnight Ember), each with colour tokens, radius, glow, gradient angle and 10 font choices. Every token is editable.
- **Window controls** — title, subtitle, footer, width/height, sidebar width, outer glow, gradient angle, background image, profile chip, search box, minimize/close buttons, accent line and the show/hide toggle key.
- **Sounds** — nine configurable slots (hover, click, toggle on/off, window open/close, notification, error, success) with a built-in Roblox asset library, custom asset ID input, and a browser-synthesised preview so you can audition timing without Roblox.

### Variables
- Types: `bool`, `number`, `string`, `Color3`, `KeyCode` and `list` (tables, for Multi Select and Tag Select). Bind any control to a variable; the exported runtime seeds controls from `Win.Config` and writes every change back.

### Animation studio
- **Easy**: one-click presets (Fade In, Slide Up, Slide In From Left, Pop In, Glow Up, Hover Lift, Click Press, Pulse Loop, Float Loop, Glow Pulse Loop, Sweep Loop, Slow Spin Loop) that are real editable keyframes.
- **Advanced**: timeline tracks for opacity, offset X/Y, scale, rotation and glow; click a lane to add keyframes, drag diamonds to retime, per-key easing, scrub, play/stop, triggers `open` / `hover` / `click` / `loop`. Works on elements, tabs (page open/loop) and the window itself.

### Interactive preview
- The canvas becomes the real UI: toggles and checkboxes flip, sliders drag, dropdowns and multi-selects open, radio and segmented options switch, tags toggle, steppers step, star ratings rate, keybinds capture your next key, colour swatches open your OS picker, search fields accept text, buttons fire click animations, tabs replay open animations and the window search filters elements. A live-variables HUD under the window shows bound values changing.

### Menu bar (Project · Edit · View · UI · Help)
- **Project** — New UI project (blank canvas to drag components onto), New from example, Open/Save project, Export ZIP, Download standalone.lua, Project & hosting settings, View VantaUI runtime.
- **Edit** — undo, redo, copy, paste, duplicate, delete, select all, deselect, move up/down, clear page.
- **View** — zoom in/out/fit/100%, interactive preview, timeline drawer, toggle the side rails.
- **UI** — component browser, add tab, window settings, theme, sounds, variables, quick-add components.
- **Help** — guided tour, keyboard & mouse shortcuts (`?`), field guide, generated README, about.

### Export ZIP (`<repo>.zip`)
```
README.md          hosting on GitHub raw / jsDelivr / GitHub Pages, executor usage, API reference, element table, troubleshooting
index.html         landing page with the one-line loader and raw links — Pages ready
main.lua           loader + a Win:On(...) handler stub for every interactive element
standalone.lua     single-file build: runtime + spec in one script
lib/VantaUI.lua    the runtime library (whole GUI engine, ~2,500 lines of Luau, 34 element builders)
lib/UI.lua         your design converted to a declarative Luau spec
project.json       re-importable Vanta Studio project (ids stay stable)
```

![Interactive preview](assets/screenshot-preview.png)

## Guided tour

![Guided tour](assets/screenshot-tour.png)

Ten spotlight steps cover the palette, canvas gestures (selection box, drag-move, wheel zoom, pan), inspector, live preview, keyframe timeline, themes, variables, the menu bar and export. Navigate with the buttons, ← / → / Enter, or leave with Esc. First-run is automatic; replay via the **Tour** button or **Help → Guided tour**.

## Run it locally

It is a static site with zero dependencies:

```bash
# any static server works
python3 -m http.server 8080
# then open http://localhost:8080
```

Opening `index.html` directly with `file://` also works in most browsers, but a local server is recommended because the app uses ES modules.

## Put it on GitHub Pages

```bash
# 1. create an empty public repo on GitHub named e.g. vanta-ui-studio (don't add a README)
# 2. push this folder
git remote add origin https://github.com/<you>/vanta-ui-studio.git
git push -u origin main
# 3. GitHub → repo → Settings → Pages → Source: Deploy from a branch → main / (root) → Save
```

Your studio is then live at `https://<you>.github.io/vanta-ui-studio/`. No build, no secrets, no API keys.

## Using the exported UI

The ZIP contains everything the developer needs. The short version:

1. Upload the unzipped folder to a **public** GitHub repo (root level, keep `lib/`).
2. Edit the three constants at the top of `main.lua` if you hosted under a different user/repo/branch (the export dialog fills them for you).
3. In an executor:

```lua
loadstring(game:HttpGet("https://raw.githubusercontent.com/USER/REPO/BRANCH/main.lua"))()
```

The generated `README.md` covers the full API (`Win:On`, `Win:Config`, `Win:SetVar`, `Win:Notify`, `Win:SelectTab`, `Win:SetValue`, `Win:Destroy`, …), hosting with jsDelivr or Pages, theming, animation format, sound slots, images and troubleshooting.

## Keyboard & mouse shortcuts

| Action | Shortcut |
| --- | --- |
| Select element / add to selection | Click / Shift + click |
| Selection box | Hold MB1 + drag on empty canvas |
| Move element or selection | Drag selected element, or ← / → |
| Delete selection | Delete / Backspace |
| Quick-edit an element | Double-click |
| Context menu | Right-click element or canvas |
| Zoom toward cursor | Scroll wheel |
| Pan | Space + drag, or middle-mouse drag |
| Zoom to fit / 100% | Ctrl/Cmd + 0 / Ctrl/Cmd + 1 |
| Undo / redo | Ctrl/Cmd + Z / Shift + Ctrl/Cmd + Z |
| Copy / paste / duplicate | Ctrl/Cmd + C / V / D |
| Select all on page / deselect | Ctrl/Cmd + A / Esc |
| Save project / open project / export ZIP | Ctrl/Cmd + S / O / E |
| Shortcut sheet | ? |

## Project layout

```
index.html            app shell (title bar, menu bar, rails, ruled canvas, timeline, status bar, modals)
css/style.css         layout + canvas component + live UI preview styles (base layer)
css/studio.css        the workshop skin: ink palette, type, flat panels, rulers, status bar, tour, menus
js/app.js             palette, structure tree, tabs, zoom/pan, commands, context menu, modals, shortcuts
js/menubar.js         desktop-style menu bar (Project / Edit / View / UI / Help)
js/tour.js            spotlight guided tour
js/state.js           project model, history (undo/redo), multi-selection & clipboard, localStorage, CRUD
js/components.js      component registry: 34 definitions, defaults, inspector schema, style schema
js/canvas.js          canvas renderer (edit + preview), marquee selection, drag & drop, preview interactions
js/inspector.js       schema-driven panels: element / multi-selection / tab / Window (Theme, Sounds, Variables, Project)
js/timeline.js        keyframe editor drawer and preview playback
js/anim.js            easing, value sampling, DOM animation playback, reversals
js/sfx.js             WebAudio synthetic slot previews
js/icons.js           inline stroke icon set
js/presets.js         themes, fonts, easings, animation presets, sound library, variable types
js/runtime-lua.js     VantaUI.lua runtime source (string shipped into exports, 34 builders)
js/luagen.js          spec serializer, main.lua / README / landing page / standalone generators, export bundle
js/zip.js             zero-dependency ZIP writer (STORE + CRC32)
js/toast.js           studio notifications
scripts/              Node test tooling (not part of the site)
assets/               README screenshots
```

### Tests

```bash
npm test                             # imports modules, exports the sample, empty and stress projects,
                                     # verifies the ZIP with unzip -t, compiles Lua with luau-compile if present
LUAU=/path/to/luau node scripts/test-luau-smoke.mjs
                                     # runs standalone.lua against a mock Roblox API in the luau CLI:
                                     # builds every component type, fires clicks/toggles/drags/input/keybinds,
                                     # checks variable bindings and the runtime API
```

Both suites pass: the ZIP verifies clean, every generated Lua chunk compiles, and the runtime smoke test builds the full example interface plus one of every one of the 34 component types — exercising 17 bound controls including checkbox, radio group, segmented control, multi select, tag select, stepper, star rating, search, promo buttons and code-block copy, alongside buttons, toggles, sliders, dropdowns, colour pickers, text inputs, keybinds, notifications and window controls.

Browser flows (headless Chrome) cover: adding all 34 components via palette and component browser, wheel zoom, Space-drag pan, marquee selection, Shift-click multi-select, drag-move of selections, context menu, double-click quick edit, copy/paste/duplicate, timeline preset + keyframe editing, interactive preview of every new control with bound variables, menus, export ZIP download, JSON round trip, autosave reload and the full guided tour.

## Notes

- **Interface, not game logic**: the exported `main.lua` handler stubs only `print` and call `Win:Notify` so you can see events arrive; replace them with your own code. The example project is a neutral settings dashboard (Home / Controls / Appearance / Config) — no game-specific behaviour ships in the studio or the library.
- **Runtime icons**: element icons live in the designer preview and in the exported spec. `VantaUI.lua` intentionally draws clean accent markers (bars, diamonds, chips) instead of loading external icon atlases, so the UI cannot break from asset moderation. Profile avatars use the real Roblox thumbnail API.
- **Sound IDs**: the library ships with a few commonly used public UI asset IDs; Roblox audio can be moderated or region-locked, so every slot accepts any asset ID, and the designer preview is synthesised locally.
- **Preset names** like Compkiller, Fluent, Gamesense, Luna, Neverlose, Obsidian or Rayfield are style references so developers recognise the feel. All themes, code and the runtime are original and unaffiliated with those projects.
- **Roblox avatar images** in the designer are placeholders (VantaDev / `@local_player`); the exported runtime shows the actual local player.
- **Autosave** keeps the project in this browser. Use **Project → Save project** for a portable backup or to move machines.

## License

MIT — do what you want with it.
