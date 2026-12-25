(function psUiPolishSync(){
  function applyPolish(){
    const tb = document.getElementById('titlebar');
    const mb = document.getElementById('menubar');
    if(tb){
      const oldAuto = document.getElementById('themeAutoBtn');
      if(oldAuto) oldAuto.remove();
      const inst = document.getElementById('psInstBtn');
      if(inst){
        inst.classList.remove('on');
        inst.hidden = true;
        inst.style.setProperty('display', 'none', 'important');
      }
      const hb = document.getElementById('helpBtn');
      if(hb){
        hb.textContent = '?';
        hb.title = 'Shortcuts & Help';
        hb.setAttribute('aria-label', 'Shortcuts & Help');
      }
      const ab = document.getElementById('aboutBtn');
      if(ab){
        ab.textContent = 'ℹ';
        ab.title = 'Scope & Limits';
        ab.setAttribute('aria-label', 'Scope & Limits');
      }
    }
    if(window.PSX && PSX.theme && typeof PSX.theme.get === 'function'){
      const db = document.getElementById('darkBtn');
      if(db){
        const m = PSX.theme.get();
        db.textContent = m === 'auto' ? '◐' : (m === 'light' ? '☀' : '🌙');
      }
    }
    if(mb && (window.innerWidth || 1280) > 720 && document.documentElement.dataset.ui !== 'modern'){
      mb.querySelectorAll('.ps-menu-ovf').forEach(el=>el.classList.remove('ps-menu-ovf'));
      const um = document.getElementById('psUniMoreBtn');
      if(um) um.style.display = 'none';
      const srch = document.getElementById('omSearch');
      if(srch && srch.parentNode === mb && mb.lastElementChild !== srch) mb.appendChild(srch);
    }
  }
  applyPolish();
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', applyPolish);
  window.addEventListener('load', applyPolish);
  setTimeout(applyPolish, 120);
  setTimeout(applyPolish, 500);
})();
