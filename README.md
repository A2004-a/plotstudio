# PlotStudio

Browser-based scientific graphing, worksheet analysis, curve-fitting, and publication charting workbench. Designed to run offline directly from disk (`file://`) or from any static web server (including GitHub Pages) with zero runtime build step.

## Download & Install by OS

| OS | Direct App Download | Format | How to Install / Run |
| :--- | :--- | :--- | :--- |
| **Windows (64-bit / 32-bit)** | [**PlotStudio-Setup-2026.1.0-win64.exe**](https://github.com/A2004-a/plotstudio/releases/latest/download/PlotStudio-Setup-2026.1.0-win64.exe) · [32-bit `.exe`](https://github.com/A2004-a/plotstudio/releases/latest/download/PlotStudio-Setup-2026.1.0-win32.exe) | `.exe` installer | Double-click the `.exe` setup to install locally with Desktop & Start Menu shortcuts (unsigned build: choose **More info → Run anyway** if SmartScreen prompts). |
| **macOS** | [**PlotStudio-2026.1.0-macOS.dmg**](https://github.com/A2004-a/plotstudio/releases/latest/download/PlotStudio-2026.1.0-macOS.dmg) | `.dmg` disk image (`.app`) | Open the `.dmg`, drag **PlotStudio.app** to **Applications**, then right-click **Open** (first launch only on unsigned builds). |
| **Linux** | [**plotstudio_2026.1.0_all.deb**](https://github.com/A2004-a/plotstudio/releases/latest/download/plotstudio_2026.1.0_all.deb) · [Universal `.sh`](https://github.com/A2004-a/plotstudio/releases/latest/download/PlotStudio-Setup-2026.1.0.sh) | `.deb` package & `.sh` installer | Debian/Ubuntu/Mint: `sudo apt install ./plotstudio_2026.1.0_all.deb`<br>Other distros: `bash PlotStudio-Setup-2026.1.0.sh` |
| **Android** | [**PlotStudio-2026.1.0-android.apk**](https://github.com/A2004-a/plotstudio/releases/latest/download/PlotStudio-2026.1.0-android.apk) | `.apk` Android package | Download `.apk` on Android and tap to install (offline `WebView` app with file import/export). |
| **iOS (iPhone / iPad)** | [**PlotStudio-2026.1.0-ios-unsigned.ipa**](https://github.com/A2004-a/plotstudio/releases/latest/download/PlotStudio-2026.1.0-ios-unsigned.ipa) · [Safari Web App](https://a2004-a.github.io/plotstudio/) | `.ipa` (sideload) / PWA | Sideload `.ipa` using AltStore, Sideloadly, or Xcode; or open in **Safari → Share → Add to Home Screen** (when GitHub Pages is enabled). |

> [!NOTE]
> All platform releases and standalone builds (`dist/PlotStudio.html`) are built automatically via [GitHub Actions Releases](https://github.com/A2004-a/plotstudio/releases). To build locally:
> - `npm run build` → `dist/PlotStudio.html`
> - `npm run build:packages` → `.exe`, `.deb`, `.sh`, and macOS `.app` under `dist/packages/`
> - `npm run build:android` → signed `.apk` under `dist/packages/` (requires Android SDK + JDK)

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
