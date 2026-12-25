/* ===== v21 step 12: Command palette (Ctrl+K) — type to find and run any menu command ===== */
(function(){
  const $=id=>document.getElementById(id);
  const mb=$('menubar'); if(!mb) return;
  const css=document.createElement('style');
  css.textContent='#psCP{position:fixed;inset:0;z-index:100000;background:rgba(0,0,0,.35);display:none;align-items:flex-start;justify-content:center;padding-top:12vh}'+
  '#psCP .box{width:min(460px,94vw);background:#fff;border:2px solid #3a9bbd;box-shadow:0 8px 24px rgba(0,0,0,.4);font:13px Arial,sans-serif;color:#111}'+
  '#psCP input{width:100%;box-sizing:border-box;border:0;border-bottom:1px solid #bbb;padding:9px 10px;font-size:14px;outline:none;min-height:0}'+
  '#psCP .lst{max-height:50vh;overflow:auto}#psCP .it{padding:7px 10px;cursor:pointer;display:flex;justify-content:space-between;gap:10px}'+
  '#psCP .it.on{background:#dcecfa}#psCP .it small{color:#666}#psCP .ft{padding:4px 10px;font-size:11px;color:#666;border-top:1px solid #ddd}';
  document.head.appendChild(css);
  const ov=document.createElement('div'); ov.id='psCP'; ov.setAttribute('role','dialog'); ov.setAttribute('aria-modal','true'); ov.setAttribute('aria-label','Command Palette');
  ov.innerHTML='<div class="box"><input id="cpQ" placeholder="Type a command…  (e.g. fit, peak, fill, export)" autocomplete="off"><div class="lst" id="cpL"></div><div class="ft">↑ ↓ choose · Enter run · Esc close · Ctrl+K opens this anywhere</div></div>';
  document.body.appendChild(ov);
  let cmds=null, shown=[], sel=0;
  const popOf=()=>[...document.body.children].filter(e=>e.style&&e.style.position==='fixed'&&(e.classList.contains('psPop')||e.style.zIndex==='99999'||e.style.zIndex==='100050')).pop();
  const isStubSkip=b=>!b||b.id==='psMoreBtn'||b.id==='psUniMoreBtn'||b.dataset.psSuperseded==='1'||b.dataset.en==='⌘ Commands'||/Commands/.test(b.textContent);
  function scan(){
    cmds=[]; const seen=new Set();
    mb.querySelectorAll('.m-item').forEach(item=>{
      const mBtn=item.querySelector(':scope > .m-btn');
      const menu=(mBtn&&mBtn.textContent.trim())||item.getAttribute('data-menu')||'Menu';
      item.querySelectorAll('.m-drop button:not(.ps-subtrig)').forEach(btn=>{
        const t=(btn.textContent||'').trim(); const k=menu+'\u0001'+t;
        if(t&&!seen.has(k)){ seen.add(k); cmds.push({menu,text:t,btnEl:btn}); }
      });
    });
    document.querySelectorAll('.ps-subdrop button:not(.ps-subtrig)').forEach(btn=>{
      const t=(btn.textContent||'').trim();
      const drop=btn.closest&&btn.closest('.ps-subdrop');
      const trigId=drop&&drop.id?drop.id.replace(/_drop$/,''):'';
      const trig=trigId?document.getElementById(trigId):null;
      const wrap=(trig&&trig.closest&&trig.closest('.m-item,.m-wrap'))||(btn.closest&&btn.closest('.m-item,.m-wrap'));
      const mb=wrap&&wrap.querySelector('.m-btn');
      const menu=(mb&&(mb.textContent||'').trim())||'Menu';
      const k=menu+'\u0001'+t;
      if(t&&!seen.has(k)){ seen.add(k); cmds.push({menu:menu,text:t,btnEl:btn}); }
    });
    document.querySelectorAll('#psProGroupsWrap .ps-pro-tile').forEach(btn=>{
      const t=(btn.getAttribute('data-title')||btn.textContent||'').replace(/\s+/g,' ').trim();
      const kw=(btn.getAttribute('title')||btn.dataset.kw||'').replace(/\s+/g,' ').trim();
      const k='Pro Suites\u0001'+t;
      if(t&&!seen.has(k)){ seen.add(k); cmds.push({menu:'Pro Suites',text:t,kw:kw,btnEl:btn}); }
    });
    mb.querySelectorAll('.m-stub').forEach(b=>{
      if(isStubSkip(b)) return;
      const menu=b.dataset.en||b.textContent; b.click(); const p=popOf();
      if(p){ [...p.children].forEach(d=>{ const t=(d.textContent||'').trim(); const k=menu+'\u0001'+t; if(t&&d.style.height!=='1px'&&!d.classList.contains('psPS')&&!seen.has(k)){ seen.add(k); cmds.push({menu,text:t}); } }); }
      document.dispatchEvent(new Event('ps-close-menus'));
      if(p&&p.isConnected) p.remove();
    });
  }
  function run(c){
    close();
    if(c.btnEl){ try{ c.btnEl.click(); }catch(_){} return; }
    const b=[...mb.querySelectorAll('.m-stub')].find(x=>!isStubSkip(x)&&(x.dataset.en||x.textContent)===c.menu); if(!b) return;
    b.click(); const p=popOf(); if(!p) return; const d=[...p.children].find(x=>(x.textContent||'').trim()===c.text);
    if(d){ d.click(); } else { document.dispatchEvent(new Event('ps-close-menus')); if(p.isConnected) p.remove(); }
  }
  function draw(){
    const q=$('cpQ').value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    shown=(cmds||[]).filter(c=>{ const s=(c.menu+' '+c.text+' '+(c.kw||'')).toLowerCase(); return q.every(w=>s.includes(w)); }).slice(0,40);
    if(sel>=shown.length) sel=0;
    $('cpL').innerHTML=shown.length?shown.map((c,i)=>'<div class="it'+(i===sel?' on':'')+'" data-i="'+i+'"><span>'+c.text.replace(/</g,'&lt;')+'</span><small>'+c.menu+'</small></div>').join(''):'<div class="it"><small>No matching command.</small></div>';
    $('cpL').querySelectorAll('.it[data-i]').forEach(el=>{ el.onclick=()=>run(shown[+el.dataset.i]); });
    const on=$('cpL').querySelector('.on'); if(on) on.scrollIntoView({block:'nearest'});
  }
  function open(){ if(!cmds) scan(); ov.style.display='flex'; $('cpQ').value=''; sel=0; draw(); $('cpQ').focus(); }
  function close(){ ov.style.display='none'; }
  ov.addEventListener('mousedown',e=>{ if(e.target===ov) close(); });
  $('cpQ').addEventListener('input',()=>{ sel=0; draw(); });
  $('cpQ').addEventListener('keydown',e=>{
    if(e.key==='ArrowDown'){ e.preventDefault(); sel=Math.min(shown.length-1,sel+1); draw(); }
    else if(e.key==='ArrowUp'){ e.preventDefault(); sel=Math.max(0,sel-1); draw(); }
    else if(e.key==='Enter'){ e.preventDefault(); if(shown[sel]) run(shown[sel]); }
    else if(e.key==='Escape'){ close(); }
  });
  window.PSCommandPalette={ list:()=>{ if(!cmds) scan(); return cmds; }, run };
  document.addEventListener('keydown',e=>{ if((e.ctrlKey||e.metaKey)&&!e.shiftKey&&!e.altKey&&e.key.toLowerCase()==='k'){ e.preventDefault(); open(); } });
  /* a small ⌘ button in the menu bar so touch screens can open it too */
  const b=document.createElement('button'); b.className='m-stub'; b.textContent='⌘ Commands'; b.title='Command palette (Ctrl+K)'; b.dataset.en='⌘ Commands';
  b.onclick=e=>{ e.stopPropagation(); if(window.PSSearchHub) PSSearchHub.open('all'); else open(); };
  const s=$('omSearch'); mb.insertBefore(b,s||null);
  /* rebuild the list whenever menus may have changed (after other scripts register items) */
  setTimeout(()=>{ cmds=null; },1500);
})();


/* ===== v21 step 15: Analysis › Nonparametric Tests (Mann–Whitney U, Wilcoxon signed-rank, Kruskal–Wallis, normality) ===== */
(function(){
  if(!window._psAnalysis) return;
  const lg=x=>{const c=[76.18009172947146,-86.50532032941677,24.01409824083091,-1.231739572450155,0.1208650973866179e-2,-0.5395239384953e-5];
    let y=x,t=x+5.5;t-=(x+0.5)*Math.log(t);let s=1.000000000190015;for(let j=0;j<6;j++)s+=c[j]/++y;return -t+Math.log(2.5066282746310005*s/x);};
  function gammaQ(a,x){ if(x<=0) return 1;
    if(x<a+1){let ap=a,sum=1/a,del=sum;for(let n=0;n<300;n++){ap++;del*=x/ap;sum+=del;if(Math.abs(del)<Math.abs(sum)*1e-12)break;}return 1-sum*Math.exp(-x+a*Math.log(x)-lg(a));}
    let b=x+1-a,c=1e300,d=1/b,h=d;for(let i=1;i<300;i++){const an=-i*(i-a);b+=2;d=an*d+b;if(Math.abs(d)<1e-300)d=1e-300;c=b+an/c;if(Math.abs(c)<1e-300)c=1e-300;d=1/d;const del=d*c;h*=del;if(Math.abs(del-1)<1e-12)break;}
    return Math.exp(-x+a*Math.log(x)-lg(a))*h; }
  const pNorm2=z=>gammaQ(0.5,z*z/2), pChi=(x,k)=>gammaQ(k/2,x/2);
  function ranks(v){ const idx=v.map((x,i)=>i).sort((a,b)=>v[a]-v[b]),r=new Array(v.length);let tie=0;
    for(let i=0;i<idx.length;){let j=i;while(j+1<idx.length&&v[idx[j+1]]===v[idx[i]])j++;const t=j-i+1,av=(i+j)/2+1;for(let k=i;k<=j;k++)r[idx[k]]=av;tie+=t**3-t;i=j+1;}
    return {r,tie}; }
  function mannWhitney(a,b){ const n1=a.length,n2=b.length,N=n1+n2,{r,tie}=ranks(a.concat(b));
    const R1=r.slice(0,n1).reduce((s,v)=>s+v,0),U1=R1-n1*(n1+1)/2,U=Math.min(U1,n1*n2-U1),mu=n1*n2/2;
    const sd=Math.sqrt(n1*n2/12*((N+1)-tie/(N*(N-1)))),z=sd>0?(Math.abs(U1-mu)-0.5)/sd:0;
    return {n1,n2,U,z:Math.max(0,z),p:sd>0?pNorm2(Math.max(0,z)):1}; }
  function wilcoxon(a,b){ const d=a.map((x,i)=>x-b[i]).filter(v=>v!==0),n=d.length; if(n<5) return null;
    const {r,tie}=ranks(d.map(Math.abs)),Wp=d.reduce((s,v,i)=>s+(v>0?r[i]:0),0),mu=n*(n+1)/4,sd=Math.sqrt(n*(n+1)*(2*n+1)/24-tie/48),z=(Math.abs(Wp-mu)-0.5)/sd;
    return {n,W:Math.min(Wp,n*(n+1)/2-Wp),z:Math.max(0,z),p:pNorm2(Math.max(0,z))}; }
  function kruskal(gs){ const all=[].concat(...gs),N=all.length,{r,tie}=ranks(all);let pos=0,H=0;
    gs.forEach(g=>{const R=r.slice(pos,pos+g.length).reduce((s,v)=>s+v,0);pos+=g.length;H+=R*R/g.length;});
    H=12/(N*(N+1))*H-3*(N+1);H/=1-tie/(N**3-N);return {N,k:gs.length,H,df:gs.length-1,p:pChi(H,gs.length-1)}; }
  function normality(v){ const n=v.length,m=mean(v);let m2=0,m3=0,m4=0;v.forEach(x=>{const d=x-m;m2+=d*d;m3+=d**3;m4+=d**4;});m2/=n;m3/=n;m4/=n;
    const sk=m3/Math.pow(m2,1.5),ku=m4/(m2*m2)-3,JB=n/6*(sk*sk+ku*ku/4);return {n,sk,ku,JB,p:pChi(JB,2)}; }
  const f=v=>(v===undefined||isNaN(v))?'—':String(+Number(v).toPrecision(5));
  const row=(k,v)=>`<div class="k">${k}</div><div class="v">${v}</div>`;
  const verdict=p=>p<0.05?'significant at α = 0.05':'not significant at α = 0.05';
  function dialog(){
    const opts=columns.map((c,i)=>`<label style="display:block;padding:2px 0"><input type="checkbox" class="npCol" value="${i}" ${c.type==='Y'?'checked':''}> ${psEsc(c.name)} — ${psEsc(c.longName)}</label>`).join('');
    showPrompt('Nonparametric Tests',`<label>Test<br><select class="num" style="width:100%" id="npTest">
      <option value="mw">Mann–Whitney U (2 independent columns)</option>
      <option value="wx">Wilcoxon signed-rank (2 paired columns)</option>
      <option value="kw">Kruskal–Wallis (3+ columns)</option>
      <option value="nm">Normality (Jarque–Bera, each column)</option></select></label><br><br>
      <div style="max-height:180px;overflow:auto;border:1px solid var(--border);border-radius:5px;padding:6px">${opts}</div>`,()=>{
      const t=document.getElementById('npTest').value,cis=[...document.querySelectorAll('.npCol:checked')].map(c=>+c.value);
      const need={mw:2,wx:2,kw:2,nm:1}[t]; if(cis.length<need){ showNotice('Nonparametric Tests','Select at least '+need+' column(s).'); return; }
      const gs=cis.map(ci=>numeric(columns[ci].values)),nm=ci=>columns[ci].name;
      if(gs.some(g=>g.length<3)){ showNotice('Nonparametric Tests','Each column needs at least 3 numeric values.'); return; }
      let html='',title='';
      if(t==='mw'){ const r=mannWhitney(gs[0],gs[1]); title='Mann–Whitney U: '+nm(cis[0])+' vs '+nm(cis[1]);
        html=row('n1 / n2',r.n1+' / '+r.n2)+row('U',f(r.U))+row('z (continuity-corrected)',f(r.z))+row('p-value (2-sided)',f(r.p))+row('Result',verdict(r.p)); }
      else if(t==='wx'){ const n=Math.min(gs[0].length,gs[1].length);
        const A=columns[cis[0]].values.map(parseFloat),B=columns[cis[1]].values.map(parseFloat),a=[],b=[];
        for(let i=0;i<A.length;i++) if(isFinite(A[i])&&isFinite(B[i])){a.push(A[i]);b.push(B[i]);}
        const r=wilcoxon(a,b); if(!r){ showNotice('Wilcoxon','Need at least 5 row-pairs with non-zero differences.'); return; }
        title='Wilcoxon signed-rank: '+nm(cis[0])+' vs '+nm(cis[1]); html=row('Pairs used',r.n)+row('W',f(r.W))+row('z',f(r.z))+row('p-value (2-sided)',f(r.p))+row('Result',verdict(r.p)); }
      else if(t==='kw'){ const r=kruskal(gs); title='Kruskal–Wallis ('+r.k+' groups)';
        html=row('Total N',r.N)+row('H',f(r.H))+row('df',r.df)+row('p-value',f(r.p))+row('Result',verdict(r.p)); }
      else { title='Normality (Jarque–Bera)'; html=cis.map((ci,i)=>{const r=normality(gs[i]);return `<div style="grid-column:1/-1;font-weight:bold;margin-top:4px">${nm(ci)} (n=${r.n})</div>`+row('Skewness',f(r.sk))+row('Excess kurtosis',f(r.ku))+row('JB',f(r.JB))+row('p-value',f(r.p))+row('Looks normal?',r.p<0.05?'No (rejected at 0.05)':'Not rejected');}).join(''); }
      showStub(title,`<div class="statgrid">${html}</div><p class="small">p-values use normal / chi-square approximations (tie-corrected); treat small samples (n &lt; 10) with caution.</p>`);
      setStatus(title+' done');
    });
  }
  window._psAnalysis.add('Nonparametric Tests…',dialog,true);
  window._psNP={mannWhitney,wilcoxon,kruskal,normality,gammaQ};
})();

/* ===== v21 step 16: Analysis › Multiple Linear Regression (coefficients, SE, t, p, R², F, predicted + residual columns) ===== */
(function(){
  if(!window._psAnalysis||!window._psHelpers) return;
  const H2=window._psHelpers, esc=x=>String(x).replace(/&/g,'&amp;').replace(/</g,'&lt;');
  const lg=x=>{const c=[76.18009172947146,-86.50532032941677,24.01409824083091,-1.231739572450155,0.1208650973866179e-2,-0.5395239384953e-5];
    let y=x,t=x+5.5;t-=(x+0.5)*Math.log(t);let s=1.000000000190015;for(let j=0;j<6;j++)s+=c[j]/++y;return -t+Math.log(2.5066282746310005*s/x);};
  function betacf(a,b,x){let qab=a+b,qap=a+1,qam=a-1,c=1,d=1-qab*x/qap;if(Math.abs(d)<1e-300)d=1e-300;d=1/d;let h=d;
    for(let m=1;m<300;m++){const m2=2*m;let aa=m*(b-m)*x/((qam+m2)*(a+m2));d=1+aa*d;if(Math.abs(d)<1e-300)d=1e-300;c=1+aa/c;if(Math.abs(c)<1e-300)c=1e-300;d=1/d;h*=d*c;
      aa=-(a+m)*(qab+m)*x/((a+m2)*(qap+m2));d=1+aa*d;if(Math.abs(d)<1e-300)d=1e-300;c=1+aa/c;if(Math.abs(c)<1e-300)c=1e-300;d=1/d;const del=d*c;h*=del;if(Math.abs(del-1)<1e-12)break;}return h;}
  function betaI(x,a,b){ if(x<=0) return 0; if(x>=1) return 1; const bt=Math.exp(lg(a+b)-lg(a)-lg(b)+a*Math.log(x)+b*Math.log(1-x));
    return x<(a+1)/(a+b+2)?bt*betacf(a,b,x)/a:1-bt*betacf(b,a,1-x)/b; }
  const pT=(t,df)=>betaI(df/(df+t*t),df/2,0.5), pF=(F,d1,d2)=>betaI(d2/(d2+d1*F),d2/2,d1/2);
  function invert(A){ const k=A.length,M=A.map((r,i)=>r.concat(Array.from({length:k},(_,j)=>i===j?1:0)));
    for(let c=0;c<k;c++){let pv=c;for(let r=c+1;r<k;r++)if(Math.abs(M[r][c])>Math.abs(M[pv][c]))pv=r;if(Math.abs(M[pv][c])<1e-12)return null;
      [M[c],M[pv]]=[M[pv],M[c]];const d=M[c][c];for(let j=0;j<2*k;j++)M[c][j]/=d;
      for(let r=0;r<k;r++)if(r!==c){const m=M[r][c];if(m)for(let j=0;j<2*k;j++)M[r][j]-=m*M[c][j];}}
    return M.map(r=>r.slice(k)); }
  function ols(X,y){ const n=X.length,k=X[0].length,A=Array.from({length:k},(_,i)=>Array.from({length:k},(_,j)=>X.reduce((s,r)=>s+r[i]*r[j],0)));
    const inv=invert(A); if(!inv) return null; const b=inv.map((r,i)=>r.reduce((s,v,j)=>s+v*X.reduce((q,row,t)=>q+row[j]*y[t],0),0));
    return {b,inv,n,k}; }
  function regress(X,y,intercept){ const o=ols(X,y); if(!o) return null; const {b,inv,n,k}=o,pred=X.map(r=>r.reduce((s,v,i)=>s+v*b[i],0));
    const my=y.reduce((s,v)=>s+v,0)/n,ssRes=y.reduce((s,v,i)=>s+(v-pred[i])**2,0),ssTot=y.reduce((s,v)=>s+(v-my)**2,0),dof=n-k;
    if(dof<1) return {tooFew:true};
    const s2=ssRes/dof,se=b.map((_,i)=>Math.sqrt(Math.max(0,inv[i][i]*s2))),r2=ssTot>0?1-ssRes/ssTot:1,dfm=intercept?k-1:k;
    const adj=1-(1-r2)*(intercept?(n-1)/dof:n/dof),F=dfm>0&&ssRes>0?((ssTot-ssRes)/dfm)/s2:NaN;
    return {b,se,t:b.map((v,i)=>v/se[i]),p:b.map((v,i)=>pT(v/se[i],dof)),pred,r2,adj,F,dfm,dof,rmse:Math.sqrt(s2),n,pF:isNaN(F)?NaN:pF(F,dfm,dof)}; }
  function dialog(){
    const yi=H2.cur(); if(yi<0){ setStatus('Select a column first.'); return; }
    const preds=columns.map((c,i)=>`<label style="display:block;padding:2px 0"><input type="checkbox" class="mrX" value="${i}" ${c.type==='X'?'checked':''}> ${esc(c.name+' — '+(c.longName||c.name))}</label>`).join('');
    showPrompt('Multiple Linear Regression',`<label>Response (Y)<br><select class="num" style="width:100%" id="mrY">${H2.opts(yi)}</select></label><br><br>
      <div class="small">Predictors (X):</div><div style="max-height:150px;overflow:auto;border:1px solid var(--border);border-radius:5px;padding:6px">${preds}</div><br>
      <label><input type="checkbox" id="mrInt" checked> Include intercept</label><br><label><input type="checkbox" id="mrCols" checked> Add predicted and residual columns</label>`,()=>{
      const y=+document.getElementById('mrY').value,xs=[...document.querySelectorAll('.mrX:checked')].map(c=>+c.value).filter(i=>i!==y),ic=document.getElementById('mrInt').checked;
      if(!xs.length){ showNotice('Regression','Tick at least one predictor column (other than the response).'); return; }
      const rows=[],X=[],Y=[];
      for(let r=0;r<numRows;r++){const yv=parseFloat(columns[y].values[r]),xv=xs.map(i=>parseFloat(columns[i].values[r]));
        if(isFinite(yv)&&xv.every(isFinite)){rows.push(r);Y.push(yv);X.push(ic?[1].concat(xv):xv);}}
      const res=regress(X,Y,ic);
      if(!res){ showNotice('Regression','Predictors are perfectly collinear (or constant) — remove one and retry.'); return; }
      if(res.tooFew){ showNotice('Regression','Not enough rows for that many predictors ('+X.length+' rows).'); return; }
      const names=(ic?['Intercept']:[]).concat(xs.map(i=>columns[i].name)),f=v=>isFinite(v)?String(+v.toPrecision(5)):'—';
      const tbl='<table style="border-collapse:collapse;font-size:12px;width:100%"><tr><th align="left">Term</th><th>Coef</th><th>Std err</th><th>t</th><th>p</th></tr>'+
        names.map((n,i)=>`<tr><td>${esc(n)}</td><td>${f(res.b[i])}</td><td>${f(res.se[i])}</td><td>${f(res.t[i])}</td><td>${res.p[i]<1e-4?res.p[i].toExponential(2):f(res.p[i])}</td></tr>`).join('')+'</table>';
      showStub('Multiple Linear Regression — '+esc(columns[y].name),tbl+`<div class="statgrid" style="margin-top:8px"><div class="k">n / dof</div><div class="v">${res.n} / ${res.dof}</div><div class="k">R² / adj. R²</div><div class="v">${f(res.r2)} / ${f(res.adj)}</div><div class="k">F (p)</div><div class="v">${f(res.F)} (${res.pF<1e-4?res.pF.toExponential(2):f(res.pF)})</div><div class="k">RMSE</div><div class="v">${f(res.rmse)}</div></div>`);
      if(document.getElementById('mrCols').checked){ const pc=new Array(numRows).fill(''),rc=new Array(numRows).fill('');
        rows.forEach((r,i)=>{pc[r]=res.pred[i].toFixed(5);rc[r]=(Y[i]-res.pred[i]).toFixed(5);});
        H2.addCols([['Predicted('+columns[y].name+')',pc],['Residual('+columns[y].name+')',rc]],'Regression done: R² = '+f(res.r2)+' — predicted and residual columns added.'); }
      else setStatus('Regression done: R² = '+f(res.r2));
    });
  }
  window._psAnalysis.add('Multiple Linear Regression…',dialog);
  window._psReg={regress,pT,pF};
})();

/* ===== v21 step 17: Analysis › Distribution Fit (Normal, Log-normal, Exponential, Weibull) with AIC, KS test and histogram table ===== */
(function(){
  if(!window._psAnalysis||!window._psHelpers||!window._psNP) return;
  const H2=window._psHelpers, Q=window._psNP.gammaQ, esc=x=>String(x).replace(/&/g,'&amp;').replace(/</g,'&lt;');
  const Phi=z=>z>=0?1-0.5*Q(0.5,z*z/2):0.5*Q(0.5,z*z/2);
  const DISTS={
    normal:{name:'Normal',ok:()=>true,fit:v=>{const m=mean(v),s=Math.sqrt(v.reduce((a,x)=>a+(x-m)**2,0)/v.length);return {p:[m,s],names:['μ','σ']};},
      pdf:(p,x)=>Math.exp(-0.5*((x-p[0])/p[1])**2)/(p[1]*Math.sqrt(2*Math.PI)),cdf:(p,x)=>Phi((x-p[0])/p[1])},
    lognormal:{name:'Log-normal',ok:v=>v.every(x=>x>0),fit:v=>{const l=v.map(Math.log),m=mean(l),s=Math.sqrt(l.reduce((a,x)=>a+(x-m)**2,0)/l.length);return {p:[m,s],names:['μ(ln)','σ(ln)']};},
      pdf:(p,x)=>x>0?Math.exp(-0.5*((Math.log(x)-p[0])/p[1])**2)/(x*p[1]*Math.sqrt(2*Math.PI)):0,cdf:(p,x)=>x>0?Phi((Math.log(x)-p[0])/p[1]):0},
    exponential:{name:'Exponential',ok:v=>v.every(x=>x>=0),fit:v=>({p:[1/mean(v)],names:['λ']}),pdf:(p,x)=>x>=0?p[0]*Math.exp(-p[0]*x):0,cdf:(p,x)=>x>=0?1-Math.exp(-p[0]*x):0},
    weibull:{name:'Weibull',ok:v=>v.every(x=>x>0),fit:v=>{const l=v.map(Math.log),ml=mean(l);
        const g=k=>{let a=0,b=0;v.forEach((x,i)=>{const w=Math.pow(x,k);a+=w*l[i];b+=w;});return a/b-1/k-ml;};
        let lo=0.05,hi=60;for(let i=0;i<200;i++){const mid=(lo+hi)/2;if(g(mid)>0)hi=mid;else lo=mid;}const k=(lo+hi)/2,lam=Math.pow(v.reduce((a,x)=>a+Math.pow(x,k),0)/v.length,1/k);return {p:[k,lam],names:['k','λ']};},
      pdf:(p,x)=>x>=0?(p[0]/p[1])*Math.pow(x/p[1],p[0]-1)*Math.exp(-Math.pow(x/p[1],p[0])):0,cdf:(p,x)=>x>=0?1-Math.exp(-Math.pow(x/p[1],p[0])):0}
  };
  function ksP(D,n){ const l=(Math.sqrt(n)+0.12+0.11/Math.sqrt(n))*D;if(l<0.2)return 1;let s=0;for(let j=1;j<100;j++){const t=2*(j%2?1:-1)*Math.exp(-2*j*j*l*l);s+=t;if(Math.abs(t)<1e-12)break;}return Math.min(1,Math.max(0,s)); }
  function fitAll(v){ const n=v.length,sorted=[...v].sort((a,b)=>a-b),out=[];
    Object.keys(DISTS).forEach(key=>{const d=DISTS[key]; if(!d.ok(v)) return; const f=d.fit(v); if(f.p.some(x=>!isFinite(x)||x<=0&&f.names.length&&key!=='normal'&&x<=0&&false)) return;
      let ll=0;v.forEach(x=>{ll+=Math.log(Math.max(d.pdf(f.p,x),1e-300));});
      let D=0;sorted.forEach((x,i)=>{const c=d.cdf(f.p,x);D=Math.max(D,Math.abs(c-i/n),Math.abs(c-(i+1)/n));});
      out.push({key,name:d.name,params:f.p,names:f.names,ll,aic:2*f.p.length-2*ll,D,p:ksP(D,n)});});
    return out.sort((a,b)=>a.aic-b.aic); }
  function dialog(){
    const yi=H2.cur(); if(yi<0){ setStatus('Select a column first.'); return; }
    showPrompt('Distribution Fit',`<label>Data column<br><select class="num" style="width:100%" id="dfY">${H2.opts(yi)}</select></label><br><br>
      <label>Histogram bins (0 = automatic)<br><input class="num" type="number" id="dfBins" min="0" max="200" value="0" style="width:100%"></label><br><br>
      <label><input type="checkbox" id="dfWrite" checked> Write histogram table (bin centre, count, density, best-fit pdf) to the worksheet</label>`,()=>{
      const ci=+document.getElementById('dfY').value,v=numeric(columns[ci].values); if(v.length<8){ showNotice('Distribution Fit','Need at least 8 numeric values.'); return; }
      const res=fitAll(v); if(!res.length){ showNotice('Distribution Fit','No distribution could be fitted to this data.'); return; }
      const f=x=>String(+Number(x).toPrecision(5));
      const tbl='<table style="border-collapse:collapse;font-size:12px;width:100%"><tr><th align="left">Distribution</th><th>Parameters</th><th>AIC</th><th>KS D</th><th>KS p</th></tr>'+
        res.map((r,i)=>`<tr${i?'':' style="font-weight:bold"'}><td>${esc(r.name)}${i?'':' ★'}</td><td>${r.names.map((n,j)=>n+'='+f(r.params[j])).join(', ')}</td><td>${f(r.aic)}</td><td>${f(r.D)}</td><td>${f(r.p)}</td></tr>`).join('')+'</table>';
      showStub('Distribution Fit — '+esc(columns[ci].name)+' (n='+v.length+')',tbl+'<p class="small">★ = lowest AIC. KS p-values are optimistic because the parameters were estimated from the same data.</p>');
      if(document.getElementById('dfWrite').checked){ const best=res[0],d=DISTS[best.key],mn=__psMin([...v]),mx=__psMax([...v]);
        let k=+document.getElementById('dfBins').value||Math.ceil(Math.log2(v.length)+1);k=Math.max(2,Math.min(200,k));const w=(mx-mn)/k||1,cnt=new Array(k).fill(0);
        v.forEach(x=>{cnt[Math.min(k-1,Math.floor((x-mn)/w))]++;});const cen=cnt.map((_,i)=>mn+(i+0.5)*w);
        H2.addCols([['Bin centre',cen.map(x=>+x.toPrecision(6)),'X'],['Count',cnt],['Density',cnt.map(c=>+(c/(v.length*w)).toPrecision(6))],['Fit pdf ('+best.name+')',cen.map(x=>+d.pdf(best.params,x).toPrecision(6))]],'Best fit: '+best.name+' — histogram table added (plot Density and Fit pdf vs Bin centre).'); }
      else setStatus('Best fit: '+res[0].name);
    });
  }
  window._psAnalysis.add('Distribution Fit…',dialog);
  window._psDist={fitAll};
})();

/* ===== v21 step 18: Analysis › Pairwise Comparisons (Welch t or Dunn, with Bonferroni / Holm / Benjamini–Hochberg correction) ===== */
(function(){
  if(!window._psAnalysis||!window._psReg||!window._psNP) return;
  const Q=window._psNP.gammaQ, esc=x=>String(x).replace(/&/g,'&amp;').replace(/</g,'&lt;');
  function rankAll(v){ const idx=v.map((_,i)=>i).sort((a,b)=>v[a]-v[b]),r=new Array(v.length);let tie=0;
    for(let i=0;i<idx.length;){let j=i;while(j+1<idx.length&&v[idx[j+1]]===v[idx[i]])j++;const t=j-i+1;for(let k=i;k<=j;k++)r[idx[k]]=(i+j)/2+1;tie+=t**3-t;i=j+1;}return {r,tie}; }
  function adjust(ps,method){ const m=ps.length,ord=ps.map((p,i)=>i).sort((a,b)=>ps[a]-ps[b]),out=new Array(m);
    if(method==='bonf'){ ps.forEach((p,i)=>out[i]=Math.min(1,p*m)); }
    else if(method==='holm'){ let run=0;ord.forEach((i,k)=>{run=Math.max(run,(m-k)*ps[i]);out[i]=Math.min(1,run);}); }
    else if(method==='bh'){ let run=1;for(let k=m-1;k>=0;k--){const i=ord[k];run=Math.min(run,ps[i]*m/(k+1));out[i]=Math.min(1,run);} }
    else ps.forEach((p,i)=>out[i]=p);
    return out; }
  function pairwise(groups,test,method){ const k=groups.length,rows=[];
    let R=null,N=0,tie=0,pos=[];
    if(test==='dunn'){ const all=[].concat(...groups);N=all.length;const rk=rankAll(all);tie=rk.tie;let p=0;pos=groups.map(g=>{const s=rk.r.slice(p,p+g.length).reduce((a,b)=>a+b,0)/g.length;p+=g.length;return s;}); }
    for(let i=0;i<k;i++)for(let j=i+1;j<k;j++){ const a=groups[i],b=groups[j];let stat,p,diff;
      if(test==='welch'){ const ma=mean(a),mb=mean(b),va=stdev(a)**2/a.length,vb=stdev(b)**2/b.length;diff=ma-mb;stat=diff/Math.sqrt(va+vb);
        const df=(va+vb)**2/(va*va/(a.length-1)+vb*vb/(b.length-1));p=window._psReg.pT(stat,df); }
      else { diff=pos[i]-pos[j];const sd=Math.sqrt(Math.max(1e-300,(N*(N+1)/12-tie/(12*(N-1)))*(1/a.length+1/b.length)));stat=diff/sd;p=Q(0.5,stat*stat/2); }
      rows.push({i,j,diff,stat,p}); }
    const adj=adjust(rows.map(r=>r.p),method);rows.forEach((r,q)=>r.padj=adj[q]);return rows; }
  function dialog(){
    const opts=columns.map((c,i)=>`<label style="display:block;padding:2px 0"><input type="checkbox" class="pwCol" value="${i}" ${c.type==='Y'?'checked':''}> ${esc(c.name+' — '+(c.longName||c.name))}</label>`).join('');
    showPrompt('Pairwise Comparisons (post-hoc)',`<div style="max-height:150px;overflow:auto;border:1px solid var(--border);border-radius:5px;padding:6px">${opts}</div><br>
      <label>Test<br><select class="num" style="width:100%" id="pwTest"><option value="welch">Welch t-test on means</option><option value="dunn">Dunn test on ranks (after Kruskal–Wallis)</option></select></label><br><br>
      <label>p-value correction<br><select class="num" style="width:100%" id="pwAdj"><option value="holm">Holm</option><option value="bonf">Bonferroni</option><option value="bh">Benjamini–Hochberg (FDR)</option><option value="none">None</option></select></label>`,()=>{
      const cis=[...document.querySelectorAll('.pwCol:checked')].map(c=>+c.value); if(cis.length<3){ showNotice('Pairwise','Select at least 3 columns (use the t-Test for two).'); return; }
      const gs=cis.map(ci=>numeric(columns[ci].values)); if(gs.some(g=>g.length<3)){ showNotice('Pairwise','Each column needs at least 3 numeric values.'); return; }
      const test=document.getElementById('pwTest').value,meth=document.getElementById('pwAdj').value,rows=pairwise(gs,test,meth);
      const f=x=>String(+Number(x).toPrecision(4)),fp=p=>p<1e-4?p.toExponential(2):f(p);
      showStub('Pairwise Comparisons — '+(test==='welch'?'Welch t':'Dunn'),'<table style="border-collapse:collapse;font-size:12px;width:100%"><tr><th align="left">Pair</th><th>'+(test==='welch'?'Mean diff':'Rank-mean diff')+'</th><th>'+(test==='welch'?'t':'z')+'</th><th>p</th><th>p adj</th><th></th></tr>'+
        rows.map(r=>`<tr><td>${esc(columns[cis[r.i]].name)} vs ${esc(columns[cis[r.j]].name)}</td><td>${f(r.diff)}</td><td>${f(r.stat)}</td><td>${fp(r.p)}</td><td>${fp(r.padj)}</td><td>${r.padj<0.001?'***':r.padj<0.01?'**':r.padj<0.05?'*':'ns'}</td></tr>`).join('')+'</table><p class="small">'+rows.length+' comparisons; * p&lt;0.05, ** p&lt;0.01, *** p&lt;0.001 (adjusted).</p>');
      setStatus('Pairwise comparisons done ('+rows.length+' pairs)');
    });
  }
  window._psAnalysis.add('Pairwise Comparisons (post-hoc)…',dialog);
  window._psPW={pairwise,adjust};
})();

/* ===== v21 step 19: Analysis › Summary Statistics — many columns at once (n, mean, SD, SEM, 95% CI, median, IQR, skew, kurtosis, min, max) ===== */
(function(){
  if(!window._psAnalysis||!window._psHelpers||!window._psReg) return;
  const H2=window._psHelpers, esc=x=>String(x).replace(/&/g,'&amp;').replace(/</g,'&lt;');
  function tCrit(df){ let lo=0,hi=200;for(let i=0;i<80;i++){const m=(lo+hi)/2;if(window._psReg.pT(m,df)>0.05)lo=m;else hi=m;}return (lo+hi)/2; }
  function summarize(v){ const n=v.length,m=mean(v),sd=n>1?stdev(v):NaN,sem=sd/Math.sqrt(n),tc=n>1?tCrit(n-1):NaN;
    let m2=0,m3=0,m4=0;v.forEach(x=>{const d=x-m;m2+=d*d;m3+=d**3;m4+=d**4;});m2/=n;m3/=n;m4/=n;
    const med=median(v),mad=median(v.map(x=>Math.abs(x-med)));
    return {n,mean:m,sd,sem,ciLo:m-tc*sem,ciHi:m+tc*sem,median:med,q1:quantile(v,0.25),q3:quantile(v,0.75),mad,
      skew:(n>2&&m2>0)?(m3/Math.pow(m2,1.5))*Math.sqrt(n*(n-1))/(n-2):NaN,kurt:(n>3&&m2>0)?((n-1)/((n-2)*(n-3)))*((n+1)*(m4/(m2*m2)-3)+6):NaN,min:__psMin([...v]),max:__psMax([...v]),range:__psMax([...v])-__psMin([...v]),sum:v.reduce((a,b)=>a+b,0),
      cv:m!==0?sd/Math.abs(m):NaN}; }
  const KEYS=[['n','N'],['mean','Mean'],['sd','SD'],['sem','SEM'],['ciLo','95% CI low'],['ciHi','95% CI high'],['median','Median'],['q1','Q1'],['q3','Q3'],['mad','MAD'],['skew','Skewness'],['kurt','Ex. kurtosis'],['min','Min'],['max','Max'],['range','Range'],['sum','Sum'],['cv','CV']];
  function dialog(){
    const opts=columns.map((c,i)=>`<label style="display:block;padding:2px 0"><input type="checkbox" class="ssCol" value="${i}" ${c.type==='Y'?'checked':''}> ${esc(c.name+' — '+(c.longName||c.name))}</label>`).join('');
    showPrompt('Summary Statistics',`<div style="max-height:180px;overflow:auto;border:1px solid var(--border);border-radius:5px;padding:6px">${opts}</div><br>
      <label><input type="checkbox" id="ssWrite"> Also write the summary table into new worksheet columns</label>`,()=>{
      const cis=[...document.querySelectorAll('.ssCol:checked')].map(c=>+c.value).filter(ci=>numeric(columns[ci].values).length>=2);
      if(!cis.length){ showNotice('Summary Statistics','Select at least one column with 2+ numeric values.'); return; }
      const S=cis.map(ci=>summarize(numeric(columns[ci].values))),f=x=>isFinite(x)?String(+Number(x).toPrecision(5)):'—';
      showStub('Summary Statistics','<div style="overflow:auto"><table style="border-collapse:collapse;font-size:12px"><tr><th align="left">Statistic</th>'+cis.map(ci=>'<th style="padding:0 8px">'+esc(columns[ci].name)+'</th>').join('')+'</tr>'+
        KEYS.map(([k,l])=>`<tr><td>${l}</td>${S.map(s=>'<td style="padding:0 8px;text-align:right">'+f(s[k])+'</td>').join('')}</tr>`).join('')+'</table></div>');
      if(document.getElementById('ssWrite').checked){ const labels=KEYS.map(k=>k[1]);
        H2.addCols([['Statistic',labels,'X']].concat(cis.map((ci,i)=>[columns[ci].name+' summary',KEYS.map(([k])=>isFinite(S[i][k])?+S[i][k].toPrecision(6):'')])),'Summary table written to '+(cis.length+1)+' new columns.'); }
      else setStatus('Summary statistics for '+cis.length+' column(s)');
    });
  }
  window._psAnalysis.add('Summary Statistics (multi-column)…',dialog);
  window._psSum={summarize};
})();

/* ===== v21 step 20: Analysis › Correlation with p-values — Pearson, Spearman and Kendall tau-b, matrix + significance ===== */
(function(){
  if(!window._psAnalysis||!window._psReg||!window._psNP) return;
  const esc=x=>String(x).replace(/&/g,'&amp;').replace(/</g,'&lt;'), Q=window._psNP.gammaQ;
  function rk(v){ const idx=v.map((_,i)=>i).sort((a,b)=>v[a]-v[b]),r=new Array(v.length);for(let i=0;i<idx.length;){let j=i;while(j+1<idx.length&&v[idx[j+1]]===v[idx[i]])j++;for(let k=i;k<=j;k++)r[idx[k]]=(i+j)/2+1;i=j+1;}return r; }
  function pearson(x,y){ const n=x.length,mx=mean(x),my=mean(y);let sxy=0,sxx=0,syy=0;for(let i=0;i<n;i++){sxy+=(x[i]-mx)*(y[i]-my);sxx+=(x[i]-mx)**2;syy+=(y[i]-my)**2;}
    const r=sxx>0&&syy>0?sxy/Math.sqrt(sxx*syy):NaN;if(!isFinite(r)||n<3)return {r:NaN,p:NaN,n};
    const t=r*Math.sqrt((n-2)/Math.max(1e-300,1-r*r));return {r,p:Math.abs(r)>=1?0:window._psReg.pT(t,n-2),n}; }
  function spearman(x,y){ const o=pearson(rk(x),rk(y));return o; }
  function kendall(x,y){ const n=x.length;let c=0,d=0,tx=0,ty=0;for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){const a=Math.sign(x[i]-x[j]),b=Math.sign(y[i]-y[j]);
      if(a*b>0)c++;else if(a*b<0)d++;else{if(a!==0)tx++;if(b!==0)ty++;}}
    const den=Math.sqrt((c+d+tx)*(c+d+ty));const tau=den>0?(c-d)/den:NaN;if(!isFinite(tau)||n<4)return {r:NaN,p:NaN,n};
    const sd=Math.sqrt(2*(2*n+5)/(9*n*(n-1)));return {r:tau,p:Q(0.5,(tau/sd)**2/2),n}; }
  function matrix(cols,method){ const fn={pearson,spearman,kendall}[method],k=cols.length,R=[];
    for(let i=0;i<k;i++){R.push([]);for(let j=0;j<k;j++){ if(i===j){R[i].push({r:1,p:0,n:cols[i].filter(isFinite).length});continue;}
      const x=[],y=[];for(let t=0;t<cols[i].length;t++){if(isFinite(cols[i][t])&&isFinite(cols[j][t])){x.push(cols[i][t]);y.push(cols[j][t]);}}R[i].push(fn(x,y));}}
    return R; }
  function dialog(){
    const opts=columns.map((c,i)=>`<label style="display:block;padding:2px 0"><input type="checkbox" class="crCol" value="${i}" ${c.type==='Y'?'checked':''}> ${esc(c.name+' — '+(c.longName||c.name))}</label>`).join('');
    showPrompt('Correlation with p-values',`<div style="max-height:170px;overflow:auto;border:1px solid var(--border);border-radius:5px;padding:6px">${opts}</div><br>
      <label>Method<br><select class="num" style="width:100%" id="crM"><option value="pearson">Pearson r (linear)</option><option value="spearman">Spearman ρ (rank)</option><option value="kendall">Kendall τ-b (rank, ties-aware)</option></select></label>`,()=>{
      const cis=[...document.querySelectorAll('.crCol:checked')].map(c=>+c.value); if(cis.length<2){ showNotice('Correlation','Select at least 2 columns.'); return; }
      const cols=cis.map(ci=>columns[ci].values.map(parseFloat)),m=document.getElementById('crM').value,R=matrix(cols,m);
      const col=r=>{ if(!isFinite(r))return ''; const a=Math.min(1,Math.abs(r)); return r>0?`rgba(15,92,140,${(a*0.55).toFixed(2)})`:`rgba(164,55,47,${(a*0.55).toFixed(2)})`; };
      const star=p=>p<0.001?'***':p<0.01?'**':p<0.05?'*':'';
      let html='<div style="overflow:auto"><table style="border-collapse:collapse;font-size:12px"><tr><th></th>'+cis.map(ci=>`<th style="padding:3px 8px">${esc(columns[ci].name)}</th>`).join('')+'</tr>';
      R.forEach((row,i)=>{html+=`<tr><th style="padding:3px 8px">${esc(columns[cis[i]].name)}</th>`+row.map((c,j)=>`<td style="padding:3px 8px;text-align:center;background:${i===j?'transparent':col(c.r)}" title="n=${c.n}, p=${isFinite(c.p)?c.p.toExponential(2):'—'}">${i===j?'1':isFinite(c.r)?c.r.toFixed(3)+star(c.p):'—'}</td>`).join('')+'</tr>';});
      html+='</table></div><p class="small">* p&lt;0.05, ** p&lt;0.01, *** p&lt;0.001 (uncorrected, 2-sided). Rows with a gap in either column are skipped pairwise. Hover a cell for n and exact p.</p>';
      showStub('Correlation matrix — '+({pearson:'Pearson',spearman:'Spearman',kendall:'Kendall τ-b'})[m],html);
      setStatus('Correlation matrix computed for '+cis.length+' columns');
    });
  }
  window._psAnalysis.add('Correlation with p-values…',dialog);
  window._psCor={pearson,spearman,kendall,matrix};
})();

/* ===== v21 step 21: Analysis › Rolling & Cumulative Columns (rolling mean/SD/min/max/median/sum, cumulative sum/max/min/product, difference, % change, lag) ===== */
(function(){
  if(!window._psAnalysis||!window._psHelpers) return;
  const H2=window._psHelpers;
  const ROLL={mean:a=>mean(a),sd:a=>a.length>1?stdev(a):NaN,min:a=>__psMin([...a]),max:a=>__psMax([...a]),median:a=>median(a),sum:a=>a.reduce((s,v)=>s+v,0)};
  function transform(v,op,w,center){
    const n=v.length,out=new Array(n).fill('');
    if(ROLL[op]){ for(let i=0;i<n;i++){ if(!isFinite(v[i])) continue;
        const lo=center?i-Math.floor(w/2):i-w+1,hi=center?lo+w-1:i,win=[];
        for(let j=Math.max(0,lo);j<=Math.min(n-1,hi);j++) if(isFinite(v[j])) win.push(v[j]);
        if(win.length>=Math.min(w,Math.max(2,Math.ceil(w/2)))){ const r=ROLL[op](win); if(isFinite(r)) out[i]=+r.toPrecision(8); } } return out; }
    let acc=null,prev=null;
    for(let i=0;i<n;i++){ const x=v[i]; if(!isFinite(x)) continue;
      if(op==='cumsum'){acc=(acc||0)+x;out[i]=+acc.toPrecision(10);}
      else if(op==='cummax'){acc=acc===null?x:Math.max(acc,x);out[i]=acc;}
      else if(op==='cummin'){acc=acc===null?x:Math.min(acc,x);out[i]=acc;}
      else if(op==='cumprod'){acc=(acc===null?1:acc)*x;out[i]=+acc.toPrecision(10);}
      else if(op==='diff'){ if(prev!==null) out[i]=+(x-prev).toPrecision(10); prev=x; }
      else if(op==='pct'){ if(prev!==null&&prev!==0) out[i]=+((x-prev)/Math.abs(prev)*100).toPrecision(8); prev=x; }
      else if(op==='lag'){ const j=i-w; if(j>=0&&isFinite(v[j])) out[i]=v[j]; }
      else if(op==='cummean'){ acc=(acc||{s:0,c:0}); acc.s+=x; acc.c++; out[i]=+(acc.s/acc.c).toPrecision(8); } }
    return out; }
  function dialog(){
    const yi=H2.cur(); if(yi<0){ setStatus('Select a column first.'); return; }
    showPrompt('Rolling & Cumulative Columns',`<label>Source column<br><select class="num" style="width:100%" id="rcY">${H2.opts(yi)}</select></label><br><br>
      <label>Operation<br><select class="num" style="width:100%" id="rcOp">
        <optgroup label="Rolling window"><option value="mean">Rolling mean</option><option value="sd">Rolling SD</option><option value="min">Rolling min</option><option value="max">Rolling max</option><option value="median">Rolling median</option><option value="sum">Rolling sum</option></optgroup>
        <optgroup label="Cumulative"><option value="cumsum">Cumulative sum</option><option value="cummean">Cumulative mean</option><option value="cummax">Cumulative max</option><option value="cummin">Cumulative min</option><option value="cumprod">Cumulative product</option></optgroup>
        <optgroup label="Row-to-row"><option value="diff">Difference (Y[i] − Y[i−1])</option><option value="pct">Percent change</option><option value="lag">Lag (shift down by N rows)</option></optgroup></select></label><br><br>
      <label>Window / lag size (rolling and lag only)<br><input class="num" type="number" id="rcW" min="1" max="1000" value="5" style="width:100%"></label><br><br>
      <label><input type="checkbox" id="rcC"> Centered window (rolling only; default is trailing)</label>`,()=>{
      const ci=+document.getElementById('rcY').value,op=document.getElementById('rcOp').value,w=Math.max(1,Math.min(1000,+document.getElementById('rcW').value||5)),c=document.getElementById('rcC').checked;
      const v=columns[ci].values.map(parseFloat); if(v.filter(isFinite).length<2){ showNotice('Rolling & Cumulative','The column needs at least 2 numeric values.'); return; }
      const label={mean:'rolling mean',sd:'rolling SD',min:'rolling min',max:'rolling max',median:'rolling median',sum:'rolling sum',cumsum:'cumulative sum',cummean:'cumulative mean',cummax:'cumulative max',cummin:'cumulative min',cumprod:'cumulative product',diff:'difference',pct:'% change',lag:'lag'}[op];
      const out=transform(v,op,w,c);
      H2.addCols([[(columns[ci].longName||columns[ci].name)+' ('+label+(ROLL[op]||op==='lag'?', '+w:'')+')',out]],'Added '+label+' column for '+columns[ci].name+'.');
    });
  }
  window._psAnalysis.add('Rolling & Cumulative Columns…',dialog);
  window._psRoll={transform};
})();

/* ===== v21 step 22: Analysis › Data Cleaning — fill missing values, remove duplicate rows, clip outliers, rank, standardize ===== */
(function(){
  if(!window._psAnalysis||!window._psHelpers) return;
  const H2=window._psHelpers;
  function fillMissing(v,method,xv){
    const n=v.length,out=v.slice(),ok=v.map(isFinite),idx=[];for(let i=0;i<n;i++)if(ok[i])idx.push(i);
    if(!idx.length) return out; const mu=idx.reduce((s,i)=>s+v[i],0)/idx.length;
    const md=(()=>{const a=idx.map(i=>v[i]).sort((p,q)=>p-q),m=Math.floor(a.length/2);return a.length%2?a[m]:(a[m-1]+a[m])/2;})();
    for(let i=0;i<n;i++){ if(ok[i]) continue;
      if(method==='mean') out[i]=mu; else if(method==='median') out[i]=md; else if(method==='zero') out[i]=0;
      else if(method==='prev'){ let j=i-1;while(j>=0&&!ok[j])j--; out[i]=j>=0?v[j]:NaN; }
      else if(method==='next'){ let j=i+1;while(j<n&&!ok[j])j++; out[i]=j<n?v[j]:NaN; }
      else { let a=i-1,b=i+1;while(a>=0&&!ok[a])a--;while(b<n&&!ok[b])b++;
        if(a>=0&&b<n){ const xa=xv?xv[a]:a,xb=xv?xv[b]:b,xi=xv?xv[i]:i,t=(xb===xa)?0:(xi-xa)/(xb-xa); out[i]=v[a]+t*(v[b]-v[a]); } else out[i]=NaN; } }
    return out; }
  function clipOutliers(v,k,mode){ const a=v.filter(isFinite).sort((x,y)=>x-y); if(a.length<4) return v.slice();
    const q=p=>{const pos=(a.length-1)*p,b=Math.floor(pos);return a[b+1]!==undefined?a[b]+(pos-b)*(a[b+1]-a[b]):a[b];},q1=q(0.25),q3=q(0.75),lo=q1-k*(q3-q1),hi=q3+k*(q3-q1);
    return v.map(x=>!isFinite(x)?x:(x<lo||x>hi)?(mode==='clip'?Math.min(hi,Math.max(lo,x)):NaN):x); }
  function rankCol(v,dir){ const idx=v.map((x,i)=>i).filter(i=>isFinite(v[i])).sort((a,b)=>dir*(v[a]-v[b])),out=new Array(v.length).fill(NaN);
    for(let i=0;i<idx.length;){let j=i;while(j+1<idx.length&&v[idx[j+1]]===v[idx[i]])j++;for(let k=i;k<=j;k++)out[idx[k]]=(i+j)/2+1;i=j+1;}return out; }
  function standardize(v){ const a=v.filter(isFinite),m=mean(a),s=stdev(a)||1;return v.map(x=>isFinite(x)?(x-m)/s:NaN); }
  const fmt=a=>a.map(x=>isFinite(x)?+(+x).toPrecision(8):'');
  function dialog(){
    const yi=H2.cur(); if(yi<0){ setStatus('Select a column first.'); return; }
    showPrompt('Data Cleaning',`<label>Column<br><select class="num" style="width:100%" id="dcY">${H2.opts(yi)}</select></label><br><br>
      <label>Action<br><select class="num" style="width:100%" id="dcOp">
        <option value="fill">Fill missing values → new column</option><option value="clip">Clip outliers to IQR fences → new column</option><option value="drop">Blank out outliers (IQR rule) → new column</option>
        <option value="rank">Rank (1 = smallest) → new column</option><option value="rankd">Rank (1 = largest) → new column</option><option value="z">Standardize (z-score) → new column</option>
        <option value="dups">Delete duplicate rows (all columns identical) — edits the sheet</option></select></label><br><br>
      <label>Fill method (for “fill”)<br><select class="num" style="width:100%" id="dcFill"><option value="interp">Linear interpolation</option><option value="prev">Previous value</option><option value="next">Next value</option><option value="mean">Column mean</option><option value="median">Column median</option><option value="zero">Zero</option></select></label><br><br>
      <label>IQR multiplier (for outlier actions)<br><input class="num" type="number" id="dcK" value="1.5" step="0.5" min="0.5" style="width:100%"></label>`,()=>{
      const ci=+document.getElementById('dcY').value,op=document.getElementById('dcOp').value,v=columns[ci].values.map(parseFloat),nm=columns[ci].longName||columns[ci].name;
      if(op==='dups'){ const seen=new Set(),keep=[];
        for(let r=0;r<numRows;r++){ const key=columns.map(c=>String(c.values[r]??'')).join('\u0001'); const blank=columns.every(c=>String(c.values[r]??'')===''); if(blank){keep.push(r);continue;} if(!seen.has(key)){seen.add(key);keep.push(r);} }
        const removed=numRows-keep.length; if(!removed){ showNotice('Data Cleaning','No duplicate rows found.'); return; }
        snapshotState(); columns.forEach(c=>{ c.values=keep.map(r=>c.values[r]); while(c.values.length<numRows) c.values.push(''); }); renderSheet(); scheduleAutosave(); setStatus('Removed '+removed+' duplicate row(s) (rows shifted up; undo with Ctrl+Z).'); return; }
      if(v.filter(isFinite).length<2){ showNotice('Data Cleaning','The column needs at least 2 numeric values.'); return; }
      const k=+document.getElementById('dcK').value||1.5; let out,label;
      if(op==='fill'){ const xi=H2.xcol(ci),xv=xi>=0?columns[xi].values.map(parseFloat):null; out=fillMissing(v,document.getElementById('dcFill').value,xv&&xv.every(isFinite)?xv:null); label='filled'; }
      else if(op==='clip'){ out=clipOutliers(v,k,'clip'); label='clipped'; }
      else if(op==='drop'){ out=clipOutliers(v,k,'drop'); label='outliers removed'; }
      else if(op==='rank'){ out=rankCol(v,1); label='rank'; } else if(op==='rankd'){ out=rankCol(v,-1); label='rank (desc)'; } else { out=standardize(v); label='z-score'; }
      const changed=out.reduce((n,x,i)=>n+((isFinite(x)!==isFinite(v[i])||(isFinite(x)&&x!==v[i]))?1:0),0);
      H2.addCols([[nm+' ('+label+')',fmt(out)]],'Added “'+label+'” column — '+changed+' value(s) differ from the original.');
    });
  }
  window._psAnalysis.add('Data Cleaning…',dialog);
  window._psClean={fillMissing,clipOutliers,rankCol,standardize};
})();

/* ===== v21 step 23: Analysis › Chi-square Tests — goodness-of-fit and contingency table (with Cramér's V, expected counts) ===== */
(function(){
  if(!window._psAnalysis||!window._psNP) return;
  const Q=window._psNP.gammaQ, esc=x=>String(x).replace(/&/g,'&amp;').replace(/</g,'&lt;');
  const pChi=(x,k)=>k>0?Q(k/2,x/2):NaN;
  function gof(obs,exp){ const k=obs.length; let chi=0;for(let i=0;i<k;i++)chi+=(obs[i]-exp[i])**2/exp[i];
    return {chi,df:k-1,p:pChi(chi,k-1),small:exp.filter(e=>e<5).length}; }
  function contingency(T){ const r=T.length,c=T[0].length,rs=T.map(a=>a.reduce((s,v)=>s+v,0)),cs=T[0].map((_,j)=>T.reduce((s,a)=>s+a[j],0)),N=rs.reduce((a,b)=>a+b,0);
    const E=T.map((row,i)=>row.map((_,j)=>rs[i]*cs[j]/N));let chi=0,yates=0;
    for(let i=0;i<r;i++)for(let j=0;j<c;j++){chi+=(T[i][j]-E[i][j])**2/E[i][j];yates+=(Math.max(0,Math.abs(T[i][j]-E[i][j])-0.5))**2/E[i][j];}
    const df=(r-1)*(c-1),use=(r===2&&c===2)?yates:chi;
    return {chi:use,rawChi:chi,df,p:pChi(use,df),V:Math.sqrt(chi/(N*Math.min(r-1,c-1))),N,E,yates:r===2&&c===2,small:E.flat().filter(e=>e<5).length}; }
  function dialog(){
    const opts=columns.map((c,i)=>`<label style="display:block;padding:2px 0"><input type="checkbox" class="chCol" value="${i}" ${c.type==='Y'?'checked':''}> ${esc(c.name+' — '+(c.longName||c.name))}</label>`).join('');
    showPrompt('Chi-square Tests',`<label>Test<br><select class="num" style="width:100%" id="chT"><option value="gof">Goodness-of-fit (column 1 = observed counts, optional column 2 = expected counts; else equal)</option><option value="cont">Contingency table (each ticked column = one table column of counts)</option></select></label><br><br>
      <div style="max-height:150px;overflow:auto;border:1px solid var(--border);border-radius:5px;padding:6px">${opts}</div><p class="small">Cells must be non-negative counts. Rows must line up; blank rows at the bottom are ignored.</p>`,()=>{
      const cis=[...document.querySelectorAll('.chCol:checked')].map(c=>+c.value),t=document.getElementById('chT').value;
      const rowsOf=cs=>{const out=[];for(let r=0;r<numRows;r++){const row=cs.map(ci=>parseFloat(columns[ci].values[r]));if(row.every(isFinite))out.push(row);}return out;};
      const f=x=>String(+Number(x).toPrecision(5)),fp=p=>p<1e-4?p.toExponential(2):f(p);
      if(t==='gof'){ if(!cis.length){ showNotice('Chi-square','Tick the observed-counts column (and optionally an expected-counts column).'); return; }
        const R=rowsOf(cis.slice(0,2)); if(R.length<2||R.some(r=>r[0]<0)){ showNotice('Chi-square','Need at least 2 rows of non-negative counts.'); return; }
        const obs=R.map(r=>r[0]),tot=obs.reduce((a,b)=>a+b,0);let exp=cis.length>1?R.map(r=>r[1]):obs.map(()=>tot/obs.length);
        const et=exp.reduce((a,b)=>a+b,0);if(cis.length>1&&et>0)exp=exp.map(e=>e*tot/et);
        if(exp.some(e=>!(e>0))){ showNotice('Chi-square','Expected counts must be positive.'); return; }
        const r=gof(obs,exp);showStub('Chi-square goodness-of-fit',`<div class="statgrid"><div class="k">Categories</div><div class="v">${obs.length}</div><div class="k">N</div><div class="v">${f(tot)}</div><div class="k">χ²</div><div class="v">${f(r.chi)}</div><div class="k">df</div><div class="v">${r.df}</div><div class="k">p-value</div><div class="v">${fp(r.p)}</div><div class="k">Result</div><div class="v">${r.p<0.05?'observed ≠ expected (p<0.05)':'consistent with expected'}</div></div>`+(r.small?`<p class="small">⚠ ${r.small} expected count(s) below 5 — treat the p-value with caution.</p>`:''));
        setStatus('Chi-square GOF: χ²='+f(r.chi)+', p='+fp(r.p)); }
      else { if(cis.length<2){ showNotice('Chi-square','Tick at least 2 columns (the table columns).'); return; }
        const T=rowsOf(cis); if(T.length<2||T.some(r=>r.some(v=>v<0))){ showNotice('Chi-square','Need at least 2 rows of non-negative counts.'); return; }
        const cs=T[0].map((_,j)=>T.reduce((s,a)=>s+a[j],0)),rs=T.map(a=>a.reduce((s,v)=>s+v,0));
        if(cs.some(v=>v===0)||rs.some(v=>v===0)){ showNotice('Chi-square','A row or column totals zero — remove it and retry.'); return; }
        const r=contingency(T);
        showStub('Chi-square test of independence ('+T.length+'×'+cis.length+')',`<div class="statgrid"><div class="k">N</div><div class="v">${f(r.N)}</div><div class="k">χ²${r.yates?' (Yates-corrected)':''}</div><div class="v">${f(r.chi)}</div><div class="k">df</div><div class="v">${r.df}</div><div class="k">p-value</div><div class="v">${fp(r.p)}</div><div class="k">Cramér’s V</div><div class="v">${f(r.V)}</div></div>
          <p class="small">Expected counts:</p><table style="border-collapse:collapse;font-size:12px">${r.E.map(row=>'<tr>'+row.map(e=>`<td style="padding:2px 8px;text-align:right${e<5?';color:#a4372f':''}">${f(e)}</td>`).join('')+'</tr>').join('')}</table>`+(r.small?`<p class="small">⚠ ${r.small} cell(s) expected below 5 (red) — consider combining categories.</p>`:''));
        setStatus('Chi-square independence: χ²='+f(r.chi)+', p='+fp(r.p)); }
    });
  }
  window._psAnalysis.add('Chi-square Tests…',dialog);
  window._psChi={gof,contingency};
})();

/* ===== v21 step 24: Analysis › Paired Tests — paired t-test (with CI & Cohen's d), exact sign test, Friedman test for repeated measures ===== */
(function(){
  if(!window._psAnalysis||!window._psReg||!window._psNP) return;
  const Q=window._psNP.gammaQ, esc=x=>String(x).replace(/&/g,'&amp;').replace(/</g,'&lt;');
  const tCrit=df=>{let lo=0,hi=500;for(let i=0;i<90;i++){const m=(lo+hi)/2;if(window._psReg.pT(m,df)>0.05)lo=m;else hi=m;}return (lo+hi)/2;};
  function pairedT(a,b){ const d=a.map((x,i)=>x-b[i]),n=d.length,m=mean(d),sd=stdev(d),se=sd/Math.sqrt(n),t=m/se,df=n-1,tc=tCrit(df);
    return {n,mean:m,sd,t,df,p:sd>0?window._psReg.pT(t,df):(m===0?1:0),lo:m-tc*se,hi:m+tc*se,dz:sd>0?m/sd:NaN}; }
  function signTest(a,b){ const d=a.map((x,i)=>x-b[i]).filter(v=>v!==0),n=d.length,k=d.filter(v=>v>0).length; if(n<1) return null;
    const lp=j=>{let s=0;for(let i=1;i<=n;i++)s+=Math.log(i);for(let i=1;i<=j;i++)s-=Math.log(i);for(let i=1;i<=n-j;i++)s-=Math.log(i);return s-n*Math.LN2;};
    const pk=Math.exp(lp(k));let p=0;for(let j=0;j<=n;j++){const q=Math.exp(lp(j));if(q<=pk*(1+1e-9))p+=q;}return {n,pos:k,neg:n-k,p:Math.min(1,p)}; }
  function friedman(rows){ const n=rows.length,k=rows[0].length,R=new Array(k).fill(0);let ss=0;
    rows.forEach(r=>{const idx=r.map((v,i)=>i).sort((x,y)=>r[x]-r[y]),rk=new Array(k);for(let i=0;i<k;){let j=i;while(j+1<k&&r[idx[j+1]]===r[idx[i]])j++;for(let q=i;q<=j;q++)rk[idx[q]]=(i+j)/2+1;i=j+1;}
      rk.forEach((v,j)=>{R[j]+=v;ss+=v*v;});});
    const C=k*(k+1)**2/4,den=ss-n*C,chi=den>0?(k-1)*(R.reduce((s,v)=>s+v*v,0)/n-n*C)/den:0;
    return {n,k,chi,df:k-1,p:Q((k-1)/2,chi/2),meanRanks:R.map(v=>v/n)}; }
  function dialog(){
    const opts=columns.map((c,i)=>`<label style="display:block;padding:2px 0"><input type="checkbox" class="ptCol" value="${i}" ${c.type==='Y'?'checked':''}> ${esc(c.name+' — '+(c.longName||c.name))}</label>`).join('');
    showPrompt('Paired Tests',`<label>Test<br><select class="num" style="width:100%" id="ptT"><option value="t">Paired t-test (first 2 ticked columns)</option><option value="sign">Sign test, exact (first 2 ticked columns)</option><option value="fr">Friedman test (3+ ticked columns, rows = subjects)</option></select></label><br><br>
      <div style="max-height:160px;overflow:auto;border:1px solid var(--border);border-radius:5px;padding:6px">${opts}</div><p class="small">Rows with a blank or non-numeric cell in any ticked column are skipped.</p>`,()=>{
      const cis=[...document.querySelectorAll('.ptCol:checked')].map(c=>+c.value),t=document.getElementById('ptT').value,need=t==='fr'?3:2;
      if(cis.length<need){ showNotice('Paired Tests','Tick at least '+need+' columns.'); return; }
      const use=t==='fr'?cis:cis.slice(0,2),rows=[];for(let r=0;r<numRows;r++){const row=use.map(ci=>parseFloat(columns[ci].values[r]));if(row.every(isFinite))rows.push(row);}
      if(rows.length<3){ showNotice('Paired Tests','Need at least 3 complete rows.'); return; }
      const f=x=>String(+Number(x).toPrecision(5)),fp=p=>p<1e-4?p.toExponential(2):f(p),row=(k,v)=>`<div class="k">${k}</div><div class="v">${v}</div>`,nm=ci=>columns[ci].name;
      let title,html;
      if(t==='t'){ const r=pairedT(rows.map(x=>x[0]),rows.map(x=>x[1]));title='Paired t-test: '+nm(use[0])+' − '+nm(use[1]);
        html=row('Pairs',r.n)+row('Mean difference',f(r.mean))+row('SD of differences',f(r.sd))+row('t (df)',f(r.t)+' ('+r.df+')')+row('p-value (2-sided)',fp(r.p))+row('95% CI of difference',f(r.lo)+' … '+f(r.hi))+row("Cohen's dz",f(r.dz))+row('Result',r.p<0.05?'significant at α = 0.05':'not significant at α = 0.05'); }
      else if(t==='sign'){ const r=signTest(rows.map(x=>x[0]),rows.map(x=>x[1])); if(!r){ showNotice('Sign test','All differences are zero.'); return; }title='Sign test: '+nm(use[0])+' vs '+nm(use[1]);
        html=row('Non-zero pairs',r.n)+row('A > B',r.pos)+row('A < B',r.neg)+row('p-value (exact, 2-sided)',fp(r.p))+row('Result',r.p<0.05?'significant at α = 0.05':'not significant at α = 0.05'); }
      else { const r=friedman(rows);title='Friedman test ('+r.k+' conditions)';
        html=row('Subjects (rows)',r.n)+row('χ²',f(r.chi))+row('df',r.df)+row('p-value',fp(r.p))+row('Mean ranks',r.meanRanks.map((v,i)=>nm(use[i])+'='+f(v)).join(', '))+row('Result',r.p<0.05?'conditions differ (p<0.05)':'no evidence of difference'); }
      showStub(title,`<div class="statgrid">${html}</div>`); setStatus(title+' done');
    });
  }
  window._psAnalysis.add('Paired Tests (t, sign, Friedman)…',dialog);
  window._psPaired={pairedT,signTest,friedman};
})();

/* ===== v21 step 25: Analysis › Outlier Tests — Grubbs (single), Generalized ESD (multiple), Dixon-free Hampel filter; flag column ===== */
(function(){
  if(!window._psAnalysis||!window._psReg||!window._psHelpers) return;
  const H2=window._psHelpers, esc=x=>String(x).replace(/&/g,'&amp;').replace(/</g,'&lt;');
  const tq=(p,df)=>{ /* upper-tail quantile: t such that P(T>t)=p (one-sided) */ let lo=0,hi=1e4;for(let i=0;i<100;i++){const m=(lo+hi)/2;if(window._psReg.pT(m,df)/2>p)lo=m;else hi=m;}return (lo+hi)/2; };
  function grubbsCrit(n,alpha){ const t=tq(alpha/(2*n),n-2);return (n-1)/Math.sqrt(n)*Math.sqrt(t*t/(n-2+t*t)); }
  function grubbs(vals,alpha){ const idx=vals.map((v,i)=>i).filter(i=>isFinite(vals[i])),v=idx.map(i=>vals[i]),n=v.length; if(n<3) return null;
    const m=mean(v),s=stdev(v); if(!(s>0)) return null; let k=0;v.forEach((x,i)=>{if(Math.abs(x-m)>Math.abs(v[k]-m))k=i;});
    const G=Math.abs(v[k]-m)/s,Gc=grubbsCrit(n,alpha);return {n,row:idx[k],value:v[k],G,Gc,outlier:G>Gc}; }
  function esd(vals,maxOut,alpha){ const idx=vals.map((v,i)=>i).filter(i=>isFinite(vals[i])); let cur=idx.slice();const found=[];let last=0;
    for(let i=1;i<=maxOut&&cur.length>3;i++){ const v=cur.map(j=>vals[j]),n=v.length,m=mean(v),s=stdev(v); if(!(s>0))break;
      let k=0;v.forEach((x,q)=>{if(Math.abs(x-m)>Math.abs(v[k]-m))k=q;});const R=Math.abs(v[k]-m)/s;
      const p=1-alpha/(2*(n)),df=n-2,t=tq(1-p>0?(alpha/(2*n)):alpha/2,df),lam=(n-1)*t/Math.sqrt((n-2+t*t)*n);
      found.push({row:cur[k],value:v[k],R,lam,sig:R>lam});if(R>lam)last=i;cur.splice(k,1);}
    return found.slice(0,last); }
  function hampel(vals,w,k){ const out=[],n=vals.length;for(let i=0;i<n;i++){ if(!isFinite(vals[i])){out.push(false);continue;}
      const win=[];for(let j=Math.max(0,i-w);j<=Math.min(n-1,i+w);j++)if(isFinite(vals[j]))win.push(vals[j]);
      const med=median(win),mad=1.4826*median(win.map(x=>Math.abs(x-med)));out.push(win.length>=3&&mad>0&&Math.abs(vals[i]-med)>k*mad);}return out; }
  function dialog(){
    const yi=H2.cur(); if(yi<0){ setStatus('Select a column first.'); return; }
    showPrompt('Outlier Tests',`<label>Column<br><select class="num" style="width:100%" id="otY">${H2.opts(yi)}</select></label><br><br>
      <label>Method<br><select class="num" style="width:100%" id="otM"><option value="grubbs">Grubbs test (one outlier)</option><option value="esd">Generalized ESD (several outliers)</option><option value="hampel">Hampel filter (rolling median ± k·MAD)</option></select></label><br><br>
      <label>Significance α (Grubbs / ESD)<br><input class="num" type="number" id="otA" value="0.05" step="0.01" min="0.001" max="0.2" style="width:100%"></label><br><br>
      <label>Max outliers (ESD) / half-window (Hampel)<br><input class="num" type="number" id="otN" value="5" min="1" max="50" style="width:100%"></label><br><br>
      <label><input type="checkbox" id="otFlag" checked> Add a flag column (1 = outlier) to the worksheet</label>`,()=>{
      const ci=+document.getElementById('otY').value,m=document.getElementById('otM').value,a=+document.getElementById('otA').value||0.05,nn=Math.max(1,+document.getElementById('otN').value||5);
      const v=columns[ci].values.map(parseFloat); if(v.filter(isFinite).length<6){ showNotice('Outlier Tests','Need at least 6 numeric values.'); return; }
      const f=x=>String(+Number(x).toPrecision(5)),flag=new Array(numRows).fill(''),mark=r=>{flag[r]=1;};let html,title,count=0;
      v.forEach((x,r)=>{ if(isFinite(x)) flag[r]=0; });
      if(m==='grubbs'){ const g=grubbs(v,a);title='Grubbs test';if(!g){ showNotice('Grubbs','Column has no spread or too few values.'); return; }
        if(g.outlier){mark(g.row);count=1;}
        html=`<div class="statgrid"><div class="k">n</div><div class="v">${g.n}</div><div class="k">Most extreme</div><div class="v">row ${g.row+1} (${f(g.value)})</div><div class="k">G</div><div class="v">${f(g.G)}</div><div class="k">Critical G (α=${a})</div><div class="v">${f(g.Gc)}</div><div class="k">Result</div><div class="v">${g.outlier?'OUTLIER (G > critical)':'no outlier detected'}</div></div>`; }
      else if(m==='esd'){ const r=esd(v,nn,a);title='Generalized ESD';r.forEach(o=>mark(o.row));count=r.length;
        html=r.length?'<table style="border-collapse:collapse;font-size:12px"><tr><th>#</th><th>Row</th><th>Value</th><th>R</th><th>λ crit</th></tr>'+r.map((o,i)=>`<tr><td>${i+1}</td><td>${o.row+1}</td><td>${f(o.value)}</td><td>${f(o.R)}</td><td>${f(o.lam)}</td></tr>`).join('')+'</table>':'<p>No outliers detected.</p>'; }
      else { const fl=hampel(v,nn,3);title='Hampel filter (window ±'+nn+', 3·MAD)';fl.forEach((b,r)=>{if(b){mark(r);count++;}});
        html='<p>'+(count?count+' outlier(s) at rows: '+fl.map((b,r)=>b?r+1:null).filter(x=>x).slice(0,40).join(', '):'No outliers detected.')+'</p>'; }
      showStub(title+' — '+esc(columns[ci].name),html+'<p class="small">Grubbs/ESD assume approximately normal data.</p>');
      if(document.getElementById('otFlag').checked) H2.addCols([[(columns[ci].longName||columns[ci].name)+' (outlier flag)',flag]],title+': '+count+' outlier(s) flagged.'); else setStatus(title+': '+count+' outlier(s).');
    });
  }
  window._psAnalysis.add('Outlier Tests (Grubbs / ESD / Hampel)…',dialog);
  window._psOut={grubbs,esd,hampel};
})();

/* ===== v21 step 26: Analysis › Correlation Functions & Convolution — autocorrelation, cross-correlation (with lag), convolution, moving-window detrend ===== */
(function(){
  if(!window._psAnalysis||!window._psHelpers) return;
  const H2=window._psHelpers;
  function acf(v,maxLag){ const n=v.length,m=mean(v),c0=v.reduce((s,x)=>s+(x-m)**2,0),out=[];
    for(let k=0;k<=maxLag;k++){let s=0;for(let i=0;i+k<n;i++)s+=(v[i]-m)*(v[i+k]-m);out.push(c0>0?s/c0:NaN);}return out; }
  function xcorr(a,b,maxLag){ const n=Math.min(a.length,b.length),ma=mean(a.slice(0,n)),mb=mean(b.slice(0,n));
    let sa=0,sb=0;for(let i=0;i<n;i++){sa+=(a[i]-ma)**2;sb+=(b[i]-mb)**2;}const den=Math.sqrt(sa*sb),lags=[],vals=[];
    for(let k=-maxLag;k<=maxLag;k++){let s=0;for(let i=0;i<n;i++){const j=i+k;if(j>=0&&j<n)s+=(a[i]-ma)*(b[j]-mb);}lags.push(k);vals.push(den>0?s/den:NaN);}return {lags,vals}; }
  function convolve(a,k,mode){ const n=a.length,m=k.length,full=new Array(n+m-1).fill(0);
    for(let i=0;i<n;i++)for(let j=0;j<m;j++)full[i+j]+=a[i]*k[j];
    if(mode==='full') return full; const off=Math.floor((m-1)/2);return full.slice(off,off+n); }
  function kernel(type,w){ w=Math.max(1,Math.round(w)); let k;
    if(type==='box') k=new Array(w).fill(1);
    else if(type==='gauss'){ const s=w/2.355,r=Math.ceil(3*s);k=[];for(let i=-r;i<=r;i++)k.push(Math.exp(-0.5*(i/s)**2)); }
    else if(type==='tri'){ k=[];const h=(w+1)/2;for(let i=1;i<=w;i++)k.push(1-Math.abs(i-h)/h); }
    else if(type==='diff') return [0.5,0,-0.5];
    else if(type==='lap') return [1,-2,1];
    const s=k.reduce((a,b)=>a+b,0);return k.map(x=>x/s); }
  const vals=ci=>columns[ci].values.map(parseFloat);
  function dialog(){
    const yi=H2.cur(); if(yi<0){ setStatus('Select a column first.'); return; }
    showPrompt('Correlation & Convolution',`<label>Operation<br><select class="num" style="width:100%" id="ccOp"><option value="acf">Autocorrelation of column A</option><option value="xc">Cross-correlation of A and B</option><option value="conv">Convolve column A with a kernel (smoothing / derivative filter)</option></select></label><br><br>
      <label>Column A<br><select class="num" style="width:100%" id="ccA">${H2.opts(yi)}</select></label><br><br>
      <label>Column B (cross-correlation)<br><select class="num" style="width:100%" id="ccB">${H2.opts(Math.min(columns.length-1,yi+1))}</select></label><br><br>
      <label>Max lag (correlations)<br><input class="num" type="number" id="ccL" value="30" min="1" max="2000" style="width:100%"></label><br><br>
      <label>Kernel (convolution)<br><select class="num" style="width:100%" id="ccK"><option value="box">Box (moving average)</option><option value="gauss">Gaussian (width = FWHM)</option><option value="tri">Triangular</option><option value="diff">First derivative [½, 0, −½]</option><option value="lap">Second derivative [1, −2, 1]</option></select></label><br><br>
      <label>Kernel width (points)<br><input class="num" type="number" id="ccW" value="5" min="1" max="500" style="width:100%"></label>`,()=>{
      const op=document.getElementById('ccOp').value,A=vals(+document.getElementById('ccA').value),ia=+document.getElementById('ccA').value,L=Math.max(1,+document.getElementById('ccL').value||30);
      const clean=a=>a.filter(isFinite); const a=clean(A); if(a.length<4){ showNotice('Correlation & Convolution','Column A needs at least 4 numeric values.'); return; }
      const nm=ci=>columns[ci].longName||columns[ci].name;
      if(op==='acf'){ const r=acf(a,Math.min(L,a.length-2));H2.addCols([['Lag',r.map((_,i)=>i),'X'],['ACF('+nm(ia)+')',r.map(x=>+x.toPrecision(6))]],'Autocorrelation added (±'+(1.96/Math.sqrt(a.length)).toFixed(3)+' ≈ 95% noise band).'); }
      else if(op==='xc'){ const ib=+document.getElementById('ccB').value,b=clean(vals(ib)); if(b.length<4){ showNotice('Cross-correlation','Column B needs at least 4 numeric values.'); return; }
        const r=xcorr(a,b,Math.min(L,Math.min(a.length,b.length)-2));let best=0;r.vals.forEach((v,i)=>{if(Math.abs(v)>Math.abs(r.vals[best]))best=i;});
        H2.addCols([['Lag',r.lags,'X'],['XCorr('+columns[ia].name+','+columns[ib].name+')',r.vals.map(x=>+x.toPrecision(6))]],'Cross-correlation added — peak at lag '+r.lags[best]+' (r = '+r.vals[best].toFixed(3)+').'); }
      else { const k=kernel(document.getElementById('ccK').value,+document.getElementById('ccW').value||5),out=convolve(a,k,'same'),res=new Array(numRows).fill(''),rows=[];
        for(let r=0;r<numRows;r++)if(isFinite(A[r]))rows.push(r); rows.forEach((r,i)=>{res[r]=+out[i].toPrecision(8);});
        H2.addCols([[nm(ia)+' (convolved)',res]],'Convolution added ('+k.length+'-point kernel; edges use zero padding).'); }
    });
  }
  window._psAnalysis.add('Correlation Functions & Convolution…',dialog);
  window._psCC={acf,xcorr,convolve,kernel};
})();

/* ===== v21 step 27: Analysis › Bin & Aggregate — group Y by X bins (count, mean, SD, SEM, median, min, max, sum) or by category column ===== */
(function(){
  if(!window._psAnalysis||!window._psHelpers) return;
  const H2=window._psHelpers;
  const STATS={count:v=>v.length,mean:v=>mean(v),sd:v=>v.length>1?stdev(v):NaN,sem:v=>v.length>1?stdev(v)/Math.sqrt(v.length):NaN,median:v=>median(v),min:v=>__psMin([...v]),max:v=>__psMax([...v]),sum:v=>v.reduce((a,b)=>a+b,0)};
  const LABEL={count:'Count',mean:'Mean',sd:'SD',sem:'SEM',median:'Median',min:'Min',max:'Max',sum:'Sum'};
  function binByWidth(xs,ys,lo,width,nb){ const groups=Array.from({length:nb},()=>[]),xg=Array.from({length:nb},()=>[]);
    xs.forEach((x,i)=>{let b=Math.floor((x-lo)/width);if(b<0)return;if(b>=nb)b=nb-1;groups[b].push(ys[i]);xg[b].push(x);});
    return groups.map((g,b)=>({label:lo+(b+0.5)*width,vals:g,xm:xg[b].length?mean(xg[b]):NaN})); }
  function byCategory(cats,ys){ const map=new Map();cats.forEach((c,i)=>{if(!map.has(c))map.set(c,[]);map.get(c).push(ys[i]);});
    return [...map.entries()].map(([k,g])=>({label:k,vals:g})); }
  function aggregate(groups,keys){ return groups.filter(g=>g.vals.length).map(g=>({label:g.label,xm:g.xm,s:keys.map(k=>STATS[k](g.vals))})); }
  function dialog(){
    const yi=H2.cur(); if(yi<0){ setStatus('Select a column first.'); return; }
    const xi=H2.xcol(yi);
    showPrompt('Bin & Aggregate',`<label>Group by<br><select class="num" style="width:100%" id="baMode"><option value="bins">X column → equal-width bins</option><option value="cat">Category column (text or numbers) → one group per value</option></select></label><br><br>
      <label>Grouping column (X or category)<br><select class="num" style="width:100%" id="baX">${H2.opts(xi>=0?xi:0)}</select></label><br><br>
      <label>Y column to aggregate<br><select class="num" style="width:100%" id="baY">${H2.opts(yi)}</select></label><br><br>
      <label>Number of bins (bins mode)<br><input class="num" type="number" id="baN" value="10" min="2" max="500" style="width:100%"></label><br><br>
      <div class="small">Statistics to output:</div>${Object.keys(STATS).map(k=>`<label style="margin-right:10px"><input type="checkbox" class="baS" value="${k}" ${['count','mean','sd','sem'].includes(k)?'checked':''}> ${LABEL[k]}</label>`).join('')}`,()=>{
      const mode=document.getElementById('baMode').value,xc=+document.getElementById('baX').value,yc=+document.getElementById('baY').value,keys=[...document.querySelectorAll('.baS:checked')].map(c=>c.value);
      if(!keys.length){ showNotice('Bin & Aggregate','Tick at least one statistic.'); return; }
      const xs=[],ys=[],cats=[];for(let r=0;r<numRows;r++){const y=parseFloat(columns[yc].values[r]);if(!isFinite(y))continue;const raw=String(columns[xc].values[r]??'').trim();if(raw==='')continue;
        if(mode==='bins'){const x=parseFloat(raw);if(!isFinite(x))continue;xs.push(x);}else cats.push(raw);ys.push(y);}
      if(ys.length<2){ showNotice('Bin & Aggregate','Not enough rows with both a group value and a numeric Y.'); return; }
      let groups;
      if(mode==='bins'){ const nb=Math.max(2,Math.min(500,Math.round(+document.getElementById('baN').value||10))),lo=__psMin([...xs]),hi=__psMax([...xs]),w=(hi-lo)/nb||1;groups=binByWidth(xs,ys,lo,w,nb); }
      else groups=byCategory(cats,ys);
      const rows=aggregate(groups,keys);
      const defs=[[mode==='bins'?'Bin centre':'Group',rows.map(r=>mode==='bins'?+r.label.toPrecision(7):r.label),'X']].concat(keys.map((k,i)=>[LABEL[k]+'('+columns[yc].name+')',rows.map(r=>isFinite(r.s[i])?+r.s[i].toPrecision(7):'')]));
      H2.addCols(defs,'Aggregated '+ys.length+' rows into '+rows.length+' group(s) — '+keys.length+' statistic column(s) added.');
    });
  }
  window._psAnalysis.add('Bin & Aggregate…',dialog);
  window._psBin={binByWidth,byCategory,aggregate};
})();

/* ===== v21 step 28 (plan 1/20): Autosave that really persists (IndexedDB + localStorage), rolling version history, File › Recover / Version History… ===== */
(function(){
  const btn=document.getElementById('mVersionHistory'); if(!btn||!window.storeList) return;
  const fmtSize=n=>n>1048576?(n/1048576).toFixed(1)+' MB':Math.max(1,Math.round(n/1024))+' KB';
  async function open(){
    const keys=(await storeList('history:',false)).sort().reverse();
    const rows=[];
    let cur=null; try{ cur=JSON.parse(await storeGet('autosave:meta',false)); }catch(e){}
    if(cur) rows.push({key:'autosave:project',t:cur.t,bytes:cur.bytes,label:'Latest autosave'});
    for(const k of keys){ const s=await storeGet(k,false); if(!s) continue; rows.push({key:k,t:+k.split(':')[1],bytes:s.length,label:'Version'}); }
    const html=rows.length?
      '<div class="small" style="margin-bottom:8px">PlotStudio autosaves ~1.5 s after each change and keeps a rolling history (last '+10+', one every 2 min). Restoring is undoable with Ctrl+Z.</div>'+
      '<table style="width:100%;border-collapse:collapse;font-size:12px">'+rows.map((r,i)=>
        '<tr style="border-bottom:1px solid #ddd"><td style="padding:5px 4px">'+r.label+'<br><span class="small">'+new Date(r.t).toLocaleString()+' · '+fmtSize(r.bytes)+'</span></td>'+
        '<td style="text-align:right;white-space:nowrap"><button class="btn" data-vh="restore" data-i="'+i+'">Restore</button> <button class="btn" data-vh="dl" data-i="'+i+'">⬇ .json</button></td></tr>').join('')+'</table>'+
      '<div style="margin-top:10px"><button class="btn" data-vh="save">💾 Save a version now</button> <button class="btn" data-vh="clear">🗑 Clear history</button></div>'
      :'<p>No autosaved versions yet. Make a change and one will appear here.</p><button class="btn" data-vh="save">💾 Save a version now</button>';
    showStub('Recover / Version History',html);
    const body=document.getElementById('stubBody');
    body.onclick=async e=>{
      const b=e.target.closest('[data-vh]'); if(!b) return;
      const act=b.dataset.vh, r=rows[+b.dataset.i];
      if(act==='save'){ await doAutosave('history'); setStatus('Version saved.'); open(); }
      else if(act==='clear'){ for(const k of await storeList('history:',false)) await storeDelete(k,false); setStatus('Version history cleared.'); open(); }
      else if(act==='dl'){ const s=await storeGet(r.key,false); triggerDownload(URL.createObjectURL(new Blob([s],{type:'application/json'})),'plotstudio-'+new Date(r.t).toISOString().replace(/[:.]/g,'-')+'.json'); }
      else if(act==='restore'){
        try{ const s=await storeGet(r.key,false); const proj=JSON.parse(s); snapshotState(); restoreProjectFromObject(proj); switchView('sheet'); document.getElementById('stubModal').classList.remove('show'); setStatus('Restored version from '+new Date(r.t).toLocaleString()+' (Ctrl+Z to undo).'); }
        catch(err){ showNotice('Restore failed',err.message); }
      }
    };
  }
  btn.addEventListener('click',open);
  window._psVersionHistory={open};
})();

/* ===== v21 step 29 (plan 2/20): new "Format" menu + Graph Setup dialog — tick direction/length, minor ticks & minor grid, mirrored ticks, axis lines, box frame, tick/title fonts ===== */
(function(){
  const mb=document.getElementById('menubar'); if(!mb||!window.Chart) return;
  const $=id=>document.getElementById(id);
  /* ---- shared Format-menu registry (later steps add items with window._psFormat.add) ---- */
  if(!window._psFormat){
    const items=[]; let pop=null;
    window._psFormat={add(label,fn,sep){ items.push({label,fn,sep:!!sep}); (window._psFormatList=window._psFormatList||[]).push({label,fn}); }};
    const btn=document.createElement('button'); btn.className='m-stub'; btn.textContent='Graph Format'; btn.id='psFormatBtn';
    const an=$('psAnalysisBtn'); if(an&&an.nextSibling) mb.insertBefore(btn,an.nextSibling); else if(an) mb.appendChild(btn); else mb.insertBefore(btn,$('omSearch')||null);
    const close=()=>{ if(pop){ if(pop.isConnected) pop.remove(); pop=null; } btn.style.background=''; };
    btn.onclick=e=>{
      e.stopPropagation(); if(pop&&!pop.isConnected){ pop=null; btn.style.background=''; }
      if(pop){ close(); return; }
      document.querySelectorAll('.m-item.open').forEach(m=>m.classList.remove('open'));
      document.dispatchEvent(new Event('ps-close-menus'));
      if(!btn.classList.contains('ps-menu-ovf')) btn.style.background='#dcecfa';
      pop=document.createElement('div');
      pop.className='psPop';
      pop.style.cssText='position:fixed;z-index:100050;background:#fff;border:1px solid #888;box-shadow:2px 4px 10px rgba(0,0,0,.3);padding:2px 0;min-width:200px;max-height:70vh;overflow:auto;font:12px Arial,sans-serif;color:#111';
      items.forEach(it=>{
        if(it.sep){ const s=document.createElement('div'); s.className='psPS'; pop.appendChild(s); }
        const d=document.createElement('div'); d.className='psPI'; d.textContent=it.label; d.style.cssText='padding:5px 14px;cursor:pointer;white-space:nowrap';
        d.onclick=ev=>{ ev.stopPropagation(); close(); try{ it.fn(); }catch(err){ setStatus('Error: '+err.message); } };
        pop.appendChild(d);
      });
      document.body.appendChild(pop);
      const rawR=btn.getBoundingClientRect();
      const r=(typeof window._psResolveMenuAnchorRect==='function')?window._psResolveMenuAnchorRect(btn,rawR):rawR;
      const vh=window.innerHeight||800, vw=window.innerWidth||1280;
      const top=Math.max(4,Math.min(r.bottom,vh-100));
      pop.style.maxHeight=Math.min(vh*0.72,Math.max(160,vh-top-8))+'px';
      pop.style.left=Math.max(4,Math.min(r.left,vw-pop.offsetWidth-4))+'px'; pop.style.top=top+'px';
    };
    document.addEventListener('click',close); document.addEventListener('keydown',e=>{ if(e.key==='Escape') close(); });
    document.addEventListener('ps-close-menus',close); window.addEventListener('resize',close);
  }

  /* ---- style state (persisted in browser storage) ---- */
  window._psStyle=window._psStyle||{};
  const S=()=>window._psStyle;
  const save=()=>{ try{ storeSet('style:graphsetup',JSON.stringify(S()),false); }catch(e){} };
  const cartesian=s=>s&&(s.axis==='x'||s.axis==='y')&&['linear','logarithmic','category','time','timeseries'].includes(s.type);
  const active=()=>{ const o=S(); return o.tickDir!==undefined||o.minor||o.mirror; };

  Chart.register({id:'psStyle',
    beforeUpdate(c){
      if(c.canvas.id!=='mainChart'||c._psStyleDone) return;
      c._psStyleDone=true; const o=S(); if(!c.options.scales) return;
      Object.keys(c.options.scales).forEach(k=>{
        const s=c.options.scales[k]; if(!s||k==='r'||s.axis==='r') return;
        /* assign properties in place (copying Chart.js option proxies re-runs scriptable options and breaks) */
        const t=s.ticks;
        if(t){
          if(o.tickSize||o.tickFont){ t.font=Object.assign({},o.tickSize?{size:o.tickSize}:{},o.tickFont?{family:o.tickFont}:{}); }
          if(o.tickColor) t.color=o.tickColor;
          if(active()) t.padding=(o.tickDir==='in'||o.tickDir==='none')?4:(o.tickLen||5)+1;
        }
        if(o.titleSize||o.titleBold||o.tickFont){ const ti=s.title; if(ti) ti.font=Object.assign({},o.titleSize?{size:o.titleSize}:{},o.titleBold?{weight:'bold'}:{},o.tickFont?{family:o.tickFont}:{}); }
        if(o.axisColor||o.axisWidth){ const bd=s.border; if(bd){ bd.display=true; if(o.axisColor) bd.color=o.axisColor; if(o.axisWidth) bd.width=o.axisWidth; } }
        if(active()&&s.grid) s.grid.drawTicks=false;
      });
    },
    beforeDatasetsDraw(c){
      const o=S(); if(window._psAxisMasterActive||c.canvas.id!=='mainChart'||!o.minorGrid) return;
      const ctx=c.ctx,a=c.chartArea; if(!a) return;
      ctx.save(); ctx.strokeStyle=o.minorGridColor||'rgba(0,0,0,0.07)'; ctx.lineWidth=1; ctx.beginPath();
      Object.values(c.scales).filter(cartesian).forEach(s=>{
        minors(s,o.minorN||4).forEach(px=>{
          if(s.axis==='x'){ ctx.moveTo(px,a.top); ctx.lineTo(px,a.bottom); } else { ctx.moveTo(a.left,px); ctx.lineTo(a.right,px); }
        });
      });
      ctx.stroke(); ctx.restore();
    },
    afterDraw(c){
      const o=S(); if(window._psAxisMasterActive||c.canvas.id!=='mainChart') return; const a=c.chartArea; if(!a) return; const ctx=c.ctx;
      const col=o.axisColor||'#333', lw=o.axisWidth||1;
      ctx.save(); ctx.strokeStyle=col; ctx.lineWidth=Math.min(lw,2); ctx.lineCap='butt';
      if(active()){
        const dir=o.tickDir===undefined?'out':o.tickDir, ML=o.tickLen||5, mL=o.minorLen||Math.max(2,Math.round(ML*0.55));
        const draw=(s,px,len)=>{
          if(dir==='none'||len<=0) return;
          const base=(s.axis==='x')?(s.position==='top'?a.top:a.bottom):(s.position==='right'?a.right:a.left);
          const out=(s.axis==='x')?(s.position==='top'?-1:1):(s.position==='right'?1:-1);
          const d0=(dir==='out'||dir==='both')?out*len:0, d1=(dir==='in'||dir==='both')?-out*len:0;
          const mirrorBase=(s.axis==='x')?(s.position==='top'?a.bottom:a.top):(s.position==='right'?a.left:a.right);
          ctx.beginPath();
          if(s.axis==='x'){ ctx.moveTo(px,base+d0); ctx.lineTo(px,base+d1); if(o.mirror){ ctx.moveTo(px,mirrorBase-d0); ctx.lineTo(px,mirrorBase-d1); } }
          else { ctx.moveTo(base+d0,px); ctx.lineTo(base+d1,px); if(o.mirror){ ctx.moveTo(mirrorBase-d0,px); ctx.lineTo(mirrorBase-d1,px); } }
          ctx.stroke();
        };
        Object.values(c.scales).filter(cartesian).forEach(s=>{
          (s.ticks||[]).forEach((t,i)=>{ let px; try{ px=(s.type==='category')?s.getPixelForTick(i):s.getPixelForValue(t.value); }catch(e){ return; } if(isFinite(px)) draw(s,px,ML); });
          if(o.minor&&s.type!=='category') minors(s,o.minorN||4).forEach(px=>draw(s,px,mL));
        });
      }
      if(o.frame){ ctx.strokeStyle=o.frameColor||col; ctx.lineWidth=o.frameWidth||1; ctx.strokeRect(a.left,a.top,a.right-a.left,a.bottom-a.top); }
      ctx.restore();
    }
  });

  /* minor tick pixel positions for a cartesian scale (linear: subdivide each major interval; log: 2..9 × decade) */
  function minors(s,n){
    const out=[]; if(!s||s.type==='category') return out;
    const majors=(s.ticks||[]).map(t=>t.value).filter(v=>isFinite(v)); if(!majors.length) return out;
    const lo=Math.min(s.min,s.max), hi=Math.max(s.min,s.max);
    const px=v=>{ try{ return s.getPixelForValue(v); }catch(e){ return NaN; } };
    const majPx=majors.map(px);
    const near=p=>majPx.some(m=>Math.abs(m-p)<1.5);
    if(s.type==='logarithmic'){
      if(lo<=0) return out;
      for(let d=Math.floor(Math.log10(lo)); d<=Math.ceil(Math.log10(hi)); d++) for(let m=2;m<=9;m++){ const v=m*Math.pow(10,d); if(v>=lo&&v<=hi){ const p=px(v); if(isFinite(p)&&!near(p)) out.push(p); } }
      return out;
    }
    const sorted=[...majors].sort((a,b)=>a-b); if(sorted.length<2) return out;
    const step=sorted[1]-sorted[0]; if(!(step>0)) return out;
    for(let v=sorted[0]-step; v<=sorted[sorted.length-1]+step*1.0001; v+=step) for(let k=1;k<n;k++){
      const mv=v+step*k/n; if(mv<lo-1e-12||mv>hi+1e-12) continue; const p=px(mv); if(isFinite(p)&&!near(p)) out.push(p);
    }
    return out;
  }

  /* ---- dialog ---- */
  const FONTS=['','Arial','Helvetica','Georgia','Times New Roman','Courier New','Verdana','Trebuchet MS','Tahoma'];
  function dialog(){
    const o=S(), v=(x,d)=>x===undefined?d:x;
    const sel=(id,opts,cur)=>'<select class="num" style="width:100%" id="'+id+'">'+opts.map(p=>'<option value="'+p[0]+'"'+(String(p[0])===String(cur)?' selected':'')+'>'+p[1]+'</option>').join('')+'</select>';
    const row=(...cells)=>'<div style="display:flex;gap:6px;margin-top:5px">'+cells.map(c=>'<div style="flex:1">'+c+'</div>').join('')+'</div>';
    const fs=(t,body)=>'<fieldset style="border:1px solid #bbb;padding:6px;margin:0 0 8px"><legend><b>'+t+'</b></legend>'+body+'</fieldset>';
    const html='<div style="max-height:62vh;overflow:auto">'+
      '<div style="margin-bottom:8px"><button class="btn" id="gsClassic" type="button">Apply “Publication look” preset</button></div>'+
      fs('Ticks',
        row('Direction<br>'+sel('gsDir',[['','Chart default'],['out','Out'],['in','In'],['both','In + Out'],['none','None']],v(o.tickDir,'')),'Major length (px)<br><input class="num" type="number" id="gsLen" min="0" max="30" style="width:100%" value="'+v(o.tickLen,5)+'">')+
        row('<label><input type="checkbox" id="gsMinor"'+(o.minor?' checked':'')+'> Minor ticks</label>','Minors per interval<br><input class="num" type="number" id="gsMinN" min="2" max="10" style="width:100%" value="'+v(o.minorN,4)+'">')+
        row('<label><input type="checkbox" id="gsMirror"'+(o.mirror?' checked':'')+'> Mirror to top / right</label>','<label><input type="checkbox" id="gsMGrid"'+(o.minorGrid?' checked':'')+'> Minor grid lines</label>'))+
      fs('Axis lines & frame',
        row('Axis color<br><input type="color" id="gsAxC" style="width:100%;height:24px" value="'+v(o.axisColor,'#333333')+'">','Axis width<br><input class="num" type="number" id="gsAxW" min="0.5" max="6" step="0.5" style="width:100%" value="'+v(o.axisWidth,1)+'">')+
        row('<label><input type="checkbox" id="gsFrame"'+(o.frame?' checked':'')+'> Box frame around plot</label>','Frame width<br><input class="num" type="number" id="gsFrW" min="0.5" max="6" step="0.5" style="width:100%" value="'+v(o.frameWidth,1)+'">'))+
      fs('Fonts',
        row('Family<br>'+sel('gsFont',FONTS.map(f=>[f,f||'Chart default']),v(o.tickFont,'')),'Tick label size<br><input class="num" type="number" id="gsTS" min="6" max="40" style="width:100%" placeholder="auto" value="'+v(o.tickSize,'')+'">')+
        row('Tick label color<br><input type="color" id="gsTC" style="width:100%;height:24px" value="'+v(o.tickColor,'#333333')+'">','Axis title size<br><input class="num" type="number" id="gsTT" min="6" max="48" style="width:100%" placeholder="auto" value="'+v(o.titleSize,'')+'">')+
        '<label style="display:block;margin-top:5px"><input type="checkbox" id="gsTB"'+(o.titleBold?' checked':'')+'> Bold axis titles</label>')+
      '<label><input type="checkbox" id="gsReset"> Reset everything to chart defaults</label></div>';
    showPrompt('Graph Setup',html,()=>{
      if($('gsReset').checked){ window._psStyle={}; save(); plotGraph(); return setStatus('Graph Setup reset to defaults.'); }
      const n=(id,lo,hi)=>{ const x=parseFloat($(id).value); return (isFinite(x)&&x>=lo&&x<=hi)?x:undefined; };
      const dir=$('gsDir').value;
      window._psStyle={
        tickDir:dir||undefined, tickLen:n('gsLen',0,30), minor:$('gsMinor').checked, minorN:Math.round(n('gsMinN',2,10)||4),
        mirror:$('gsMirror').checked, minorGrid:$('gsMGrid').checked,
        axisColor:($('gsAxC').value!=='#333333'||S().axisColor)?$('gsAxC').value:undefined, axisWidth:n('gsAxW',0.5,6)!==1?n('gsAxW',0.5,6):undefined,
        frame:$('gsFrame').checked, frameWidth:n('gsFrW',0.5,6),
        tickFont:$('gsFont').value||undefined, tickSize:n('gsTS',6,40), tickColor:$('gsTC').value!=='#333333'?$('gsTC').value:undefined,
        titleSize:n('gsTT',6,48), titleBold:$('gsTB').checked||undefined
      };
      /* minor ticks / mirror need custom tick drawing even if direction was left at default */
      if((S().minor||S().mirror)&&S().tickDir===undefined) S().tickDir='out';
      save(); plotGraph(); setStatus('Graph Setup applied — it is kept for every re-plot and remembered in this browser.');
    });
    const og=$('gsClassic'); if(og) og.onclick=()=>{
      window._psStyle={tickDir:'in',tickLen:6,minor:true,minorN:4,mirror:true,frame:true,frameWidth:1.5,axisColor:'#000000',axisWidth:1.5,titleBold:true};
      save(); const m=$('stubModal'),c=$('confirmModal'),p=document.querySelector('.modal-overlay.show'); if(p) p.classList.remove('show'); plotGraph(); setStatus('Publication look applied.');
    };
  }
  window._psFormat.add('Graph Setup… (ticks, axes, fonts)',dialog);
  window._psGraphSetup={open:dialog,minors};

  /* restore saved setup from a previous session */
  (async()=>{ try{ const s=await storeGet('style:graphsetup',false); if(s&&!window._psExplicitProjectLoaded){ window._psStyle=Object.assign({},JSON.parse(s),window._psStyle); if(chart&&Object.keys(window._psStyle).length) plotGraph(); } }catch(e){} })();
})();

/* ===== v21 step 30 (plan 3/20): Heatmap graph type — worksheet matrix → colour map (Viridis/Plasma/Inferno/Magma/Turbo/Coolwarm/Hot/Gray), colour bar, cell values, smoothing, row/column normalisation, hover read-out ===== */
(function(){
  if(!window._psFormat) return;
  const $=id=>document.getElementById(id);
  const MAPS={
    Viridis:['#440154','#482878','#3e4989','#31688e','#26828e','#1f9e89','#35b779','#6ece58','#b5de2b','#fde725'],
    Plasma:['#0d0887','#46039f','#7201a8','#9c179e','#bd3786','#d8576b','#ed7953','#fb9f3a','#fdca26','#f0f921'],
    Inferno:['#000004','#1b0c41','#4a0c6b','#781c6d','#a52c60','#cf4446','#ed6925','#fb9b06','#f7d13d','#fcffa4'],
    Magma:['#000004','#180f3d','#440f76','#721f81','#9e2f7f','#cd4071','#f1605d','#fd9567','#fec98d','#fcfdbf'],
    Turbo:['#30123b','#4662d7','#36aaf9','#1ae4b6','#72fe5e','#c7ef34','#fabb20','#f66b19','#ca2a04','#7a0403'],
    'Blue–Red (diverging)':['#3b4cc0','#7b9ff9','#c0d4f5','#f2f2f2','#f4c5ad','#ee8468','#b40426'],
    'Red–Yellow–Blue':['#a50026','#f46d43','#fee090','#ffffbf','#abd9e9','#4575b4','#313695'],
    Hot:['#000000','#e60000','#ffd200','#ffffff'],
    Grayscale:['#000000','#ffffff']
  };
  const S=window._psHeat=window._psHeat||{map:'Viridis',reverse:false,smooth:false,values:false,dec:2,norm:'none',min:undefined,max:undefined,borders:true,zlabel:''};
  const persist=()=>{ try{ storeSet('style:heatmap',JSON.stringify(S),false); }catch(e){} };
  const hex=h=>[parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16)];
  function colorAt(t,stops){
    t=Math.max(0,Math.min(1,t)); const p=t*(stops.length-1), i=Math.floor(p), f=p-i, a=hex(stops[i]), b=hex(stops[Math.min(i+1,stops.length-1)]);
    return [Math.round(a[0]+(b[0]-a[0])*f),Math.round(a[1]+(b[1]-a[1])*f),Math.round(a[2]+(b[2]-a[2])*f)];
  }
  const stops=()=>{ const s=(MAPS[S.map]||MAPS.Viridis).slice(); return S.reverse?s.reverse():s; };
  const fmt=(v,d)=>{ if(!isFinite(v)) return ''; const a=Math.abs(v); return (a!==0&&(a>=1e5||a<1e-3))?v.toExponential(Math.max(0,d-1)):(+v.toFixed(d)).toString(); };

  function getData(){
    let cols=[...document.querySelectorAll('.ycheck:checked')].map(c=>+c.value).filter(i=>columns[i]);
    if(!cols.length) cols=columns.map((c,i)=>i).filter(i=>columns[i].type==='Y');
    if(!cols.length) return null;
    const xi=+($('xColSelect')||{}).value, hasX=columns[xi]&&columns[xi].type!=='Y'||(columns[xi]&&columns[xi].type==='Y'&&!cols.includes(xi));
    const excl=window._excludedRowIndices||new Set(), rows=[];
    for(let r=0;r<numRows;r++){
      if(excl.has&&excl.has(r)) continue;
      const vals=cols.map(ci=>{ const v=parseFloat(columns[ci].values[r]); return isFinite(v)?v:NaN; });
      if(vals.every(v=>!isFinite(v))) continue;
      let lab=String(r+1); if(hasX){ const raw=columns[xi].values[r]; if(raw!==''&&raw!=null){ const n=parseFloat(raw); lab=isFinite(n)&&String(raw).trim()===String(n)?String(+n.toPrecision(5)):String(raw); } }
      rows.push({label:lab,vals});
    }
    if(!rows.length) return null;
    const names=cols.map(ci=>columns[ci].longName||columns[ci].name);
    return {rows,names,cols};
  }
  function normalise(rows,mode){
    const n=rows.length,m=rows[0].vals.length, M=rows.map(r=>r.vals.slice());
    const z=a=>{ const f=a.filter(isFinite); if(f.length<2) return a.map(v=>isFinite(v)?0:NaN); const mu=f.reduce((x,y)=>x+y,0)/f.length, sd=Math.sqrt(f.reduce((x,y)=>x+(y-mu)*(y-mu),0)/(f.length-1))||1; return a.map(v=>isFinite(v)?(v-mu)/sd:NaN); };
    if(mode==='col'||mode==='colminmax'){
      for(let j=0;j<m;j++){ let c=M.map(r=>r[j]); if(mode==='col') c=z(c); else { const f=c.filter(isFinite),lo=__psMin([...f]),hi=__psMax([...f]); c=c.map(v=>isFinite(v)?(hi>lo?(v-lo)/(hi-lo):0):NaN); } for(let i=0;i<n;i++) M[i][j]=c[i]; }
    } else if(mode==='row'){ for(let i=0;i<n;i++) M[i]=z(M[i]); }
    return M;
  }

  function render(){
    const canvas=$('mainChart'); canvas.style.display='block';
    const ctx=canvas.getContext('2d');
    if(!(ctx&&ctx._isSvgCtx)){ if(typeof window.destroyChart==='function') try{ window.destroyChart(); }catch(_){} const rect=canvas.parentElement.getBoundingClientRect(); canvas.width=Math.max(240,Math.floor(rect.width)); canvas.height=Math.max(240,Math.floor(rect.height)); }
    canvas._isHeat=true; canvas._isContour=false; canvas._isSvgDock=false; canvas._psSvgDock=null; canvas._psk=null;
    const W=canvas.width, H=canvas.height;
    ctx.clearRect(0,0,W,H);
    const _th=window._psInkSet?window._psInkSet():(()=>{const dk=document.body.getAttribute('data-theme')==='dark';return{dark:dk,ink:dk?'#e2e8f0':'#222',dim:dk?'#94a3b8':'#555',paper:dk?'#1e242c':'#fff',grid:dk?'rgba(148,163,184,0.22)':'rgba(128,128,128,0.22)'};})(); const ink=_th.ink, dim=_th.dim;
    const d=getData();
    if(!d){ ctx.fillStyle=dim; ctx.font='13px sans-serif'; ctx.textAlign='center'; ctx.fillText('Heatmap needs numeric Y columns — tick one or more columns, then Plot.',W/2,H/2); setStatus('Heatmap: no numeric columns to draw.'); return; }
    const M=normalise(d.rows,S.norm), nr=M.length, nc=d.names.length;
    let zmin=Infinity,zmax=-Infinity; M.forEach(r=>r.forEach(v=>{ if(isFinite(v)){ if(v<zmin)zmin=v; if(v>zmax)zmax=v; } }));
    if(S.min!==undefined) zmin=S.min; if(S.max!==undefined) zmax=S.max;
    if(!isFinite(zmin)||!isFinite(zmax)){ setStatus('Heatmap: no finite values.'); return; }
    if(zmax<=zmin) zmax=zmin+1;
    const rotate=nc>8||d.names.some(n=>n.length>9), labH=rotate?Math.min(110,10+__psMax([...d.names.map(n=>n.length)])*5.5):24;
    const maxRowLab=__psMax([...d.rows.map(r=>r.label.length)]), mL=Math.min(120,28+maxRowLab*6.5);
    const mg={left:mL,right:104,top:16,bottom:labH+26};
    const pw=W-mg.left-mg.right, ph=H-mg.top-mg.bottom; if(pw<20||ph<20) return;
    const st=stops();
    /* pixels → offscreen image, scaled up (nearest = discrete cells, bilinear = smooth) */
    const off=document.createElement('canvas'); off.width=nc; off.height=nr; const octx=off.getContext('2d'), img=octx.createImageData(nc,nr);
    for(let i=0;i<nr;i++) for(let j=0;j<nc;j++){ const v=M[i][j], k=(i*nc+j)*4; if(isFinite(v)){ const c=colorAt((v-zmin)/(zmax-zmin),st); img.data[k]=c[0]; img.data[k+1]=c[1]; img.data[k+2]=c[2]; img.data[k+3]=255; } else img.data[k+3]=0; }
    octx.putImageData(img,0,0);
    ctx.imageSmoothingEnabled=!!S.smooth; ctx.imageSmoothingQuality='high';
    ctx.drawImage(off,mg.left,mg.top,pw,ph);
    ctx.imageSmoothingEnabled=true;
    const cw=pw/nc, ch=ph/nr;
    if(S.borders&&!S.smooth&&cw>12&&ch>12){ ctx.strokeStyle='rgba(255,255,255,0.45)'; ctx.lineWidth=1; ctx.beginPath(); for(let j=1;j<nc;j++){ ctx.moveTo(mg.left+j*cw,mg.top); ctx.lineTo(mg.left+j*cw,mg.top+ph);} for(let i=1;i<nr;i++){ ctx.moveTo(mg.left,mg.top+i*ch); ctx.lineTo(mg.left+pw,mg.top+i*ch);} ctx.stroke(); }
    if(S.values&&cw>26&&ch>13){
      ctx.font=Math.max(8,Math.min(13,ch*0.6,cw*0.28))+'px sans-serif'; ctx.textAlign='center'; ctx.textBaseline='middle';
      for(let i=0;i<nr;i++) for(let j=0;j<nc;j++){ const v=M[i][j]; if(!isFinite(v)) continue; const c=colorAt((v-zmin)/(zmax-zmin),st), lum=(0.299*c[0]+0.587*c[1]+0.114*c[2]); ctx.fillStyle=lum>140?'#111':'#fff'; ctx.fillText(fmt(v,S.dec),mg.left+(j+0.5)*cw,mg.top+(i+0.5)*ch); }
    }
    /* frame */
    ctx.strokeStyle=ink; ctx.lineWidth=1; ctx.strokeRect(mg.left+0.5,mg.top+0.5,pw,ph);
    /* axis labels */
    ctx.fillStyle=ink; ctx.font='11px sans-serif'; ctx.textBaseline='middle';
    const rowStep=Math.max(1,Math.ceil(14/ch)); ctx.textAlign='right';
    for(let i=0;i<nr;i+=rowStep) ctx.fillText(d.rows[i].label,mg.left-6,mg.top+(i+0.5)*ch);
    const colStep=Math.max(1,Math.ceil((rotate?13:__psMax([...d.names.map(n=>n.length)])*6.5+6)/cw));
    for(let j=0;j<nc;j+=colStep){
      const x=mg.left+(j+0.5)*cw, y=mg.top+ph+8;
      if(rotate){ ctx.save(); ctx.translate(x,y); ctx.rotate(-Math.PI/4); ctx.textAlign='right'; ctx.textBaseline='middle'; ctx.fillText(d.names[j],4,4); ctx.restore(); }
      else { ctx.textAlign='center'; ctx.textBaseline='top'; ctx.fillText(d.names[j],x,y); }
    }
    /* titles */
    ctx.textBaseline='alphabetic'; ctx.textAlign='center';
    const xl=($('xAxisLabelInput')&&$('xAxisLabelInput').value.trim())||'Columns', yl=($('yAxisLabelInput')&&$('yAxisLabelInput').value.trim())||'Rows';
    ctx.font='12px sans-serif'; ctx.fillStyle=dim; ctx.fillText(xl,mg.left+pw/2,H-6);
    ctx.save(); ctx.translate(12,mg.top+ph/2); ctx.rotate(-Math.PI/2); ctx.fillText(yl,0,0); ctx.restore();
    /* colour bar */
    const bx=W-mg.right+18, bw=15;
    const zl=S.zlabel||(S.norm==='none'?'Value':(S.norm==='colminmax'?'Scaled 0–1':'z-score'));
    if(typeof window.psDrawColorbar==='function'){
      window.psDrawColorbar(ctx,{x:bx,y:mg.top,w:bw,h:ph,lo:zmin,hi:zmax,stops:st,ink,dim,title:zl,fmtFn:v=>fmt(v,Math.max(S.dec,2))});
    } else {
      const grad=ctx.createLinearGradient(0,mg.top+ph,0,mg.top);
      st.forEach((c,i)=>grad.addColorStop(i/(st.length-1),c));
      ctx.fillStyle=grad; ctx.fillRect(bx,mg.top,bw,ph); ctx.strokeStyle=ink; ctx.strokeRect(bx+0.5,mg.top+0.5,bw,ph);
    }
    canvas._heat={mg,pw,ph,nr,nc,M,d,cw,ch};
    setStatus('Heatmap: '+nr+' rows × '+nc+' columns, scale '+fmt(zmin,3)+' to '+fmt(zmax,3)+' ('+S.map+'). Hover for values; Graph Format ▸ Heatmap Settings… to restyle.');
  }

  /* hover tooltip */
  let tip=null;
  function onMove(e){
    const c=$('mainChart'); if(!c._isHeat||!c._heat) return; const h=c._heat, r=c.getBoundingClientRect(), sx=c.width/r.width, sy=c.height/r.height;
    const x=(e.clientX-r.left)*sx, y=(e.clientY-r.top)*sy, j=Math.floor((x-h.mg.left)/h.cw), i=Math.floor((y-h.mg.top)/h.ch);
    if(!tip){ tip=document.createElement('div'); tip.id='psHeatTip'; tip.style.cssText='position:fixed;z-index:99998;pointer-events:none;background:rgba(20,24,30,.92);color:#fff;font:12px Arial,sans-serif;padding:5px 8px;border-radius:4px;display:none;white-space:nowrap'; document.body.appendChild(tip); }
    if(i<0||j<0||i>=h.nr||j>=h.nc){ tip.style.display='none'; return; }
    const v=h.M[i][j], raw=h.d.rows[i].vals[j];
    tip.innerHTML='<b>'+h.d.names[j]+'</b> · row '+h.d.rows[i].label+'<br>'+(isFinite(v)?'value '+fmt(v,4)+(S.norm!=='none'?' (raw '+fmt(raw,4)+')':''):'no data');
    tip.style.left=Math.min(innerWidth-170,e.clientX+14)+'px'; tip.style.top=(e.clientY+14)+'px'; tip.style.display='block';
  }
  const mc=$('mainChart'); if(mc){ mc.addEventListener('mousemove',onMove); mc.addEventListener('mouseleave',()=>{ if(tip) tip.style.display='none'; }); }
  window.addEventListener('resize',()=>{ const c=$('mainChart'); if(c&&c._isHeat) render(); });
  const db=$('darkBtn'); if(db) db.addEventListener('click',()=>setTimeout(()=>{ const c=$('mainChart'); if(c&&c._isHeat) render(); },60));

  /* settings dialog */
  function dialog(){
    const o=S, sel=(id,opts,cur)=>'<select class="num" style="width:100%" id="'+id+'">'+opts.map(p=>'<option value="'+p[0]+'"'+(String(p[0])===String(cur)?' selected':'')+'>'+p[1]+'</option>').join('')+'</select>';
    const row=(...c)=>'<div style="display:flex;gap:6px;margin-top:5px">'+c.map(x=>'<div style="flex:1">'+x+'</div>').join('')+'</div>';
    showPrompt('Heatmap Settings',
      '<div class="small" style="margin-bottom:6px">Tip: choose <b>Heatmap</b> as the graph type, tick the Y columns that form the matrix columns; rows are worksheet rows (labelled by the X column).</div>'+
      row('Colour map<br>'+sel('hmMap',Object.keys(MAPS).map(k=>[k,k]),o.map),'Normalise<br>'+sel('hmNorm',[['none','None (raw values)'],['col','Each column → z-score'],['colminmax','Each column → 0–1'],['row','Each row → z-score']],o.norm))+
      row('Scale min<br><input class="num" id="hmMin" style="width:100%" placeholder="auto" value="'+(o.min!==undefined?o.min:'')+'">','Scale max<br><input class="num" id="hmMax" style="width:100%" placeholder="auto" value="'+(o.max!==undefined?o.max:'')+'">')+
      row('Value decimals<br><input class="num" type="number" id="hmDec" min="0" max="6" style="width:100%" value="'+o.dec+'">','Colour bar label<br><input class="num" id="hmZL" style="width:100%" placeholder="auto" value="'+(o.zlabel||'')+'">')+
      '<div style="margin-top:8px;display:flex;flex-wrap:wrap;gap:12px"><label><input type="checkbox" id="hmRev"'+(o.reverse?' checked':'')+'> Reverse colours</label><label><input type="checkbox" id="hmSm"'+(o.smooth?' checked':'')+'> Smooth (interpolate)</label><label><input type="checkbox" id="hmVal"'+(o.values?' checked':'')+'> Show values in cells</label><label><input type="checkbox" id="hmBd"'+(o.borders?' checked':'')+'> Cell borders</label></div>',
      ()=>{
        const n=id=>{ const v=parseFloat($(id).value); return isFinite(v)?v:undefined; };
        S.map=$('hmMap').value; S.norm=$('hmNorm').value; S.min=n('hmMin'); S.max=n('hmMax'); S.dec=Math.max(0,Math.min(6,Math.round(n('hmDec')??2))); S.zlabel=$('hmZL').value.trim();
        S.reverse=$('hmRev').checked; S.smooth=$('hmSm').checked; S.values=$('hmVal').checked; S.borders=$('hmBd').checked;
        if(S.min!==undefined&&S.max!==undefined&&S.min>=S.max){ S.min=S.max=undefined; setStatus('Scale min must be below max — scale reset to auto.'); }
        persist();
        const sel0=$('chartTypeSelect'); if(sel0.value!=='heatmap'){ sel0.value='heatmap'; }
        plotGraph();
      });
  }
  window._psFormat.add('Heatmap Settings…',dialog);
  window._psHeatmap={render,open:dialog,colormaps:MAPS};
  (async()=>{ try{ const s=await storeGet('style:heatmap',false); if(s){ Object.assign(S,JSON.parse(s)); const c=$('mainChart'); if(c&&c._isHeat) render(); } }catch(e){} })();
})();

/* ===== v21 step 31 (plan 4/20): Violin plot — Gaussian KDE per column, inner box/median, mean marker, jittered points, area/width scaling, bandwidth control, hover statistics ===== */
(function(){
  if(!window._psFormat) return;
  const $=id=>document.getElementById(id);
  const S=window._psVio=window._psVio||{bw:1,trim:true,box:true,mean:true,points:false,scale:'width',alpha:55,grid:true};
  const persist=()=>{ try{ storeSet('style:violin',JSON.stringify(S),false); }catch(e){} };
  const fmt=(v,d)=>{ if(!isFinite(v)) return '—'; const a=Math.abs(v); return (a!==0&&(a>=1e5||a<1e-3))?v.toExponential(2):(+v.toFixed(d===undefined?4:d)).toString(); };
  const q=(a,p)=>{ const i=(a.length-1)*p, lo=Math.floor(i), hi=Math.ceil(i); return a[lo]+(a[hi]-a[lo])*(i-lo); };
  function niceTicks(lo,hi,n){ const span=hi-lo||1, raw=span/n, mag=Math.pow(10,Math.floor(Math.log10(raw))), f=raw/mag, step=(f<1.5?1:f<3?2:f<7?5:10)*mag, out=[]; for(let v=Math.ceil(lo/step)*step; v<=hi+step*1e-9; v+=step) out.push(+v.toPrecision(12)); return {ticks:out,step}; }
  const rgba=(h,a)=>{ if(!/^#[0-9a-f]{6}$/i.test(h)) return h; return 'rgba('+parseInt(h.slice(1,3),16)+','+parseInt(h.slice(3,5),16)+','+parseInt(h.slice(5,7),16)+','+a+')'; };

  function getGroups(){
    let cols=[...document.querySelectorAll('.ycheck:checked')].map(c=>+c.value).filter(i=>columns[i]);
    if(!cols.length) cols=columns.map((c,i)=>i).filter(i=>columns[i].type==='Y');
    const excl=window._excludedRowIndices||new Set(), out=[];
    cols.forEach(ci=>{
      const v=[]; for(let r=0;r<numRows;r++){ if(excl.has&&excl.has(r)) continue; const x=parseFloat(columns[ci].values[r]); if(isFinite(x)) v.push(x); }
      if(v.length) out.push({name:columns[ci].longName||columns[ci].name,v:v.slice().sort((a,b)=>a-b),raw:v});
    });
    return out;
  }
  function kde(g){
    const v=g.v,n=v.length, mu=v.reduce((a,b)=>a+b,0)/n, sd=n>1?Math.sqrt(v.reduce((a,b)=>a+(b-mu)*(b-mu),0)/(n-1)):0, iqr=q(v,.75)-q(v,.25);
    let h=0.9*Math.min(sd||Infinity,(iqr/1.34)||Infinity)*Math.pow(n,-0.2); if(!isFinite(h)||h<=0) h=(v[n-1]-v[0])/10||1; h*=S.bw;
    const lo=S.trim?v[0]:v[0]-3*h, hi=S.trim?v[n-1]:v[n-1]+3*h, N=100, ys=[], ds=[];
    for(let k=0;k<=N;k++){ const y=lo+(hi-lo)*k/N; let d=0; for(let i=0;i<n;i++){ const z=(y-v[i])/h; d+=Math.exp(-0.5*z*z); } ys.push(y); ds.push(d/(n*h*2.5066282746)); }
    g.stats={n,mean:mu,sd,min:v[0],max:v[n-1],q1:q(v,.25),med:q(v,.5),q3:q(v,.75)}; g.ys=ys; g.ds=ds; g.h=h; g.dmax=__psMax([...ds])||1;
  }

  function render(){
    const canvas=$('mainChart'); canvas.style.display='block';
    const ctx=canvas.getContext('2d');
    if(!(ctx&&ctx._isSvgCtx)){ if(typeof window.destroyChart==='function') try{ window.destroyChart(); }catch(_){} const rect=canvas.parentElement.getBoundingClientRect(); canvas.width=Math.max(240,Math.floor(rect.width)); canvas.height=Math.max(240,Math.floor(rect.height)); }
    canvas._isViolin=true; canvas._isContour=false; canvas._isHeat=false; canvas._isSvgDock=false; canvas._psSvgDock=null; canvas._psk=null;
    const W=canvas.width, H=canvas.height; ctx.clearRect(0,0,W,H);
    const _th=window._psInkSet?window._psInkSet():(()=>{const dk=document.body.getAttribute('data-theme')==='dark';return{dark:dk,ink:dk?'#e2e8f0':'#222',dim:dk?'#94a3b8':'#555',paper:dk?'#1e242c':'#fff',grid:dk?'rgba(148,163,184,0.22)':'rgba(128,128,128,0.22)'};})(); const ink=_th.ink, dim=_th.dim;
    const gs=getGroups();
    if(!gs.length){ ctx.fillStyle=dim; ctx.font='13px sans-serif'; ctx.textAlign='center'; ctx.fillText('Violin plot needs numeric Y columns — tick one or more columns, then Plot.',W/2,H/2); setStatus('Violin: no numeric columns.'); return; }
    gs.forEach(kde);
    let lo=__psMin([...gs.map(g=>g.ys[0])]), hi=__psMax([...gs.map(g=>g.ys[g.ys.length-1])]); const pad=(hi-lo||1)*0.05; lo-=pad; hi+=pad;
    const nt=niceTicks(lo,hi,Math.max(3,Math.floor((H-100)/45)));
    const rotate=gs.length>6||gs.some(g=>g.name.length>12), labH=rotate?Math.min(100,14+__psMax([...gs.map(g=>g.name.length)])*5):24;
    const yl=($('yAxisLabelInput')&&$('yAxisLabelInput').value.trim())||'Value';
    const mg={left:62,right:20,top:16,bottom:labH+30}, pw=W-mg.left-mg.right, ph=H-mg.top-mg.bottom; if(pw<30||ph<30) return;
    const Y=v=>mg.top+ph-(v-lo)/(hi-lo)*ph, slot=pw/gs.length, hw=Math.min(slot*0.44,120);
    const gmax=__psMax([...gs.map(g=>g.dmax*1)]); const areaScale=gs.map(g=>g.dmax);
    const cols=(window.currentColors?currentColors():['#1f77b4','#d62728','#2ca02c','#ff7f0e','#9467bd','#8c564b']);
    /* grid + axis */
    ctx.font='11px sans-serif'; ctx.textBaseline='middle'; ctx.textAlign='right'; ctx.lineWidth=1;
    nt.ticks.forEach(t=>{ const y=Y(t); if(y<mg.top-1||y>mg.top+ph+1) return; if(S.grid){ ctx.strokeStyle='rgba(128,128,128,0.22)'; ctx.beginPath(); ctx.moveTo(mg.left,y); ctx.lineTo(mg.left+pw,y); ctx.stroke(); } ctx.strokeStyle=ink; ctx.beginPath(); ctx.moveTo(mg.left-4,y); ctx.lineTo(mg.left,y); ctx.stroke(); ctx.fillStyle=ink; ctx.fillText(fmt(t,6),mg.left-7,y); });
    ctx.strokeStyle=ink; ctx.strokeRect(mg.left+0.5,mg.top+0.5,pw,ph);
    const geo=[];
    gs.forEach((g,i)=>{
      const cx=mg.left+slot*(i+0.5), col=cols[i%cols.length], w=S.scale==='area'?(d=>d/gmax*hw):(d=>d/g.dmax*hw);
      ctx.beginPath();
      g.ys.forEach((y,k)=>{ const x=cx+w(g.ds[k]); k?ctx.lineTo(x,Y(y)):ctx.moveTo(x,Y(y)); });
      for(let k=g.ys.length-1;k>=0;k--) ctx.lineTo(cx-w(g.ds[k]),Y(g.ys[k]));
      ctx.closePath(); ctx.fillStyle=rgba(col,S.alpha/100); ctx.fill(); ctx.strokeStyle=col; ctx.lineWidth=1.5; ctx.stroke();
      if(S.points){ const pts=g.raw.length>400?g.raw.filter((_,k)=>k%Math.ceil(g.raw.length/400)===0):g.raw; ctx.fillStyle=_th.dark?'rgba(226,232,240,0.55)':'rgba(30,30,30,0.55)'; pts.forEach((v,k)=>{ const jx=((Math.sin(k*12.9898+i*78.233)*43758.5453)%1+1)%1-0.5; ctx.beginPath(); ctx.arc(cx+jx*hw*0.7,Y(v),1.8,0,6.2832); ctx.fill(); }); }
      const s=g.stats;
      if(S.box&&s.n>1){
        const iqr=s.q3-s.q1, wl=g.v.find(v=>v>=s.q1-1.5*iqr), wh=[...g.v].reverse().find(v=>v<=s.q3+1.5*iqr);
        ctx.strokeStyle=ink; ctx.lineWidth=1.5; ctx.beginPath(); ctx.moveTo(cx,Y(wl)); ctx.lineTo(cx,Y(wh)); ctx.stroke();
        ctx.fillStyle=ink; ctx.fillRect(cx-4,Y(s.q3),8,Math.max(1,Y(s.q1)-Y(s.q3)));
        ctx.fillStyle=_th.paper; ctx.beginPath(); ctx.arc(cx,Y(s.med),2.6,0,6.2832); ctx.fill();
      }
      if(S.mean){ const my=Y(s.mean); ctx.fillStyle='#e8312a'; ctx.strokeStyle=_th.paper; ctx.lineWidth=1; ctx.beginPath(); ctx.moveTo(cx,my-5); ctx.lineTo(cx+5,my); ctx.lineTo(cx,my+5); ctx.lineTo(cx-5,my); ctx.closePath(); ctx.fill(); ctx.stroke(); }
      /* x label */
      ctx.fillStyle=ink; ctx.font='11px sans-serif'; const lx=cx, ly=mg.top+ph+8;
      if(rotate){ ctx.save(); ctx.translate(lx,ly); ctx.rotate(-Math.PI/4); ctx.textAlign='right'; ctx.textBaseline='middle'; ctx.fillText(g.name,4,4); ctx.restore(); } else { ctx.textAlign='center'; ctx.textBaseline='top'; ctx.fillText(g.name,lx,ly); }
      geo.push({cx,hw,g});
    });
    ctx.fillStyle=dim; ctx.font='12px sans-serif'; ctx.textBaseline='alphabetic'; ctx.textAlign='center';
    ctx.save(); ctx.translate(13,mg.top+ph/2); ctx.rotate(-Math.PI/2); ctx.fillText(yl,0,0); ctx.restore();
    canvas._vio={geo,mg,pw,ph,slot};
    setStatus('Violin: '+gs.length+' distribution'+(gs.length>1?'s':'')+' · bandwidth ×'+S.bw+(S.trim?' · trimmed to data':'')+' — hover for statistics; Graph Format ▸ Violin Settings… to restyle.');
  }

  let tip=null;
  const mc=$('mainChart');
  if(mc){
    mc.addEventListener('mousemove',e=>{
      if(!mc._isViolin||!mc._vio) return; const v=mc._vio, r=mc.getBoundingClientRect(), x=(e.clientX-r.left)*mc.width/r.width, y=(e.clientY-r.top)*mc.height/r.height;
      if(!tip){ tip=document.createElement('div'); tip.id='psVioTip'; tip.style.cssText='position:fixed;z-index:99998;pointer-events:none;background:rgba(20,24,30,.92);color:#fff;font:12px Arial,sans-serif;padding:6px 9px;border-radius:4px;display:none;line-height:1.45'; document.body.appendChild(tip); }
      const i=Math.floor((x-v.mg.left)/v.slot);
      if(i<0||i>=v.geo.length||y<v.mg.top||y>v.mg.top+v.ph){ tip.style.display='none'; return; }
      const s=v.geo[i].g.stats;
      tip.innerHTML='<b>'+v.geo[i].g.name+'</b> (n='+s.n+')<br>mean '+fmt(s.mean)+' · SD '+fmt(s.sd)+'<br>median '+fmt(s.med)+' · IQR '+fmt(s.q1)+' – '+fmt(s.q3)+'<br>range '+fmt(s.min)+' – '+fmt(s.max);
      tip.style.left=Math.min(innerWidth-230,e.clientX+14)+'px'; tip.style.top=(e.clientY+14)+'px'; tip.style.display='block';
    });
    mc.addEventListener('mouseleave',()=>{ if(tip) tip.style.display='none'; });
  }
  window.addEventListener('resize',()=>{ const c=$('mainChart'); if(c&&c._isViolin) render(); });
  const db=$('darkBtn'); if(db) db.addEventListener('click',()=>setTimeout(()=>{ const c=$('mainChart'); if(c&&c._isViolin) render(); },60));

  function dialog(){
    const o=S, row=(...c)=>'<div style="display:flex;gap:6px;margin-top:5px">'+c.map(x=>'<div style="flex:1">'+x+'</div>').join('')+'</div>';
    showPrompt('Violin Settings',
      '<div class="small" style="margin-bottom:6px">Choose <b>Violin Plot</b> as the graph type and tick the Y columns to compare.</div>'+
      row('Bandwidth × (1 = automatic)<br><input class="num" type="number" id="vBw" min="0.2" max="4" step="0.1" style="width:100%" value="'+o.bw+'">','Fill opacity %<br><input class="num" type="number" id="vAl" min="10" max="100" step="5" style="width:100%" value="'+o.alpha+'">')+
      row('Width scaling<br><select class="num" id="vSc" style="width:100%"><option value="width"'+(o.scale==='width'?' selected':'')+'>Equal max width</option><option value="area"'+(o.scale==='area'?' selected':'')+'>Equal area (compare densities)</option></select>','')+
      '<div style="margin-top:8px;display:flex;flex-wrap:wrap;gap:12px"><label><input type="checkbox" id="vTr"'+(o.trim?' checked':'')+'> Trim to data range</label><label><input type="checkbox" id="vBx"'+(o.box?' checked':'')+'> Inner box &amp; median</label><label><input type="checkbox" id="vMn"'+(o.mean?' checked':'')+'> Mean marker</label><label><input type="checkbox" id="vPt"'+(o.points?' checked':'')+'> Show data points</label><label><input type="checkbox" id="vGr"'+(o.grid?' checked':'')+'> Grid lines</label></div>',
      ()=>{
        const n=id=>parseFloat($(id).value);
        S.bw=isFinite(n('vBw'))?Math.max(0.2,Math.min(4,n('vBw'))):1; S.alpha=isFinite(n('vAl'))?Math.max(10,Math.min(100,n('vAl'))):55; S.scale=$('vSc').value;
        S.trim=$('vTr').checked; S.box=$('vBx').checked; S.mean=$('vMn').checked; S.points=$('vPt').checked; S.grid=$('vGr').checked;
        persist(); const sl=$('chartTypeSelect'); if(sl.value!=='violin') sl.value='violin'; plotGraph();
      });
  }
  window._psFormat.add('Violin Settings…',dialog);
  window._psViolin={render,open:dialog};
  (async()=>{ try{ const s=await storeGet('style:violin',false); if(s&&!window._psExplicitProjectLoaded){ Object.assign(S,JSON.parse(s)); const c=$('mainChart'); if(c&&c._isViolin) render(); } }catch(e){} })();
})();

/* ===== v21 step 32 (plan 5/20): Waterfall chart — running total of positive/negative changes, subtotal rows, final total bar, connectors, value labels, hover read-out ===== */
(function(){
  if(!window._psFormat) return;
  const $=id=>document.getElementById(id);
  const S=window._psWf=window._psWf||{start:0,final:true,connect:true,labels:true,dec:1,totals:'',pos:'#2e9e5b',neg:'#d64545',tot:'#3b6fb6'};
  const persist=()=>{ try{ storeSet('style:waterfall',JSON.stringify(S),false); }catch(e){} };
  const fmt=(v,d)=>{ if(!isFinite(v)) return '—'; const a=Math.abs(v); return (a!==0&&(a>=1e6||a<1e-3))?v.toExponential(2):(+v.toFixed(d===undefined?3:d)).toString(); };
  function niceTicks(lo,hi,n){ const span=hi-lo||1, raw=span/n, mag=Math.pow(10,Math.floor(Math.log10(raw))), f=raw/mag, step=(f<1.5?1:f<3?2:f<7?5:10)*mag, out=[]; for(let v=Math.ceil(lo/step)*step; v<=hi+step*1e-9; v+=step) out.push(+v.toPrecision(12)); return out; }

  function getBars(){
    let yi=[...document.querySelectorAll('.ycheck:checked')].map(c=>+c.value).filter(i=>columns[i])[0];
    if(yi===undefined) yi=columns.findIndex(c=>c.type==='Y'); if(yi<0||!columns[yi]) return null;
    const xi=+($('xColSelect')||{}).value, hasLab=columns[xi]&&xi!==yi;
    const totRows=new Set(String(S.totals).split(',').map(s=>parseInt(s.trim(),10)).filter(n=>n>0));
    const excl=window._excludedRowIndices||new Set(), bars=[]; let run=+S.start||0;
    if(S.start) bars.push({label:'Start',kind:'total',from:0,to:run,delta:run,cum:run});
    for(let r=0;r<numRows;r++){
      if(excl.has&&excl.has(r)) continue;
      const v=parseFloat(columns[yi].values[r]); if(!isFinite(v)) continue;
      let lab=String(r+1); if(hasLab){ const raw=columns[xi].values[r]; if(raw!==''&&raw!=null) lab=String(raw); }
      if(totRows.has(r+1)){ bars.push({label:lab,kind:'total',from:0,to:run,delta:run,cum:run}); continue; }
      bars.push({label:lab,kind:v>=0?'pos':'neg',from:run,to:run+v,delta:v,cum:run+v}); run+=v;
    }
    if(!bars.length) return null;
    if(S.final) bars.push({label:'Total',kind:'total',from:0,to:run,delta:run,cum:run});
    return {bars,name:columns[yi].longName||columns[yi].name};
  }

  function render(){
    const canvas=$('mainChart'); canvas.style.display='block';
    const ctx=canvas.getContext('2d');
    if(!(ctx&&ctx._isSvgCtx)){ if(typeof window.destroyChart==='function') try{ window.destroyChart(); }catch(_){} const rect=canvas.parentElement.getBoundingClientRect(); canvas.width=Math.max(240,Math.floor(rect.width)); canvas.height=Math.max(240,Math.floor(rect.height)); }
    canvas._isWater=true; canvas._isContour=false; canvas._isHeat=false; canvas._isViolin=false; canvas._isSvgDock=false; canvas._psSvgDock=null; canvas._psk=null;
    const W=canvas.width, H=canvas.height; ctx.clearRect(0,0,W,H);
    const _th=window._psInkSet?window._psInkSet():(()=>{const dk=document.body.getAttribute('data-theme')==='dark';return{dark:dk,ink:dk?'#e2e8f0':'#222',dim:dk?'#94a3b8':'#555',paper:dk?'#1e242c':'#fff',grid:dk?'rgba(148,163,184,0.22)':'rgba(128,128,128,0.22)'};})(); const ink=_th.ink, dim=_th.dim;
    const d=getBars();
    if(!d){ ctx.fillStyle=dim; ctx.font='13px sans-serif'; ctx.textAlign='center'; ctx.fillText('Waterfall needs a numeric Y column of changes — tick one column, then Plot.',W/2,H/2); setStatus('Waterfall: no numeric data.'); return; }
    const bars=d.bars, n=bars.length;
    let lo=__psMin([0,...bars.map(b=>Math.min(b.from,b.to))]), hi=__psMax([0,...bars.map(b=>Math.max(b.from,b.to))]); const pad=(hi-lo||1)*0.08; hi+=pad*1.8; if(lo<0) lo-=pad*1.8;
    const rotate=n>8||bars.some(b=>b.label.length>9), labH=rotate?Math.min(100,14+__psMax([...bars.map(b=>b.label.length)])*5):24;
    const mg={left:64,right:18,top:22,bottom:labH+30}, pw=W-mg.left-mg.right, ph=H-mg.top-mg.bottom; if(pw<30||ph<30) return;
    const Y=v=>mg.top+ph-(v-lo)/(hi-lo)*ph, slot=pw/n, bw=Math.min(slot*0.66,90);
    ctx.font='11px sans-serif'; ctx.textBaseline='middle'; ctx.textAlign='right'; ctx.lineWidth=1;
    niceTicks(lo,hi,Math.max(3,Math.floor(ph/42))).forEach(t=>{ const y=Y(t); ctx.strokeStyle='rgba(128,128,128,0.22)'; ctx.beginPath(); ctx.moveTo(mg.left,y); ctx.lineTo(mg.left+pw,y); ctx.stroke(); ctx.strokeStyle=ink; ctx.beginPath(); ctx.moveTo(mg.left-4,y); ctx.lineTo(mg.left,y); ctx.stroke(); ctx.fillStyle=ink; ctx.fillText(fmt(t,6),mg.left-7,y); });
    ctx.strokeStyle=ink; ctx.strokeRect(mg.left+0.5,mg.top+0.5,pw,ph);
    if(lo<0){ ctx.strokeStyle=ink; ctx.lineWidth=1.2; ctx.beginPath(); ctx.moveTo(mg.left,Y(0)); ctx.lineTo(mg.left+pw,Y(0)); ctx.stroke(); }
    const geo=[], late=[]; let lastR=-1e9; /* labels are thinned instead of overlapping */
    ctx.font='11px sans-serif'; const every=Math.max(1,Math.ceil((rotate?15:Math.max(...bars.map(b=>ctx.measureText(b.label).width))+6)/slot));
    bars.forEach((b,i)=>{
      const cx=mg.left+slot*(i+0.5), x0=cx-bw/2, y1=Y(Math.max(b.from,b.to)), y2=Y(Math.min(b.from,b.to));
      ctx.fillStyle=b.kind==='pos'?S.pos:(b.kind==='neg'?S.neg:S.tot); ctx.fillRect(x0,y1,bw,Math.max(1,y2-y1));
      if(S.connect&&i<n-1){ const nx=mg.left+slot*(i+1.5)-bw/2; ctx.strokeStyle=_th.dark?'rgba(148,163,184,0.75)':'rgba(90,90,90,0.7)'; ctx.setLineDash([3,3]); ctx.lineWidth=1; ctx.beginPath(); ctx.moveTo(x0+bw,Y(b.cum)); ctx.lineTo(nx,Y(b.cum)); ctx.stroke(); ctx.setLineDash([]); }
      if(S.labels){ ctx.fillStyle=ink; ctx.font='11px sans-serif'; ctx.textAlign='center'; const txt=(b.kind==='total'?'':(b.delta>0?'+':''))+fmt(b.delta,S.dec); const up=b.kind!=='neg'; ctx.textBaseline=up?'bottom':'top'; const tw=ctx.measureText(txt).width/2; if(b.kind==='total'||(cx-tw>lastR+3&&!(bars[n-1].kind==='total'&&cx+tw>mg.left+slot*(n-0.5)-tw))){ late.push([txt,cx,up?y1-3:y2+3,up]); lastR=cx+tw; } }
      ctx.fillStyle=ink; ctx.font='11px sans-serif'; const ly=mg.top+ph+8;
      if(b.kind==='total'?false:(i%every!==0||(bars[n-1].kind==='total'&&n-1-i<every))){} else if(rotate){ ctx.save(); ctx.translate(cx,ly); ctx.rotate(-Math.PI/4); ctx.textAlign='right'; ctx.textBaseline='middle'; ctx.fillText(b.label,4,4); ctx.restore(); } else { ctx.textAlign='center'; ctx.textBaseline='top'; ctx.fillText(b.label,cx,ly); }
      geo.push({x0,x1:x0+bw,b});
    });
    ctx.font='11px sans-serif'; ctx.textAlign='center'; ctx.lineJoin='round'; late.forEach(q=>{ ctx.textBaseline=q[3]?'bottom':'top'; ctx.strokeStyle=_th.paper; ctx.lineWidth=3; ctx.strokeText(q[0],q[1],q[2]); ctx.fillStyle=ink; ctx.fillText(q[0],q[1],q[2]); }); ctx.lineWidth=1;
    ctx.fillStyle=dim; ctx.font='12px sans-serif'; ctx.textBaseline='alphabetic'; ctx.textAlign='center';
    const yl=($('yAxisLabelInput')&&$('yAxisLabelInput').value.trim())||d.name;
    ctx.save(); ctx.translate(13,mg.top+ph/2); ctx.rotate(-Math.PI/2); ctx.fillText(yl,0,0); ctx.restore();
    canvas._wf={geo,mg,pw,ph,slot,n};
    const last=bars[n-1];
    setStatus('Waterfall: '+n+' bars, ending at '+fmt(last.cum,4)+'. Hover for details; Graph Format ▸ Waterfall Settings… to change start value, subtotals and colours.');
  }

  let tip=null; const mc=$('mainChart');
  if(mc){
    mc.addEventListener('mousemove',e=>{
      if(!mc._isWater||!mc._wf) return; const w=mc._wf, r=mc.getBoundingClientRect(), x=(e.clientX-r.left)*mc.width/r.width, y=(e.clientY-r.top)*mc.height/r.height;
      if(!tip){ tip=document.createElement('div'); tip.id='psWfTip'; tip.style.cssText='position:fixed;z-index:99998;pointer-events:none;background:rgba(20,24,30,.92);color:#fff;font:12px Arial,sans-serif;padding:6px 9px;border-radius:4px;display:none;line-height:1.45'; document.body.appendChild(tip); }
      const i=Math.floor((x-w.mg.left)/w.slot);
      if(i<0||i>=w.n||y<w.mg.top||y>w.mg.top+w.ph){ tip.style.display='none'; return; }
      const b=w.geo[i].b;
      tip.innerHTML='<b>'+b.label+'</b><br>'+(b.kind==='total'?'total':'change')+' '+(b.kind!=='total'&&b.delta>0?'+':'')+fmt(b.delta,4)+'<br>running total '+fmt(b.cum,4);
      tip.style.left=Math.min(innerWidth-190,e.clientX+14)+'px'; tip.style.top=(e.clientY+14)+'px'; tip.style.display='block';
    });
    mc.addEventListener('mouseleave',()=>{ if(tip) tip.style.display='none'; });
  }
  window.addEventListener('resize',()=>{ const c=$('mainChart'); if(c&&c._isWater) render(); });
  const db=$('darkBtn'); if(db) db.addEventListener('click',()=>setTimeout(()=>{ const c=$('mainChart'); if(c&&c._isWater) render(); },60));

  function dialog(){
    const o=S, row=(...c)=>'<div style="display:flex;gap:6px;margin-top:5px">'+c.map(x=>'<div style="flex:1">'+x+'</div>').join('')+'</div>', col=(id,l,v)=>l+'<br><input type="color" id="'+id+'" style="width:100%;height:24px" value="'+v+'">';
    showPrompt('Waterfall Settings',
      '<div class="small" style="margin-bottom:6px">Choose <b>Waterfall</b> as the graph type. The first ticked Y column holds the changes; the X column supplies the bar labels.</div>'+
      row('Starting value<br><input class="num" id="wfSt" style="width:100%" value="'+o.start+'">','Label decimals<br><input class="num" type="number" id="wfDec" min="0" max="6" style="width:100%" value="'+o.dec+'">')+
      row('Subtotal rows (row numbers, comma-separated)<br><input class="num" id="wfTot" style="width:100%" placeholder="e.g. 4, 8" value="'+o.totals+'">','')+
      row(col('wfPos','Increase colour',o.pos),col('wfNeg','Decrease colour',o.neg),col('wfTc','Total colour',o.tot))+
      '<div style="margin-top:8px;display:flex;flex-wrap:wrap;gap:12px"><label><input type="checkbox" id="wfFin"'+(o.final?' checked':'')+'> Final total bar</label><label><input type="checkbox" id="wfCn"'+(o.connect?' checked':'')+'> Connector lines</label><label><input type="checkbox" id="wfLb"'+(o.labels?' checked':'')+'> Value labels</label></div>',
      ()=>{
        const st=parseFloat($('wfSt').value); S.start=isFinite(st)?st:0; const dc=parseInt($('wfDec').value,10); S.dec=isFinite(dc)?Math.max(0,Math.min(6,dc)):1;
        S.totals=$('wfTot').value.replace(/[^0-9,\s]/g,'').trim(); S.pos=$('wfPos').value; S.neg=$('wfNeg').value; S.tot=$('wfTc').value;
        S.final=$('wfFin').checked; S.connect=$('wfCn').checked; S.labels=$('wfLb').checked; persist();
        const sl=$('chartTypeSelect'); if(sl.value!=='waterfall') sl.value='waterfall'; plotGraph();
      });
  }
  window._psFormat.add('Waterfall Settings…',dialog);
  window._psWaterfall={render,open:dialog};
  (async()=>{ try{ const s=await storeGet('style:waterfall',false); if(s){ Object.assign(S,JSON.parse(s)); const c=$('mainChart'); if(c&&c._isWater) render(); } }catch(e){} })();
})();

/* ===== v21 step 33 (plan 6/20): Legend editor — position (incl. inside plot), alignment, title, font size, symbol shape, reverse order, per-entry rename/hide, frame & background ===== */
(function(){
  if(!window._psFormat||!window.Chart) return;
  const $=id=>document.getElementById(id);
  const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const S=window._psLegend=window._psLegend||{names:{},hidden:[]};
  const persist=()=>{ try{ storeSet('style:legend',JSON.stringify(S),false); }catch(e){} };
  const customised=()=>S.position||S.align||S.title||S.size||S.box||S.symbol||S.reverse||S.frame||Object.keys(S.names||{}).length||(S.hidden||[]).length;

  Chart.register({id:'psLegend',
    beforeUpdate(c){
      if(window._psLegendProReg || c.canvas.id!=='mainChart'||c._psLegendDone) return; c._psLegendDone=true;
      const lg=c.options.plugins&&c.options.plugins.legend; if(!lg||!customised()) return;
      if(S.position&&S.position.indexOf('in-')===0){ lg.display=false; c._psInside=true; } else if(S.position) lg.position=S.position;
      if(S.align) lg.align=S.align;
      if(S.title){ lg.title.display=true; lg.title.text=S.title; }
      const L=lg.labels;
      if(S.size) L.font={size:S.size};
      if(S.box) L.boxWidth=S.box;
      if(S.symbol==='line'){ L.usePointStyle=false; L.boxHeight=2; } else if(S.symbol){ L.usePointStyle=true; L.pointStyle=S.symbol; }
      if(S.reverse) lg.reverse=true;
      const gen=Chart.defaults.plugins.legend.labels.generateLabels;
      L.generateLabels=function(chart){
        return gen(chart).filter(it=>!(S.hidden||[]).includes(it.text)).map(it=>{ const nm=S.names&&S.names[it.text]; if(nm) it.text=nm; return it; });
      };
    },
    afterDraw(c){
      if(window._psLegendProReg||c.canvas.id!=='mainChart'||!c._psInside||!c.chartArea) return;
      const showLg=$('showLegend'); if(showLg&&!showLg.checked) return;
      const gen=Chart.defaults.plugins.legend.labels.generateLabels;
      let items=gen(c).filter(it=>!(S.hidden||[]).includes(it.text)).map(it=>({t:(S.names&&S.names[it.text])||it.text,f:it.fillStyle,s:it.strokeStyle,hid:it.hidden}));
      if(S.reverse) items.reverse(); if(!items.length) return;
      const ctx=c.ctx,a=c.chartArea,fs=S.size||12,bw=S.box||14,pad=7,rowH=fs+6;
      ctx.save(); ctx.font=fs+'px '+(Chart.defaults.font.family||'sans-serif'); ctx.textBaseline='middle';
      const tw=__psMax([...items.map(i=>ctx.measureText(i.t).width),S.title?ctx.measureText(S.title).width:0]);
      const w=pad*2+bw+6+tw, h=pad*2+items.length*rowH+(S.title?rowH:0);
      const right=S.position.indexOf('r')>0&&S.position.slice(-1)==='r', bottom=S.position.slice(-2,-1)==='b';
      const x0=right?a.right-w-8:a.left+8, y0=bottom?a.bottom-h-8:a.top+8;
      if(S.frame!==false){ ctx.fillStyle=S.bg||'rgba(255,255,255,0.88)'; ctx.fillRect(x0,y0,w,h); ctx.strokeStyle='#555'; ctx.lineWidth=1; ctx.strokeRect(x0+0.5,y0+0.5,w,h); }
      let y=y0+pad+rowH/2; ctx.fillStyle=getComputedStyle(document.body).getPropertyValue('--ink')||'#222';
      if(S.title){ ctx.textAlign='left'; ctx.fillText(S.title,x0+pad,y); y+=rowH; }
      items.forEach(i=>{
        const sx=x0+pad; ctx.globalAlpha=i.hid?0.4:1;
        if(S.symbol==='line'){ ctx.strokeStyle=i.s||i.f; ctx.lineWidth=2.5; ctx.beginPath(); ctx.moveTo(sx,y); ctx.lineTo(sx+bw,y); ctx.stroke(); }
        else if(S.symbol==='circle'){ ctx.fillStyle=i.f; ctx.strokeStyle=i.s; ctx.lineWidth=1.5; ctx.beginPath(); ctx.arc(sx+bw/2,y,Math.min(bw,fs)/2,0,6.2832); ctx.fill(); ctx.stroke(); }
        else if(S.symbol==='triangle'){ ctx.fillStyle=i.f; ctx.strokeStyle=i.s; ctx.beginPath(); ctx.moveTo(sx+bw/2,y-fs/2); ctx.lineTo(sx+bw,y+fs/2); ctx.lineTo(sx,y+fs/2); ctx.closePath(); ctx.fill(); ctx.stroke(); }
        else { ctx.fillStyle=i.f; ctx.strokeStyle=i.s; ctx.lineWidth=1.5; const hh=S.symbol==='rect'||S.symbol==='rectRounded'?Math.min(bw,fs):fs*0.7; ctx.fillRect(sx,y-hh/2,bw,hh); ctx.strokeRect(sx,y-hh/2,bw,hh); }
        ctx.globalAlpha=1; ctx.fillStyle=getComputedStyle(document.body).getPropertyValue('--ink')||'#222'; ctx.textAlign='left'; ctx.fillText(i.t,sx+bw+6,y); y+=rowH;
      });
      ctx.restore();
    },
    beforeDraw(c){
      if(window._psLegendProReg || c.canvas.id!=='mainChart'||!S.frame||!c.legend||c._psInside||!c.options.plugins.legend.display) return;
      const l=c.legend; if(!(l.width>0&&l.height>0)) return; const ctx=c.ctx;
      ctx.save(); ctx.fillStyle=S.bg||'rgba(255,255,255,0.88)'; ctx.fillRect(l.left-4,l.top-3,l.width+8,l.height+6);
      ctx.strokeStyle='#555'; ctx.lineWidth=1; ctx.strokeRect(l.left-3.5,l.top-2.5,l.width+7,l.height+5); ctx.restore();
    }
  });

  function dialog(){
    const cdt=window.chart; const dss=(cdt&&cdt.data&&cdt.data.datasets)||[];
    if(!cdt||!dss.length||!cdt.options||!cdt.options.plugins||!cdt.options.plugins.legend) return showNotice('Legend','Plot a standard line / scatter / bar graph first — heatmap, violin and waterfall have no legend.');
    const origNames=dss.map(d=>d._psOrigLabel||d.label).filter(n=>n!==undefined&&n!=='');
    const uniq=[...new Set(origNames)];
    const o=S, sel=(id,opts,cur)=>'<select class="num" style="width:100%" id="'+id+'">'+opts.map(p=>'<option value="'+p[0]+'"'+(String(p[0])===String(cur||'')?' selected':'')+'>'+p[1]+'</option>').join('')+'</select>';
    const row=(...c)=>'<div style="display:flex;gap:6px;margin-top:5px">'+c.map(x=>'<div style="flex:1">'+x+'</div>').join('')+'</div>';
    const entries=uniq.map((n,i)=>'<div style="display:flex;gap:6px;align-items:center;margin-top:4px"><input type="checkbox" class="lgVis" data-n="'+esc(n)+'"'+((o.hidden||[]).includes(n)?'':' checked')+' title="Show in legend"><span class="small" style="width:34%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="'+esc(n)+'">'+esc(n)+'</span><input class="num lgName" data-n="'+esc(n)+'" style="flex:1" placeholder="rename…" value="'+esc((o.names||{})[n]||'')+'"></div>').join('');
    showPrompt('Legend',
      '<div style="max-height:62vh;overflow:auto">'+
      '<label><input type="checkbox" id="lgShow"'+(($('showLegend')||{}).checked?' checked':'')+'> Show legend</label>'+
      row('Position<br>'+sel('lgPos',[['','Chart default (top)'],['top','Top'],['bottom','Bottom'],['left','Left'],['right','Right'],['in-tl','Inside plot — top left'],['in-tr','Inside plot — top right'],['in-bl','Inside plot — bottom left'],['in-br','Inside plot — bottom right']],o.position),'Alignment<br>'+sel('lgAl',[['','Centre'],['start','Start'],['end','End']],o.align))+
      row('Symbol<br>'+sel('lgSym',[['','Box (default)'],['circle','Circle'],['rect','Square'],['rectRounded','Rounded'],['triangle','Triangle'],['line','Line']],o.symbol),'Font size<br><input class="num" type="number" id="lgSz" min="6" max="32" placeholder="auto" style="width:100%" value="'+(o.size||'')+'">')+
      row('Title<br><input class="num" id="lgTi" style="width:100%" placeholder="none" value="'+esc(o.title||'')+'">','Symbol width<br><input class="num" type="number" id="lgBx" min="4" max="60" placeholder="auto" style="width:100%" value="'+(o.box||'')+'">')+
      '<div style="margin:8px 0;display:flex;flex-wrap:wrap;gap:12px"><label><input type="checkbox" id="lgRev"'+(o.reverse?' checked':'')+'> Reverse order</label><label><input type="checkbox" id="lgFr"'+(o.frame?' checked':'')+'> Frame &amp; background</label></div>'+
      '<fieldset style="border:1px solid #bbb;padding:6px"><legend><b>Entries</b> <span class="small">(untick to hide, type to rename)</span></legend>'+entries+'</fieldset>'+
      '<label style="display:block;margin-top:8px"><input type="checkbox" id="lgReset"> Reset legend to defaults</label></div>',
      ()=>{
        if($('lgReset').checked){ Object.keys(S).forEach(k=>delete S[k]); S.names={}; S.hidden=[]; persist(); plotGraph(); return setStatus('Legend reset.'); }
        const n=id=>{ const v=parseFloat($(id).value); return isFinite(v)?v:undefined; };
        S.position=$('lgPos').value||undefined; S.align=$('lgAl').value||undefined; S.symbol=$('lgSym').value||undefined; S.size=n('lgSz'); S.box=n('lgBx');
        S.title=$('lgTi').value.trim()||undefined; S.reverse=$('lgRev').checked||undefined; S.frame=$('lgFr').checked||undefined;
        S.names={}; S.hidden=[];
        document.querySelectorAll('.lgName').forEach(i=>{ const v=i.value.trim(); if(v) S.names[i.dataset.n]=v; });
        document.querySelectorAll('.lgVis').forEach(i=>{ if(!i.checked) S.hidden.push(i.dataset.n); });
        const sh=$('showLegend'); if(sh) sh.checked=$('lgShow').checked;
        persist(); plotGraph(); setStatus('Legend updated — kept for every re-plot.');
      });
  }
  window._psFormat.add('Legend…',dialog);
  window._psLegendEditor={open(){ if(window.PS_LEGEND_PRO&&PS_LEGEND_PRO.open) return PS_LEGEND_PRO.open(); return dialog(); }};
  (async()=>{ try{ const s=await storeGet('style:legend',false); if(s){ const v=JSON.parse(s); S.names=v.names||{}; S.hidden=v.hidden||[]; Object.assign(S,v); if(window.chart&&customised()) plotGraph(); } }catch(e){} })();
})();

/* ===== v21 step 34 (plan 7/20): Layers & Right Axis — assign series to left/right layer, full right-axis control (title, range, log, reverse, step, decimals, grid), colour-matched axes ===== */
(function(){
  if(!window._psFormat||!window.Chart) return;
  const $=id=>document.getElementById(id);
  const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const L=window._psLayer=window._psLayer||{matchL:false,matchR:true};
  const persist=()=>{ try{ storeSet('style:layers',JSON.stringify(L),false); }catch(e){} };
  const num=v=>{ v=String(v).trim(); if(v==='') return undefined; const n=parseFloat(v); return isNaN(n)?undefined:n; };

  /* scale type (linear/log) must be decided before Chart.js builds its scales, so set it on the raw config in beforeInit */
  Chart.register({id:'psScaleType',beforeInit(c){
    try{
      if(c.canvas.id!=='mainChart'||!window._psAxis) return; const sc=c.config.options&&c.config.options.scales; if(!sc) return;
      ['x','y','y1'].forEach(k=>{ const o=window._psAxis[k], s=sc[k]; if(!s||s.type==='category') return; if(window._psAxisMasterManaged && window._psAxisMasterManaged(k)){ s.type=(window._psAxisMasterUseLog10 && window._psAxisMasterUseLog10(k))?'logarithmic':'linear'; return; } if(o&&o.scale&&(k==='y'||k==='y1')) s.type=(o.scale==='log')?'logarithmic':'linear'; });
    }catch(e){}
  }});
  Chart.register({id:'psLayers',beforeUpdate(c){
    if(c.canvas.id!=='mainChart') return;
    const sc=c.options.scales; if(!sc) return;
    const paint=(key,id)=>{
      const s=sc[key]; if(!s) return; const ds=(c.data.datasets||[]).find(d=>(d.yAxisID||'y')===id&&d.borderColor&&typeof d.borderColor==='string'&&!d._isDynamicFit); if(!ds) return;
      const col=ds.borderColor; if(s.ticks) s.ticks.color=col; if(s.title) s.title.color=col; if(s.border){ s.border.display=true; s.border.color=col; }
    };
    if(L.matchR) paint('y1','y1');
    if(L.matchL&&sc.y1) paint('y','y');
  }});

  function dialog(){
    const ys=[...document.querySelectorAll('.ycheck:checked')].map(c=>+c.value).filter(i=>columns[i]);
    if(!ys.length) return showNotice('Layers & Right Axis','Tick at least one Y column in the Graph tab first.');
    const ax=window._axis2Cols||new Set(), o=(window._psAxis&&window._psAxis.y1)||{};
    const sc=window.chart&&chart.scales&&chart.scales.y1, cur=sc?(Math.round(sc.min*1e4)/1e4+' to '+Math.round(sc.max*1e4)/1e4):'(no series on the right axis yet)';
    const rows=ys.map(ci=>'<div style="display:flex;gap:6px;align-items:center;margin-top:4px"><span class="small" style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+esc(columns[ci].longName||columns[ci].name)+'</span>'+
      '<select class="num lyAs" data-ci="'+ci+'"><option value="L">Left axis (layer 1)</option><option value="R"'+(ax.has(ci)?' selected':'')+'>Right axis (layer 2)</option></select></div>').join('');
    const row=(...c)=>'<div style="display:flex;gap:6px;margin-top:5px">'+c.map(x=>'<div style="flex:1">'+x+'</div>').join('')+'</div>';
    showPrompt('Layers & Right Axis',
      '<div style="max-height:64vh;overflow:auto"><fieldset style="border:1px solid #bbb;padding:6px;margin:0 0 8px"><legend><b>Assign series to a layer</b></legend>'+rows+'</fieldset>'+
      '<fieldset style="border:1px solid #bbb;padding:6px;margin:0 0 8px"><legend><b>Right axis</b></legend>'+
      '<label>Title<br><input class="num" id="lyT" style="width:100%" placeholder="auto" value="'+esc(o.title||'')+'"></label>'+
      row('Min<br><input class="num" id="lyMn" style="width:100%" placeholder="auto" value="'+(o.min!==undefined?o.min:'')+'">','Max<br><input class="num" id="lyMx" style="width:100%" placeholder="auto" value="'+(o.max!==undefined?o.max:'')+'">')+
      '<div class="small" style="margin:2px 0">Current range: '+cur+'</div>'+
      row('Scale<br><select class="num" id="lySc" style="width:100%"><option value="linear">Linear</option><option value="log"'+(o.scale==='log'?' selected':'')+'>Log10</option></select>','Tick step<br><input class="num" id="lySt" style="width:100%" placeholder="auto" value="'+(o.step!==undefined?o.step:'')+'">','Decimals<br><input class="num" id="lyDc" style="width:100%" placeholder="auto" value="'+(o.dec!==undefined?o.dec:'')+'">')+
      '<div style="margin-top:6px;display:flex;flex-wrap:wrap;gap:12px"><label><input type="checkbox" id="lyRv"'+(o.reverse?' checked':'')+'> Reverse</label><label><input type="checkbox" id="lyGr"'+(o.grid?' checked':'')+'> Show right-axis grid</label></div></fieldset>'+
      '<div style="display:flex;flex-wrap:wrap;gap:12px"><label><input type="checkbox" id="lyMR"'+(L.matchR?' checked':'')+'> Colour right axis like its first series</label><label><input type="checkbox" id="lyML"'+(L.matchL?' checked':'')+'> Colour left axis like its first series</label></div>'+
      '<label style="display:block;margin-top:8px"><input type="checkbox" id="lyRs"> Reset right-axis settings to automatic</label></div>',
      ()=>{
        const set=new Set(); document.querySelectorAll('.lyAs').forEach(s=>{ if(s.value==='R') set.add(+s.dataset.ci); });
        /* keep right-axis flags of columns that are not currently ticked */
        (window._axis2Cols||new Set()).forEach(ci=>{ if(!ys.includes(ci)) set.add(ci); });
        window._axis2Cols=set; document.querySelectorAll('.axisToggle').forEach(ch=>ch.classList.toggle('on',set.has(+ch.dataset.ci)));
        window._psAxis=window._psAxis||{};
        if($('lyRs').checked) delete window._psAxis.y1;
        else{
          const mn=num($('lyMn').value), mx=num($('lyMx').value), sc2=$('lySc').value;
          if(mn!==undefined&&mx!==undefined&&mn>=mx) return setStatus('Right axis: Min must be smaller than Max — right-axis settings were not changed.');
          if(sc2==='log'&&((mn!==undefined&&mn<=0)||(mx!==undefined&&mx<=0))) return setStatus('Log right axis needs Min/Max above 0 — right-axis settings were not changed.');
          const d=num($('lyDc').value);
          window._psAxis.y1={title:$('lyT').value.trim(),min:mn,max:mx,scale:sc2,step:num($('lySt').value),dec:(d>=0&&d<=10)?Math.floor(d):undefined,reverse:$('lyRv').checked,grid:$('lyGr').checked};
        }
        L.matchR=$('lyMR').checked; L.matchL=$('lyML').checked; persist();
        if(window.snapshotState) snapshotState();
        plotGraph(); if(window.scheduleAutosave) scheduleAutosave();
        setStatus(set.size?'Layers updated — '+set.size+' series on the right axis.':'Layers updated — all series on the left axis.');
      });
  }
  window._psFormat.add('Layers & Right Axis…',dialog);
  window._psLayers={open:dialog};
  (async()=>{ try{ const s=await storeGet('style:layers',false); if(s){ Object.assign(L,JSON.parse(s)); if(window.chart) plotGraph(); } }catch(e){} })();
})();

/* ===== v21 step 35 placeholder: unified below into polished Zoom Inset Engine ===== */
(function(){
  if(!window._psFormat) return;
  window._psFormat.add('Journal Publication Presets…', ()=>{ if(window.psOpenJournalPresetsDialog) window.psOpenJournalPresetsDialog(); });
  window._psFormat.add('Zoom Inset…', ()=>{ if(window._psInsetUI && window._psInsetUI.open) window._psInsetUI.open(); });
})();

/* ===== v21 step 36 (plan 9/20): Graph Templates gallery — built-in looks (Publication, Scientific Classic, Presentation, Minimal, Lab, B&W Print) with live previews + save your own full look (ticks, fonts, frame, legend, colours) ===== */
(function(){
  if(!window._psFormat||!window.applyGraphStyle) return;
  const $=id=>document.getElementById(id);
  const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const BUILTIN=[
    {id:'pub',name:'Publication (journal)',desc:'Inward ticks, minor ticks, box frame, 12 px Arial, no grid.',
      base:{palette:'black',legend:true,grid:'none',lineSize:'2'},
      style:{tickDir:'in',tickLen:6,minor:true,minorN:4,mirror:true,frame:true,frameWidth:1.2,axisColor:'#000000',axisWidth:1.2,tickFont:'Arial',tickSize:12,titleSize:13,titleBold:true,tickColor:'#000000'},
      legend:{position:'in-tr',frame:true,size:11}},
    {id:'pub_classic',name:'Classic boxed',desc:'Black axes, inward ticks, minor ticks, framed legend inside the plot.',
      base:{palette:'classic',legend:true,grid:'none',lineSize:'2'},
      style:{tickDir:'in',tickLen:6,minor:true,minorN:4,mirror:true,frame:true,frameWidth:1.5,axisColor:'#000000',axisWidth:1.5,titleBold:true},
      legend:{position:'in-tr',frame:true}},
    {id:'pres',name:'Presentation',desc:'Large fonts, thick lines, vivid colours, legend at the bottom.',
      base:{palette:'vivid',legend:true,grid:'dashed',lineSize:'4'},
      style:{tickDir:'out',tickLen:7,tickSize:16,titleSize:18,titleBold:true,axisWidth:2},
      legend:{position:'bottom',size:16}},
    {id:'min',name:'Clean minimal',desc:'No frame or ticks, light dashed grid, cool blue palette.',
      base:{palette:'cool',legend:true,grid:'dashed',lineSize:'2'},
      style:{tickDir:'none',tickColor:'#667788',tickSize:11},
      legend:{position:'top',align:'start'}},
    {id:'lab',name:'Lab notebook',desc:'Outward ticks with minor grid lines for reading values off the plot.',
      base:{palette:'classic',legend:true,grid:'solid',lineSize:'2'},
      style:{tickDir:'out',tickLen:5,minor:true,minorN:5,minorGrid:true,axisColor:'#222222',axisWidth:1.2,tickSize:11},
      legend:{position:'top'}},
    {id:'bw',name:'B&W print',desc:'Greys only, line-style legend, frame — photocopy-safe.',
      base:{palette:'black',legend:true,grid:'none',lineSize:'2'},
      style:{tickDir:'in',tickLen:5,minor:true,minorN:4,frame:true,axisColor:'#000000',axisWidth:1.2,tickColor:'#000000',tickFont:'Times New Roman',tickSize:12},
      legend:{position:'in-tl',symbol:'line',frame:true}}
  ];
  function preview(t,pal){
    const cols=pal||['#2C6E9E','#C1440E'], s=t.style||{}, W=150,H=92,x0=18,y0=8,x1=W-8,y1=H-16;
    let o='<svg viewBox="0 0 '+W+' '+H+'" width="100%" style="background:#fff;border:1px solid #ccc;border-radius:3px;display:block">';
    if(t.base.grid&&t.base.grid!=='none'){ const da=t.base.grid==='dashed'?' stroke-dasharray="3 3"':''; for(let i=1;i<4;i++){ const y=y0+(y1-y0)*i/4, x=x0+(x1-x0)*i/4; o+='<line x1="'+x0+'" x2="'+x1+'" y1="'+y+'" y2="'+y+'" stroke="#ddd"'+da+'/><line y1="'+y0+'" y2="'+y1+'" x1="'+x+'" x2="'+x+'" stroke="#ddd"'+da+'/>'; } }
    if(s.minorGrid){ for(let i=0;i<16;i++){ const x=x0+(x1-x0)*i/16; o+='<line y1="'+y0+'" y2="'+y1+'" x1="'+x+'" x2="'+x+'" stroke="#eee"/>'; } }
    const ac=s.axisColor||'#555', aw=Math.min(2,s.axisWidth||1);
    o+= s.frame ? '<rect x="'+x0+'" y="'+y0+'" width="'+(x1-x0)+'" height="'+(y1-y0)+'" fill="none" stroke="'+ac+'" stroke-width="'+aw+'"/>' : '<polyline points="'+x0+','+y0+' '+x0+','+y1+' '+x1+','+y1+'" fill="none" stroke="'+ac+'" stroke-width="'+aw+'"/>';
    if(s.tickDir&&s.tickDir!=='none'){ const L=s.tickDir==='in'?-3:3; for(let i=0;i<=4;i++){ const x=x0+(x1-x0)*i/4, y=y0+(y1-y0)*i/4; o+='<line x1="'+x+'" x2="'+x+'" y1="'+y1+'" y2="'+(y1+L)+'" stroke="'+ac+'"/><line y1="'+y+'" y2="'+y+'" x1="'+x0+'" x2="'+(x0-L)+'" stroke="'+ac+'"/>'; if(s.minor&&i<4){ for(let k=1;k<4;k++){ const xm=x+(x1-x0)/4*k/4; o+='<line x1="'+xm+'" x2="'+xm+'" y1="'+y1+'" y2="'+(y1+L/2)+'" stroke="'+ac+'"/>'; } } } }
    const lw=Math.min(3,(+t.base.lineSize||2)*0.8);
    const curve=(k,ph)=>{ let p=''; for(let i=0;i<=20;i++){ const x=x0+(x1-x0)*i/20, v=0.5+0.38*Math.sin(i/20*6.28*(k)+ph)*(0.6+0.4*i/20); p+=(i?' ':'')+x.toFixed(1)+','+(y1-(y1-y0)*v).toFixed(1); } return p; };
    o+='<polyline points="'+curve(0.8,0)+'" fill="none" stroke="'+cols[0]+'" stroke-width="'+lw+'"/><polyline points="'+curve(0.8,1.4)+'" fill="none" stroke="'+(cols[1]||'#999')+'" stroke-width="'+lw+'"/>';
    const lp=t.legend&&t.legend.position;
    if(lp&&lp.indexOf('in-')===0){ const rx=lp.slice(-1)==='r'?x1-34:x0+4, by=lp.slice(-2,-1)==='b'?y1-20:y0+3; o+='<rect x="'+rx+'" y="'+by+'" width="30" height="16" fill="#fff" stroke="#888"/><line x1="'+(rx+3)+'" x2="'+(rx+10)+'" y1="'+(by+5)+'" y2="'+(by+5)+'" stroke="'+cols[0]+'" stroke-width="2"/><line x1="'+(rx+3)+'" x2="'+(rx+10)+'" y1="'+(by+11)+'" y2="'+(by+11)+'" stroke="'+(cols[1]||'#999')+'" stroke-width="2"/><rect x="'+(rx+13)+'" y="'+(by+4)+'" width="14" height="2" fill="#aaa"/><rect x="'+(rx+13)+'" y="'+(by+10)+'" width="14" height="2" fill="#aaa"/>'; }
    else if(lp==='bottom') o+='<rect x="40" y="'+(H-8)+'" width="70" height="3" fill="#aaa"/>';
    return o+'</svg>';
  }
  async function applyTpl(t){
    const cur=window.currentGraphStyle?currentGraphStyle():{};
    snapshotState&&0;
    window._psStyle=Object.assign({},t.style||{});
    const Lg=window._psLegend; Object.keys(Lg).forEach(k=>delete Lg[k]); Object.assign(Lg,{names:{},hidden:[]},t.legend||{});   /* update in place — the legend plugin holds this object */
    try{ storeSet('style:graphsetup',JSON.stringify(window._psStyle),false); storeSet('style:legend',JSON.stringify(window._psLegend),false); }catch(e){}
    applyGraphStyle(Object.assign({},cur,t.base,{type:cur.type,xAxisLabel:cur.xAxisLabel,yAxisLabel:cur.yAxisLabel,zAxisLabel:cur.zAxisLabel,logY:cur.logY}));
    setStatus('Template “'+t.name+'” applied. Fine-tune it under Graph Format.');
  }
  async function userTemplates(){
    const out=[]; for(const k of await storeList('gtpl:',false)){ try{ const v=JSON.parse(await storeGet(k,false)); out.push({key:k,id:k,name:k.slice(5),desc:'Your saved look.',base:v.base||{},style:v.style||{},legend:v.legend||{},mine:true}); }catch(e){} }
    return out;
  }
  async function open(){
    const mine=await userTemplates(), all=BUILTIN.concat(mine);
    const card=t=>{ const pal=(window.PALETTES&&window.PALETTES[t.base.palette])||null; return '<div class="tgCard" style="border:1px solid #bbb;border-radius:5px;padding:6px;background:#fafafa">'+preview(t,pal)+'<div style="font-weight:bold;margin-top:4px">'+esc(t.name)+'</div><div class="small" style="min-height:30px">'+esc(t.desc)+'</div><div style="margin-top:4px"><button class="btn" data-tg="apply" data-id="'+esc(t.id)+'">Apply</button>'+(t.mine?' <button class="btn" data-tg="del" data-id="'+esc(t.key)+'">🗑</button>':'')+'</div></div>'; };
    const html='<div style="max-height:64vh;overflow:auto"><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:8px">'+all.map(card).join('')+'</div>'+
      '<div style="margin-top:10px"><button class="btn" data-tg="save">💾 Save current look as a new template…</button></div></div>';
    showStub('Graph Templates',html);
    const body=$('stubBody');
    body.onclick=async e=>{
      const b=e.target.closest('[data-tg]'); if(!b) return; const act=b.dataset.tg;
      if(act==='apply'){ const t=all.find(x=>x.id===b.dataset.id); if(t){ $('stubModal').classList.remove('show'); applyTpl(t); } }
      else if(act==='del'){ await storeDelete(b.dataset.id,false); setStatus('Template deleted.'); open(); }
      else if(act==='save'){
        $('stubModal').classList.remove('show');
        showPrompt('Save look as template','<label>Template name<br><input class="num" id="tgName" style="width:100%" placeholder="e.g. Thesis figures"></label><div class="small" style="margin-top:6px">Saves palette, grid, line size, legend, ticks, fonts, frame and axis styling (not your data or axis titles).</div>',async()=>{
          const name=($('tgName').value||'').trim(); if(!name) return setStatus('Template needs a name.');
          const cur=currentGraphStyle(), lg=Object.assign({},window._psLegend||{}); delete lg.names; delete lg.hidden;
          await storeSet('gtpl:'+name,JSON.stringify({base:{palette:cur.palette,legend:cur.legend,grid:cur.grid,lineSize:cur.lineSize},style:window._psStyle||{},legend:lg}),false);
          setStatus('Template “'+name+'” saved.');
        });
      }
    };
  }
  window._psFormat.add('Graph Templates Gallery…',open,true);
  window._psTemplates={open,builtin:BUILTIN,apply:applyTpl};
  /* also reachable from the File menu */
  const fm=$('mApplyTemplate'); if(fm&&fm.parentNode){ const nb=document.createElement('button'); nb.id='mTemplateGallery'; nb.textContent='🖼 Graph Templates Gallery…'; nb.onclick=open; fm.parentNode.insertBefore(nb,fm); }
})();

/* ===== v21 step 37 (plan 10/20): Crosshair & Data Cursor — live X/Y readout, snap-to-point, Shift+click to pin points (with table & copy), tooltip mode/decimals ===== */
(function(){
  if(!window._psFormat||!window.Chart) return;
  const $=id=>document.getElementById(id);
  const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  const S=window._psCursor=window._psCursor||{on:false,snap:true,lines:true,box:true,tipMode:'',dec:undefined};
  const pins=window._psPins=window._psPins||[];
  const persist=()=>{ try{ storeSet('style:cursor',JSON.stringify(S),false); }catch(e){} };
  const fv=v=>{ if(typeof v==='string') return v; if(!isFinite(v)) return '—'; const a=Math.abs(v); if(a!==0&&(a>=1e6||a<1e-4)) return v.toExponential(3); return String(+v.toPrecision(6)); };
  const stat=c=>{ const sx=c.scales.x; return sx&&c.scales.y; };

  function nearest(c,mx,my,radius){
    let best=null,bd=radius*radius;
    (c.data.datasets||[]).forEach((ds,i)=>{
      if(!c.isDatasetVisible(i)||ds._isDynamicFit&&0) return; const meta=c.getDatasetMeta(i); if(!meta||!meta.data||['line','scatter','bubble','bar'].indexOf(meta.type)<0) return;
      meta.data.forEach((el,j)=>{ if(!el||el.skip) return; const px=el.x, py=(meta.type==='bar'&&typeof el.y==='number')?el.y:el.y; if(!isFinite(px)||!isFinite(py)) return; const d=(px-mx)*(px-mx)+(py-my)*(py-my); if(d<bd){ bd=d; const P=meta._parsed&&meta._parsed[j]; best={ds,i,j,px,py,P,axis:ds.yAxisID||'y'}; } });
    });
    if(!best||!best.P) return null;
    const sx=c.scales.x; best.xl=sx.type==='category'?(c.data.labels?c.data.labels[best.j]:best.j):best.P.x; best.yv=best.P.y;
    best.color=(typeof best.ds.borderColor==='string'&&best.ds.borderColor)||(typeof best.ds.backgroundColor==='string'&&best.ds.backgroundColor)||'#c00';
    return best;
  }

  Chart.register({id:'psCursor',
    beforeUpdate(c){
      if(c.canvas.id!=='mainChart'||c._psTipDone) return; c._psTipDone=true;
      const tt=c.options.plugins&&c.options.plugins.tooltip; if(!tt) return;
      if(S.tipMode==='index'){ tt.mode='index'; tt.intersect=false; }
      else if(S.tipMode==='nearest'){ tt.mode='nearest'; tt.intersect=false; }
      else if(S.tipMode==='off'){ tt.enabled=false; }
      if(S.dec!==undefined&&tt.callbacks){ const d=S.dec; tt.callbacks.label=function(ctx){ const y=ctx.parsed&&ctx.parsed.y; return (ctx.dataset.label?ctx.dataset.label+': ':'')+(isFinite(y)?(+y.toFixed(d)).toString():ctx.formattedValue); }; }
    },
    afterEvent(c,args){
      if(c.canvas.id!=='mainChart'||!S.on||!stat(c)) return; const e=args.event, a=c.chartArea; if(!a) return;
      if(e.type==='mouseout'){ if(c._psCur){ c._psCur=null; args.changed=true; } return; }
      const inside=e.x>=a.left&&e.x<=a.right&&e.y>=a.top&&e.y<=a.bottom;
      if(!inside){ if(c._psCur){ c._psCur=null; args.changed=true; } return; }
      if(e.type==='mousemove'||e.type==='click'){
        const sn=S.snap?nearest(c,e.x,e.y,28):null, sx=c.scales.x, sy=c.scales.y;
        let xl,yv; if(sn){ xl=sn.xl; yv=sn.yv; } else { const xx=sx.getValueForPixel(e.x); xl=sx.type==='category'?sx.getLabelForValue(Math.round(xx)):xx; yv=sy.getValueForPixel(e.y); }
        c._psCur={x:sn?sn.px:e.x,y:sn?sn.py:e.y,xl,yv,sn}; args.changed=true;
        if(e.type==='click'&&e.native&&e.native.shiftKey){
          const p={n:pins.length+1,x:xl,xi:sn?sn.P.x:sx.getValueForPixel(e.x),y:yv,name:sn?(sn.ds.label||'series'):'(free point)',color:sn?sn.color:'#d00',axis:sn?sn.axis:'y'};
          pins.push(p); setStatus('Pinned #'+p.n+': x = '+fv(p.x)+', y = '+fv(p.y)+(sn?' ('+p.name+')':'')+' — Graph Format ▸ Crosshair & Tooltips… lists pinned points.');
        }
      }
    },
    afterDraw(c){
      if(c.canvas.id!=='mainChart'||!c.chartArea||!stat(c)) return; const a=c.chartArea, ctx=c.ctx, sx=c.scales.x;
      ctx.save(); ctx.beginPath(); ctx.rect(a.left-2,a.top-2,a.width+4,a.height+4); ctx.clip();
      pins.forEach(p=>{ const sy=c.scales[p.axis]||c.scales.y; let X; try{ X=sx.getPixelForValue(p.xi); }catch(e){ return; } const Y=sy.getPixelForValue(p.y); if(!isFinite(X)||!isFinite(Y)) return;
        ctx.fillStyle=p.color; ctx.strokeStyle='#fff'; ctx.lineWidth=1.5; ctx.beginPath(); ctx.moveTo(X,Y-6); ctx.lineTo(X+6,Y); ctx.lineTo(X,Y+6); ctx.lineTo(X-6,Y); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle='#111'; ctx.font='bold 11px sans-serif'; ctx.textAlign='left'; ctx.textBaseline='bottom'; ctx.fillText('#'+p.n,X+8,Y-4); });
      const cur=c._psCur;
      if(S.on&&cur){
        if(S.lines){ ctx.strokeStyle='rgba(60,60,60,0.7)'; ctx.lineWidth=1; ctx.setLineDash([4,3]); ctx.beginPath(); ctx.moveTo(cur.x,a.top); ctx.lineTo(cur.x,a.bottom); ctx.moveTo(a.left,cur.y); ctx.lineTo(a.right,cur.y); ctx.stroke(); ctx.setLineDash([]); }
        if(cur.sn){ ctx.strokeStyle=cur.sn.color; ctx.lineWidth=2; ctx.fillStyle='#fff'; ctx.beginPath(); ctx.arc(cur.x,cur.y,5.5,0,6.2832); ctx.fill(); ctx.stroke(); }
        if(S.box){
          const t1='x = '+fv(cur.xl), t2='y = '+fv(cur.yv), t3=cur.sn?(cur.sn.ds.label||''):''; ctx.font='11px sans-serif';
          const w=Math.max(ctx.measureText(t1).width,ctx.measureText(t2).width,ctx.measureText(t3).width)+14, h=(t3?48:34);
          let bx=cur.x+12, by=cur.y-h-10; if(bx+w>a.right) bx=cur.x-w-12; if(by<a.top) by=cur.y+12;
          ctx.fillStyle='rgba(20,24,30,0.9)'; ctx.fillRect(bx,by,w,h); ctx.fillStyle='#fff'; ctx.textAlign='left'; ctx.textBaseline='top'; ctx.fillText(t1,bx+7,by+5); ctx.fillText(t2,bx+7,by+19); if(t3){ ctx.fillStyle='#9fd0ff'; ctx.fillText(t3,bx+7,by+33); }
        }
      }
      ctx.restore();
    }
  });

  function showPins(){
    const rows=pins.map(p=>'<tr><td>#'+p.n+'</td><td>'+esc(fv(p.x))+'</td><td>'+esc(fv(p.y))+'</td><td>'+esc(p.name)+'</td></tr>').join('');
    showStub('Pinned points',(pins.length?'<table style="width:100%;border-collapse:collapse;font-size:12px" border="1" cellpadding="4"><tr style="background:var(--panel-2,#eee);color:var(--ink,#111)"><th>#</th><th>X</th><th>Y</th><th>Series</th></tr>'+rows+'</table>':'<p>No pinned points yet. Turn on the crosshair, then <b>Shift + click</b> on the graph.</p>')+
      '<div style="margin-top:8px"><button class="btn" data-pn="copy"'+(pins.length?'':' disabled')+'>📋 Copy as table</button> <button class="btn" data-pn="clear"'+(pins.length?'':' disabled')+'>🗑 Clear all</button></div>');
    $('stubBody').onclick=async e=>{
      const b=e.target.closest('[data-pn]'); if(!b) return;
      if(b.dataset.pn==='copy'){ const tsv='#\tX\tY\tSeries\n'+pins.map(p=>[p.n,p.x,p.y,p.name].join('\t')).join('\n'); try{ await navigator.clipboard.writeText(tsv); setStatus('Pinned points copied to clipboard.'); }catch(err){ setStatus('Clipboard blocked by the browser — select the table text and copy manually.'); } }
      else if(b.dataset.pn==='clear'){ pins.length=0; if(window.chart) chart.draw(); $('stubModal').classList.remove('show'); setStatus('Pinned points cleared.'); }
    };
  }
  function dialog(){
    const row=(...q)=>'<div style="display:flex;gap:6px;margin-top:5px">'+q.map(x=>'<div style="flex:1">'+x+'</div>').join('')+'</div>';
    showPrompt('Crosshair & Tooltips',
      '<label><input type="checkbox" id="csOn"'+(S.on?' checked':'')+'> <b>Crosshair / data cursor</b> (hover for X/Y, Shift+click pins a point)</label>'+
      '<div style="margin:6px 0 0 18px;display:flex;flex-wrap:wrap;gap:12px"><label><input type="checkbox" id="csSn"'+(S.snap?' checked':'')+'> Snap to nearest data point</label><label><input type="checkbox" id="csLn"'+(S.lines?' checked':'')+'> Crosshair lines</label><label><input type="checkbox" id="csBx"'+(S.box?' checked':'')+'> Readout box</label></div>'+
      row('Hover tooltip<br><select class="num" id="csTip" style="width:100%">'+[['','Chart default'],['nearest','Nearest point'],['index','All series at this X'],['off','Off (use crosshair readout)']].map(p=>'<option value="'+p[0]+'"'+(S.tipMode===p[0]?' selected':'')+'>'+p[1]+'</option>').join('')+'</select>','Tooltip decimals<br><input class="num" type="number" id="csDc" min="0" max="10" placeholder="auto" style="width:100%" value="'+(S.dec!==undefined?S.dec:'')+'">')+
      '<div style="margin-top:10px"><button class="btn" id="csPins" type="button">📌 Pinned points ('+pins.length+')…</button></div>',
      ()=>{
        S.on=$('csOn').checked; S.snap=$('csSn').checked; S.lines=$('csLn').checked; S.box=$('csBx').checked; S.tipMode=$('csTip').value;
        const d=parseInt($('csDc').value,10); S.dec=(d>=0&&d<=10)?d:undefined; persist(); plotGraph();
        setStatus(S.on?'Crosshair on — hover the graph; Shift+click pins a point.':'Crosshair off.');
      });
    const pb=$('csPins'); if(pb) pb.onclick=()=>{ $('promptModal').classList.remove('show'); showPins(); };
  }
  window._psFormat.add('Crosshair & Tooltips…',dialog);
  window._psCursorUI={open:dialog,pins:showPins};
  (async()=>{ try{ const s=await storeGet('style:cursor',false); if(s){ Object.assign(S,JSON.parse(s)); if(window.chart&&(S.on||S.tipMode||S.dec!==undefined)) plotGraph(); } }catch(e){} })();
})();

/* ===== v21 step 38 (plan 11/20): Tick Labels — number formats (fixed, scientific, engineering, SI prefixes, %, thousands, h:mm:ss), prefix/suffix units, rotation, tick count, show-all, custom labels from a worksheet column ===== */
(function(){
  if(!window._psFormat||!window.Chart) return;
  const $=id=>document.getElementById(id);
  const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const T=window._psTick=window._psTick||{x:{},y:{},y1:{}};
  const persist=()=>{ try{ storeSet('style:ticks',JSON.stringify(T),false); }catch(e){} };
  const SI=[[-15,'f'],[-12,'p'],[-9,'n'],[-6,'µ'],[-3,'m'],[0,''],[3,'k'],[6,'M'],[9,'G'],[12,'T']];
  function fmtNum(v,o){
    const d=o.dec;
    const trimExp=s=>s.replace(/(\.\d*?[1-9])0+e/,'$1e').replace(/\.0+e/,'e');
    switch(o.fmt){
      case 'fixed': return (v===0?0:v).toFixed(d===undefined?2:d);
      case 'sci': { if(v===0) return '0'; const s=v.toExponential(d===undefined?2:d); return d===undefined?trimExp(s):s; }
      case 'eng': { if(v===0) return '0'; const e=Math.floor(Math.log10(Math.abs(v))/3)*3; const m=v/Math.pow(10,e); return (d===undefined?String(+m.toPrecision(3)):m.toFixed(d))+'e'+e; }
      case 'percent': return ((v===0?0:v)*100).toFixed(d===undefined?0:d)+'%';
      case 'si': { if(v===0) return '0'; const e=Math.max(-15,Math.min(12,Math.floor(Math.log10(Math.abs(v))/3)*3)); const p=SI.find(x=>x[0]===e)||[0,'']; return +(v/Math.pow(10,p[0])).toFixed(d===undefined?2:d)+p[1]; }
      case 'thousands': return v.toLocaleString('en-US',{minimumFractionDigits:d===undefined?0:d,maximumFractionDigits:d===undefined?6:d});
      case 'hms': { const s=Math.round(Math.abs(v)), h=Math.floor(s/3600), m=Math.floor(s%3600/60), x=s%60, z=n=>(n<10?'0':'')+n; return (v<0?'-':'')+h+':'+z(m)+':'+z(x); }
      default: return null;
    }
  }
  function makeCallback(o,key,sc){
    const lab=(o.labelsCol!==undefined&&o.labelsCol!==''&&columns[o.labelsCol])?columns[o.labelsCol].values:null;
    const xi=+(($('xColSelect')||{}).value), xv=columns[xi]?columns[xi].values.map(parseFloat):[];
    const fn=function(value,index){
      let txt=null;
      if(lab&&key==='x'){
        if(this&&this.type==='category'){ const t=lab[index]; if(t!==undefined&&t!=='') txt=String(t); }
        else{ const r=xv.findIndex(x=>isFinite(x)&&Math.abs(x-value)<=Math.abs(value)*1e-9+1e-12); if(r>=0&&lab[r]!==undefined&&lab[r]!=='') txt=String(lab[r]); }
      }
      if(txt===null){
        let raw=value; if(this&&this.type==='category'&&typeof this.getLabelForValue==='function') raw=this.getLabelForValue(value);
        const n=typeof raw==='number'?raw:parseFloat(raw);
        if(o.fmt&&o.fmt!=='auto'&&isFinite(n)&&(typeof raw==='number'||String(raw).trim()===String(n))) txt=fmtNum(n,o);
        if(txt===null) txt=(typeof raw==='number'&&o.dec!==undefined)?raw.toFixed(o.dec):String(raw);
      }
      return (o.prefix||'')+txt+(o.suffix||'');
    };
    fn._psTicksCb=true; return fn;
  }
  const touched=o=>o&&(o.fmt&&o.fmt!=='auto'||o.dec!==undefined||o.prefix||o.suffix||o.rot!==undefined||o.max!==undefined||o.all||(o.labelsCol!==undefined&&o.labelsCol!==''));

  Chart.register({id:'psTicks',beforeUpdate(c){
    if(c.canvas.id!=='mainChart'||c._psTickDone) return; c._psTickDone=true;
    const sc=c.options.scales; if(!sc) return;
    ['x','y','y1'].forEach(k=>{
      const o=T[k], s=sc[k]; if(!s||!touched(o)||!s.ticks) return;
      if(o.fmt&&o.fmt!=='auto'||o.dec!==undefined||o.prefix||o.suffix||(o.labelsCol!==undefined&&o.labelsCol!=='')) s.ticks.callback=makeCallback(o,k,s);
      if(o.rot!==undefined){ s.ticks.minRotation=o.rot; s.ticks.maxRotation=o.rot; }
      if(o.max!==undefined) s.ticks.maxTicksLimit=o.max;
      if(o.all) s.ticks.autoSkip=false;
    });
  }});

  function dialog(){
    const c=window.chart; if(!c||!c.scales||!c.scales.x||!c.scales.y) return showNotice('Tick Labels','Plot a line, scatter or bar graph first.');
    const num=id=>{ const v=parseFloat($(id).value); return isFinite(v)?v:undefined; };
    const FM=[['auto','Automatic'],['fixed','Fixed decimals  1234.50'],['sci','Scientific  1.23e+3'],['eng','Engineering  1.2e3'],['si','SI prefix  1.2k, 3.4m, 5µ'],['percent','Percent (×100)'],['thousands','Thousands  1,234.5'],['hms','Seconds → h:mm:ss']];
    const part=(k,name)=>{
      const o=T[k]||{}, cat=c.scales[k]&&c.scales[k].type==='category';
      const colSel=k==='x'?'<label>Labels from column<br><select class="num" id="tk'+k+'Lab" style="width:100%"><option value="">(none — use axis values)</option>'+columns.map((cc,i)=>'<option value="'+i+'"'+(String(o.labelsCol)===String(i)?' selected':'')+'>'+esc(cc.longName||cc.name)+'</option>').join('')+'</select></label>':'';
      return '<fieldset style="border:1px solid #bbb;padding:6px;margin:0 0 8px"><legend><b>'+name+'</b>'+(cat?' (categories)':'')+'</legend>'+
        '<div style="display:flex;gap:6px"><label style="flex:2">Format<br><select class="num" id="tk'+k+'F" style="width:100%">'+FM.map(p=>'<option value="'+p[0]+'"'+((o.fmt||'auto')===p[0]?' selected':'')+'>'+p[1]+'</option>').join('')+'</select></label><label style="flex:1">Decimals<br><input class="num" type="number" id="tk'+k+'D" min="0" max="10" placeholder="auto" style="width:100%" value="'+(o.dec!==undefined?o.dec:'')+'"></label></div>'+
        '<div style="display:flex;gap:6px;margin-top:5px"><label style="flex:1">Prefix<br><input class="num" id="tk'+k+'P" style="width:100%" placeholder="e.g. $" value="'+esc(o.prefix||'')+'"></label><label style="flex:1">Suffix / unit<br><input class="num" id="tk'+k+'S" style="width:100%" placeholder="e.g. V, %, °C" value="'+esc(o.suffix||'')+'"></label></div>'+
        '<div style="display:flex;gap:6px;margin-top:5px"><label style="flex:1">Rotation °<br><input class="num" type="number" id="tk'+k+'R" min="-90" max="90" placeholder="auto" style="width:100%" value="'+(o.rot!==undefined?o.rot:'')+'"></label><label style="flex:1">Max ticks<br><input class="num" type="number" id="tk'+k+'M" min="2" max="60" placeholder="auto" style="width:100%" value="'+(o.max!==undefined?o.max:'')+'"></label></div>'+
        (colSel?'<div style="margin-top:5px">'+colSel+'</div>':'')+
        '<label style="display:block;margin-top:5px"><input type="checkbox" id="tk'+k+'A"'+(o.all?' checked':'')+'> Show every label (no auto-skipping)</label></fieldset>';
    };
    showPrompt('Tick Labels','<div style="max-height:64vh;overflow:auto">'+part('x','X axis')+part('y','Y axis')+(c.scales.y1?part('y1','Right Y axis'):'')+'<label><input type="checkbox" id="tkReset"> Reset all tick-label settings</label></div>',()=>{
      if($('tkReset').checked){ T.x={}; T.y={}; T.y1={}; persist(); plotGraph(); return setStatus('Tick labels reset.'); }
      ['x','y','y1'].forEach(k=>{
        if(!$('tk'+k+'F')) return;
        const o={fmt:$('tk'+k+'F').value,dec:(()=>{ const d=num('tk'+k+'D'); return d>=0&&d<=10?Math.floor(d):undefined; })(),prefix:$('tk'+k+'P').value,suffix:$('tk'+k+'S').value,rot:num('tk'+k+'R'),max:num('tk'+k+'M'),all:$('tk'+k+'A').checked};
        if(o.rot!==undefined) o.rot=Math.max(-90,Math.min(90,o.rot)); if(o.max!==undefined) o.max=Math.max(2,Math.round(o.max));
        if(k==='x'){ const lc=$('tk'+k+'Lab').value; if(lc!=='') o.labelsCol=+lc; }
        T[k]=o;
      });
      persist(); plotGraph(); setStatus('Tick labels applied — kept for every re-plot.');
    });
  }
  window._psFormat.add('Tick Labels…',dialog);
  window._psTickUI={open:dialog,fmtNum};
  (async()=>{ try{ const s=await storeGet('style:ticks',false); if(s){ const v=JSON.parse(s); ['x','y','y1'].forEach(k=>{ if(v[k]) T[k]=v[k]; }); if(window.chart&&['x','y','y1'].some(k=>touched(T[k]))) plotGraph(); } }catch(e){} })();
})();

/* ===== v21 step 39 (plan 12/20): Top (secondary) X axis — converted units (°C→K/°F, s→min/h, nm→eV/cm⁻¹, Hz↔s …) or custom a·x+b / k/x transform, aligned with the bottom axis ===== */
(function(){
  if(!window._psFormat||!window.Chart) return;
  const $=id=>document.getElementById(id);
  const PRE=[
    ['custom','Custom linear  a·x + b'],['recip','Custom reciprocal  k / x'],
    ['c2k','°C → K',1,273.15,'Temperature (K)'],['c2f','°C → °F',1.8,32,'Temperature (°F)'],['k2c','K → °C',1,-273.15,'Temperature (°C)'],
    ['s2min','s → min',1/60,0,'Time (min)'],['s2h','s → h',1/3600,0,'Time (h)'],['min2s','min → s',60,0,'Time (s)'],['m2cm','m → cm',100,0,'Length (cm)'],['mm2in','mm → inch',1/25.4,0,'Length (in)'],
    ['nm2ev','nm → eV','k',1239.84193,'Photon energy (eV)'],['nm2wn','nm → cm⁻¹','k',1e7,'Wavenumber (cm⁻¹)'],['ev2nm','eV → nm','k',1239.84193,'Wavelength (nm)'],['hz2s','Hz → s (period)','k',1,'Period (s)']
  ];
  const S=window._psTop=window._psTop||{on:false,preset:'c2k',a:1,b:0,k:1,title:'',dec:undefined};
  const persist=()=>{ try{ storeSet('style:topaxis',JSON.stringify(S),false); }catch(e){} };
  function fn(){
    const p=PRE.find(x=>x[0]===S.preset); let type='lin',a=S.a,b=S.b,k=S.k,title=S.title;
    if(S.preset==='recip') type='rec'; else if(p&&p.length>2){ if(p[2]==='k'){ type='rec'; k=p[3]; } else { a=p[2]; b=p[3]; } if(!title) title=p[4]; }
    if(type==='lin'&&(!isFinite(a)||a===0)) return null; if(type==='rec'&&(!isFinite(k)||k===0)) return null;
    return type==='lin'?{f:x=>a*x+b,inv:t=>(t-b)/a,title}:{f:x=>k/x,inv:t=>k/t,title,rec:true};
  }
  function niceTicks(lo,hi,n){ const span=hi-lo||1, raw=span/n, mag=Math.pow(10,Math.floor(Math.log10(raw))), f=raw/mag, step=(f<1.5?1:f<3?2:f<7?5:10)*mag, out=[]; for(let v=Math.ceil(lo/step-1e-9)*step; v<=hi+step*1e-9; v+=step) out.push(+v.toPrecision(12)); return out; }
  const lab=v=>{ if(S.dec!==undefined) return v.toFixed(S.dec); const a=Math.abs(v); return (a!==0&&(a>=1e6||a<1e-3))?v.toExponential(2):String(+v.toPrecision(5)); };

  /* reserve a band above the plot by declaring a real (empty) x2 scale; we draw its ticks ourselves */
  Chart.register({id:'psTopAxis',
    beforeInit(c){
      try{
        if(c.canvas.id!=='mainChart'||!S.on||!fn()) return; const sc=c.config.options&&c.config.options.scales; if(!sc||!sc.x) return;
        sc.x2={type:'category',position:'top',labels:[' '],grid:{display:false,drawTicks:false},border:{display:false},ticks:{color:'rgba(0,0,0,0)',padding:7,font:{size:11}},title:{display:true,text:fn().title||'Top axis'}};
      }catch(e){}
    },
    afterDraw(c){
      if(c.canvas.id!=='mainChart'||!S.on||!c.scales.x2||!c.scales.x||!c.chartArea) return;
      const T=fn(); if(!T) return; const sx=c.scales.x, a=c.chartArea, ctx=c.ctx;
      /* x data values at the plot edges */
      let X0,X1; const toVal=px=>sx.getValueForPixel(px);
      if(sx.type==='category'){ const Lb=(c.data.labels||[]).map(parseFloat); if(Lb.length<2||!Lb.every(isFinite)){ return; } const idx=px=>sx.getValueForPixel(px); const val=i=>{ const n=Lb.length; if(i<=0) return Lb[0]+i*(Lb[1]-Lb[0]); if(i>=n-1) return Lb[n-1]+(i-n+1)*(Lb[n-1]-Lb[n-2]); const f=Math.floor(i); return Lb[f]+(i-f)*(Lb[f+1]-Lb[f]); }; X0=val(idx(a.left)); X1=val(idx(a.right)); c._psTopToPx=v=>{ const n=Lb.length; let i; if(v<=Lb[0]) i=(v-Lb[0])/((Lb[1]-Lb[0])||1); else if(v>=Lb[n-1]) i=n-1+(v-Lb[n-1])/((Lb[n-1]-Lb[n-2])||1); else { i=NaN; for(let q=0;q<n-1;q++){ if(v>=Lb[q]&&v<=Lb[q+1]){ i=q+(v-Lb[q])/((Lb[q+1]-Lb[q])||1); break; } } } return sx.getPixelForValue(i); }; }
      else{ X0=toVal(a.left); X1=toVal(a.right); c._psTopToPx=v=>sx.getPixelForValue(v); }
      if(!isFinite(X0)||!isFinite(X1)) return;
      if(T.rec&&Math.min(X0,X1)<=0&&Math.max(X0,X1)>=0){ ctx.save(); ctx.fillStyle='#b00'; ctx.font='11px sans-serif'; ctx.textAlign='center'; ctx.fillText('top axis undefined: X range includes 0 (reciprocal)',(a.left+a.right)/2,a.top-14); ctx.restore(); return; }
      const t0=T.f(X0), t1=T.f(X1), lo=Math.min(t0,t1), hi=Math.max(t0,t1);
      let ticks=niceTicks(lo,hi,Math.max(3,Math.floor(a.width/80)));
      ctx.save(); ctx.strokeStyle=(window._psStyle&&window._psStyle.axisColor)||'#444'; ctx.fillStyle=getComputedStyle(document.body).getPropertyValue('--ink-dim')||'#555'; ctx.lineWidth=1; ctx.font='11px sans-serif'; ctx.textAlign='center'; ctx.textBaseline='bottom';
      ctx.beginPath(); ctx.moveTo(a.left,a.top); ctx.lineTo(a.right,a.top); ctx.stroke();
      ticks.forEach(t=>{ const x=c._psTopToPx(T.inv(t)); if(!isFinite(x)||x<a.left-0.5||x>a.right+0.5) return; ctx.beginPath(); ctx.moveTo(x,a.top); ctx.lineTo(x,a.top-5); ctx.stroke(); ctx.fillText(lab(t),x,a.top-7); });
      ctx.restore();
    }
  });

  function dialog(){
    const o=S, row=(...q)=>'<div style="display:flex;gap:6px;margin-top:5px">'+q.map(x=>'<div style="flex:1">'+x+'</div>').join('')+'</div>';
    showPrompt('Top X Axis',
      '<label><input type="checkbox" id="taOn" checked> <b>Show a top X axis</b> with converted units</label>'+
      row('Conversion<br><select class="num" id="taPre" style="width:100%">'+PRE.map(p=>'<option value="'+p[0]+'"'+(o.preset===p[0]?' selected':'')+'>'+p[1]+'</option>').join('')+'</select>')+
      row('a (multiply)<br><input class="num" id="taA" style="width:100%" value="'+o.a+'">','b (add)<br><input class="num" id="taB" style="width:100%" value="'+o.b+'">','k (for k/x)<br><input class="num" id="taK" style="width:100%" value="'+o.k+'">')+
      '<div class="small" style="margin:3px 0">a, b are used by “Custom linear”; k by “Custom reciprocal”. Presets ignore them.</div>'+
      row('Axis title<br><input class="num" id="taT" style="width:100%" placeholder="auto from preset" value="'+(o.title||'').replace(/"/g,'&quot;')+'">','Decimals<br><input class="num" type="number" id="taD" min="0" max="8" style="width:100%" placeholder="auto" value="'+(o.dec!==undefined?o.dec:'')+'">'),
      ()=>{
        const n=id=>{ const v=parseFloat($(id).value); return isFinite(v)?v:undefined; };
        S.on=$('taOn').checked; S.preset=$('taPre').value; S.a=n('taA')??1; S.b=n('taB')??0; S.k=n('taK')??1; S.title=$('taT').value.trim(); const d=n('taD'); S.dec=(d>=0&&d<=8)?Math.floor(d):undefined;
        if(S.on&&!fn()){ S.on=false; setStatus('Conversion is invalid (a and k must be non-zero) — top axis switched off.'); }
        persist(); if(window.chart){ window.chart.destroy(); window.chart=null; } plotGraph();
        if(S.on) setStatus('Top X axis on — '+(fn().title||'converted units')+'.');
      });
  }
  window._psFormat.add('Top X Axis (units)…',dialog);
  window._psTopUI={open:dialog};
  (async()=>{ try{ const s=await storeGet('style:topaxis',false); if(s){ Object.assign(S,JSON.parse(s)); if(window.chart&&S.on) plotGraph(); } }catch(e){} })();
})();

/* ===== v21 step 40 (plan 13/20): Stacked Panels — one panel per Y column sharing the X axis, synchronised hover read-out, line/marker/step/area styles, shared or independent Y scales ===== */
(function(){
  if(!window._psFormat) return;
  const $=id=>document.getElementById(id);
  const S=window._psPan=window._psPan||{style:'line',lw:2,ms:3,gap:6,shareY:false,grid:true,xAll:false,area:false};
  const persist=()=>{ try{ storeSet('style:panels',JSON.stringify(S),false); }catch(e){} };
  const fmt=v=>{ if(!isFinite(v)) return '—'; const a=Math.abs(v); return (a!==0&&(a>=1e5||a<1e-3))?v.toExponential(2):String(+v.toPrecision(5)); };
  function niceTicks(lo,hi,n){ const span=hi-lo||1, raw=span/n, mag=Math.pow(10,Math.floor(Math.log10(raw))), f=raw/mag, step=(f<1.5?1:f<3?2:f<7?5:10)*mag, out=[]; for(let v=Math.ceil(lo/step-1e-9)*step; v<=hi+step*1e-9; v+=step) out.push(+v.toPrecision(12)); return out; }

  function getData(){
    let cols=[...document.querySelectorAll('.ycheck:checked')].map(c=>+c.value).filter(i=>columns[i]);
    if(!cols.length) cols=columns.map((c,i)=>i).filter(i=>columns[i].type==='Y');
    if(!cols.length) return null;
    const xi=+($('xColSelect')||{}).value, xc=columns[xi], excl=window._excludedRowIndices||new Set();
    const rows=[]; let numericX=!!xc;
    for(let r=0;r<numRows;r++){ if(excl.has&&excl.has(r)) continue; const rawx=xc?xc.values[r]:''; if(xc&&numericX&&rawx!==''&&rawx!=null&&!isFinite(parseFloat(rawx))) numericX=false; rows.push(r); }
    const pts=rows.map((r,i)=>({r,x:numericX&&xc&&xc.values[r]!==''?parseFloat(xc.values[r]):i,lab:xc?String(xc.values[r]):String(r+1)}));
    const series=cols.map(ci=>({name:columns[ci].longName||columns[ci].name,y:pts.map(p=>{ const v=parseFloat(columns[ci].values[p.r]); return isFinite(v)?v:NaN; })}));
    return {pts,series,numericX,xName:xc?(xc.longName||xc.name):'Row'};
  }

  function render(hoverIdx){
    const canvas=$('mainChart'); canvas.style.display='block';
    const ctx=canvas.getContext('2d');
    if(!(ctx&&ctx._isSvgCtx)){
      if(typeof window.destroyChart==='function') try{ window.destroyChart(); }catch(_){}
      if(hoverIdx===undefined||canvas._panW!==Math.floor(canvas.parentElement.getBoundingClientRect().width)){
        const rect=canvas.parentElement.getBoundingClientRect(); canvas.width=Math.max(260,Math.floor(rect.width)); canvas.height=Math.max(240,Math.floor(rect.height)); canvas._panW=Math.floor(rect.width);
      }
    }
    canvas._isPanels=true; canvas._isContour=false; canvas._isHeat=false; canvas._isViolin=false; canvas._isWater=false; canvas._isSvgDock=false; canvas._psSvgDock=null; canvas._psk=null;
    const W=canvas.width, H=canvas.height; ctx.clearRect(0,0,W,H);
    const _th=window._psInkSet?window._psInkSet():(()=>{const dk=document.body.getAttribute('data-theme')==='dark';return{dark:dk,ink:dk?'#e2e8f0':'#222',dim:dk?'#94a3b8':'#555',paper:dk?'#1e242c':'#fff',grid:dk?'rgba(148,163,184,0.22)':'rgba(128,128,128,0.22)'};})(); const ink=_th.ink, dim=_th.dim;
    const d=getData();
    if(!d||!d.pts.length){ ctx.fillStyle=dim; ctx.font='13px sans-serif'; ctx.textAlign='center'; ctx.fillText('Stacked panels need numeric Y columns — tick two or more columns, then Plot.',W/2,H/2); setStatus('Stacked panels: no numeric data.'); return; }
    const n=d.series.length, cols=(window.currentColors?currentColors():['#1f77b4','#d62728','#2ca02c','#ff7f0e','#9467bd','#8c564b']);
    const xs=d.pts.map(p=>p.x).filter(isFinite); let xlo=__psMin([...xs]), xhi=__psMax([...xs]); if(xhi===xlo){ xlo-=1; xhi+=1; } const xp=(xhi-xlo)*0.02; xlo-=xp; xhi+=xp;
    const mg={left:68,right:16,top:10,bottom:46}, pw=W-mg.left-mg.right, totalH=H-mg.top-mg.bottom, gap=S.gap, ph=Math.max(30,(totalH-gap*(n-1))/n); if(pw<40) return;
    const X=v=>mg.left+(v-xlo)/(xhi-xlo)*pw;
    let gy0=Infinity,gy1=-Infinity; d.series.forEach(s=>s.y.forEach(v=>{ if(isFinite(v)){ if(v<gy0)gy0=v; if(v>gy1)gy1=v; } }));
    const geo=[];
    d.series.forEach((s,k)=>{
      let lo=S.shareY?gy0:__psMin([...s.y.filter(isFinite)]), hi=S.shareY?gy1:__psMax([...s.y.filter(isFinite)]); if(!isFinite(lo)){ lo=0; hi=1; } if(hi===lo){ lo-=1; hi+=1; } const yp=(hi-lo)*0.08; lo-=yp; hi+=yp;
      const top=mg.top+k*(ph+gap), Y=v=>top+ph-(v-lo)/(hi-lo)*ph, col=cols[k%cols.length];
      ctx.save(); ctx.beginPath(); ctx.rect(mg.left,top,pw,ph); ctx.clip();
      const yt=niceTicks(lo,hi,Math.max(2,Math.floor(ph/38))), xt=niceTicks(xlo,xhi,Math.max(3,Math.floor(pw/90)));
      if(S.grid){ ctx.strokeStyle='rgba(128,128,128,0.2)'; ctx.lineWidth=1; ctx.beginPath(); yt.forEach(t=>{ const y=Y(t); ctx.moveTo(mg.left,y); ctx.lineTo(mg.left+pw,y); }); xt.forEach(t=>{ const x=X(t); ctx.moveTo(x,top); ctx.lineTo(x,top+ph); }); ctx.stroke(); }
      const pts=d.pts.map((p,i)=>({x:X(p.x),y:isFinite(s.y[i])?Y(s.y[i]):NaN,i})).filter(p=>isFinite(p.x));
      if(S.area||S.style==='area'){ ctx.fillStyle=col+'33'; ctx.beginPath(); let open=false,lx=0; pts.forEach(p=>{ if(!isFinite(p.y)){ if(open){ ctx.lineTo(lx,top+ph); ctx.closePath(); open=false; } return; } if(!open){ ctx.moveTo(p.x,top+ph); ctx.lineTo(p.x,p.y); open=true; } else ctx.lineTo(p.x,p.y); lx=p.x; }); if(open){ ctx.lineTo(lx,top+ph); ctx.closePath(); } ctx.fill(); }
      if(S.style!=='markers'){ ctx.strokeStyle=col; ctx.lineWidth=S.lw; ctx.lineJoin='round'; ctx.beginPath(); let st=false,py=0; pts.forEach(p=>{ if(!isFinite(p.y)){ st=false; return; } if(!st) ctx.moveTo(p.x,p.y); else if(S.style==='step'){ ctx.lineTo(p.x,py); ctx.lineTo(p.x,p.y); } else ctx.lineTo(p.x,p.y); st=true; py=p.y; }); ctx.stroke(); }
      if(S.style==='markers'||S.style==='both'){ ctx.fillStyle=col; pts.forEach(p=>{ if(isFinite(p.y)){ ctx.beginPath(); ctx.arc(p.x,p.y,S.ms,0,6.2832); ctx.fill(); } }); }
      if(hoverIdx!==undefined&&d.pts[hoverIdx]&&isFinite(s.y[hoverIdx])){ ctx.fillStyle=_th.paper; ctx.strokeStyle=col; ctx.lineWidth=2; ctx.beginPath(); ctx.arc(X(d.pts[hoverIdx].x),Y(s.y[hoverIdx]),5,0,6.2832); ctx.fill(); ctx.stroke(); }
      ctx.restore();
      ctx.strokeStyle=ink; ctx.lineWidth=1; ctx.strokeRect(mg.left+0.5,top+0.5,pw,ph);
      ctx.font='11px sans-serif'; ctx.fillStyle=ink; ctx.textAlign='right'; ctx.textBaseline='middle';
      yt.forEach(t=>{ const y=Y(t); if(y<top+4||y>top+ph-4) return; ctx.beginPath(); ctx.moveTo(mg.left-4,y); ctx.lineTo(mg.left,y); ctx.stroke(); ctx.fillText(fmt(t),mg.left-7,y); });
      ctx.font='bold 12px sans-serif'; ctx.fillStyle=col; ctx.textAlign='left'; ctx.textBaseline='top'; ctx.fillText(s.name,mg.left+6,top+4);
      if(k===n-1||S.xAll){ ctx.font='11px sans-serif'; ctx.fillStyle=ink; ctx.textAlign='center'; ctx.textBaseline='top'; let prevRx=-1e9; xt.forEach(t=>{ const x=X(t); ctx.beginPath(); ctx.moveTo(x,top+ph); ctx.lineTo(x,top+ph+4); ctx.stroke(); const lab=d.numericX?fmt(t):((d.pts[Math.round(t)]||{}).lab||''); const lw=(ctx.measureText?ctx.measureText(lab).width:lab.length*6.4)+8; if(x-lw/2>=prevRx+2){ ctx.fillText(lab,x,top+ph+6); prevRx=x+lw/2; } }); }
      geo.push({top,ph,Y,lo,hi});
    });
    if(hoverIdx!==undefined&&d.pts[hoverIdx]){ const x=X(d.pts[hoverIdx].x); ctx.strokeStyle=_th.dark?'rgba(226,232,240,0.68)':'rgba(60,60,60,0.7)'; ctx.setLineDash([4,3]); ctx.lineWidth=1; ctx.beginPath(); ctx.moveTo(x,mg.top); ctx.lineTo(x,mg.top+totalH); ctx.stroke(); ctx.setLineDash([]); }
    ctx.fillStyle=dim; ctx.font='12px sans-serif'; ctx.textAlign='center'; ctx.textBaseline='alphabetic';
    ctx.fillText(($('xAxisLabelInput')&&$('xAxisLabelInput').value.trim())||d.xName,mg.left+pw/2,H-6);
    canvas._pan={mg,pw,X,d,geo,xlo,xhi};
    if(hoverIdx===undefined) setStatus('Stacked panels: '+n+' panel'+(n>1?'s':'')+' sharing '+d.xName+' — hover for synchronised values; Graph Format ▸ Stacked Panels Settings… to restyle.');
  }

  let tip=null, raf=0; const mc=$('mainChart');
  if(mc){
    mc.addEventListener('mousemove',e=>{
      if(!mc._isPanels||!mc._pan) return; const g=mc._pan, r=mc.getBoundingClientRect(), x=(e.clientX-r.left)*mc.width/r.width, y=(e.clientY-r.top)*mc.height/r.height;
      if(!tip){ tip=document.createElement('div'); tip.id='psPanTip'; tip.style.cssText='position:fixed;z-index:99998;pointer-events:none;background:rgba(20,24,30,.92);color:#fff;font:12px Arial,sans-serif;padding:6px 9px;border-radius:4px;display:none;line-height:1.45'; document.body.appendChild(tip); }
      if(x<g.mg.left||x>g.mg.left+g.pw||y<g.mg.top||y>mc.height-g.mg.bottom){ tip.style.display='none'; if(mc._panHover!==undefined){ mc._panHover=undefined; render(); } return; }
      let bi=0,bd=Infinity; g.d.pts.forEach((p,i)=>{ const dd=Math.abs(g.X(p.x)-x); if(dd<bd){ bd=dd; bi=i; } });
      tip.innerHTML='<b>'+g.d.xName+': '+(g.d.numericX?fmt(g.d.pts[bi].x):g.d.pts[bi].lab)+'</b>'+g.d.series.map(s=>'<br>'+s.name+': '+fmt(s.y[bi])).join('');
      tip.style.left=Math.min(innerWidth-200,e.clientX+14)+'px'; tip.style.top=(e.clientY+14)+'px'; tip.style.display='block';
      if(mc._panHover!==bi){ mc._panHover=bi; cancelAnimationFrame(raf); raf=requestAnimationFrame(()=>render(bi)); }
    });
    mc.addEventListener('mouseleave',()=>{ if(tip) tip.style.display='none'; if(mc._isPanels&&mc._panHover!==undefined){ mc._panHover=undefined; render(); } });
  }
  window.addEventListener('resize',()=>{ const c=$('mainChart'); if(c&&c._isPanels) render(); });
  const db=$('darkBtn'); if(db) db.addEventListener('click',()=>setTimeout(()=>{ const c=$('mainChart'); if(c&&c._isPanels) render(); },60));

  function dialog(){
    const o=S, row=(...q)=>'<div style="display:flex;gap:6px;margin-top:5px">'+q.map(x=>'<div style="flex:1">'+x+'</div>').join('')+'</div>';
    showPrompt('Stacked Panels Settings',
      '<div class="small" style="margin-bottom:6px">Choose <b>Stacked Panels</b> as the graph type and tick two or more Y columns — each gets its own panel on the shared X axis.</div>'+
      row('Style<br><select class="num" id="spSt" style="width:100%">'+[['line','Line'],['both','Line + markers'],['markers','Markers only'],['step','Step'],['area','Area']].map(p=>'<option value="'+p[0]+'"'+(o.style===p[0]?' selected':'')+'>'+p[1]+'</option>').join('')+'</select>','Line width<br><input class="num" type="number" id="spLw" min="0.5" max="8" step="0.5" style="width:100%" value="'+o.lw+'">')+
      row('Marker size<br><input class="num" type="number" id="spMs" min="1" max="10" style="width:100%" value="'+o.ms+'">','Gap between panels (px)<br><input class="num" type="number" id="spGp" min="0" max="40" style="width:100%" value="'+o.gap+'">')+
      '<div style="margin-top:8px;display:flex;flex-wrap:wrap;gap:12px"><label><input type="checkbox" id="spSy"'+(o.shareY?' checked':'')+'> Same Y scale in all panels</label><label><input type="checkbox" id="spGr"'+(o.grid?' checked':'')+'> Grid</label><label><input type="checkbox" id="spXa"'+(o.xAll?' checked':'')+'> X labels on every panel</label><label><input type="checkbox" id="spAr"'+(o.area?' checked':'')+'> Fill under curves</label></div>',
      ()=>{
        const n=id=>{ const v=parseFloat($(id).value); return isFinite(v)?v:undefined; };
        S.style=$('spSt').value; S.lw=Math.max(0.5,Math.min(8,n('spLw')||2)); S.ms=Math.max(1,Math.min(10,n('spMs')||3)); S.gap=Math.max(0,Math.min(40,n('spGp')??6));
        S.shareY=$('spSy').checked; S.grid=$('spGr').checked; S.xAll=$('spXa').checked; S.area=$('spAr').checked; persist();
        const sl=$('chartTypeSelect'); if(sl.value!=='panels') sl.value='panels'; plotGraph();
      });
  }
  window._psFormat.add('Stacked Panels Settings…',dialog);
  window._psPanels={render:()=>render(),open:dialog};
  (async()=>{ try{ const s=await storeGet('style:panels',false); if(s&&!window._psExplicitProjectLoaded){ Object.assign(S,JSON.parse(s)); const c=$('mainChart'); if(c&&c._isPanels) render(); } }catch(e){} })();
})();

/* ===== v21 step 41 (plan 14/20): Import Wizard — CSV/TXT/TSV/DAT/XLSX/JSON with live preview; delimiter, header row, skip lines, comment lines, units row, decimal comma, NA tokens, Workbook sheet & range, replace / new worksheet / append ===== */
(function(){
  const $=id=>document.getElementById(id);
  const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const st={file:null,name:'',kind:'text',text:'',wb:null};
  let inp=$('psImportFile');
  if(!inp){ inp=document.createElement('input'); inp.type='file'; inp.id='psImportFile'; inp.accept='.csv,.txt,.tsv,.dat,.prn,.asc,.xlsx,.xls,.xlsm,.json'; inp.style.display='none'; document.body.appendChild(inp); }

  function parseRows(o){
    if(st.kind==='xlsx'){
      const ws=st.wb.Sheets[o.sheet]; if(!ws) return [];
      let rows=XLSX.utils.sheet_to_json(ws,{header:1,raw:false,defval:'',range:o.range||undefined});
      return rows.slice(o.skip).map(r=>r.map(c=>c==null?'':String(c)));
    }
    if(st.kind==='json'){
      let j; try{ j=JSON.parse(st.text); }catch(e){ throw new Error('Not valid JSON: '+e.message); }
      if(Array.isArray(j)&&j.length&&typeof j[0]==='object'&&!Array.isArray(j[0])){ const keys=[...new Set(j.flatMap(r=>Object.keys(r)))]; return [keys].concat(j.map(r=>keys.map(k=>r[k]==null?'':String(r[k])))); }
      if(Array.isArray(j)&&j.length&&Array.isArray(j[0])) return j.map(r=>r.map(c=>c==null?'':String(c)));
      if(j&&typeof j==='object'&&!Array.isArray(j)){ const keys=Object.keys(j).filter(k=>Array.isArray(j[k])); if(keys.length){ const n=__psMax([...keys.map(k=>j[k].length)]); const out=[keys]; for(let i=0;i<n;i++) out.push(keys.map(k=>j[k][i]==null?'':String(j[k][i]))); return out; } }
      throw new Error('Unsupported JSON layout (use an array of objects, an array of arrays, or an object of arrays).');
    }
    let lines=st.text.replace(/^\uFEFF/,'').split(/\r?\n/);
    if(o.skip>0) lines=lines.slice(o.skip);
    if(o.comment) lines=lines.filter(l=>l.trim().indexOf(o.comment)!==0);
    const t=lines.join('\n');
    const ws=()=>lines.filter(l=>l.trim()!=='').map(l=>l.trim().split(/\s+/));
    if(o.delim==='space') return ws();
    if(o.delim==='auto'){
      const r=Papa.parse(t,{skipEmptyLines:true}).data;
      if(r.length&&r.every(x=>x.length===1)&&/[ \t]\S/.test(t)) return ws();
      return r;
    }
    const d=o.delim==='comma'?',':o.delim==='tab'?'\t':o.delim==='semi'?';':o.delim==='pipe'?'|':(o.custom||',');
    return Papa.parse(t,{delimiter:d,skipEmptyLines:true}).data;
  }
  function build(o){
    let rows=parseRows(o).filter(r=>r.some(c=>String(c).trim()!==''));
    const h=o.header;
    let names=h>0&&rows[h-1]?rows[h-1].map(String):[]; let data=rows.slice(h>0?h:0); let units=[];
    if(o.units&&data.length){ units=data.shift().map(u=>String(u==null?'':u).trim()); }
    const na=new Set(o.na.split(',').map(s=>s.trim().toLowerCase()).filter(Boolean));
    const clean=c=>{ let s=c==null?'':String(c); if(o.trim) s=s.trim(); if(na.has(s.trim().toLowerCase())) return ''; if(o.decComma&&/^\s*-?\d+(?:\.\d{3})*,\d+\s*$/.test(s)) s=s.replace(/\./g,'').replace(',','.'); return s; };
    data=data.map(r=>r.map(clean)).filter(r=>r.some(c=>c!==''));
    const w=__psMax([names.length,...data.map(r=>r.length),0]);
    const nm=[]; for(let i=0;i<w;i++) nm.push((names[i]&&String(names[i]).trim())||('Col'+(i+1)));
    return {names:nm,data,w,units};
  }
  const read=()=>({
    delim:$('iwDel')?$('iwDel').value:'auto',custom:$('iwCus')?$('iwCus').value:'',header:Math.max(0,parseInt(($('iwHdr')||{}).value,10)||0),skip:Math.max(0,parseInt(($('iwSkip')||{}).value,10)||0),
    comment:($('iwCom')||{}).value||'',units:!!($('iwUn')||{}).checked,decComma:!!($('iwDc')||{}).checked,trim:!$('iwTr')||$('iwTr').checked,na:($('iwNa')||{}).value||'',
    sheet:($('iwSh')||{}).value,range:(($('iwRg')||{}).value||'').trim(),mode:($('iwMode')||{}).value||'replace'
  });
  function preview(){
    const box=$('iwPrev'); if(!box) return; const o=read(); let r;
    try{ r=build(o); }catch(e){ box.innerHTML='<span style="color:#b00">'+esc(e.message)+'</span>'; return; }
    if(!r.w||!r.data.length){ box.innerHTML='<span style="color:#b00">No data rows detected with these settings.</span>'; return; }
    const cols=Math.min(r.w,10), rows=Math.min(r.data.length,8);
    let h='<div class="small" style="margin-bottom:4px"><b>'+r.data.length+'</b> rows × <b>'+r.w+'</b> columns'+(r.w>cols?' (first '+cols+' shown)':'')+'</div><table style="border-collapse:collapse;font-size:11px;white-space:nowrap" border="1" cellpadding="3"><tr style="background:#e6eef7">';
    for(let i=0;i<cols;i++) h+='<th>'+esc(r.names[i])+(r.units[i]?' <span style="font-weight:normal;color:#567">['+esc(r.units[i])+']</span>':'')+'</th>'; h+='</tr>';
    for(let k=0;k<rows;k++){ h+='<tr>'; for(let i=0;i<cols;i++) h+='<td>'+esc(r.data[k][i]===undefined?'':r.data[k][i])+'</td>'; h+='</tr>'; }
    box.innerHTML=h+'</table>';
  }
  function apply(){
    const o=read(); let r; try{ r=build(o); }catch(e){ return showNotice('Import failed',e.message); }
    if(!r.w||!r.data.length) return showNotice('Import failed','No data rows were found with these settings — adjust the delimiter, header row or skipped lines.');
    const mk=(i,vals)=>({name:colLetter(i),longName:r.names[i],units:r.units[i]||'',type:guessColumnType(vals,i===0),values:vals});
    const colVals=i=>r.data.map(row=>row[i]===undefined?'':row[i]);
    snapshotState();
    if(o.mode==='new'){
      addSheet(); const idx=sheets.length-1, nm=st.name.replace(/\.[^.]+$/,'').slice(0,24)||('Sheet'+(idx+1));
      sheets[idx].name=nm; columns=[]; for(let i=0;i<r.w;i++) columns.push(mk(i,colVals(i))); numRows=r.data.length; if(window.renderSheetTabs) renderSheetTabs();
    } else if(o.mode==='append'){
      let used=0; columns.forEach(c=>{ for(let k=c.values.length-1;k>=0;k--){ if(c.values[k]!==''&&c.values[k]!=null){ used=Math.max(used,k+1); break; } } });
      for(let i=0;i<r.w;i++){ if(!columns[i]) columns.push({name:colLetter(i),longName:r.names[i],units:r.units[i]||'',type:'Y',values:new Array(used).fill('')}); }
      const total=used+r.data.length; columns.forEach((c,i)=>{ while(c.values.length<total) c.values.push(''); if(i<r.w) r.data.forEach((row,k)=>{ c.values[used+k]=row[i]===undefined?'':row[i]; }); });
      numRows=Math.max(numRows,total);
    } else {
      columns=[]; for(let i=0;i<r.w;i++) columns.push(mk(i,colVals(i))); numRows=r.data.length;
    }
    window._excludedRowIndices=new Set();
    renderSheet(); applyGraphToUI(activeGraphIdx); scheduleAutosave(); switchView('sheet');
    setStatus('Imported '+r.data.length+' rows × '+r.w+' columns from '+st.name+(o.mode==='new'?' into a new worksheet':o.mode==='append'?' (appended)':'')+'.');
  }
  function wizard(){
    const x=st.kind==='xlsx', txt=st.kind==='text', row=(...q)=>'<div style="display:flex;gap:6px;margin-top:5px">'+q.map(c=>'<div style="flex:1">'+c+'</div>').join('')+'</div>';
    const guess=txt?(/\t/.test(st.text.slice(0,3000))?'tab':(/;/.test(st.text.slice(0,3000))&&!/,/.test(st.text.slice(0,3000))?'semi':'auto')):'auto';
    showPrompt('Import Wizard — '+esc(st.name),
      '<div style="max-height:66vh;overflow:auto">'+
      (txt?row('Delimiter<br><select class="num" id="iwDel" style="width:100%">'+[['auto','Auto-detect'],['comma','Comma ,'],['tab','Tab'],['semi','Semicolon ;'],['space','Spaces (whitespace)'],['pipe','Pipe |'],['custom','Custom…']].map(p=>'<option value="'+p[0]+'"'+(guess===p[0]?' selected':'')+'>'+p[1]+'</option>').join('')+'</select>','Custom delimiter<br><input class="num" id="iwCus" maxlength="3" style="width:100%" placeholder="e.g. :">'):'')+
      (x?row('Sheet<br><select class="num" id="iwSh" style="width:100%">'+st.wb.SheetNames.map(n=>'<option>'+esc(n)+'</option>').join('')+'</select>','Cell range (optional)<br><input class="num" id="iwRg" style="width:100%" placeholder="e.g. A3:F200">'):'')+
      row('Header row # (0 = none)<br><input class="num" type="number" id="iwHdr" min="0" style="width:100%" value="1">','Skip first N lines<br><input class="num" type="number" id="iwSkip" min="0" style="width:100%" value="0">',txt?'Comment prefix<br><input class="num" id="iwCom" maxlength="3" style="width:100%" placeholder="e.g. #">':'')+
      row('Treat as blank (comma list)<br><input class="num" id="iwNa" style="width:100%" value="NaN,NA,N/A,null,-"><br>','Add data as<br><select class="num" id="iwMode" style="width:100%"><option value="replace">Replace this worksheet</option><option value="new">New worksheet</option><option value="append">Append rows to this worksheet</option></select>')+
      '<div style="margin:6px 0;display:flex;flex-wrap:wrap;gap:12px"><label><input type="checkbox" id="iwUn"> Row after header holds units</label>'+(txt||x?'<label><input type="checkbox" id="iwDc"> Decimal comma (1,5 → 1.5)</label>':'')+'<label><input type="checkbox" id="iwTr" checked> Trim spaces</label></div>'+
      '<div id="iwPrev" style="border:1px solid #ccc;padding:6px;overflow:auto;max-height:200px;background:#fff;color:#111"></div></div>',
      apply);
    const body=$('promptBody'); body.oninput=body.onchange=preview; preview();
  }
  function load(file){
    st.file=file; st.name=file.name; const ext=(file.name.split('.').pop()||'').toLowerCase();
    if(['xlsx','xls','xlsm'].includes(ext)){
      if(!window.XLSX) return showNotice('Import Wizard','The spreadsheet reader (SheetJS) did not load — check your connection or use a CSV export.');
      const rd=new FileReader(); rd.onload=e=>{ try{ st.kind='xlsx'; st.wb=XLSX.read(e.target.result,{type:'array'}); if(!st.wb.SheetNames.length) throw new Error('The workbook has no sheets.'); wizard(); }catch(err){ showNotice('Import failed','Could not read '+file.name+': '+err.message); } }; rd.readAsArrayBuffer(file);
    } else {
      if(!window.Papa) return showNotice('Import Wizard','The CSV reader (PapaParse) did not load — check your connection.');
      const rd=new FileReader(); rd.onload=e=>{ st.text=String(e.target.result); st.kind=ext==='json'?'json':'text'; wizard(); }; rd.onerror=()=>showNotice('Import failed','Could not read '+file.name+' from disk.'); rd.readAsText(file);
    }
  }
  inp.addEventListener('change',e=>{ const f=e.target.files[0]; if(f) load(f); e.target.value=''; });
  const open=()=>inp.click();
  const tb=$('tbImport'); if(tb) tb.onclick=open;
  const fm=$('mImportCsv'); if(fm&&fm.parentNode){ const nb=document.createElement('button'); nb.id='mImportWizard'; nb.textContent='🧙 Import Wizard (CSV / XLSX / JSON)…'; nb.onclick=open; fm.parentNode.insertBefore(nb,fm); }
  window._psImportWizard={open,load,build:o=>build(Object.assign({delim:'auto',custom:'',header:1,skip:0,comment:'',units:false,decComma:false,trim:true,na:'NaN,NA,N/A,null,-',sheet:'',range:'',mode:'replace'},o))};
})();
