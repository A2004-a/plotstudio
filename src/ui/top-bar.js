/* ===== Unified Top Bar (#titlebar + #menubar in ONE row; keeps all controls & More▾ responsive fold) ===== */
(function(){
  if(window.__psTop1LineDone) return;
  window.__psTop1LineDone = true;

  function mergeTopBars(){
    const tb = document.getElementById('titlebar');
    const mb = document.getElementById('menubar');
    if(!tb || !mb) return;

    const sub = tb.querySelector('.sub');
    if(sub && !sub.title && sub.textContent) sub.title = sub.textContent.trim();

    const spacer = tb.querySelector('.spacer');
    if(mb.parentNode !== tb){
      if(spacer && spacer.parentNode === tb) tb.insertBefore(mb, spacer);
      else tb.appendChild(mb);
    }

    // Trigger PS_MENU_OPT relayout if mounted so More▾ folds neatly within mb.clientWidth
    try{
      if(window.PS_MENU_OPT && typeof window.PS_MENU_OPT.layoutMenubar === 'function') window.PS_MENU_OPT.layoutMenubar();
      window.dispatchEvent(new Event('resize'));
    }catch(_){}
  }

  if(document.readyState === 'loading'){
    document.addEventListener('DOMContentLoaded', ()=>{ setTimeout(mergeTopBars, 0); });
  } else {
    mergeTopBars();
  }
  window.addEventListener('load', mergeTopBars);
  setTimeout(mergeTopBars, 80);
  setTimeout(mergeTopBars, 280);
  window.psMergeTopBars = mergeTopBars;
})();
