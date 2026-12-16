/* ===== step 195 (plan 12/20): Regularised regression — Ridge, Lasso and Elastic Net (glmnet objective), standardised predictors, λ path, k-fold CV for λ (min and 1-SE), coefficients in original units ===== */
(function(){try{
 const P=window.PSX; if(!P) return;
 function rng(seed){let a=seed>>>0;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
 const soft=(z,g)=>z>g?z-g:z<-g?z+g:0;
 function cd(Z,r0,lam,al,b0){const n=Z.length,p=Z[0].length,b=b0?b0.slice():new Array(p).fill(0),r=r0.slice();if(b0)for(let i=0;i<n;i++){let s=0;for(let j=0;j<p;j++)s+=Z[i][j]*b[j];r[i]=r0[i]-s}
  for(let it=0;it<1000;it++){let md=0;for(let j=0;j<p;j++){let rho=0;for(let i=0;i<n;i++)rho+=Z[i][j]*r[i];rho=rho/n+b[j];const nb=soft(rho,lam*al)/(1+lam*(1-al));const d=nb-b[j];if(d!==0){for(let i=0;i<n;i++)r[i]-=Z[i][j]*d;b[j]=nb;md=Math.max(md,Math.abs(d))}}if(md<1e-9)break}return b}
 function prep(X,y){const n=X.length,p=X[0].length,mu=[],sd=[];for(let j=0;j<p;j++){let m=0;for(let i=0;i<n;i++)m+=X[i][j];m/=n;let v=0;for(let i=0;i<n;i++)v+=(X[i][j]-m)**2;mu.push(m);sd.push(Math.sqrt(v/n)||1)}
  const ym=y.reduce((s,v)=>s+v,0)/n;return{mu,sd,ym,Z:X.map(r=>r.map((v,j)=>(v-mu[j])/sd[j])),yc:y.map(v=>v-ym)}}
 P.enet=(X,y,al,opt)=>{opt=opt||{};const n=X.length,p=X[0].length,D=prep(X,y),lmax=__psMax(Array.from({length:p},(_,j)=>Math.abs(D.Z.reduce((s,r,i)=>s+r[j]*D.yc[i],0))/n))/Math.max(al,1e-3),nl=opt.nl||50,lams=[];
  for(let k=0;k<nl;k++)lams.push(lmax*Math.pow(1e-4,k/(nl-1)));let path=[],b=null;lams.forEach(l=>{b=cd(D.Z,D.yc,l,al,b);path.push(b.slice())});
  const K=Math.min(opt.K||10,n),rn=rng(opt.seed||1),idx=[...Array(n).keys()];for(let i=n-1;i>0;i--){const j=Math.floor(rn()*(i+1));[idx[i],idx[j]]=[idx[j],idx[i]]}
  const cv=lams.map(()=>[]);for(let k=0;k<K;k++){const te=idx.filter((_,i)=>i%K===k),tr=idx.filter((_,i)=>i%K!==k),Xt=tr.map(i=>X[i]),yt=tr.map(i=>y[i]),Dk=prep(Xt,yt);let bk=null;
   lams.forEach((l,li)=>{bk=cd(Dk.Z,Dk.yc,l,al,bk);let se=0;te.forEach(i=>{let pr=Dk.ym;for(let j=0;j<p;j++)pr+=bk[j]*(X[i][j]-Dk.mu[j])/Dk.sd[j];se+=(y[i]-pr)**2});cv[li].push(se/te.length)})}
  const cm=cv.map(a=>a.reduce((s,v)=>s+v,0)/a.length),cs=cv.map((a,i)=>Math.sqrt(a.reduce((s,v)=>s+(v-cm[i])**2,0)/(a.length-1||1)/a.length));let im=0;cm.forEach((v,i)=>{if(v<cm[im])im=i});
  let i1=im;for(let i=0;i<lams.length;i++)if(cm[i]<=cm[im]+cs[im]){i1=i;break}
  const orig=bs=>{const co=bs.map((v,j)=>v/D.sd[j]);return{coef:co,icpt:D.ym-co.reduce((s,v,j)=>s+v*D.mu[j],0)}};
  return{lams,path,cm,cs,im,i1,fit:ci=>orig(path[ci]),stdPath:path,D}};
 function dialog(){
  if(columns.length<3)return setStatus('Needs a Y column and at least two predictor columns.');
  showPrompt('Ridge / Lasso / Elastic Net regression',
   '<label>Y (response)<br><select id="rg195Y" style="width:100%">'+P.opts(columns.length-1)+'</select></label><br><br><div class="small">Predictors (X)</div><div style="max-height:110px;overflow:auto;border:1px solid #ccc;padding:6px">'
   +columns.map((c,i)=>'<label style="display:block"><input type="checkbox" class="rg195K" value="'+i+'"'+(i<columns.length-1?' checked':'')+'> '+P.cn(c).replace(/</g,'&lt;')+'</label>').join('')+'</div><br>'
   +'<label>Method <select id="rg195M"><option value="1">Lasso (L1, selects variables)</option><option value="0">Ridge (L2, shrinks)</option><option value="0.5">Elastic Net (50 / 50)</option></select></label>'
   +'<div class="small">λ is chosen by 10-fold cross-validation. Predictors are standardised internally; coefficients are reported in original units.</div>',
   ()=>{const yi=+rg195Y.value,xi=[...document.querySelectorAll('.rg195K')].filter(c=>c.checked).map(c=>+c.value).filter(j=>j!==yi);if(xi.length<2)return setStatus('Tick at least two predictors (other than Y).');
    const cols=[yi,...xi].map(j=>P.num(columns[j])),X=[],y=[];for(let i=0;i<numRows;i++){if(cols.every(c=>isFinite(c[i]))){y.push(cols[0][i]);X.push(cols.slice(1).map(c=>c[i]))}}if(X.length<xi.length+5)return setStatus('Too few complete rows.');
    const al=+rg195M.value,R=P.enet(X,y,al,{K:10,seed:7}),F1=R.fit(R.im),F2=R.fit(R.i1),f=P.f,names=xi.map(j=>columns[j].longName||columns[j].name),nz=a=>a.filter(v=>Math.abs(v)>1e-10).length;
    const row=(l,F,i)=>'<b>'+l+'</b>: λ = '+f(R.lams[i],5)+', CV RMSE '+f(Math.sqrt(R.cm[i]),4)+', '+nz(F.coef)+' of '+xi.length+' predictors kept';
    const note=row('Min-error model',F1,R.im)+'<br>'+row('1-SE model (simpler)',F2,R.i1)+'<br><span class="small">1-SE coefficients: '+names.map((n,j)=>n+' = '+f(F2.coef[j],4)).join('; ')+'; intercept '+f(F2.icpt,4)+'</span>';
    setStatus((al===1?'Lasso':al===0?'Ridge':'Elastic Net')+': min-CV λ '+f(R.lams[R.im],4)+', '+nz(F1.coef)+'/'+xi.length+' predictors; 1-SE keeps '+nz(F2.coef)+'.');
    P.addCol('Predicted (1-SE '+(al===1?'Lasso':al===0?'Ridge':'ENet')+')',(()=>{const o=new Array(numRows).fill(NaN);let k=0;for(let i=0;i<numRows;i++)if(cols.every(c=>isFinite(c[i]))){o[i]=F2.icpt+X[k].reduce((s,v,j)=>s+v*F2.coef[j],0);k++}return o})(),'Y');
    const pal=['#3b6fb6','#d62828','#2a9d8f','#f4a261','#6a4c93','#8ab17d','#e76f51','#264653','#999','#b5838d'],lx=R.lams.map(l=>Math.log10(l).toFixed(2));
    setTimeout(()=>P.chart('Coefficient path & cross-validation',note,{type:'line',data:{labels:lx,datasets:names.map((n,j)=>({label:n,data:R.stdPath.map(b=>b[j]),borderColor:pal[j%pal.length],pointRadius:0,borderWidth:1.8,yAxisID:'y'})).concat([{label:'CV RMSE',data:R.cm.map(Math.sqrt),borderColor:'#000',borderDash:[5,4],pointRadius:0,borderWidth:1.5,yAxisID:'y2'}])},
     options:{scales:{x:{title:{display:true,text:'log10 λ  (strong → weak penalty)'},reverse:false,ticks:{maxTicksLimit:8}},y:{title:{display:true,text:'standardised coefficient'}},y2:{position:'right',title:{display:true,text:'CV RMSE'},grid:{drawOnChartArea:false}}},plugins:{legend:{labels:{boxWidth:12}}}}}),40)});}
 P.addAfter('aMLR','aEnet','◆ Ridge / Lasso / Elastic Net…',dialog);
 const b=document.getElementById('aEnet');if(b)b.insertAdjacentHTML('beforeend',' <span class="tag">new</span>');
 P.enet195=dialog;
 try{P.bump('v117',195,'Regularised regression: Ridge, Lasso and Elastic Net (coordinate descent, standardised predictors), 50-point λ path, 10-fold CV with min-error and 1-SE choices, coefficient-path chart, predictions column')}catch(e){}
}catch(e){console.error('step195',e)}})();
;
/* ===== step 196 (plan 1/20): Reliability analysis — Cronbach's alpha (raw + standardised, Feldt 95% CI), McDonald's omega (one-factor principal-axis), item-total statistics, alpha-if-item-deleted, reverse-scoring ===== */
(function(){try{
 const P=window.PSX; if(!P) return;
 const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;');
 const mean=a=>a.reduce((s,v)=>s+v,0)/a.length;
 const vari=a=>{const m=mean(a);return a.reduce((s,v)=>s+(v-m)**2,0)/(a.length-1)};
 const corr=(a,b)=>{const ma=mean(a),mb=mean(b);let sab=0,saa=0,sbb=0;for(let i=0;i<a.length;i++){const x=a[i]-ma,y=b[i]-mb;sab+=x*y;saa+=x*x;sbb+=y*y}return saa>0&&sbb>0?sab/Math.sqrt(saa*sbb):NaN};
 function fQuant(q,d1,d2){let lo=0,hi=1;while(P.pF(hi,d1,d2)>1-q&&hi<1e8)hi*=2;for(let i=0;i<200;i++){const m=(lo+hi)/2;if(P.pF(m,d1,d2)>1-q)lo=m;else hi=m}return(lo+hi)/2}
 function alphaOf(cols){const k=cols.length,n=cols[0].length,tot=Array.from({length:n},(_,i)=>cols.reduce((s,c)=>s+c[i],0));return k/(k-1)*(1-cols.reduce((s,c)=>s+vari(c),0)/vari(tot))}
 function omegaOne(R){const k=R.length;let h=R.map((r,i)=>Math.max(...r.filter((_,j)=>j!==i).map(Math.abs)));let lam=new Array(k).fill(.5);
  for(let it=0;it<500;it++){const M=R.map((r,i)=>r.map((v,j)=>i===j?h[i]:v));let v=new Array(k).fill(1/Math.sqrt(k)),ev=0;
   for(let p=0;p<300;p++){const w=M.map(r=>r.reduce((s,x,j)=>s+x*v[j],0));ev=Math.sqrt(w.reduce((s,x)=>s+x*x,0));if(ev<1e-14)break;const nv=w.map(x=>x/ev);let d=0;for(let j=0;j<k;j++)d=Math.max(d,Math.abs(nv[j]-v[j]));v=nv;if(d<1e-13)break}
   const Mv=M.map(r=>r.reduce((s,x,j)=>s+x*v[j],0)),rq=Mv.reduce((s,x,j)=>s+x*v[j],0);const nl=v.map(x=>x*Math.sqrt(Math.max(rq,0)));const s=nl.reduce((a,b)=>a+b,0)<0?-1:1;lam=nl.map(x=>x*s);
   const nh=lam.map(x=>Math.min(.999,x*x));let d=0;for(let i=0;i<k;i++)d=Math.max(d,Math.abs(nh[i]-h[i]));h=nh;if(d<1e-9)break}
  const sl=lam.reduce((a,b)=>a+b,0),su=lam.reduce((s,x)=>s+(1-x*x),0);return{omega:sl*sl/(sl*sl+su),lam}}
 P.cronbach=(cols,opt)=>{opt=opt||{};const k=cols.length,n=cols[0].length;if(k<2||n<3)return null;
  const rev=opt.rev||[];cols=cols.map((c,j)=>{if(!rev[j])return c;const mn=__psMin(c),mx=__psMax(c);return c.map(v=>mx+mn-v)});
  const al=alphaOf(cols),tot=Array.from({length:n},(_,i)=>cols.reduce((s,c)=>s+c[i],0));
  const R=cols.map(a=>cols.map(b=>corr(a,b))),rb=(()=>{let s=0,c=0;for(let i=0;i<k;i++)for(let j=i+1;j<k;j++){s+=R[i][j];c++}return s/c})();
  const std=k*rb/(1+(k-1)*rb),d1=n-1,d2=(n-1)*(k-1),lo=1-(1-al)*fQuant(.975,d1,d2),hi=1-(1-al)*fQuant(.025,d1,d2);
  const items=cols.map((c,j)=>{const rest=tot.map((t,i)=>t-c[i]);return{mean:mean(c),sd:Math.sqrt(vari(c)),rit:corr(c,rest),aid:k>2?alphaOf(cols.filter((_,q)=>q!==j)):NaN}});
  const om=omegaOne(R);return{n,k,alpha:al,std,lo,hi,rbar:rb,items,omega:om.omega,lam:om.lam}};
 function verdict(a){return a>=.9?'excellent':a>=.8?'good':a>=.7?'acceptable':a>=.6?'questionable':a>=.5?'poor':'unacceptable'}
 function dialog(){
  if(columns.length<2)return setStatus('Reliability needs at least two item columns.');
  showPrompt("Reliability: Cronbach's α and McDonald's ω",
   '<div class="small">Tick the item columns (one column per item/rater/repeat); tick <b>R</b> to reverse-score an item. Rows with any missing item are dropped.</div>'
   +'<div style="max-height:170px;overflow:auto;border:1px solid #ccc;padding:6px;margin-top:6px">'
   +columns.map((c,i)=>'<label style="display:flex;gap:8px;align-items:center;margin:2px 0"><input type="checkbox" class="cr196K" value="'+i+'" checked> <span style="flex:1">'+esc(P.cn(c))+'</span><label title="reverse-score this item"><input type="checkbox" class="cr196R" value="'+i+'"> R</label></label>').join('')+'</div>',
   ()=>{const ks=[...document.querySelectorAll('.cr196K')].filter(c=>c.checked).map(c=>+c.value);if(ks.length<2)return setStatus('Tick at least two items.');
    const rv=ks.map(j=>!!document.querySelector('.cr196R[value="'+j+'"]').checked),nums=ks.map(j=>P.num(columns[j])),cols=ks.map(()=>[]);
    for(let i=0;i<numRows;i++)if(nums.every(c=>isFinite(c[i])))nums.forEach((c,q)=>cols[q].push(c[i]));
    if(cols[0].length<ks.length+2||cols[0].length<5)return setStatus('Too few complete rows for reliability analysis.');
    const R=P.cronbach(cols,{rev:rv}),f=P.f,names=ks.map(j=>columns[j].longName||columns[j].name);if(!R)return setStatus('Reliability could not be computed.');
    const rows=R.items.map((it,i)=>'<tr><td style="border:1px solid #ddd;padding:3px 6px">'+esc(names[i])+(rv[i]?' <i>(R)</i>':'')+'</td><td style="border:1px solid #ddd;padding:3px 6px">'+f(it.mean,3)+'</td><td style="border:1px solid #ddd;padding:3px 6px">'+f(it.sd,3)+'</td><td style="border:1px solid #ddd;padding:3px 6px">'+f(it.rit,3)+'</td><td style="border:1px solid #ddd;padding:3px 6px'+(it.aid>R.alpha+1e-9?';background:#fde8e8':'')+'">'+f(it.aid,3)+'</td><td style="border:1px solid #ddd;padding:3px 6px">'+f(R.lam[i],3)+'</td></tr>').join('');
    const worse=R.items.map((it,i)=>[it.aid,i]).filter(a=>a[0]>R.alpha+1e-9).sort((a,b)=>b[0]-a[0]);
    const note='<b>Cronbach α = '+f(R.alpha,3)+'</b> ('+verdict(R.alpha)+'), 95% CI '+f(R.lo,3)+' to '+f(R.hi,3)+' (Feldt). Standardised α = '+f(R.std,3)+'; McDonald ω = '+f(R.omega,3)+'; mean inter-item r = '+f(R.rbar,3)+'. n = '+R.n+' complete cases, k = '+R.k+' items.'
     +(worse.length?'<br>Dropping <b>'+esc(names[worse[0][1]])+'</b> would raise α to '+f(worse[0][0],3)+' (highlighted cells).':'<br>No single item removal improves α.')
     +(R.items.some(it=>it.rit<0)?'<br><b>Negative item-total correlation</b>: an item may need reverse-scoring (tick R).':'');
    setTimeout(()=>{showPrompt("Reliability analysis",'<div style="max-height:62vh;overflow:auto"><div style="margin-bottom:8px">'+note+'</div><table class="rpt" style="border-collapse:collapse;font-size:12px;width:100%"><tr>'+['Item','Mean','SD','Corrected item-total r','α if deleted','ω loading'].map(h=>'<th style="border:1px solid #bbb;padding:3px 6px;background:#eef2f8;text-align:left">'+h+'</th>').join('')+'</tr>'+rows+'</table><div style="position:relative;height:220px;margin-top:10px"><canvas id="cr196Cv"></canvas></div></div>',()=>{});
    setTimeout(()=>{const cv=document.getElementById('cr196Cv');if(!cv||!window.Chart)return;const o=Chart.getChart(cv);if(o)o.destroy();
     new Chart(cv,{type:'bar',data:{labels:names,datasets:[{label:'α if item deleted',data:R.items.map(i=>isFinite(i.aid)?+i.aid.toFixed(4):null),backgroundColor:R.items.map(i=>i.aid>R.alpha+1e-9?'#d62828':'#3b6fb6')},{type:'line',label:'overall α',data:names.map(()=>+R.alpha.toFixed(4)),borderColor:'#2a9d8f',borderDash:[6,4],pointRadius:0,borderWidth:2}]},options:{responsive:true,maintainAspectRatio:false,animation:false,scales:{y:{title:{display:true,text:"Cronbach's α"}}}}})},60)},0);
    setStatus('Cronbach α = '+f(R.alpha,3)+' ('+verdict(R.alpha)+'), ω = '+f(R.omega,3)+', '+R.k+' items, n = '+R.n+'.');});
 }
 P.addAfter('aCorr','aCronbach','🧪 Reliability: Cronbach α / McDonald ω…',dialog);
 const b=document.getElementById('aCronbach');if(b)b.insertAdjacentHTML('beforeend',' <span class="tag">new</span>');
 P.reliability196=dialog;
 try{P.bump('v118',196,"Reliability analysis: Cronbach's alpha (raw and standardised, Feldt CI), McDonald's omega, corrected item-total correlation, alpha-if-deleted chart, reverse-scoring")}catch(e){}
}catch(e){console.error('step196',e)}})();
;
/* ===== step 197 (plan 2/20): Inter-rater agreement — Cohen's kappa (unweighted / linear / quadratic weights) with Fleiss-Cohen-Everitt SE, 95% CI, z-test; Fleiss' kappa for 3+ raters with per-category kappa ===== */
(function(){try{
 const P=window.PSX; if(!P) return;
 const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;');
 function cats(arrs){const set=new Set();arrs.forEach(a=>a.forEach(v=>set.add(v)));let c=[...set];const allNum=c.every(v=>v!==''&&isFinite(Number(v)));c.sort((x,y)=>allNum?Number(x)-Number(y):String(x).localeCompare(String(y)));return c}
 P.kappa2=(a,b,wt)=>{const N=a.length,C=cats([a,b]),K=C.length;if(N<2||K<2)return null;const ix=new Map(C.map((c,i)=>[c,i])),M=Array.from({length:K},()=>new Array(K).fill(0));
  for(let t=0;t<N;t++)M[ix.get(a[t])][ix.get(b[t])]++;const p=M.map(r=>r.map(v=>v/N)),pr=p.map(r=>r.reduce((s,v)=>s+v,0)),pc=C.map((_,j)=>p.reduce((s,r)=>s+r[j],0));
  const w=(i,j)=>wt==='lin'?1-Math.abs(i-j)/(K-1):wt==='quad'?1-((i-j)/(K-1))**2:(i===j?1:0);
  let po=0,pe=0;for(let i=0;i<K;i++)for(let j=0;j<K;j++){po+=w(i,j)*p[i][j];pe+=w(i,j)*pr[i]*pc[j]}
  const kap=(po-pe)/(1-pe),wr=C.map((_,i)=>pc.reduce((s,v,j)=>s+v*w(i,j),0)),wc=C.map((_,j)=>pr.reduce((s,v,i)=>s+v*w(i,j),0));
  let s1=0;for(let i=0;i<K;i++)for(let j=0;j<K;j++){const t=w(i,j)*(1-pe)-(wc[j]+wr[i])*(1-po);s1+=p[i][j]*t*t}
  const v1=(s1-(po*pe-2*pe+po)**2)/(N*(1-pe)**4);let s0=0;for(let i=0;i<K;i++)for(let j=0;j<K;j++){const t=w(i,j)-(wc[j]+wr[i]);s0+=pr[i]*pc[j]*t*t}
  const se0=Math.sqrt(Math.max(0,(s0-pe*pe)/(N*(1-pe)**2))),se=Math.sqrt(Math.max(0,v1)),z=se0>0?kap/se0:NaN;
  return{N,C,M,po,pe,kappa:kap,se,se0,z,p:isFinite(z)?2*(1-P.pN(Math.abs(z))):NaN,lo:kap-1.959964*se,hi:kap+1.959964*se,pr,pc}};
 P.kappaFleiss=(rows)=>{const N=rows.length,n=rows[0].length,C=cats(rows),K=C.length;if(N<2||n<2||K<2)return null;const ix=new Map(C.map((c,i)=>[c,i])),T=rows.map(r=>{const c=new Array(K).fill(0);r.forEach(v=>c[ix.get(v)]++);return c});
  const pj=C.map((_,j)=>T.reduce((s,r)=>s+r[j],0)/(N*n)),Pi=T.map(r=>(r.reduce((s,v)=>s+v*v,0)-n)/(n*(n-1))),Pb=Pi.reduce((s,v)=>s+v,0)/N,Pe=pj.reduce((s,v)=>s+v*v,0),kap=(Pb-Pe)/(1-Pe);
  const sq=pj.reduce((s,v)=>s+v*(1-v),0),se0=Math.sqrt(2/(N*n*(n-1)))*Math.sqrt(Math.max(0,sq*sq-pj.reduce((s,v)=>s+v*(1-v)*(1-2*v),0)))/sq,z=kap/se0;
  const kj=C.map((_,j)=>{const q=1-pj[j],den=N*n*(n-1)*pj[j]*q;return den>0?1-T.reduce((s,r)=>s+r[j]*(n-r[j]),0)/den:NaN});
  return{N,n,C,kappa:kap,Pbar:Pb,Pe,se0,z,p:2*(1-P.pN(Math.abs(z))),kj,pj}};
 const lk=k=>k<0?'poor (worse than chance)':k<=.2?'slight':k<=.4?'fair':k<=.6?'moderate':k<=.8?'substantial':'almost perfect';
 const pf=p=>!isFinite(p)?'—':p<1e-4?'< 0.0001':String(+p.toFixed(4)),td='border:1px solid #ddd;padding:3px 6px',th='border:1px solid #bbb;padding:3px 6px;background:#eef2f8;text-align:left';
 function cleanCols(idx){const raw=idx.map(j=>columns[j].values.map(v=>String(v==null?'':v).trim())),a=idx.map(()=>[]);for(let i=0;i<numRows;i++)if(raw.every(c=>c[i]!==''))raw.forEach((c,q)=>a[q].push(c[i]));return a}
 function dialog(){
  if(columns.length<2)return setStatus('Agreement analysis needs at least two rater columns.');
  showPrompt("Inter-rater agreement (Cohen / Fleiss kappa)",
   '<div class="small">Each column holds one rater\'s category labels (text or numbers); each row is one rated subject. Rows with a missing rating are dropped.</div>'
   +'<div style="margin-top:8px"><div class="small">Rater columns</div><div style="max-height:130px;overflow:auto;border:1px solid #ccc;padding:6px">'+columns.map((c,i)=>'<label style="display:block"><input type="checkbox" class="kp197K" value="'+i+'"'+(i<2?' checked':'')+'> '+esc(P.cn(c))+'</label>').join('')+'</div></div>'
   +'<div style="margin-top:8px"><label>Weights (2 raters) <select id="kp197W"><option value="">Unweighted (nominal)</option><option value="lin">Linear (ordinal)</option><option value="quad">Quadratic (ordinal)</option></select></label></div>'
   +'<div class="small" style="margin-top:6px">Two ticked columns give Cohen\'s κ; three or more give Fleiss\' κ.</div>',
   ()=>{const ks=[...document.querySelectorAll('.kp197K')].filter(c=>c.checked).map(c=>+c.value);if(ks.length<2)return setStatus('Tick at least two rater columns.');
    const A=cleanCols(ks),N=A[0].length;if(N<5)return setStatus('Too few rated subjects (need at least 5 complete rows).');const f=P.f,names=ks.map(j=>columns[j].longName||columns[j].name);let html,status;
    if(ks.length===2){const wt=kp197W.value,R=P.kappa2(A[0],A[1],wt);if(!R)return setStatus('Both raters used a single category: kappa is undefined.');
     const mx=__psMax(R.M.flat()),shade=v=>'background:rgba(59,111,182,'+(.08+.6*v/mx).toFixed(2)+')',nm=wt==='lin'?'linearly weighted':wt==='quad'?'quadratically weighted':'unweighted';
     html='<div style="margin-bottom:8px"><b>Cohen\'s κ ('+nm+') = '+f(R.kappa,3)+'</b> — '+lk(R.kappa)+' agreement. 95% CI '+f(R.lo,3)+' to '+f(R.hi,3)+'; z = '+f(R.z,3)+', p = '+pf(R.p)+' (H0: κ = 0). Observed agreement '+f(R.po,3)+', expected by chance '+f(R.pe,3)+', n = '+R.N+'.</div>'
      +'<div class="small">Rows: '+esc(names[0])+' · Columns: '+esc(names[1])+'</div><table style="border-collapse:collapse;font-size:12px"><tr><th style="'+th+'"></th>'+R.C.map(c=>'<th style="'+th+'">'+esc(c)+'</th>').join('')+'<th style="'+th+'">Total</th></tr>'
      +R.M.map((r,i)=>'<tr><th style="'+th+'">'+esc(R.C[i])+'</th>'+r.map((v,j)=>'<td style="'+td+';text-align:right;'+shade(v)+(i===j?';font-weight:bold':'')+'">'+v+'</td>').join('')+'<td style="'+td+';text-align:right">'+r.reduce((s,v)=>s+v,0)+'</td></tr>').join('')
      +'<tr><th style="'+th+'">Total</th>'+R.C.map((_,j)=>'<td style="'+td+';text-align:right">'+R.M.reduce((s,r)=>s+r[j],0)+'</td>').join('')+'<td style="'+td+';text-align:right">'+R.N+'</td></tr></table>';
     status='Cohen kappa ('+nm+') = '+f(R.kappa,3)+', '+lk(R.kappa)+', p = '+pf(R.p)+'.';
    }else{const rows=A[0].map((_,i)=>A.map(c=>c[i])),R=P.kappaFleiss(rows);if(!R)return setStatus('All ratings fall in one category: kappa is undefined.');
     html='<div style="margin-bottom:8px"><b>Fleiss\' κ = '+f(R.kappa,3)+'</b> — '+lk(R.kappa)+' agreement among '+R.n+' raters on '+R.N+' subjects. z = '+f(R.z,3)+', p = '+pf(R.p)+' (H0: κ = 0). Mean observed agreement '+f(R.Pbar,3)+', expected by chance '+f(R.Pe,3)+'.</div>'
      +'<table style="border-collapse:collapse;font-size:12px"><tr>'+['Category','Share of ratings','Category κ'].map(h=>'<th style="'+th+'">'+h+'</th>').join('')+'</tr>'+R.C.map((c,j)=>'<tr><td style="'+td+'">'+esc(c)+'</td><td style="'+td+'">'+f(R.pj[j],3)+'</td><td style="'+td+'">'+f(R.kj[j],3)+'</td></tr>').join('')+'</table>';
     status='Fleiss kappa = '+f(R.kappa,3)+', '+lk(R.kappa)+', '+R.n+' raters, p = '+pf(R.p)+'.'}
    setTimeout(()=>showPrompt('Agreement results','<div style="max-height:62vh;overflow:auto">'+html+'<div class="small" style="margin-top:8px">Rule of thumb (Landis &amp; Koch): &lt;0 poor, 0–0.20 slight, 0.21–0.40 fair, 0.41–0.60 moderate, 0.61–0.80 substantial, &gt;0.80 almost perfect. Kappa depends on category prevalence, so report the table too.</div></div>',()=>{}),0);
    setStatus(status);});
 }
 P.addAfter('aCronbach','aKappa','🤝 Agreement: Cohen / Fleiss kappa…',dialog);
 const b=document.getElementById('aKappa');if(b)b.insertAdjacentHTML('beforeend',' <span class="tag">new</span>');
 P.kappa197=dialog;
 try{P.bump('v119',197,"Inter-rater agreement: Cohen's kappa (nominal, linear and quadratic weights; Fleiss-Cohen-Everitt SE, CI, z-test, shaded confusion matrix) and Fleiss' kappa with per-category kappa")}catch(e){}
}catch(e){console.error('step197',e)}})();
;
/* ===== step 198 (plan 3/20): Analytical calibration — weighted (1/x, 1/x²) or through-origin calibration line, LOD / LOQ (ICH: residual SD, intercept SE or blank SD), inverse prediction with 95% CI, lack-of-fit test, standard-addition mode, back-calculated recovery column ===== */
(function(){try{
 const P=window.PSX; if(!P) return;
 const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;');
 const td='border:1px solid #ddd;padding:3px 6px',th='border:1px solid #bbb;padding:3px 6px;background:#eef2f8;text-align:left';
 const tq=(p,df)=>P.stat.qt(p,df);
 P.calib=(x,y,o)=>{o=o||{};const n=x.length,wp=o.wp||0,orig=!!o.origin,pos=x.filter(v=>v>0),xf=pos.length?__psMin(pos):1,wf=v=>wp===0?1:1/Math.pow(Math.max(v,xf),wp);
  const w=x.map(wf),W=w.reduce((s,v)=>s+v,0),xw=w.reduce((s,v,i)=>s+v*x[i],0)/W,yw=w.reduce((s,v,i)=>s+v*y[i],0)/W;let b,a,Sxx,s2,df;
  if(orig){const sxx0=w.reduce((s,v,i)=>s+v*x[i]*x[i],0);b=w.reduce((s,v,i)=>s+v*x[i]*y[i],0)/sxx0;a=0;Sxx=sxx0;df=n-1}
  else{Sxx=w.reduce((s,v,i)=>s+v*(x[i]-xw)**2,0);const Sxy=w.reduce((s,v,i)=>s+v*(x[i]-xw)*(y[i]-yw),0);b=Sxy/Sxx;a=yw-b*xw;df=n-2}
  const res=y.map((v,i)=>v-a-b*x[i]),ssw=res.reduce((s,r,i)=>s+w[i]*r*r,0),ssu=res.reduce((s,r)=>s+r*r,0);s2=ssw/df;const s=Math.sqrt(s2),su=Math.sqrt(ssu/df);
  const sst=orig?w.reduce((s,v,i)=>s+v*y[i]*y[i],0):w.reduce((s,v,i)=>s+v*(y[i]-yw)**2,0),r2=1-ssw/sst,seb=s/Math.sqrt(Sxx),sea=orig?NaN:s*Math.sqrt(1/W+xw*xw/Sxx);
  let sig,sigName;const sb=o.sigma;if(sb&&sb.kind==='blank'&&isFinite(sb.value)){sig=sb.value;sigName='SD of blanks'}else if(sb&&sb.kind==='icpt'&&!orig){sig=sea*(o.sqrtN?Math.sqrt(n):1);sigName='SE of intercept'}else{sig=su;sigName='residual SD'}
  let lof=null;if(!orig&&wp===0){const g=new Map();x.forEach((v,i)=>{if(!g.has(v))g.set(v,[]);g.get(v).push(y[i])});const L=g.size;if(L<n&&L>2){let sspe=0;g.forEach(a2=>{const m=a2.reduce((s,v)=>s+v,0)/a2.length;a2.forEach(v=>sspe+=(v-m)**2)});const dpe=n-L,dlof=L-2,F=((ssu-sspe)/dlof)/(sspe/dpe);if(dpe>0&&sspe>0)lof={F,df1:dlof,df2:dpe,p:P.pF(Math.max(F,0),dlof,dpe)}}}
  const predict=(y0,m)=>{m=m||1;const x0=(y0-a)/b,w0=wf(Math.abs(x0)),sx=(s/Math.abs(b))*Math.sqrt(1/(m*w0)+(orig?x0*x0/Sxx:1/W+(y0-yw)**2/(b*b*Sxx))),t=tq(.975,df);return{x0,se:sx,lo:x0-t*sx,hi:x0+t*sx}};
  return{n,b,a,r2,s,su,df,seb,sea,sig,sigName,lod:3.3*sig/b,loq:10*sig/b,lof,predict,res,w,xw,yw,Sxx,W}};
 P.stdAdd=(x,y,dil)=>{const n=x.length,mx=x.reduce((s,v)=>s+v,0)/n,my=y.reduce((s,v)=>s+v,0)/n,Sxx=x.reduce((s,v)=>s+(v-mx)**2,0),Sxy=x.reduce((s,v,i)=>s+(v-mx)*(y[i]-my),0),b=Sxy/Sxx,a=my-b*mx,
  s=Math.sqrt(y.reduce((q,v,i)=>q+(v-a-b*x[i])**2,0)/(n-2)),c=a/b,sc=(s/Math.abs(b))*Math.sqrt(1/n+my*my/(b*b*Sxx)),t=tq(.975,n-2),d=dil||1;
  const r2=1-y.reduce((q,v,i)=>q+(v-a-b*x[i])**2,0)/y.reduce((q,v)=>q+(v-my)**2,0);return{n,b,a,r2,s,conc:c*d,se:sc*d,lo:(c-t*sc)*d,hi:(c+t*sc)*d,dil:d}};
 function dialog(){
  if(columns.length<2)return setStatus('Calibration needs a concentration column and a signal column.');
  showPrompt('Calibration curve, LOD / LOQ & standard addition',
   '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><label>Concentration / added amount (X)<br><select id="cb198X" style="width:100%">'+P.opts(0)+'</select></label><label>Signal (Y)<br><select id="cb198Y" style="width:100%">'+P.opts(1)+'</select></label></div>'
   +'<div style="margin-top:8px"><label>Mode <select id="cb198M"><option value="ext">External calibration</option><option value="add">Standard addition</option></select></label> '
   +'<label>Weighting <select id="cb198W"><option value="0">None (OLS)</option><option value="1">1/x</option><option value="2">1/x²</option></select></label> <label><input type="checkbox" id="cb198O"> force through origin</label></div>'
   +'<div style="margin-top:8px"><label>LOD/LOQ σ from <select id="cb198S"><option value="res">Residual SD (ICH Q2)</option><option value="icpt">SE of intercept</option><option value="blank">SD of blank column</option></select></label> <label>Blank column <select id="cb198B" style="max-width:150px">'+P.opts(0,'(none)').replace(' selected','')+'</select></label></div>'
   +'<div style="margin-top:8px"><label>Unknown signals (comma-separated) <input id="cb198U" style="width:100%" placeholder="e.g. 0.412, 0.398, 0.405"></label><div class="small">Replicate signals are averaged; the CI uses the number of replicates. For standard addition, the unknown is the X-intercept.</div></div>'
   +'<div style="margin-top:8px"><label>Dilution factor <input id="cb198D" type="number" value="1" step="any" style="width:70px"></label> <label><input type="checkbox" id="cb198A" checked> add back-calculated concentration and % recovery columns</label></div>',
   ()=>{const xi=+cb198X.value,yi=+cb198Y.value,xs=P.num(columns[xi]),ys=P.num(columns[yi]),x=[],y=[],idx=[];xs.forEach((v,i)=>{if(isFinite(v)&&isFinite(ys[i])){x.push(v);y.push(ys[i]);idx.push(i)}});
    if(x.length<4)return setStatus('Need at least 4 complete X / Y pairs.');const f=P.f,mode=cb198M.value,unk=cb198U.value.split(/[,;\s]+/).map(s=>s.trim()).filter(Boolean).map(Number).filter(isFinite),dil=+cb198D.value||1;let html,status;
    if(mode==='add'){const R=P.stdAdd(x,y,dil);if(!isFinite(R.conc))return setStatus('Slope is zero: cannot compute the standard-addition result.');
     html='<div style="margin-bottom:8px"><b>Standard addition: analyte concentration = '+f(R.conc,5)+'</b> (95% CI '+f(R.lo,5)+' to '+f(R.hi,5)+(dil!==1?', ×'+dil+' dilution applied':'')+').</div><table style="border-collapse:collapse;font-size:12px">'+[['Slope (sensitivity)',f(R.b,5)],['Intercept',f(R.a,5)],['R²',f(R.r2,5)],['Residual SD',f(R.s,5)],['n',R.n]].map(r=>'<tr><th style="'+th+'">'+r[0]+'</th><td style="'+td+'">'+r[1]+'</td></tr>').join('')+'</table><div style="position:relative;height:250px;margin-top:10px"><canvas id="cb198Cv"></canvas></div>';
     status='Standard addition: concentration '+f(R.conc,4)+' (95% CI '+f(R.lo,4)+' to '+f(R.hi,4)+').';
     const xMaxAdd=__psMax(x);
     var cfg={type:'scatter',data:{datasets:[{label:'standards',data:x.map((v,i)=>({x:v,y:y[i]})),backgroundColor:'#3b6fb6',pointRadius:4},{label:'fit (extrapolated to x-axis)',type:'line',data:[{x:-R.a/R.b,y:0},{x:xMaxAdd,y:R.a+R.b*xMaxAdd}],borderColor:'#d62828',pointRadius:0,borderWidth:2}]},options:{responsive:true,maintainAspectRatio:false,animation:false,scales:{x:{title:{display:true,text:'added amount'}},y:{title:{display:true,text:'signal'}}}}};
    }else{const sb=cb198S.value,bl=+cb198B.value;let sigma={kind:'res'};if(sb==='icpt')sigma={kind:'icpt'};if(sb==='blank'){if(bl<0)return setStatus('Pick a blank column for the blank-SD option.');const st=P.colStats(columns[bl]);if(!st)return setStatus('The blank column needs at least two numbers.');sigma={kind:'blank',value:st.sd}}
     const R=P.calib(x,y,{wp:+cb198W.value,origin:cb198O.checked,sigma});if(!isFinite(R.b)||R.b===0)return setStatus('Slope is zero: cannot calibrate.');
     const rows=[['Slope ± SE',f(R.b,5)+' ± '+f(R.seb,3)],['Intercept ± SE',cb198O.checked?'0 (forced)':f(R.a,5)+' ± '+f(R.sea,3)],['R² '+(+cb198W.value?'(weighted)':''),f(R.r2,5)],['Residual SD (weighted)',f(R.s,5)],['LOD = 3.3σ/slope  (σ = '+R.sigName+')',f(R.lod,5)],['LOQ = 10σ/slope',f(R.loq,5)],['n / df',R.n+' / '+R.df]];
     if(R.lof)rows.push(['Lack-of-fit F ('+R.lof.df1+', '+R.lof.df2+')',f(R.lof.F,3)+', p = '+f(R.lof.p,4)+(R.lof.p<.05?'  → the straight line is not adequate':'  → no evidence of curvature')]);
     const xMinC=__psMin(x), xMaxC=__psMax(x);
     let pr='';if(unk.length){const m=unk.length,y0=unk.reduce((s,v)=>s+v,0)/m,Q=R.predict(y0,m);pr='<div style="margin:8px 0"><b>Unknown: concentration = '+f(Q.x0*dil,5)+'</b> (95% CI '+f(Q.lo*dil,5)+' to '+f(Q.hi*dil,5)+') from mean signal '+f(y0,5)+' (n = '+m+')'+(Q.x0<R.lod?'. <span style="color:#b00">Below the LOD</span>':Q.x0<R.loq?'. <span style="color:#b60">Between LOD and LOQ: detected, not reliably quantified</span>':'')+(Q.x0>xMaxC||Q.x0<xMinC?'. <span style="color:#b60">Outside the calibrated range (extrapolation)</span>':'')+'.</div>'}
     html=pr+'<table style="border-collapse:collapse;font-size:12px">'+rows.map(r=>'<tr><th style="'+th+'">'+r[0]+'</th><td style="'+td+'">'+r[1]+'</td></tr>').join('')+'</table><div style="position:relative;height:250px;margin-top:10px"><canvas id="cb198Cv"></canvas></div>';
     status='Calibration: slope '+f(R.b,4)+', R² '+f(R.r2,4)+', LOD '+f(R.lod,4)+', LOQ '+f(R.loq,4)+(unk.length?', unknown '+f(R.predict(unk.reduce((s,v)=>s+v,0)/unk.length,unk.length).x0*dil,4):'')+'.';
     const lo=Math.min(0,xMinC),hi=xMaxC,pu=unk.length?R.predict(unk.reduce((s,v)=>s+v,0)/unk.length,unk.length).x0:null,xl=[Math.min(lo,pu==null?lo:pu),Math.max(hi,pu==null?hi:pu)];
     var cfg={type:'scatter',data:{datasets:[{label:'standards',data:x.map((v,i)=>({x:v,y:y[i]})),backgroundColor:'#3b6fb6',pointRadius:4},{label:'calibration line',type:'line',data:xl.map(v=>({x:v,y:R.a+R.b*v})),borderColor:'#d62828',pointRadius:0,borderWidth:2}].concat(unk.length?[{label:'unknown',data:[{x:pu,y:unk.reduce((s,v)=>s+v,0)/unk.length}],backgroundColor:'#2a9d8f',pointStyle:'triangle',pointRadius:8}]:[]).concat(R.lod>0?[{label:'LOD',type:'line',data:[{x:R.lod,y:R.a+R.b*R.lod-0},{x:R.lod,y:R.a}],borderColor:'#f4a261',borderDash:[4,3],pointRadius:0}]:[])},options:{responsive:true,maintainAspectRatio:false,animation:false,scales:{x:{title:{display:true,text:'concentration'}},y:{title:{display:true,text:'signal'}}}}};
     if(cb198A.checked){const bc=new Array(numRows).fill(NaN),rc=new Array(numRows).fill(NaN);idx.forEach((i,k)=>{const xh=(y[k]-R.a)/R.b;bc[i]=xh;rc[i]=x[k]>0?100*xh/x[k]:NaN});const nm=columns[yi].longName||columns[yi].name;P.addCol('Back-calc conc ('+nm+')',bc,'Y');P.addCol('% recovery ('+nm+')',rc,'Y')}
    }
    setTimeout(()=>{showPrompt('Calibration results','<div style="max-height:66vh;overflow:auto">'+html+'</div>',()=>{});setTimeout(()=>{const cv=document.getElementById('cb198Cv');if(cv&&window.Chart){const o=Chart.getChart(cv);if(o)o.destroy();new Chart(cv,cfg)}},60)},0);
    setStatus(status);});
 }
 P.addAfter('aKappa','aCalib','⚗ Calibration curve, LOD/LOQ…',dialog);
 const b=document.getElementById('aCalib');if(b)b.insertAdjacentHTML('beforeend',' <span class="tag">new</span>');
 P.calib198=dialog;
 try{P.bump('v120',198,"Analytical calibration: OLS/1/x/1/x² weighted or through-origin calibration, LOD/LOQ (ICH), inverse-prediction CI, lack-of-fit F-test, standard-addition mode, back-calculated recovery columns")}catch(e){}
}catch(e){console.error('step198',e)}})();
;
/* ===== step 199 (plan 4/20): Passing–Bablok regression for method comparison — shifted-median slope, median intercept, distribution-free CIs, CUSUM linearity test, identity-line check for constant / proportional bias ===== */
(function(){try{
 const P=window.PSX; if(!P) return;
 const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;');
 const med=a=>{const s=a.slice().sort((p,q)=>p-q),n=s.length;return n%2?s[(n-1)/2]:(s[n/2-1]+s[n/2])/2};
 const ksQ=h=>{if(h<=0)return 1;if(h<.3)return 1;let s=0;for(let k=1;k<=100;k++){const t=2*Math.pow(-1,k-1)*Math.exp(-2*k*k*h*h);s+=t;if(Math.abs(t)<1e-12)break}return Math.min(1,Math.max(0,s))};
 P.passingBablok=(x,y,conf)=>{const n=x.length;if(n<5||n>3000)return null;conf=conf||.95;const z=P.qnorm(1-(1-conf)/2),S=[];let K=0;
  for(let i=0;i<n-1;i++)for(let j=i+1;j<n;j++){const dx=x[j]-x[i],dy=y[j]-y[i];if(dx===0&&dy===0)continue;const s=dx===0?(dy>0?Infinity:-Infinity):dy/dx;if(s===-1)continue;if(s<-1)K++;S.push(s)}
  const N=S.length;if(N<3)return null;const A=Float64Array.from(S).sort(),g=i=>A[Math.min(N-1,Math.max(0,i-1))];let b;
  if(N%2){const M=(N-1)/2;b=g(M+K+1)}else{const M=N/2;b=.5*(g(M+K)+g(M+K+1))}
  const a=med(y.map((v,i)=>v-b*x[i])),Cg=z*Math.sqrt(n*(n-1)*(2*n+5)/18),M1=Math.round((N-Cg)/2),M2=N-M1+1,bl=g(M1+K),bh=g(M2+K);
  const al=med(y.map((v,i)=>v-bh*x[i])),ah=med(y.map((v,i)=>v-bl*x[i]));
  const e=y.map((v,i)=>(v-a-b*x[i])/Math.sqrt(1+b*b)),ord=x.map((v,i)=>[v+b*(y[i]-a),i]).sort((p,q)=>p[0]-q[0]);let L=0,Mn=0;e.forEach(v=>{if(v>1e-12)L++;else if(v<-1e-12)Mn++});
  let H=NaN,pc=NaN;if(L>0&&Mn>0){let c=0,mx=0;ord.forEach(o=>{const v=e[o[1]];if(v>1e-12)c+=Math.sqrt(Mn/L);else if(v<-1e-12)c-=Math.sqrt(L/Mn);mx=Math.max(mx,Math.abs(c))});H=mx/Math.sqrt(L+Mn);pc=ksQ(H)}
  return{n,N,K,b,a,bl,bh,al,ah,H,pc,e,conf,propBias:!(bl<=1&&bh>=1),constBias:!(al<=0&&ah>=0)}};
 function dialog(){
  if(columns.length<2)return setStatus('Method comparison needs two measurement columns.');
  showPrompt('Passing–Bablok method comparison',
   '<div class="small">Robust, distribution-free regression for comparing two measurement methods (both subject to error, no outlier sensitivity). Rows with a missing value are skipped.</div>'
   +'<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px"><label>Method 1 / reference (X)<br><select id="pb199X" style="width:100%">'+P.opts(0)+'</select></label><label>Method 2 / test (Y)<br><select id="pb199Y" style="width:100%">'+P.opts(1)+'</select></label></div>'
   +'<div style="margin-top:8px"><label>Confidence level <select id="pb199C"><option value="0.95" selected>95%</option><option value="0.99">99%</option><option value="0.9">90%</option></select></label> <label><input type="checkbox" id="pb199R"> add residual column</label></div>',
   ()=>{const a=P.num(columns[+pb199X.value]),b=P.num(columns[+pb199Y.value]),x=[],y=[],ix=[];a.forEach((v,i)=>{if(isFinite(v)&&isFinite(b[i])){x.push(v);y.push(b[i]);ix.push(i)}});
    if(x.length<5)return setStatus('Need at least 5 complete pairs.');if(x.length>3000)return setStatus('Passing–Bablok compares all pairs; limit is 3000 rows.');
    const R=P.passingBablok(x,y,+pb199C.value);if(!R)return setStatus('Passing–Bablok could not be computed (too many identical points).');const f=P.f,pc=Math.round(R.conf*100),nx=columns[+pb199X.value].longName||columns[+pb199X.value].name,ny=columns[+pb199Y.value].longName||columns[+pb199Y.value].name;
    const td='border:1px solid #ddd;padding:3px 6px',th='border:1px solid #bbb;padding:3px 6px;background:#eef2f8;text-align:left';
    const verdict='<b>Slope</b> '+(R.propBias?'differs from 1 → <span style="color:#b00">proportional bias</span>':'CI contains 1 → no proportional bias')+'. <b>Intercept</b> '+(R.constBias?'differs from 0 → <span style="color:#b00">constant bias</span>':'CI contains 0 → no constant bias')+'. '+(isFinite(R.pc)?'CUSUM linearity '+(R.pc<.05?'<span style="color:#b00">rejected</span> (p = '+f(R.pc,3)+'): relationship is not linear, so the line is unreliable.':'not rejected (p = '+f(R.pc,3)+'): linear relationship is acceptable.'):'');
    const html='<div style="margin-bottom:8px">'+verdict+'</div><table style="border-collapse:collapse;font-size:12px"><tr><th style="'+th+'"></th><th style="'+th+'">Estimate</th><th style="'+th+'">'+pc+'% CI</th></tr>'
     +'<tr><th style="'+th+'">Slope (B)</th><td style="'+td+'">'+f(R.b,5)+'</td><td style="'+td+'">'+f(R.bl,5)+' to '+f(R.bh,5)+'</td></tr><tr><th style="'+th+'">Intercept (A)</th><td style="'+td+'">'+f(R.a,5)+'</td><td style="'+td+'">'+f(R.al,5)+' to '+f(R.ah,5)+'</td></tr>'
     +'<tr><th style="'+th+'">n pairs / slopes used</th><td style="'+td+'" colspan="2">'+R.n+' / '+R.N+'</td></tr><tr><th style="'+th+'">CUSUM statistic H</th><td style="'+td+'" colspan="2">'+f(R.H,3)+' (critical 1.36 at 5%)</td></tr></table><div class="small" style="margin-top:6px">Model: '+esc(ny)+' = A + B · '+esc(nx)+'</div><div style="position:relative;height:260px;margin-top:8px"><canvas id="pb199Cv"></canvas></div>';
    const lo=Math.min(__psMin(x),__psMin(y)),hi=Math.max(__psMax(x),__psMax(y)),pad=(hi-lo)*.03;
    if(pb199R.checked){const col=new Array(numRows).fill(NaN);ix.forEach((i,k)=>col[i]=R.e[k]);P.addCol('PB residual ('+ny+' vs '+nx+')',col,'Y')}
    setTimeout(()=>{showPrompt('Passing–Bablok results','<div style="max-height:66vh;overflow:auto">'+html+'</div>',()=>{});setTimeout(()=>{const cv=document.getElementById('pb199Cv');if(!cv||!window.Chart)return;const o=Chart.getChart(cv);if(o)o.destroy();
     new Chart(cv,{type:'scatter',data:{datasets:[{label:'samples',data:x.map((v,i)=>({x:v,y:y[i]})),backgroundColor:'#3b6fb6',pointRadius:3},{label:'Passing–Bablok line',type:'line',data:[lo-pad,hi+pad].map(v=>({x:v,y:R.a+R.b*v})),borderColor:'#d62828',pointRadius:0,borderWidth:2},{label:'identity (y = x)',type:'line',data:[lo-pad,hi+pad].map(v=>({x:v,y:v})),borderColor:'#888',borderDash:[6,4],pointRadius:0,borderWidth:1.5}]},options:{responsive:true,maintainAspectRatio:false,animation:false,scales:{x:{title:{display:true,text:nx}},y:{title:{display:true,text:ny}}}}})},60)},0);
    setStatus('Passing–Bablok: slope '+f(R.b,4)+' ('+f(R.bl,3)+' to '+f(R.bh,3)+'), intercept '+f(R.a,4)+' ('+f(R.al,3)+' to '+f(R.ah,3)+')'+(R.propBias||R.constBias?' — bias detected.':' — methods agree.'));});
 }
 P.addAfter('aDeming','aPB','⇄ Passing–Bablok Regression…',dialog);
 const b=document.getElementById('aPB');if(b)b.insertAdjacentHTML('beforeend',' <span class="tag">new</span>');
 P.pb199=dialog;
 try{P.bump('v121',199,'Passing-Bablok method comparison: shifted-median slope, median intercept, distribution-free CIs, CUSUM linearity test, bias verdict versus identity line, residual column')}catch(e){}
}catch(e){console.error('step199',e)}})();
;
/* ===== step 200 (plan 5/20): Permutation tests — two independent groups (mean / median / Welch t), paired sign-flip, Pearson / Spearman correlation; exact enumeration when feasible, seeded Monte-Carlo otherwise; two- and one-sided p, null-distribution histogram ===== */
(function(){try{
 const P=window.PSX; if(!P) return;
 const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;');
 function rng(seed){let a=seed>>>0;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
 const mean=a=>a.reduce((s,v)=>s+v,0)/a.length,vr=a=>{const m=mean(a);return a.reduce((s,v)=>s+(v-m)**2,0)/(a.length-1)};
 const med=a=>{const s=a.slice().sort((p,q)=>p-q),n=s.length;return n%2?s[(n-1)/2]:(s[n/2-1]+s[n/2])/2};
 const binom=(n,k)=>{let r=1;for(let i=1;i<=k;i++){r=r*(n-k+i)/i;if(r>1e12)return Infinity}return Math.round(r)};
 const S2={mean:(a,b)=>mean(a)-mean(b),median:(a,b)=>med(a)-med(b),welch:(a,b)=>(mean(a)-mean(b))/Math.sqrt(vr(a)/a.length+vr(b)/b.length)};
 const S1={mean:d=>mean(d),median:d=>med(d),t:d=>{const s=Math.sqrt(vr(d));return s>0?mean(d)/(s/Math.sqrt(d.length)):(mean(d)===0?0:Infinity*Math.sign(mean(d)))}};
 const near=(v,o)=>Math.abs(v)>=Math.abs(o)-1e-9*Math.max(1,Math.abs(o));
 function finish(obs,T,exact,B){let ge=0,le=0,gt2=0;for(let i=0;i<T.length;i++){const t=T[i];if(t>=obs-1e-9*Math.max(1,Math.abs(obs)))ge++;if(t<=obs+1e-9*Math.max(1,Math.abs(obs)))le++;if(near(t,obs))gt2++}
  const n=T.length,adj=exact?0:1,den=n+adj;return{obs,T,exact,B:n,pTwo:(gt2+adj)/den,pGreater:(ge+adj)/den,pLess:(le+adj)/den}}
 P.permTwo=(a,b,kind,B,seed)=>{const f=S2[kind],n1=a.length,N=n1+b.length,pool=a.concat(b),obs=f(a,b),T=[];
  if(N<=22&&binom(N,n1)<=300000){let m=(1<<n1)-1;const lim=1<<N;while(m<lim){const A=[],Bv=[];for(let i=0;i<N;i++)(m>>i&1?A:Bv).push(pool[i]);T.push(f(A,Bv));const c=m&-m,r=m+c;m=(((r^m)>>>2)/c)|r}return finish(obs,T,true)}
  const r=rng(seed||1),w=pool.slice();for(let k=0;k<B;k++){for(let i=N-1;i>0;i--){const j=Math.floor(r()*(i+1));const t=w[i];w[i]=w[j];w[j]=t}T.push(f(w.slice(0,n1),w.slice(n1)))}return finish(obs,T,false)};
 P.permPaired=(d,kind,B,seed)=>{const f=S1[kind],n=d.length,obs=f(d),T=[];
  if(n<=18){const lim=1<<n;for(let m=0;m<lim;m++)T.push(f(d.map((v,i)=>m>>i&1?-v:v)));return finish(obs,T,true)}
  const r=rng(seed||1);for(let k=0;k<B;k++)T.push(f(d.map(v=>r()<.5?-v:v)));return finish(obs,T,false)};
 P.permCorr=(x,y,kind,B,seed)=>{const rk=kind==='spearman',X=rk?P.ranks(x).r:x,Y=rk?P.ranks(y).r:y,n=X.length,mx=mean(X),my=mean(Y),xc=X.map(v=>v-mx),Sxx=xc.reduce((s,v)=>s+v*v,0),Syy=Y.reduce((s,v)=>s+(v-my)**2,0),den=Math.sqrt(Sxx*Syy);if(!(den>0))return null;
  const stat=p=>{let s=0;for(let i=0;i<n;i++)s+=xc[i]*p[i];return s/den},obs=stat(Y),T=[];
  if(n<=8){const a=Y.slice(),perm=(k)=>{if(k===n){T.push(stat(a));return}for(let i=k;i<n;i++){[a[k],a[i]]=[a[i],a[k]];perm(k+1);[a[k],a[i]]=[a[i],a[k]]}};perm(0);return finish(obs,T,true)}
  const r=rng(seed||1),w=Y.slice();for(let k=0;k<B;k++){for(let i=n-1;i>0;i--){const j=Math.floor(r()*(i+1));const t=w[i];w[i]=w[j];w[j]=t}T.push(stat(w))}return finish(obs,T,false)};
 function opts(type){return type==='two'?'<option value="mean">Difference in means</option><option value="median">Difference in medians</option><option value="welch">Welch t statistic</option>':type==='pair'?'<option value="mean">Mean difference</option><option value="median">Median difference</option><option value="t">Paired t statistic</option>':'<option value="pearson">Pearson r</option><option value="spearman">Spearman ρ (rank)</option>'}
 P.pm200ui=()=>{const t=document.getElementById('pm200T').value,s=document.getElementById('pm200S');s.innerHTML=opts(t);document.getElementById('pm200Yl').textContent=t==='two'?'Group 2':t==='pair'?'Second measurement':'Y variable'};
 function dialog(){
  if(columns.length<2)return setStatus('Permutation tests need two columns.');
  showPrompt('Permutation tests',
   '<div class="small">Assumption-light tests: the p-value comes from re-labelling the data, not from a distribution table. Small samples are enumerated exactly.</div>'
   +'<div style="margin-top:8px"><label>Test <select id="pm200T" onchange="PSX.pm200ui()"><option value="two">Two independent groups</option><option value="pair">Paired samples (sign-flip)</option><option value="corr">Correlation</option></select></label> <label>Statistic <select id="pm200S">'+opts('two')+'</select></label></div>'
   +'<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px"><label><span id="pm200Xl">Group 1 / first column</span><br><select id="pm200X" style="width:100%">'+P.opts(0)+'</select></label><label><span id="pm200Yl">Group 2</span><br><select id="pm200Y" style="width:100%">'+P.opts(1)+'</select></label></div>'
   +'<div style="margin-top:8px"><label>Permutations (if not exact) <input id="pm200B" type="number" value="20000" min="1000" max="200000" step="1000" style="width:90px"></label> <label>Seed <input id="pm200Sd" type="number" value="1" style="width:60px"></label></div>',
   ()=>{const type=pm200T.value,kind=pm200S.value,B=Math.min(200000,Math.max(1000,+pm200B.value||20000)),seed=+pm200Sd.value||1,A=P.num(columns[+pm200X.value]),Bc=P.num(columns[+pm200Y.value]),f=P.f;let R,x=[],y=[],lab,par;
    if(type==='two'){x=A.filter(isFinite);y=Bc.filter(isFinite);if(x.length<3||y.length<3)return setStatus('Each group needs at least 3 values.');R=P.permTwo(x,y,kind,B,seed);lab={mean:'difference in means',median:'difference in medians',welch:'Welch t'}[kind];
     const m1=mean(x),m2=mean(y),v1=vr(x)/x.length,v2=vr(y)/y.length,t=(m1-m2)/Math.sqrt(v1+v2),df=(v1+v2)**2/(v1*v1/(x.length-1)+v2*v2/(y.length-1));par='Welch t-test p = '+f(P.pT(t,df),4)}
    else if(type==='pair'){const d=[];A.forEach((v,i)=>{if(isFinite(v)&&isFinite(Bc[i]))d.push(v-Bc[i])});if(d.length<4)return setStatus('Need at least 4 complete pairs.');R=P.permPaired(d,kind,B,seed);lab={mean:'mean difference',median:'median difference',t:'paired t'}[kind];
     const t=mean(d)/Math.sqrt(vr(d)/d.length);par='paired t-test p = '+f(P.pT(t,d.length-1),4)}
    else{A.forEach((v,i)=>{if(isFinite(v)&&isFinite(Bc[i])){x.push(v);y.push(Bc[i])}});if(x.length<4)return setStatus('Need at least 4 complete pairs.');R=P.permCorr(x,y,kind,B,seed);if(!R)return setStatus('A column is constant: correlation is undefined.');lab=kind==='spearman'?'Spearman ρ':'Pearson r';
     const r=R.obs,t=r*Math.sqrt((x.length-2)/Math.max(1e-12,1-r*r));par='classical t-test on r: p = '+f(P.pT(t,x.length-2),4)}
    const td='border:1px solid #ddd;padding:3px 6px',th='border:1px solid #bbb;padding:3px 6px;background:#eef2f8;text-align:left',pf=p=>f(p,4);
    const se=Math.sqrt(R.pTwo*(1-R.pTwo)/R.B);
    const html='<div style="margin-bottom:8px"><b>'+lab+' = '+f(R.obs,4)+'</b>; permutation p (two-sided) = <b>'+pf(R.pTwo)+'</b>'+(R.pTwo<.05?' → significant at 5%':' → not significant at 5%')+'.</div><table style="border-collapse:collapse;font-size:12px">'
     +[['Two-sided p',pf(R.pTwo)],['One-sided p (greater)',pf(R.pGreater)],['One-sided p (less)',pf(R.pLess)],['Permutations',(R.exact?'all '+R.B+' (exact test)':R.B+' random (Monte-Carlo, SE of p ≈ '+f(se,4)+'; p computed as (hits+1)/(B+1))')],['For comparison',par]].map(r=>'<tr><th style="'+th+'">'+r[0]+'</th><td style="'+td+'">'+r[1]+'</td></tr>').join('')+'</table><div style="position:relative;height:240px;margin-top:10px"><canvas id="pm200Cv"></canvas></div>';
    const mn=__psMin(R.T),mx=__psMax(R.T),nb=Math.min(41,Math.max(11,Math.round(Math.sqrt(R.T.length)))),bw=(mx-mn)/nb||1,cnt=new Array(nb).fill(0);R.T.forEach(t=>cnt[Math.min(nb-1,Math.floor((t-mn)/bw))]++);const ctr=cnt.map((_,i)=>mn+(i+.5)*bw);
    setTimeout(()=>{showPrompt('Permutation test results','<div style="max-height:66vh;overflow:auto">'+html+'</div>',()=>{});setTimeout(()=>{const cv=document.getElementById('pm200Cv');if(!cv||!window.Chart)return;const o=Chart.getChart(cv);if(o)o.destroy();
     new Chart(cv,{type:'bar',data:{labels:ctr.map(v=>f(v,3)),datasets:[{label:'null distribution',data:cnt,backgroundColor:ctr.map(v=>near(v,R.obs)?'#d62828':'#9db8d9'),categoryPercentage:1,barPercentage:1}]},options:{responsive:true,maintainAspectRatio:false,animation:false,plugins:{legend:{display:false},title:{display:true,text:'Permutation distribution of '+lab+' (red = at least as extreme as observed '+f(R.obs,3)+')'}},scales:{x:{ticks:{maxTicksLimit:9}},y:{title:{display:true,text:'permutations'}}}}})},60)},0);
    setStatus('Permutation test ('+lab+'): observed '+f(R.obs,4)+', p = '+pf(R.pTwo)+(R.exact?' (exact)':' ('+R.B+' permutations)')+'.');});
 }
 P.addAfter('aTtest','aPerm','🔀 Permutation Tests (exact / Monte-Carlo)…',dialog);
 const b=document.getElementById('aPerm');if(b)b.insertAdjacentHTML('beforeend',' <span class="tag">new</span>');
 P.perm200=dialog;
 try{P.bump('v122',200,'Permutation tests: two-group (mean / median / Welch t), paired sign-flip, Pearson / Spearman correlation; exact enumeration for small samples, seeded Monte-Carlo otherwise, one- and two-sided p, null-distribution histogram')}catch(e){}
}catch(e){console.error('step200',e)}})();
;
/* ===== step 201 (plan 6/20): Exponential smoothing forecasts — SES, Holt (optionally damped), Holt-Winters additive / multiplicative seasonality; Nelder-Mead parameter fit, automatic model choice by AICc, auto season detection, bootstrap 80/95% prediction bands, hold-out accuracy test ===== */
(function(){try{
 const P=window.PSX; if(!P) return;
 const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;');
 function rng(seed){let a=seed>>>0;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
 const mean=a=>a.reduce((s,v)=>s+v,0)/a.length,sig=u=>1/(1+Math.exp(-u));
 function init(y,m,sp){const n=y.length;let l,b=0,s=null;
  if(sp.se){const m1=mean(y.slice(0,m));l=m1;if(sp.tr)b=(mean(y.slice(m,2*m))-m1)/m;s=y.slice(0,m).map(v=>sp.se===2?v/(m1||1):v-m1);const ms=mean(s);s=s.map(v=>sp.se===2?v/(ms||1):v-ms)}
  else{l=y[0];if(sp.tr){const k=Math.min(n-1,4);b=(y[k]-y[0])/k}}return{l,b,s}}
 function run(y,m,sp,pr,ini,keep){let l=ini.l,b=ini.b,s=ini.s?ini.s.slice():null;const phi=sp.dm?pr.phi:1,fit=[],res=[];let sse=0;
  for(let t=0;t<y.length;t++){const st=sp.se?s[t%m]:0,base=sp.tr?l+phi*b:l,f=sp.se===2?base*st:sp.se===1?base+st:base,e=y[t]-f;fit.push(f);res.push(e);sse+=e*e;
   const ln=sp.se===2?pr.a*(y[t]/st)+(1-pr.a)*base:sp.se===1?pr.a*(y[t]-st)+(1-pr.a)*base:pr.a*y[t]+(1-pr.a)*base;
   const bn=sp.tr?pr.b*(ln-l)+(1-pr.b)*phi*b:0;if(sp.se)s[t%m]=sp.se===2?pr.g*(y[t]/base)+(1-pr.g)*st:pr.g*(y[t]-base)+(1-pr.g)*st;l=ln;b=bn}
  return{fit,res,sse,l,b,s}}
 function unpack(u,sp){let k=0;const pr={a:.0001+.9998*sig(u[k++])};if(sp.tr)pr.b=.0001+.9998*sig(u[k++]);if(sp.se)pr.g=.0001+.9998*sig(u[k++]);if(sp.dm)pr.phi=.8+.18*sig(u[k++]);return pr}
 P.hwFit=(y,sp,m)=>{const n=y.length;if(sp.se&&(m<2||n<2*m+2))return null;if(sp.se===2&&y.some(v=>v<=0))return null;const ini=init(y,m,sp),np=1+(sp.tr?1:0)+(sp.se?1:0)+(sp.dm?1:0);let best=null;
  [[-.8,-2,-2,1],[1.2,-.5,0,0],[0,0,-1,-1]].forEach(st=>{const x0=st.slice(0,np),r=P.nm(u=>{const p=unpack(u,sp),R=run(y,m,sp,p,ini);return isFinite(R.sse)?R.sse:1e300},x0,x0.map(()=>.7),2500);if(!best||r.f<best.f)best=r});
  {const r2=P.nm(u=>{const p=unpack(u,sp),R=run(y,m,sp,p,ini);return isFinite(R.sse)?R.sse:1e300},best.x,best.x.map(()=>.15),3000);if(r2.f<best.f)best=r2}
  const pr=unpack(best.x,sp),R=run(y,m,sp,pr,ini),k=np+1+(sp.tr?1:0)+(sp.se?m-1:0)+1,aic=n*Math.log(Math.max(R.sse,1e-300)/n)+2*k,aicc=aic+(n-k-1>0?2*k*(k+1)/(n-k-1):1e9);
  return{sp,m,pr,ini,y,R,n,k,aic,aicc,sse:R.sse,rmse:Math.sqrt(R.sse/n),mae:mean(R.res.map(Math.abs)),mape:y.every(v=>v!==0)?100*mean(R.res.map((e,i)=>Math.abs(e/y[i]))):NaN}};
 P.hwForecast=(M,h,B,seed)=>{const {sp,m,pr,R,n}=M,phi=sp.dm?pr.phi:1,pt=[];for(let i=1;i<=h;i++){let ts=0;if(sp.tr){if(sp.dm){let p=1;for(let j=1;j<=i;j++){p*=phi;ts+=p}}else ts=i}const base=R.l+ts*R.b,st=sp.se?R.s[(n+i-1)%m]:0;pt.push(sp.se===2?base*st:sp.se===1?base+st:base)}
  const r=rng(seed||1),rel=R.res.map((e,i)=>M.y[i]!==0&&R.fit[i]!==0?e/R.fit[i]:0),paths=Array.from({length:h},()=>[]);
  for(let q=0;q<B;q++){let l=R.l,b=R.b,s=R.s?R.s.slice():null;for(let i=0;i<h;i++){const k=Math.floor(r()*n),st=sp.se?s[(n+i)%m]:0,base=sp.tr?l+phi*b:l,f=sp.se===2?base*st:sp.se===1?base+st:base,yv=sp.se===2?f*(1+rel[k]):f+R.res[k];paths[i].push(yv);
    const ln=sp.se===2?pr.a*(yv/st)+(1-pr.a)*base:sp.se===1?pr.a*(yv-st)+(1-pr.a)*base:pr.a*yv+(1-pr.a)*base,bn=sp.tr?pr.b*(ln-l)+(1-pr.b)*phi*b:0;if(sp.se)s[(n+i)%m]=sp.se===2?pr.g*(yv/base)+(1-pr.g)*st:pr.g*(yv-base)+(1-pr.g)*st;l=ln;b=bn}}
  const qn=(a,p)=>{const s=a.slice().sort((x,y)=>x-y);return s[Math.min(s.length-1,Math.max(0,Math.round(p*(s.length-1))))]};
  // centre the simulated bands on the analytic point forecast
  const cen=paths.map((a,i)=>pt[i]-qn(a,.5));return{pt,lo95:paths.map((a,i)=>qn(a,.025)+cen[i]),hi95:paths.map((a,i)=>qn(a,.975)+cen[i]),lo80:paths.map((a,i)=>qn(a,.1)+cen[i]),hi80:paths.map((a,i)=>qn(a,.9)+cen[i])}};
 const nameOf=(sp,m)=>(sp.se?'Holt-Winters ('+(sp.se===2?'multiplicative':'additive')+' season m='+m+')':sp.tr?'Holt linear trend':'Simple exponential smoothing')+(sp.tr&&sp.dm?', damped':sp.tr&&sp.se?' + trend':'');
 P.hwAuto=(y,m)=>{const C=[{tr:0,dm:0,se:0},{tr:1,dm:0,se:0},{tr:1,dm:1,se:0}];if(m>=2){[1,2].forEach(se=>[[0,0],[1,0],[1,1]].forEach(t=>C.push({tr:t[0],dm:t[1],se})))}
  const out=C.map(sp=>{try{return P.hwFit(y,sp,m)}catch(e){return null}}).filter(Boolean).sort((a,b)=>a.aicc-b.aicc);return out};
 function detectM(y){const n=y.length;if(n<12)return 0;const tm=(n-1)/2,ym=mean(y);let sxy=0,sxx=0;for(let i=0;i<n;i++){sxy+=(i-tm)*(y[i]-ym);sxx+=(i-tm)**2}const bt=sxy/sxx,e=y.map((v,i)=>v-ym-bt*(i-tm)),c0=e.reduce((s,v)=>s+v*v,0);if(!(c0>0))return 0;
  const mx=Math.min(Math.floor(n/2)-1,60),r=[0,0];for(let L=2;L<=mx+1;L++){let s=0;for(let i=L;i<n;i++)s+=e[i]*e[i-L];r[L]=s/c0*(n/(n-L))}
  const pk=[];for(let L=2;L<=mx;L++)if(r[L]>.3&&r[L]>=(r[L-1]||0)&&r[L]>=r[L+1])pk.push(L);if(!pk.length)return 0;const best=Math.max(...pk.map(L=>r[L]));return pk.find(L=>r[L]>=.85*best)||0}
 P.hwDetect=detectM;
 function dialog(){
  if(!columns.length)return setStatus('Forecasting needs a numeric time-series column.');
  showPrompt('Exponential smoothing & forecast (Holt-Winters)',
   '<div class="small">For equally spaced time series. "Auto" fits SES, Holt, damped Holt and (with a season) additive / multiplicative Holt-Winters, then keeps the lowest AICc.</div>'
   +'<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px"><label>Series (Y)<br><select id="hw201Y" style="width:100%">'+P.opts(Math.min(1,columns.length-1))+'</select></label><label>Time (X, optional)<br><select id="hw201X" style="width:100%">'+P.opts(0,'(use 1, 2, 3 …)').replace(' selected','')+'</select></label></div>'
   +'<div style="margin-top:8px"><label>Model <select id="hw201M"><option value="auto">Auto (best AICc)</option><option value="ses">Simple exponential smoothing</option><option value="holt">Holt linear trend</option><option value="damp">Damped trend</option><option value="hwa">Holt-Winters additive</option><option value="hwm">Holt-Winters multiplicative</option></select></label> '
   +'<label>Season length <input id="hw201S" type="number" min="0" value="0" style="width:60px"></label> <label><input type="checkbox" id="hw201D" checked> auto-detect</label></div>'
   +'<div style="margin-top:8px"><label>Forecast steps <input id="hw201H" type="number" min="1" max="500" value="12" style="width:60px"></label> <label>Hold out last <input id="hw201O" type="number" min="0" value="0" style="width:55px"> points to test accuracy</label></div>'
   +'<div style="margin-top:8px"><label><input type="checkbox" id="hw201F"> add fitted column</label> <label><input type="checkbox" id="hw201C"> add forecast column (extends the sheet)</label></div>',
   ()=>{const yi=+hw201Y.value,xi=+hw201X.value,raw=P.num(columns[yi]),xs=xi>=0?P.num(columns[xi]):null,idx=[],y=[];let T=[];raw.forEach((v,i)=>{if(isFinite(v)&&(!xs||isFinite(xs[i]))){idx.push(i);y.push(v);T.push(xs?xs[i]:y.length)}});
    const f=P.f,h=Math.min(500,Math.max(1,+hw201H.value||12)),ho=Math.max(0,+hw201O.value||0);if(y.length<8)return setStatus('Need at least 8 observations.');if(ho>0&&y.length-ho<8)return setStatus('Hold-out leaves too few points to fit.');
    let m=Math.max(0,Math.round(+hw201S.value||0));const auto=hw201D.checked;if(auto&&!m)m=detectM(y)||0;const mode=hw201M.value,train=ho?y.slice(0,y.length-ho):y;let cands,M;
    if(mode==='auto'){cands=P.hwAuto(train,m);M=cands[0]}else{const sp=mode==='ses'?{tr:0,dm:0,se:0}:mode==='holt'?{tr:1,dm:0,se:0}:mode==='damp'?{tr:1,dm:1,se:0}:{tr:1,dm:+(document.getElementById('hw201D')&&false),se:mode==='hwa'?1:2};M=P.hwFit(train,sp,m);if(!M)return setStatus('That model needs a season length m ≥ 2, at least 2m+2 points'+(mode==='hwm'?' and strictly positive data':'')+'.');cands=[M]}
    if(!M)return setStatus('No model could be fitted.');
    const hh=ho||h,F=P.hwForecast(M,hh,1000,7);let acc='';if(ho){const act=y.slice(y.length-ho),err=act.map((v,i)=>v-F.pt[i]);acc='<div style="margin:6px 0"><b>Hold-out accuracy ('+ho+' points):</b> RMSE '+f(Math.sqrt(mean(err.map(e=>e*e))),4)+', MAE '+f(mean(err.map(Math.abs)),4)+(act.every(v=>v!==0)?', MAPE '+f(100*mean(err.map((e,i)=>Math.abs(e/act[i]))),3)+'%':'')+'. 95% band covered '+act.filter((v,i)=>v>=F.lo95[i]&&v<=F.hi95[i]).length+' of '+ho+' actual values.</div>'}
    const step=(()=>{const d=T.slice(1).map((v,i)=>v-T[i]).sort((a,b)=>a-b);return d[Math.floor(d.length/2)]||1})(),tl=T[train.length-1],Tf=Array.from({length:hh},(_,i)=>tl+step*(i+1)),td='border:1px solid #ddd;padding:3px 6px',th='border:1px solid #bbb;padding:3px 6px;background:#eef2f8;text-align:left';
    const pr=M.pr,ptxt=['α (level) = '+f(pr.a,4)].concat(M.sp.tr?['β (trend) = '+f(pr.b,4)]:[]).concat(M.sp.se?['γ (season) = '+f(pr.g,4)]:[]).concat(M.sp.dm?['φ (damping) = '+f(pr.phi,3)]:[]).join(', ');
    const cmp=cands.length>1?'<table style="border-collapse:collapse;font-size:12px;margin:6px 0"><tr>'+['Model','RMSE','AICc'].map(x=>'<th style="'+th+'">'+x+'</th>').join('')+'</tr>'+cands.map((c,i)=>'<tr'+(i===0?' style="font-weight:bold;background:#eaf5ea"':'')+'><td style="'+td+'">'+nameOf(c.sp,c.m)+'</td><td style="'+td+'">'+f(c.rmse,4)+'</td><td style="'+td+'">'+f(c.aicc,2)+'</td></tr>').join('')+'</table>':'';
    const rows=F.pt.slice(0,40).map((v,i)=>'<tr><td style="'+td+'">'+f(Tf[i],5)+'</td><td style="'+td+'"><b>'+f(v,4)+'</b></td><td style="'+td+'">'+f(F.lo80[i],4)+' to '+f(F.hi80[i],4)+'</td><td style="'+td+'">'+f(F.lo95[i],4)+' to '+f(F.hi95[i],4)+'</td></tr>').join('');
    const html='<div style="margin-bottom:6px"><b>'+nameOf(M.sp,M.m)+'</b>'+(mode==='auto'?' (chosen by AICc)':'')+'<br>'+ptxt+'. In-sample RMSE '+f(M.rmse,4)+', MAE '+f(M.mae,4)+(isFinite(M.mape)?', MAPE '+f(M.mape,3)+'%':'')+', n = '+M.n+'.</div>'+acc+cmp
     +'<div style="position:relative;height:260px"><canvas id="hw201Cv"></canvas></div><div style="margin-top:8px;max-height:200px;overflow:auto"><table style="border-collapse:collapse;font-size:12px"><tr>'+['Time','Forecast','80% band','95% band'].map(x=>'<th style="'+th+'">'+x+'</th>').join('')+'</tr>'+rows+'</table>'+(hh>40?'<div class="small">First 40 of '+hh+' steps shown.</div>':'')+'</div>';
    if(hw201F.checked){const col=new Array(numRows).fill(NaN);idx.slice(0,train.length).forEach((i,k)=>col[i]=M.R.fit[k]);P.addCol('Fitted ('+(columns[yi].longName||columns[yi].name)+')',col,'Y')}
    if(hw201C.checked){const col=new Array(numRows).fill(NaN),last=idx[train.length-1];for(let i=0;i<hh;i++)col[last+1+i]=F.pt[i];P.addCol('Forecast ('+(columns[yi].longName||columns[yi].name)+')',col,'Y')}
    setTimeout(()=>{showPrompt('Forecast results','<div style="max-height:68vh;overflow:auto">'+html+'</div>',()=>{});setTimeout(()=>{const cv=document.getElementById('hw201Cv');if(!cv||!window.Chart)return;const o=Chart.getChart(cv);if(o)o.destroy();const pt=(a,t)=>a.map((v,i)=>({x:t[i],y:+v.toFixed(6)}));
     const ds=[{label:'observed',data:pt(y,T),borderColor:'#3b6fb6',backgroundColor:'#3b6fb6',pointRadius:2,borderWidth:1.5,order:3},{label:'fitted',data:pt(M.R.fit,T.slice(0,train.length)),borderColor:'#2a9d8f',pointRadius:0,borderWidth:1.2,order:4},
      {label:'95% lower',data:pt(F.lo95,Tf),borderColor:'rgba(214,40,40,0)',pointRadius:0,order:6},{label:'95% band',data:pt(F.hi95,Tf),borderColor:'rgba(214,40,40,0)',backgroundColor:'rgba(214,40,40,.15)',fill:'-1',pointRadius:0,order:6},{label:'forecast',data:pt(F.pt,Tf),borderColor:'#d62828',borderDash:[6,4],pointRadius:0,borderWidth:2,order:1}];
     new Chart(cv,{type:'line',data:{datasets:ds},options:{responsive:true,maintainAspectRatio:false,animation:false,parsing:false,scales:{x:{type:'linear',title:{display:true,text:xi>=0?(columns[xi].longName||columns[xi].name):'observation'}},y:{title:{display:true,text:columns[yi].longName||columns[yi].name}}},plugins:{legend:{labels:{filter:l=>!/lower/.test(l.text)}}}}})},60)},0);
    setStatus(nameOf(M.sp,M.m)+': RMSE '+f(M.rmse,4)+(ho?', hold-out checked.':'; forecast next '+hh+' steps: '+f(F.pt[0],4)+' … '+f(F.pt[hh-1],4)+'.'));});
 }
 P.addAfter('aSmoothPro','aHW','🔮 Forecast: Holt-Winters / ETS…',dialog);
 const b=document.getElementById('aHW');if(b)b.insertAdjacentHTML('beforeend',' <span class="tag">new</span>');
 P.hw201=dialog;
 try{P.bump('v123',201,'Forecasting: SES, Holt, damped Holt, Holt-Winters additive/multiplicative; Nelder-Mead fit, AICc auto-selection, season auto-detect, bootstrap 80/95% bands, hold-out accuracy test, fitted/forecast columns')}catch(e){}
}catch(e){console.error('step201',e)}})();
;
/* ===== step 202 (plan 7/20): ARIMA(p,d,q) — conditional-sum-of-squares fit with stationarity / invertibility enforced (PACF transform), optional seasonal differencing, KPSS auto-d, AICc grid for p and q, parameter SEs, psi-weight prediction intervals, Ljung-Box residual check with residual ACF ===== */
(function(){try{
 const P=window.PSX; if(!P) return;
 const mean=a=>a.reduce((s,v)=>s+v,0)/a.length;
 function pacf2ar(r){const p=r.length,ph=new Array(p).fill(0);for(let k=0;k<p;k++){const prev=ph.slice(0,k);ph[k]=r[k];for(let j=0;j<k;j++)ph[j]=prev[j]-r[k]*prev[k-1-j]}return ph}
 function dpoly(d,Dm,m){let c=[1];const mul=(a,b)=>{const o=new Array(a.length+b.length-1).fill(0);a.forEach((x,i)=>b.forEach((y,j)=>o[i+j]+=x*y));return o};for(let i=0;i<d;i++)c=mul(c,[1,-1]);if(Dm){const s=new Array(m+1).fill(0);s[0]=1;s[m]=-1;c=mul(c,s)}return c}
 function diff(y,c){const L=c.length-1,z=[];for(let t=L;t<y.length;t++){let s=0;for(let k=0;k<=L;k++)s+=c[k]*y[t-k];z.push(s)}return z}
 function css(z,p,q,phi,th,mu){const N=z.length;let s=0;const e=new Array(N).fill(0);for(let t=p;t<N;t++){let v=z[t]-mu;for(let i=0;i<p;i++)v-=phi[i]*(z[t-1-i]-mu);for(let j=0;j<q;j++)if(t-1-j>=0)v-=th[j]*e[t-1-j];e[t]=v;s+=v*v}return{s,e}}
 function kpss(y){const n=y.length,m=mean(y),e=y.map(v=>v-m),l=Math.floor(4*Math.pow(n/100,.25));let S=0,ss=0;e.forEach(v=>{S+=v;ss+=S*S});let s2=e.reduce((a,v)=>a+v*v,0)/n;for(let k=1;k<=l;k++){let g=0;for(let t=k;t<n;t++)g+=e[t]*e[t-k];s2+=2*(1-k/(l+1))*g/n}return ss/(n*n*s2)}
 P.kpss202=kpss;
 P.arimaFit=(y,p,d,q,o)=>{o=o||{};const Dm=o.D?1:0,m=o.m||0,c=dpoly(d,Dm,m),z=diff(y,c),N=z.length,useC=o.constant!==false&&(d+Dm)<=1;if(N<p+q+8)return null;
  const mz=mean(z),sd=Math.sqrt(z.reduce((s,v)=>s+(v-mz)**2,0)/N)||1,np=p+q+(useC?1:0);
  const unpack=u=>{const phi=pacf2ar(u.slice(0,p).map(Math.tanh)),th=pacf2ar(u.slice(p,p+q).map(Math.tanh)).map(v=>-v),mu=useC?mz+u[p+q]*sd*.1:0;return{phi,th,mu}};
  let best={x:new Array(np).fill(0),f:Infinity};if(np>0){[0,.4].forEach(a=>{const x0=new Array(np).fill(0).map((_,i)=>i<p+q?(i<p?a:-a*.5):0),r=P.nm(u=>{const k=unpack(u),R=css(z,p,q,k.phi,k.th,k.mu);return isFinite(R.s)?R.s:1e300},x0,x0.map(()=>.3),3000);if(r.f<best.f)best=r});
   const r2=P.nm(u=>{const k=unpack(u),R=css(z,p,q,k.phi,k.th,k.mu);return isFinite(R.s)?R.s:1e300},best.x,best.x.map(()=>.05),3000);if(r2.f<best.f)best=r2}
  const k=np>0?unpack(best.x):{phi:[],th:[],mu:0},R=css(z,p,q,k.phi,k.th,k.mu),neff=N-p,s2=R.s/neff,kp=p+q+(useC?1:0)+1,aic=neff*(Math.log(2*Math.PI*s2)+1)+2*kp,aicc=aic+(neff-kp-1>0?2*kp*(kp+1)/(neff-kp-1):1e9),bic=neff*(Math.log(2*Math.PI*s2)+1)+kp*Math.log(neff);
  // standard errors: Hessian of CSS in the natural parameter space
  const th0=[...k.phi,...k.th,...(useC?[k.mu]:[])],ev=v=>{const ph=v.slice(0,p),tt=v.slice(p,p+q),mu=useC?v[p+q]:0;return css(z,p,q,ph,tt,mu).s};let se=new Array(th0.length).fill(NaN);
  if(th0.length){const H=th0.map(()=>new Array(th0.length).fill(0)),h=th0.map(v=>1e-4*Math.max(1,Math.abs(v))),f0=ev(th0);for(let i=0;i<th0.length;i++)for(let j=i;j<th0.length;j++){const pp=(a,b)=>{const v=th0.slice();v[i]+=a*h[i];v[j]+=b*h[j];return ev(v)};H[i][j]=H[j][i]=i===j?(pp(1,0)-2*f0+pp(-1,0))/(h[i]*h[i]):(pp(1,1)-pp(1,-1)-pp(-1,1)+pp(-1,-1))/(4*h[i]*h[j])}
   const I=P.inv(H.map(r=>r.map(v=>v/(2*s2))));if(I)se=I.map((r,i)=>Math.sqrt(Math.max(0,r[i])))}
  // fitted one-step values on the original scale: y_hat_t = y_t - (c * y)_t + e-part => y_t - e_t
  const L=c.length-1,fit=new Array(y.length).fill(NaN);for(let t=L;t<y.length;t++){const e=t-L>=p?R.e[t-L]:NaN;fit[t]=y[t]-e}
  return{p,d,q,Dm,m,c,z,phi:k.phi,th:k.th,mu:k.mu,useC,s2,sd:Math.sqrt(s2),aic,aicc,bic,neff,e:R.e.slice(p),fit,se,y,np,rmse:Math.sqrt(s2)}};
 P.arimaForecast=(M,h)=>{const {p,q,c,phi,th,mu,z,y}=M,N=z.length,L=c.length-1,zs=z.slice(),es=M.e.length?new Array(p).fill(0).concat(M.e):[],ee=es.slice();
  const ys=y.slice(),pt=[];for(let i=0;i<h;i++){const t=zs.length;let v=mu;for(let a=0;a<p;a++)v+=phi[a]*(zs[t-1-a]-mu);for(let b=0;b<q;b++)if(t-1-b>=0)v+=th[b]*(ee[t-1-b]||0);zs.push(v);ee.push(0);const ty=ys.length;let yv=v;for(let k=1;k<=L;k++)yv-=c[k]*ys[ty-k];ys.push(yv);pt.push(yv)}
  // psi weights of the full (integrated) process
  const A=[1],ph=phi.map(v=>-v),Phi=(()=>{const a=[1].concat(ph),o=new Array(a.length+c.length-1).fill(0);a.forEach((x,i)=>c.forEach((yv,j)=>o[i+j]+=x*yv));return o})(),psi=[1];for(let j=1;j<h;j++){let s=j<=q?th[j-1]:0;for(let i=1;i<Math.min(j,Phi.length-1)+1;i++)s-=Phi[i]*psi[j-i];psi.push(s)}
  const cum=[];let acc=0;psi.forEach(v=>{acc+=v*v;cum.push(Math.sqrt(M.s2*acc))});const z95=1.959964,z80=1.281552;
  return{pt,se:cum,lo95:pt.map((v,i)=>v-z95*cum[i]),hi95:pt.map((v,i)=>v+z95*cum[i]),lo80:pt.map((v,i)=>v-z80*cum[i]),hi80:pt.map((v,i)=>v+z80*cum[i])}};
 P.ljungBox=(e,lag,dfLoss)=>{const n=e.length,mu=mean(e),c0=e.reduce((s,v)=>s+(v-mu)**2,0);let Q=0;const acf=[];for(let k=1;k<=lag;k++){let s=0;for(let t=k;t<n;t++)s+=(e[t]-mu)*(e[t-k]-mu);const r=s/c0;acf.push(r);Q+=r*r/(n-k)}Q*=n*(n+2);const df=Math.max(1,lag-dfLoss);return{Q,df,p:P.chiP(Q,df),acf}};
 P.arimaAuto=(y,o)=>{o=o||{};let d=o.d;if(d==null){d=0;let w=y;while(d<2&&kpss(w)>.463){w=w.slice(1).map((v,i)=>v-w[i]);d++}}const out=[];for(let p=0;p<=3;p++)for(let q=0;q<=3;q++){if(p+q>5)continue;let M=null;try{M=P.arimaFit(y,p,d,q,o)}catch(e){}if(M&&isFinite(M.aicc))out.push(M)}return out.sort((a,b)=>a.aicc-b.aicc)};
 function dialog(){
  if(!columns.length)return setStatus('ARIMA needs a numeric time-series column.');
  showPrompt('ARIMA forecasting',
   '<div class="small">ARIMA(p,d,q) by conditional least squares with stationarity and invertibility enforced. "Auto" picks d with the KPSS test and p, q ≤ 3 by AICc.</div>'
   +'<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px"><label>Series (Y)<br><select id="ar202Y" style="width:100%">'+P.opts(Math.min(1,columns.length-1))+'</select></label><label>Time (X, optional)<br><select id="ar202X" style="width:100%">'+P.opts(0,'(use 1, 2, 3 …)').replace(' selected','')+'</select></label></div>'
   +'<div style="margin-top:8px"><label><input type="checkbox" id="ar202A" checked onchange="[\'ar202p\',\'ar202d\',\'ar202q\'].forEach(i=>document.getElementById(i).disabled=this.checked)"> Auto order</label> p <input id="ar202p" type="number" min="0" max="5" value="1" style="width:46px" disabled> d <input id="ar202d" type="number" min="0" max="2" value="1" style="width:46px" disabled> q <input id="ar202q" type="number" min="0" max="5" value="1" style="width:46px" disabled></div>'
   +'<div style="margin-top:8px"><label>Seasonal difference period <input id="ar202S" type="number" min="0" value="0" style="width:60px"></label> <span class="small">(0 = none)</span> <label><input type="checkbox" id="ar202C" checked> include constant / drift</label></div>'
   +'<div style="margin-top:8px"><label>Forecast steps <input id="ar202H" type="number" min="1" max="500" value="12" style="width:60px"></label> <label><input type="checkbox" id="ar202F"> add fitted column</label> <label><input type="checkbox" id="ar202K"> add forecast column</label></div>',
   ()=>{const yi=+ar202Y.value,xi=+ar202X.value,raw=P.num(columns[yi]),xs=xi>=0?P.num(columns[xi]):null,idx=[],y=[],T=[];raw.forEach((v,i)=>{if(isFinite(v)&&(!xs||isFinite(xs[i]))){idx.push(i);y.push(v);T.push(xs?xs[i]:y.length)}});
    const f=P.f,h=Math.min(500,Math.max(1,+ar202H.value||12));if(y.length<20)return setStatus('ARIMA needs at least 20 observations.');const m=Math.max(0,Math.round(+ar202S.value||0)),opt={D:m>1,m,constant:ar202C.checked};let M,cmp='';
    if(ar202A.checked){const L=P.arimaAuto(y,opt);if(!L.length)return setStatus('No ARIMA model could be fitted.');M=L[0];const th='border:1px solid #bbb;padding:3px 6px;background:#eef2f8;text-align:left',td='border:1px solid #ddd;padding:3px 6px';
     cmp='<table style="border-collapse:collapse;font-size:12px;margin:6px 0"><tr>'+['Model','AICc','RMSE'].map(x=>'<th style="'+th+'">'+x+'</th>').join('')+'</tr>'+L.slice(0,6).map((c,i)=>'<tr'+(i?'':' style="font-weight:bold;background:#eaf5ea"')+'><td style="'+td+'">ARIMA('+c.p+','+c.d+','+c.q+')</td><td style="'+td+'">'+f(c.aicc,2)+'</td><td style="'+td+'">'+f(c.rmse,4)+'</td></tr>').join('')+'</table>'}
    else{M=P.arimaFit(y,+ar202p.value|0,+ar202d.value|0,+ar202q.value|0,opt);if(!M)return setStatus('Too few observations for that order.')}
    const F=P.arimaForecast(M,h),lag=Math.min(20,Math.max(4,Math.floor(M.e.length/5))),LB=P.ljungBox(M.e,lag,M.p+M.q),td='border:1px solid #ddd;padding:3px 6px',th='border:1px solid #bbb;padding:3px 6px;background:#eef2f8;text-align:left';
    const names=[...M.phi.map((_,i)=>'AR('+(i+1)+')'),...M.th.map((_,i)=>'MA('+(i+1)+')'),...(M.useC?[M.d+M.Dm>0?'drift':'constant']:[])],vals=[...M.phi,...M.th,...(M.useC?[M.mu]:[])];
    const ptab=vals.length?'<table style="border-collapse:collapse;font-size:12px"><tr>'+['Term','Estimate','SE','z'].map(x=>'<th style="'+th+'">'+x+'</th>').join('')+'</tr>'+vals.map((v,i)=>'<tr><td style="'+td+'">'+names[i]+'</td><td style="'+td+'">'+f(v,5)+'</td><td style="'+td+'">'+f(M.se[i],4)+'</td><td style="'+td+'">'+f(v/M.se[i],3)+'</td></tr>').join('')+'</table>':'<div class="small">No ARMA terms: pure differenced noise model.</div>';
    const ft=Array.from({length:h},(_,i)=>{const step=(()=>{const dd=T.slice(1).map((v,j)=>v-T[j]).sort((a,b)=>a-b);return dd[Math.floor(dd.length/2)]||1})();return T[T.length-1]+step*(i+1)});
    const rows=F.pt.slice(0,40).map((v,i)=>'<tr><td style="'+td+'">'+f(ft[i],5)+'</td><td style="'+td+'"><b>'+f(v,4)+'</b></td><td style="'+td+'">'+f(F.lo80[i],4)+' to '+f(F.hi80[i],4)+'</td><td style="'+td+'">'+f(F.lo95[i],4)+' to '+f(F.hi95[i],4)+'</td></tr>').join('');
    const html='<div style="margin-bottom:6px"><b>ARIMA('+M.p+','+M.d+','+M.q+')'+(M.Dm?' + seasonal difference (period '+M.m+')':'')+'</b>'+(ar202A.checked?' — chosen by AICc':'')+'<br>σ = '+f(M.sd,4)+', AIC '+f(M.aic,2)+', AICc '+f(M.aicc,2)+', BIC '+f(M.bic,2)+', n = '+y.length+'.</div>'+cmp+ptab
     +'<div style="margin:6px 0"><b>Residual check (Ljung–Box, lag '+lag+'):</b> Q = '+f(LB.Q,3)+', p = '+f(LB.p,4)+(LB.p<.05?' <span style="color:#b00">→ residuals still autocorrelated; try a higher order</span>':' → residuals look like white noise')+'.</div>'
     +'<div style="position:relative;height:240px"><canvas id="ar202Cv"></canvas></div><div style="position:relative;height:130px;margin-top:8px"><canvas id="ar202Cr"></canvas></div><div style="margin-top:8px;max-height:200px;overflow:auto"><table style="border-collapse:collapse;font-size:12px"><tr>'+['Time','Forecast','80% interval','95% interval'].map(x=>'<th style="'+th+'">'+x+'</th>').join('')+'</tr>'+rows+'</table></div>';
    if(ar202F.checked){const col=new Array(numRows).fill(NaN);idx.forEach((i,k)=>col[i]=M.fit[k]);P.addCol('ARIMA fitted ('+(columns[yi].longName||columns[yi].name)+')',col,'Y')}
    if(ar202K.checked){const col=new Array(numRows).fill(NaN),last=idx[idx.length-1];for(let i=0;i<h;i++)col[last+1+i]=F.pt[i];P.addCol('ARIMA forecast ('+(columns[yi].longName||columns[yi].name)+')',col,'Y')}
    setTimeout(()=>{showPrompt('ARIMA results','<div style="max-height:70vh;overflow:auto">'+html+'</div>',()=>{});setTimeout(()=>{const cv=document.getElementById('ar202Cv');if(!cv||!window.Chart)return;[cv,document.getElementById('ar202Cr')].forEach(c=>{const o=Chart.getChart(c);if(o)o.destroy()});const pt=(a,t)=>a.map((v,i)=>({x:t[i],y:+v.toFixed(6)}));const tail=Math.max(0,y.length-Math.max(60,3*h));
     new Chart(cv,{type:'line',data:{datasets:[{label:'observed',data:pt(y.slice(tail),T.slice(tail)),borderColor:'#3b6fb6',pointRadius:1.5,borderWidth:1.5},{label:'95% lower',data:pt(F.lo95,ft),borderColor:'rgba(214,40,40,0)',pointRadius:0},{label:'95% interval',data:pt(F.hi95,ft),borderColor:'rgba(214,40,40,0)',backgroundColor:'rgba(214,40,40,.15)',fill:'-1',pointRadius:0},{label:'forecast',data:pt(F.pt,ft),borderColor:'#d62828',borderDash:[6,4],pointRadius:0,borderWidth:2}]},options:{responsive:true,maintainAspectRatio:false,animation:false,parsing:false,scales:{x:{type:'linear'},y:{}},plugins:{legend:{labels:{filter:l=>!/lower/.test(l.text)}}}}});
     const bd=1.96/Math.sqrt(M.e.length);new Chart(document.getElementById('ar202Cr'),{type:'bar',data:{labels:LB.acf.map((_,i)=>i+1),datasets:[{label:'residual ACF',data:LB.acf,backgroundColor:LB.acf.map(v=>Math.abs(v)>bd?'#d62828':'#3b6fb6')},{type:'line',label:'+95%',data:LB.acf.map(()=>bd),borderColor:'#888',borderDash:[4,3],pointRadius:0},{type:'line',label:'-95%',data:LB.acf.map(()=>-bd),borderColor:'#888',borderDash:[4,3],pointRadius:0}]},options:{responsive:true,maintainAspectRatio:false,animation:false,plugins:{legend:{display:false},title:{display:true,text:'Residual autocorrelation (bars beyond dashed lines are significant)'}}}})},60)},0);
    setStatus('ARIMA('+M.p+','+M.d+','+M.q+') σ = '+f(M.sd,4)+', AICc '+f(M.aicc,2)+', Ljung–Box p = '+f(LB.p,3)+'; forecast '+f(F.pt[0],4)+' … '+f(F.pt[h-1],4)+'.');});
 }
 P.addAfter('aHW','aARIMA','🔮 Forecast: ARIMA (auto order)…',dialog);
 const b=document.getElementById('aARIMA');if(b)b.insertAdjacentHTML('beforeend',' <span class="tag">new</span>');
 P.arima202=dialog;
 try{P.bump('v124',202,'ARIMA: CSS estimation with stationarity/invertibility transforms, KPSS auto-d, AICc grid for p/q, optional seasonal differencing, coefficient SEs, psi-weight prediction intervals, Ljung-Box + residual ACF chart')}catch(e){}
}catch(e){console.error('step202',e)}})();
