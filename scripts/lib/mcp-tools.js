'use strict';

/**
 * PlotStudio MCP Tool Registry & Browser Runtime Handlers (v2).
 * Zero third-party dependencies; drives the live PlotStudio SPA via CDP.
 */
const fs = require('fs');
const path = require('path');

function resolveSafePath(repoRoot, workDir, userPath) {
  const allowAny = process.env.PLOTSTUDIO_ALLOW_ANY_PATH === '1';
  const base = workDir || repoRoot;
  const resolved = path.resolve(base, String(userPath || ''));
  if (allowAny) return resolved;
  const roots = [path.resolve(repoRoot), path.resolve(base)];
  const allowed = roots.some((r) => resolved === r || resolved.startsWith(r + path.sep));
  if (!allowed) {
    throw new Error(
      `Refusing file path outside workspace (${resolved}). Pass a workspace-relative path or set PLOTSTUDIO_ALLOW_ANY_PATH=1.`
    );
  }
  return resolved;
}

function writeOutFile(resolvedPath, content, encoding) {
  fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });
  fs.writeFileSync(resolvedPath, content, encoding);
  return {
    path: resolvedPath,
    bytes: Buffer.isBuffer(content) ? content.length : Buffer.byteLength(String(content), encoding || 'utf8'),
  };
}

function compactArray(arr, maxPoints) {
  const n = arr.length;
  const step = Math.max(1, Math.ceil(n / maxPoints));
  const sample = [];
  for (let i = 0; i < n; i += step) sample.push(arr[i]);
  if (n > 0 && sample[sample.length - 1] !== arr[n - 1] && sample.length < maxPoints + 2) {
    sample.push(arr[n - 1]);
  }
  const nums = arr.filter((v) => typeof v === 'number' && Number.isFinite(v));
  if (nums.length === n && n > 0) {
    let mn = Infinity;
    let mx = -Infinity;
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const v = nums[i];
      if (v < mn) mn = v;
      if (v > mx) mx = v;
      sum += v;
    }
    return {
      _compacted: true,
      length: n,
      min: mn,
      max: mx,
      mean: sum / n,
      first5: arr.slice(0, 5),
      sample,
    };
  }
  return {
    _compacted: true,
    length: n,
    sample,
  };
}

function compactValue(val, maxPoints = 250, fullArrays = false, depth = 0) {
  if (fullArrays || val === null || val === undefined || typeof val !== 'object' || depth > 6) {
    return val;
  }
  if (Array.isArray(val)) {
    const is2D = val.length > 0 && Array.isArray(val[0]);
    if (is2D) {
      const rows = val.length;
      const cols = Array.isArray(val[0]) ? val[0].length : 0;
      if (rows * cols > 900) {
        const rStep = Math.max(1, Math.ceil(rows / 24));
        const cStep = Math.max(1, Math.ceil(cols / 24));
        const preview = [];
        let mn = Infinity;
        let mx = -Infinity;
        for (let r = 0; r < rows; r++) {
          const rowArr = val[r];
          if (Array.isArray(rowArr)) {
            for (let c = 0; c < rowArr.length; c++) {
              const v = rowArr[c];
              if (typeof v === 'number' && Number.isFinite(v)) {
                if (v < mn) mn = v;
                if (v > mx) mx = v;
              }
            }
          }
          if (r % rStep === 0 && Array.isArray(rowArr)) {
            const pRow = [];
            for (let c = 0; c < rowArr.length; c += cStep) pRow.push(rowArr[c]);
            preview.push(pRow);
          }
        }
        return {
          _compactedMatrix: true,
          rows,
          cols,
          min: Number.isFinite(mn) ? mn : null,
          max: Number.isFinite(mx) ? mx : null,
          preview,
        };
      }
      return val.map((r) => compactValue(r, maxPoints, fullArrays, depth + 1));
    }
    if (val.length > maxPoints) {
      return compactArray(val, maxPoints);
    }
    return val.map((item) => (item && typeof item === 'object' ? compactValue(item, maxPoints, fullArrays, depth + 1) : item));
  }
  const out = {};
  for (const key of Object.keys(val)) {
    const v = val[key];
    out[key] = compactValue(v, maxPoints, fullArrays, depth + 1);
  }
  return out;
}

function toolJsonResult(payload, summaryText, compactOpts) {
  const opts = compactOpts || {};
  const finalPayload = compactValue(payload, opts.maxPoints || 250, !!opts.fullArrays);
  const txt = summaryText
    ? `${summaryText}\n\n${JSON.stringify(finalPayload, null, 2)}`
    : JSON.stringify(finalPayload, null, 2);
  return {
    content: [{ type: 'text', text: txt }],
  };
}

const TOOL_SPECS = [
  {
    name: 'plotstudio_session',
    description:
      'Manage the live PlotStudio browser session (auto-starts lazily on first tool call). Use "launch" for headless/headed desktop window or standalone HTML mode, "status" for viewport/URL/errors, "reset" to reload fresh state, or "close" to stop.',
    annotations: {
      title: 'Manage PlotStudio Browser Session',
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
    inputSchema: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['status', 'launch', 'reset', 'close', 'clear_errors'],
          default: 'status',
        },
        headless: { type: 'boolean', description: 'Set false to display a visible desktop Chrome window.', default: true },
        target: { type: 'string', enum: ['index', 'standalone'], default: 'index' },
        width: { type: 'number', description: 'Viewport width in pixels (320..3840).' },
        height: { type: 'number', description: 'Viewport height in pixels (320..2400).' },
        mobile: { type: 'boolean', description: 'Enable mobile emulation deviceScaleFactor=2.' },
      },
      additionalProperties: false,
    },
    handler: async (ctx, args) => {
      const action = (args && args.action) || 'status';
      if (action === 'close') {
        await ctx.session.close();
        return toolJsonResult({ closed: true }, 'PlotStudio session closed.');
      }
      if (action === 'clear_errors') {
        ctx.session.clearErrors();
        return toolJsonResult({ cleared: true }, 'Cleared captured runtime and console errors.');
      }
      if (action === 'reset') {
        await ctx.session.close();
      }
      const st = await ctx.session.ensureReady({
        headless: args ? args.headless : undefined,
        target: args ? args.target : undefined,
        width: args ? args.width : undefined,
        height: args ? args.height : undefined,
        mobile: args ? args.mobile : undefined,
      });
      return toolJsonResult(st, `PlotStudio session ready (${st.options.headless ? 'headless' : 'headed'}, ${st.options.width}x${st.options.height}).`);
    },
  },
  {
    name: 'plotstudio_ui',
    description:
      'Control the PlotStudio workspace UI: inspect state, switch view (sheet/graph/report), set theme (light/dark/auto), list/run menu or palette commands, run the Auto command bar, click selectors, or open/inspect/interact with/close any Pro Suite modal.',
    annotations: {
      title: 'Control PlotStudio UI & Modals',
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
    inputSchema: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: [
            'get_state',
            'switch_view',
            'set_theme',
            'list_commands',
            'run_command',
            'auto_prompt',
            'open_modal',
            'inspect_modal',
            'interact_modal',
            'close_modals',
            'click',
          ],
          default: 'get_state',
        },
        view: { type: 'string', enum: ['sheet', 'graph', 'report'] },
        theme: { type: 'string', enum: ['light', 'dark', 'auto'] },
        query: { type: 'string', description: 'Command search query or filter substring for list_commands / run_command / auto_prompt.' },
        modal: { type: 'string', description: 'Pro suite global name (e.g. PS_NLFIT_PRO, PS_STATS_PRO, PS_SIGNAL_PRO, PS_THERMAL_PRO) or backdrop ID.' },
        tab: { type: 'string', description: 'Sub-tab data-tab or text when opening or interacting with a Pro suite modal.' },
        fields: { type: 'object', description: 'For interact_modal: map of input/select ID (or CSS selector) to value or boolean.' },
        button: { type: 'string', description: 'For interact_modal: button ID, selector, or label text substring to click.' },
        waitMs: { type: 'number', description: 'Wait milliseconds after clicking inside modal (default 80).' },
        includeSvg: { type: 'boolean', description: 'Include rendered SVG markup inside modal readback.', default: false },
        selector: { type: 'string', description: 'CSS selector or #id for click action.' },
      },
      additionalProperties: false,
    },
    handler: async (ctx, args) => {
      const a = args || {};
      const out = await ctx.session.callFn(
        async (p) => {
          const action = p.action || 'get_state';
          const findOpenModal = (hint) => {
            if (hint) {
              if (window[hint] && typeof window[hint].open === 'function') {
                const already = Array.from(document.querySelectorAll('[id$="Back"].open, .modal-overlay.open, .modal-overlay.on')).find((el) => el.offsetParent !== null);
                if (already) return already;
              }
              const byId = document.getElementById(hint) || document.querySelector(hint);
              if (byId) return byId;
            }
            const openOnes = Array.from(document.querySelectorAll('[id$="Back"].open, .modal-overlay.open, .modal-overlay.on'));
            return openOnes.find((el) => el.offsetParent !== null) || openOnes[openOnes.length - 1] || null;
          };

          const snapshotModal = (modalEl, wantSvg) => {
            if (!modalEl) return { open: false };
            const tabs = Array.from(modalEl.querySelectorAll('[data-tab], [role="tab"]')).map((t) => ({
              tab: t.dataset.tab || t.id || null,
              text: (t.textContent || '').trim(),
              active: t.classList.contains('active') || t.getAttribute('aria-selected') === 'true',
            }));
            const fields = Array.from(modalEl.querySelectorAll('input, select, textarea')).map((el) => {
              let label = '';
              if (el.id) {
                const lbl = modalEl.querySelector('label[for="' + el.id + '"]');
                if (lbl) label = lbl.textContent.trim();
              }
              if (!label && el.closest('label')) label = el.closest('label').textContent.trim();
              if (!label && el.previousElementSibling && el.previousElementSibling.tagName === 'LABEL') {
                label = el.previousElementSibling.textContent.trim();
              }
              const info = {
                id: el.id || null,
                tag: el.tagName.toLowerCase(),
                type: el.type || el.tagName.toLowerCase(),
                label: label.slice(0, 80),
                visible: el.offsetParent !== null,
              };
              if (el.type === 'checkbox' || el.type === 'radio') info.checked = !!el.checked;
              else info.value = el.value;
              if (el.tagName === 'SELECT') {
                info.options = Array.from(el.options).slice(0, 40).map((o) => ({ value: o.value, text: o.textContent.trim() }));
              }
              return info;
            });
            const buttons = Array.from(modalEl.querySelectorAll('button')).map((b) => ({
              id: b.id || null,
              text: (b.textContent || '').trim(),
              dataTab: b.dataset ? b.dataset.tab || null : null,
              visible: b.offsetParent !== null,
            }));
            const kpis = Array.from(modalEl.querySelectorAll('[id$="Kpis"], [id$="Kpi"], [class*="kpi"]'))
              .filter((k) => k.offsetParent !== null && (k.textContent || '').trim())
              .map((k) => ({ id: k.id || null, text: k.textContent.replace(/\s+/g, ' ').trim().slice(0, 500) }));
            const tables = Array.from(modalEl.querySelectorAll('table'))
              .filter((t) => t.offsetParent !== null)
              .slice(0, 5)
              .map((t) =>
                Array.from(t.querySelectorAll('tr')).slice(0, 25).map((tr) =>
                  Array.from(tr.querySelectorAll('th, td')).map((c) => c.textContent.replace(/\s+/g, ' ').trim())
                )
              );
            const svgs = Array.from(modalEl.querySelectorAll('svg')).filter((s) => s.offsetParent !== null);
            const statusEl = modalEl.querySelector('[id$="Status"], [id$="StatusMsg"], [class*="status"]');
            return {
              open: true,
              modalId: modalEl.id || null,
              tabs,
              fields: fields.slice(0, 80),
              buttons: buttons.slice(0, 60),
              kpis,
              tables,
              svgCount: svgs.length,
              svgs: wantSvg ? svgs.map((s) => s.outerHTML) : undefined,
              modalStatus: statusEl ? statusEl.textContent.trim() : '',
            };
          };

          if (action === 'switch_view') {
            if (typeof switchView === 'function') switchView(p.view || 'graph');
          } else if (action === 'set_theme') {
            const t = p.theme || 'dark';
            if (window.PSX && PSX.theme && typeof PSX.theme.set === 'function') {
              PSX.theme.set(t);
            } else {
              document.documentElement.dataset.theme = t;
              document.body.setAttribute('data-theme', t);
            }
          } else if (action === 'list_commands') {
            const q = String(p.query || '').toLowerCase();
            const proGlobals = Object.keys(window).filter((k) => /^PS_/.test(k));
            const menuBtns = Array.from(document.querySelectorAll('#menubar .m-drop button, #menubar button'))
              .map((el) => ({ id: el.id || null, text: (el.textContent || '').trim() }))
              .filter((x) => x.text && (!q || x.text.toLowerCase().includes(q)));
            return { proGlobals, menuCommands: menuBtns.slice(0, 80) };
          } else if (action === 'run_command') {
            const q = String(p.query || '').trim().toLowerCase();
            if (!q) throw new Error('Pass query to run_command.');
            const allBtns = Array.from(document.querySelectorAll('#menubar button, #toolbar button, #rightpane button, #leftpane button'));
            const match =
              allBtns.find((el) => el.id && el.id.toLowerCase() === q) ||
              allBtns.find((el) => (el.textContent || '').toLowerCase().includes(q));
            if (match) {
              match.click();
              return { clickedId: match.id || null, text: (match.textContent || '').trim() };
            }
            const om = document.getElementById('omSearch');
            if (om) {
              om.value = p.query;
              om.dispatchEvent(new Event('input', { bubbles: true }));
              om.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
              return { dispatchedViaSearch: p.query, status: (document.getElementById('statusMsg') || {}).textContent || '' };
            }
            throw new Error('No command matched query: ' + p.query);
          } else if (action === 'auto_prompt') {
            const inp = document.getElementById('psAutoIn');
            const go = document.querySelector('#psAuto button.pa-go');
            if (!inp || !go) throw new Error('Auto bar is not mounted.');
            inp.value = String(p.query || '');
            inp.dispatchEvent(new Event('input', { bubbles: true }));
            go.click();
            return { prompt: inp.value, log: (document.getElementById('psAutoLog') || {}).textContent || '' };
          } else if (action === 'open_modal') {
            const m = String(p.modal || '');
            if (window[m] && typeof window[m].open === 'function') {
              window[m].open(p.tab ? { tab: p.tab } : undefined);
            } else {
              const el = document.getElementById(m) || document.querySelector(m);
              if (!el) throw new Error('Modal not found: ' + m);
              el.classList.add('open');
            }
            return snapshotModal(findOpenModal(m), !!p.includeSvg);
          } else if (action === 'inspect_modal') {
            const modalEl = findOpenModal(p.modal);
            if (!modalEl) throw new Error('No open modal found (call open_modal first or specify modal).');
            return snapshotModal(modalEl, !!p.includeSvg);
          } else if (action === 'interact_modal') {
            if (p.modal && !findOpenModal(p.modal) && window[p.modal] && typeof window[p.modal].open === 'function') {
              window[p.modal].open(p.tab ? { tab: p.tab } : undefined);
            }
            const modalEl = findOpenModal(p.modal);
            if (!modalEl) throw new Error('No open modal found for interact_modal.');
            if (p.tab) {
              const tBtn =
                modalEl.querySelector('[data-tab="' + p.tab + '"]') ||
                Array.from(modalEl.querySelectorAll('button')).find((b) => (b.textContent || '').trim().toLowerCase().includes(String(p.tab).toLowerCase()));
              if (tBtn) tBtn.click();
            }
            if (p.fields && typeof p.fields === 'object') {
              Object.keys(p.fields).forEach((k) => {
                const v = p.fields[k];
                const el = document.getElementById(k) || modalEl.querySelector(k) || modalEl.querySelector('[id="' + k.replace(/^#/, '') + '"]');
                if (!el) throw new Error('Modal field not found: ' + k);
                if (el.type === 'checkbox' || el.type === 'radio') {
                  el.checked = Boolean(v);
                } else if (el.tagName === 'SELECT') {
                  const s = String(v);
                  const opts = Array.from(el.options || []);
                  const exactVal = opts.find((o) => o.value === s);
                  const exactTxt = exactVal || opts.find((o) => (o.textContent || '').trim().toLowerCase() === s.toLowerCase());
                  const subMatch = exactTxt || opts.find((o) => (o.textContent || '').toLowerCase().includes(s.toLowerCase()) || o.value.toLowerCase() === s.toLowerCase());
                  el.value = subMatch ? subMatch.value : s;
                } else {
                  el.value = String(v);
                }
                el.dispatchEvent(new Event('input', { bubbles: true }));
                el.dispatchEvent(new Event('change', { bubbles: true }));
              });
            }
            if (p.button) {
              const qB = String(p.button).toLowerCase();
              const btn =
                document.getElementById(p.button.replace(/^#/, '')) ||
                modalEl.querySelector(p.button) ||
                Array.from(modalEl.querySelectorAll('button')).find((b) => (b.id && b.id.toLowerCase() === qB) || (b.textContent || '').trim().toLowerCase().includes(qB));
              if (!btn) throw new Error('Modal button not found: ' + p.button);
              btn.click();
              await new Promise((r) => setTimeout(r, Math.max(20, Number(p.waitMs) || 80)));
            }
            return snapshotModal(modalEl, !!p.includeSvg);
          } else if (action === 'close_modals') {
            if (typeof closeAllMenus === 'function') closeAllMenus();
            document.querySelectorAll('.modal-overlay.open, .modal-overlay.on, [id$="Back"].open').forEach((el) => {
              el.classList.remove('open', 'on');
            });
            document
              .querySelectorAll(
                '[id$="Close"], #psDeClose, #psThClose, #psChClose, #psDfClose, #psOkClose, #psOsClose, #psSpClose, #psTsClose, #psMvClose, #psBsClose, #psByClose, #psWfClose, #psSp4Close, #psSpPlClose, #psLcClose, #psRsClose'
              )
              .forEach((b) => {
                if (b && b.offsetParent) b.click();
              });
          } else if (action === 'click') {
            const el = document.querySelector(p.selector);
            if (!el) throw new Error('Element not found: ' + p.selector);
            el.click();
          }

          const activeViews = Array.from(document.querySelectorAll('.view.active')).map((v) => v.id);
          const openModals = Array.from(document.querySelectorAll('[id$="Back"].open, .modal-overlay.open, .modal-overlay.on')).map(
            (m) => m.id || m.className
          );
          return {
            theme: document.documentElement.dataset.theme || document.body.getAttribute('data-theme') || 'light',
            activeViews,
            openModals,
            sheetsCount: (window.sheets && window.sheets.length) || 0,
            activeSheetIdx: window.activeSheetIdx || 0,
            graphsCount: (window.graphs && window.graphs.length) || 0,
            activeGraphIdx: window.activeGraphIdx || 0,
            numRows: window.numRows || 0,
            numCols: (window.columns && window.columns.length) || 0,
            chartTitle: (document.getElementById('chartTitle') || {}).value || '',
            scrollWidth: document.documentElement.scrollWidth,
            innerWidth: window.innerWidth,
            status: (document.getElementById('statusText') || document.getElementById('status') || {}).textContent || '',
          };
        },
        [a]
      );
      return toolJsonResult(out, `UI action "${a.action || 'get_state'}" executed.`);
    },
  },
  {
    name: 'plotstudio_screenshot',
    description:
      'Capture a high-DPI PNG screenshot of the full PlotStudio workbench, active graph area, worksheet table, or currently open modal dialog, returning inline image content for visual inspection (and optionally writing to a workspace file).',
    annotations: {
      title: 'Capture PlotStudio Screenshot',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: {
      type: 'object',
      properties: {
        target: { type: 'string', enum: ['full', 'graph', 'sheet', 'modal'], default: 'full' },
        savePath: { type: 'string', description: 'Optional relative path inside workspace to write the PNG.' },
      },
      additionalProperties: false,
    },
    handler: async (ctx, args) => {
      const target = (args && args.target) || 'full';
      let clip = null;
      if (target !== 'full') {
        clip = await ctx.session.callFn((t) => {
          let el = null;
          if (t === 'graph') el = document.getElementById('chartCard') || document.getElementById('mainChart');
          else if (t === 'sheet') el = document.getElementById('view-sheet') || document.getElementById('sheetWrap');
          else if (t === 'modal') {
            const m = Array.from(document.querySelectorAll('[id$="Back"].open > div, .modal-overlay.open > div, [id$="Box"]')).find(
              (x) => x.offsetParent
            );
            el = m || null;
          }
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return r.width > 10 && r.height > 10 ? { x: r.left, y: r.top, width: r.width, height: r.height } : null;
        }, [target]);
      }
      const b64 = await ctx.session.captureScreenshot(clip);
      let fileSaved = null;
      if (args && args.savePath) {
        const dest = resolveSafePath(ctx.repoRoot, ctx.workDir, args.savePath);
        fileSaved = writeOutFile(dest, Buffer.from(b64, 'base64'));
      }
      return {
        content: [
          {
            type: 'text',
            text: `Captured PlotStudio "${target}" screenshot.${fileSaved ? ` Saved to ${fileSaved.path} (${fileSaved.bytes} bytes).` : ''}`,
          },
          {
            type: 'image',
            data: b64,
            mimeType: 'image/png',
          },
        ],
      };
    },
  },
  {
    name: 'plotstudio_workbook',
    description:
      'Manage PlotStudio multi-sheet workbooks, matrices, frozen columns, masked rows, undo/redo, and full project serialize/restore JSON.',
    annotations: {
      title: 'Manage PlotStudio Workbook',
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
    inputSchema: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: [
            'list',
            'add_sheet',
            'add_matrix',
            'duplicate_sheet',
            'switch_sheet',
            'delete_sheet',
            'rename_sheet',
            'set_frozen_cols',
            'mask_rows',
            'unmask_rows',
            'undo',
            'redo',
            'serialize',
            'restore',
          ],
          default: 'list',
        },
        sheetIndex: { type: 'number' },
        name: { type: 'string' },
        frozenCols: { type: 'number' },
        rows: { type: 'array', items: { type: 'number' }, description: 'Zero-based row indices for mask/unmask.' },
        project: { type: 'object', description: 'Serialized PlotStudio project JSON object for restore.' },
      },
      additionalProperties: false,
    },
    handler: async (ctx, args) => {
      const a = args || {};
      const out = await ctx.session.callFn((p) => {
        const action = p.action || 'list';
        if (action === 'add_sheet') {
          if (typeof addSheet === 'function') addSheet();
          if (p.name && window.sheets && window.sheets[window.activeSheetIdx]) {
            window.sheets[window.activeSheetIdx].name = String(p.name);
            if (typeof renderSheetTabs === 'function') renderSheetTabs();
          }
        } else if (action === 'add_matrix') {
          if (typeof psAddMatrixSheet === 'function') psAddMatrixSheet();
          if (p.name && window.sheets && window.sheets[window.activeSheetIdx]) {
            window.sheets[window.activeSheetIdx].name = String(p.name);
            if (typeof renderSheetTabs === 'function') renderSheetTabs();
          }
        } else if (action === 'duplicate_sheet') {
          if (typeof psDuplicateActiveSheet === 'function') psDuplicateActiveSheet();
        } else if (action === 'switch_sheet') {
          if (typeof loadSheet === 'function') loadSheet(Number(p.sheetIndex) || 0);
        } else if (action === 'delete_sheet') {
          const idx = Number.isInteger(p.sheetIndex) ? p.sheetIndex : window.activeSheetIdx;
          if (Array.isArray(window.sheets) && window.sheets.length > 1 && idx >= 0 && idx < window.sheets.length) {
            window.sheets.splice(idx, 1);
            if (typeof loadSheet === 'function') loadSheet(Math.max(0, Math.min(idx, window.sheets.length - 1)));
          }
        } else if (action === 'rename_sheet') {
          const idx = Number.isInteger(p.sheetIndex) ? p.sheetIndex : window.activeSheetIdx;
          if (window.sheets && window.sheets[idx] && p.name) {
            window.sheets[idx].name = String(p.name);
            if (typeof renderSheetTabs === 'function') renderSheetTabs();
          }
        } else if (action === 'set_frozen_cols') {
          if (typeof psSetFrozenCols === 'function') psSetFrozenCols(Math.max(0, Number(p.frozenCols) || 0));
        } else if (action === 'mask_rows' || action === 'unmask_rows') {
          window._excludedRowIndices = window._excludedRowIndices || new Set();
          (p.rows || []).forEach((r) => {
            if (action === 'mask_rows') window._excludedRowIndices.add(Number(r));
            else window._excludedRowIndices.delete(Number(r));
          });
          if (typeof renderSheet === 'function') renderSheet();
          if (typeof plotGraph === 'function') plotGraph();
        } else if (action === 'undo') {
          if (typeof doUndo === 'function') doUndo();
        } else if (action === 'redo') {
          if (typeof doRedo === 'function') doRedo();
        } else if (action === 'serialize') {
          if (typeof serializeProject === 'function') return { project: serializeProject() };
        } else if (action === 'restore') {
          if (!p.project) throw new Error('Provide "project" object for restore.');
          if (typeof restoreProjectFromObject === 'function') restoreProjectFromObject(p.project);
        }

        const list = (window.sheets || []).map((s, idx) => ({
          index: idx,
          name: s.name,
          isMatrix: !!s.matrix,
          cols: (s.columns || []).length,
          rows: s.numRows || (s.columns && s.columns[0] ? s.columns[0].values.length : 0),
          active: idx === window.activeSheetIdx,
          frozenCols: s.frozenCols || 0,
        }));
        return {
          activeSheetIdx: window.activeSheetIdx || 0,
          sheets: list,
          graphsCount: (window.graphs && window.graphs.length) || 0,
          reportsCount: (window.reports && window.reports.length) || 0,
          maskedRows: window._excludedRowIndices ? Array.from(window._excludedRowIndices).sort((x, y) => x - y) : [],
        };
      }, [a]);
      return toolJsonResult(out, `Workbook action "${a.action || 'list'}" completed.`, { fullArrays: true });
    },
  },
  {
    name: 'plotstudio_sheet_read',
    description:
      'Read worksheet column metadata (name, longName, units, comments, formula, type) and row values cleanly from PlotStudio.',
    annotations: {
      title: 'Read PlotStudio Worksheet',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: {
      type: 'object',
      properties: {
        sheetIndex: { type: 'number', description: 'Optional sheet index to inspect (defaults to active sheet).' },
        colIndices: { type: 'array', items: { type: 'number' }, description: 'Optional subset of column indices.' },
        startRow: { type: 'number', default: 0 },
        limit: { type: 'number', default: 100 },
        includeMask: { type: 'boolean', default: true },
      },
      additionalProperties: false,
    },
    handler: async (ctx, args) => {
      const a = args || {};
      const out = await ctx.session.callFn((p) => {
        if (Number.isInteger(p.sheetIndex) && p.sheetIndex !== window.activeSheetIdx && typeof loadSheet === 'function') {
          loadSheet(p.sheetIndex);
        }
        const cols = window.columns || [];
        const pick = Array.isArray(p.colIndices) && p.colIndices.length
          ? p.colIndices.filter((i) => i >= 0 && i < cols.length)
          : cols.map((_, i) => i);
        const totalRows = Math.max(window.numRows || 0, ...cols.map((c) => (c.values ? c.values.length : 0)), 0);
        const start = Math.max(0, Number(p.startRow) || 0);
        const lim = Math.max(1, Math.min(2000, Number(p.limit) || 100));
        const end = Math.min(totalRows, start + lim);
        const rows = [];
        for (let r = start; r < end; r++) {
          rows.push(pick.map((ci) => (cols[ci].values && cols[ci].values[r] !== undefined ? cols[ci].values[r] : '')));
        }
        return {
          activeSheetIdx: window.activeSheetIdx || 0,
          sheetName: window.sheets && window.sheets[window.activeSheetIdx] ? window.sheets[window.activeSheetIdx].name : 'Sheet1',
          totalRows,
          returnedRange: [start, end],
          columns: pick.map((i) => ({
            index: i,
            name: cols[i].name,
            longName: cols[i].longName || '',
            units: cols[i].units || '',
            comments: cols[i].comments || '',
            formula: cols[i].fx || '',
            fxLive: !!cols[i].fxLive,
            type: cols[i].type || 'Y',
          })),
          rows,
          maskedRows: p.includeMask && window._excludedRowIndices ? Array.from(window._excludedRowIndices) : [],
        };
      }, [a]);
      return toolJsonResult(out, `Read ${out.rows.length} rows x ${out.columns.length} cols from "${out.sheetName}".`, { fullArrays: true });
    },
  },
  {
    name: 'plotstudio_sheet_write',
    description:
      'Write data and metadata into the active (or specified) PlotStudio worksheet: replace columns with arrays, update cells, add a column, append rows, set metadata/type/formula, or import raw CSV/TSV.',
    annotations: {
      title: 'Write PlotStudio Worksheet',
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
    inputSchema: {
      type: 'object',
      properties: {
        sheetIndex: { type: 'number' },
        mode: {
          type: 'string',
          enum: ['set_columns', 'update_cells', 'add_column', 'append_rows', 'import_csv', 'set_meta'],
          default: 'set_columns',
        },
        columns: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              longName: { type: 'string' },
              units: { type: 'string' },
              comments: { type: 'string' },
              formula: { type: 'string' },
              type: { type: 'string', enum: ['X', 'Y', 'err', 'none'] },
              values: { type: 'array', items: {} },
            },
          },
        },
        cells: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              row: { type: 'number' },
              col: { type: 'number' },
              value: {},
            },
            required: ['row', 'col', 'value'],
          },
        },
        rows: { type: 'array', items: { type: 'array', items: {} } },
        csv: { type: 'string' },
        colIndex: { type: 'number' },
        meta: {
          type: 'object',
          properties: {
            longName: { type: 'string' },
            units: { type: 'string' },
            comments: { type: 'string' },
            formula: { type: 'string' },
            type: { type: 'string', enum: ['X', 'Y', 'err', 'none'] },
          },
        },
      },
      additionalProperties: false,
    },
    handler: async (ctx, args) => {
      const a = args || {};
      const out = await ctx.session.callFn((p) => {
        if (Number.isInteger(p.sheetIndex) && p.sheetIndex !== window.activeSheetIdx && typeof loadSheet === 'function') {
          loadSheet(p.sheetIndex);
        }
        if (typeof snapshotState === 'function') snapshotState();
        const mode = p.mode || 'set_columns';
        const colLetterFn = typeof colLetter === 'function' ? colLetter : (i) => String.fromCharCode(65 + (i % 26));
        const cols = window.columns;

        if (mode === 'set_columns' && Array.isArray(p.columns)) {
          cols.length = 0;
          let maxN = 0;
          p.columns.forEach((spec, idx) => {
            const vals = Array.isArray(spec.values) ? spec.values.map((v) => (v == null ? '' : String(v))) : [];
            if (vals.length > maxN) maxN = vals.length;
            cols.push({
              name: spec.name || colLetterFn(idx),
              longName: spec.longName || '',
              units: spec.units || '',
              comments: spec.comments || '',
              fx: spec.formula || '',
              fxLive: !!spec.formula,
              type: spec.type || (idx === 0 ? 'X' : 'Y'),
              values: vals,
            });
          });
          const targetRows = Math.max(maxN, 1);
          cols.forEach((c) => {
            while (c.values.length < targetRows) c.values.push('');
          });
          window.numRows = targetRows;
          if (window.sheets && window.sheets[window.activeSheetIdx]) {
            window.sheets[window.activeSheetIdx].numRows = targetRows;
          }
        } else if (mode === 'add_column' && Array.isArray(p.columns) && p.columns[0]) {
          const spec = p.columns[0];
          const idx = cols.length;
          const vals = Array.isArray(spec.values) ? spec.values.map((v) => (v == null ? '' : String(v))) : [];
          const targetRows = Math.max(window.numRows || 0, vals.length);
          while (vals.length < targetRows) vals.push('');
          cols.forEach((c) => {
            while (c.values.length < targetRows) c.values.push('');
          });
          window.numRows = targetRows;
          cols.push({
            name: spec.name || colLetterFn(idx),
            longName: spec.longName || '',
            units: spec.units || '',
            comments: spec.comments || '',
            fx: spec.formula || '',
            fxLive: !!spec.formula,
            type: spec.type || 'Y',
            values: vals,
          });
        } else if (mode === 'update_cells' && Array.isArray(p.cells)) {
          let maxR = window.numRows || 0;
          p.cells.forEach(({ row, col, value }) => {
            if (col >= 0 && col < cols.length && row >= 0) {
              while (cols[col].values.length <= row) cols[col].values.push('');
              cols[col].values[row] = value == null ? '' : String(value);
              if (row + 1 > maxR) maxR = row + 1;
            }
          });
          window.numRows = maxR;
        } else if (mode === 'append_rows' && Array.isArray(p.rows)) {
          const start = window.numRows || 0;
          p.rows.forEach((rowVals, rOff) => {
            cols.forEach((c, ci) => {
              while (c.values.length < start + rOff + 1) c.values.push('');
              c.values[start + rOff] = rowVals[ci] == null ? '' : String(rowVals[ci]);
            });
          });
          window.numRows = start + p.rows.length;
        } else if (mode === 'import_csv' && typeof p.csv === 'string') {
          if (!window.Papa) throw new Error('PapaParse not loaded.');
          const parsed = window.Papa.parse(p.csv.trim(), { skipEmptyLines: true });
          const rawRows = parsed.data || [];
          if (!rawRows.length) throw new Error('CSV contained no rows.');
          const hdr = rawRows[0];
          const hasHeader = hdr.some((v) => v !== '' && Number.isNaN(Number(v)));
          const dataRows = hasHeader ? rawRows.slice(1) : rawRows;
          const nCols = Math.max(...rawRows.map((r) => r.length));
          cols.length = 0;
          for (let ci = 0; ci < nCols; ci++) {
            const cVals = dataRows.map((r) => (r[ci] == null ? '' : String(r[ci])));
            cols.push({
              name: colLetterFn(ci),
              longName: hasHeader && hdr[ci] != null ? String(hdr[ci]) : '',
              units: '',
              comments: '',
              fx: '',
              fxLive: false,
              type: ci === 0 ? 'X' : 'Y',
              values: cVals,
            });
          }
          window.numRows = dataRows.length;
        } else if (mode === 'set_meta' && p.meta) {
          const ci = Number.isInteger(p.colIndex) ? p.colIndex : 0;
          if (!cols[ci]) throw new Error('Column index out of range: ' + ci);
          const m = Object.assign({}, p.meta);
          if (m.formula !== undefined) {
            m.fx = m.formula;
            delete m.formula;
          }
          Object.assign(cols[ci], m);
        }

        if (typeof psfApply === 'function') {
          cols.forEach((c, ci) => {
            if (c.fx && String(c.fx).trim()) {
              psfApply(String(c.fx), ci, true, c.fxRange || null);
            }
          });
        }
        if (typeof refreshColumnSelectors === 'function') refreshColumnSelectors();
        if (typeof renderSheet === 'function') renderSheet();
        if (typeof plotGraph === 'function') plotGraph();
        return {
          mode,
          numRows: window.numRows,
          columns: cols.map((c, i) => ({ index: i, name: c.name, longName: c.longName, units: c.units, type: c.type })),
        };
      }, [a]);
      return toolJsonResult(out, `Updated worksheet (${out.columns.length} cols, ${out.numRows} rows).`, { fullArrays: true });
    },
  },
  {
    name: 'plotstudio_data',
    description:
      'Reshape, join, pivot, stack/unstack, condition-filter, impute missing values, sort worksheet rows, or import local workspace CSV/TSV/JSON/XLSX files into PlotStudio.',
    annotations: {
      title: 'Reshape, Join & Import Data',
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
    inputSchema: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['pivot', 'stack', 'unstack', 'join', 'filter', 'impute', 'sort', 'import_file'],
        },
        rowCol: { type: 'number' },
        colCol: { type: 'number' },
        valCol: { type: 'number' },
        agg: { type: 'string', enum: ['mean', 'sum', 'count', 'median', 'min', 'max', 'sd', 'sem', 'iqr'], default: 'mean' },
        valCols: { type: 'array', items: { type: 'number' } },
        idCols: { type: 'array', items: { type: 'number' } },
        groupColName: { type: 'string' },
        valColName: { type: 'string' },
        groupCol: { type: 'number' },
        keyCol: { type: 'number' },
        sheetA: { type: 'number' },
        keyA: { type: 'number' },
        sheetB: { type: 'number' },
        keyB: { type: 'number' },
        joinMode: { type: 'string', enum: ['inner', 'left', 'outer'], default: 'inner' },
        colIndex: { type: 'number' },
        op: { type: 'string', enum: ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'between'] },
        v1: {},
        v2: {},
        applyMask: { type: 'boolean', default: true },
        method: { type: 'string', enum: ['mean', 'median', 'zero', 'locf', 'linear'], default: 'linear' },
        applyToSheet: { type: 'boolean', default: true },
        descending: { type: 'boolean', default: false },
        filePath: { type: 'string', description: 'Workspace-relative file path for import_file (CSV, TSV, JSON, XLSX).' },
        fileFormat: { type: 'string', enum: ['auto', 'csv', 'tsv', 'json', 'xlsx'], default: 'auto' },
        sourceSheet: { type: 'string', description: 'Optional sheet name inside XLSX file.' },
        createSheet: { type: 'boolean', default: true },
        sheetName: { type: 'string' },
      },
      required: ['action'],
      additionalProperties: false,
    },
    handler: async (ctx, args) => {
      const a = Object.assign({}, args || {});
      if (a.action === 'import_file') {
        if (!a.filePath) throw new Error('Pass "filePath" for import_file.');
        const fullPath = resolveSafePath(ctx.repoRoot, ctx.workDir, a.filePath);
        if (!fs.existsSync(fullPath)) throw new Error(`File not found: ${fullPath}`);
        const ext = path.extname(fullPath).toLowerCase();
        const fmt = a.fileFormat && a.fileFormat !== 'auto'
          ? a.fileFormat
          : (ext === '.xlsx' || ext === '.xls' ? 'xlsx' : ext === '.json' ? 'json' : ext === '.tsv' ? 'tsv' : 'csv');
        a._importFmt = fmt;
        if (fmt === 'xlsx') {
          a._fileB64 = fs.readFileSync(fullPath).toString('base64');
        } else {
          a._fileText = fs.readFileSync(fullPath, 'utf8');
        }
        if (!a.sheetName) a.sheetName = path.basename(fullPath, ext);
      }

      const out = await ctx.session.callFn((p) => {
        const DR = window.PS_DATA_RESHAPE_PRO;
        const cols = window.columns || [];
        const nr = window.numRows || 0;
        const colLetterFn = typeof colLetter === 'function' ? colLetter : (i) => String.fromCharCode(65 + (i % 26));

        const materializeSheet = (newColsSpec, title, makeNew) => {
          const normCols = newColsSpec.map((c, idx) => ({
            name: c.name || colLetterFn(idx),
            longName: c.longName || c.name || '',
            units: c.units || '',
            comments: c.comments || '',
            fx: '',
            fxLive: false,
            type: c.type || (idx === 0 ? 'X' : 'Y'),
            values: (c.values || []).map((v) => (v == null ? '' : String(v))),
          }));
          const nR = Math.max(1, ...normCols.map((c) => c.values.length));
          normCols.forEach((c) => {
            while (c.values.length < nR) c.values.push('');
          });
          if (makeNew && typeof addSheet === 'function') {
            addSheet();
          } else if (typeof snapshotState === 'function') {
            snapshotState();
          }
          window.columns.length = 0;
          normCols.forEach((c) => window.columns.push(c));
          window.numRows = nR;
          if (window.sheets && window.sheets[window.activeSheetIdx]) {
            if (title) window.sheets[window.activeSheetIdx].name = String(title);
            window.sheets[window.activeSheetIdx].numRows = nR;
          }
          if (typeof renderSheetTabs === 'function') renderSheetTabs();
          if (typeof refreshColumnSelectors === 'function') refreshColumnSelectors();
          if (typeof renderSheet === 'function') renderSheet();
          return {
            sheetIndex: window.activeSheetIdx || 0,
            sheetName: (window.sheets && window.sheets[window.activeSheetIdx] && window.sheets[window.activeSheetIdx].name) || 'Sheet',
            numRows: nR,
            columns: window.columns.map((c, i) => ({ index: i, name: c.name, longName: c.longName, type: c.type })),
          };
        };

        if (p.action === 'pivot') {
          if (!DR) throw new Error('PS_DATA_RESHAPE_PRO not loaded.');
          const rCol = cols[p.rowCol || 0];
          const cCol = Number.isInteger(p.colCol) && cols[p.colCol] ? cols[p.colCol] : null;
          const vCol = cols[p.valCol != null ? p.valCol : 1];
          if (!rCol || !vCol) throw new Error('Select valid rowCol and valCol.');
          const res = DR.pivotTablePro(rCol.values, cCol ? cCol.values : [], vCol.values, { agg: p.agg || 'mean' });
          let created = null;
          if (p.createSheet !== false) {
            const spec = [{ name: rCol.longName || rCol.name || 'Group', type: 'X', values: res.rLevels }];
            res.cLevels.forEach((cl, ci) => {
              spec.push({
                name: cl,
                type: 'Y',
                values: res.matrix.map((row) => (Number.isFinite(row[ci]) ? String(+row[ci].toPrecision(10)) : '')),
              });
            });
            created = materializeSheet(spec, p.sheetName || ('Pivot_' + res.agg), true);
          }
          return { pivot: res, created };
        }

        if (p.action === 'stack') {
          if (!DR) throw new Error('PS_DATA_RESHAPE_PRO not loaded.');
          const vIdxs = p.valCols || [1, 2];
          const idIdxs = p.idCols || [0];
          const vData = vIdxs.map((i) => ({ name: (cols[i] && (cols[i].longName || cols[i].name)) || 'C' + i, values: cols[i] ? cols[i].values : [] }));
          const idData = idIdxs.map((i) => ({ name: (cols[i] && (cols[i].longName || cols[i].name)) || 'ID' + i, values: cols[i] ? cols[i].values : [] }));
          const res = DR.stackColumnsPro(vData, idData, { groupColName: p.groupColName, valColName: p.valColName });
          const created = p.createSheet !== false ? materializeSheet(res.cols, p.sheetName || 'Stacked', true) : null;
          return { rowCount: res.cols[0].values.length, created };
        }

        if (p.action === 'unstack') {
          if (!DR) throw new Error('PS_DATA_RESHAPE_PRO not loaded.');
          const gC = cols[p.groupCol || 0];
          const vC = cols[p.valCol != null ? p.valCol : 1];
          const kC = Number.isInteger(p.keyCol) ? cols[p.keyCol] : null;
          if (!gC || !vC) throw new Error('Select valid groupCol and valCol.');
          const res = DR.unstackColumnsPro(gC.values, vC.values, kC ? kC.values : null);
          const created = p.createSheet !== false ? materializeSheet(res.cols, p.sheetName || 'Unstacked', true) : null;
          return { aligned: res.aligned, colsCount: res.cols.length, created };
        }

        if (p.action === 'join') {
          if (!DR) throw new Error('PS_DATA_RESHAPE_PRO not loaded.');
          const res = DR.joinSheetsPro(
            p.sheetA != null ? p.sheetA : 0,
            p.keyA != null ? p.keyA : 0,
            p.sheetB != null ? p.sheetB : 1,
            p.keyB != null ? p.keyB : 0,
            { mode: p.joinMode || 'inner' }
          );
          const created = p.createSheet !== false ? materializeSheet(res.cols, p.sheetName || 'Joined', true) : null;
          return { mode: res.mode, rowCount: res.rowCount, created };
        }

        if (p.action === 'filter') {
          if (!DR) throw new Error('PS_DATA_RESHAPE_PRO not loaded.');
          const ci = p.colIndex || 0;
          const col = cols[ci];
          if (!col) throw new Error('Invalid colIndex.');
          const keep = DR.filterRowsIndices(col.values, p.op || 'gt', p.v1, p.v2);
          const keepSet = new Set(keep);
          if (p.applyMask !== false) {
            window._excludedRowIndices = window._excludedRowIndices || new Set();
            for (let r = 0; r < nr; r++) {
              if (!keepSet.has(r)) window._excludedRowIndices.add(r);
            }
            if (typeof renderSheet === 'function') renderSheet();
            if (typeof plotGraph === 'function') plotGraph();
          }
          let created = null;
          if (p.createSheet === true && p.applyMask === false) {
            const spec = cols.map((c) => ({
              name: c.name,
              longName: c.longName,
              units: c.units,
              type: c.type,
              values: keep.map((r) => c.values[r]),
            }));
            created = materializeSheet(spec, p.sheetName || 'Filtered', true);
          }
          return { matchedRows: keep.length, totalRows: nr, keepIndices: keep, created };
        }

        if (p.action === 'impute') {
          if (!DR) throw new Error('PS_DATA_RESHAPE_PRO not loaded.');
          const ci = p.colIndex || 0;
          if (!cols[ci]) throw new Error('Invalid colIndex.');
          const res = DR.imputeColumnPro(cols[ci].values, p.method || 'linear');
          if (p.applyToSheet !== false) {
            if (typeof snapshotState === 'function') snapshotState();
            cols[ci].values = res.values;
            if (typeof renderSheet === 'function') renderSheet();
            if (typeof plotGraph === 'function') plotGraph();
          }
          return { colIndex: ci, method: p.method || 'linear', replaced: res.replaced, values: res.values };
        }

        if (p.action === 'sort') {
          const ci = p.colIndex || 0;
          if (!cols[ci]) throw new Error('Invalid colIndex.');
          if (typeof snapshotState === 'function') snapshotState();
          const desc = !!p.descending;
          const idx = Array.from({ length: nr }, (_, r) => r).sort((a, b) => {
            const sa = String(cols[ci].values[a] ?? '').trim();
            const sb = String(cols[ci].values[b] ?? '').trim();
            if (sa === '' && sb === '') return 0;
            if (sa === '') return 1;
            if (sb === '') return -1;
            const na = Number(sa);
            const nb = Number(sb);
            const cmp = Number.isFinite(na) && Number.isFinite(nb) ? na - nb : sa.localeCompare(sb);
            return desc ? -cmp : cmp;
          });
          cols.forEach((c) => {
            c.values = idx.map((r) => c.values[r]);
          });
          if (typeof renderSheet === 'function') renderSheet();
          if (typeof plotGraph === 'function') plotGraph();
          return { sortedByCol: ci, descending: desc, numRows: nr };
        }

        if (p.action === 'import_file') {
          let rowsAoA = [];
          if (p._importFmt === 'xlsx') {
            if (!window.XLSX) throw new Error('SheetJS XLSX unavailable.');
            const wb = XLSX.read(p._fileB64, { type: 'base64' });
            const shName = p.sourceSheet && wb.SheetNames.includes(p.sourceSheet) ? p.sourceSheet : wb.SheetNames[0];
            rowsAoA = XLSX.utils.sheet_to_json(wb.Sheets[shName], { header: 1, defval: '' });
          } else if (p._importFmt === 'json') {
            const parsed = JSON.parse(p._fileText);
            if (Array.isArray(parsed) && parsed.length > 0 && !Array.isArray(parsed[0]) && typeof parsed[0] === 'object') {
              const keys = Array.from(new Set(parsed.flatMap((o) => Object.keys(o || {}))));
              rowsAoA = [keys].concat(parsed.map((o) => keys.map((k) => (o && o[k] !== undefined ? o[k] : ''))));
            } else if (Array.isArray(parsed) && Array.isArray(parsed[0])) {
              rowsAoA = parsed;
            } else if (parsed && typeof parsed === 'object') {
              const keys = Object.keys(parsed).filter((k) => Array.isArray(parsed[k]));
              if (!keys.length) throw new Error('Unsupported JSON structure.');
              const maxLen = Math.max(...keys.map((k) => parsed[k].length));
              rowsAoA = [keys];
              for (let r = 0; r < maxLen; r++) rowsAoA.push(keys.map((k) => (parsed[k][r] !== undefined ? parsed[k][r] : '')));
            } else {
              throw new Error('Unsupported JSON file format.');
            }
          } else {
            if (!window.Papa) throw new Error('PapaParse unavailable.');
            const res = window.Papa.parse(p._fileText.trim(), {
              delimiter: p._importFmt === 'tsv' ? '\t' : '',
              skipEmptyLines: true,
            });
            rowsAoA = res.data || [];
          }
          if (!rowsAoA.length) throw new Error('Imported file contained no rows.');
          const hdr = rowsAoA[0];
          const hasHeader = hdr.some((v) => String(v).trim() !== '' && Number.isNaN(Number(v)));
          const dataRows = hasHeader ? rowsAoA.slice(1) : rowsAoA;
          const nCols = Math.max(...rowsAoA.map((r) => r.length));
          const colSpecs = [];
          for (let ci = 0; ci < nCols; ci++) {
            colSpecs.push({
              name: colLetterFn(ci),
              longName: hasHeader && hdr[ci] != null ? String(hdr[ci]) : '',
              type: ci === 0 ? 'X' : 'Y',
              values: dataRows.map((r) => (r[ci] == null ? '' : String(r[ci]))),
            });
          }
          return materializeSheet(colSpecs, p.sheetName || 'Imported', p.createSheet !== false);
        }

        throw new Error('Unsupported data action: ' + p.action);
      }, [a]);
      return toolJsonResult(out, `Data action "${a.action}" completed.`);
    },
  },
  {
    name: 'plotstudio_formula',
    description:
      'Evaluate PlotStudio column formulas F(x)=, vector formula DAGs, macro scripts, or standalone math expressions via __psSafeCompile.',
    annotations: {
      title: 'Evaluate Formulas & Scripts',
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['apply_column', 'run_script', 'eval_expression'], default: 'apply_column' },
        colIndex: { type: 'number', description: 'Target column index for apply_column.' },
        formula: { type: 'string', description: 'Column F(x)= expression (e.g. "2*A + sin(A)").' },
        script: { type: 'string', description: 'Multi-line vector macro script for PS_SCRIPT_FORMULA_PRO.runScript.' },
        expr: { type: 'string', description: 'Scalar expression for eval_expression.' },
        vars: { type: 'object', description: 'Variable map for eval_expression.' },
      },
      additionalProperties: false,
    },
    handler: async (ctx, args) => {
      const a = args || {};
      const out = await ctx.session.callFn((p) => {
        const action = p.action || 'apply_column';
        if (action === 'eval_expression') {
          const vars = p.vars || {};
          const keys = Object.keys(vars);
          const fn = window.__psSafeCompile(p.expr || '0', keys);
          return { expr: p.expr, value: fn(vars) };
        }
        if (action === 'run_script') {
          if (!window.PS_SCRIPT_FORMULA_PRO || typeof PS_SCRIPT_FORMULA_PRO.runScript !== 'function') {
            throw new Error('PS_SCRIPT_FORMULA_PRO not loaded.');
          }
          const res = PS_SCRIPT_FORMULA_PRO.runScript(String(p.script || ''));
          if (typeof renderSheet === 'function') renderSheet();
          if (typeof plotGraph === 'function') plotGraph();
          return res;
        }
        const ci = Number.isInteger(p.colIndex) ? p.colIndex : 1;
        if (!window.columns || !columns[ci]) throw new Error('Invalid colIndex: ' + ci);
        const exprText = String(p.formula || '');
        const msg = typeof psfApply === 'function' ? psfApply(exprText, ci, true, columns[ci].fxRange || null) : '';
        if (typeof renderSheet === 'function') renderSheet();
        if (typeof plotGraph === 'function') plotGraph();
        return {
          colIndex: ci,
          formula: columns[ci].fx || exprText,
          message: msg,
          preview: columns[ci].values.slice(0, 12),
        };
      }, [a]);
      return toolJsonResult(out, `Formula action "${a.action || 'apply_column'}" completed.`);
    },
  },
  {
    name: 'plotstudio_plot',
    description:
      'Create and customize PlotStudio graphs: chart type (line, scatter, linesym, bar, area, box, violin, hist, contour, surface, polar, etc.), X/Y/Err/ColorBy column mapping, journal presets, palette, grid, logY, line/point sizes, legend, per-series Plot Details Pro styles, error bars, annotations, or PlotKit specialty charts.',
    annotations: {
      title: 'Plot & Style Graph',
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
    inputSchema: {
      type: 'object',
      properties: {
        chartType: { type: 'string' },
        xCol: { type: 'number' },
        yCols: { type: 'array', items: { type: 'number' } },
        errCol: { type: 'number' },
        colorByCol: { type: 'number' },
        title: { type: 'string' },
        xLabel: { type: 'string' },
        yLabel: { type: 'string' },
        palette: { type: 'string' },
        journalPreset: { type: 'string' },
        grid: { type: 'string', enum: ['none', 'solid', 'dashed'] },
        logY: { type: 'boolean' },
        lineSize: { type: 'number' },
        pointSize: { type: 'number' },
        showLegend: { type: 'boolean' },
        legendPos: { type: 'string', enum: ['auto', 'top', 'bottom', 'left', 'right', 'none'] },
        seriesDetails: { type: 'object', description: 'Map keyed by series label matching window._psDetails entries.' },
        errorBars: { type: 'object', description: 'Map keyed by series label matching window._psErr entries.' },
        annotations: { type: 'array', items: { type: 'object' }, description: 'Annotations array (hline/vline/hband/text).' },
        specialtyChart: { type: 'string', description: 'Optional PlotKit chart id (windrose, candle, hexbin, parallel, treemap, radar, bode, etc.).' },
        resetZoom: { type: 'boolean' },
      },
      additionalProperties: false,
    },
    handler: async (ctx, args) => {
      const a = args || {};
      const out = await ctx.session.callFn((p) => {
        if (typeof switchView === 'function') switchView('graph');
        if (typeof refreshColumnSelectors === 'function') refreshColumnSelectors();
        const setSel = (id, v) => {
          const el = document.getElementById(id);
          if (!el || v === undefined || v === null) return;
          el.value = String(v);
          el.dispatchEvent(new Event('change', { bubbles: true }));
        };

        const chartAliases = { linesym: 'lineMarkers', box: 'boxplot', hist: 'histogram' };
        if (p.chartType) {
          const ctEl = document.getElementById('chartTypeSelect');
          let ctVal = chartAliases[p.chartType] || p.chartType;
          if (ctEl && !Array.from(ctEl.options).some((o) => o.value === ctVal)) {
            const fuzzy = Array.from(ctEl.options).find(
              (o) =>
                o.value.toLowerCase() === String(p.chartType).toLowerCase() ||
                (o.textContent || '').toLowerCase().includes(String(p.chartType).toLowerCase())
            );
            if (fuzzy) ctVal = fuzzy.value;
          }
          setSel('chartTypeSelect', ctVal);
        }
        if (Number.isInteger(p.xCol)) setSel('xColSelect', p.xCol);
        if (Array.isArray(p.yCols)) {
          const setY = new Set(p.yCols.map(Number));
          document.querySelectorAll('#yColChecklist input[type="checkbox"]').forEach((cb) => {
            cb.checked = setY.has(Number(cb.value));
          });
        }
        if (p.errCol !== undefined) setSel('errColSelect', p.errCol);
        if (p.colorByCol !== undefined) setSel('colorByColSelect', p.colorByCol);
        if (p.title !== undefined) {
          const ct = document.getElementById('chartTitle');
          if (ct) {
            ct.value = String(p.title);
            ct.dispatchEvent(new Event('input', { bubbles: true }));
          }
          if (window.graphs && window.graphs[window.activeGraphIdx]) {
            window.graphs[window.activeGraphIdx].title = String(p.title);
          }
        }
        if (p.xLabel !== undefined) {
          const xl = document.getElementById('xAxisLabelInput');
          if (xl) xl.value = String(p.xLabel);
        }
        if (p.yLabel !== undefined) {
          const yl = document.getElementById('yAxisLabelInput');
          if (yl) yl.value = String(p.yLabel);
        }
        if (p.palette) setSel('paletteSelect', p.palette);
        if (p.journalPreset) {
          if (typeof psApplyJournalPreset === 'function') psApplyJournalPreset(p.journalPreset);
          else setSel('psJournalSelect', p.journalPreset);
        }
        if (p.grid) setSel('showGrid', p.grid);
        if (p.logY !== undefined) {
          const ly = document.getElementById('logY');
          if (ly) {
            ly.checked = !!p.logY;
            ly.dispatchEvent(new Event('change', { bubbles: true }));
          }
        }
        if (p.lineSize !== undefined) setSel('lineSizeSelect', p.lineSize);
        if (p.pointSize !== undefined) setSel('pointSizeSelect', p.pointSize);
        if (p.showLegend !== undefined) {
          const sl = document.getElementById('showLegend');
          if (sl) {
            sl.checked = !!p.showLegend;
            sl.dispatchEvent(new Event('change', { bubbles: true }));
          }
        }
        if (p.legendPos && window.PSX) {
          window.PSX.legendPos = p.legendPos;
        }
        if (p.seriesDetails) {
          window._psDetails = Object.assign({}, window._psDetails || {}, p.seriesDetails);
        }
        if (p.errorBars) {
          window._psErr = Object.assign({}, window._psErr || {}, p.errorBars);
        }
        if (Array.isArray(p.annotations) && window.graphs && window.graphs[window.activeGraphIdx]) {
          window.graphs[window.activeGraphIdx].annotations = p.annotations;
        }

        if (p.specialtyChart && window.PSK && typeof PSK.draw === 'function') {
          PSK.draw(p.specialtyChart);
        } else if (typeof plotGraph === 'function') {
          plotGraph();
        }

        if (p.resetZoom && typeof resetChartZoom === 'function') resetChartZoom();

        const ch = (window.Chart && Chart.getChart && Chart.getChart('mainChart')) || window.chart;
        return {
          viewSwitched: true,
          chartType: (document.getElementById('chartTypeSelect') || {}).value || '',
          datasets: ch && ch.data && ch.data.datasets ? ch.data.datasets.map((d) => ({ label: d.label, points: (d.data || []).length })) : [],
          title: (document.getElementById('chartTitle') || {}).value || '',
        };
      }, [a]);
      return toolJsonResult(out, `Updated plot "${out.title}" (${out.datasets.length} datasets).`);
    },
  },
  {
    name: 'plotstudio_axis',
    description:
      'Configure PlotStudio X/Y/Double-Y axes via Axis Master Pro & Scale controls: scale transform (linear, log10, ln, log2, sqrt, reciprocal, probit), manual bounds (min/max), labels, and double-Y linkage.',
    annotations: {
      title: 'Configure Axes & Scales',
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
    inputSchema: {
      type: 'object',
      properties: {
        axis: { type: 'string', enum: ['x', 'y', 'y2'], default: 'y' },
        scale: { type: 'string', description: 'linear, log10, ln, log2, sqrt, reciprocal, probit' },
        min: { type: ['number', 'null'] },
        max: { type: ['number', 'null'] },
        label: { type: 'string' },
        y2Col: { type: 'number', description: 'Assign column to right Y2 axis when axis="y2".' },
        reset: { type: 'boolean' },
      },
      additionalProperties: false,
    },
    handler: async (ctx, args) => {
      const a = args || {};
      const out = await ctx.session.callFn((p) => {
        const ax = p.axis || 'y';
        if (p.reset) {
          window._psAxisMaster = null;
          if (typeof resetChartZoom === 'function') resetChartZoom();
        }
        window._psAxisMaster = window._psAxisMaster || {};
        if (ax === 'x' || ax === 'y') {
          const cur = Object.assign({}, window._psAxisMaster[ax] || {});
          if (p.scale !== undefined) cur.scale = p.scale;
          if (p.min !== undefined) cur.min = p.min;
          if (p.max !== undefined) cur.max = p.max;
          window._psAxisMaster[ax] = cur;
          if (p.label !== undefined) {
            const inp = document.getElementById(ax === 'x' ? 'xAxisLabelInput' : 'yAxisLabelInput');
            if (inp) inp.value = String(p.label);
          }
          if (ax === 'y' && p.scale !== undefined) {
            const ly = document.getElementById('logY');
            if (ly) ly.checked = p.scale === 'log10';
          }
        }
        if (ax === 'y2' && Number.isInteger(p.y2Col) && window.PS_LAYER_LINK_PRO) {
          window._psDoubleY = window._psDoubleY || { enabled: true };
          window._psDoubleY.enabled = true;
          window._psDoubleY.y2Col = p.y2Col;
          if (p.label !== undefined) window._psDoubleY.y2Label = p.label;
        }
        if (typeof plotGraph === 'function') plotGraph();
        const ch = (window.Chart && Chart.getChart && Chart.getChart('mainChart')) || window.chart;
        return {
          axisMaster: window._psAxisMaster,
          scaleBounds: ch && ch.scales
            ? {
                x: ch.scales.x ? [ch.scales.x.min, ch.scales.x.max] : null,
                y: ch.scales.y ? [ch.scales.y.min, ch.scales.y.max] : null,
              }
            : null,
        };
      }, [a]);
      return toolJsonResult(out, `Configured "${a.axis || 'y'}" axis.`);
    },
  },
  {
    name: 'plotstudio_fit',
    description:
      'Run built-in regression or NLFit Pro nonlinear / global multi-curve / multi-peak / custom expression fitting and AICc model ranking, optionally plotting fits + CI/PI bands and residuals onto the graph or sheet.',
    annotations: {
      title: 'Fit Curves & Rank Models',
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
    inputSchema: {
      type: 'object',
      properties: {
        mode: { type: 'string', enum: ['standard', 'nlfit', 'multipeak', 'compare_aicc'], default: 'standard' },
        model: { type: 'string', description: 'Model ID (e.g. linear, poly2, gauss, lorentz, exp1, exp2, dose4pl, hill, custom).', default: 'linear' },
        models: { type: 'array', items: { type: 'string' }, description: 'Candidate model keys for mode="compare_aicc".' },
        customFormula: { type: 'string', description: 'Custom expression when mode="nlfit" (e.g. "A*exp(-k*x)+y0").' },
        xCol: { type: 'number', default: 0 },
        yCol: { type: 'number', default: 1 },
        yCols: { type: 'array', items: { type: 'number' }, description: 'Multiple Y column indices for global multi-curve fitting.' },
        shared: { type: 'array', items: { type: 'boolean' }, description: 'Boolean shared flag per model parameter when fitting multiple yCols.' },
        starts: { type: 'array', items: { type: 'number' }, description: 'Optional initial parameter vector.' },
        lower: { type: 'array', items: { type: 'number' } },
        upper: { type: 'array', items: { type: 'number' } },
        weightMode: { type: 'string', enum: ['none', 'invY', 'invY2', 'invX'], default: 'none' },
        peakCount: { type: 'number', description: 'Number of peaks for mode="multipeak".', default: 2 },
        peakShape: { type: 'string', enum: ['gauss', 'gaussian', 'lorentz', 'pvoigt', 'emg'], default: 'gauss' },
        plotOnGraph: { type: 'boolean', default: true },
        writeToSheet: { type: 'boolean', default: false },
      },
      additionalProperties: false,
    },
    handler: async (ctx, args) => {
      const a = args || {};
      const out = await ctx.session.callFn((p) => {
        const mode = p.mode || 'standard';
        const xi = Number.isInteger(p.xCol) ? p.xCol : 0;
        const yi = Number.isInteger(p.yCol) ? p.yCol : 1;
        const ex = window._excludedRowIndices;
        const cx = window.columns[xi];
        if (!cx) throw new Error('Column index out of range: xCol=' + xi);

        const extractPairSeries = (yColIdx) => {
          const cy = window.columns[yColIdx];
          if (!cy) throw new Error('Column index out of range: yCol=' + yColIdx);
          const xs = [];
          const ys = [];
          const rowIndices = [];
          const n = Math.max(cx.values.length, cy.values.length);
          for (let r = 0; r < n; r++) {
            if (ex && ex.has(r)) continue;
            const vx = parseFloat(cx.values[r]);
            const vy = parseFloat(cy.values[r]);
            if (Number.isFinite(vx) && Number.isFinite(vy)) {
              xs.push(vx);
              ys.push(vy);
              rowIndices.push(r);
            }
          }
          if (xs.length < 3) throw new Error('Need at least 3 numeric (X, Y) pairs for fitting column ' + yColIdx);
          return { name: cy.longName || cy.name || ('Y' + yColIdx), xs, ys, xColIdx: xi, yColIdx, rowIndices };
        };

        const safeWriteFitCols = (res) => {
          const msgEl = document.getElementById('psNlfitStatusMsg');
          if (msgEl && typeof PS_NLFIT_PRO.writeResultToSheet === 'function') {
            PS_NLFIT_PRO.writeResultToSheet(res);
            return;
          }
          const H2 = window._psHelpers;
          if (!H2 || typeof H2.addCols !== 'function' || !res || !Array.isArray(res.perSeries)) return;
          const colsToAdd = [];
          const nR = typeof window.numRows === 'number' ? window.numRows : res.N || 0;
          res.perSeries.forEach((s) => {
            const fitCol = new Array(nR).fill('');
            const resCol = new Array(nR).fill('');
            const rowIdxs = Array.isArray(s.rowIndices) ? s.rowIndices : s.xs.map((_, i) => i);
            rowIdxs.forEach((rowIdx, i) => {
              if (rowIdx < nR) {
                fitCol[rowIdx] = s.fitted[i];
                resCol[rowIdx] = s.residuals[i];
              }
            });
            colsToAdd.push(['Fit(' + s.name + ')', fitCol]);
            colsToAdd.push(['Resid(' + s.name + ')', resCol]);
          });
          H2.addCols(colsToAdd, 'NLFit Pro columns written to worksheet.');
        };

        if (mode === 'standard') {
          const s0 = extractPairSeries(yi);
          const ft = document.getElementById('fitType');
          if (ft && p.model) ft.value = p.model;
          const xSel = document.getElementById('xColSelect');
          if (xSel) xSel.value = String(xi);
          document.querySelectorAll('#yColChecklist input[type="checkbox"]').forEach((cb) => {
            cb.checked = Number(cb.value) === yi;
          });
          if (typeof plotGraph === 'function') plotGraph();
          if (typeof runFit === 'function') runFit();
          return {
            mode,
            n: s0.xs.length,
            model: p.model || 'linear',
            equation: (document.getElementById('fitEquation') || {}).textContent || '',
            summaryText: (document.getElementById('fitOutput') || {}).textContent || '',
          };
        }

        if (!window.PS_NLFIT_PRO) throw new Error('PS_NLFIT_PRO not loaded.');
        const modelAliases = {
          gaussian: 'gauss',
          lorentzian: 'lorentz',
          fourpl: 'dose4pl',
          '4pl': 'dose4pl',
          exponential: 'exp1',
          exp: 'exp1',
          biexp: 'exp2',
          quadratic: 'poly2',
          cubic: 'poly3',
        };
        const resolveKey = (k) => modelAliases[String(k || 'gauss').toLowerCase()] || String(k || 'gauss');

        if (mode === 'compare_aicc') {
          const s0 = extractPairSeries(yi);
          const cands = (Array.isArray(p.models) && p.models.length
            ? p.models
            : ['linear', 'poly2', 'poly3', 'exp1', 'gauss', 'lorentz', 'dose4pl', 'hill']
          ).map(resolveKey);
          const rows = [];
          const fitCache = {};
          for (const mk of cands) {
            if (!PS_NLFIT_PRO.MODELS[mk]) continue;
            try {
              const r = PS_NLFIT_PRO.runFitEngine({ modelKey: mk, series: [s0], weightMode: p.weightMode || 'none' });
              fitCache[mk] = r;
              rows.push({
                modelKey: r.modelKey,
                modelName: r.modelName,
                r2: r.r2,
                adjR2: r.adjR2,
                rmse: r.rmse,
                aicc: r.aicc,
                bic: r.bic,
                converged: r.converged,
                params: Object.fromEntries((r.qNames || []).map((nm, i) => [nm, r.q[i]])),
              });
            } catch (err) {
              rows.push({ modelKey: mk, error: err.message });
            }
          }
          const valid = rows.filter((r) => Number.isFinite(r.aicc)).sort((a, b) => a.aicc - b.aicc);
          if (valid.length) {
            const minAicc = valid[0].aicc;
            const relW = valid.map((r) => Math.exp(-0.5 * Math.min(200, Math.max(0, r.aicc - minAicc))));
            const sumW = relW.reduce((s, v) => s + v, 0) || 1;
            valid.forEach((r, idx) => {
              r.deltaAicc = r.aicc - minAicc;
              r.akaikeWeight = relW[idx] / sumW;
            });
            const winRes = fitCache[valid[0].modelKey];
            if (p.plotOnGraph !== false && winRes && typeof PS_NLFIT_PRO.plotResultToGraph === 'function') {
              PS_NLFIT_PRO.plotResultToGraph(winRes);
            }
            if (p.writeToSheet && winRes) safeWriteFitCols(winRes);
          }
          return {
            mode,
            bestModel: valid[0] ? valid[0].modelKey : null,
            ranked: valid.concat(rows.filter((r) => !Number.isFinite(r.aicc))),
          };
        }

        if (mode === 'multipeak') {
          const s0 = extractPairSeries(yi);
          const mpShape = p.peakShape === 'gaussian' ? 'gauss' : p.peakShape || 'gauss';
          const res = PS_NLFIT_PRO.fitMultiPeakPro(s0.xs, s0.ys, {
            k: p.peakCount || 2,
            shape: mpShape,
          });
          if (p.plotOnGraph !== false && typeof PS_NLFIT_PRO.plotResultToGraph === 'function') {
            PS_NLFIT_PRO.plotResultToGraph(res);
          }
          if (p.writeToSheet) safeWriteFitCols(res);
          return { mode, r2: res.r2, rmse: res.rmse, aicc: res.aicc, params: res.params, peaks: res.peaks };
        }

        const yList = Array.isArray(p.yCols) && p.yCols.length ? p.yCols : [yi];
        const series = yList.map(extractPairSeries);
        const resolvedModel = p.customFormula ? 'custom' : resolveKey(p.model || 'gauss');
        if (resolvedModel !== 'custom' && !PS_NLFIT_PRO.MODELS[resolvedModel]) {
          throw new Error('Unknown NLFit model: ' + p.model + ' (available: ' + Object.keys(PS_NLFIT_PRO.MODELS).join(', ') + ')');
        }
        const res = PS_NLFIT_PRO.runFitEngine({
          modelKey: resolvedModel,
          customExpr: p.customFormula || undefined,
          series,
          shared: Array.isArray(p.shared) ? p.shared : undefined,
          starts: Array.isArray(p.starts) ? p.starts : undefined,
          lower: Array.isArray(p.lower) ? p.lower : undefined,
          upper: Array.isArray(p.upper) ? p.upper : undefined,
          weightMode: p.weightMode || 'none',
        });
        if (p.plotOnGraph !== false && typeof PS_NLFIT_PRO.plotResultToGraph === 'function') {
          PS_NLFIT_PRO.plotResultToGraph(res);
        }
        if (p.writeToSheet) safeWriteFitCols(res);
        return {
          mode,
          isGlobal: res.isGlobal,
          seriesCount: res.D,
          modelKey: res.modelKey,
          modelName: res.modelName,
          formula: res.formulaStr,
          r2: res.r2,
          adjR2: res.adjR2,
          rmse: res.rmse,
          aicc: res.aicc,
          aic: res.aic,
          bic: res.bic,
          globalFTest: res.globalFTest || null,
          params: Object.fromEntries((res.qNames || []).map((nm, i) => [nm, res.q[i]])),
          se: res.se,
          ciHalf: res.ciHalf,
          perSeries: res.perSeries ? res.perSeries.map((s) => ({ name: s.name, r2: s.r2, p: s.p, derived: s.derived || null })) : [],
          iterations: res.iterations,
          converged: res.converged,
        };
      }, [a]);
      return toolJsonResult(out, `Curve fit "${a.model || a.mode || 'linear'}" complete.`);
    },
  },
  {
    name: 'plotstudio_signal',
    description:
      'Execute PlotStudio Signal Processing, FFT/Butterworth Filtering, Baseline Removal, Envelopes, Welch PSD, STFT Spectrogram, CWT Scalogram, DWT Denoising, Convolution/Deconvolution/Hilbert, and 2D-COS / Spectral HQI tools.',
    annotations: {
      title: 'Signal, Spectral & Wavelet Tools',
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
    inputSchema: {
      type: 'object',
      properties: {
        operation: {
          type: 'string',
          enum: [
            'fft_filter',
            'butterworth',
            'smooth',
            'baseline',
            'envelope',
            'transform',
            'welch_psd',
            'stft',
            'cwt',
            'dwt_denoise',
            'conv',
            'deconv',
            'hilbert',
            '2dcos',
            'hqi_search',
            'kubelka_munk',
            'atr_correct',
          ],
        },
        xCol: { type: 'number', default: 0 },
        yCol: { type: 'number', default: 1 },
        bCol: { type: 'number', description: 'Optional second column index (kernel B for conv/deconv).' },
        libCols: { type: 'array', items: { type: 'number' }, description: 'Reference library column indices for 2D-COS or HQI.' },
        x: { type: 'array', items: { type: 'number' } },
        y: { type: 'array', items: { type: 'number' } },
        options: { type: 'object', description: 'Algorithm options object (e.g. { mode, fc1, fc2, order, method, window, logLam, fs, nperseg, wavelet, levels }).' },
        writeToSheet: { type: 'boolean', default: false },
        maxPoints: { type: 'number', description: 'Compaction ceiling per array (default 250).' },
        fullArrays: { type: 'boolean', default: false },
      },
      required: ['operation'],
      additionalProperties: false,
    },
    handler: async (ctx, args) => {
      const a = args || {};
      const out = await ctx.session.callFn((p) => {
        const SP = window.PS_SIGNAL_PRO;
        const S4 = window.PS_SPECTRO_R4_FINALE;
        const P = window.PSX;
        const getArr = (ci) => (window.columns && columns[ci] ? columns[ci].values.map(parseFloat).filter(Number.isFinite) : []);
        const xs = Array.isArray(p.x) ? p.x : getArr(Number.isInteger(p.xCol) ? p.xCol : 0);
        const ys = Array.isArray(p.y) ? p.y : getArr(Number.isInteger(p.yCol) ? p.yCol : 1);
        const opts = p.options || {};
        const estFs = () => {
          if (opts.fs > 0) return opts.fs;
          if (xs.length >= 2) {
            const dx = (xs[xs.length - 1] - xs[0]) / Math.max(1, xs.length - 1);
            if (dx > 0) return 1 / dx;
          }
          return 1;
        };
        let res = null;
        let outColData = null;

        switch (p.operation) {
          case 'fft_filter':
            res = SP.fftFilter(xs, ys, opts);
            outColData = res.yFiltered;
            break;
          case 'butterworth':
            res = SP.butterworthFiltFilt(xs, ys, opts);
            outColData = res.yFiltered;
            break;
          case 'smooth':
            res = SP.smoothPro(xs, ys, opts);
            outColData = res.ySmoothed;
            break;
          case 'baseline':
            res = SP.baselinePro(xs, ys, opts);
            outColData = res.corrected || res.baseline;
            break;
          case 'envelope':
            res = SP.envelopePro(xs, ys, opts);
            outColData = res.upper || res.amplitude;
            break;
          case 'transform':
            res = SP.transformPro(xs, ys, opts);
            outColData = res.yOut;
            break;
          case 'welch_psd': {
            if (!P || !P.welch) throw new Error('PSX.welch unavailable.');
            const fsVal = estFs();
            res = P.welch(
              ys,
              fsVal,
              opts.nperseg || 256,
              opts.overlap != null ? opts.overlap : 0.5,
              opts.window || 'hann',
              opts.detrend || 'mean',
              opts.scaling || 'density'
            );
            if (!res) throw new Error('Signal shorter than Welch segment length (reduce options.nperseg).');
            let pkIdx = 1;
            for (let k = 2; k < res.p.length; k++) if (res.p[k] > res.p[pkIdx]) pkIdx = k;
            res.peakFreq = res.f[pkIdx];
            res.peakPower = res.p[pkIdx];
            outColData = res.p;
            break;
          }
          case 'stft': {
            if (!P || !P.stft) throw new Error('PSX.stft unavailable.');
            const fsVal = estFs();
            let N = opts.nfft || 64;
            while (N > ys.length) N >>= 1;
            if (N < 16) throw new Error('Need at least 16 samples for STFT.');
            res = P.stft(ys, fsVal, N, opts.overlap != null ? opts.overlap : 0.5, opts.window || 'hann');
            res = { fs: fsVal, nfft: N, frames: res.cols.length, freqBins: res.H, df: res.df, times: res.ts, spectrogram: res.cols };
            break;
          }
          case 'cwt': {
            if (!P || !P.cwt) throw new Error('PSX.cwt unavailable.');
            const fsVal = estFs();
            const f0 = opts.fMin > 0 ? opts.fMin : Math.max(1e-4, fsVal / Math.max(4, ys.length * 0.5));
            const f1 = opts.fMax > 0 ? opts.fMax : fsVal * 0.45;
            res = P.cwt(ys, fsVal, f0, f1, opts.bins || 32, opts.wavelet || 'morlet', opts.w0 || 6);
            break;
          }
          case 'dwt_denoise': {
            if (!P || !P.waveDenoise) throw new Error('PSX.waveDenoise unavailable.');
            res = P.waveDenoise(ys, opts.wavelet || 'd4', opts.levels || 4, opts.mode || 'soft');
            outColData = res.y;
            break;
          }
          case 'conv':
          case 'deconv': {
            if (!P || !P.conv || !P.deconv) throw new Error('PSX conv/deconv unavailable.');
            const kern = Array.isArray(opts.kernel) ? opts.kernel : getArr(Number.isInteger(p.bCol) ? p.bCol : 2);
            if (!kern.length) throw new Error('Provide kernel in options.kernel or bCol.');
            const outVec = p.operation === 'conv' ? P.conv(ys, kern) : P.deconv(ys, kern, opts.lambda || 1e-3);
            res = { operation: p.operation, length: outVec.length, values: outVec };
            outColData = outVec;
            break;
          }
          case 'hilbert': {
            if (!P || !P.hilbert) throw new Error('PSX.hilbert unavailable.');
            const meanY = ys.reduce((s, v) => s + v, 0) / Math.max(1, ys.length);
            const H = P.hilbert(ys.map((v) => v - meanY));
            const envelope = H.re.map((v, i) => Math.hypot(v, H.im[i]));
            res = { length: ys.length, envelope, phaseSample: H.re.map((v, i) => Math.atan2(H.im[i], v)) };
            outColData = envelope;
            break;
          }
          case '2dcos': {
            const colsList = (p.libCols || [1, 2]).map(getArr);
            res = S4.twoDCosPro(colsList, xs, opts);
            break;
          }
          case 'hqi_search': {
            const cIds = p.libCols || [2];
            const libs = cIds.map(getArr);
            const names = cIds.map((i) => (columns[i] && (columns[i].longName || columns[i].name)) || 'Col' + i);
            res = { matches: S4.spectralMatchHqiPro(ys, libs, names, opts) };
            break;
          }
          case 'kubelka_munk':
            res = { km: S4.kubelkaMunkPro(ys, opts) };
            outColData = res.km;
            break;
          case 'atr_correct':
            res = { corrected: S4.atrCorrectionPro(xs, ys, opts) };
            outColData = res.corrected;
            break;
          default:
            throw new Error('Unknown signal operation: ' + p.operation);
        }

        if (p.writeToSheet && Array.isArray(outColData)) {
          const idx = window.columns.length;
          const nm = typeof colLetter === 'function' ? colLetter(idx) : 'C' + idx;
          window.columns.push({
            name: nm,
            longName: p.operation,
            units: '',
            comments: '',
            fx: '',
            fxLive: false,
            type: 'Y',
            values: outColData.map(String),
          });
          window.numRows = Math.max(window.numRows || 0, outColData.length);
          if (typeof refreshColumnSelectors === 'function') refreshColumnSelectors();
          if (typeof renderSheet === 'function') renderSheet();
        }
        return res;
      }, [a]);
      return toolJsonResult(out, `Signal operation "${a.operation}" completed.`, {
        maxPoints: a.maxPoints || 250,
        fullArrays: !!a.fullArrays,
      });
    },
  },
  {
    name: 'plotstudio_science',
    description:
      'Execute PlotStudio scientific & engineering suites: analytical_chem (std_addition, calibration, bland_altman, passing_bablok, deming), thermal (tg, enthalpy, tga, kinetics), chrom (chromatogram, van_deemter, kovats), doe (design, fit_rsm, desirability), domain_fit (cv, eis, tauc, xrd, enzyme), ode (simulate, fit), or lab_polish (codata, convert_unit, audit_figure, audit).',
    annotations: {
      title: 'Run Domain Science Suites',
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
    inputSchema: {
      type: 'object',
      properties: {
        suite: {
          type: 'string',
          enum: ['analytical_chem', 'thermal', 'chrom', 'doe', 'domain_fit', 'ode', 'lab_polish'],
        },
        action: { type: 'string' },
        params: { type: 'object' },
        maxPoints: { type: 'number' },
        fullArrays: { type: 'boolean', default: false },
      },
      required: ['suite', 'action'],
      additionalProperties: false,
    },
    handler: async (ctx, args) => {
      const a = args || {};
      const out = await ctx.session.callFn((p) => {
        const pr = p.params || {};
        const getArr = (ci) => (window.columns && columns[ci] ? columns[ci].values.map(parseFloat).filter(Number.isFinite) : []);
        if (p.suite === 'analytical_chem') {
          const S = window.PS_ANALYTICAL_CHEM_PRO;
          const x = pr.x || getArr(pr.xCol || 0);
          const y = pr.y || getArr(pr.yCol || 1);
          if (p.action === 'std_addition') return S.standardAdditionPro(x, y);
          if (p.action === 'calibration') return S.calibrationIchPro(x, y, pr.unknowns || [], pr.opts || {});
          if (p.action === 'bland_altman') return S.blandAltmanPro(x, y);
          if (p.action === 'passing_bablok') return S.passingBablokPro(x, y);
          if (p.action === 'deming') return S.demingPro(x, y, pr.lambda || 1);
        } else if (p.suite === 'thermal') {
          const S = window.PS_THERMAL_PRO;
          const t = pr.t || getArr(pr.tCol || 0);
          const y = pr.y || getArr(pr.yCol || 1);
          if (p.action === 'tg') return S.dscTgPro(t, y, pr.opts || {});
          if (p.action === 'enthalpy') return S.dscEnthalpyPro(t, y, pr.opts || {});
          if (p.action === 'tga') return S.tgaDtgPro(t, y, pr.opts || {});
          if (p.action === 'kinetics') return S.thermalKineticsPro(pr.rates, pr.peaksC);
        } else if (p.suite === 'chrom') {
          const S = window.PS_CHROM_PRO;
          const x = pr.x || getArr(pr.xCol || 0);
          const y = pr.y || getArr(pr.yCol || 1);
          if (p.action === 'chromatogram') return S.analyzeChromatogramPro(x, y, pr.opts || {});
          if (p.action === 'van_deemter') return S.vanDeemterPro(x, y);
          if (p.action === 'kovats') {
            const table = Array.isArray(pr.alkaneTable)
              ? pr.alkaneTable
              : (pr.alkaneC || []).map((c, idx) => ({ carbon: c, tR: (pr.alkaneTr || [])[idx] }));
            return S.kovatsIndexPro(pr.tSample != null ? pr.tSample : pr.sampleTr, table, pr.opts || {});
          }
        } else if (p.suite === 'doe') {
          const S = window.PS_DOE_RSM_PRO;
          if (p.action === 'design') return S.generateDoeDesign(pr.opts || pr);
          if (p.action === 'fit_rsm') return S.fitRsmPro(pr.factors, pr.y, pr.opts || {});
          if (p.action === 'desirability') {
            const rsm = S.fitRsmPro(pr.factors, pr.y, pr.opts || {});
            return { rsm: { r2: rsm.r2, adjR2: rsm.adjR2, predR2: rsm.predR2, rmse: rsm.rmse }, optimum: S.optimizeDesirabilityPro(rsm, pr.spec || {}) };
          }
        } else if (p.suite === 'domain_fit') {
          const S = window.PS_DOMAIN_FIT_PRO;
          const x = pr.x || getArr(pr.xCol || 0);
          const y = pr.y || getArr(pr.yCol || 1);
          if (p.action === 'cv') return S.cvPro(x, y, pr.opts || {});
          if (p.action === 'eis') return S.eisRandlesPro(x, y, pr.freq || (Number.isInteger(pr.freqCol) ? getArr(pr.freqCol) : []), pr.opts || {});
          if (p.action === 'tauc') return S.taucBandgapPro(x, y, Object.assign({ transition: pr.transition || pr.type || 'direct' }, pr.opts || {}));
          if (p.action === 'xrd') return S.xrdScherrerPro(x, y, pr.opts || {});
          if (p.action === 'enzyme') return S.enzymeKineticsPro(x, y, Object.assign({ model: pr.model || 'mm' }, pr.opts || {}));
        } else if (p.suite === 'ode') {
          const S = window.PS_ODE_KINETICS_PRO;
          if (p.action === 'simulate') {
            const sys = S.compileOdeSystem(pr.species || ['A', 'B'], pr.eqs || ['-k1*A', 'k1*A'], pr.params || { k1: 0.4 }, pr.y0 || [1, 0]);
            return S.solveRK45(sys.f, sys.p, pr.t0 || 0, pr.t1 || 10, sys.y0, pr.tol || 1e-6);
          }
          if (p.action === 'fit') return S.fitOdePro(pr);
        } else if (p.suite === 'lab_polish') {
          const S = window.PS_LAB_POLISH_PRO;
          if (p.action === 'codata') return S.searchConstants(pr.query || '');
          if (p.action === 'convert_unit') return S.convertUnit(pr.value, pr.category, pr.from, pr.to);
          if (p.action === 'audit_figure') return S.auditJournalFigure(pr);
          if (p.action === 'audit') return S.runRound3SuiteAudit();
        }
        throw new Error(`Unsupported science action ${p.suite}.${p.action}`);
      }, [a]);
      return toolJsonResult(out, `Science suite "${a.suite}.${a.action}" completed.`, {
        maxPoints: a.maxPoints || 250,
        fullArrays: !!a.fullArrays,
      });
    },
  },
  {
    name: 'plotstudio_stats',
    description:
      'Execute PlotStudio statistical, multivariate (PCA/Corr/Cluster/MLR/LDA), biostatistics (KM/Cox/Logistic/DeLong-ROC/2-Way/RM-ANOVA/Contingency), SPC/Gage R&R/Weibull, time-series (ACF/Decompose/Holt-Winters/Mann-Kendall), Bayesian (MCMC/Beta-AB/BCa Bootstrap), optimization (LP/Nelder-Mead/Pareto), surface geostatistics (Kriging/TPS/IDW/Variogram/Volume), roots, and numerical calculus.',
    annotations: {
      title: 'Run Statistics, Multivariate & Math Engines',
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
    inputSchema: {
      type: 'object',
      properties: {
        suite: {
          type: 'string',
          enum: ['stats', 'multivar', 'biostat', 'spc', 'timeseries', 'bayes', 'optimize', 'surface', 'roots', 'calc'],
        },
        action: { type: 'string' },
        params: { type: 'object' },
        maxPoints: { type: 'number' },
        fullArrays: { type: 'boolean', default: false },
      },
      required: ['suite', 'action'],
      additionalProperties: false,
    },
    handler: async (ctx, args) => {
      const a = args || {};
      const out = await ctx.session.callFn((p) => {
        const pr = p.params || {};
        const getArr = (ci) => (window.columns && columns[ci] ? columns[ci].values.map(parseFloat).filter(Number.isFinite) : []);
        const getRawArr = (ci) => (window.columns && columns[ci] ? columns[ci].values : []);
        const getRowMatrix = (colIdxs, extraGroupCol) => {
          const cols = window.columns || [];
          const nr = window.numRows || (cols[0] ? cols[0].values.length : 0);
          const rows = [];
          const groups = [];
          const names = colIdxs.map((i) => (cols[i] && (cols[i].longName || cols[i].name)) || 'C' + i);
          for (let r = 0; r < nr; r++) {
            const row = [];
            let ok = true;
            for (const ci of colIdxs) {
              const v = parseFloat(cols[ci] && cols[ci].values[r]);
              if (!Number.isFinite(v)) {
                ok = false;
                break;
              }
              row.push(v);
            }
            if (!ok) continue;
            rows.push(row);
            if (Number.isInteger(extraGroupCol) && cols[extraGroupCol]) {
              groups.push(String(cols[extraGroupCol].values[r] ?? '').trim() || 'G1');
            }
          }
          return { rows, names, groups };
        };

        if (p.suite === 'stats') {
          const S = window.PS_STATS_PRO;
          const colIdx = pr.col != null ? pr.col : (pr.xCol != null ? pr.xCol : 0);
          if (p.action === 'hypothesis') return S.hypothesisTest(pr);
          if (p.action === 'anova') return S.anovaPro(pr.groups || [getArr(1), getArr(2)], pr.opts || {});
          if (p.action === 'normality') return S.normalityAndOutliers(pr.x || getArr(colIdx), pr.alpha || 0.05);
          if (p.action === 'power') return S.powerAnalysis(pr);
        } else if (p.suite === 'multivar') {
          const S = window.PS_MULTIVAR_PRO;
          if (p.action === 'mlr') {
            const yVec = pr.y || getArr(pr.yCol != null ? pr.yCol : 1);
            const mat = pr.X ? { rows: pr.X, names: pr.names || pr.X[0].map((_, j) => 'X' + (j + 1)) } : getRowMatrix(pr.xCols || [0]);
            return S.mlrPro(yVec, mat.rows, mat.names, pr.opts || {});
          }
          if (p.action === 'lda') {
            const mat = pr.rows ? { rows: pr.rows, names: pr.names, groups: pr.groups } : getRowMatrix(pr.cols || [0, 1], pr.groupCol);
            return S.ldaPro(mat.rows, mat.groups || pr.groups || [], mat.names || []);
          }
          const mat = pr.rows ? { rows: pr.rows, names: pr.names || pr.rows[0].map((_, j) => 'C' + j) } : getRowMatrix(pr.cols || [0, 1, 2]);
          if (p.action === 'pca') return S.pcaPro(mat.rows, mat.names, pr.opts || {});
          if (p.action === 'corr') return S.corrMatrixPro(mat.rows, mat.names, pr.opts || {});
          if (p.action === 'cluster') return S.clusterPro(mat.rows, pr.opts || {});
        } else if (p.suite === 'biostat') {
          const S = window.PS_BIOSTAT_PRO;
          if (p.action === 'km') return S.kaplanMeierPro(pr.time || getArr(0), pr.event || getArr(1), pr.group);
          if (p.action === 'roc') return S.rocPro(pr.score || getArr(0), pr.label || getArr(1));
          if (p.action === 'roc_compare') {
            return S.rocCompareDeLong(
              pr.scoresA || getArr(pr.colA || 0),
              pr.scoresB || getArr(pr.colB || 1),
              pr.labels || getArr(pr.labelCol || 2)
            );
          }
          if (p.action === 'two_way_anova') {
            return S.twoWayAnovaPro(
              pr.y || getArr(pr.yCol != null ? pr.yCol : 2),
              pr.factorA || getRawArr(pr.aCol || 0),
              pr.factorB || getRawArr(pr.bCol || 1)
            );
          }
          if (p.action === 'rm_anova') {
            const mat = pr.rows ? { rows: pr.rows, names: pr.names } : getRowMatrix(pr.cols || [0, 1, 2]);
            return S.rmAnovaPro(mat.rows, mat.names);
          }
          if (p.action === 'cox') {
            const mat = pr.X ? { rows: pr.X, names: pr.xNames } : getRowMatrix(pr.xCols || [2]);
            return S.coxPhPro(pr.times || getArr(pr.timeCol || 0), pr.events || getArr(pr.eventCol || 1), mat.rows, mat.names);
          }
          if (p.action === 'logistic') {
            const mat = pr.X ? { rows: pr.X, names: pr.xNames } : getRowMatrix(pr.xCols || [1]);
            return S.logisticPro(pr.y01 || getArr(pr.yCol || 0), mat.rows, mat.names);
          }
          if (p.action === 'contingency') return S.contingencyPro(pr.matrix, pr.rowLabels, pr.colLabels);
          if (p.action === 'fisher') return S.fisherExact2x2(pr.a, pr.b, pr.c, pr.d);
        } else if (p.suite === 'spc') {
          const S = window.PS_SPC_QC_PRO;
          const colIdx = pr.col != null ? pr.col : (pr.xCol != null ? pr.xCol : 1);
          const x = pr.x || getArr(colIdx);
          if (p.action === 'control_chart') return S.controlChartPro(x, pr.opts || {});
          if (p.action === 'capability') return S.capabilityPro(x, pr.opts || {});
          if (p.action === 'weibull') return S.weibullPro(x, pr.cens || []);
          if (p.action === 'gage_rr') {
            return S.gageRRPro(
              pr.parts || getRawArr(pr.partCol || 0),
              pr.ops || getRawArr(pr.opCol || 1),
              pr.vals || getArr(pr.valCol != null ? pr.valCol : 2),
              pr.opts || {}
            );
          }
        } else if (p.suite === 'timeseries') {
          const S = window.PS_TIMESERIES_PRO;
          const colIdx = pr.col != null ? pr.col : (pr.xCol != null ? pr.xCol : 1);
          const x = pr.x || getArr(colIdx);
          if (p.action === 'acf') return S.acfPacfPro(x, Object.assign({ maxLag: pr.maxLag || 20 }, pr.opts || {}));
          if (p.action === 'decompose') {
            return S.decomposePro(x, Object.assign({ period: pr.period || 4, mode: pr.mode || 'additive' }, pr.opts || {}));
          }
          if (p.action === 'holt_winters') return S.holtWintersPro(x, pr.opts || { period: pr.period || 4, horizon: pr.horizon || 8 });
          if (p.action === 'trend') return S.trendChangepointPro(x, pr.t || (Number.isInteger(pr.tCol) ? getArr(pr.tCol) : undefined), pr.opts || {});
        } else if (p.suite === 'bayes') {
          const S = window.PS_BAYESIAN_MCMC_PRO;
          if (p.action === 'bootstrap') {
            return S.bcaBootstrapPro(pr.x || getArr(pr.col != null ? pr.col : 1), Object.assign({ stat: pr.stat || 'mean', nBoot: pr.nBoot || 1000 }, pr.opts || {}));
          }
          if (p.action === 'beta_ab') return S.bayesBetaAbPro(pr.sA, pr.nA, pr.sB, pr.nB, pr.opts || {});
          if (p.action === 'mcmc') {
            return S.bayesianMcmcPro(pr.x || getArr(pr.xCol || 0), pr.y || getArr(pr.yCol != null ? pr.yCol : 1), pr.opts || {});
          }
        } else if (p.suite === 'optimize') {
          const S = window.PS_OPT_SOLVER_PRO;
          if (p.action === 'lp') return S.solveLinearProgramPro({ c: pr.c, constraints: pr.constraints, sense: pr.sense || 'max' });
          if (p.action === 'nelder_mead') {
            const nmOpts = Object.assign({ varNames: pr.varNames }, pr.bounds || {}, pr.opts || {});
            return S.nelderMeadPro(pr.expr, pr.x0, nmOpts);
          }
          if (p.action === 'pareto') return S.paretoFrontierPro(pr.colsData, pr.goals, pr.names);
        } else if (p.suite === 'surface') {
          const S = window.PS_SURFACE_PRO;
          const x = pr.x || getArr(pr.xCol || 0);
          const y = pr.y || getArr(pr.yCol || 1);
          const z = pr.z || getArr(pr.zCol || 2);
          const gOpts = Object.assign({ nx: pr.nx || 20, ny: pr.ny || 20 }, pr.opts || {});
          if (p.action === 'kriging') return S.krigingGrid(x, y, z, gOpts);
          if (p.action === 'tps') return S.tpsGrid(x, y, z, gOpts);
          if (p.action === 'idw') return S.idwGrid(x, y, z, gOpts);
          if (p.action === 'variogram') return S.empiricalVariogram(x, y, z, pr.nBins || 10);
          if (p.action === 'volume') {
            const g = p.grid || (pr.method === 'tps' ? S.tpsGrid(x, y, z, gOpts) : S.krigingGrid(x, y, z, gOpts));
            return S.surfaceVolume(g, pr.baseZ || 0);
          }
        } else if (p.suite === 'roots') {
          if (p.action === 'formula') {
            return window.PSRoots.analyseFormula(pr.expr, pr.scope || {}, pr.a, pr.b, pr.level || 0, pr.N || 2000, {
              roots: true,
              ext: true,
              infl: true,
            });
          }
          if (p.action === 'data') {
            return window.PSRoots.analyseData(pr.x || getArr(pr.xCol || 0), pr.y || getArr(pr.yCol || 1), pr.opts || { roots: true, ext: true, infl: true });
          }
        } else if (p.suite === 'calc') {
          const PC = window.PSCalc;
          if (!PC) throw new Error('PSCalc unavailable.');
          const x = pr.x || getArr(pr.xCol || 0);
          const y = pr.y || getArr(pr.yCol || 1);
          if (p.action === 'derivative') {
            return PC.differentiate(x, y, {
              method: pr.method || 'fd',
              order: pr.order || 1,
              acc: pr.acc || 2,
              window: pr.window || 7,
              polyOrder: pr.polyOrder || 3,
            });
          }
          if (p.action === 'integrate') {
            return PC.integrateReport(x, y, { a: pr.a, b: pr.b, baseline: pr.baseline || 'none', method: pr.method || 'cubic' });
          }
          if (p.action === 'area') {
            return PC.areaReport(x, y, pr.a, pr.b, pr.baseline || 'none');
          }
          if (p.action === 'interpolate') {
            return { xq: pr.xq, yq: PC.interpolate(x, y, pr.xq || [], { method: pr.method || 'spline', extrap: pr.extrap || 'none' }) };
          }
        }
        throw new Error(`Unsupported stats action ${p.suite}.${p.action}`);
      }, [a]);
      return toolJsonResult(out, `Stats engine "${a.suite}.${a.action}" completed.`, {
        maxPoints: a.maxPoints || 250,
        fullArrays: !!a.fullArrays,
      });
    },
  },
  {
    name: 'plotstudio_layout',
    description:
      'Control PlotStudio Layout Composer Pro (multi-panel capture/compose/linked-axis sync), Graph Themes Pro presets & batch column cloning, Canvas ROI Gadgets (quick linear/Gaussian/integrate/rise-time/crosshair), and Specialized Diagrams (Ternary, Piper, Taylor, Meta-Analysis Forest).',
    annotations: {
      title: 'Compose Layouts, Themes & Gadgets',
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
    inputSchema: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: [
            'layout_capture',
            'layout_list',
            'layout_clear',
            'layout_compose',
            'layout_sync_axes',
            'list_themes',
            'apply_theme',
            'clone_across_cols',
            'gadget_linear',
            'gadget_gaussian',
            'gadget_integrate',
            'gadget_risetime',
            'gadget_crosshair',
            'ternary',
            'piper',
            'taylor',
            'forest',
          ],
        },
        title: { type: 'string' },
        graphIdx: { type: 'number' },
        allGraphs: { type: 'boolean', default: false },
        cols: { type: 'number', default: 2 },
        gap: { type: 'number', default: 20 },
        pageW: { type: 'number', default: 1100 },
        labelStyle: { type: 'string', default: 'paren_lower' },
        labelPos: { type: 'string', default: 'inside' },
        linkX: { type: 'boolean', default: true },
        linkY: { type: 'boolean', default: true },
        theme: { type: ['string', 'object'] },
        xCol: { type: 'number', default: 0 },
        yCol: { type: 'number', default: 1 },
        yCols: { type: 'array', items: { type: 'number' } },
        xMin: { type: 'number' },
        xMax: { type: 'number' },
        baseMode: { type: 'string', enum: ['linear', 'zero', 'min'], default: 'linear' },
        crosshairX: { type: 'number' },
        params: { type: 'object', description: 'Column indices/arrays for ternary/piper/taylor/forest.' },
        savePath: { type: 'string', description: 'Optional relative workspace path to save composed or cloned SVGs.' },
      },
      required: ['action'],
      additionalProperties: false,
    },
    handler: async (ctx, args) => {
      const a = args || {};
      const out = await ctx.session.callFn((p) => {
        const LC = window.PS_LAYOUT_COMPOSE_PRO;
        const TC = window.PS_THEME_CLONE_PRO;
        const GP = window.PS_GADGETS_PRO;
        const SP = window.PS_SPECIAL_PLOTS_PRO;
        const cols = window.columns || [];
        const getArr = (ci) => (cols[ci] ? cols[ci].values.map(parseFloat).filter(Number.isFinite) : []);
        const getRaw = (ci) => (cols[ci] ? cols[ci].values : []);
        const pr = p.params || {};

        if (p.action === 'layout_capture') {
          if (!LC) throw new Error('PS_LAYOUT_COMPOSE_PRO unavailable.');
          const added = p.allGraphs ? LC.captureAllOpenGraphs() : [LC.captureCurrentGraph(p.title, p.graphIdx)];
          return {
            captured: added.map((x) => ({ id: x.id, title: x.title })),
            shelfCount: LC.shelf.length,
          };
        }
        if (p.action === 'layout_list') {
          if (!LC) throw new Error('PS_LAYOUT_COMPOSE_PRO unavailable.');
          return {
            shelfCount: LC.shelf.length,
            panels: LC.shelf.map((x) => ({ id: x.id, title: x.title, graphIdx: x.graphIdx, hasSvg: !!x.svgMarkup })),
          };
        }
        if (p.action === 'layout_clear') {
          if (!LC) throw new Error('PS_LAYOUT_COMPOSE_PRO unavailable.');
          LC.shelf.length = 0;
          return { shelfCount: 0 };
        }
        if (p.action === 'layout_sync_axes') {
          if (!LC) throw new Error('PS_LAYOUT_COMPOSE_PRO unavailable.');
          return { updated: LC.syncLinkedAxes({ linkX: p.linkX !== false, linkY: p.linkY !== false }) };
        }
        if (p.action === 'layout_compose') {
          if (!LC) throw new Error('PS_LAYOUT_COMPOSE_PRO unavailable.');
          const panels = LC.shelf.length ? LC.shelf : LC.captureAllOpenGraphs();
          const svg = LC.composeLayoutSvg(panels, {
            cols: p.cols || 2,
            gap: p.gap != null ? p.gap : 20,
            pageW: p.pageW || 1100,
            masterTitle: p.title || '',
            labelStyle: p.labelStyle || 'paren_lower',
            labelPos: p.labelPos || 'inside',
          });
          return { panelCount: panels.length, svgLength: svg.length, svg };
        }

        if (p.action === 'list_themes') {
          if (!TC) throw new Error('PS_THEME_CLONE_PRO unavailable.');
          return {
            presets: Object.keys(TC.THEME_PRESETS),
            userThemes: TC.userThemes || [],
          };
        }
        if (p.action === 'apply_theme') {
          if (!TC) throw new Error('PS_THEME_CLONE_PRO unavailable.');
          return TC.applyTheme(p.theme || 'nature_npg');
        }
        if (p.action === 'clone_across_cols') {
          if (!TC) throw new Error('PS_THEME_CLONE_PRO unavailable.');
          const clones = TC.cloneGraphAcrossCols(p.xCol || 0, p.yCols || [1], p.theme);
          if (LC && clones.length) {
            clones.forEach((c) => LC.addPanelSvg(c.svgMarkup, c.title));
          }
          return { count: clones.length, titles: clones.map((c) => c.title) };
        }

        if (p.action.startsWith('gadget_')) {
          if (!GP) throw new Error('PS_GADGETS_PRO unavailable.');
          if (p.action === 'gadget_crosshair') {
            const ch = (window.Chart && Chart.getChart && Chart.getChart('mainChart')) || window.chart;
            const dsets = (ch && ch.data && ch.data.datasets) || [];
            return GP.evalCrosshairAtX(dsets, Number.isFinite(p.crosshairX) ? p.crosshairX : 0);
          }
          const xs = getArr(p.xCol || 0);
          const ys = getArr(p.yCol != null ? p.yCol : 1);
          const pts = [];
          for (let i = 0; i < Math.min(xs.length, ys.length); i++) {
            const vx = xs[i];
            const vy = ys[i];
            if (p.xMin != null && vx < p.xMin) continue;
            if (p.xMax != null && vx > p.xMax) continue;
            pts.push({ x: vx, y: vy });
          }
          if (p.action === 'gadget_linear') return GP.quickFitLinear(pts);
          if (p.action === 'gadget_gaussian') return GP.quickFitGaussian(pts);
          if (p.action === 'gadget_integrate') return GP.quickIntegrate(pts, p.baseMode || 'linear');
          if (p.action === 'gadget_risetime') return GP.stepRiseTime(pts);
        }

        if (!SP) throw new Error('PS_SPECIAL_PLOTS_PRO unavailable.');
        if (p.action === 'ternary') {
          return SP.ternaryPro(pr.a || getArr(pr.aCol || 0), pr.b || getArr(pr.bCol || 1), pr.c || getArr(pr.cCol || 2), pr.opts || {});
        }
        if (p.action === 'piper') {
          return SP.piperPro(
            pr.ca || getArr(pr.caCol || 0),
            pr.mg || getArr(pr.mgCol || 1),
            pr.nak || getArr(pr.nakCol || 2),
            pr.cl || getArr(pr.clCol || 3),
            pr.so4 || getArr(pr.so4Col || 4),
            pr.hco3 || getArr(pr.hco3Col || 5)
          );
        }
        if (p.action === 'taylor') {
          const obs = pr.obs || getArr(pr.obsCol || 0);
          const mCols = pr.modelCols || [1, 2];
          const models = pr.models || mCols.map(getArr);
          const names = pr.names || mCols.map((ci) => (cols[ci] && (cols[ci].longName || cols[ci].name)) || 'Model_' + ci);
          return SP.taylorPro(obs, models, names);
        }
        if (p.action === 'forest') {
          return SP.forestMetaPro(
            pr.labels || getRaw(pr.labelCol || 0),
            pr.eff || getArr(pr.effCol || 1),
            pr.se || getArr(pr.seCol || 2)
          );
        }

        throw new Error('Unknown layout/gadget action: ' + p.action);
      }, [a]);

      if (a.savePath && out && typeof out.svg === 'string') {
        const dest = resolveSafePath(ctx.repoRoot, ctx.workDir, a.savePath);
        out.saved = writeOutFile(dest, out.svg, 'utf8');
        delete out.svg;
      } else if (out && typeof out.svg === 'string' && out.svg.length > 24000) {
        out.svgPreview = out.svg.slice(0, 1200) + '\n...[truncated; pass savePath to write full SVG]';
        delete out.svg;
      }
      return toolJsonResult(out, `Layout/theme/gadget action "${a.action}" completed.`);
    },
  },
  {
    name: 'plotstudio_export',
    description:
      'Export PlotStudio charts, composed layouts, data, projects, and reports cleanly: SVG vector markup, multi-panel layout SVG, PNG image, XLSX workbook, CSV text, .plotstudio.json project, or persistent Report Sheets.',
    annotations: {
      title: 'Export Figures, Data & Projects',
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
    inputSchema: {
      type: 'object',
      properties: {
        format: {
          type: 'string',
          enum: ['svg', 'layout_svg', 'png', 'csv', 'xlsx', 'project_json', 'report_sheet', 'report_markdown'],
        },
        savePath: { type: 'string', description: 'Optional path inside workspace to write the exported artifact.' },
        title: { type: 'string' },
        category: { type: 'string' },
        notes: { type: 'string' },
        tables: { type: 'array', items: { type: 'object' } },
        bg: { type: 'string', default: '#ffffff' },
        layoutCols: { type: 'number', default: 2 },
      },
      required: ['format'],
      additionalProperties: false,
    },
    handler: async (ctx, args) => {
      const a = args || {};
      if (a.format === 'png') {
        const clip = await ctx.session.callFn(() => {
          const el = document.getElementById('chartCard') || document.getElementById('mainChart');
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return r.width > 10 && r.height > 10 ? { x: r.left, y: r.top, width: r.width, height: r.height } : null;
        });
        const b64 = await ctx.session.captureScreenshot(clip);
        let saved = null;
        if (a.savePath) {
          saved = writeOutFile(resolveSafePath(ctx.repoRoot, ctx.workDir, a.savePath), Buffer.from(b64, 'base64'));
        }
        return {
          content: [
            { type: 'text', text: `Exported chart PNG.${saved ? ` Saved to ${saved.path}.` : ''}` },
            { type: 'image', data: b64, mimeType: 'image/png' },
          ],
        };
      }

      const data = await ctx.session.callFn((p) => {
        if (p.format === 'svg') {
          if (!window.PSExport || typeof PSExport.buildSvgString !== 'function') throw new Error('PSExport unavailable.');
          return { mime: 'image/svg+xml', encoding: 'utf8', content: PSExport.buildSvgString({ bg: p.bg || '#ffffff', title: p.title || '' }) };
        }
        if (p.format === 'layout_svg') {
          const LC = window.PS_LAYOUT_COMPOSE_PRO;
          if (!LC || typeof LC.composeLayoutSvg !== 'function') throw new Error('PS_LAYOUT_COMPOSE_PRO unavailable.');
          const panels = LC.shelf.length ? LC.shelf : LC.captureAllOpenGraphs();
          return {
            mime: 'image/svg+xml',
            encoding: 'utf8',
            content: LC.composeLayoutSvg(panels, { cols: p.layoutCols || 2, masterTitle: p.title || '' }),
          };
        }
        if (p.format === 'csv') {
          const cols = window.columns || [];
          const nr = window.numRows || 0;
          const escCsv = (v) => {
            const s = String(v == null ? '' : v);
            return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
          };
          const lines = [cols.map((c) => escCsv(c.longName || c.name)).join(',')];
          for (let r = 0; r < nr; r++) lines.push(cols.map((c) => escCsv(c.values[r])).join(','));
          return { mime: 'text/csv', encoding: 'utf8', content: lines.join('\n') };
        }
        if (p.format === 'xlsx') {
          if (!window.XLSX) throw new Error('SheetJS XLSX unavailable.');
          const wb = XLSX.utils.book_new();
          (window.sheets || []).forEach((sh) => {
            const cols = sh.columns || [];
            const nr = sh.numRows || (cols[0] ? cols[0].values.length : 0);
            const aoa = [cols.map((c) => c.longName || c.name)];
            for (let r = 0; r < nr; r++) {
              aoa.push(
                cols.map((c) =>
                  c.values[r] === '' ? '' : Number.isFinite(Number(c.values[r])) ? Number(c.values[r]) : c.values[r]
                )
              );
            }
            const ws = XLSX.utils.aoa_to_sheet(aoa);
            XLSX.utils.book_append_sheet(wb, ws, String(sh.name || 'Sheet').slice(0, 31));
          });
          const b64 = XLSX.write(wb, { type: 'base64', bookType: 'xlsx' });
          return {
            mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            encoding: 'base64',
            content: b64,
          };
        }
        if (p.format === 'project_json') {
          if (typeof serializeProject !== 'function') throw new Error('serializeProject unavailable.');
          return { mime: 'application/json', encoding: 'utf8', content: JSON.stringify(serializeProject(), null, 2) };
        }
        if (p.format === 'report_sheet') {
          if (typeof psCreateReportSheet !== 'function') throw new Error('psCreateReportSheet unavailable.');
          psCreateReportSheet({
            title: p.title || 'MCP Report',
            category: p.category || 'MCP',
            tables: p.tables || [],
            notes: p.notes || '',
          });
          return {
            mime: 'application/json',
            encoding: 'utf8',
            content: JSON.stringify({ reportsCount: window.reports.length, activeReportIdx: window.activeReportIdx }),
          };
        }
        if (p.format === 'report_markdown') {
          const rep = window.reports && window.reports[window.activeReportIdx];
          const md = rep && typeof psReportToMarkdown === 'function' ? psReportToMarkdown(rep) : '';
          return { mime: 'text/markdown', encoding: 'utf8', content: md };
        }
        throw new Error('Unknown export format: ' + p.format);
      }, [a]);

      let saved = null;
      if (a.savePath) {
        const dest = resolveSafePath(ctx.repoRoot, ctx.workDir, a.savePath);
        const buf = data.encoding === 'base64' ? Buffer.from(data.content, 'base64') : data.content;
        saved = writeOutFile(dest, buf, data.encoding === 'base64' ? undefined : 'utf8');
      }
      const preview =
        data.encoding === 'base64'
          ? { bytesBase64Length: data.content.length, saved }
          : {
              length: data.content.length,
              saved,
              content: data.content.length > 24000 ? data.content.slice(0, 24000) + '\n...[truncated]' : data.content,
            };
      return toolJsonResult(preview, `Exported "${a.format}"${saved ? ` -> ${saved.path}` : ''}.`, { fullArrays: true });
    },
  },
  {
    name: 'plotstudio_eval',
    description:
      'Execute custom diagnostic or automation JavaScript directly inside the active PlotStudio page window and return JSON-serialized output plus any newly emitted runtime/console errors.',
    annotations: {
      title: 'Evaluate Custom JS in Runtime',
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: false,
    },
    inputSchema: {
      type: 'object',
      properties: {
        expression: { type: 'string', description: 'JavaScript expression or IIFE returning a JSON-serializable value.' },
      },
      required: ['expression'],
      additionalProperties: false,
    },
    handler: async (ctx, args) => {
      await ctx.session.ensureReady();
      const beforeErr = ctx.session.runtimeErrors.length + ctx.session.consoleErrors.length;
      const value = await ctx.session.evalExpr(`(function(){ return (${args.expression}); })()`);
      const afterErr = ctx.session.runtimeErrors.length + ctx.session.consoleErrors.length;
      return toolJsonResult(
        {
          value: value === undefined ? null : value,
          newErrorsCount: Math.max(0, afterErr - beforeErr),
          runtimeErrors: ctx.session.runtimeErrors.slice(beforeErr),
        },
        'Evaluated expression in PlotStudio runtime.'
      );
    },
  },
];

module.exports = {
  TOOL_SPECS,
  resolveSafePath,
  compactValue,
};
