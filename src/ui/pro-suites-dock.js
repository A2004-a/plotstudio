(function psOrganizeProSuites(){
  const CATALOG = [
    { id:'psStatProBtn',    cat:'stats', label:'📊 Hyp & Power',    kw:'hypothesis t-test anova tukey dunnett normality outlier grubbs power sample size' },
    { id:'psMvarProBtn',    cat:'stats', label:'🧬 Multivariate',   kw:'multivariate pca biplot mlr regression vif cluster kmeans hierarchical lda' },
    { id:'psBiostatProBtn', cat:'stats', label:'🩺 BioStat / ROC',  kw:'two-way rm anova survival kaplan meier cox roc auc logistic contingency fisher odds' },
    { id:'psBayesProBtn',   cat:'stats', label:'📐 Bayes / MCMC',   kw:'bayesian mcmc hdi a/b bayes factor bca bootstrap' },
    { id:'psOptSolverBtn',  cat:'stats', label:'🎯 Opt / Pareto',   kw:'optimization simplex lp linear programming nelder mead pareto front' },
    { id:'psTsProBtn',      cat:'stats', label:'⏱ Time-Series',    kw:'time series acf pacf decomposition holt winters mann kendall trend' },

    { id:'psChemProBtn',    cat:'chem',  label:'🧪 Analyt. Chem',   kw:'analytical chemistry standard addition ich lod loq passing bablok bland altman calibration' },
    { id:'psDomainFitBtn',  cat:'chem',  label:'🔬 Domain Fit',     kw:'domain science cv cyclic voltammetry eis nyquist tauc bandgap xrd ec50' },
    { id:'psChromProBtn',   cat:'chem',  label:'🧫 Chromatog.',     kw:'chromatography usp ep theoretical plates tailing asymmetry resolution rs van deemter kovats' },
    { id:'psThermalProBtn', cat:'chem',  label:'🔥 Thermal / TGA',  kw:'thermal analysis dsc tg enthalpy tga dtg kissinger' },
    { id:'psOdeKinProBtn',  cat:'chem',  label:'⚗ ODE Kinetics',   kw:'ode differential equations rk45 dormand prince kinetics parameter fit' },
    { id:'psSpectroR4Btn',  cat:'chem',  label:'🌈 2D-COS / HQI',   kw:'2d correlation spectroscopy noda kubelka munk atr hqi library match 32-audit' },

    { id:'psSurfProBtn',    cat:'plot',  label:'🗺 Krig & Contour', kw:'kriging tps gridding surface 2d contour slicer heatmap' },
    { id:'psSpecPlotsBtn',  cat:'plot',  label:'🔺 Ternary / Piper',kw:'specialized plots ternary piper taylor forest meta' },
    { id:'psLayerLinkBtn',  cat:'plot',  label:'🔍 Inset & 2-Y',    kw:'zoom inset magnifier double y axis linked panel bands' },
    { id:'psLayoutCompBtn', cat:'plot',  label:'🧩 Layout Comp',    kw:'multi-panel layout composer vector svg grid arrange' },
    { id:'psGadgetsProBtn', cat:'plot',  label:'📌 ROI Gadgets',    kw:'canvas gadgets roi crosshair vertical cursor integrate peak reader' },
    { id:'psTypoSigBtn',    cat:'plot',  label:'Aa Sci Brackets',  kw:'scientific typography brackets significance stars latex symbols' },
    { id:'psThemeProBtn',   cat:'plot',  label:'🎨 Themes & Clone', kw:'themes format painter batch clone style' },

    { id:'psSpcProBtn',     cat:'eng',   label:'⚙ SPC & Quality',  kw:'spc quality control charts cp cpk weibull gage r&r capability' },
    { id:'psDoeRsmBtn',     cat:'eng',   label:'🎛 DOE & RSM',      kw:'doe response surface 2k factorial box behnken ccd taguchi desirability' },
    { id:'psReshapeProBtn', cat:'eng',   label:'📑 Pivot / Reshape',kw:'pivot table wide long reshape conditional formatting transpose' },
    { id:'psWfProBtn',      cat:'eng',   label:'🔁 Batch Pipeline', kw:'batch multi curve workflow automation pipeline' },
    { id:'psScriptProBtn',  cat:'eng',   label:'💻 Script & DAG',   kw:'vector macro script console formula dependency dag' },
    { id:'psLabPolishBtn',  cat:'eng',   label:'📏 CODATA & Pub',  kw:'codata constants si units journal submission audit' }
  ];
  const BY_ID = Object.create(null);
  CATALOG.forEach((entry, idx) => { BY_ID[entry.id] = Object.assign({ order: idx }, entry); });

  let activeCat = 'all';
  let syncing = false;

  function applyFilter(){
    const qEl = document.getElementById('psProSearch');
    const q = qEl ? qEl.value.trim().toLowerCase() : '';
    let visTotal = 0;
    document.querySelectorAll('#psProGroupsWrap .ps-pro-grp').forEach(grp => {
      const grpCat = grp.dataset.grp;
      const grid = grp.querySelector('.ps-pro-grid');
      if(!grid) return;
      let grpVis = 0;
      const catMatch = (activeCat === 'all' || activeCat === grpCat);
      grid.querySelectorAll('.ps-pro-tile').forEach(btn => {
        const kw = btn.dataset.kw || (btn.textContent + ' ' + (btn.title||'')).toLowerCase();
        const show = catMatch && (!q || kw.indexOf(q) >= 0);
        btn.hidden = !show;
        if(show) grpVis++;
      });
      grp.hidden = !catMatch || grpVis === 0;
      visTotal += grpVis;
    });
    const emptyEl = document.getElementById('psProEmptyMsg');
    if(emptyEl) emptyEl.style.display = visTotal ? 'none' : 'block';
  }

  function syncSuites(){
    if(syncing) return;
    syncing = true;
    try{
      const statsActRow = document.getElementById('psStatsActionRow');
      const wrap = document.getElementById('psProGroupsWrap');
      if(!wrap) return;

      const adoptBtn = (btn) => {
        if(!btn || btn.id === 'psSaveStatsReportBtn' || btn.id === 'psProJumpBtn') return;
        const spec = BY_ID[btn.id] || { cat: 'eng', label: (btn.textContent || btn.id).replace(/\.\.\.$/, '').trim(), kw: '', order: 999 };
        const grid = document.getElementById('psProGrid_' + spec.cat) || document.getElementById('psProGrid_eng');
        if(!grid) return;
        if(!btn.dataset.psProOrg){
          btn.dataset.psProOrg = '1';
          btn.dataset.psOrigText = btn.textContent || '';
          btn.dataset.kw = (spec.label + ' ' + btn.dataset.psOrigText + ' ' + (btn.title || '') + ' ' + spec.kw).toLowerCase();
          btn.dataset.order = String(spec.order);
          if(spec.label) btn.textContent = spec.label;
          btn.classList.add('ps-pro-tile');
        }
        if(btn.parentElement !== grid) grid.appendChild(btn);
      };

      if(statsActRow){
        Array.from(statsActRow.children).forEach(ch => {
          if(ch && ch.tagName === 'BUTTON') adoptBtn(ch);
        });
      }
      CATALOG.forEach(item => {
        const btn = document.getElementById(item.id);
        if(btn) adoptBtn(btn);
      });

      document.querySelectorAll('#psProGroupsWrap .ps-pro-grid').forEach(grid => {
        const kids = Array.from(grid.children);
        let needsSort = false;
        for(let i = 1; i < kids.length; i++){
          if((+(kids[i].dataset.order || 999)) < (+(kids[i - 1].dataset.order || 999))){ needsSort = true; break; }
        }
        if(needsSort){
          kids.sort((a, b) => (+(a.dataset.order || 999)) - (+(b.dataset.order || 999)));
          kids.forEach(k => grid.appendChild(k));
        }
      });

      const count = document.querySelectorAll('#psProGroupsWrap .ps-pro-tile').length;
      const b1 = document.getElementById('psProCountBadge');
      const b2 = document.getElementById('psProJumpCount');
      if(count > 0){
        if(b1) b1.textContent = String(count);
        if(b2) b2.textContent = String(count);
      }
      applyFilter();
    } finally {
      syncing = false;
    }
  }

  function wireControls(){
    const jump = document.getElementById('psProJumpBtn');
    if(jump && !jump.dataset.wired){
      jump.dataset.wired = '1';
      jump.onclick = () => {
        const sec = document.getElementById('proSuitesPanelSec');
        if(!sec) return;
        const willOpen = sec.classList.contains('collapsed');
        sec.classList.toggle('collapsed', !willOpen);
        const hd = sec.querySelector(':scope > .head');
        if(hd) hd.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
        if(willOpen){
          syncSuites();
          try{ sec.scrollIntoView({ block:'nearest', behavior:'smooth' }); }catch(_){}
          const srch = document.getElementById('psProSearch');
          if(srch) setTimeout(()=>{ try{ srch.focus(); }catch(_){} }, 40);
        }
      };
    }
    const srch = document.getElementById('psProSearch');
    if(srch && !srch.dataset.wired){
      srch.dataset.wired = '1';
      srch.addEventListener('input', applyFilter);
    }
    const cats = document.getElementById('psProCats');
    if(cats && !cats.dataset.wired){
      cats.dataset.wired = '1';
      cats.addEventListener('click', e => {
        const b = e.target.closest('.ps-pro-cat');
        if(!b || !b.dataset.cat) return;
        activeCat = b.dataset.cat;
        cats.querySelectorAll('.ps-pro-cat').forEach(x => x.classList.toggle('active', x === b));
        applyFilter();
      });
    }
    const rp = document.getElementById('rightpane');
    if(rp && typeof MutationObserver === 'function' && !rp.dataset.psProObs){
      rp.dataset.psProObs = '1';
      let timer = null;
      new MutationObserver(() => {
        if(syncing) return;
        clearTimeout(timer);
        timer = setTimeout(syncSuites, 30);
      }).observe(rp, { childList: true, subtree: true });
    }
  }

  function boot(){ wireControls(); syncSuites(); }
  boot();
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  window.addEventListener('load', () => { boot(); setTimeout(syncSuites, 260); setTimeout(syncSuites, 1100); });
  setTimeout(syncSuites, 220);
  window.PS_PRO_SUITES_DOCK = { sync: syncSuites, filter: applyFilter };
})();
