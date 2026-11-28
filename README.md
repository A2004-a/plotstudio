# PlotStudio

Browser-based scientific graphing, worksheet analysis, curve-fitting, and publication charting workbench. Designed to run offline directly from disk (`file://`) or from any static web server (including GitHub Pages) with zero runtime build step.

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
