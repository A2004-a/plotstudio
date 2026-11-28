# PlotStudio

Browser-based scientific graphing, worksheet analysis, curve-fitting, and publication charting workbench. Designed to run offline directly from disk (`file://`) or from any static web server (including GitHub Pages) with zero runtime build step.

## Download & Install by OS

| OS | Download / Launch | Package / Mode | How to Run / Install |
| :--- | :--- | :--- | :--- |
| **Windows** | [Download ZIP](https://github.com/A2004-a/plotstudio/archive/refs/heads/main.zip) · [Standalone Build (CI)](https://github.com/A2004-a/plotstudio/actions/workflows/ci.yml) | Modular app (`index.html`) or `dist/PlotStudio.html` (`npm run build`) | Extract the ZIP and open `index.html` in Edge or Chrome, or install as a desktop app via browser menu → **Apps / Install app**. |
| **macOS** | [Download ZIP](https://github.com/A2004-a/plotstudio/archive/refs/heads/main.zip) · [Standalone Build (CI)](https://github.com/A2004-a/plotstudio/actions/workflows/ci.yml) | Modular app (`index.html`) or `dist/PlotStudio.html` (`npm run build`) | Extract the ZIP and open `index.html` in Safari, Chrome, or Edge (or run `npm start` and use **Add to Dock** / **Install app**). |
| **Linux** | [Download ZIP](https://github.com/A2004-a/plotstudio/archive/refs/heads/main.zip) · [Standalone Build (CI)](https://github.com/A2004-a/plotstudio/actions/workflows/ci.yml) | Modular app (`index.html`) or `dist/PlotStudio.html` (`npm run build`) | Extract the ZIP and open `index.html` in Chromium, Chrome, or Firefox, or run `npm start` for local static serving. |
| **Android** | [Web / PWA (GitHub Pages)](https://a2004-a.github.io/plotstudio/) · [Download ZIP](https://github.com/A2004-a/plotstudio/archive/refs/heads/main.zip) | Installable Web App (PWA) or local HTML | Open in Chrome or Edge on Android and tap menu (**⋮**) → **Install app** / **Add to Home screen** *(enable **Settings → Pages → GitHub Actions** to host online)*. |
| **iOS (iPhone / iPad)** | [Web / Home Screen App (GitHub Pages)](https://a2004-a.github.io/plotstudio/) · [Download ZIP](https://github.com/A2004-a/plotstudio/archive/refs/heads/main.zip) | Web App (`apple-mobile-web-app-capable`) | Open in **Safari** → tap **Share** → **Add to Home Screen** → **Add** *(requires hosting over HTTPS such as GitHub Pages or extracting to Files)*. |

> [!TIP]
> All five platforms run the exact same workbench codebase. For a single portable HTML file you can copy anywhere offline, run `npm run build` (generates `dist/PlotStudio.html`) or download the `PlotStudio-standalone` artifact from [GitHub Actions](https://github.com/A2004-a/plotstudio/actions/workflows/ci.yml).

## Quick Start

- **Open directly from disk**: Double-click `index.html` (or launch via `.vscode/launch.json` in VS Code).
- **Serve locally with Node**: Run `npm start` and open `http://127.0.0.1:4173/`.
- **Build single-file distribution**: Run `npm run build` (requires Node.js >= 18) to output a self-contained portable build at `dist/PlotStudio.html`.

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
├── docs/
│   └── ARCHITECTURE.md           # Module load order and architecture notes
├── scripts/
│   ├── build-standalone.js       # Bundles index.html + assets into dist/PlotStudio.html
│   └── serve.js                  # Zero-dependency local HTTP dev server
├── tests/
│   └── verify-repo.js            # Automated integrity, syntax, ID, trademark, and bundle verification
└── .github/
    ├── ISSUE_TEMPLATE/
    ├── PULL_REQUEST_TEMPLATE.md
    └── workflows/                # ci.yml (verify + build artifact) and pages.yml (GitHub Pages deploy)
```

## Scripts

```bash
# Run full repository verification
npm test

# Start local static server on http://127.0.0.1:4173/
npm start

# Build single-file portable distribution in dist/PlotStudio.html
npm run build
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [CONTRIBUTING.md](CONTRIBUTING.md) before modifying module load order or styles.
