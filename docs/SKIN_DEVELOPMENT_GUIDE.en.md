# HyperExController (HEC) Skin Development Guide

> **Language / 语言**：[简体中文](SKIN_DEVELOPMENT_GUIDE.md) | English
>
> Applies to **HyperExController v1.7+** · Online Studio: [studio.hec.fan](https://studio.hec.fan) · Quick Contract: [SKIN_CONTRACT.md](SKIN_CONTRACT.md) · JSON Schema: [skin.schema.json](../skin.schema.json)

---

## 1. Architecture & Design Principles

HEC uses a **purely declarative, Zero-JS** skin architecture. Custom skins run inside a strict sandbox so you can either re-theme colors in minutes or completely redesign the Control Mode home screen—without ever touching or interfering with espresso machine control loops.

### 1.1 Two Levels of Customization

| Level | Required Files | Capabilities | Best For |
| --- | --- | --- | --- |
| **Level 1: Theme / Color Skin** | `skin.json` + `theme.css` | Global UI colors, typography, radii/borders/shadows, and all Canvas chart & phase-pill palettes | Fast theming (amber dark, daylight light, pure OLED black, glass accents) |
| **Level 2: Custom Home Layout** | `skin.json` + `theme.css` + `home.html` + `home.css` | Everything in Level 1 plus a completely custom Control Mode layout wired to live telemetry, actions, and host chart slots | Barista wall displays, compact dashboards, portrait/custom aspect-ratio screens |

### 1.2 Security & Crash Recovery

- **Zero JavaScript**: ZIP import, online catalog installation, LAN hot reload, and WebView asset interception enforce a strict static file allowlist (`.js` / `.mjs` are unconditionally rejected). `home.html` is sanitized via `DOMParser` before mounting to strip blocked tags, inline `on*` handlers, and dangerous URLs.
- **Isolated Asset Channel**: External skins are stored in the app's private `files/skins/<id>/` directory and served through `shouldInterceptRequest` at `https://appassets.androidplatform.net/skins/<id>/...`.
- **3-Second Boot Watchdog**: Custom skins enter a 3-second safety window (`hec_skin_boot_pending`) on startup. If an uncaught error or crash occurs during that window, HEC automatically falls back to `default` on the next launch so the app can never be soft-bricked.

---

## 2. Directory Layout & `skin.json` Manifest

### 2.1 Recommended Structure

```text
my-skin/
├── skin.json          # Required: manifest & Canvas palette
├── theme.css          # Recommended: global theme styles (all views & modals)
├── home.html          # Optional: custom Control Mode HTML fragment (Level 2)
├── home.css           # Optional: styles loaded only while homeHtml is active
├── preview.webp       # Recommended: 16:10 catalog cover (960x600 or 1280x800, <=120KB; preview.png also supported)
└── assets/            # Optional: images, SVGs, or custom fonts (.webp/.png/.svg/.woff2, etc.)
    ├── bg.webp
    └── custom-font.woff2
```

> When packaging a ZIP, `skin.json` may live either at the ZIP root or inside a single top-level folder. `__MACOSX/` and `.DS_Store` entries are automatically ignored.

### 2.2 `skin.json` Fields

Associate [`skin.schema.json`](../skin.schema.json) in your editor for autocomplete and validation.

| Field | Type | Required | Default | Description |
| --- | --- | :---: | --- | --- |
| `id` | `string` | **Yes** | — | Unique identifier matching `^[a-zA-Z0-9_-]{1,40}$`. Cannot collide with built-in IDs (case-insensitive: `default`, `light`, `oled`, `barista`, `rose`) |
| `name` | `string` | **Yes** | — | Primary / Chinese display name |
| `nameEn` | `string` | No | same as `name` | English display name |
| `version` | `string` | No | `"1.0.0"` | Semantic version string |
| `author` | `string` | No | — | Author name |
| `description` | `string` | No | — | Short description |
| `colorScheme` | `"dark" \| "light"` | No | `"dark"` | Applied to root `color-scheme` (affects scrollbars and native controls) |
| `themeColor` | `string` | No | `"#121418"` | Updates `<meta name="theme-color">` |
| `designW` | `number` | No | `1280` | Reference viewport width (px) for `window.__hecViewport.setDesign()` |
| `designH` | `number` | No | `800` | Reference viewport height (px) |
| `themeCss` | `string` | No | `""` | Relative path to global stylesheet (e.g. `"theme.css"`) |
| `homeHtml` | `string` | No | `""` | Relative path to custom home HTML fragment (e.g. `"home.html"`) |
| `homeCss` | `string` | No | `""` | Relative path to custom home stylesheet (e.g. `"home.css"`) |
| `standbyHtml` | `string` | No | `""` | Optional relative path to custom standby overlay HTML fragment (e.g. `"standby.html"`); same sanitization as `homeHtml`, forbids `data-hec-slot` and ignores `data-hec-action` |
| `standbyCss` | `string` | No | `""` | Optional relative path to custom standby stylesheet (e.g. `"standby.css"`), mounted on `#hecSkinStandbyCss` only while standby is visible |
| `minAppVer` | `string` | No | — | Optional minimum HEC version required (e.g. `"1.71"` or `"1.71.0"`), forwarded to `skins.json` |
| `preview` | `string` | No | auto-detect `preview.webp` / `preview.png` | Relative path to 16:10 cover image (`.webp`/`.png` only; recommended `960×600` or `1280×800`, ≤120KB, max 512KB), shown in HEC's online skin catalog |
| `assets` | `string[]` | No | `[]` | **For LAN Hot Reload**: list extra static asset relative paths (e.g. `["assets/bg.webp"]`) so LAN reload fetches them alongside CSS/HTML |
| `canvas` | `object` | No | `DEFAULT_CANVAS` | Partial overrides merged onto `DEFAULT_CANVAS` (`window.HecTheme`) |

### 2.3 `canvas` Palette Keys

`canvas` is merged onto `DEFAULT_CANVAS` (`phasePill` merged separately) and exposed as `window.HecTheme` for live charts, profile picker mini-charts, profile editor, and replay charts:

<details>
<summary>Expand all 29 palette keys + 6 phasePill pairs with defaults</summary>

#### Curve Colors (12)
| Key | Default | Usage |
| --- | --- | --- |
| `raw` | `#63d89b` | Primary raw cup flow / pressure curve |
| `raw2` | `#ffffff` | Secondary raw curve |
| `decaid` | `#c77dff` | Calculated cup flow (Decaid) reference curve |
| `target` | `#f0c75e` | Target profile curve |
| `cmd` | `#e8833a` | Commanded flow curve |
| `press` | `#63d89b` | Pressure curve |
| `press2` | `#63d89b` | Secondary pressure curve |
| `mflow` | `#6ea8fe` | Machine flow curve |
| `temp` | `#f2a0aa` | Temperature curve |
| `vec` | `#8fd7ff` | Upward trend vector |
| `vecdn` | `#e9c276` | Downward trend vector |
| `weight` | `#ffffff` | Weight curve |

#### Main Chart Chrome (8)
| Key | Default | Usage |
| --- | --- | --- |
| `grid` | `#232830` | Main chart grid lines |
| `axis` | `#7d8592` | Main chart axis labels |
| `halo` | `#171a1f` | Label halo stroke color (match chart background) |
| `bandTxt` | `rgba(232,234,238,.45)` | Step band label text |
| `nowLine` | `rgba(232,234,238,.35)` | Current-time vertical marker |
| `nowTxt` | `#b7bfcc` | Current-time label text |
| `stepAltA` | `rgba(110,168,254,.07)` | Alternating step band fill A |
| `stepAltB` | `rgba(232,234,238,.05)` | Alternating step band fill B |

#### Popup / Editor / Replay Charts (9)
| Key | Default | Usage |
| --- | --- | --- |
| `popGrid` / `popSplit` / `popAxis` | `rgba(255,255,255,0.06)` / `rgba(255,255,255,0.11)` / `#6c7483` | Profile modal mini-chart grid, split line, axis |
| `edtGrid` / `edtSplit` | `rgba(255,255,255,0.07)` / `rgba(255,255,255,0.14)` | Profile editor grid & split line |
| `edtHandle` / `edtHandleStroke` | `#e8eaee` / `#121418` | Profile editor drag handle fill & stroke |
| `replayGrid` / `replayAxis` | `#2b3038` / `#7d8592` | Replay chart grid & axis |

#### Phase Pills `phasePill` (6 `[background, foreground]` pairs)
- `stage1`: `["#20304d", "#9cc0ff"]`
- `stage2`: `["#3d2c17", "#f5c078"]`
- `stage3`: `["#173a2a", "#8fe0b0"]`
- `dumping`: `["#3d1d22", "#f2a0aa"]`
- `soak`: `["#322040", "#d5a8f5"]`
- `idle`: `["#2a2f37", "#cfd5de"]`

</details>

---

## 3. Styling Guide (`theme.css`)

### 3.1 Host `:root` CSS Variables

The host `index.html` defines 17 core CSS custom properties:

```css
:root {
  --tech: 'Orbitron', 'Segoe UI', ui-monospace, monospace;
  --bg: #121418;          /* Page background */
  --bg-header: #171a1f;   /* Top header bar */
  --bg-surface: #14171c;  /* Sidebar / secondary surface */
  --bg-card: #191d23;     /* Cards */
  --bg-input: #0e1116;    /* Inputs & dropdown buttons */
  --bg-chart: #171a1f;    /* Chart containers */
  --border: #262a31;      /* Primary border */
  --border-soft: #20242b; /* Subtle border */
  --text: #e8eaee;        /* Primary text */
  --text-sub: #c6ccd6;    /* Secondary text */
  --text-mute: #8b93a1;   /* Muted text */
  --text-dim: #6b7380;    /* Dim text */
  --btn-bg: #2a2f37;      /* Default button background */
  --btn-fg: #cfd5de;      /* Default button foreground */
  --accent: #e8833a;      /* Primary accent */
  --accent-ink: #1a1208;  /* Text on accent buttons */
}
```

### 3.2 Selectors & LAN Hot Reload Compatibility

1. **Override key host selectors as well as variables**: Some host elements in `index.html` use explicit default colors. For a complete re-theme (especially light or stylized skins), override core selectors (`body`, `header`, `aside`, `.card`, `.dial`, `.chartbox`, `.hec-chartbox`, buttons, modals). See [`studio/skins/light/theme.css`](../studio/skins/light/theme.css) and [`studio/skins/rose/theme.css`](../studio/skins/rose/theme.css) as references.
2. **Support `_dev_live` for LAN hot reload**:
   - During LAN hot reload, HEC writes the skin to the `_dev_live` slot, setting `<html data-skin="_dev_live">`.
   - Because `skin.js` unloads `<link id="hecSkinCss">` whenever you switch skins, match both your skin ID and `_dev_live` (or target `:root` directly):
   ```css
   :root[data-skin="my-skin"],
   :root[data-skin="_dev_live"] {
     --bg: #14110e;
     --accent: #f5b841;
   }
   ```

### 3.3 Android WebView Performance Rules (Critical)

> [!CAUTION]
> Verified on real Android tablets (fixed in HEC v1.6) — breaking these rules causes **blank live charts** or **severe frame drops**:
> 1. **Never** put `backdrop-filter` on chart containers (`.chartbox`, `.hec-chartbox`, `.events`, `.transport`). Android WebView pulls hardware-accelerated 2D Canvas into the blur compositing layer, rendering it blank.
> 2. **Never** put `backdrop-filter` on 8 Hz live-updating areas (`header`, `.card`, `.hec-cards .card`, `.dial`, `.hecbox`) or full-screen backdrops (`.modal-dim`, `.arm-dim`).
> 3. **Never** use `background-attachment: fixed` on `body`.
> 4. Keep `backdrop-filter` restricted to **static modals / dropdown panels** (`.modal`, `.modedrop-panel`) at ≤ `blur(10px)`.

---

## 4. Custom Home Layout Guide (`home.html` + `home.css`)

When `homeHtml` is set in `skin.json`, HEC hides the default Control Mode sidebar and main view (`#controlAside`, `#controlView`, `#sideToggle`), toggles `.skin-custom-home` on `<body>`, and mounts sanitized `home.html` into `#skinHome`. Switching to Replay Mode automatically restores the native view and returns host slot nodes.

### 4.1 Live Data Binding (`data-hec-bind` / `data-hec-show` / `data-hec-hide`)

`publishSkinState()` publishes **34 state keys** (`null`/`undefined` render as `—` in `data-hec-bind`):

#### Text Bindings (25 keys for `data-hec-bind="<key>"`)

| Group | Keys | Description / Example |
| --- | --- | --- |
| **Connection & State** | `state` / `stateRaw` | Localized machine state label / raw state (`idle`, `espresso`, `sleeping`) |
| | `connState` / `connLabel` | Connection state (`idle`/`ok`/`err`) / host address or "Disconnected" |
| | `sleepLabel` | Dynamic label ("Sleep" / "Wake") |
| **Profile & Targets** | `algMode` | Active control algorithm mode |
| | `curveName` / `curveTag` | Active profile name / profile summary tag |
| | `targetTemp` / `targetWeight` | Target temperature (`92.0`) / target yield (`36.0`) |
| **Live Telemetry** | `time` / `phase` | Shot timer (`0:00.0`) / active phase name |
| | `weight` / `flow` | Scale weight (g) / cup flow or shot average (g/s) |
| | `pressure` / `temp` / `mflow` | Pressure (bar) / mix temp (°C) / machine flow (ml/s) |
| | `trendAng` / `waterMm` | Trend angle (e.g. `12°`) / water level (e.g. `42.5 mm`) |
| **Grinder & Smart Brew** | `grinderName` / `grinderGap` / `grinderUnit` / `grinderRpm` | Grinder name / burr gap / unit (`um`) / RPM |
| | `equipLabel` / `equipTool` | Smart Brew toggle label ("Smart Brew On" / "Smart Brew") / active recognized brew tool name |

#### Boolean Visibility (9 keys for `data-hec-show="<key>"` or `data-hec-hide="<key>"`)

`isHx`, `extracting`, `locked`, `asleep`, `connected`, `hasGrinder`, `takeover`, `equipOn`, `hasEquipTool`.

```html
<!-- Show control mode toggle only in HX mode -->
<button type="button" data-hec-action="alg-mode" data-hec-show="isHx">
  <span data-i18n="控制模式">Mode</span>
  <b data-hec-bind="algMode">—</b>
</button>
```

### 4.2 Interactive Actions (`data-hec-action`, 21 total)

| Category | Action Names | Behavior |
| --- | --- | --- |
| **Profiles** | `pick-curve` / `new-curve` / `edit-curve` / `import-curve-share` | Open profile picker / create profile / edit active profile / download profile by share code |
| **Temp Dial** | `temp-up` / `temp-down` / `temp-keypad` | Step target temp + / − / open numeric keypad |
| **Weight Dial** | `weight-up` / `weight-down` / `weight-keypad` | Step target weight + / − / open numeric keypad (locked in HX mode) |
| **Smart Brew** | `equip-open` / `equip-toggle` / `equip-tools` | Enable & open Smart Brew modal / toggle Smart Brew on or off / open brew tool list modal |
| **Control & System** | `tare` / `conn` / `alg-mode` / `sleep` / `grinder` / `review-score` / `settings` / `mode-replay` | Tare scale / host address modal / switch control mode / sleep modal / grinder switch / review last shot score / settings / switch to Replay Mode |

### 4.3 Host Composite Slots (`data-hec-slot`, 3 total)

Reparents native host widgets (preserving live Canvas instances and event listeners) into your layout:

| Slot | Mounted Host Nodes | Notes |
| --- | --- | --- |
| `data-hec-slot="charts"` | `#boxFlow`, `#boxPress`, `#boxMerge` | Use `display: flex` or `grid` with `min-height: 0` so canvases resize properly |
| `data-hec-slot="takeover"` | `#takeoverBanner` | Place above charts to display HX takeover banner |
| `data-hec-slot="grinder"` | `#cardGrinder` | Mounts the full native grinder card |

### 4.4 Root State Attributes (8 attributes on `#skinHome`)

Synced automatically for pure-CSS state styling in `home.css`:

- `data-hec-state` (`stateRaw || 'idle'`)
- `data-hec-conn` (`connState || 'idle'`)
- `data-hec-hx` (`"1"` / `"0"`)
- `data-hec-extracting` (`"1"` / `"0"`)
- `data-hec-locked` (`"1"` / `"0"`)
- `data-hec-weight-locked` (`"1"` / `"0"`, equals `locked || isHx`)
- `data-hec-asleep` (`"1"` / `"0"`)
- `data-hec-equip` (`"1"` / `"0"`, Smart Brew enabled state)

```css
#skinHome[data-hec-extracting="1"] .my-timer { color: var(--accent); }
#skinHome[data-hec-locked="1"] .my-dial-btn { opacity: .45; pointer-events: none; }
#skinHome[data-hec-weight-locked="1"] .my-weight-dial { opacity: .45; }
```

### 4.5 i18n & HTML Sanitization Rules

- **Localization**: Add `data-i18n="<key>"` or `data-i18n-title="<key>"` to static labels; HEC translates them automatically on mount and language switch.
- **Blocked in `home.html`** (stripped at runtime and rejected by CI):
  - Tags: `<script>`, `<iframe>`, `<object>`, `<embed>`, `<link>`, `<style>`, `<meta>`, `<base>`, `<form>`, `<noscript>`, `<template>`, `<svg>`, `<math>`, `<foreignobject>`, `<set>`, `<animate>`, `<animatemotion>`, `<animatetransform>`, `<use>`, `<feimage>`.
  - Attributes: any `on*` inline event handler, `id`, `srcdoc`.
  - URLs: `javascript:`, `vbscript:`, or `data:text/html` in `href`, `src`, `xlink:href`, `action`, `formaction`, `poster`.

> Complete custom home examples: [`studio/skins/barista/home.html`](../studio/skins/barista/home.html) and [`templates/custom-home/`](../templates/custom-home/).

### 4.6 Custom Standby Overlay (`standbyHtml` + `standbyCss`, Optional)

HEC ships 5 built-in pure-black `#000000` seamless `HEC` + `Orbitron` clock/date standby themes (`default` brushed titanium-copper with 20s sheen sweep, `light` pure ink flying-white, `oled` liquid ice crystal glass, `barista` forged bronze/brass, `rose` Blue Iris `#5A5B9F` violet frosted soap bubbles + white-glass clock).

Skins may optionally declare `standbyHtml` / `standbyCss` to customize the standby screen:
- **Security & fallback**: Shares `homeHtml` sanitization; `data-hec-slot` is stripped and `data-hec-action` is ignored (single tap anywhere exits back to home without click bleed-through). Missing, failed, or empty sanitized HTML falls back cleanly to the built-in standby (`default` titanium-copper for third-party skins).
- **Scoped stylesheet & burn-in shift**: `#hecSkinStandbyCss` is mounted and the 1s clock timer runs only while standby is visible; the host applies a `±2px` pixel shift every 60s.
- **Allowed `data-hec-bind` keys (11)**: `clock` (`HH:MM:SS`), `clockHm` (`HH:MM`), `clockSec` (`SS`), `date`, `weekday`, `state`, `stateRaw`, `asleep`, `connected`, `temp`, `waterMm` (plus `data-i18n` / `data-i18n-title`).
- **Studio preview**: Click **`Standby`** in `studio.hec.fan`'s top bar to preview and single-tap back to the previous scene, with full hot reload for `standby.html` / `standby.css`.

---

## 5. Development & Debugging Workflow

### 5.1 Zero-Setup Preview: [studio.hec.fan](https://studio.hec.fan)

1. Copy [`templates/minimal-color/`](../templates/minimal-color/) or [`templates/custom-home/`](../templates/custom-home/) to a local folder.
2. Open [https://studio.hec.fan](https://studio.hec.fan) and drop or pick your skin folder (supports local folder hot reload).
3. Toggle scenes in the top bar: **Idle / Extracting / Takeover / Sleep / Summary / Report & AI / Smart Brew / 1280×800 / 1920×1080**.
4. Click **Export ZIP** to generate a ready-to-import skin package.

### 5.2 On-Device LAN Hot Reload + Skin Demo Mode (HEC v1.7+)

Test real tablet fonts, touch targets, and Android WebView rendering **without connecting a coffee machine or re-zipping**:

1. **Serve your skin folder over LAN**:
   ```bash
   npx serve -l 8080 .
   # or Python 3
   python -m http.server 8080
   ```
   > If your skin uses extra fonts or images, list their relative paths in `skin.json`'s `"assets": [...]` array.
2. **Pull in HEC App**:
   - Open **Settings → UI Settings → Appearance & Skin → Developer Debug**.
   - Enter your LAN URL (e.g. `http://192.168.1.10:8080`) and load. HEC validates private-network rules and file allowlists, writes atomically to `_dev_live`, and applies immediately.
3. **Enable Skin Demo Mode**:
   - In the same collapsible section, toggle **Skin Demo Mode** (available while disconnected). HEC loops a 32-second simulated shot driving live curves and `HecSkin.publish`, and automatically exits when a real machine connects.

---

## 6. Security Limits, Validation & Publishing

### 6.1 Hard Limits (Enforced by App & CI)

| Check | Rule |
| --- | --- |
| Allowed extensions | `.json` `.css` `.html` `.svg` `.png` `.jpg` `.jpeg` `.webp` `.woff2` `.woff` `.ttf` `.otf` |
| Path safety | Relative paths only; no leading `/` or `\`, no `..`, no backslashes, no symlinks outside root |
| Size & file count | Single file ≤ **2 MB**; total extracted size ≤ **8 MB**; max **60** files |
| Declared files | Every `themeCss` / `homeHtml` / `homeCss` declared in `skin.json` must exist |

### 6.2 Local CLI Validation & Screenshots (Node.js ≥ 18)

```bash
# Static validation (zero external dependencies)
node tools/validate-skin.mjs skins/<your-skin-id>

# Validate and build deterministic ZIP
node tools/validate-skin.mjs skins/<your-skin-id> --pack dist/<your-skin-id>.zip

# Optional: run 4-scenario headless Chromium screenshots (requires playwright)
node tools/capture-skin.mjs skins/<your-skin-id> --out screenshots/<your-skin-id> --studio studio
```

### 6.3 Publishing to the Online Skin Catalog

1. Fork [ladiosupp/HEC-skins](https://github.com/ladiosupp/HEC-skins) and place your skin under `skins/<id>/` (folder name must exactly match `id` in `skin.json`).
2. Open a Pull Request targeting `main` (**modify only files inside `skins/<id>/`**; changes elsewhere are blocked by CI).
3. `PR Skin Check` runs static validation plus 4-scenario headless Chromium screenshots (idle / extracting / summary / widescreen) and posts a report comment on the PR.
4. Once merged to `main`, `Release Online Skins` automatically builds and publishes to `https://dl.hec.fan/skins.json` (with SHA256 verification, dual CF/GitHub links, and `<id>-preview.webp` `preview` / `previewFallback` URLs) for one-tap preview and installation inside HEC App.

---

## 7. Troubleshooting (FAQ)

| Issue | Likely Cause & Fix |
| --- | --- |
| **`theme.css` does not apply during LAN hot reload** | Selectors hardcode `:root[data-skin="my-skin"]`, while LAN reload uses `data-skin="_dev_live"`. Target `:root` or add `:root[data-skin="_dev_live"]`. |
| **Live charts render blank on tablet** | Remove any `backdrop-filter` on `.chartbox`, `.hec-chartbox`, or their ancestors. |
| **ZIP import says "unsupported file type"** | Remove non-allowlisted files (`.js`, `.md`, `.txt`, `Thumbs.db`) before zipping. |
| **Skin reverts to "Dark" after restart** | The 3-second boot watchdog caught a startup error. Inspect browser DevTools Console in `studio.hec.fan` and verify `skin.json`. |
| **Custom home chart area has 0 height** | Ensure the `data-hec-slot="charts"` container and its flex/grid parents set `min-height: 0` or an explicit height. |
| **Custom fonts/images 404 on LAN hot reload** | HTTP cannot list directory contents; declare extra static files in `skin.json`'s `"assets": [...]` array. |
