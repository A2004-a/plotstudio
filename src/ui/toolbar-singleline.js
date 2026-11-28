/* ===== Priority-Aware Single-Line Publication Toolbar Controller (zero horizontal overflow; live overflow drawer) ===== */
(function(){
  if(window.__psToolbar1LineDone) return;
  window.__psToolbar1LineDone = true;

  // Ordered from first-to-fold (lowest priority / duplicate / already in menus) to last-to-fold
  const FOLD_IDS = [
    'psColourBtn',
    'psPalStrip',
    'psDlBtn',
    'psStatTblBtn',
    'undoHistBtn',
    'psHistBtn',
    'tbImportFolder',
    'btnPtAuto',
    'psPalBtn',
    'zoomBackBtn',
    'tbAddRow',
    'tbAddCol',
    'resetZoomBtn',
    'boxZoomBtn',
    'psFrameCb',
    'logY',
    'showGrid',
    'psAxisMasterQuickBtn',
    'psPlotDetailsQuickBtn',
    'psJournalSelect',
    'paletteSelect'
  ];

  function resolveItemNode(tb, id){
    const el = document.getElementById(id);
    if(!el) return null;
    if(el.closest && el.closest('#toolbar') !== tb) return null;
    if(el.tagName === 'INPUT' && el.type === 'checkbox'){
      const lbl = el.closest('label.mini');
      if(lbl && lbl.parentElement && lbl.parentElement.classList.contains('grp')) return lbl;
    }
    if((id === 'showGrid' || id === 'lineSizeSelect' || id === 'pointSizeSelect') && el.closest('label.mini')){
      const lbl = el.closest('label.mini');
      if(lbl && lbl.parentElement && lbl.parentElement.classList.contains('grp')) return lbl;
    }
    return el;
  }

  function initToolbar1Line(){
    const tb = document.getElementById('toolbar');
    if(!tb) return;

    tb.style.flexWrap = 'nowrap';

    // Remove legacy horizontal scroll arrows if present
    ['psTbNavL', 'psTbNavR'].forEach(id => {
      const old = document.getElementById(id);
      if(old && old.parentNode === tb) old.remove();
    });

    let moreBtn = document.getElementById('psTbMoreBtn');
    if(!moreBtn){
      moreBtn = document.createElement('button');
      moreBtn.type = 'button';
      moreBtn.id = 'psTbMoreBtn';
      moreBtn.className = 'btn ps-tb-more';
      moreBtn.title = 'More toolbar tools';
      moreBtn.setAttribute('aria-expanded', 'false');
      moreBtn.textContent = '⋯ More';
      tb.appendChild(moreBtn);
    }

    let pop = null;
    const swapped = [];
    let relayoutQueued = false;
    let isLayingOut = false;

    function restoreSwapped(){
      while(swapped.length){
        const entry = swapped.pop();
        try{
          if(entry.ph && entry.ph.parentNode){
            entry.node.classList.add('ps-tb-ovf-item');
            entry.ph.parentNode.insertBefore(entry.node, entry.ph);
            entry.ph.remove();
          }
        }catch(_){}
      }
    }

    function closeMore(){
      restoreSwapped();
      if(pop){
        if(pop.parentNode) pop.parentNode.removeChild(pop);
        pop = null;
      }
      moreBtn.classList.remove('on');
      moreBtn.setAttribute('aria-expanded', 'false');
    }

    function openMore(){
      if(pop){ closeMore(); return; }
      const hiddenItems = [...tb.querySelectorAll('.ps-tb-ovf-item')];
      if(!hiddenItems.length) return;
      pop = document.createElement('div');
      pop.id = 'psTbMorePop';
      pop.className = 'ps-tb-more-pop';
      pop.setAttribute('role', 'dialog');
      pop.setAttribute('aria-label', 'Additional toolbar controls');

      hiddenItems.forEach(node => {
        const ph = document.createComment('ps-tb-ph');
        node.parentNode.insertBefore(ph, node);
        node.classList.remove('ps-tb-ovf-item');
        pop.appendChild(node);
        swapped.push({ node, ph });
      });

      document.body.appendChild(pop);
      moreBtn.classList.add('on');
      moreBtn.setAttribute('aria-expanded', 'true');

      const br = moreBtn.getBoundingClientRect();
      const pw = Math.max(220, pop.offsetWidth || 280);
      const left = Math.max(6, Math.min(br.right - pw, window.innerWidth - pw - 6));
      pop.style.left = Math.round(left) + 'px';
      pop.style.top = Math.round(br.bottom + 3) + 'px';
    }

    moreBtn.onclick = e => {
      e.stopPropagation();
      if(pop) closeMore();
      else openMore();
    };

    if(!window.__psTbMoreGlobalHook){
      window.__psTbMoreGlobalHook = true;
      document.addEventListener('mousedown', e => {
        if(pop && !pop.contains(e.target) && e.target !== moreBtn && !moreBtn.contains(e.target)){
          // Wait unless clicking an element inside a nested palette/export popup spawned from it
          if(e.target.closest && e.target.closest('#psPalPop,#psDlPop,#psExpPop,#psSsPop,#ps75Back,#ps80Back,.modal')) return;
          closeMore();
        }
      });
      document.addEventListener('keydown', e => {
        if(e.key === 'Escape' && pop) closeMore();
      });
    }

    function syncEmptyGroups(){
      [...tb.children].forEach(ch => {
        if(!ch.classList || !ch.classList.contains('grp')) return;
        let visCount = 0;
        for(let i = 0; i < ch.children.length; i++){
          const kid = ch.children[i];
          if(kid.classList.contains('ps-tb-ovf-item')) continue;
          const st = getComputedStyle(kid);
          if(st.display !== 'none' && st.visibility !== 'hidden') visCount++;
        }
        ch.classList.toggle('ps-tb-ovf-grp', visCount === 0);
      });
    }

    function layoutToolbar(){
      if(isLayingOut) return;
      isLayingOut = true;
      const wasOpen = !!pop;
      if(wasOpen) closeMore();
      try{
        if(tb.lastElementChild !== moreBtn) tb.appendChild(moreBtn);
        // Reset previous overflow marks
        tb.querySelectorAll('.ps-tb-ovf-item').forEach(el => el.classList.remove('ps-tb-ovf-item'));
        tb.querySelectorAll('.ps-tb-ovf-grp').forEach(el => el.classList.remove('ps-tb-ovf-grp'));
        moreBtn.style.display = 'none';
        moreBtn.textContent = '⋯ More';

        syncEmptyGroups();
        const avail = tb.clientWidth || 0;
        if(avail <= 0) return;

        let hiddenCount = 0;
        if(tb.scrollWidth > avail + 1){
          moreBtn.style.display = 'inline-flex';
          for(let i = 0; i < FOLD_IDS.length; i++){
            if(tb.scrollWidth <= tb.clientWidth + 1) break;
            const target = resolveItemNode(tb, FOLD_IDS[i]);
            if(!target || target.classList.contains('ps-tb-ovf-item')) continue;
            if(getComputedStyle(target).display === 'none') continue;
            target.classList.add('ps-tb-ovf-item');
            hiddenCount++;
            syncEmptyGroups();
          }
          if(hiddenCount > 0){
            moreBtn.textContent = '⋯ +' + hiddenCount;
            moreBtn.title = 'Show ' + hiddenCount + ' additional toolbar controls';
          } else {
            moreBtn.style.display = 'none';
          }
        }
        tb.scrollLeft = 0;
      } finally {
        isLayingOut = false;
      }
    }

    function scheduleLayout(){
      if(relayoutQueued) return;
      relayoutQueued = true;
      requestAnimationFrame(() => {
        relayoutQueued = false;
        layoutToolbar();
      });
    }

    if(!tb.__psResizeHooked){
      tb.__psResizeHooked = true;
      if(typeof window.ResizeObserver === 'function'){
        try{ new ResizeObserver(scheduleLayout).observe(tb); }catch(_){}
      }
      window.addEventListener('resize', scheduleLayout);
    }

    if(typeof window.MutationObserver === 'function' && !tb.__ps1LineObs){
      tb.__ps1LineObs = new MutationObserver(() => {
        if(isLayingOut) return;
        scheduleLayout();
      });
      tb.__ps1LineObs.observe(tb, { childList: true });
    }

    layoutToolbar();
    setTimeout(layoutToolbar, 120);
    setTimeout(layoutToolbar, 450);
    setTimeout(layoutToolbar, 1100);
    window.psUpdateToolbar1Line = layoutToolbar;
  }

  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initToolbar1Line);
  else initToolbar1Line();
  window.psToolbar1LineInit = initToolbar1Line;
})();
