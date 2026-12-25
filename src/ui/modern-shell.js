/* ===== Modern shell: compact single-row header, focused menus, collapsible sidebars. Classic layout stays available. ===== */
(function(){
  const $ = id => document.getElementById(id), root = document.documentElement;
  const store = (k, v) => { try{ if(v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); }catch(_){ return null; } };
  const PRIMARY = /^(File|Edit|View|Worksheet|Graph|Analysis|Statistics|Graph Format|Help)$/, PRIMARY_NARROW = /^(File|Edit|Worksheet|Graph|Analysis)$/;
  const narrow = () => innerWidth < 1180;
  const opened = {nl: false, nr: false};
  const modern = () => root.dataset.ui === 'modern';
  const relayout = () => { try{ PS_MENU_OPT.layoutMenubar(true); }catch(_){} window.dispatchEvent(new Event('resize')); };

  /* menu-optimizer asks which menus belong behind More */
  window.psMenuIsSecondary = el => modern() && !(innerWidth < 1360 ? PRIMARY_NARROW : PRIMARY).test(((el.querySelector && el.querySelector(':scope > .m-btn')) || el).textContent.trim());

  window.psSetUi = m => { root.dataset.ui = m; store('ps_ui', m); sync(); relayout(); try{ setStatus(m === 'modern' ? 'Modern layout on.' : 'Classic layout on. Switch back from the search box (Ctrl+K).'); }catch(_){} };
  window.psTogglePane = side => { const k = side === 'left' ? 'nl' : 'nr', on = !document.body.classList.contains('ps-' + k); document.body.classList.toggle('ps-' + k, on); if(narrow()) opened[k] = !on; else store('ps_' + k, on ? '1' : '0'); sync(); window.dispatchEvent(new Event('resize')); };

  const icon = p => '<svg viewBox="0 0 20 20" aria-hidden="true">' + p + '</svg>';
  function button(id, title, html, fn){ const b = document.createElement('button'); b.type = 'button'; b.id = id; b.className = 'icon ps-shell-btn'; b.title = title; b.setAttribute('aria-label', title); b.innerHTML = html; b.onclick = fn; return b; }
  function build(){
    const tb = $('titlebar'); if(!tb || $('psHubBtn')) return;
    const spacer = tb.querySelector('.spacer'), mac = /Mac/.test(navigator.platform || '');
    const hub = button('psHubBtn', 'Search commands, data, papers and the web', icon('<circle cx="8.5" cy="8.5" r="5"/><path d="M12.5 12.5l4 4"/>') + '<span>Search everything</span><kbd>' + (mac ? '⌘K' : 'Ctrl K') + '</kbd>', () => PSSearchHub.open('all'));
    spacer.after(hub);
    hub.after(button('psPaneL', 'Toggle project sidebar', icon('<rect x="2.5" y="4" width="15" height="12" rx="2.5"/><path d="M7.5 4v12"/>'), () => psTogglePane('left')),
              button('psPaneR', 'Toggle analysis sidebar', icon('<rect x="2.5" y="4" width="15" height="12" rx="2.5"/><path d="M12.5 4v12"/>'), () => psTogglePane('right')));
  }
  function sync(){
    const l = $('psPaneL'), r = $('psPaneR');
    if(l) l.setAttribute('aria-pressed', !document.body.classList.contains('ps-nl'));
    if(r) r.setAttribute('aria-pressed', !document.body.classList.contains('ps-nr'));
  }
  build();
  /* series colours depend on the theme */
  new MutationObserver(() => { try{ if(window.chart && window.plotGraph && !(window.psShouldGuardLivePlot && psShouldGuardLivePlot())) plotGraph(); }catch(_){} }).observe(document.body, {attributes: true, attributeFilter: ['data-theme']});
  /* small windows start with the sidebars folded so the sheet and graph keep their room; opening one there is remembered until the window grows */
  function fold(){
    if(!narrow()) opened.nl = opened.nr = false;
    for(const [k, w] of [['nl', 1050], ['nr', 1180]]) document.body.classList.toggle('ps-' + k, modern() && innerWidth > 860 && innerWidth < w ? !opened[k] : store('ps_' + k) === '1');
    sync();
  }
  fold(); window.addEventListener('resize', fold);
  if(/[?&]psapp=mac/.test(location.search)) root.classList.add('ps-mac');
  sync();
  window.addEventListener('load', () => setTimeout(relayout, 60));
  setTimeout(relayout, 300);
})();
