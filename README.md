# Vanta Studio — Roblox UI Library Designer

A browser-based studio for building **Roblox user interfaces** — the menu layer script hubs use, in the visual styles popularised by Rayfield, Fluent, Linoria, Neverlose, Gamesense, Luna, Obsidian and dozens more. Compose the window visually, animate it with real keyframes, bind variables, then export a complete, hostable bundle: a Luau UI runtime, your design converted to Luau, a loader with event stubs, a landing page and a README that walks you through hosting it online.

**UI only.** Vanta designs and exports interface code — windows, tabs, controls, animations, sounds, notifications and config state. It does not generate game logic: `main.lua` ships with an empty handler stub per control, and what those handlers do is up to the script developer.

Everything runs in the browser. No accounts, no server, no build step — it is a static site ready for GitHub Pages. The studio, the runtime and the exported bundle contain interface code only.

![Vanta Studio designer](assets/screenshot-designer.png)

## What it does

- **18 components** across Layout, Controls, Inputs and Display: section, divider, label, paragraph, callout, badge, image, stat card, **live Roblox profile card**, progress bar, button, toggle, slider, dropdown, keybind, text input, textarea, HSV color picker.
- **Deep inspector** — per-element content fields, variable binding, 14 style overrides (background, accent, text colour, border, radius, padding, font size/weight, icon, opacity, glow, alignment, full/half width), animation list.
- **45 theme presets** with original visual languages inspired by the libraries above (Compkiller, Fluent, Gamesense, Luna, Neverlose, Obsidian, Tokyo, Informant, Abyss, Akiri, Atlas, Bracket, Center, Cerberus, Criminality, Discord, Elerium, Engo, Finity, Flux, GameSneeze, Hydra, Jan, Ligma, Linoria, Luminosity, Mercury, Octernal, Orion, PPHud, Pepsi, Rayfield, Shadow, Splix, Vanis, Venus, Void, Yun, XSX, … plus Hologram, Synthwave, Carbon, Prism, Midnight Ember, Aurora Glass), each with colour tokens, radius, glow, gradient angle and 10 font choices. Every token is editable.
- **Window controls** — title, subtitle, footer, width/height, sidebar width, outer glow, gradient angle, background image, profile chip, search box, minimize/close buttons, accent line and the show/hide toggle key.
- **Profile cards and the top-bar chip** render the Roblox user (avatar via `GetUserThumbnailAsync`, display name, `@username`, status dot, optional user ID and badge chips). Point a Profile Card at any `userId`.
- **Variables** — boolean, number, string, Color3, KeyCode. Bind any control to a variable; the exported runtime seeds controls from `Win.Config` and writes every change back.
- **Animation studio** — one-click presets (Fade In, Slide Up, Slide In From Left, Pop In, Glow Up, Hover Lift, Click Press, Pulse Loop, Float Loop, Glow Pulse Loop, Sweep Loop, Slow Spin Loop) that are real editable keyframes. Advanced timeline: tracks for opacity, offset X/Y, scale, rotation and glow; click a lane to add keyframes, drag diamonds to retime, per-key easing, scrub, play/stop, triggers `open` / `hover` / `click` / `loop`. Works on elements, tabs (page open/loop) and the window itself.
- **Sounds** — nine configurable slots (hover, click, toggle on/off, window open/close, notification, error, success) with a built-in Roblox asset library, custom asset ID input, and a browser-synthesised preview so you can audition timing without Roblox.
- **Interactive preview** — the canvas becomes the real UI: toggles flip, sliders drag, dropdowns open, keybinds capture your next key, colour swatches open your OS picker, buttons fire click animations, tabs replay open animations, search filters elements. A live-variables HUD under the window shows bound values changing.
- **Full editor ergonomics** — undo/redo history, autosave to localStorage, project JSON import/export, searchable palette, draggable components and canvas drag-reorder, structure tree, zoom/fit, keyboard shortcuts, in-app field guide.
- **Export ZIP** (`<repo>.zip`):
  ```
  README.md          hosting on GitHub raw / jsDelivr / GitHub Pages, executor usage, API reference, element table, troubleshooting
  index.html         landing page with the one-line loader and raw links — Pages ready
  main.lua           loader + a Win:On(...) handler stub for every interactive element
  standalone.lua     single-file build: runtime + spec in one script
  lib/VantaUI.lua    the runtime library (whole GUI engine, ~1,800 lines of Luau)
  lib/UI.lua         your design converted to a declarative Luau spec
  project.json       re-importable Vanta Studio project (ids stay stable)
  ```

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

## Project layout

```
index.html            app shell (top bar, rails, canvas, timeline, modals)
css/style.css         studio chrome + the live UI preview styles
js/app.js             palette, structure tree, tabs, zoom, preview toggle, modals, export, shortcuts
js/state.js           project model, history (undo/redo), localStorage, CRUD helpers
js/components.js      component registry: defaults, inspector schema, style schema
js/canvas.js          canvas renderer (edit + preview) and canvas event handling
js/inspector.js       schema-driven property panels (Window / Theme / Sounds / Variables / Project, elements, tabs)
js/timeline.js        keyframe editor drawer and preview playback
js/anim.js            easing, value sampling, DOM animation playback, reversals
js/sfx.js             WebAudio synthetic slot previews
js/icons.js           inline stroke icon set
js/presets.js         themes, fonts, easings, animation presets, sound library, variable types
js/runtime-lua.js     VantaUI.lua runtime source (string shipped into exports)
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

Both suites pass: the ZIP verifies clean, every generated Lua chunk compiles, and the runtime smoke test builds the full example interface plus one of every component type while exercising buttons, toggles, sliders, dropdowns, colour pickers, text inputs, keybinds, notifications and window controls.

## Notes

- **Interface, not game logic**: the exported `main.lua` handler stubs only `print` and call `Win:Notify` so you can see events arrive; replace them with your own code. The example project is a neutral settings dashboard (Home / Controls / Appearance / Config) — no game-specific behaviour ships in the studio or the library.
- **Runtime icons**: element icons live in the designer preview and in the exported spec. `VantaUI.lua` intentionally draws clean accent markers (bars, diamonds, chips) instead of loading external icon atlases, so the UI cannot break from asset moderation. Profile avatars use the real Roblox thumbnail API.
- **Sound IDs**: the library ships with a few commonly used public UI asset IDs; Roblox audio can be moderated or region-locked, so every slot accepts any asset ID, and the designer preview is synthesised locally.
- **Preset names** like Compkiller, Fluent, Gamesense, Luna, Neverlose, Obsidian or Rayfield are style references so developers recognise the feel. All themes, code and the runtime are original and unaffiliated with those projects.
- **Roblox avatar images** in the designer are placeholders (VantaDev / `@local_player`); the exported runtime shows the actual local player.
- **Autosave** keeps the project in this browser. Use **Save .json** for a portable backup or to move machines.

## License

MIT — do what you want with it.
