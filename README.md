<p align="center">
  <img src="docs/assets/plotstudio-icon.png" width="80" alt="PlotStudio Logo">
</p>

<h1 align="center">PlotStudio</h1>

<p align="center">
  <strong>Offline-first scientific graphing, worksheet analysis, curve-fitting, and publication charting workbench.</strong><br>
  Runs directly from local disk (<code>file://</code>), static web hosts, or native desktop and mobile installers.
</p>

<p align="center">
  <a href="#screenshots">Screenshots</a> ·
  <a href="#highlights">Highlights</a> ·
  <a href="#download--install-by-os">Downloads</a> ·
  <a href="#quick-start">Quick Start</a> ·
  <a href="#repository-structure">Structure</a> ·
  <a href="docs/ARCHITECTURE.md">Architecture</a>
</p>

<p align="center">
  <img src="docs/screenshots/workbench-light.png" alt="PlotStudio Light Mode Workbench" width="100%">
</p>

---

## Screenshots

<table>
  <tr>
    <td align="center" width="50%">
      <img src="docs/screenshots/workbench-light.png" alt="PlotStudio Light Theme Workbench"><br>
      <sub><b>Light Workbench</b> — Side-by-side worksheet (<code>Book1</code>), sparklines, live <code>Σ Stats</code>, publication plot (<code>Graph1</code>), and Descriptive Statistics</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/screenshots/workbench-dark.png" alt="PlotStudio Dark Theme &amp; Pro Suites"><br>
      <sub><b>Dark Theme &amp; Pro Suites Dock</b> — Adaptive dark UI with 25 categorized scientific, chemistry, statistical, and engineering tools</sub>
    </td>
  </tr>
</table>

---

## Highlights

| Domain | Capabilities |
| :--- | :--- |
| **Worksheet & Formulas** | Multi-sheet MDI books, live `F(x)=` equations, unit auto-detect, inline sparklines, `Σ Stats` footer, validation, conditional formatting, pivot/reshape, CSV/TSV/XLSX/JSON import |
| **Publication Charting** | Line, scatter, bar, stacked area, error bars, box/violin/raincloud, histogram/KDE/ECDF/ridgeline, polar, ternary, candlestick, Kriging contour, Sankey, chord, Bode, and Smith charts |
| **Legend & Export Studio** | Custom legend text and per-series color boxes, framed/unframed styles, journal presets, Layout Composer, vector SVG/PDF export, and scaled PNG/JPEG export (`Show / Auto / Hide` legend) |
| **Fitting & Optimization** | Bounded weighted Levenberg–Marquardt regression, NLFit Pro, multi-peak fitting, 95% confidence and prediction bands, Bayesian MCMC, and linear/Pareto optimization |
| **Signal & Spectroscopy** | Welch PSD, STFT spectrogram, continuous wavelets, Savitzky–Golay smoothing, AsLS/arPLS baselines, peak analyzer, chromatography, DSC/TGA thermal, and 2D-COS Noda spectroscopy |
| **Statistics & Calculus** | Descriptive stats, ANOVA + Tukey CLD, Kaplan–Meier survival, ROC/AUC, PCA/clustering, SPC control charts, DOE/RSM, ARIMA/time-series, plus PSCalc symbolic derivatives, quadrature, and RK45 ODEs |
| **Search Hub** (`Ctrl+K` / `⌘K`) | Commands, cells, columns, graphs, notes and a calculator (all local), plus 14 key-free online engines: OpenAlex, Crossref, Europe PMC, arXiv, DOAJ, Our World in Data, World Bank, Zenodo, DataCite, Figshare, Hugging Face, GitHub, Wikipedia and PubChem. World Bank and Our World in Data series import and plot in one click; 16 web search engines open in the browser |
| **Advanced Statistics** | Test Advisor (checks assumptions, picks the test, writes the methods text), linear mixed-effects models, ANCOVA, robust and quantile regression, PLS with cross-validation, t-SNE and DBSCAN |
| **Smart Tools** | Volcano plots and clustered heatmaps, graph export as a Python script, Chart Gallery with suggestions for your data, Fill by Example, and a Data Health Check with one-click, undoable fixes |
| **Workflow & Automation** | Plain-language **Auto** bar, command palette (`Ctrl+K`), sandboxed JavaScript and Python consoles, undo history timeline, and single-click **Auto / Light / Dark** theming |

---

## Download & Install by OS

| OS | Installer / Package | Format | Installation Notes |
| :--- | :--- | :--- | :--- |
| **Windows** | [**Win64 Setup `.exe`**](https://github.com/A2004-a/plotstudio/releases/latest/download/PlotStudio-Setup-2026.6.0-win64.exe) · [Win32 `.exe`](https://github.com/A2004-a/plotstudio/releases/latest/download/PlotStudio-Setup-2026.6.0-win32.exe) | `.exe` | Run setup to install locally with Desktop &amp; Start Menu shortcuts *(unsigned build: **More info → Run anyway** if prompted)*. |
| **macOS** | [**macOS Disk Image `.dmg`**](https://github.com/A2004-a/plotstudio/releases/latest/download/PlotStudio-2026.6.0-macOS.dmg) | `.dmg` (Universal `.app`) | Native Cocoa `WKWebView` app (Apple Silicon + Intel). Open `.dmg`, drag **PlotStudio.app** to **Applications**, then right-click **Open** on first launch. |
| **Linux** | [**Debian / Ubuntu `.deb`**](https://github.com/A2004-a/plotstudio/releases/latest/download/plotstudio_2026.6.0_all.deb) · [Universal `.sh`](https://github.com/A2004-a/plotstudio/releases/latest/download/PlotStudio-Setup-2026.6.0.sh) | `.deb` / `.sh` | `sudo apt install ./plotstudio_2026.6.0_all.deb` or `bash PlotStudio-Setup-2026.6.0.sh` |
| **Android** | [**Android Package `.apk`**](https://github.com/A2004-a/plotstudio/releases/latest/download/PlotStudio-2026.6.0-android.apk) | `.apk` | Download and install on Android (offline `WebView` app with file import and export). |
| **iOS** | [**iOS Unsigned `.ipa`**](https://github.com/A2004-a/plotstudio/releases/latest/download/PlotStudio-2026.6.0-ios-unsigned.ipa) · [Safari Web App](https://a2004-a.github.io/plotstudio/) | `.ipa` / PWA | Sideload `.ipa` via AltStore, Sideloadly, or Xcode; or use **Safari → Share → Add to Home Screen** when hosted on HTTPS. |

> [!NOTE]
> All platform installers and the offline standalone HTML build (`dist/PlotStudio.html`) are published on [GitHub Releases](https://github.com/A2004-a/plotstudio/releases).

---

## Quick Start

Run directly from disk (`index.html`), serve over HTTP, or build native installers locally with Node.js >= 18:

```bash
# 1. Verify modular integrity, JS syntax, DOM IDs, and standalone build
npm test

# 2. Serve locally over HTTP at http://127.0.0.1:4173/
npm start

# 3. Build single-file portable HTML (dist/PlotStudio.html)
npm run build

# 4. Build native packages (.exe, .deb, .sh, macOS .dmg) and Android .apk
npm run build:packages
npm run build:mac       # macOS .dmg only
npm run build:android
```

Launch from VS Code with [.vscode/launch.json](.vscode/launch.json) (`F5`), or double-click `index.html` in Chrome, Edge, Safari, or Firefox.

---

## Repository Structure

| Path | Description |
| :--- | :--- |
| `index.html` | Canonical entrypoint working over both `file://` and HTTP |
| `vendor/` | Offline UMD bundles (`Chart.js`, `PapaParse`, `SheetJS`) |
| `styles/` | 12 ordered stylesheets (`tokens` → `themes` → `suites` → `ui-polish`) |
| `src/core/` | Boot shims, CDN fallback loader, math helpers, and core app runtime |
| `src/ui/` | MDI windows, menus, command palette, toolbars, docks, export center, Pro Suites |
| `src/dialogs/` | Peak Analyzer, Export Graph, Plot Details, Axes, Curve Fit, and Error Bars |
| `src/data/` | Matrix ops, folder import, validation, format importers, pivot, formula DAG |
| `src/plotting/` | Error bars, PlotKit charts, vector SVG/PDF export, Axis Master, Legend Studio |
| `src/calculus/` | PSCalc engine, derivatives, integration, symbolic formulas, ODEs, transforms |
| `src/signal/` | Welch PSD, STFT, wavelets, Signal Filter Pro, and 2D-COS spectroscopy |
| `src/stats/` | NLFit Pro, ANOVA, PCA/clustering, ROC, survival, SPC, Bayes MCMC, optimization |
| `src/science/` | Analytical chemistry, domain fits, kinetics, CODATA, DOE/RSM, chromatography, DSC/TGA |
| `src/workbench/` | Plain-language **Auto** bar and Batch Workflow pipeline runner |
| `src/packaging/` | PWA/offline packager and Windows self-extracting stub payloads |
| `platforms/` | Native `macos/` (`WKWebView` Cocoa), `android/` (`WebView` APK), and `ios/` (`WKWebView` Xcode) projects |
| `docs/` | Architecture notes (`ARCHITECTURE.md`), app logo (`assets/`), and screenshots |
| `scripts/` | Standalone bundler, icon generator, desktop/Android packagers, dev & MCP stdio servers |
| `tests/` | Zero-dependency repository verification suite (`verify-repo.js`) |
| `.mcp.json`, `opencode.json`, `.codex/`, `.agents/` | Ready-to-use MCP client configurations for Claude Code, OpenCode, Codex CLI, and Antigravity |
| `.github/` | Issue/PR templates and CI, Pages, and Release GitHub Actions workflows |

---

## MCP Server Support

Control PlotStudio end-to-end from **Claude Code**, **OpenCode**, **Codex CLI**, or **Google Antigravity** over stdio JSON-RPC (17 tools, 6 resources, 3 guided workflows):

```bash
# Start MCP stdio server directly
npm run mcp

# Print or install user-global client configs (claude | opencode | codex | antigravity | all)
npm run mcp:setup -- --install all
```

See [MCP Server Documentation](docs/MCP.md) for setup details and the full tool reference.

---

## Documentation & Contributing

- [Architecture & Module Load Order](docs/ARCHITECTURE.md)
- [MCP Server Guide (Claude Code, OpenCode, Codex, Antigravity)](docs/MCP.md)
- [Contributing Guidelines](CONTRIBUTING.md)
