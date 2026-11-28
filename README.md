<p align="center">
  <img src="docs/assets/plotstudio-icon.png" width="80" alt="PlotStudio Logo">
</p>

<h1 align="center">PlotStudio</h1>

<p align="center">
  <strong>Offline-first scientific graphing, worksheet analysis, curve-fitting, and publication charting workbench.</strong><br>
  Runs directly from local disk (<code>file://</code>), static hosting / GitHub Pages, or native desktop &amp; mobile packages.
</p>

<p align="center">
  <a href="#screenshots">Screenshots</a> ·
  <a href="#features">Features</a> ·
  <a href="#download--install-by-os">Download</a> ·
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

## Features

- **Worksheet & Formula Engine**: Multi-sheet `Book` MDI windows, live `F(x)=` column formulas, unit auto-detection, inline column sparklines, live `Σ Stats` footer, conditional formatting, data validation, pivot/reshape, and CSV/TSV/XLSX/JSON import.
- **Publication Charting**: Line, scatter, bar, stacked area, error bars, box/violin/raincloud, histogram/KDE/ECDF/ridgeline, polar/wind rose, ternary, candlestick, Kriging contour, Sankey, chord, slope, quiver, Bode, and Smith charts.
- **Legend Studio & Export Center**: Per-series color boxes, custom legend labels/frames, journal presets, vector SVG/PDF export, multi-panel Layout Composer, and DPI-scaled PNG/JPEG export (`Show / Auto / Hide` legend modes).
- **Curve Fitting & Solvers**: Weighted bounded Levenberg–Marquardt regression, NLFit Pro, multi-peak fitting, 95% confidence and prediction intervals, plus Bayesian MCMC and LP/Pareto optimization.
- **Signal Processing & Spectroscopy**: Welch PSD, STFT spectrogram, continuous wavelets, Savitzky–Golay smoothing, AsLS/arPLS baseline subtraction, peak finding, chromatography, DSC/TGA thermal analysis, and 2D-COS spectroscopy.
- **Statistics, Quality & Calculus**: Descriptive statistics, ANOVA & Tukey compact letter display, Kaplan–Meier survival, ROC/AUC, PCA/clustering, SPC control charts, DOE/RSM, ARIMA/time-series, plus PSCalc symbolic differentiation, quadrature, and RK45 ODE solvers.
- **Productivity & Automation**: Plain-language **Auto** command bar, command palette (`Ctrl+K`), sandboxed JavaScript and Python analysis consoles, undo history timeline, and single-click **Auto / Light / Dark** theming.

---

## Download & Install by OS

| OS | Direct App Download | Format | How to Install / Run |
| :--- | :--- | :--- | :--- |
| **Windows (64-bit / 32-bit)** | [**PlotStudio-Setup-2026.1.0-win64.exe**](https://github.com/A2004-a/plotstudio/releases/latest/download/PlotStudio-Setup-2026.1.0-win64.exe) · [32-bit `.exe`](https://github.com/A2004-a/plotstudio/releases/latest/download/PlotStudio-Setup-2026.1.0-win32.exe) | `.exe` installer | Double-click the `.exe` setup to install locally with Desktop &amp; Start Menu shortcuts (unsigned build: choose **More info → Run anyway** if SmartScreen prompts). |
| **macOS** | [**PlotStudio-2026.1.0-macOS.dmg**](https://github.com/A2004-a/plotstudio/releases/latest/download/PlotStudio-2026.1.0-macOS.dmg) | `.dmg` disk image (`.app`) | Open the `.dmg`, drag **PlotStudio.app** to **Applications**, then right-click **Open** (first launch only on unsigned builds). |
| **Linux** | [**plotstudio_2026.1.0_all.deb**](https://github.com/A2004-a/plotstudio/releases/latest/download/plotstudio_2026.1.0_all.deb) · [Universal `.sh`](https://github.com/A2004-a/plotstudio/releases/latest/download/PlotStudio-Setup-2026.1.0.sh) | `.deb` package &amp; `.sh` installer | Debian/Ubuntu/Mint: `sudo apt install ./plotstudio_2026.1.0_all.deb`<br>Other distros: `bash PlotStudio-Setup-2026.1.0.sh` |
| **Android** | [**PlotStudio-2026.1.0-android.apk**](https://github.com/A2004-a/plotstudio/releases/latest/download/PlotStudio-2026.1.0-android.apk) | `.apk` Android package | Download `.apk` on Android and tap to install (offline `WebView` app with file import/export). |
| **iOS (iPhone / iPad)** | [**PlotStudio-2026.1.0-ios-unsigned.ipa**](https://github.com/A2004-a/plotstudio/releases/latest/download/PlotStudio-2026.1.0-ios-unsigned.ipa) · [Safari Web App](https://a2004-a.github.io/plotstudio/) | `.ipa` (sideload) / PWA | Sideload `.ipa` using AltStore, Sideloadly, or Xcode; or open in **Safari → Share → Add to Home Screen** (when GitHub Pages is enabled). |

> [!NOTE]
> Release packages and standalone offline builds (`dist/PlotStudio.html`) are built automatically via [GitHub Releases](https://github.com/A2004-a/plotstudio/releases).

---

## Quick Start

- **Open directly from disk**: Open `index.html` in Chrome, Edge, Safari, or Firefox (or launch from VS Code via `.vscode/launch.json`).
- **Run local static server**: `npm start` (serves at `http://127.0.0.1:4173/`).
- **Build single-file HTML**: `npm run build` (writes self-contained `dist/PlotStudio.html`).
- **Build desktop &amp; mobile packages**: `npm run build:packages` (`.exe`, `.deb`, `.sh`, macOS `.app`) and `npm run build:android` (signed `.apk`, requires Android SDK + JDK).

```bash
# Run repository verification checks
npm test

# Serve modular source locally over HTTP
npm start

# Build self-contained single-file bundle & OS packages
npm run build
npm run build:packages
npm run build:android
```

---

## Repository Structure

```text
.
├── index.html                    # Canonical HTML entrypoint (file:// & static web)
├── vendor/                       # Offline-safe UMD libraries (Chart.js, PapaParse, SheetJS)
├── styles/                       # Ordered CSS layers (tokens -> themes -> workspace -> suites -> polish)
├── src/
│   ├── core/                     # Boot shims, CDN/offline library loader, math helpers, core app runtime
│   ├── ui/                       # MDI windows, menus, command palette, toolbars, docks, export center, Pro Suites
│   ├── dialogs/                  # Peak Analyzer, Export Graph, Plot Details, Axes, Curve Fit, Error Bars dialogs
│   ├── data/                     # Matrix/imaging ops, folder import, validation, format importers, pivot, DAG
│   ├── plotting/                 # Error bars, PlotKit charts, vector SVG/PDF export, Axis Master, Legend Studio
│   ├── calculus/                 # PSCalc engine, derivatives, integration, symbolic formulas, ODEs, transforms
│   ├── signal/                   # Welch PSD, STFT spectrogram, ACF/wavelet, Signal Filter Pro, 2D-COS spectroscopy
│   ├── stats/                    # Curve fitting, ANOVA/normality, PCA/clustering, ROC, survival, SPC, Bayes MCMC
│   ├── science/                  # Analytical chemistry, domain fits, kinetics, CODATA, DOE/RSM, chromatography, DSC/TGA
│   ├── workbench/                # Plain-language Auto command bar & Batch Workflow runner
│   └── packaging/                # PWA/offline installer generator and isolated Windows executable stub payloads
├── platforms/
│   ├── android/                  # Native Android WebView APK project
│   └── ios/                      # Native iOS WKWebView Xcode project
├── docs/
│   ├── ARCHITECTURE.md           # Module load order and architecture notes
│   ├── assets/                   # README application logo asset
│   └── screenshots/              # Light and Dark workbench screenshots
├── scripts/
│   ├── lib/icon-assets.js        # PNG, ICO, and ICNS generator
│   ├── build-standalone.js       # Bundles index.html + assets into dist/PlotStudio.html
│   ├── build-packages.js         # Generates Windows .exe, Linux .deb/.sh, and macOS .app
│   ├── build-android.js          # Compiles and signs Android .apk (also configures local IDE classpath)
│   └── serve.js                  # Zero-dependency local HTTP dev server
├── tests/
│   └── verify-repo.js            # Automated integrity, syntax, ID, trademark, and bundle verification
└── .github/
    ├── ISSUE_TEMPLATE/
    ├── PULL_REQUEST_TEMPLATE.md
    └── workflows/                # ci.yml, pages.yml, and release.yml
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [CONTRIBUTING.md](CONTRIBUTING.md) before modifying module load order or styles.
