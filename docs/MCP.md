# PlotStudio Model Context Protocol (MCP) Server

PlotStudio includes a zero-dependency **Model Context Protocol (MCP)** stdio server ([`scripts/mcp-server.js`](../scripts/mcp-server.js)) that gives **Claude Code**, **OpenCode**, **Codex CLI**, **Google Antigravity**, and any standard MCP client full programmatic and visual control over the PlotStudio application.

Under the hood, the server launches PlotStudio over a local `127.0.0.1` HTTP server and drives a real Chrome or Microsoft Edge instance through Chrome DevTools Protocol (CDP), exposing 17 tools, 6 live resources, and 3 guided workflows over both NDJSON and `Content-Length` MCP stdio framing (`2024-11-05` through `2025-11-25`).

---

## Quick Setup

### 1. Project-Local Configuration (Included)

This repository ships ready-to-use workspace configs at its root:

| Client | Config File | Transport |
| :--- | :--- | :--- |
| **Claude Code** | [`.mcp.json`](../.mcp.json) | `stdio` (`node scripts/mcp-server.js`) |
| **OpenCode** | [`opencode.json`](../opencode.json) | `local` (`["node", "scripts/mcp-server.js"]`) |
| **Codex CLI** | [`.codex/config.toml`](../.codex/config.toml) | `[mcp_servers.plotstudio]` |
| **Antigravity** | [`.agents/mcp_config.json`](../.agents/mcp_config.json) | `mcpServers.plotstudio` |

### 2. Inspect or Install User-Global Configurations

Run the helper script to print ready-to-paste client snippets or write them into your home directory configs cleanly:

```bash
# Print snippets for all four clients
npm run mcp:setup

# Install globally for one client or all clients
node scripts/mcp-setup.js --install claude
node scripts/mcp-setup.js --install opencode
node scripts/mcp-setup.js --install codex
node scripts/mcp-setup.js --install antigravity
node scripts/mcp-setup.js --install all
```

### 3. Run Directly

```bash
npm run mcp
```

Diagnostic logs are emitted strictly to `stderr` so `stdout` carries clean JSON-RPC messages only.

---

## Environment Variables

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `PLOTSTUDIO_WORKDIR` | Repository root | Base workspace directory permitted for safe file imports/exports |
| `PLOTSTUDIO_ALLOW_ANY_PATH` | Unset (`0`) | Set to `1` only if you intentionally need reads/writes outside the workspace |
| `PLOTSTUDIO_BROWSER` | Auto-detected | Optional absolute path to Chrome, Chromium, or Microsoft Edge executable |

---

## Available MCP Tools (17)

| Tool | Read-Only | Purpose |
| :--- | :--- | :--- |
| `plotstudio_session` | No | Launch (headless or headed window, desktop or mobile viewport), inspect status/errors, reset, clear error logs, or close |
| `plotstudio_ui` | No | Switch views (`sheet`/`graph`/`report`), toggle Light/Dark/Auto theme, run menu/command palette or Auto prompts, open/inspect/interact with any Pro modal (`inspect_modal`, `interact_modal`), and close modals |
| `plotstudio_screenshot` | Yes | Capture high-DPI PNG screenshots of `full`, `graph`, `sheet`, or `modal` returning inline `image` blocks |
| `plotstudio_workbook` | No | List/add/duplicate/switch/rename/delete sheets & matrices, freeze columns, mask/unmask rows, undo/redo, serialize/restore `.plotstudio.json` projects |
| `plotstudio_sheet_read` | Yes | Read column metadata (`name`, `longName`, `units`, `comments`, `formula`, `type`) and paginated cell rows |
| `plotstudio_sheet_write` | No | Populate columns (`set_columns`), update cells, append rows, add columns, import CSV text, and edit column metadata/formulas |
| `plotstudio_data` | No | Multi-way Pivot tables, Stack/Unstack tidy reshape, SQL-style sheet Join (`inner`/`left`/`outer`), Filter, Impute (`mean`/`median`/`zero`/`locf`/`linear`), Sort, and local file import (`CSV`/`TSV`/`JSON`/`XLSX`) |
| `plotstudio_formula` | No | Apply live column formulas (`F(x)=`), execute vector DAG scripts, or evaluate safe scalar math expressions |
| `plotstudio_plot` | No | Configure graph types (`line`, `scatter`, `linesym`, `bar`, `area`, `boxplot`, `violin`, `histogram`, `contour`, `surface`, `polar`, PlotKit charts), palettes, journal presets, gridlines, error bars, legends, and annotations |
| `plotstudio_axis` | No | Configure X / Y / Double-Y scales (`linear`, `log10`, `ln`, `log2`, `sqrt`, `reciprocal`, `probit`), manual min/max bounds, and axis labels |
| `plotstudio_fit` | No | Standard fits, NLFit Pro (single curve, global multi-curve sharing, custom formulas, ODR/weighting), multi-peak deconvolution, and `compare_aicc` model ranking |
| `plotstudio_signal` | No | FFT/Butterworth filtering, smoothing, baseline subtraction (`arpls`/`airpls`/`asls`/`snip`/etc.), envelopes, Welch PSD, STFT spectrogram, CWT scalogram, DWT denoising, convolution/deconvolution/Hilbert, 2D-COS, HQI library matching, Kubelka-Munk, and ATR correction |
| `plotstudio_science` | No | Analytical chemistry (standard addition, ICH Q2 calibration, Bland-Altman, Passing-Bablok, Deming), Thermal (DSC Tg/enthalpy, TGA, Kissinger kinetics), Chromatography (USP plates, Van Deemter, Kovats RI), DOE/RSM/Desirability, Electrochemistry/Optics/XRD/Enzymes, ODE RK45/fit, CODATA 2022, unit conversion, and journal figure audit |
| `plotstudio_stats` | No | Hypothesis/ANOVA/normality/power tests, PCA/correlation/clustering/MLR/LDA, Kaplan-Meier/Cox PH/logistic/DeLong ROC/two-way & RM ANOVA/contingency, control charts/capability/Weibull/Gage R&R, ACF/decomposition/Holt-Winters/Mann-Kendall, Bayesian MCMC/Beta-AB/BCa bootstrap, LP/Nelder-Mead/Pareto, Kriging/TPS/IDW/variogram/volume, root finding, and numerical calculus |
| `plotstudio_layout` | No | Multi-panel Layout Composer Pro (capture, linked-axis sync, grid SVG compose), Graph Themes Pro presets & batch column cloning, Canvas ROI Gadgets (linear/Gaussian/integrate/rise-time/crosshair), and specialized diagrams (Ternary, Piper, Taylor, Meta-Analysis Forest) |
| `plotstudio_export` | No | Export single-chart `svg`, composed `layout_svg`, high-DPI `png`, `csv`, multi-sheet `xlsx`, `.plotstudio.json` projects, or persistent `report_sheet` / `report_markdown` outputs |
| `plotstudio_eval` | No | Execute custom diagnostic JavaScript inside the PlotStudio browser window and report any emitted runtime/console errors |

---

## Resources & Prompts

**Resources (`resources/list` / `resources/read`):**
- `plotstudio://session/state` — Live workbook sheets, active views, graph count, and runtime error status (`application/json`)
- `plotstudio://session/chart.svg` — Live vector SVG of the active chart (`image/svg+xml`)
- `plotstudio://session/layout.svg` — Live multi-panel composed layout SVG (`image/svg+xml`)
- `plotstudio://session/screenshot.png` — Binary PNG screenshot of the live workbench (`image/png`)
- `plotstudio://capabilities/catalog` — Live introspection of Pro modules, fit models, chart types, palettes, themes, and journal presets (`application/json`)
- `plotstudio://docs/architecture` — PlotStudio modular architecture documentation (`text/markdown`)

**Prompts (`prompts/list` / `prompts/get`):**
- `analyze_and_plot` — Load data, style chart, and visually inspect via screenshot
- `curve_fitting_workflow` — Inspect data, run NLFit regression, inspect residuals, and export figure
- `publication_export` — Apply journal preset, verify Dark/Light contrast, and export SVG/PNG/XLSX
