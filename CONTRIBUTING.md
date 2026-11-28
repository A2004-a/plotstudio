# Contributing to PlotStudio

## Key Constraints

1. **Zero-bundler `file://` compatibility**: Keep `vendor/`, `styles/`, and `src/` loaded via standard `<link rel="stylesheet">` and ordered classic `<script src="...">` tags in `index.html`. Do not convert files to ES `<script type="module">`, which triggers CORS errors when opened directly over `file:///`.
2. **Preserve script & stylesheet execution order**: Stylesheets (`styles/*.css`) and scripts (`src/**/*.js`) extend shared workbench hooks sequentially. Only append or reorder modules in `index.html` intentionally and test with `npm test` plus Chrome DevTools checks.
3. **Orphan & ID hygiene**: Every `.css` file under `styles/` and `.js` file under `vendor/` or `src/` must be referenced cleanly in `index.html`, and all static HTML `id` attributes must remain unique.
4. **No third-party trademarks**: Keep UI labels, comments, filenames, and docs free of third-party software trademark names (`npm test` checks this automatically).

## Workflow

1. Edit the relevant domain file in `src/<domain>/` or `styles/`.
2. Run `npm test` to confirm:
   - Exact asset synchronization between `index.html` and disk
   - Valid JS syntax across all 86 scripts
   - Zero duplicate static DOM IDs
   - Zero prohibited trademark strings
   - Standalone single-file assembly succeeds via `scripts/build-standalone.js`
3. Preview over HTTP (`npm start`) or directly via `index.html` in Chrome and check for zero console errors.
