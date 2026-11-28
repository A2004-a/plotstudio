(function(){
  const v=document.getElementById('view-sheet'), wa=document.getElementById('workarea');
  if(!v||!wa) return;
  const t=document.createElement('div'); t.id='wbTitle';
  t.innerHTML='<span class="wbi"></span><span class="wbt">Book1</span><button class="n" title="Minimize">&#8211;</button><button class="m" title="Maximize / Restore">&#9633;</button><button class="x" title="Close (switch to Graph)">&#10005;</button>';
  v.insertBefore(t,v.firstChild);
  t.querySelector('.n').onclick=()=>{v.classList.remove('wb-max');v.classList.toggle('wb-min');};
  t.querySelector('.m').onclick=()=>{v.classList.remove('wb-min');v.classList.toggle('wb-max');};
  t.querySelector('.x').onclick=()=>{const g=document.getElementById('graphViewTab'); if(g) g.click();};
  t.ondblclick=e=>{if(e.target.tagName!=='BUTTON'){v.classList.remove('wb-min');v.classList.toggle('wb-max');}};
  let d=null;
  t.addEventListener('pointerdown',e=>{
    if(e.target.tagName==='BUTTON'||v.classList.contains('wb-max')||innerWidth<=860) return;
    d={x:e.clientX-v.offsetLeft,y:e.clientY-v.offsetTop}; t.setPointerCapture(e.pointerId);
  });
  t.addEventListener('pointermove',e=>{
    if(!d) return;
    v.style.left=Math.max(0,Math.min(wa.clientWidth-80,e.clientX-d.x))+'px';
    v.style.top=Math.max(0,Math.min(wa.clientHeight-30,e.clientY-d.y))+'px';
  });
  t.addEventListener('pointerup',()=>{d=null;});
})();
;
(function(){
  const g=document.getElementById('view-graph'); if(!g) return;
  const t=document.createElement('div'); t.id='gwTitle';
  t.innerHTML='<span class="wbi" style="width:14px;height:14px;border:1px solid #fff;background:linear-gradient(135deg,transparent 45%,#fff 46% 54%,transparent 55%),#d9534f"></span><span class="gwt">Graph1</span><button title="Close (back to Worksheet)">&#10005;</button>';
  g.insertBefore(t,g.firstChild);
  t.querySelector('button').onclick=()=>{const s=document.querySelector('#tabbar .tab[data-view="sheet"]'); if(s) s.click();};
  const gv=document.getElementById('graphViewTab');
  if(gv) new MutationObserver(()=>{const n=gv.textContent.replace(/^\S+\s*/,'').trim(); if(n) t.querySelector('.gwt').textContent=n;}).observe(gv,{childList:true,characterData:true,subtree:true});
})();
;
(function(){
  const mb=document.getElementById('menubar'), body=document.getElementById('body');
  const msg=t=>{const m=document.getElementById('statMsg'); if(m) m.textContent=t;};
  /* extra PlotStudio menus (placeholders until wired up) */
  ['Edit','View','Data','Plot','Column','Restructure','Statistics','Format','Tools','Preferences','Connectivity','Window','Help'].forEach(n=>{
    const b=document.createElement('button'); b.className='m-stub'; b.textContent=n;
    b.onclick=()=>msg(n+' menu: not implemented yet'); mb.appendChild(b);
  });
  const q=document.createElement('input'); q.id='omSearch'; q.type='text'; q.placeholder='Search';
  q.onkeydown=e=>{if(e.key==='Enter'){msg('Search "'+q.value+'": not implemented yet');}};
  mb.appendChild(q);
  /* vertical dock tabs, as on desktop */
  const left=document.getElementById('leftpane'), right=document.getElementById('rightpane');
  const mobile=()=>innerWidth<=860;
  function toggle(pane,btn,other){
    if(mobile()){
      const open=pane.classList.toggle('drawer-open');
      if(other) other.classList.remove('drawer-open');
      const bd=document.getElementById('mobileBackdrop'); if(bd) bd.classList.toggle('show',open);
    } else { pane.style.display=pane.style.display==='none'?'':'none'; }
    btn.classList.toggle('on');
  }
  function strip(id,items){
    const d=document.createElement('div'); d.className='oside'; d.id=id;
    items.forEach(([t,fn])=>{const b=document.createElement('button'); b.textContent=t; b.onclick=()=>fn(b); d.appendChild(b);});
    return d;
  }
  const L=strip('osideL',[['Project Explorer',b=>toggle(left,b,right)],['Messages Log',()=>msg('Messages Log: no messages')],['Smart Hint Log',()=>msg('Smart Hint Log: empty')]]);
  const R=strip('osideR',[['Apps',()=>{const a=document.querySelector('#menubar [data-menu="apps"] .m-btn'); if(a) a.click(); else msg('Apps');}],['Object Manager',b=>toggle(right,b,left)]]);
  /* old duplicate side strips removed in v20 */
  /* status bar extras */
  const sb=document.getElementById('statusbar');
  if(sb){
    const rf=document.createElement('span'); rf.className='o-extra o-link'; rf.textContent='<< Recent Files (Ctrl+F1)';
    rf.onclick=()=>{const b=document.getElementById('mLoadProject'); if(b) b.click();};
    const au=document.createElement('span'); au.className='o-extra'; au.textContent='AU : ON';
    sb.insertBefore(rf,sb.firstChild); sb.appendChild(au);
  }
})();
;
/* mouse-wheel scrolls the single icon line sideways when it is wider than the window */
document.addEventListener('wheel',function(e){
  var w=e.target&&e.target.closest?e.target.closest('#oIcons'):null;
  if(!w||w.scrollWidth<=w.clientWidth) return;
  if(Math.abs(e.deltaY)>Math.abs(e.deltaX)){ w.scrollLeft+=e.deltaY; e.preventDefault(); }
},{passive:false});
