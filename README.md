<p align="center">
  <img src="docs/assets/plotstudio-icon.png" width="88" alt="PlotStudio logo">
</p>

<h1 align="center">PlotStudio</h1>

<p align="center">
  <strong>Scientific graphing, statistics and curve fitting in one app.</strong><br>
  Import your data, analyse it and export a publication-ready graph. Your data stays on your computer.
</p>

<p align="center">
  <a href="https://github.com/A2004-a/plotstudio/releases/latest"><img src="https://img.shields.io/github/v/release/A2004-a/plotstudio?label=release" alt="Latest release"></a>
  <a href="https://github.com/A2004-a/plotstudio/actions/workflows/ci.yml"><img src="https://github.com/A2004-a/plotstudio/actions/workflows/ci.yml/badge.svg" alt="Repository checks"></a>
  <img src="https://img.shields.io/badge/platforms-macOS%20%7C%20Windows%20%7C%20Linux%20%7C%20Android%20%7C%20iOS-2563c9" alt="macOS, Windows, Linux, Android and iOS">
</p>

<p align="center">
  <a href="#download">Download</a> ·
  <a href="#your-first-graph">Your first graph</a> ·
  <a href="#features">Features</a> ·
  <a href="#privacy-and-offline-use">Privacy</a> ·
  <a href="#build-from-source">Build from source</a> ·
  <a href="docs/ARCHITECTURE.md">Architecture</a>
</p>

<p align="center">
  <img src="docs/screenshots/workbench-light.png" alt="PlotStudio with a worksheet, a line graph and descriptive statistics side by side" width="100%">
</p>

| 41 graph types | 46 built-in fit models | 675 menu commands | 45 accuracy self-checks |
| :---: | :---: | :---: | :---: |
| Lines and bars to volcano plots and clustered heatmaps | Plus any equation you type | All searchable with `Ctrl+K` / `⌘K` | Run them yourself from the **Advanced** menu |

## Download

**Current version: 2026.6.0** (26 December 2026) · [Release page](https://github.com/A2004-a/plotstudio/releases/tag/v2026.6.0)

| System | File | How to install |
| :--- | :--- | :--- |
| **macOS** 11 or later, Apple silicon and Intel | [PlotStudio 2026.6.0 `.dmg`](https://github.com/A2004-a/plotstudio/releases/latest/download/PlotStudio-2026.6.0-macOS.dmg) | Open it and drag **PlotStudio** to **Applications**. See the note below for the first launch. |
| **Windows** | [2026.6.0 64-bit `.exe`](https://github.com/A2004-a/plotstudio/releases/latest/download/PlotStudio-Setup-2026.6.0-win64.exe) · [2026.6.0 32-bit `.exe`](https://github.com/A2004-a/plotstudio/releases/latest/download/PlotStudio-Setup-2026.6.0-win32.exe) | Run the setup. If Windows warns you, choose **More info → Run anyway**. |
| **Linux** | [2026.6.0 Debian / Ubuntu `.deb`](https://github.com/A2004-a/plotstudio/releases/latest/download/plotstudio_2026.6.0_all.deb) · [2026.6.0 other systems `.sh`](https://github.com/A2004-a/plotstudio/releases/latest/download/PlotStudio-Setup-2026.6.0.sh) | `sudo apt install ./plotstudio_2026.6.0_all.deb` or `bash PlotStudio-Setup-2026.6.0.sh` |
| **Android** 7 or later | [PlotStudio 2026.6.0 `.apk`](https://github.com/A2004-a/plotstudio/releases/latest/download/PlotStudio-2026.6.0-android.apk) | Open the file and allow the installation. |
| **iOS** 13 or later | [PlotStudio 2026.6.0 unsigned `.ipa`](https://github.com/A2004-a/plotstudio/releases/latest/download/PlotStudio-2026.6.0-ios-unsigned.ipa) | Needs a sideloading tool or Xcode; it is not on the App Store. |
| **Any browser** | [2026.6.0 single file `PlotStudio.html`](https://github.com/A2004-a/plotstudio/releases/latest/download/PlotStudio.html) | Download it and open it. Nothing to install. |

> [!IMPORTANT]
> The installers are not signed with a paid developer certificate, so your system may warn you the first time.
> On macOS, try to open the app once, then go to **System Settings → Privacy & Security** and choose **Open Anyway**. On macOS 14 and earlier you can right-click the app and choose **Open** instead.

Older versions are on the [releases page](https://github.com/A2004-a/plotstudio/releases).

## Your first graph

1. **Add data.** Click **Import** for a `.csv`, `.txt`, `.xlsx` or `.json` file, or paste cells from a spreadsheet.
2. **Choose a graph.** Open **Gallery** to see types suggested for your data, then click **Plot**.
3. **Analyse it.** Fit a curve from the panel on the right, or open **Analysis → Test Advisor**.
4. **Export it.** Click **PDF** for a vector file, or **Export** for other formats.

You can also type a request such as `A vs B` in the **Auto** bar under the graph.

## Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/test-advisor.png" alt="Test Advisor showing a Welch t-test, a graph of both groups and a results table"><br><sub><b>Test Advisor</b> checks your data, picks the test and writes the methods text</sub></td>
    <td width="50%"><img src="docs/screenshots/chart-gallery.png" alt="Chart gallery with suggested graph types"><br><sub><b>Chart gallery</b> suggests graphs that suit your data</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/search-hub.png" alt="Search Hub listing curve-fitting commands"><br><sub><b>Search Hub</b> finds commands, data, papers and datasets</sub></td>
    <td width="50%"><img src="docs/screenshots/workbench-dark.png" alt="PlotStudio in dark mode"><br><sub><b>Dark mode</b>, or let it follow your system</sub></td>
  </tr>
</table>

## Features

| Area | What you can do |
| :--- | :--- |
| **Worksheet** | Several sheets per project, live column formulas, sparklines, a statistics footer, validation, conditional formatting, and pivot and reshape tools. Edit, select, fill, copy and paste as in a spreadsheet |
| **Graphs** | Line, bar, area, error bars, box, violin, raincloud, histogram, density, ridgeline, heatmap, contour, 3D, polar, wind rose, candlestick, treemap, volcano and clustered heatmap, plus ternary, Sankey, chord, Bode and Smith charts |
| **Export** | Vector PDF and SVG, high-resolution PNG and JPEG, multi-panel page layouts, journal presets, and a Python script that redraws the graph (17 graph types) |
| **Curve fitting** | Weighted nonlinear fits with parameter limits, multi-peak fitting, confidence and prediction bands, model comparison and Bayesian MCMC |
| **Statistics** | t-tests, ANOVA with follow-up tests, nonparametric tests, mixed-effects models, ANCOVA, robust and quantile regression, survival, ROC, PCA, PLS, clustering, power analysis and control charts |
| **Signals and spectra** | FFT, filters, spectrograms, wavelets, smoothing, baseline correction, peak analysis, chromatography, thermal analysis and 2D correlation spectroscopy |
| **Calculus** | Derivatives, integration, root finding and differential equations |
| **Data clean-up** | A Data Health Check with one-click fixes you can undo, and Fill by Example |
| **Automation** | Plain-language **Auto** bar, batch workflows, JavaScript and Python consoles, and [control from AI coding tools](#control-it-from-ai-coding-tools) |

### Search Hub

Press `Ctrl+K` (`⌘K` on a Mac). One box searches your project and every command, and does quick calculations. It can also search 14 online sources, with no account or key:

- **Papers:** OpenAlex, Crossref, Europe PMC, arXiv, DOAJ
- **Datasets:** Our World in Data, World Bank, Zenodo, DataCite, Figshare, Hugging Face, GitHub
- **Reference:** Wikipedia, PubChem

World Bank and Our World in Data series can be imported and plotted in one click. The **Web** tab opens your search in any of 16 search engines in your browser.

### Keyboard shortcuts

| Windows / Linux | macOS | Action |
| :--- | :--- | :--- |
| `Ctrl+K` | `⌘K` | Search everything |
| `Ctrl+Z` / `Ctrl+Y` | `⌘Z` / `⇧⌘Z` | Undo / redo |
| `F2` | `F2` | Edit the selected cell |
| `Shift` + arrows | `Shift` + arrows | Extend the selection |
| `Ctrl+D` | `⌘D` | Fill down |

The full list is under **Help → Keyboard shortcuts**.

## Privacy and offline use

- Graphs, analysis and export run on your own device. PlotStudio has no account and does not upload your data.
- The installed apps and the downloaded HTML file work offline. Online search needs a connection, and so does the Python console, which downloads its engine when you start it.
- Online searches send your search words to the source you are using.
- **If you host PlotStudio on a website**, that copy loads Google Analytics. Installed and local copies do not. To switch it off, remove the `gtag` block in [`src/core/boot-shims.js`](src/core/boot-shims.js).

## Build from source

You need [Node.js](https://nodejs.org) 18 or later. There are no packages to install.

```bash
git clone https://github.com/A2004-a/plotstudio.git
cd plotstudio
npm start
```

Then open <http://127.0.0.1:4173/>. You can also open `index.html` directly in a browser.

| Command | Result |
| :--- | :--- |
| `npm test` | Checks file structure, syntax, versions and packages |
| `npm run build` | Builds the single file `dist/PlotStudio.html` |
| `npm run build:mac` | Builds the macOS `.dmg` in `exports/` |
| `npm run build:packages` | Builds the Windows, Linux and macOS packages |
| `npm run build:android` | Builds the Android `.apk` |

<details>
<summary><b>Repository structure</b></summary>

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

</details>

## Control it from AI coding tools

PlotStudio includes an MCP server, so **Claude Code**, **OpenCode**, **Codex CLI** and **Google Antigravity** can import data, make graphs and run analyses for you. It needs Chrome or Microsoft Edge.

```bash
npm run mcp                          # start the server
npm run mcp:setup -- --install all   # add it to all supported tools
```

See the [MCP guide](docs/MCP.md) for setup and the full tool list.

## Help and contributing

- **Found a bug or have an idea?** [Open an issue](https://github.com/A2004-a/plotstudio/issues) with the steps you took and what you expected.
- **Want to change the code?** Read the [contributing guide](CONTRIBUTING.md) and the [architecture notes](docs/ARCHITECTURE.md), then run `npm test` before opening a pull request.

## License

[MIT](LICENSE). The bundled libraries keep their own licences: Chart.js and Papa Parse (MIT) and SheetJS (Apache 2.0).
