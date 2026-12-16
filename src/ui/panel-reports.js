/* ===== step 70 (plan C 2/20) + Step 2 Pro: Graph window compact Quick-Plot strip + collapsible Setup controls ===== */
(function(){
 if(window.__ps70) return; window.__ps70=true;
 const KEY='ps70.ctrlCollapsed';
 const get=()=>{try{const v=localStorage.getItem(KEY);return v===null?null:v==='1'}catch(e){return null}};
 const set=v=>{try{localStorage.setItem(KEY,v?'1':'0')}catch(e){}};
 let userSet=get();
 function defaultCollapsed(){
  const vg=document.getElementById('view-graph');
  const w=vg?vg.getBoundingClientRect().width:0;
  return window.innerHeight<920||(w>0&&w<560);
 }
 function syncQuickBar(){
  const xSel=document.getElementById('xColSelect'), qx=document.getElementById('psQuickX'), qy=document.getElementById('psQuickYBtn');
  if(xSel&&qx){
   const curHtml=xSel.innerHTML;
   if(qx.dataset.src!==curHtml){ qx.innerHTML=curHtml; qx.dataset.src=curHtml; }
   if(xSel.value!==undefined&&qx.value!==xSel.value) qx.value=xSel.value;
  }
  if(qy){
   const checks=[...document.querySelectorAll('#yColChecklist input[type="checkbox"]:checked')];
   if(!checks.length){ qy.textContent='Y: (none) ▾'; }
   else{
    const names=checks.map(cb=>{
     const ci=+cb.value, c=(window.columns||[])[ci];
     return c?(c.name||('Col '+(ci+1))):String(ci+1);
    });
    qy.textContent='Y: '+(names.length<=2?names.join(', '):(names[0]+' +'+String(names.length-1)))+' ▾';
   }
  }
 }
 function ensureQuickBar(tb){
  if(!tb||!tb.parentNode) return null;
  let qb=document.getElementById('psGraphQuickBar');
  if(!qb){
   qb=document.createElement('div');
   qb.id='psGraphQuickBar';
   qb.innerHTML='<span class="ps-qb-lbl">X</span><select id="psQuickX" title="Quick switch X column"></select><button type="button" class="btn" id="psQuickYBtn" title="Choose Y columns, 2nd axis, error bars &amp; axis names">Y: … ▾</button><button type="button" class="btn primary" id="psQuickPlotBtn" title="Plot / Refresh graph">▶ Plot</button><button type="button" class="btn" id="psQuickFitBtn" title="Add Curve / Trendline Fit">＋ Fit</button><button type="button" class="btn" id="psQuickCurBtn" title="Persistent Dual ΔX/ΔY Cursors (C1/C2, arrows step, Esc close)">⌖ Cur</button><button type="button" class="btn" id="psQuickMaskBtn" title="Mask / Unmask points directly on graph (click or drag box)">⊘ Mask</button><button type="button" class="btn" id="psQuickPeakBtn" title="Interactive Peak Picker &amp; Draggable Baseline Handles">⛰</button>';
   tb.parentNode.insertBefore(qb,tb);
   const qx=qb.querySelector('#psQuickX');
   qx.addEventListener('change',()=>{
    const xSel=document.getElementById('xColSelect');
    if(xSel){ xSel.value=qx.value; xSel.dispatchEvent(new Event('change',{bubbles:true})); }
   });
   qb.querySelector('#psQuickYBtn').addEventListener('click',()=>{
    userSet=false; set(false); apply();
    const yc=document.getElementById('yColChecklist'); if(yc) yc.focus&&yc.focus();
   });
   qb.querySelector('#psQuickPlotBtn').addEventListener('click',()=>{ const p=document.getElementById('plotBtn2'); if(p) p.click(); });
   qb.querySelector('#psQuickFitBtn').addEventListener('click',()=>{ const f=document.getElementById('addTrendBtn'); if(f) f.click(); });
   qb.querySelector('#psQuickCurBtn').addEventListener('click',()=>{ if(window._psCursors) window._psCursors.toggle({ mode:'snap' }); else if(window.__psIcons&&window.__psIcons.reader) window.__psIcons.reader(); });
   qb.querySelector('#psQuickMaskBtn').addEventListener('click',()=>{ if(window.__psIcons&&window.__psIcons.maskpts) window.__psIcons.maskpts(); });
   qb.querySelector('#psQuickPeakBtn').addEventListener('click',()=>{ if(window._psPeakBase) window._psPeakBase.toggle({ tab:'peaks' }); else if(window.__psIcons&&window.__psIcons.peaks) window.__psIcons.peaks(); });
   const xSel=document.getElementById('xColSelect'), yClk=document.getElementById('yColChecklist');
   if(xSel){
    xSel.addEventListener('change',syncQuickBar);
    if(typeof MutationObserver==='function') new MutationObserver(syncQuickBar).observe(xSel,{childList:true});
   }
   if(yClk){
    yClk.addEventListener('change',syncQuickBar);
    if(typeof MutationObserver==='function') new MutationObserver(syncQuickBar).observe(yClk,{childList:true,subtree:true});
   }
   if(window.PS_REACTIVE&&typeof PS_REACTIVE.onDirty==='function'){
    PS_REACTIVE.onDirty(['cols','sheet','axis','graph'],syncQuickBar);
   }
  }
  syncQuickBar();
  if(window._psUpdateMaskHud) window._psUpdateMaskHud();
  return qb;
 }
 function apply(){
  const tb=document.getElementById('graphToolbar'), btn=document.getElementById('ps70Toggle'); if(!tb) return;
  const qb=ensureQuickBar(tb);
  const c=userSet===null?defaultCollapsed():userSet;
  tb.classList.toggle('ps70-collapsed',c);
  if(qb) qb.style.display=c?'flex':'none';
  if(btn){btn.textContent=c?'⚙ Controls ▾':'⚙ Controls ▴';btn.title=c?'Show full plot controls (Y columns, axis names, error bars, trendline)':'Hide plot controls to enlarge the graph';btn.setAttribute('aria-expanded',String(!c))}
  setTimeout(()=>{try{window.chart&&window.chart.resize()}catch(e){}},60);
 }
 function mount(){
  const t=document.getElementById('gwTitle'); if(!t||document.getElementById('ps70Toggle')) return;
  const b=document.createElement('button'); b.id='ps70Toggle'; b.type='button';
  b.addEventListener('click',e=>{e.stopPropagation();const tb=document.getElementById('graphToolbar');const now=tb.classList.contains('ps70-collapsed');userSet=!now;set(userSet);apply()});
  b.addEventListener('mousedown',e=>e.stopPropagation());
  const gwt=t.querySelector('.gwt'); if(gwt&&gwt.nextSibling) t.insertBefore(b,gwt.nextSibling); else t.appendChild(b);
  apply();
 }
 new MutationObserver(mount).observe(document.documentElement,{childList:true,subtree:true});
 window.addEventListener('resize',()=>{if(userSet===null)apply()});
 document.addEventListener('click',e=>{const x=e.target&&e.target.closest&&e.target.closest('#addTrendlineBtn,[data-needs-controls]');if(x&&userSet!==false&&document.getElementById('graphToolbar').classList.contains('ps70-collapsed')){userSet=false;apply()}},true);
 mount();
 setTimeout(syncQuickBar,120);
 setTimeout(syncQuickBar,450);
 window.PSX=window.PSX||{}; window.PSX.graphControls={apply,syncQuickBar,toggle:()=>{const b=document.getElementById('ps70Toggle');b&&b.click()}};
})();;
/* ===== step 71 (plan C 3/20): Right panel fixes — Fit button no longer clipped; Descriptive Statistics fills automatically, live-updates, safe for huge columns, adds variance/skew/kurtosis/CI/missing ===== */
(function(){
 if(window.__ps71) return; window.__ps71=true;
 const $=id=>document.getElementById(id);
 const fmt=v=>{if(!isFinite(v))return '—';const a=Math.abs(v);return (a!==0&&(a<1e-4||a>=1e7))?v.toExponential(4):String(+v.toFixed(5))};
 function tcrit(df){ // two-sided 95% t quantile (Cornish-Fisher around z)
  if(df<1)return NaN; const z=1.959964,g1=(z**3+z)/4,g2=(5*z**5+16*z**3+3*z)/96,g3=(3*z**7+19*z**5+17*z**3-15*z)/384;
  if(df===1)return 12.706; if(df===2)return 4.303; return z+g1/df+g2/df**2+g3/df**3 }
 function q(s,p){const n=s.length;if(n===1)return s[0];const h=(n-1)*p,i=Math.floor(h);return s[i]+(h-i)*((s[i+1]!==undefined?s[i+1]:s[i])-s[i])}
 function stats(){
  const sel=$('statColSelect'),out=$('statOutput'); if(!sel||!out||!window.columns) return;
  const c=window.columns[+sel.value]; if(!c){out.innerHTML='';return}
  const raw=c.values||[],a=[],ex=window._excludedRowIndices;let miss=0,masked=0;
  for(let i=0;i<raw.length;i++){if(ex&&ex.has&&ex.has(i)){masked++;continue;}const t=String(raw[i]==null?'':raw[i]).trim();if(t===''){miss++;continue}const v=Number(t);if(isFinite(v))a.push(v);else miss++}
  const n=a.length; if(!n){out.innerHTML='<div class="k">No numeric data</div><div class="v">'+(raw.length?miss+' text/blank':'—')+'</div>';return}
  let sum=0;for(let i=0;i<n;i++)sum+=a[i]; const m=sum/n; let s2=0,s3=0,s4=0;
  for(let i=0;i<n;i++){const d=a[i]-m;s2+=d*d;s3+=d*d*d;s4+=d*d*d*d}
  const varr=n>1?s2/(n-1):NaN,sd=Math.sqrt(varr),sem=sd/Math.sqrt(n),pv=s2/n;
  const skew=n>2&&pv>0?((s3/n)/Math.pow(pv,1.5))*Math.sqrt(n*(n-1))/(n-2):NaN, kurt=n>3&&pv>0?((n-1)/((n-2)*(n-3)))*((n+1)*((s4/n)/(pv*pv)-3)+6):NaN;
  const s=Float64Array.from(a).sort(); const mn=s[0],mx=s[n-1];
  const ci=n>1?tcrit(n-1)*sem:NaN; const med=q(s,.5);
  const dev=Float64Array.from(s,v=>Math.abs(v-med)).sort(); const mad=q(dev,.5);
  const rows=[['N',n],...(masked?[['Masked rows',masked]]:[]),['Missing / text',miss],['Mean',fmt(m)],['Std Dev',fmt(sd)],['SEM',fmt(sem)],['Variance',fmt(varr)],
   ['Mean 95% CI',n>1?fmt(m-ci)+' … '+fmt(m+ci):'—'],['Min',fmt(mn)],['Q1',fmt(q(s,.25))],['Median',fmt(med)],['Q3',fmt(q(s,.75))],['Max',fmt(mx)],
   ['Range',fmt(mx-mn)],['IQR',fmt(q(s,.75)-q(s,.25))],['MAD',fmt(mad)],['Sum',fmt(sum)],['Skewness (G1)',fmt(skew)],['Excess kurtosis (G2)',fmt(kurt)]];
  out.innerHTML=rows.map(r=>'<div class="k">'+r[0]+'</div><div class="v">'+r[1]+'</div>').join('')+'<div class="ps71note">'+(c.longName||c.name)+' · updates automatically</div>';
 }
 // live refresh: cheap signature of the selected column
 let sig='';
 function signature(){const sel=$('statColSelect');if(!sel||!window.columns)return'';const c=window.columns[+sel.value];if(!c)return'x';const ex=window._excludedRowIndices;const exSig=ex&&ex.size?('#'+ex.size+':'+[...ex].slice(0,8).join(',')):'';const v=c.values||[],n=v.length;let h=n+'|'+sel.value+'|'+sel.options.length+exSig;const st=Math.max(1,Math.floor(n/64));for(let i=0;i<n;i+=st)h+=','+v[i];return h+','+v[n-1]}
 function tick(){const g=signature();if(g!==sig){sig=g;try{stats()}catch(e){console.warn('ps71',e)}}}
 function init(){
   const sel=$('statColSelect'); if(!sel) return;
   sel.onchange=()=>{ sig=''; tick(); };
   if(window.PS_REACTIVE && typeof PS_REACTIVE.onDirty==='function'){
     PS_REACTIVE.onDirty(['sheet','cols','mask','stats'], ()=>tick());
   } else {
     const sw=$('sheetWrap'); if(sw){ sw.addEventListener('change',()=>setTimeout(tick,40),true); }
   }
   tick();
 }
 const aS=$('aStats'); if(aS) aS.addEventListener('click',()=>{sig='';setTimeout(tick,0)});
 if(document.readyState==='complete') setTimeout(init,300); else window.addEventListener('load',()=>setTimeout(init,300));
 window.PSX=window.PSX||{}; window.PSX.stats71=stats;
})();
;
/* ===== step 72 (plan C 4/20): Version sync + real About / What's new dialog with changelog (replaces stale "v40 (step 60)") ===== */
(function(){
 if(window.__ps72) return; window.__ps72=true;
 const P=window.PSX=window.PSX||{};
 const VER='v52', STEP=72;
 P.version=VER+' (step '+STEP+')';
 P.changelog=[
  [72,'Version label fixed; About dialog with changelog and live feature counts'],
  [71,'Right panel: Fit button no longer clipped; Descriptive Statistics live-updating with CI, skew, kurtosis, MAD; safe for huge columns'],
  [70,'Graph window: ⚙ Controls toggle gives the plot ~2× the height; Y-column list scrolls'],
  [69,'Large data: 50,000-point plots in ~0.1 s (was 3.6 s) via auto LTTB decimation, numeric X axis, animation off']
 ];
 function counts(){
  const q=s=>document.querySelectorAll(s).length;
  return {cols:(window.columns||[]).length,rows:window.numRows||0,chartTypes:(document.getElementById('chartTypeSelect')||{options:[]}).options.length,fits:(document.getElementById('fitType')||{options:[]}).options.length,sheets:(window.sheets||[]).length};
 }
 function open(){
  if(document.getElementById('ps72Back')) return;
  const c=counts(),esc=s=>String(s).replace(/[&<>]/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[m]));
  const back=document.createElement('div');back.id='ps72Back';
  back.innerHTML='<div id="ps72Box" role="dialog" aria-modal="true" aria-label="About PlotStudio"><h3><span>About PlotStudio</span><button type="button" aria-label="Close">✕</button></h3><div id="ps72Body">'+
   '<p><b>PlotStudio — Scientific Graphing Workbench</b><br>Publication graphing and data analysis in one HTML file, works offline.</p>'+
   '<p>Version <span class="ver">'+esc(window.PS_APP_VERSION||'2026.2.0')+'</span></p>'+
   '<p class="small">Now: '+c.chartTypes+' graph types · '+c.fits+' fit models · '+c.sheets+' worksheet(s) · '+c.cols+' columns × '+c.rows+' rows loaded.</p>'+
   
   '<h4>Tips</h4><ul><li>Use the menus or the Search box to reach any command.</li><li>The <b>⌘ Commands</b> button searches every command; <b>Shortcuts &amp; Help</b> lists all keys.</li></ul></div></div>';
  document.body.appendChild(back);
  const close=()=>{back.remove();document.removeEventListener('keydown',esc2,true)};
  const esc2=e=>{if(e.key==='Escape'){e.stopPropagation();close()}};
  back.addEventListener('click',e=>{if(e.target===back||e.target.closest('h3 button'))close()});
  document.addEventListener('keydown',esc2,true);
  const cb=back.querySelector('h3 button');cb&&cb.focus();
 }
 // intercept the existing "About PlotStudio" menu entry
 document.addEventListener('click',e=>{
  const t=e.target&&e.target.closest&&e.target.closest('button,li,div,a,span');
  if(t&&t.children.length<=1&&/^\s*About PlotStudio\s*$/.test(t.textContent||'')){e.stopImmediatePropagation();e.preventDefault();open()}
 },true);
 // version badge in the title bar (next to the app name)
 function badge(){
  if(document.getElementById('ps72Badge')) return;
  const el=[...document.querySelectorAll('#titlebar *, header *, .titlebar *')].find(n=>n.children.length===0&&/Scientific Graphing/.test(n.textContent));
  if(!el) return;
  const s=document.createElement('span');s.id='ps72Badge';s.textContent=' · '+VER;s.style.cssText='opacity:.6;font-size:11px;cursor:pointer';s.title='About / What’s new';s.onclick=open;el.after(s);
 }
 setTimeout(badge,400);setTimeout(badge,1500);
 P.about=open;
})();
;
/* ===== step 73 (plan C 5/20): Fit Report — parameter table (value ± SE, t, p, 95% CI) + goodness of fit (adj R², RMSE, AIC/AICc/BIC, Durbin–Watson, F-test) for linear / poly2 / exp / power / logistic / gaussian / extra / custom fits ===== */
(function(){
 if(window.__ps73) return; window.__ps73=true;
 const $=id=>document.getElementById(id);
 /* --- special functions --- */
 const LC=[0.99999999999980993,676.5203681218851,-1259.1392167224028,771.32342877765313,-176.61502916214059,12.507343278686905,-0.13857109526572012,9.9843695780195716e-6,1.5056327351493116e-7];
 function lg(x){if(x<.5)return Math.log(Math.PI/Math.sin(Math.PI*x))-lg(1-x);x-=1;let a=LC[0];const t=x+7.5;for(let i=1;i<9;i++)a+=LC[i]/(x+i);return .5*Math.log(2*Math.PI)+(x+.5)*Math.log(t)-t+Math.log(a)}
 function betacf(a,b,x){const FP=1e-300;let qab=a+b,qap=a+1,qam=a-1,c=1,d=1-qab*x/qap;if(Math.abs(d)<FP)d=FP;d=1/d;let h=d;
  for(let m=1;m<=400;m++){const m2=2*m;let aa=m*(b-m)*x/((qam+m2)*(a+m2));d=1+aa*d;if(Math.abs(d)<FP)d=FP;c=1+aa/c;if(Math.abs(c)<FP)c=FP;d=1/d;h*=d*c;
   aa=-(a+m)*(qab+m)*x/((a+m2)*(qap+m2));d=1+aa*d;if(Math.abs(d)<FP)d=FP;c=1+aa/c;if(Math.abs(c)<FP)c=FP;d=1/d;const del=d*c;h*=del;if(Math.abs(del-1)<3e-15)break}return h}
 function betai(a,b,x){if(x<=0)return 0;if(x>=1)return 1;const bt=Math.exp(lg(a+b)-lg(a)-lg(b)+a*Math.log(x)+b*Math.log(1-x));return x<(a+1)/(a+b+2)?bt*betacf(a,b,x)/a:1-bt*betacf(b,a,1-x)/b}
 const tcdf=(t,df)=>{const q=.5*betai(df/2,.5,df/(df+t*t));return t>=0?1-q:q};
 const pT=(t,df)=>Math.min(1,2*(1-tcdf(Math.abs(t),df)));
 function qt(p,df){let lo=0,hi=1;while(tcdf(hi,df)<p&&hi<1e8)hi*=2;for(let i=0;i<100;i++){const m=(lo+hi)/2;if(tcdf(m,df)<p)lo=m;else hi=m}return(lo+hi)/2}
 const pF=(F,d1,d2)=>F<=0?1:betai(d2/2,d1/2,d2/(d2+d1*F));
 /* --- helpers --- */
 const g=(v,d)=>{if(!isFinite(v))return '—';const a=Math.abs(v);return (a!==0&&(a<1e-3||a>=1e5))?v.toExponential((d||4)-1):String(+v.toPrecision(d||5))};
 const fp=p=>!isFinite(p)?'—':p<1e-4?'<1e-4':p<0.01?p.toExponential(1):p.toFixed(3);
 function invert(A){const k=A.length,M=A.map((r,i)=>r.concat(Array.from({length:k},(_,j)=>i===j?1:0)));
  for(let c=0;c<k;c++){let pv=c;for(let r=c+1;r<k;r++)if(Math.abs(M[r][c])>Math.abs(M[pv][c]))pv=r;if(Math.abs(M[pv][c])<1e-300)return null;[M[c],M[pv]]=[M[pv],M[c]];const d=M[c][c];for(let j=0;j<2*k;j++)M[c][j]/=d;
   for(let r=0;r<k;r++)if(r!==c){const m=M[r][c];for(let j=0;j<2*k;j++)M[r][j]-=m*M[c][j]}}
  return M.map(r=>r.slice(k))}
 function se(f,p,xs,s2){const k=p.length;const J=xs.map(x=>p.map((v,j)=>{const h=Math.max(Math.abs(v),1e-3)*1e-6,a=p.slice(),b=p.slice();a[j]=v+h;b[j]=v-h;return(f(a,x)-f(b,x))/(2*h)}));
  const A=Array.from({length:k},(_,i)=>Array.from({length:k},(_,j)=>J.reduce((s,r)=>s+r[i]*r[j],0)));const inv=invert(A);if(!inv)return null;return p.map((_,i)=>Math.sqrt(Math.max(0,inv[i][i]*s2)))}
 /* model recovery from the plotted prediction function (exact, no text parsing) */
 function model(type,pf,eqText){
  const f1=pf(1),f0=pf(0);
  if(type==='linear')return{names:['a (slope)','b (intercept)'],p:[f1-f0,f0],f:(p,x)=>p[0]*x+p[1]};
  if(type==='poly2'){const fm=pf(-1),c=f0,a=(f1+fm)/2-c,b=(f1-fm)/2;return{names:['a (x²)','b (x)','c'],p:[a,b,c],f:(p,x)=>p[0]*x*x+p[1]*x+p[2]}}
  if(type==='exp'){const a=f0,b=Math.log(f1/a);if(isFinite(a)&&isFinite(b)&&a!==0)return{names:['a','b'],p:[a,b],f:(p,x)=>p[0]*Math.exp(p[1]*x)}}
  // nonlinear presets / custom: read "name = value" (from the "Parameters:" block or "[a=…, b=…]")
  let names=[],vals=[],m,re=/^\s{1,4}([A-Za-z_][\w₀-₉]*)\s*=\s*([-+]?[\d.]+(?:e[-+]?\d+)?)/gmi;
  const blk=eqText.split('Parameters:')[1]; if(blk){while((m=re.exec(blk))){names.push(m[1]);vals.push(+m[2])}}
  return names.length?{names,p:vals,f:null}:null;
 }
 function build(){
  const box=$('ps73Report'),LF=window._lastFit,eqEl=$('fitEq'); if(!box||!eqEl) return;
  if(!LF||!LF.predictFn||!LF.xs||LF.xs.length<3){box.innerHTML='';return}
  const eqText=eqEl.textContent||''; if(!/R²|=/.test(eqText)||/Select|Enter an equation|Not enough/.test(eqText)){box.innerHTML='';return}
  const xs=LF.xs,ys=LF.ys,pf=LF.predictFn,n=xs.length;
  let sse=0,sst=0,my=0;ys.forEach(y=>my+=y);my/=n;const res=[];
  for(let i=0;i<n;i++){const r=ys[i]-pf(xs[i]);res.push(r);sse+=r*r;sst+=(ys[i]-my)**2}
  const M=model(LF.type,pf,eqText);let k=M?M.p.length:NaN;
  const dof=n-k, r2=sst>0?1-sse/sst:1;
  let rows='',warn='';
  const out=[];
  if(M&&dof>=1){
   const s2=sse/dof; let SE=null;
   if(M.f)SE=se(M.f,M.p,xs,s2);
   else{ // parse ± values printed by the fitter
    const blk=eqText.split('Parameters:')[1]||'';const re=/±\s*([\d.]+(?:e[-+]?\d+)?)/gi;SE=[];let m;while((m=re.exec(blk)))SE.push(+m[1]);if(SE.length!==k)SE=null}
   const tc=qt(.975,dof);
   M.p.forEach((v,i)=>{const s=SE?SE[i]:NaN,t=v/s,p=pT(t,dof);out.push([M.names[i],v,s,t,p,v-tc*s,v+tc*s]);
    rows+='<tr><td title="'+M.names[i]+'"><b>'+M.names[i].split(' ')[0]+'</b></td><td>'+g(v,5)+' ± '+g(s,2)+'</td><td class="'+(p<0.05?'sig':'')+'">p '+fp(p)+'</td></tr><tr class="ci"><td></td><td colspan="2">95% CI '+g(v-tc*s,4)+' … '+g(v+tc*s,4)+'</td></tr>'});
   if(!SE)warn='Standard errors unavailable (singular or ill-conditioned fit).';
  } else if(!M){warn='Parameter table unavailable for this model; goodness-of-fit only.'}
  const kk=isFinite(k)?k:null;
  const adj=kk&&dof>0?1-(1-r2)*(n-1)/dof:NaN, rmse=dof>0?Math.sqrt(sse/dof):Math.sqrt(sse/n);
  const aic=kk?n*Math.log(sse/n+1e-300)+2*kk:NaN, aicc=kk&&n-kk-1>0?aic+2*kk*(kk+1)/(n-kk-1):NaN, bic=kk?n*Math.log(sse/n+1e-300)+kk*Math.log(n):NaN;
  let dn=0;for(let i=1;i<n;i++)dn+=(res[i]-res[i-1])**2;const dw=sse>0?dn/sse:NaN;
  let F=NaN,pf2=NaN;if(kk&&kk>=2&&dof>0&&sse>0&&sst>sse){const d1=kk-1;F=((sst-sse)/d1)/(sse/dof);pf2=pF(F,d1,dof)}
  const maxr=res.reduce((a,r)=>Math.max(a,Math.abs(r)),0);
  const sum=[['n/k/dof',n+' / '+(kk??'?')+' / '+(dof>0?dof:'—')],['R²',g(r2,5)],['Adj. R²',g(adj,5)],['RMSE',g(rmse,4)],['SSE',g(sse,4)],
   ['AIC/AICc/BIC',[aic,aicc,bic].map(v=>isFinite(v)?v.toFixed(2):'—').join(' / ')],['Durbin–W.',g(dw,3)+(dw<1.5?' (+autocorr)':dw>2.5?' (−autocorr)':' (ok)')],
   ['F-test',isFinite(F)?'F='+g(F,4)+', p='+fp(pf2):'— (fit worse than mean)'],['max|res|',g(maxr,4)]];
  box.innerHTML='<div class="hd"><span>Fit report</span><button type="button" id="ps73Copy" title="Copy table as tab-separated text">Copy</button></div>'+
   (rows?'<table><thead><tr><th>Par</th><th>Value ± SE</th><th>p</th></tr></thead><tbody>'+rows+'</tbody></table>':'')+
   '<div class="sum">'+sum.map(r=>'<span>'+r[0]+'</span><span>'+r[1]+'</span>').join('')+'</div>'+(warn?'<div class="warn">'+warn+'</div>':'');
  const cp=$('ps73Copy');if(cp)cp.onclick=()=>{const t=['Parameter\tValue\tSE\tt\tp\tCI95_lo\tCI95_hi'].concat(out.map(r=>r.map((v,i)=>i?v:String(v).split(' ')[0]).join('\t'))).concat(sum.map(r=>r.join('\t'))).join('\n');
   (navigator.clipboard&&navigator.clipboard.writeText?navigator.clipboard.writeText(t):Promise.reject()).then(()=>window.setStatus&&setStatus('Fit report copied.'),()=>window.setStatus&&setStatus('Clipboard blocked by the browser.'))};
  window.PSX.fitReport={n,k:kk,dof,r2,adj,rmse,sse,aic,aicc,bic,dw,F,pF:pf2,params:out};
 }
 function init(){
  const eq=$('fitEq'); if(!eq||$('ps73Report')) return;
  const d=document.createElement('div');d.id='ps73Report';eq.after(d);
  let t=null;new MutationObserver(()=>{clearTimeout(t);t=setTimeout(()=>{try{build()}catch(e){console.warn('ps73',e)}},30)}).observe(eq,{childList:true,characterData:true,subtree:true});
 }
 window.PSX=window.PSX||{};
 if(document.readyState==='complete')init();else window.addEventListener('load',init);
 /* version bump helper (used by every later step) */
 const P2=window.PSX; 
 P2.bump=P2.bump||function(ver,step,note){P2.version=ver+' (step '+step+')';(P2.changelog=P2.changelog||[]).unshift([step,note]);
  const upd=()=>{const b=document.getElementById('ps72Badge');if(b)b.textContent=' · '+ver};upd();setTimeout(upd,900);setTimeout(upd,2200)};
 P2.bump('v53',73,'Fit Report: parameters ± SE, t, p, 95% CI, adj. R², RMSE, AIC/AICc/BIC, Durbin–Watson, F-test for every fit type');
})();
;
/* ===== step 74 (plan C 6/20): True 95% confidence + prediction bands (delta method, exact Student-t) for every fit type; shared stats library PSX.stat; PSX.getFitModel() ===== */
(function(){
 if(window.__ps74) return; window.__ps74=true;
 const P=window.PSX=window.PSX||{}, $=id=>document.getElementById(id), S=P.stat=P.stat||{};
 /* ---- shared special functions (reused by later steps) ---- */
 const LC=[0.99999999999980993,676.5203681218851,-1259.1392167224028,771.32342877765313,-176.61502916214059,12.507343278686905,-0.13857109526572012,9.9843695780195716e-6,1.5056327351493116e-7];
 function lg(x){if(x<.5)return Math.log(Math.PI/Math.sin(Math.PI*x))-lg(1-x);x-=1;let a=LC[0];const t=x+7.5;for(let i=1;i<9;i++)a+=LC[i]/(x+i);return .5*Math.log(2*Math.PI)+(x+.5)*Math.log(t)-t+Math.log(a)}
 function betacf(a,b,x){const FP=1e-300;let qab=a+b,qap=a+1,qam=a-1,c=1,d=1-qab*x/qap;if(Math.abs(d)<FP)d=FP;d=1/d;let h=d;
  for(let m=1;m<=400;m++){const m2=2*m;let aa=m*(b-m)*x/((qam+m2)*(a+m2));d=1+aa*d;if(Math.abs(d)<FP)d=FP;c=1+aa/c;if(Math.abs(c)<FP)c=FP;d=1/d;h*=d*c;
   aa=-(a+m)*(qab+m)*x/((a+m2)*(qap+m2));d=1+aa*d;if(Math.abs(d)<FP)d=FP;c=1+aa/c;if(Math.abs(c)<FP)c=FP;d=1/d;const del=d*c;h*=del;if(Math.abs(del-1)<3e-15)break}return h}
 function betai(a,b,x){if(x<=0)return 0;if(x>=1)return 1;const bt=Math.exp(lg(a+b)-lg(a)-lg(b)+a*Math.log(x)+b*Math.log(1-x));return x<(a+1)/(a+b+2)?bt*betacf(a,b,x)/a:1-bt*betacf(b,a,1-x)/b}
 const tcdf=(t,df)=>{const q=.5*betai(df/2,.5,df/(df+t*t));return t>=0?1-q:q};
 function qt(p,df){let lo=0,hi=1;while(tcdf(hi,df)<p&&hi<1e8)hi*=2;for(let i=0;i<100;i++){const m=(lo+hi)/2;if(tcdf(m,df)<p)lo=m;else hi=m}return(lo+hi)/2}
 function invert(A){const k=A.length,M=A.map((r,i)=>r.concat(Array.from({length:k},(_,j)=>i===j?1:0)));
  for(let c=0;c<k;c++){let pv=c;for(let r=c+1;r<k;r++)if(Math.abs(M[r][c])>Math.abs(M[pv][c]))pv=r;if(Math.abs(M[pv][c])<1e-300)return null;[M[c],M[pv]]=[M[pv],M[c]];const d=M[c][c];for(let j=0;j<2*k;j++)M[c][j]/=d;
   for(let r=0;r<k;r++)if(r!==c){const m=M[r][c];for(let j=0;j<2*k;j++)M[r][j]-=m*M[c][j]}}
  return M.map(r=>r.slice(k))}
 Object.assign(S,{lg,betai,tcdf,qt,invert,pT:(t,df)=>Math.min(1,2*(1-tcdf(Math.abs(t),df))),pF:(F,d1,d2)=>F<=0?1:betai(d2/2,d1/2,d2/(d2+d1*F))});
 /* ---- recover the fitted model (exact f(p,x) + parameters) ---- */
 function getModel(){
  const LF=window._lastFit; if(!LF||!LF.predictFn||!LF.xs) return null;
  const pf=LF.predictFn,t=LF.type; let M=null;
  if(t==='linear'){const b=pf(0),a=pf(1)-b;M={p:[a,b],f:(p,x)=>p[0]*x+p[1]}}
  else if(t==='poly2'){const c=pf(0),f1=pf(1),fm=pf(-1);M={p:[(f1+fm)/2-c,(f1-fm)/2,c],f:(p,x)=>p[0]*x*x+p[1]*x+p[2]}}
  else if(t==='exp'){const a=pf(0),b=Math.log(pf(1)/a);if(isFinite(a)&&isFinite(b)&&a!==0)M={p:[a,b],f:(p,x)=>p[0]*Math.exp(p[1]*x)}}
  else if(window._lastFitModel)M=window._lastFitModel;
  if(!M) return null;
  const xs=LF.xs,st=Math.max(1,Math.floor(xs.length/6));
  for(let i=0;i<xs.length;i+=st){const a=M.f(M.p,xs[i]),b=pf(xs[i]);if(!isFinite(a)||Math.abs(a-b)>1e-6*Math.max(1,Math.abs(b)))return null}
  return M;
 }
 const grad=(M,p,x)=>p.map((v,j)=>{const h=Math.max(Math.abs(v),1e-3)*1e-6,a=p.slice(),b=p.slice();a[j]=v+h;b[j]=v-h;return(M.f(a,x)-M.f(b,x))/(2*h)});
 function bandModel(){
  const LF=window._lastFit,M=getModel(); if(!LF||!M) return null;
  const xs=LF.xs,ys=LF.ys,n=xs.length,k=M.p.length,dof=n-k; if(dof<1) return null;
  let sse=0;for(let i=0;i<n;i++){const r=ys[i]-LF.predictFn(xs[i]);sse+=r*r}
  const s2=sse/dof, A=Array.from({length:k},()=>new Array(k).fill(0));
  xs.forEach(x=>{const g=grad(M,M.p,x);for(let i=0;i<k;i++)for(let j=0;j<k;j++)A[i][j]+=g[i]*g[j]});
  const inv=invert(A); if(!inv) return null;
  const tc=qt(.975,dof);
  const varAt=x=>{const g=grad(M,M.p,x);let v=0;for(let i=0;i<k;i++)for(let j=0;j<k;j++)v+=g[i]*inv[i][j]*g[j];return Math.max(0,v*s2)};
  return {M,n,k,dof,s2,tc,varAt,ci:x=>tc*Math.sqrt(varAt(x)),pi:x=>tc*Math.sqrt(s2+varAt(x))};
 }
 /* ---- drawing ---- */
 const ch=()=>{try{return chart}catch(e){return null}};
 const isBand=d=>d&&(d._psBand||/^95% (CI|PI)/.test(d.label||''));
 function drawBands(){
  const c=ch(),LF=window._lastFit; if(!c||!LF) return;
  c.data.datasets=c.data.datasets.filter(d=>!isBand(d));
  const wantCI=$('showConfBandCheck')&&$('showConfBandCheck').checked, wantPI=$('showPredBandCheck')&&$('showPredBandCheck').checked;
  if(!wantCI&&!wantPI){c.update();return}
  const pf=LF.predictFn,B=bandModel(); let ci,pi,approx=false;
  if(B){ci=B.ci;pi=B.pi;P.bands={tc:B.tc,dof:B.dof,s2:B.s2}}
  else{let sse=0;LF.xs.forEach((x,i)=>{const r=LF.ys[i]-pf(x);sse+=r*r});const rm=Math.sqrt(sse/Math.max(1,LF.xs.length-2));ci=pi=()=>1.96*rm;approx=true}
  const grid=(typeof denseXGrid==='function'?denseXGrid(LF.xs,200):LF.xs.slice().sort((a,b)=>a-b));
  const pair=(tag,half,fill,line)=>['upper','lower'].forEach((w,i)=>{const sg=i?-1:1,fn=x=>pf(x)+sg*half(x);
   c.data.datasets.push({type:'line',label:'95% '+tag+(i?' (lower)':' band'),_psHide:!!i,data:grid.map(x=>({x,y:fn(x)})),borderColor:line,borderWidth:line==='transparent'?0:1,borderDash:[4,3],pointRadius:0,fill:i?false:'+1',backgroundColor:fill,_isDynamicFit:true,_fitFn:fn,_fitN:300,_psBand:true})});
  if(wantPI) pair('PI',pi,'#a4372f14','#a4372f99');
  if(wantCI) pair('CI',ci,'#a4372f33','transparent');
  c.update();
  const mx=LF.xs.reduce((a,b)=>a+b,0)/LF.xs.length;
  window.setStatus&&setStatus('Bands'+(approx?' (approximate — model parameters unavailable)':'')+': at mean X, 95% CI ±'+(+ci(mx).toPrecision(3))+(wantPI?', 95% PI ±'+(+pi(mx).toPrecision(3)):'')+(B?' (t='+B.tc.toFixed(3)+', dof='+B.dof+')':''));
 }
 window.drawConfidenceBand=function(){drawBands()};
 /* ---- UI ---- */
 function init(){
  try{if(window.Chart&&!Chart.defaults.plugins.legend.labels._ps74filter){Chart.defaults.plugins.legend.labels.filter=(it,d)=>!((d.datasets[it.datasetIndex]||{})._psHide)}}catch(e){console.warn('ps74 legend',e)}
  const ci=$('showConfBandCheck'); if(!ci||$('showPredBandCheck')) return;
  const lab=ci.closest('label'); if(lab){lab.lastChild.textContent=' Show 95% confidence band (mean curve)';
   const l2=document.createElement('label');l2.className=lab.className;l2.innerHTML='<input type="checkbox" id="showPredBandCheck"> Show 95% prediction band (new points)';lab.after(l2)}
  const re=()=>{const c=ch();if(!window._lastFit||!c||!c.data.datasets.some(d=>d._isDynamicFit&&!isBand(d))){window.setStatus&&setStatus('Run a fit first, then the band will be drawn.');return}try{drawBands()}catch(e){console.warn('ps74',e)}};
  ci.addEventListener('change',re);$('showPredBandCheck').addEventListener('change',re);
 }
 if(document.readyState==='complete')init();else window.addEventListener('load',init);
 P.getFitModel=getModel;P.fitBand=bandModel;P.drawBands=drawBands;
 P.bump&&P.bump('v54',74,'Curve fit: statistically correct 95% confidence band and prediction band (delta method + Student-t) for all 15 fit types + custom; shared stats library');
})();
