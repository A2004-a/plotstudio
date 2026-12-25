# PlotStudio Architecture

## Runtime Execution Model

PlotStudio loads sequentially via `index.html` using classic scripts and ordered CSS stylesheets so the application functions identically from local disk (`file:///`) and static HTTP hosts (such as GitHub Pages).

### Head Load Phase (`index.html <head>`)
1. `src/core/boot-shims.js`: Visibility-aware timer/observer wrappers, sandbox-safe service worker helper, and optional analytics guard.
2. `vendor/`: Offline-first UMD bundles (`Chart.js`, `PapaParse`, `SheetJS`).
3. `src/core/lib-loader.js`: HTML escaper (`window.psEsc`) and fallback CDN loader if vendored globals are unavailable.
4. `styles/` (`12` ordered stylesheets):
   - `tokens.css` -> `themes-classic.css` -> `chrome-menus.css` -> `workspace-mdi.css` -> `dialogs-panels.css` -> `workbench-pro.css` -> `singleline-bars.css` -> `analysis-suites.css` -> `scientific-suites.css` -> `domain-suites.css` -> `ui-polish.css` -> `modern.css`.

### Body Initialization Phase (`index.html <body>`)
1. Workspace chrome (`#titlebar`, `#menubar`, `#toolbar`, left Project Explorer, center MDI canvas `#workarea` with Book & Graph windows, right Analysis/Pro Suites sidebar `#rightpane`, bottom `#oBot` + `#statusbar`, and dialog modals).
2. `src/core/math-helpers.js` (`id="ps-step184-core"`) & `src/core/app-core.js`: Spread-safe array helpers and core `initPlotStudio()` workbook/chart runtime.
3. `src/ui/`, `src/dialogs/`, `src/data/`, `src/plotting/`: Menus, command palette, tool dialogs, importers, chart types, error bars, and vector export.
4. `src/packaging/`: Windows self-extracting stub payloads (`win-stub-payloads.js`), PWA/offline packager (`pwa-installer.js`, `id="ps-step156"`), and display/device scaling.
5. `src/signal/`, `src/stats/`, `src/calculus/`, `src/science/`, `src/workbench/`: Scientific computation suites, symbolic/numerical calculus engine, Pro modules, and Auto plain-language bar.
6. Finalizers: `src/ui/ui-polish-sync.js` and `src/ui/pro-suites-dock.js` synchronize top/bottom single-line layout and the searchable right-sidebar Pro Suites dock. `search-hub.js` (Cmd/Ctrl+K) and `modern-shell.js` (`html[data-ui="modern"|"classic"]`) and `smart-tools.js` (Chart Gallery, Fill by Example, Data Health Check, dialog column defaults) load last, followed by `advanced-tools.js` (Test Advisor, advanced model windows, Python script export). Its calculations are pure functions in `src/stats/advanced-models.js`; volcano and clustered-heatmap graphs are in `src/plotting/omics-charts.js`.

### Graph rendering and export
- `hidpi-canvas.js` loads before `app-core.js`. Custom renderers read `canvas.width/height` as CSS pixels; the bitmap is larger by the device pixel ratio, or by `window._psRenderScale` during export.
- `graph-quality.js` holds the box, slice and histogram-edge drawing for Chart.js graphs.
- SVG export redraws the graph into `SvgCtx2D`; `vector-pdf.js` converts that SVG to PDF and returns `null` if it cannot, so callers fall back to a picture.
- `menu-optimizer.js` rebuilds menus. Buttons it does not place by name are filed by `refile()`; never clear a menu without it.

### Worksheet rendering and undo
- `renderSheet()` rebuilds everything; `renderSheetBody()` is the scroll path and swaps only the rows. Rows are windowed above 300 rows, columns above 30.
- Cell events are delegated once in `psWireCellEvents()`. The undo step is taken on the first real edit of a cell, before the value is stored; other `input` listeners must not write `columns[..].values`.
- `psCaptureState()` stores history with structural sharing (unchanged column arrays are shared between steps). Read a history entry with `psExpandState()`.
- `tests/browser-bench.js` measures scrolling, import and edit/undo behaviour: load it in the running app and call `await psBench()`.

## Single-File Distribution (`scripts/build-standalone.js`)

Running `npm run build` reads `index.html` and inlines all referenced `vendor/`, `styles/`, and `src/` files into a self-contained `dist/PlotStudio.html` artifact for offline sharing or GitHub Release downloads.
