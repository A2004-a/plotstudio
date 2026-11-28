/* ===== Upgrade step 1/20 ===== */
(function(){try{
/* Accessibility foundation: landmarks, menubar semantics, live aria-expanded, arrow-key menu navigation, global focus ring */
var st=document.createElement('style');st.textContent=
':focus-visible{outline:2px solid #2f7fd8!important;outline-offset:1px;border-radius:2px}'+
'#menubar .m-btn:focus-visible{outline-offset:-2px;background:rgba(47,127,216,.14)}'+
'.m-drop button:focus-visible{background:rgba(47,127,216,.16);outline-offset:-2px}'+
'@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important;scroll-behavior:auto!important}}';
document.head.appendChild(st);
var bar=document.getElementById('menubar');
var wa=document.getElementById('workarea');
if(wa&&!wa.getAttribute('role')){wa.setAttribute('role','main');wa.setAttribute('aria-label','Workspace: worksheet, graph and analysis panels');}
if(bar){
  bar.setAttribute('role','menubar');bar.setAttribute('aria-label','Main menu');
  var items=function(){return [].slice.call(bar.querySelectorAll(':scope > .m-item'))};
  var label=function(it){return it.querySelector('.m-btn')};
  function decorate(it){
    var b=label(it),d=it.querySelector('.m-drop');if(!b||!d||it.__a11y)return;it.__a11y=1;
    b.setAttribute('role','menuitem');b.setAttribute('aria-haspopup','menu');
    d.setAttribute('role','menu');d.setAttribute('aria-label',b.textContent.trim());
    [].forEach.call(d.querySelectorAll(':scope button'),function(x){x.setAttribute('role','menuitem')});
    [].forEach.call(d.querySelectorAll('hr'),function(x){x.setAttribute('role','separator')});
    var sync=function(){b.setAttribute('aria-expanded',it.classList.contains('open')?'true':'false')};sync();
    new MutationObserver(sync).observe(it,{attributes:true,attributeFilter:['class']});
  }
  items().forEach(decorate);
  function closeAll(){items().forEach(function(i){i.classList.remove('open')})}
  function openMenu(it,focusFirst){closeAll();it.classList.add('open');if(focusFirst){var f=it.querySelector('.m-drop button');f&&f.focus()}}
  bar.addEventListener('keydown',function(e){
    var t=e.target,it=t.closest('.m-item');if(!it)return;var list=items(),i=list.indexOf(it),inDrop=!!t.closest('.m-drop');
    var k=e.key;
    if(k==='ArrowRight'||k==='ArrowLeft'){
      var n=list[(i+(k==='ArrowRight'?1:list.length-1))%list.length];e.preventDefault();
      if(inDrop||it.classList.contains('open')){openMenu(n,inDrop)}label(n).focus();
    }else if(k==='ArrowDown'||k==='ArrowUp'){
      e.preventDefault();
      if(!inDrop){if(k==='ArrowDown')openMenu(it,true);else{openMenu(it,false);var bs=it.querySelectorAll('.m-drop button');bs.length&&bs[bs.length-1].focus()}}
      else{var bs2=[].slice.call(it.querySelectorAll('.m-drop button')).filter(function(x){return x.offsetParent!==null});var j=bs2.indexOf(t);var nj=(j+(k==='ArrowDown'?1:bs2.length-1))%bs2.length;bs2[nj]&&bs2[nj].focus()}
    }else if(k==='Escape'){if(it.classList.contains('open')){closeAll();label(it).focus();e.preventDefault()}}
    else if(k==='Home'&&inDrop){e.preventDefault();var f2=it.querySelector('.m-drop button');f2&&f2.focus()}
    else if(k==='End'&&inDrop){e.preventDefault();var a=it.querySelectorAll('.m-drop button');a.length&&a[a.length-1].focus()}
  });
  new MutationObserver(function(){items().forEach(decorate)}).observe(bar,{childList:true});
}
/* announce graph/sheet switches to screen readers via the existing live status */
window.PSX=window.PSX||{};PSX.a11yStep1=true;

}catch(e){console.error("upgrade step 1 failed",e)}})();
;
/* Unified 3-state Theme Switch on #darkBtn: Auto (◐) -> Light (☀) -> Dark (🌙) -> Auto */
(function(){
  var KEY='ps_theme_pref', mem=null;
  function getPref(){
    try{ var v=localStorage.getItem(KEY); return (v==='light'||v==='dark')?v:'auto'; }
    catch(e){ return (mem==='light'||mem==='dark')?mem:'auto'; }
  }
  function setPref(v){
    mem=(v==='light'||v==='dark')?v:null;
    try{ mem?localStorage.setItem(KEY,mem):localStorage.removeItem(KEY); }catch(e){}
  }
  var mq=window.matchMedia?matchMedia('(prefers-color-scheme: dark)'):null;
  function sysDark(){ return !!(mq&&mq.matches); }
  function redrawPlots(){
    try{
      if(typeof chart!=='undefined'&&chart){
        var customPlugins=['psRadial','psBoxProDraw','psHistProDraw','psDotProDraw','psMarginal','psFitBands','psOhlc','psStars'];
        var plugs=(chart.config&&chart.config.plugins)||[];
        var isOverlay=plugs.some(function(p){ return p&&customPlugins.indexOf(p.id)>=0; });
        if(isOverlay){
          var inkDim=(getComputedStyle(document.body).getPropertyValue('--ink-dim')||'#555').trim();
          var inkCol=(getComputedStyle(document.body).getPropertyValue('--ink')||'#222').trim();
          Object.values((chart.options&&chart.options.scales)||{}).forEach(function(sc){
            if(sc&&sc.ticks) sc.ticks.color=inkDim;
            if(sc&&sc.title) sc.title.color=inkCol;
          });
          chart.update('none');
        } else if(typeof plotGraph==='function'){
          plotGraph();
        }
      }
    }catch(e){}
    try{ if(typeof mini3d!=='undefined'&&mini3d&&mini3d.scene) mini3d.render(); }catch(e){}
    try{
      var mc=document.getElementById('mainChart');
      if(mc){
        if(mc._isContour&&typeof renderContour==='function') renderContour();
        else if(mc._isHeat&&window._psHeatmap) window._psHeatmap.render();
        else if(mc._isViolin&&window._psViolin) window._psViolin.render();
        else if(mc._isWater&&window._psWaterfall) window._psWaterfall.render();
        else if(mc._isPanels&&window._psPanels) window._psPanels.render();
        else if(mc._isPareto&&window._psPareto) window._psPareto.render();
        else if(mc._isSvgDock&&window.PSK&&window.PSK.redrawDock) window.PSK.redrawDock(mc);
        else if(mc._psk&&window._psExtra&&window._psExtra[mc._psk]) window._psExtra[mc._psk]();
      }
    }catch(e){}
  }
  function applyMode(mode, doRedraw){
    var pref=(mode==='light'||mode==='dark')?mode:'auto';
    var eff=(pref==='auto')?(sysDark()?'dark':'light'):pref;
    document.body.setAttribute('data-theme', eff);
    var oldAuto=document.getElementById('themeAutoBtn'); if(oldAuto) oldAuto.remove();
    var btn=document.getElementById('darkBtn');
    if(btn){
      var icon = pref==='auto' ? '◐' : (pref==='light' ? '☀' : '🌙');
      var nextLabel = pref==='auto' ? 'Light' : (pref==='light' ? 'Dark' : 'Auto (system)');
      var desc = pref==='auto'
        ? ('Theme: Auto (following system: '+eff+'). Click for '+nextLabel)
        : ('Theme: '+(pref==='dark'?'Dark':'Light')+' mode. Click for '+nextLabel);
      btn.textContent = icon;
      btn.title = desc;
      btn.setAttribute('aria-label', desc);
      btn.setAttribute('data-theme-mode', pref);
    }
    if(doRedraw) redrawPlots();
  }
  function cycle(){
    var cur=getPref();
    var next = cur==='auto' ? 'light' : (cur==='light' ? 'dark' : 'auto');
    setPref(next==='auto'?null:next);
    applyMode(next, true);
    return next;
  }
  var btn=document.getElementById('darkBtn');
  if(btn) btn.onclick=function(){ cycle(); };
  if(mq){
    var onSys=function(){ if(getPref()==='auto') applyMode('auto', true); };
    if(mq.addEventListener) mq.addEventListener('change', onSys);
    else if(mq.addListener) mq.addListener(onSys);
  }
  applyMode(getPref(), false);
  window.PSX=window.PSX||{};
  window.PSX.theme={
    get:function(){ return getPref(); },
    set:function(v){ var m=(v==='light'||v==='dark')?v:'auto'; setPref(m==='auto'?null:m); applyMode(m, true); },
    cycle:cycle,
    isDark:function(){ return document.body.getAttribute('data-theme')==='dark'; },
    setAuto:function(){ setPref(null); applyMode('auto', true); }
  };
})();
;
/* ===== Upgrade step 3/20 ===== */
(function(){try{
/* Duplicate graph: deep-copies the active graph's settings into a new graph (button, Ctrl+Shift+D, undo-able) */
function uniqueName(base){var n=base,i=2;while(graphs.some(function(g){return g.name===n})){n=base+' '+(i++)}return n}
function dupGraph(){
  try{syncActiveGraphFromUI()}catch(e){}
  var src=graphs[activeGraphIdx];if(!src)return null;
  snapshotState();
  var copy=JSON.parse(JSON.stringify(src));
  var oldName=src.name;copy.name=uniqueName(oldName+' copy');
  if(typeof copy.title==='string'&&copy.title.indexOf(oldName)===0)copy.title=copy.name+copy.title.slice(oldName.length);
  var at=activeGraphIdx+1;graphs.splice(at,0,copy);
  loadGraph(at);switchView('graph');
  setStatus('Duplicated graph “'+oldName+'” → “'+copy.name+'”');
  return copy;
}
var add=document.getElementById('addGraphBtn');
if(add){
  var b=document.createElement('button');b.className=add.className;b.id='dupGraphBtn';b.type='button';
  b.title='Duplicate the active graph (Ctrl+Shift+D)';b.setAttribute('aria-label','Duplicate graph');b.style.cssText=add.style.cssText+';margin-left:3px';
  b.textContent='⧉';b.addEventListener('click',dupGraph);add.parentNode.insertBefore(b,add.nextSibling);
}
document.addEventListener('keydown',function(e){
  if((e.ctrlKey||e.metaKey)&&e.shiftKey&&(e.key==='D'||e.key==='d')){var t=e.target;if(t&&/INPUT|TEXTAREA|SELECT/.test(t.tagName)&&!t.closest('#sheet'))return;e.preventDefault();dupGraph()}
});
window.PSX=window.PSX||{};PSX.dupGraph=dupGraph;

}catch(e){console.error("upgrade step 3 failed",e)}})();
;
/* ===== Upgrade step 4/20 ===== */
(function(){try{
/* Project Search (Ctrl+Shift+F): worksheet cells, column names, graph names/titles, folder notes → click to jump */
var css=document.createElement('style');css.textContent=
'#psqOv{position:fixed;inset:0;z-index:99990;background:rgba(10,16,24,.45);display:none;align-items:flex-start;justify-content:center;padding-top:9vh}#psqOv.show{display:flex}'+
'.psq-box{width:min(640px,94vw);max-height:76vh;display:flex;flex-direction:column;background:#fff;color:#1c2733;border:1px solid #9fb0c4;border-radius:8px;box-shadow:0 14px 40px rgba(0,0,0,.35);font:13px system-ui,sans-serif}'+
'body[data-theme=dark] .psq-box{background:#242a32;color:#e1e7ee;border-color:#46556a}'+
'.psq-box input{margin:10px;padding:9px 11px;font-size:15px;border:1px solid #9fb0c4;border-radius:6px;background:inherit;color:inherit}'+
'.psq-meta{padding:0 12px 6px;opacity:.7;font-size:12px}.psq-list{overflow:auto;padding:0 6px 8px}'+
'.psq-grp{padding:8px 8px 3px;font-weight:600;opacity:.75}.psq-it{display:flex;gap:8px;padding:6px 8px;border-radius:5px;cursor:pointer;align-items:baseline}'+
'.psq-it:hover,.psq-it.sel{background:rgba(47,127,216,.18)}.psq-it .w{opacity:.65;white-space:nowrap;font-size:12px}.psq-it .t{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.psq-it mark{background:#ffe27a;color:#111;border-radius:2px}';
document.head.appendChild(css);
var ov=document.createElement('div');ov.id='psqOv';ov.setAttribute('role','dialog');ov.setAttribute('aria-modal','true');ov.setAttribute('aria-label','Search project');
ov.innerHTML='<div class="psq-box"><input id="psqIn" type="search" placeholder="Search cells, column names, graphs, notes…" aria-label="Search the whole project" autocomplete="off"><div class="psq-meta" id="psqMeta" aria-live="polite">Type to search every worksheet and graph.</div><div class="psq-list" id="psqList" role="listbox"></div></div>';
document.body.appendChild(ov);
var inp=ov.querySelector('#psqIn'),list=ov.querySelector('#psqList'),meta=ov.querySelector('#psqMeta'),res=[],selI=0,tm=0;
var esc=function(s){return psEsc(String(s))};
function hl(text,q){var s=String(text),i=s.toLowerCase().indexOf(q);if(i<0)return esc(s.slice(0,90));var a=Math.max(0,i-25);return (a?'…':'')+esc(s.slice(a,i))+'<mark>'+esc(s.slice(i,i+q.length))+'</mark>'+esc(s.slice(i+q.length,i+q.length+60))}
function search(q){
  q=q.trim().toLowerCase();var out=[],LIM=200,cells=0,t0=performance.now();
  if(!q)return {out:out,cells:0};
  try{syncActiveSheetFromState();syncActiveGraphFromUI()}catch(e){}
  graphs.forEach(function(g,gi){var hit=[g.name,g.title,g.xAxisLabel,g.yAxisLabel].filter(Boolean).find(function(x){return String(x).toLowerCase().indexOf(q)>=0});if(hit)out.push({k:'Graphs',where:'graph',text:hit,gi:gi,label:g.name})});
  sheets.forEach(function(sh,si){
    (sh.columns||[]).forEach(function(c,ci){
      var nm=[c.name,c.longName,c.units,c.comments].filter(Boolean).join(' · ');
      if(nm.toLowerCase().indexOf(q)>=0)out.push({k:'Columns',where:sh.name+' › col '+c.name,text:nm,si:si,ci:ci,ri:-1});
    });
  });
  var notes=document.getElementById('folderNotes');if(notes&&notes.value&&notes.value.toLowerCase().indexOf(q)>=0)out.push({k:'Notes',where:'folder notes',text:notes.value,note:1});
  var nCell=0;
  outer:for(var si=0;si<sheets.length;si++){var sh=sheets[si];var cols=sh.columns||[];
    for(var ci=0;ci<cols.length;ci++){var vals=cols[ci].values||[];
      for(var ri=0;ri<vals.length;ri++){cells++;var v=vals[ri];if(v!==''&&v!=null&&String(v).toLowerCase().indexOf(q)>=0){out.push({k:'Cells',where:sh.name+' › '+cols[ci].name+(ri+1),text:v,si:si,ci:ci,ri:ri});if(++nCell>=LIM)break outer}}
      if(performance.now()-t0>1500)break outer;}}
  return {out:out,cells:cells};
}
function render(){
  var q=inp.value.trim().toLowerCase();var r=search(inp.value);res=r.out;selI=0;
  if(!q){list.innerHTML='';meta.textContent='Type to search every worksheet and graph.';return}
  meta.textContent=res.length?res.length+(res.length>=200?'+':'')+' matches · ↑↓ to move, Enter to open, Esc to close':'No matches for “'+inp.value.trim()+'”.';
  var html='',last='';res.forEach(function(x,i){if(x.k!==last){html+='<div class="psq-grp">'+x.k+'</div>';last=x.k}
    html+='<div class="psq-it'+(i===0?' sel':'')+'" role="option" data-i="'+i+'"><span class="t">'+hl(x.text,q)+'</span><span class="w">'+esc(x.where)+'</span></div>'});
  list.innerHTML=html;
}
function go(i){
  var x=res[i];if(!x)return;close();
  if(x.where==='graph'){loadGraph(x.gi);switchView('graph');return}
  if(x.note){var n=document.getElementById('folderNotes');n&&n.focus();return}
  if(x.si!==activeSheetIdx)loadSheet(x.si);
  switchView('sheet');
  setTimeout(function(){
    var wrap=document.getElementById('sheetWrap');
    if(x.ri>=0){var el=document.getElementById('cell_'+x.ri+'_'+x.ci);
      if(!el&&wrap){wrap.scrollTop=Math.max(0,x.ri*sheetRowHeight-120);setTimeout(function(){var e2=document.getElementById('cell_'+x.ri+'_'+x.ci);e2&&(e2.scrollIntoView({block:'center'}),e2.focus(),e2.select&&e2.select())},120)}
      else if(el){el.scrollIntoView({block:'center'});el.focus();el.select&&el.select()}
    }
    setStatus('Jumped to '+x.where);
  },60);
}
function open(){ov.classList.add('show');inp.focus();inp.select();if(inp.value)render()}
function close(){ov.classList.remove('show')}
inp.addEventListener('input',function(){clearTimeout(tm);tm=setTimeout(render,140)});
inp.addEventListener('keydown',function(e){
  if(e.key==='Escape'){close();return}
  if(e.key==='Enter'){e.preventDefault();clearTimeout(tm);if(!res.length)render();go(selI);return}
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();var n=res.length;if(!n)return;selI=(selI+(e.key==='ArrowDown'?1:n-1))%n;
    [].forEach.call(list.querySelectorAll('.psq-it'),function(el){el.classList.toggle('sel',+el.dataset.i===selI)});var s=list.querySelector('.psq-it.sel');s&&s.scrollIntoView({block:'nearest'})}
});
list.addEventListener('click',function(e){var it=e.target.closest('.psq-it');if(it)go(+it.dataset.i)});
ov.addEventListener('mousedown',function(e){if(e.target===ov)close()});
document.addEventListener('keydown',function(e){if((e.ctrlKey||e.metaKey)&&e.shiftKey&&(e.key==='F'||e.key==='f')){e.preventDefault();open()}});
var ed=document.querySelector('#menubar .m-item[data-menu="edit"] .m-drop');
if(ed){var b=document.createElement('button');b.id='mSearchProject';b.setAttribute('role','menuitem');b.textContent='🔎 Search Project…  Ctrl+Shift+F';b.addEventListener('click',open);ed.insertBefore(b,ed.firstChild)}
window.PSX=window.PSX||{};PSX.projectSearch={open:open,close:close,run:search};

}catch(e){console.error("upgrade step 4 failed",e)}})();
;
/* ===== Upgrade step 5/20 ===== */
(function(){try{
/* Undo History panel: see recent states with a plain-language summary of what changed; click to jump back/forward */
var css=document.createElement('style');css.textContent=
'#psuPanel{position:fixed;top:92px;left:130px;z-index:99980;width:340px;max-height:70vh;display:none;flex-direction:column;background:#fff;color:#1c2733;border:1px solid #9fb0c4;border-radius:8px;box-shadow:0 10px 30px rgba(0,0,0,.3);font:13px system-ui,sans-serif}#psuPanel.show{display:flex}'+
'body[data-theme=dark] #psuPanel{background:#242a32;color:#e1e7ee;border-color:#46556a}'+
'#psuPanel h4{margin:0;padding:9px 12px;font-size:13px;border-bottom:1px solid rgba(128,140,155,.35);display:flex;justify-content:space-between}#psuPanel h4 button{border:0;background:none;color:inherit;cursor:pointer;font-size:15px}'+
'#psuList{overflow:auto;padding:4px}.psu-it{padding:6px 9px;border-radius:5px;cursor:pointer;display:flex;gap:8px}.psu-it:hover{background:rgba(47,127,216,.18)}'+
'.psu-it .n{opacity:.55;min-width:34px}.psu-it.cur{background:rgba(47,127,216,.28);font-weight:600;cursor:default}.psu-it.redo{opacity:.55;font-style:italic}';
document.head.appendChild(css);
var pan=document.createElement('div');pan.id='psuPanel';pan.setAttribute('role','dialog');pan.setAttribute('aria-label','Undo history');
pan.innerHTML='<h4><span>Undo history</span><button id="psuClose" aria-label="Close" type="button">✕</button></h4><div id="psuList" role="list"></div>';
document.body.appendChild(pan);
var listEl=pan.querySelector('#psuList');
function parse(x){try{return typeof x==='string'?JSON.parse(x):x}catch(e){return null}}
function diff(a,b){ /* what changed going from state a → state b */
  if(!a||!b)return 'Change';var parts=[];
  var sa=a.sheets||[],sb=b.sheets||[];
  if(sb.length>sa.length)parts.push('Added worksheet');else if(sb.length<sa.length)parts.push('Removed worksheet');
  var n=Math.min(sa.length,sb.length),edits=0,cols=0,rows=0,names=0,ex='';
  for(var i=0;i<n;i++){var ca=sa[i].columns||[],cb=sb[i].columns||[];
    if(cb.length!==ca.length)cols+=cb.length-ca.length;
    if((sb[i].numRows||0)!==(sa[i].numRows||0))rows+=(sb[i].numRows||0)-(sa[i].numRows||0);
    var m=Math.min(ca.length,cb.length);
    for(var c=0;c<m;c++){
      if(ca[c].name!==cb[c].name||ca[c].longName!==cb[c].longName)names++;
      var va=ca[c].values||[],vb=cb[c].values||[],L=Math.min(va.length,vb.length);
      if(L>200000)continue;
      for(var r=0;r<L;r++)if(va[r]!==vb[r]){edits++;if(edits===1)ex=(cb[c].name||'')+(r+1)}
    }}
  if(cols>0)parts.push('Added '+cols+' column'+(cols>1?'s':''));else if(cols<0)parts.push('Removed '+(-cols)+' column'+(cols<-1?'s':''));
  if(rows>0)parts.push('Added '+rows+' row'+(rows>1?'s':''));else if(rows<0)parts.push('Removed '+(-rows)+' row'+(rows<-1?'s':''));
  if(names)parts.push('Renamed '+names+' column'+(names>1?'s':''));
  if(edits)parts.push(edits===1?'Edited cell '+ex:'Edited '+edits+' cells');
  var ga=a.graphs||[],gb=b.graphs||[];
  if(gb.length>ga.length)parts.push('Added graph');else if(gb.length<ga.length)parts.push('Removed graph');
  else{var gch=0;for(var g=0;g<gb.length;g++)if(JSON.stringify(ga[g])!==JSON.stringify(gb[g]))gch++;if(gch)parts.push('Changed graph settings')}
  return parts.length?parts.join(' · '):'Change';
}
function cur(){try{return {sheets:sheets,graphs:graphs}}catch(e){return null}}
function render(){
  var U=window.__psUndo;if(!U){listEl.textContent='History unavailable.';return}
  var un=U.undo,re=U.redo,html='';
  var states=un.slice(-30).map(parse);  /* oldest→newest of the last 30 snapshots */
  var nowS=cur();var rows=[];
  /* redo entries (future), newest redo at the top */
  for(var i=0;i<re.length;i++){var st=parse(re[i]);}
  html+=re.slice().reverse().map(function(x,k){return '<div class="psu-it redo" data-d="'+(re.length-k)+'" data-t="redo"><span class="n">↷ '+(re.length-k)+'</span><span>Redo state</span></div>'}).join('');
  html+='<div class="psu-it cur"><span class="n">now</span><span>Current state</span></div>';
  for(var j=states.length-1;j>=0;j--){
    var next=j===states.length-1?nowS:states[j+1];
    var steps=states.length-j;
    html+='<div class="psu-it" data-d="'+steps+'" data-t="undo"><span class="n">−'+steps+'</span><span>'+psEsc(diff(states[j],next))+'</span></div>';
  }
  if(!states.length)html+='<div style="padding:10px;opacity:.65">No earlier states yet — edit something and it will appear here.</div>';
  listEl.innerHTML=html;
}
function open(){render();pan.classList.add('show')}
function close(){pan.classList.remove('show')}
function jump(t,d){var id=t==='undo'?'tbUndo':'tbRedo';var b=document.getElementById(id);for(var i=0;i<d;i++){if(b.disabled)break;b.click()}setTimeout(render,80);setStatus((t==='undo'?'Went back ':'Went forward ')+d+' step'+(d>1?'s':''))}
listEl.addEventListener('click',function(e){var it=e.target.closest('.psu-it');if(!it||!it.dataset.d)return;jump(it.dataset.t,+it.dataset.d)});
pan.querySelector('#psuClose').addEventListener('click',close);
document.addEventListener('keydown',function(e){if(e.key==='Escape'&&pan.classList.contains('show'))close();if((e.ctrlKey||e.metaKey)&&e.altKey&&(e.key==='z'||e.key==='Z')){e.preventDefault();pan.classList.contains('show')?close():open()}});
var tu=document.getElementById('tbUndo');
if(tu){var hb=document.createElement('button');hb.className=tu.className;hb.id='undoHistBtn';hb.type='button';hb.textContent='☰';hb.title='Undo history (Ctrl+Alt+Z)';hb.setAttribute('aria-label','Undo history');hb.addEventListener('click',function(){pan.classList.contains('show')?close():open()});tu.parentNode.insertBefore(hb,tu.parentNode.querySelector('#tbRedo')?tu.parentNode.querySelector('#tbRedo').nextSibling:tu.nextSibling)}
window.PSX=window.PSX||{};PSX.undoHistory={open:open,close:close,render:render};

}catch(e){console.error("upgrade step 5 failed",e)}})();
;
/* ===== Upgrade step 6/20 ===== */
(function(){try{
/* Worksheet sparklines: live header mini-plot under every numeric column (default ON, remembered) */
var KEY='ps_spark',on=true;try{var sv=localStorage.getItem(KEY);if(sv==='0')on=false;}catch(e){}
var css=document.createElement('style');css.textContent='.psx-spark{display:block;width:100%;height:20px;margin-top:2px;background:rgba(128,150,180,0.06);border-top:1px solid rgba(128,150,180,0.22);border-radius:1px;}body:not(.ps-spark-on) .psx-spark{display:none}';
document.head.appendChild(css);
function drawOne(cv,vals,col){
  var w=cv.width=Math.max(48,cv.clientWidth||96),h=cv.height=20,g=cv.getContext('2d');g.clearRect(0,0,w,h);
  var a=vals.filter(isFinite);
  if(a.length<2){ cv.title=col?(col.longName||col.name)+' (need ≥2 numeric rows for sparkline)':''; return; }
  var N=Math.min(w,a.length),pts=[],mnAll=Infinity,mxAll=-Infinity,sumAll=0;
  for(var idx=0;idx<a.length;idx++){ var v=a[idx]; if(v<mnAll)mnAll=v; if(v>mxAll)mxAll=v; sumAll+=v; }
  for(var i=0;i<N;i++){var s=Math.floor(i*a.length/N),e=Math.max(s+1,Math.floor((i+1)*a.length/N)),mn=Infinity,mx=-Infinity;for(var k=s;k<e;k++){if(a[k]<mn)mn=a[k];if(a[k]>mx)mx=a[k]}pts.push([mn,mx])}
  var lo=mnAll,hi=mxAll,sp=hi-lo||1,dark=document.body.getAttribute('data-theme')==='dark';
  var fg=dark?'#7db7ff':'#1f5fae';
  // Subtle baseline gradient area fill
  g.fillStyle=dark?'rgba(125,183,255,0.16)':'rgba(31,95,174,0.12)';
  g.beginPath(); g.moveTo(2,h-1);
  pts.forEach(function(p,i){var x=2+i*(w-4)/Math.max(1,N-1),y1=h-2-(p[0]-lo)/sp*(h-4);g.lineTo(x,y1);});
  g.lineTo(w-2,h-1); g.closePath(); g.fill();
  g.strokeStyle=fg;g.lineWidth=1.15;g.beginPath();
  pts.forEach(function(p,i){var x=2+i*(w-4)/Math.max(1,N-1),y1=h-2-(p[0]-lo)/sp*(h-4),y2=h-2-(p[1]-lo)/sp*(h-4);if(i===0)g.moveTo(x,(y1+y2)/2);else g.lineTo(x,y2);if(y1!==y2)g.lineTo(x,y1)});
  g.stroke();
  var fmt=function(n){return Math.abs(n)>=1e4||(n!==0&&Math.abs(n)<1e-3)?n.toExponential(2):Number(n.toPrecision(4));};
  cv.title=(col?(col.longName||col.name)+' ':'')+'Sparkline · N='+a.length+' · Min '+fmt(mnAll)+' · Max '+fmt(mxAll)+' · Mean '+fmt(sumAll/a.length);
}
function paint(){
  document.body.classList.toggle('ps-spark-on',on);if(!on)return;
  var t=document.getElementById('sheet');if(!t||!t.tHead)return;
  [].forEach.call(t.tHead.querySelectorAll('th.colhead'),function(th){
    var ci=+th.dataset.ci,c=columns[ci];if(!c)return;
    var cv=th.querySelector('.psx-spark');if(!cv){cv=document.createElement('canvas');cv.className='psx-spark';cv.setAttribute('aria-hidden','true');var ct=th.querySelector('.coltype');if(ct)th.insertBefore(cv,ct);else th.appendChild(cv);}
    var nums=PSX.num(c);
    var hash=0;for(var q=0;q<nums.length;q++)hash=(hash*31+Math.round(nums[q]*1e4))|0;
    var key=nums.length+':'+hash+':'+c.values.length;
    if(cv.__k===key&&cv.__dark===document.body.getAttribute('data-theme'))return;
    cv.__k=key;cv.__dark=document.body.getAttribute('data-theme');
    drawOne(cv,nums,c);
  });
}
var tm=0;function sched(){clearTimeout(tm);tm=setTimeout(paint,60)}
var tbl=document.getElementById('sheet');
if(tbl){new MutationObserver(function(){if(on)sched()}).observe(tbl,{childList:true,subtree:true})}
function set(v){on=v;try{localStorage.setItem(KEY,v?'1':'0')}catch(e){}paint();var b=document.getElementById('mSparkToggle');if(b){b.textContent=(on?'☑':'☐')+' Column sparklines';b.setAttribute('aria-checked',on?'true':'false')}}
var vm=document.querySelector('#menubar .m-item[data-menu="view"] .m-drop')||document.querySelector('#menubar .m-item[data-menu="tools"] .m-drop');
if(vm){var b=document.createElement('button');b.id='mSparkToggle';b.setAttribute('role','menuitemcheckbox');b.addEventListener('click',function(){set(!on)});vm.appendChild(b)}
document.getElementById('darkBtn')&&document.getElementById('darkBtn').addEventListener('click',function(){setTimeout(sched,120)});
set(on);
window.PSX=window.PSX||{};PSX.sparklines={set:set,isOn:function(){return on},paint:paint};

}catch(e){console.error("upgrade step 6 failed",e)}})();
;
/* ===== Upgrade step 7/20 ===== */
(function(){try{
/* Paste Special (Ctrl+Shift+V / Edit menu): transpose, numbers-only cleanup, skip blank rows, choose where it lands */
var css=document.createElement('style');css.textContent=
'#pspOv{position:fixed;inset:0;z-index:99991;background:rgba(10,16,24,.45);display:none;align-items:center;justify-content:center}#pspOv.show{display:flex}'+
'.psp-box{width:min(520px,94vw);background:#fff;color:#1c2733;border:1px solid #9fb0c4;border-radius:8px;padding:14px;box-shadow:0 14px 40px rgba(0,0,0,.35);font:13px system-ui,sans-serif}'+
'body[data-theme=dark] .psp-box{background:#242a32;color:#e1e7ee;border-color:#46556a}.psp-box h3{margin:0 0 8px;font-size:15px}'+
'.psp-box textarea{width:100%;height:110px;box-sizing:border-box;font:12px monospace;background:inherit;color:inherit;border:1px solid #9fb0c4;border-radius:5px;padding:6px}'+
'.psp-box label{display:block;margin:5px 0}.psp-box select{margin-left:6px}.psp-prev{max-height:90px;overflow:auto;margin:6px 0;font:12px monospace;opacity:.85;white-space:pre}.psp-row{display:flex;gap:8px;justify-content:flex-end;margin-top:8px}';
document.head.appendChild(css);
var ov=document.createElement('div');ov.id='pspOv';ov.setAttribute('role','dialog');ov.setAttribute('aria-modal','true');ov.setAttribute('aria-label','Paste special');
ov.innerHTML='<div class="psp-box"><h3>Paste Special</h3><textarea id="pspTxt" aria-label="Data to paste" placeholder="Paste from spreadsheets, web tables, or CSV here (Ctrl+V)…"></textarea>'+
'<label><input type="checkbox" id="pspT"> Transpose (swap rows and columns)</label>'+
'<label><input type="checkbox" id="pspN"> Clean numbers (remove $ € £ % , spaces; (5) → −5)</label>'+
'<label><input type="checkbox" id="pspB"> Skip blank rows</label>'+
'<label>Paste as <select id="pspW"><option value="sel">Block at selected cell (overwrite)</option><option value="cols">New columns at the end</option><option value="rows">Append below existing rows</option></select></label>'+
'<div class="psp-prev" id="pspPrev" aria-live="polite"></div><div class="psp-row"><button id="pspCancel" type="button" class="btn">Cancel</button><button id="pspOk" type="button" class="btn">Paste</button></div></div>';
document.body.appendChild(ov);
var $=function(i){return ov.querySelector('#'+i)};
function parse(t,opt){
  t=t.replace(/\r\n?/g,'\n').replace(/\n+$/,'');if(!t)return [];
  var first=t.split('\n')[0],d=first.indexOf('\t')>=0?'\t':(first.split(';').length>first.split(',').length?';':(first.indexOf(',')>=0?',':'\t'));
  var rows=t.split('\n').map(function(l){var out=[],cur='',q=false;for(var i=0;i<l.length;i++){var ch=l[i];if(ch==='"'){if(q&&l[i+1]==='"'){cur+='"';i++}else q=!q}else if(ch===d&&!q){out.push(cur);cur=''}else cur+=ch}out.push(cur);return out});
  if(opt.skip)rows=rows.filter(function(r){return r.some(function(c){return c.trim()!==''})});
  if(opt.clean)rows=rows.map(function(r){return r.map(function(c){var s=c.trim(),neg=/^\(.*\)$/.test(s);var x=s.replace(/^\(|\)$/g,'').replace(/[$€£¥%\s]/g,'');if(d!==','&&/^-?[\d,]+(\.\d+)?$/.test(x))x=x.replace(/,/g,'');if(d!==';'&&/^-?\d+,\d+$/.test(x)&&d==='\t'&&false)x=x.replace(',','.');return (/^-?\d*\.?\d+(e[+-]?\d+)?$/i.test(x)&&x!=='')?(neg?'-':'')+x:c})});
  if(opt.transpose){var R=rows.length,C=Math.max.apply(null,rows.map(function(r){return r.length}).concat([0])),o=[];for(var c=0;c<C;c++){o.push([]);for(var r=0;r<R;r++)o[c].push(rows[r][c]==null?'':rows[r][c])}rows=o}
  return rows;
}
function opts(){return {transpose:$('pspT').checked,clean:$('pspN').checked,skip:$('pspB').checked}}
function preview(){var r=parse($('pspTxt').value,opts());$('pspPrev').textContent=r.length?r.length+' rows × '+Math.max.apply(null,r.map(function(x){return x.length}))+' columns\n'+r.slice(0,4).map(function(x){return x.slice(0,6).join(' | ')}).join('\n'):'Nothing to paste yet.'}
function apply(rows,where){
  if(!rows.length)return 0;snapshotState();
  var C=Math.max.apply(null,rows.map(function(r){return r.length})),R=rows.length,r0=0,c0=0;
  if(where==='sel'&&selAnchor){r0=selAnchor.ri||0;c0=selAnchor.ci||0}
  else if(where==='cols'){c0=columns.length}
  else if(where==='rows'){var last=-1;for(var i=0;i<columns.length;i++){var v=columns[i].values;for(var k=v.length-1;k>last;k--){if(String(v[k]).trim()!==''){last=k;break}}}r0=last+1}
  while(columns.length<c0+C)columns.push({name:colLetter(columns.length),longName:'',type:'Y',values:new Array(numRows).fill('')});
  var need=r0+R;if(need>numRows){numRows=need;columns.forEach(function(c){while(c.values.length<numRows)c.values.push('')})}
  for(var r=0;r<R;r++)for(var c=0;c<C;c++)columns[c0+c].values[r0+r]=rows[r][c]==null?'':rows[r][c];
  try{syncActiveSheetFromState()}catch(e){}
  renderSheet();scheduleAutosave();setStatus('Pasted '+R+' × '+C+' block ('+(where==='sel'?'at selection':where==='cols'?'as new columns':'below existing rows')+').');
  return R*C;
}
function open(txt){ov.classList.add('show');$('pspTxt').value=txt||'';preview();$('pspTxt').focus();
  if(!txt&&navigator.clipboard&&navigator.clipboard.readText){navigator.clipboard.readText().then(function(t){if(t&&!$('pspTxt').value){$('pspTxt').value=t;preview()}}).catch(function(){})}}
function close(){ov.classList.remove('show')}
['pspTxt','pspT','pspN','pspB'].forEach(function(i){$(i).addEventListener('input',preview);$(i).addEventListener('change',preview)});
$('pspCancel').addEventListener('click',close);
$('pspOk').addEventListener('click',function(){var n=apply(parse($('pspTxt').value,opts()),$('pspW').value);close();if(!n)setStatus('Nothing was pasted.')});
ov.addEventListener('keydown',function(e){if(e.key==='Escape')close()});
ov.addEventListener('mousedown',function(e){if(e.target===ov)close()});
document.addEventListener('keydown',function(e){if((e.ctrlKey||e.metaKey)&&e.shiftKey&&(e.key==='V'||e.key==='v')){var t=e.target;if(t&&/TEXTAREA/.test(t.tagName))return;e.preventDefault();open()}});
var ed=document.querySelector('#menubar .m-item[data-menu="edit"] .m-drop');
if(ed){var b=document.createElement('button');b.id='mPasteSpecial';b.setAttribute('role','menuitem');b.textContent='📋 Paste Special…  Ctrl+Shift+V';b.addEventListener('click',function(){open()});ed.insertBefore(b,ed.children[1]||null)}
window.PSX=window.PSX||{};PSX.pasteSpecial={open:open,parse:parse,apply:apply};

}catch(e){console.error("upgrade step 7 failed",e)}})();
;
/* ===== Upgrade step 8/20 ===== */
(function(){try{
/* Draggable legend: drag the legend anywhere on the plot (drawn into the canvas so exports keep it); double-click the legend to reset */
var DRAG=4;
function cfg(){return graphs[activeGraphIdx]||{}}
function items(chart){
  var out=[];chart.data.datasets.forEach(function(d,i){
    if(d.label==null||d.label===''||d._psHidden||(d.hidden===true&&false))return;
    if(chart.options.plugins&&chart.options.plugins.legend&&chart.options.plugins.legend.labels&&typeof chart.options.plugins.legend.labels.filter==='function'){}
    var c=d.borderColor||d.backgroundColor;if(Array.isArray(c))c=c[0];
    out.push({text:String(d.label),color:c||'#888',hidden:!chart.isDatasetVisible(i),idx:i,fill:d.type==='bar'||chart.config.type==='bar'});
  });return out;
}
function layout(chart,ctx){
  var it=items(chart),f=(chart.options.font&&chart.options.font.size)||12,pad=7,row=f+6;
  ctx.save();ctx.font=f+'px '+((chart.options.font&&chart.options.font.family)||'sans-serif');
  var w=0;it.forEach(function(x){w=Math.max(w,ctx.measureText(x.text).width)});ctx.restore();
  return {it:it,f:f,pad:pad,row:row,w:w+pad*2+22,h:it.length*row+pad*2-2};
}
function boxFor(chart){
  var g=cfg();if(!g.legendXY)return null;
  var L=layout(chart,chart.ctx),a=chart.chartArea||{left:0,top:0,right:chart.width,bottom:chart.height};
  var x=g.legendXY.x*chart.width,y=g.legendXY.y*chart.height;
  x=Math.max(2,Math.min(chart.width-L.w-2,x));y=Math.max(2,Math.min(chart.height-L.h-2,y));
  return {x:x,y:y,w:L.w,h:L.h,L:L};
}
var plugin={
  id:'psDragLegend',
  beforeUpdate:function(chart){
    if(window._psLegendProReg || chart.canvas.id!=='mainChart')return;var lg=chart.options.plugins&&chart.options.plugins.legend;if(!lg)return;
    if(chart.$wantLegend===undefined)chart.$wantLegend=lg.display!==false;
    if(cfg().legendXY&&chart.$wantLegend&&chart.data.datasets.length){lg.display=false}
  },
  afterDraw:function(chart){
    if(window._psLegendProReg || chart.canvas.id!=='mainChart')return;
    var lg=chart.legend;if(lg&&lg.options&&lg.options.display!==false&&lg.width){chart.$nativeBox={x:lg.left,y:lg.top,w:lg.width,h:lg.height}}
    var b=boxFor(chart);if(!b||!chart.$wantLegend)return;var c=chart.ctx,L=b.L,dark=document.body.getAttribute('data-theme')==='dark';
    c.save();c.fillStyle=dark?'rgba(36,42,50,.9)':'rgba(255,255,255,.92)';c.strokeStyle=dark?'#56657a':'#b4c0cf';c.lineWidth=1;
    c.beginPath();c.rect(b.x+.5,b.y+.5,b.w,b.h);c.fill();c.stroke();
    c.font=L.f+'px '+((chart.options.font&&chart.options.font.family)||'sans-serif');c.textBaseline='middle';
    L.it.forEach(function(x,i){var cy=b.y+L.pad+i*L.row+L.row/2-1;c.globalAlpha=x.hidden?.4:1;c.fillStyle=x.color;c.strokeStyle=x.color;c.lineWidth=2;
      var ds=(chart.data.datasets||[])[x.idx]||{}, det=(window._psDetails&&window._psDetails[ds._psKey||ds.label])||{};
      if(window._psDrawLegendSwatch){window._psDrawLegendSwatch(c,{strokeStyle:x.color,fillStyle:x.color,isOpen:det.symbolFill==='open',hasLine:det.dash!=='none'&&ds.showLine!==false,hasPoint:det.marker!=='none'&&ds.pointRadius!==0,pointStyle:typeof ds.pointStyle==='string'?ds.pointStyle:'circle',lineDash:ds.borderDash||[],lineWidth:ds.borderWidth||2,isBar:x.fill},b.x+L.pad,cy,15,L.f);}
      else if(x.fill)c.fillRect(b.x+L.pad,cy-4,14,8);else{c.beginPath();c.moveTo(b.x+L.pad,cy);c.lineTo(b.x+L.pad+14,cy);c.stroke()}
      c.fillStyle=dark?'#e1e7ee':'#222';c.fillText(x.text,b.x+L.pad+20,cy);
      if(x.hidden){var tw=c.measureText(x.text).width;c.beginPath();c.strokeStyle=c.fillStyle;c.lineWidth=1;c.moveTo(b.x+L.pad+20,cy);c.lineTo(b.x+L.pad+20+tw,cy);c.stroke()}});
    c.restore();
  },
  afterInit:function(chart){
    if(chart.canvas.id!=='mainChart'||chart.canvas.__psDL)return;chart.canvas.__psDL=1;
    var cv=chart.canvas,st=null,moved=false,sup=false;function live(){return Chart.getChart(cv)}
    function pos(e){var chart=live();var r=cv.getBoundingClientRect();return {x:(e.clientX-r.left)*(chart.width/r.width),y:(e.clientY-r.top)*(chart.height/r.height)}}
    function hitItem(chart,p){var hs=chart&&chart._psLegendHitBoxes;if(!hs)return null;for(var k=0;k<hs.length;k++){var it=hs[k];if(p.x>=it.x&&p.x<=it.x+it.w&&p.y>=it.y&&p.y<=it.y+it.h)return it;}return null}
    function hit(p){var chart=live();if(!chart)return null;
      var proB=chart._psLegendBoxRect;if(proB&&p.x>=proB.x&&p.x<=proB.x+proB.w&&p.y>=proB.y&&p.y<=proB.y+proB.h)return {x:proB.x,y:proB.y,w:proB.w,h:proB.h,custom:true,pro:true};
      var b=boxFor(chart);if(b&&p.x>=b.x&&p.x<=b.x+b.w&&p.y>=b.y&&p.y<=b.y+b.h)return {x:b.x,y:b.y,w:b.w,h:b.h,custom:true};
      var n=chart.$nativeBox;if(n&&chart.legend&&chart.legend.options.display!==false&&p.x>=n.x&&p.x<=n.x+n.w&&p.y>=n.y&&p.y<=n.y+n.h)return {x:n.x,y:n.y,w:n.w,h:n.h,custom:false};return null}
    cv.addEventListener('pointerdown',function(e){if(window._psTool)return;var chart=live(),p=pos(e),h=hit(p);if(!h)return;st={p:p,h:h,it:hitItem(chart,p)};moved=false;try{cv.setPointerCapture(e.pointerId)}catch(_){}},true);
    cv.addEventListener('pointermove',function(e){var chart=live();if(!chart||window._psTool)return;var p=pos(e);
      if(!st){var h=hit(p);cv.style.cursor=h?'move':'';return}
      if(!moved&&Math.hypot(p.x-st.p.x,p.y-st.p.y)<DRAG)return;
      if(!moved){moved=true;cfg().legendXY={x:st.h.x/Math.max(1,chart.width),y:st.h.y/Math.max(1,chart.height)};if(!window._psLegendProReg){chart.options.plugins.legend.display=false;chart.$wantLegend=true;}chart.update('none')}
      var g=cfg(),bw=(chart._psLegendBoxRect&&chart._psLegendBoxRect.w)||st.h.w||80,bh=(chart._psLegendBoxRect&&chart._psLegendBoxRect.h)||st.h.h||24;
      var nx=Math.max(2,Math.min(chart.width-bw-2,st.h.x+p.x-st.p.x)),ny=Math.max(2,Math.min(chart.height-bh-2,st.h.y+p.y-st.p.y));
      g.legendXY={x:nx/Math.max(1,chart.width),y:ny/Math.max(1,chart.height)};
      chart.draw();e.preventDefault();e.stopPropagation()},true);
    cv.addEventListener('pointerup',function(e){var chart=live();if(st){
      if(moved){sup=true;setTimeout(function(){sup=false},0);try{scheduleAutosave()}catch(_){}setStatus('Legend moved — double-click to customize, Shift+double-click to dock.')}
      else if(st.it&&chart){sup=true;setTimeout(function(){sup=false},0);var it=st.it;
        if(e.altKey||e.ctrlKey){if(window.PS_LEGEND_PRO&&PS_LEGEND_PRO.open)PS_LEGEND_PRO.open(it.origKey)}
        else if(typeof it.index==='number'&&it.index>=0&&(!it.datasetIndex||chart.config.type==='pie'||chart.config.type==='doughnut'||chart.config.type==='polarArea')){chart.toggleDataVisibility(it.index);chart.update();}
        else if(typeof it.datasetIndex==='number'&&it.datasetIndex>=0){var vis=chart.isDatasetVisible(it.datasetIndex);chart.setDatasetVisibility(it.datasetIndex,!vis);chart.update();}
      }}
      st=null;try{cv.releasePointerCapture(e.pointerId)}catch(_){}},true);
    window.addEventListener('click',function(e){if(sup&&e.target===cv){e.stopImmediatePropagation();e.preventDefault()}},true);
    cv.addEventListener('dblclick',function(e){var chart=live();if(!chart||window._psTool)return;var p=pos(e),h=hit(p);if(!h)return;e.stopImmediatePropagation();e.preventDefault();
      if(e.shiftKey&&cfg().legendXY){delete cfg().legendXY;try{chart.update()}catch(_){}try{scheduleAutosave()}catch(_){}setStatus('Legend docked back to preset position.');}
      else if(window.PS_LEGEND_PRO&&PS_LEGEND_PRO.open){var it=hitItem(chart,p);PS_LEGEND_PRO.open(it&&it.origKey);}},true);
  }
};
Chart.register(plugin);
window.PSX=window.PSX||{};PSX.dragLegend={plugin:plugin};
try{plotGraph()}catch(e){}

}catch(e){console.error("upgrade step 8 failed",e)}})();
;
/* ===== Upgrade step 9/20 ===== */
(function(){try{
/* Layout page: combine several graphs into one figure (grid, panel letters), preview and export a high-resolution PNG */
var css=document.createElement('style');css.textContent=
'#pslOv{position:fixed;inset:0;z-index:99991;background:rgba(10,16,24,.5);display:none;align-items:center;justify-content:center}#pslOv.show{display:flex}'+
'.psl-box{width:min(760px,96vw);max-height:92vh;overflow:auto;background:#fff;color:#1c2733;border:1px solid #9fb0c4;border-radius:8px;padding:14px;font:13px system-ui,sans-serif;box-shadow:0 14px 40px rgba(0,0,0,.35)}'+
'body[data-theme=dark] .psl-box{background:#242a32;color:#e1e7ee;border-color:#46556a}.psl-box h3{margin:0 0 8px;font-size:15px}.psl-grid{display:flex;flex-wrap:wrap;gap:6px 14px;margin:6px 0}'+
'.psl-box label{white-space:nowrap}.psl-box select,.psl-box input[type=number]{margin-left:4px}#pslPrev{max-width:100%;border:1px solid #9fb0c4;background:#fff;margin-top:8px}.psl-row{display:flex;gap:8px;justify-content:flex-end;margin-top:8px;align-items:center}';
document.head.appendChild(css);
var ov=document.createElement('div');ov.id='pslOv';ov.setAttribute('role','dialog');ov.setAttribute('aria-modal','true');ov.setAttribute('aria-label','Layout page');
ov.innerHTML='<div class="psl-box"><h3>Layout page — combine graphs into one figure</h3><div>Graphs to include:</div><div class="psl-grid" id="pslList"></div>'+
'<div class="psl-grid"><label>Columns <input type="number" id="pslCols" min="1" max="4" value="2" style="width:50px"></label>'+
'<label>Panel size <select id="pslSize"><option value="500x320">Small 500×320</option><option value="700x440" selected>Medium 700×440</option><option value="1000x620">Large 1000×620</option></select></label>'+
'<label><input type="checkbox" id="pslLab" checked> Panel letters (a), (b)…</label></div>'+
'<canvas id="pslPrev" width="10" height="10" aria-label="Layout preview"></canvas><div class="psl-row"><span id="pslMsg" aria-live="polite" style="margin-right:auto;opacity:.75"></span><button id="pslBuild" type="button" class="btn">Build preview</button><button id="pslSave" type="button" class="btn" disabled>Download PNG</button><button id="pslClose" type="button" class="btn">Close</button></div></div>';
document.body.appendChild(ov);
var $=function(i){return ov.querySelector('#'+i)};
function wait(ms){return new Promise(function(r){setTimeout(r,ms)})}
function snap(w,h){
  if(window.PSExport && window.PSExport.capturePanelDataUrl) return window.PSExport.capturePanelDataUrl(w,h,{bg:'#ffffff'});
  var cv=document.getElementById('mainChart'),ch=Chart.getChart(cv),par=cv.parentElement,keep=par.getAttribute('style');
  par.style.cssText=(keep||'')+';position:relative;width:'+w+'px;height:'+h+'px;max-width:none;max-height:none';
  if(ch){ch.resize(w,h);ch.update('none')}
  var url=cv.toDataURL('image/png');
  if(keep===null)par.removeAttribute('style');else par.setAttribute('style',keep);
  if(ch)ch.resize();return url;
}
function img(u){return new Promise(function(res,rej){var i=new Image();i.onload=function(){res(i)};i.onerror=rej;i.src=u})}
async function build(){
  var picks=[].slice.call($('pslList').querySelectorAll('input:checked')).map(function(i){return +i.value});
  if(!picks.length){$('pslMsg').textContent='Tick at least one graph.';return null}
  var sz=$('pslSize').value.split('x'),W=+sz[0],H=+sz[1],cols=Math.max(1,Math.min(4,+$('pslCols').value||2)),rows=Math.ceil(picks.length/cols),gap=24,lab=$('pslLab').checked;
  $('pslMsg').textContent='Rendering '+picks.length+' graph(s)…';
  try{syncActiveGraphFromUI()}catch(e){}
  var back=activeGraphIdx,imgs=[];
  for(var k=0;k<picks.length;k++){loadGraph(picks[k]);await wait(250);imgs.push(await img(snap(W,H)))}
  loadGraph(back);
  var out=$('pslPrev');out.width=cols*W+(cols+1)*gap;out.height=rows*H+(rows+1)*gap;
  var g=out.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,out.width,out.height);
  imgs.forEach(function(im,i){var c=i%cols,r=Math.floor(i/cols),x=gap+c*(W+gap),y=gap+r*(H+gap);g.drawImage(im,x,y,W,H);
    if(lab){g.fillStyle='#111';g.font='bold 26px Arial';g.textBaseline='top';g.fillText('('+String.fromCharCode(97+i)+')',x+6,y+4)}});
  $('pslSave').disabled=false;$('pslMsg').textContent=out.width+' × '+out.height+' px figure ready.';return out;
}
function fill(){
  var l=$('pslList');l.innerHTML=graphs.map(function(g,i){return '<label><input type="checkbox" value="'+i+'"'+(i<4?' checked':'')+'> '+psEsc(g.name)+'</label>'}).join('');
  $('pslSave').disabled=true;$('pslMsg').textContent='';$('pslPrev').width=10;$('pslPrev').height=10;
}
function open(){fill();ov.classList.add('show')}
function close(){ov.classList.remove('show')}
$('pslBuild').addEventListener('click',build);$('pslClose').addEventListener('click',close);
$('pslSave').addEventListener('click',function(){$('pslPrev').toBlob(function(b){if(window.psDeliver)psDeliver(b,'PlotStudio_layout.png');else{var a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='PlotStudio_layout.png';a.click()}setStatus('Layout figure saved.')},'image/png')});
ov.addEventListener('keydown',function(e){if(e.key==='Escape')close()});ov.addEventListener('mousedown',function(e){if(e.target===ov)close()});
var gm=document.querySelector('#menubar .m-item[data-menu="graph"] .m-drop')||document.querySelector('#menubar .m-item[data-menu="file"] .m-drop');
if(gm){var b=document.createElement('button');b.id='mLayoutPage';b.setAttribute('role','menuitem');b.textContent='🗂 Layout Page (combine graphs)…';b.addEventListener('click',open);gm.appendChild(b)}
window.PSX=window.PSX||{};PSX.layoutPage={open:open,close:close,build:build};

}catch(e){console.error("upgrade step 9 failed",e)}})();
;
/* a11y/autofill: give every form field without id/name a unique id+name (also for fields added later) */
(function(){var n=0;function fix(r){try{var l=(r||document).querySelectorAll('input:not([id]):not([name]),select:not([id]):not([name]),textarea:not([id]):not([name])');for(var i=0;i<l.length;i++){var e=l[i];if(e.type==='hidden')continue;var k='psf_'+(++n);e.id=k;e.name=k}}catch(x){}}
var t=0;function sched(){if(t)return;t=setTimeout(function(){t=0;fix()},200)}
function init(){fix();try{new MutationObserver(sched).observe(document.documentElement,{childList:true,subtree:true})}catch(e){}}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();})();
;
/* clipboard permission denied is an expected, harmless outcome: report it in the status bar instead of an unhandled error */
window.addEventListener('unhandledrejection',function(ev){try{var r=ev.reason,m=String((r&&r.message)||r||'');if(/clipboard|write permission denied|NotAllowedError/i.test(m)){ev.preventDefault();if(window.setStatus)setStatus('The browser blocked clipboard access.');}}catch(e){}});
