# PlotStudio Architecture

## Runtime Execution Model

PlotStudio loads sequentially via `index.html` using classic scripts and ordered CSS stylesheets so the application functions identically from local disk (`file:///`) and static HTTP hosts (such as GitHub Pages).

### Head Load Phase (`index.html <head>`)
1. `src/core/boot-shims.js`: Visibility-aware timer/observer wrappers, sandbox-safe service worker helper, and optional analytics guard.
2. `vendor/`: Offline-first UMD bundles (`Chart.js`, `PapaParse`, `SheetJS`).
3. `src/core/lib-loader.js`: HTML escaper (`window.psEsc`) and fallback CDN loader if vendored globals are unavailable.
4. `styles/` (`11` ordered stylesheets):
   - `tokens.css` -> `themes-classic.css` -> `chrome-menus.css` -> `workspace-mdi.css` -> `dialogs-panels.css` -> `workbench-pro.css` -> `singleline-bars.css` -> `analysis-suites.css` -> `scientific-suites.css` -> `domain-suites.css` -> `ui-polish.css`.

### Body Initialization Phase (`index.html <body>`)
1. Workspace chrome (`#titlebar`, `#menubar`, `#toolbar`, left Project Explorer, center MDI canvas `#workarea` with Book & Graph windows, right Analysis/Pro Suites sidebar `#rightpane`, bottom `#oBot` + `#statusbar`, and dialog modals).
2. `src/core/math-helpers.js` (`id="ps-step184-core"`) & `src/core/app-core.js`: Spread-safe array helpers and core `initPlotStudio()` workbook/chart runtime.
3. `src/ui/`, `src/dialogs/`, `src/data/`, `src/plotting/`: Menus, command palette, tool dialogs, importers, chart types, error bars, and vector export.
4. `src/packaging/`: Windows self-extracting stub payloads (`win-stub-payloads.js`), PWA/offline packager (`pwa-installer.js`, `id="ps-step156"`), and display/device scaling.
5. `src/signal/`, `src/stats/`, `src/calculus/`, `src/science/`, `src/workbench/`: Scientific computation suites, symbolic/numerical calculus engine, Pro modules, and Auto plain-language bar.
6. Finalizers: `src/ui/ui-polish-sync.js` and `src/ui/pro-suites-dock.js` synchronize top/bottom single-line layout and the searchable right-sidebar Pro Suites dock.

## Single-File Distribution (`scripts/build-standalone.js`)

Running `npm run build` reads `index.html` and inlines all referenced `vendor/`, `styles/`, and `src/` files into a self-contained `dist/PlotStudio.html` artifact for offline sharing or GitHub Release downloads.
