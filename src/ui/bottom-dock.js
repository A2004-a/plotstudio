/* ===== Single-Line Bottom Dock (#oBot + #statusbar merged side-by-side; removes zero items) ===== */
(function(){
  if(window.__psBottom1LineDone) return;
  window.__psBottom1LineDone = true;

  function mergeBottomBars(){
    const sb = document.getElementById('statusbar');
    const bot = document.getElementById('oBot');
    if(!sb) return;

    let dock = document.getElementById('psBottomDock');
    if(!dock){
      dock = document.createElement('div');
      dock.id = 'psBottomDock';
      const parent = sb.parentNode;
      if(parent) parent.insertBefore(dock, sb);
    }

    if(bot && bot.parentNode !== dock){
      dock.prepend(bot);
    }
    if(sb.parentNode !== dock){
      dock.appendChild(sb);
    }
    // Keep #oBot strictly before #statusbar
    if(bot && sb.parentNode === dock && dock.firstElementChild !== bot){
      dock.insertBefore(bot, sb);
    }

    if(!dock.__psWheelHooked){
      dock.__psWheelHooked = true;
      dock.addEventListener('wheel', ev => {
        if((dock.scrollWidth || 0) > (dock.clientWidth || 0) + 2){
          const delta = Math.abs(ev.deltaX) > Math.abs(ev.deltaY) ? ev.deltaX : ev.deltaY;
          if(delta !== 0){
            ev.preventDefault();
            dock.scrollLeft += delta * 0.9;
          }
        }
      }, { passive: false });
    }
  }

  if(document.readyState === 'loading'){
    document.addEventListener('DOMContentLoaded', ()=>{ setTimeout(mergeBottomBars, 0); });
  } else {
    mergeBottomBars();
  }
  window.addEventListener('load', mergeBottomBars);
  setTimeout(mergeBottomBars, 80);
  setTimeout(mergeBottomBars, 280);
  window.psMergeBottomBars = mergeBottomBars;
})();
