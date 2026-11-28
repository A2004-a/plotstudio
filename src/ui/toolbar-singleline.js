/* ===== Single-Line Publication Toolbar Controller (mouse wheel pan + overflow edge chevrons; removes zero controls) ===== */
(function(){
  if(window.__psToolbar1LineDone) return;
  window.__psToolbar1LineDone = true;

  function initToolbar1Line(){
    const tb = document.getElementById('toolbar');
    if(!tb) return;

    // Ensure zero controls wrapped into multiple columns/lines
    tb.style.flexWrap = 'nowrap';

    let navL = document.getElementById('psTbNavL');
    let navR = document.getElementById('psTbNavR');
    if(!navL){
      navL = document.createElement('button');
      navL.type = 'button';
      navL.id = 'psTbNavL';
      navL.className = 'ps-tb-nav';
      navL.title = 'Scroll toolbar left';
      navL.textContent = '\u2039';
      tb.prepend(navL);
    }
    if(!navR){
      navR = document.createElement('button');
      navR.type = 'button';
      navR.id = 'psTbNavR';
      navR.className = 'ps-tb-nav';
      navR.title = 'Scroll toolbar right';
      navR.textContent = '\u203A';
      tb.appendChild(navR);
    }

    const updateNav = () => {
      try{
        const maxScroll = Math.max(0, (tb.scrollWidth || 0) - (tb.clientWidth || 0));
        const sl = tb.scrollLeft || 0;
        navL.classList.toggle('show', sl > 2);
        navR.classList.toggle('show', maxScroll - sl > 2);
      }catch(_){}
    };

    navL.onclick = () => {
      try{ tb.scrollBy({ left: -240, behavior: 'smooth' }); }catch(_){ tb.scrollLeft = Math.max(0, tb.scrollLeft - 240); }
      setTimeout(updateNav, 180);
    };
    navR.onclick = () => {
      try{ tb.scrollBy({ left: 240, behavior: 'smooth' }); }catch(_){ tb.scrollLeft += 240; }
      setTimeout(updateNav, 180);
    };

    if(!tb.__psWheelHooked){
      tb.__psWheelHooked = true;
      tb.addEventListener('wheel', ev => {
        if((tb.scrollWidth || 0) > (tb.clientWidth || 0) + 2){
          const delta = Math.abs(ev.deltaX) > Math.abs(ev.deltaY) ? ev.deltaX : ev.deltaY;
          if(delta !== 0){
            ev.preventDefault();
            tb.scrollLeft += delta * 0.9;
            updateNav();
          }
        }
      }, { passive: false });
      tb.addEventListener('scroll', updateNav, { passive: true });
      window.addEventListener('resize', updateNav);
    }

    // Keep navR anchored at end if late scripts append controls to #toolbar
    if(typeof window.MutationObserver === 'function' && !tb.__ps1LineObs){
      let obsGuard = false;
      tb.__ps1LineObs = new MutationObserver(() => {
        if(obsGuard) return;
        obsGuard = true;
        try{
          if(navR.parentNode === tb && tb.lastElementChild !== navR) tb.appendChild(navR);
          if(navL.parentNode === tb && tb.firstElementChild !== navL) tb.prepend(navL);
          updateNav();
        }finally{ obsGuard = false; }
      });
      tb.__ps1LineObs.observe(tb, { childList: true });
    }

    setTimeout(updateNav, 80);
    setTimeout(updateNav, 350);
    window.psUpdateToolbar1Line = updateNav;
  }

  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initToolbar1Line);
  else initToolbar1Line();
  window.psToolbar1LineInit = initToolbar1Line;
})();
