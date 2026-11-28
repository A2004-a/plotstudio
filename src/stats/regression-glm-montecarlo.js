/* ===== step 180 (plan 7/20): Repeated-measures ANOVA — Mauchly sphericity, Greenhouse–Geisser / Huynh–Feldt, effect sizes, paired post-hoc (Bonferroni/Holm) ===== */
(function(){try{
 const P=window.PSX; if(!P) return;
 const lg=x=>{if(P.lgamma)return P.lgamma(x);const c=[76.18009172947146,-86.50532032941677,24.01409824083091,-1.231739572450155,.001208650973866179,-.000005395239384953];let y=x,t=x+5.5;t-=(x+.5)*Math.log(t);let s=1.000000000190015;for(let j=0;j<6;j++)s+=c[j]/++y;return-t+Math.log(2.5066282746310007*s/x)};
 function betacf(a,b,x){const qab=a+b,qap=a+1,qam=a-1;let c=1,d=1-qab*x/qap;if(Math.abs(d)<1e-30)d=1e-30;d=1/d;let h=d;for(let m=1;m<=300;m++){const m2=2*m;let aa=m*(b-m)*x/((qam+m2)*(a+m2));d=1+aa*d;if(Math.abs(d)<1e-30)d=1e-30;c=1+aa/c;if(Math.abs(c)<1e-30)c=1e-30;d=1/d;h*=d*c;aa=-(a+m)*(qab+m)*x/((a+m2)*(qap+m2));d=1+aa*d;if(Math.abs(d)<1e-30)d=1e-30;c=1+aa/c;if(Math.abs(c)<1e-30)c=1e-30;d=1/d;const del=d*c;h*=del;if(Math.abs(del-1)<3e-12)break}return h}
 function ibeta(x,a,b){if(x<=0)return 0;if(x>=1)return 1;const bt=Math.exp(lg(a+b)-lg(a)-lg(b)+a*Math.log(x)+b*Math.log(1-x));return x<(a+1)/(a+b+2)?bt*betacf(a,b,x)/a:1-bt*betacf(b,a,1-x)/b}
 const pF=(F,d1,d2)=>F<=0?1:ibeta(d2/(d2+d1*F),d2/2,d1/2),pT=(t,df)=>ibeta(df/(df+t*t),df/2,.5);
 function det(M){const n=M.length,A=M.map(r=>r.slice());let d=1;for(let i=0;i<n;i++){let p=i;for(let r=i+1;r<n;r++)if(Math.abs(A[r][i])>Math.abs(A[p][i]))p=r;if(Math.abs(A[p][i])<1e-300)return 0;if(p!==i){[A[p],A[i]]=[A[i],A[p]];d=-d}d*=A[i][i];for(let r=i+1;r<n;r++){const f=A[r][i]/A[i][i];for(let c=i;c<n;c++)A[r][c]-=f*A[i][c]}}return d}
 P.ibeta=ibeta;P.pF=pF;P.pT=pT;
 function rm(D){const n=D.length,k=D[0].length,mean=a=>a.reduce((s,v)=>s+v,0)/a.length,gm=mean(D.flat()),cm=Array.from({length:k},(_,j)=>mean(D.map(r=>r[j]))),sm=D.map(mean);
  const ssC=n*cm.reduce((s,m)=>s+(m-gm)**2,0),ssS=k*sm.reduce((s,m)=>s+(m-gm)**2,0),ssT=D.flat().reduce((s,v)=>s+(v-gm)**2,0),ssE=ssT-ssC-ssS,d1=k-1,d2=(k-1)*(n-1),F=(ssC/d1)/(ssE/d2);
  const S=Array.from({length:k},(_,i)=>Array.from({length:k},(_,j)=>D.reduce((s,r)=>s+(r[i]-cm[i])*(r[j]-cm[j]),0)/(n-1))),rmn=S.map(mean),gS=mean(rmn);
  const Sc=S.map((r,i)=>r.map((v,j)=>v-rmn[i]-rmn[j]+gS)),trS=Sc.reduce((s,r,i)=>s+r[i],0),ss2=Sc.flat().reduce((s,v)=>s+v*v,0);
  let gg=ss2>0?trS*trS/((k-1)*ss2):1;gg=Math.max(1/(k-1),Math.min(1,gg));let hf=(n*(k-1)*gg-2)/((k-1)*(n-1-(k-1)*gg));hf=Math.max(gg,Math.min(1,hf));
  let W=null,chi=null,mdf=null;if(k>=3&&n>k){const C=[];for(let i=1;i<k;i++){const r=new Array(k).fill(0),nm=Math.sqrt(i*(i+1));for(let j=0;j<i;j++)r[j]=1/nm;r[i]=-i/nm;C.push(r)}
   const M=C.map(a=>C.map(b=>{let s=0;for(let i=0;i<k;i++)for(let j=0;j<k;j++)s+=a[i]*S[i][j]*b[j];return s})),tr=M.reduce((s,r,i)=>s+r[i],0);W=det(M)/Math.pow(tr/(k-1),k-1);
   if(W>0){const dd=1-(2*(k-1)**2+(k-1)+2)/(6*(k-1)*(n-1));chi=-(n-1)*dd*Math.log(W);mdf=k*(k-1)/2-1}}
  return{n,k,cm,sm,ssC,ssS,ssE,ssT,d1,d2,F,p:pF(F,d1,d2),gg,hf,pgg:pF(F,d1*gg,d2*gg),phf:pF(F,d1*hf,d2*hf),W,chi,mdf,pe:ssC/(ssC+ssE),ge:ssC/(ssC+ssS+ssE)}}
 P.rmAnova=rm;
 const fp=p=>p<1e-4?'&lt;0.0001':p.toFixed(4);
 function dialog(){
  if(columns.length<3)return setStatus('Needs at least 3 columns: one per condition / time point, one row per subject.');
  showPrompt('Repeated-measures ANOVA',
   '<div class="small" style="margin-bottom:6px">Each <b>row</b> is one subject; each ticked <b>column</b> is one condition or time point. Rows with a missing value are dropped.</div><div style="max-height:150px;overflow:auto;border:1px solid #8884;padding:4px">'
   +columns.map((c,i)=>'<label style="display:block"><input type="checkbox" class="rmC" value="'+i+'" '+(i>0?'checked':'')+'> '+psEsc(c.longName||c.name)+'</label>').join('')+'</div><br>'
   +'<label>Post-hoc correction <select id="rmH"><option value="bonf">Bonferroni</option><option value="holm">Holm</option></select></label>',
   ()=>{
    const idx=[...document.querySelectorAll('.rmC')].filter(c=>c.checked).map(c=>+c.value);if(idx.length<2)return setStatus('Tick at least 2 columns.');
    const cols=idx.map(i=>P.num(columns[i])),rows=__psMax([...cols.map(c=>c.length)]),D=[];for(let r=0;r<rows;r++){const v=cols.map(c=>c[r]);if(v.every(isFinite))D.push(v)}
    if(D.length<3)return setStatus('Need at least 3 complete subjects.');
    const R=rm(D),names=idx.map(i=>columns[i].longName||columns[i].name),fm=P.f,k=R.k,pairs=[];
    for(let a=0;a<k;a++)for(let b=a+1;b<k;b++){const d=D.map(r=>r[a]-r[b]),m=d.reduce((s,v)=>s+v,0)/d.length,sd=Math.sqrt(d.reduce((s,v)=>s+(v-m)**2,0)/(d.length-1)),t=m/(sd/Math.sqrt(d.length));pairs.push({a,b,m,t,df:d.length-1,p:sd>0?pT(t,d.length-1):0,dz:sd>0?m/sd:0})}
    const mc=pairs.length,ord=pairs.map((q,i)=>i).sort((x,y)=>pairs[x].p-pairs[y].p);let run=0;ord.forEach((i,r)=>{const adj=document.getElementById('rmH').value==='holm'?Math.min(1,pairs[i].p*(mc-r)):Math.min(1,pairs[i].p*mc);run=Math.max(run,adj);pairs[i].pa=document.getElementById('rmH').value==='holm'?run:adj});
    const tb='<table style="border-collapse:collapse;font-size:12px;width:100%" border="1" cellpadding="3"><tr><th>Source</th><th>SS</th><th>df</th><th>MS</th><th>F</th><th>p</th></tr>'
     +'<tr><td>Condition</td><td>'+fm(R.ssC,5)+'</td><td>'+R.d1+'</td><td>'+fm(R.ssC/R.d1,4)+'</td><td>'+fm(R.F,4)+'</td><td><b>'+fp(R.p)+'</b></td></tr>'
     +'<tr><td>Subjects</td><td>'+fm(R.ssS,5)+'</td><td>'+(R.n-1)+'</td><td></td><td></td><td></td></tr><tr><td>Error</td><td>'+fm(R.ssE,5)+'</td><td>'+R.d2+'</td><td>'+fm(R.ssE/R.d2,4)+'</td><td></td><td></td></tr></table>'
     +'<div class="small" style="margin:4px 0"><b>n</b> = '+R.n+' subjects, '+k+' conditions. <b>Partial η²</b> = '+fm(R.pe,3)+', <b>generalised η²</b> = '+fm(R.ge,3)+'.'
     +(R.W!==null&&R.chi!==null?'<br><b>Mauchly sphericity</b> W = '+fm(R.W,4)+', χ²('+R.mdf+') = '+fm(R.chi,4)+', p = '+(P.gammaQ?fp(P.gammaQ(R.mdf/2,R.chi/2)):'n/a')+'.':'')
     +'<br><b>Greenhouse–Geisser</b> ε = '+fm(R.gg,3)+' → p = <b>'+fp(R.pgg)+'</b> &nbsp;|&nbsp; <b>Huynh–Feldt</b> ε = '+fm(R.hf,3)+' → p = <b>'+fp(R.phf)+'</b> (use these when sphericity is violated).</div>'
     +'<div class="small"><b>Paired comparisons ('+(document.getElementById('rmH').value==='holm'?'Holm':'Bonferroni')+'):</b> '+pairs.map(q=>names[q.a]+' − '+names[q.b]+': Δ='+fm(q.m,4)+', t('+q.df+')='+fm(q.t,3)+', p<sub>adj</sub>='+fp(q.pa)+', d<sub>z</sub>='+fm(q.dz,3)).join(' &nbsp;·&nbsp; ')+'</div>';
    setTimeout(()=>{const sub=D.slice(0,30).map((r,i)=>({label:'S'+(i+1),data:r.map((v,j)=>({x:j,y:v})),showLine:true,borderColor:'#9995',pointRadius:0,borderWidth:1,fill:false}));
     P.chart('Repeated-measures ANOVA',tb,{type:'scatter',data:{datasets:sub.concat([{label:'Mean',data:R.cm.map((v,j)=>({x:j,y:v})),showLine:true,borderColor:'#d62828',backgroundColor:'#d62828',pointRadius:5,borderWidth:2.5,fill:false}])},
      options:{plugins:{legend:{display:false}},scales:{x:{type:'linear',min:-.3,max:k-.7,ticks:{stepSize:1,callback:v=>names[v]||''},title:{display:true,text:'Condition'}},y:{title:{display:true,text:'Value'}}}}});
     setStatus('Repeated-measures ANOVA: F('+R.d1+','+R.d2+') = '+fm(R.F,4)+', p = '+R.p.toPrecision(3)+'.')},30)})}
 P.addAfter('aAnova2','aRMA','Σ² Repeated-Measures ANOVA…',dialog);
 const b=document.getElementById('aRMA');if(b)b.insertAdjacentHTML('beforeend',' <span class="tag">new</span>');
 P.rma180=dialog;
 try{P.bump('v102',180,'Repeated-measures ANOVA: F test, Mauchly sphericity, Greenhouse–Geisser and Huynh–Feldt corrections, partial/generalised η², paired post-hoc (Bonferroni/Holm), subject-profile plot; shared F/t/incomplete-beta p-values')}catch(e){}
}catch(e){console.error('step180',e)}})();
;
/* ===== step 181 (plan 8/20): Multiple linear regression — Enter / forward / backward / stepwise selection, standardised β, VIF, AIC/BIC, observed-vs-predicted plot ===== */
(function(){try{
 const P=window.PSX; if(!P||!P.pT||!P.pF) return;
 function solve(A,B){const n=A.length,M=A.map((r,i)=>r.concat(B[i]));for(let i=0;i<n;i++){let p=i;for(let r=i+1;r<n;r++)if(Math.abs(M[r][i])>Math.abs(M[p][i]))p=r;if(Math.abs(M[p][i])<1e-12)return null;[M[p],M[i]]=[M[i],M[p]];const d=M[i][i];for(let c=i;c<M[i].length;c++)M[i][c]/=d;for(let r=0;r<n;r++)if(r!==i){const f=M[r][i];if(f)for(let c=i;c<M[i].length;c++)M[r][c]-=f*M[i][c]}}return M.map(r=>r.slice(n))}
 function ols(X,y,icpt){const n=y.length,p=X.length,k=p+(icpt?1:0),cols=(icpt?[new Array(n).fill(1)]:[]).concat(X),A=[],B=[];
  for(let i=0;i<k;i++){A.push(cols.map((_,j)=>{let s=0;for(let t=0;t<n;t++)s+=cols[i][t]*cols[j][t];return s}));B.push([cols[i].reduce((s,v,t)=>s+v*y[t],0)])}
  const inv=solve(A,A.map((_,i)=>A.map((_,j)=>i===j?1:0))),sol=solve(A,B);if(!inv||!sol||n<=k)return null;const b=sol.map(r=>r[0]),fit=y.map((_,t)=>cols.reduce((s,c,i)=>s+b[i]*c[t],0)),res=y.map((v,t)=>v-fit[t]),
   sse=res.reduce((s,v)=>s+v*v,0),my=y.reduce((s,v)=>s+v,0)/n,sst=y.reduce((s,v)=>s+(v-(icpt?my:0))**2,0),df=n-k,mse=sse/df,se=b.map((_,i)=>Math.sqrt(Math.max(0,mse*inv[i][i]))),t=b.map((v,i)=>v/se[i]),pv=t.map(v=>P.pT(v,df)),r2=sst>0?1-sse/sst:0,
   dfm=p,F=dfm>0&&mse>0?((sst-sse)/dfm)/mse:0;return{b,se,t,p:pv,df,n,k,p0:p,sse,sst,r2,ar2:1-(1-r2)*(n-(icpt?1:0))/df,F,pF:dfm>0?P.pF(F,dfm,df):1,rmse:Math.sqrt(mse),fit,res,aic:n*Math.log(sse/n)+2*k,bic:n*Math.log(sse/n)+k*Math.log(n),icpt}}
 function vif(X){const p=X.length;if(p<2)return X.map(()=>1);const n=X[0].length,m=X.map(c=>c.reduce((s,v)=>s+v,0)/n),sd=X.map((c,i)=>Math.sqrt(c.reduce((s,v)=>s+(v-m[i])**2,0)/(n-1))),
   R=X.map((a,i)=>X.map((b,j)=>{let s=0;for(let t=0;t<n;t++)s+=(a[t]-m[i])*(b[t]-m[j]);return s/((n-1)*sd[i]*sd[j])})),inv=solve(R,R.map((_,i)=>R.map((_,j)=>i===j?1:0)));return inv?inv.map((r,i)=>r[i]):X.map(()=>Infinity)}
 P.ols=ols;P.vif=vif;
 function select(Xall,y,names,method,pin,pout,icpt){let inm=method==='backward'?names.map((_,i)=>i):[];const log=[];const fit=ids=>ols(ids.map(i=>Xall[i]),y,icpt);
  for(let guard=0;guard<80;guard++){let changed=false;
   if(method==='forward'||method==='stepwise'){let best=null;names.forEach((_,i)=>{if(inm.includes(i))return;const f=fit(inm.concat(i));if(!f)return;const pp=f.p[f.k-1];if(!best||pp<best.p)best={i,p:pp}});if(best&&best.p<pin){inm.push(best.i);log.push('+ '+names[best.i]+' (p='+best.p.toPrecision(2)+')');changed=true}}
   if(method==='backward'||method==='stepwise'){const f=inm.length?fit(inm):null;if(f){let w=-1,wp=-1;inm.forEach((id,q)=>{const pp=f.p[q+(icpt?1:0)];if(pp>wp){wp=pp;w=q}});if(wp>pout&&!(method==='stepwise'&&log.length&&log[log.length-1].startsWith('+ '+names[inm[w]]))){log.push('− '+names[inm[w]]+' (p='+wp.toPrecision(2)+')');inm.splice(w,1);changed=true}}}
   if(!changed)break}return{ids:inm,log}}
 const fp=p=>p<1e-4?'&lt;0.0001':p.toFixed(4);
 function dialog(){
  if(columns.length<3)return setStatus('Needs a response column and at least 2 predictor columns.');
  showPrompt('Multiple linear regression',
   '<label>Response (Y)<br><select id="mrY" style="width:100%">'+P.opts(columns.length-1)+'</select></label><br><div class="small">Predictors (tick the candidates):</div><div style="max-height:120px;overflow:auto;border:1px solid #8884;padding:4px">'
   +columns.map((c,i)=>'<label style="display:block"><input type="checkbox" class="mrC" value="'+i+'" '+(i<columns.length-1?'checked':'')+'> '+psEsc(c.longName||c.name)+'</label>').join('')+'</div><br>'
   +'<label>Method <select id="mrM"><option value="enter">Enter (use all ticked)</option><option value="forward">Forward selection</option><option value="backward">Backward elimination</option><option value="stepwise">Stepwise</option></select></label><br><br>'
   +'<label>p to enter <input id="mrIn" type="number" value="0.05" step="0.01" style="width:60px"></label> <label>p to remove <input id="mrOut" type="number" value="0.10" step="0.01" style="width:60px"></label> <label><input type="checkbox" id="mrI" checked> Intercept</label><br><br>'
   +'<label><input type="checkbox" id="mrW"> Write fitted values and residuals to the worksheet</label>',
   ()=>{
    const yi=+mrY.value,cand=[...document.querySelectorAll('.mrC')].filter(c=>c.checked).map(c=>+c.value).filter(i=>i!==yi);if(!cand.length)return setStatus('Tick at least one predictor (other than the response).');
    const cy=P.num(columns[yi]),cx=cand.map(i=>P.num(columns[i])),N=__psMax([cy.length,...cx.map(c=>c.length)]),Y=[],X=cand.map(()=>[]);
    for(let r=0;r<N;r++){if(!isFinite(cy[r])||cx.some(c=>!isFinite(c[r])))continue;Y.push(cy[r]);cx.forEach((c,j)=>X[j].push(c[r]))}
    const nm=cand.map(i=>columns[i].longName||columns[i].name),icpt=mrI.checked,fm=P.f;if(Y.length<cand.length+3)return setStatus('Too few complete rows ('+Y.length+') for '+cand.length+' predictors.');
    let ids=cand.map((_,i)=>i),log=[];if(mrM.value!=='enter'){const S=select(X,Y,nm,mrM.value,+mrIn.value||.05,+mrOut.value||.1,icpt);ids=S.ids;log=S.log;if(!ids.length)return setStatus('No predictor met the entry criterion (p < '+mrIn.value+').')}
    const Xs=ids.map(i=>X[i]),F=ols(Xs,Y,icpt);if(!F)return setStatus('Singular design matrix — predictors are perfectly collinear or constant.');
    const v=vif(Xs),sy=Math.sqrt(Y.reduce((s,q)=>s+(q-Y.reduce((a,b)=>a+b,0)/Y.length)**2,0)/(Y.length-1)),off=icpt?1:0;
    const rows=(icpt?[{n:'(Intercept)',b:F.b[0],se:F.se[0],t:F.t[0],p:F.p[0],beta:'',v:''}]:[]).concat(ids.map((id,q)=>{const x=Xs[q],mx=x.reduce((s,a)=>s+a,0)/x.length,sx=Math.sqrt(x.reduce((s,a)=>s+(a-mx)**2,0)/(x.length-1));return{n:nm[id],b:F.b[q+off],se:F.se[q+off],t:F.t[q+off],p:F.p[q+off],beta:F.b[q+off]*sx/sy,v:v[q]}}));
    const tb='<table style="border-collapse:collapse;font-size:12px;width:100%" border="1" cellpadding="3"><tr><th>Term</th><th>Coef</th><th>SE</th><th>t</th><th>p</th><th>Std β</th><th>VIF</th></tr>'+rows.map(r=>'<tr><td>'+r.n+'</td><td>'+fm(r.b,5)+'</td><td>'+fm(r.se,4)+'</td><td>'+fm(r.t,3)+'</td><td>'+fp(r.p)+'</td><td>'+(r.beta===''?'':fm(r.beta,3))+'</td><td'+(r.v>10?' style="color:#c0392b"':'')+'>'+(r.v===''?'':fm(r.v,3))+'</td></tr>').join('')+'</table>'
     +'<div class="small" style="margin-top:4px"><b>n</b> = '+F.n+' &nbsp; <b>R²</b> = '+fm(F.r2,4)+' &nbsp; <b>adj R²</b> = '+fm(F.ar2,4)+' &nbsp; <b>F</b>('+ids.length+','+F.df+') = '+fm(F.F,4)+' (p '+fp(F.pF)+') &nbsp; <b>RMSE</b> = '+fm(F.rmse,4)+' &nbsp; <b>AIC</b> = '+fm(F.aic,5)+' &nbsp; <b>BIC</b> = '+fm(F.bic,5)+'.'
     +(v.some(q=>q>10)?'<br><span style="color:#c0392b">VIF above 10 signals strong multicollinearity — coefficients are unstable.</span>':'')+(log.length?'<br><b>Selection path:</b> '+log.join(' → '):'')+(mrM.value!=='enter'?'<br>Note: p-values after selection are optimistic.':'')+'</div>';
    if(mrW.checked){const fit=[],res=[];let q=0;for(let r=0;r<N;r++){if(!isFinite(cy[r])||cx.some(c=>!isFinite(c[r]))){fit.push('');res.push('')}else{fit.push(F.fit[q]);res.push(F.res[q]);q++}}P.addCol('Fitted',fit);P.addCol('Residual',res)}
    const lo=__psMin([...Y,...F.fit]),hi=__psMax([...Y,...F.fit]);
    setTimeout(()=>{P.chart('Multiple regression — '+(columns[yi].longName||columns[yi].name),tb,{type:'scatter',data:{datasets:[{label:'Observed vs predicted',data:Y.map((q,i)=>({x:F.fit[i],y:q})),backgroundColor:'#3b6fb680',borderColor:'#3b6fb6',pointRadius:3},{type:'line',label:'1:1',data:[{x:lo,y:lo},{x:hi,y:hi}],borderColor:'#d62828',borderDash:[6,4],pointRadius:0,borderWidth:1.3,fill:false}]},
      options:{plugins:{legend:{display:false}},scales:{x:{type:'linear',title:{display:true,text:'Predicted'}},y:{title:{display:true,text:'Observed'}}}}});setStatus('Multiple regression: R² = '+fm(F.r2,4)+', '+ids.length+' predictor(s).')},30)})}
 P.addAfter('aRMA','aMLR','📈 Multiple Linear Regression…',dialog);
 const b=document.getElementById('aMLR');if(b)b.insertAdjacentHTML('beforeend',' <span class="tag">new</span>');
 P.mlr181=dialog;
 try{P.bump('v103',181,'Multiple linear regression: Enter / forward / backward / stepwise selection by p-value, t-tests, standardised β, VIF collinearity check, R², adj R², F, AIC/BIC, observed-vs-predicted plot, fitted/residual columns')}catch(e){}
}catch(e){console.error('step181',e)}})();
;
/* ===== step 182 (plan 9/20): Generalised linear models — Poisson, quasi-Poisson (overdispersion) and Gamma regression with log link, offset/exposure, rate ratios, deviance ===== */
(function(){try{
 const P=window.PSX; if(!P||!P.pT) return;
 function inv(A){const n=A.length,M=A.map((r,i)=>r.concat(A.map((_,j)=>i===j?1:0)));for(let i=0;i<n;i++){let p=i;for(let r=i+1;r<n;r++)if(Math.abs(M[r][i])>Math.abs(M[p][i]))p=r;if(Math.abs(M[p][i])<1e-13)return null;[M[p],M[i]]=[M[i],M[p]];const d=M[i][i];for(let c=0;c<2*n;c++)M[i][c]/=d;for(let r=0;r<n;r++)if(r!==i){const f=M[r][i];if(f)for(let c=0;c<2*n;c++)M[r][c]-=f*M[i][c]}}return M.map(r=>r.slice(n))}
 const erfc=x=>{const z=Math.abs(x),t=1/(1+.5*z),r=t*Math.exp(-z*z-1.26551223+t*(1.00002368+t*(.37409196+t*(.09678418+t*(-.18628806+t*(.27886807+t*(-1.13520398+t*(1.48851587+t*(-.82215223+t*.17087277)))))))));return x>=0?r:2-r};
 const pZ=z=>erfc(Math.abs(z)/Math.SQRT2);
 function dev(fam,y,mu){let d=0;for(let i=0;i<y.length;i++){if(fam==='gamma')d+=2*(-Math.log(y[i]/mu[i])+(y[i]-mu[i])/mu[i]);else d+=2*((y[i]>0?y[i]*Math.log(y[i]/mu[i]):0)-(y[i]-mu[i]))}return d}
 function glm(X,y,fam,off){const n=y.length,k=X.length+1,cols=[new Array(n).fill(1)].concat(X),o=off||new Array(n).fill(0);let mu=y.map(v=>fam==='gamma'?v:v+.1),eta=mu.map(Math.log),b=new Array(k).fill(0),dOld=Infinity,it=0,cov=null;
  for(;it<60;it++){const W=mu.map(m=>fam==='gamma'?1:m),z=eta.map((e,i)=>e-o[i]+(y[i]-mu[i])/mu[i]),A=cols.map(a=>cols.map(c=>{let s=0;for(let t=0;t<n;t++)s+=a[t]*c[t]*W[t];return s})),B=cols.map(a=>{let s=0;for(let t=0;t<n;t++)s+=a[t]*W[t]*z[t];return s}),Ai=inv(A);if(!Ai)return null;cov=Ai;
   b=Ai.map(r=>r.reduce((s,v,j)=>s+v*B[j],0));eta=y.map((_,t)=>o[t]+cols.reduce((s,c,i)=>s+b[i]*c[t],0));if(eta.some(e=>e>700))return null;mu=eta.map(Math.exp);const d=dev(fam,y,mu);if(Math.abs(d-dOld)<1e-9*(Math.abs(d)+.1)){dOld=d;it++;break}dOld=d}
  const pr=y.reduce((s,v,i)=>s+(v-mu[i])**2/(fam==='gamma'?mu[i]**2:mu[i]),0),df=n-k;return{b,cov,mu,dev:dOld,pearson:pr,df,disp:pr/df,it,n,k}}
 P.glm=glm;P.pZ=pZ;
 const fp=p=>p<1e-4?'&lt;0.0001':p.toFixed(4);
 function dialog(){
  if(columns.length<2)return setStatus('Needs a response column and at least one predictor.');
  showPrompt('Generalised linear model (log link)',
   '<label>Response (Y)<br><select id="gmY" style="width:100%">'+P.opts(columns.length-1)+'</select></label><br><div class="small">Predictors:</div><div style="max-height:110px;overflow:auto;border:1px solid #8884;padding:4px">'
   +columns.map((c,i)=>'<label style="display:block"><input type="checkbox" class="gmC" value="'+i+'" '+(i<columns.length-1&&i<3?'checked':'')+'> '+psEsc(c.longName||c.name)+'</label>').join('')+'</div><br>'
   +'<label>Family <select id="gmF"><option value="pois">Poisson (counts)</option><option value="qpois">Quasi-Poisson (overdispersed counts)</option><option value="gamma">Gamma (positive, skewed)</option></select></label><br><br>'
   +'<label>Exposure / population (offset = log of this column)<br><select id="gmO" style="width:100%"><option value="-1">— none —</option>'+P.opts(99)+'</select></label><br><br>'
   +'<label><input type="checkbox" id="gmW"> Write fitted values and Pearson residuals to the worksheet</label>',
   ()=>{
    const yi=+gmY.value,fam=gmF.value==='gamma'?'gamma':'pois',cand=[...document.querySelectorAll('.gmC')].filter(c=>c.checked).map(c=>+c.value).filter(i=>i!==yi),oi=+gmO.value;if(!cand.length)return setStatus('Tick at least one predictor.');
    const cy=P.num(columns[yi]),cx=cand.map(i=>P.num(columns[i])),co=oi>=0?P.num(columns[oi]):null,N=__psMax([cy.length,...cx.map(c=>c.length)]),Y=[],X=cand.map(()=>[]),O=[];
    for(let r=0;r<N;r++){if(!isFinite(cy[r])||cx.some(c=>!isFinite(c[r]))||(co&&!(co[r]>0)))continue;if(cy[r]<0||(fam==='gamma'&&cy[r]<=0))continue;Y.push(cy[r]);cx.forEach((c,j)=>X[j].push(c[r]));if(co)O.push(Math.log(co[r]))}
    if(Y.length<cand.length+3)return setStatus('Too few valid rows ('+Y.length+'). '+(fam==='gamma'?'Gamma needs positive Y.':'Counts must be ≥ 0.'));
    const F=glm(X,Y,fam,co?O:null);if(!F)return setStatus('Model did not converge or the design is singular — try fewer or rescaled predictors.');
    const quasi=gmF.value!=='pois',phi=quasi?F.disp:1,fm=P.f,nm=cand.map(i=>columns[i].longName||columns[i].name),N0=glm([],Y,fam,co?O:null),names=['(Intercept)'].concat(nm);
    const rows=F.b.map((b,i)=>{const se=Math.sqrt(Math.max(0,F.cov[i][i]*phi)),z=b/se,p=quasi?P.pT(z,F.df):pZ(z),q=quasi?(P.pT.inv?0:1.96):1.96;return{n:names[i],b,se,z,p,rr:Math.exp(b),lo:Math.exp(b-1.96*se),hi:Math.exp(b+1.96*se)}});
    const aic=fam==='pois'&&gmF.value==='pois'?(()=>{let ll=0;Y.forEach((y,i)=>{let lf=0;for(let q=2;q<=y;q++)lf+=Math.log(q);ll+=y*Math.log(F.mu[i])-F.mu[i]-lf});return-2*ll+2*F.k})():null;
    const tb='<table style="border-collapse:collapse;font-size:12px;width:100%" border="1" cellpadding="3"><tr><th>Term</th><th>Coef</th><th>SE</th><th>'+(quasi?'t':'z')+'</th><th>p</th><th>exp(b)</th><th>95% CI</th></tr>'+rows.map(r=>'<tr><td>'+r.n+'</td><td>'+fm(r.b,5)+'</td><td>'+fm(r.se,4)+'</td><td>'+fm(r.z,3)+'</td><td>'+fp(r.p)+'</td><td>'+fm(r.rr,4)+'</td><td>'+fm(r.lo,3)+' – '+fm(r.hi,3)+'</td></tr>').join('')+'</table>'
     +'<div class="small" style="margin-top:4px"><b>n</b> = '+F.n+' &nbsp; <b>Deviance</b> = '+fm(F.dev,5)+' on '+F.df+' df &nbsp; <b>Null deviance</b> = '+fm(N0?N0.dev:NaN,5)+' &nbsp; <b>Pseudo R²</b> = '+fm(N0?1-F.dev/N0.dev:NaN,3)+(aic!==null?' &nbsp; <b>AIC</b> = '+fm(aic,5):'')+' &nbsp; <b>Dispersion</b> = '+fm(F.disp,3)+' &nbsp; IRLS iterations: '+F.it+'.'
     +(fam==='pois'&&gmF.value==='pois'&&F.disp>1.5?'<br><span style="color:#c0392b">Pearson χ²/df = '+fm(F.disp,2)+' &gt; 1.5 suggests overdispersion — rerun as quasi-Poisson for honest standard errors.</span>':'')+'<br>exp(b) is the multiplicative change in the mean per unit increase of the predictor'+(co?' (a rate ratio, because an exposure offset was used)':'')+'.</div>';
    if(gmW.checked){const fit=[],pr=[];let q=0;for(let r=0;r<N;r++){const ok=isFinite(cy[r])&&!cx.some(c=>!isFinite(c[r]))&&!(co&&!(co[r]>0))&&!(cy[r]<0||(fam==='gamma'&&cy[r]<=0));if(ok){fit.push(F.mu[q]);pr.push((Y[q]-F.mu[q])/Math.sqrt(fam==='gamma'?F.mu[q]**2:F.mu[q]));q++}else{fit.push('');pr.push('')}}P.addCol('GLM fitted',fit);P.addCol('Pearson residual',pr)}
    const lo=__psMin([...Y,...F.mu]),hi=__psMax([...Y,...F.mu]);
    setTimeout(()=>{P.chart((gmF.value==='gamma'?'Gamma':gmF.value==='qpois'?'Quasi-Poisson':'Poisson')+' regression — '+(columns[yi].longName||columns[yi].name),tb,{type:'scatter',data:{datasets:[{label:'Observed vs fitted',data:Y.map((q,i)=>({x:F.mu[i],y:q})),backgroundColor:'#3b6fb680',borderColor:'#3b6fb6',pointRadius:3},{type:'line',label:'1:1',data:[{x:lo,y:lo},{x:hi,y:hi}],borderColor:'#d62828',borderDash:[6,4],pointRadius:0,borderWidth:1.3,fill:false}]},
      options:{plugins:{legend:{display:false}},scales:{x:{type:'linear',title:{display:true,text:'Fitted mean'}},y:{title:{display:true,text:'Observed'}}}}});setStatus('GLM fitted: deviance '+fm(F.dev,4)+', dispersion '+fm(F.disp,3)+'.')},30)})}
 P.addAfter('aMLR','aGLM','🔢 GLM: Poisson / Gamma Regression…',dialog);
 const b=document.getElementById('aGLM');if(b)b.insertAdjacentHTML('beforeend',' <span class="tag">new</span>');
 P.glm182=dialog;
 try{P.bump('v104',182,'Generalised linear models (IRLS, log link): Poisson, quasi-Poisson and Gamma regression with exposure offset, Wald z / t tests, rate ratios with 95% CI, deviance, pseudo R², AIC, overdispersion warning')}catch(e){}
}catch(e){console.error('step182',e)}})();
;
/* ===== step 183 (plan 10/20): Monte Carlo & error propagation — any formula, normal/uniform/triangular/lognormal inputs, seeded RNG, percentiles, delta-method comparison, variance contributions ===== */
(function(){try{
 const P=window.PSX; if(!P) return;
 const OK=/^[\w\s+\-*\/().,^<>=!&|?:]+$/,M0='const {sin,cos,tan,asin,acos,atan,exp,log,log10,sqrt,pow,abs,sinh,cosh,tanh,min,max,floor,ceil,sign,PI}=Math;const E=Math.E;';
 function rng(seed){let a=seed>>>0;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
 function dist(spec){const m=spec.match(/^(\w+)\s*\(([^)]*)\)$/);if(!m)throw new Error('Cannot read distribution: '+spec);const a=m[2].split(',').map(s=>{if(!OK.test(s))throw new Error('Bad argument: '+s);return new Function(M0+'return ('+s.replace(/\^/g,'**')+')')()}),k=m[1].toLowerCase();
  if(k==='normal'&&a.length===2)return{mean:a[0],sd:a[1],s:u=>a[0]+a[1]*u.n()};
  if(k==='uniform'&&a.length===2)return{mean:(a[0]+a[1])/2,sd:(a[1]-a[0])/Math.sqrt(12),s:u=>a[0]+(a[1]-a[0])*u.r()};
  if(k==='triangular'&&a.length===3){const[lo,md,hi]=a;return{mean:(lo+md+hi)/3,sd:Math.sqrt((lo*lo+md*md+hi*hi-lo*md-lo*hi-md*hi)/18),s:u=>{const r=u.r(),c=(md-lo)/(hi-lo);return r<c?lo+Math.sqrt(r*(hi-lo)*(md-lo)):hi-Math.sqrt((1-r)*(hi-lo)*(hi-md))}}}
  if(k==='lognormal'&&a.length===2)return{mean:Math.exp(a[0]+a[1]*a[1]/2),sd:Math.sqrt((Math.exp(a[1]*a[1])-1)*Math.exp(2*a[0]+a[1]*a[1])),s:u=>Math.exp(a[0]+a[1]*u.n())};
  if(k==='const'&&a.length===1)return{mean:a[0],sd:0,s:()=>a[0]};
  throw new Error('Unknown distribution "'+m[1]+'" with '+a.length+' argument(s). Use normal(mean,sd), uniform(a,b), triangular(min,mode,max), lognormal(mu,sigma) or const(x).')}
 function parse(formula,txt){if(!OK.test(formula))throw new Error('Unsupported characters in the formula.');const vars=[],ds=[];
  txt.split('\n').map(l=>l.trim()).filter(l=>l&&!l.startsWith('#')).forEach(l=>{let m=l.match(/^([A-Za-z_]\w*)\s*~\s*(.+)$/);if(m){vars.push(m[1]);ds.push(dist(m[2].trim()));return}m=l.match(/^([A-Za-z_]\w*)\s*=\s*(.+)$/);if(m){vars.push(m[1]);ds.push(dist('const('+m[2]+')'));return}throw new Error('Cannot read line: '+l)});
  if(!vars.length)throw new Error('Define at least one variable, e.g.  x ~ normal(10, 0.5)');const f=new Function(...vars,M0+'return ('+formula.replace(/\^/g,'**')+')');f.apply(null,ds.map(d=>d.mean));return{vars,ds,f}}
 function mc(R,N,seed){const r=rng(seed),u={r,n:()=>{let a=0;while(a===0)a=r();return Math.sqrt(-2*Math.log(a))*Math.cos(2*Math.PI*r())}},k=R.vars.length,inp=R.vars.map(()=>new Float64Array(N)),out=new Float64Array(N),v=new Array(k);let bad=0;
  for(let i=0;i<N;i++){for(let j=0;j<k;j++){v[j]=R.ds[j].s(u);inp[j][i]=v[j]}const y=R.f.apply(null,v);out[i]=y;if(!isFinite(y))bad++}return{inp,out,bad}}
 const corr=(a,b)=>{const n=a.length;let ma=0,mb=0;for(let i=0;i<n;i++){ma+=a[i];mb+=b[i]}ma/=n;mb/=n;let sab=0,saa=0,sbb=0;for(let i=0;i<n;i++){const x=a[i]-ma,y=b[i]-mb;sab+=x*y;saa+=x*x;sbb+=y*y}return saa&&sbb?sab/Math.sqrt(saa*sbb):0};
 P.mcRun=(f,txt,N,seed)=>mc(parse(f,txt),N,seed);
 function dialog(){
  showPrompt('Monte Carlo & error propagation',
   '<label>Formula <input id="mcF" style="width:100%" value="0.5*m*v^2"></label><br><br>'
   +'<label>Variables, one per line: <code>name ~ normal(mean, sd)</code>, <code>uniform(a,b)</code>, <code>triangular(min,mode,max)</code>, <code>lognormal(mu,sigma)</code>, or <code>k = 9.81</code><br><textarea id="mcV" rows="5" style="width:100%;font-family:monospace">m ~ normal(2.0, 0.05)\nv ~ normal(10, 0.3)</textarea></label><br>'
   +'<label>Trials <select id="mcN"><option value="10000">10 000</option><option value="100000" selected>100 000</option><option value="1000000">1 000 000</option></select></label> <label>Seed <input id="mcS" type="number" value="12345" style="width:80px"></label> <label>Bins <input id="mcB" type="number" value="60" min="10" max="200" style="width:55px"></label><br><br>'
   +'<label><input type="checkbox" id="mcW"> Write the first 10 000 samples (inputs and result) to the worksheet</label>',
   ()=>{
    try{const R=parse(mcF.value,mcV.value),N=+mcN.value,t0=performance.now(),S=mc(R,N,+mcS.value||1),fm=P.f;
     const ok=Array.from(S.out).filter(isFinite).sort((a,b)=>a-b),n=ok.length;if(n<10)return setStatus('The formula gave non-finite values for almost every trial.');
     const mean=ok.reduce((s,v)=>s+v,0)/n,sd=Math.sqrt(ok.reduce((s,v)=>s+(v-mean)**2,0)/(n-1)),q=p=>ok[Math.min(n-1,Math.max(0,Math.round(p*(n-1))))];
     const nom=R.f.apply(null,R.ds.map(d=>d.mean)),contrib=R.vars.map((_,j)=>{const m=R.ds[j].mean,s=R.ds[j].sd;if(!s)return 0;const h=1e-4*Math.max(s,Math.abs(m)*1e-3,1e-12),a=R.ds.map(d=>d.mean),b=a.slice();a[j]=m+h;b[j]=m-h;const d=(R.f.apply(null,a)-R.f.apply(null,b))/(2*h);return(d*s)**2}),vt=contrib.reduce((s,v)=>s+v,0),sdD=Math.sqrt(vt);
     const rows=R.vars.map((v,j)=>'<tr><td>'+v+'</td><td>'+fm(R.ds[j].mean,4)+'</td><td>'+fm(R.ds[j].sd,3)+'</td><td>'+(vt?fm(100*contrib[j]/vt,3)+' %':'—')+'</td><td>'+fm(corr(S.inp[j],S.out),3)+'</td></tr>').join('');
     const lo=ok[0],hi=ok[n-1],nb=Math.max(10,Math.min(200,+mcB.value||60)),w=(hi-lo)/nb||1,cnt=new Array(nb).fill(0);ok.forEach(v=>{cnt[Math.min(nb-1,Math.floor((v-lo)/w))]++});
     if(mcW.checked){const L=Math.min(10000,N);R.vars.forEach((v,j)=>P.addCol(v+' (MC)',Array.from(S.inp[j].slice(0,L))));P.addCol('Result (MC)',Array.from(S.out.slice(0,L)))}
     const note='<b>Mean</b> '+fm(mean,6)+' &nbsp; <b>SD</b> '+fm(sd,5)+' &nbsp; <b>median</b> '+fm(q(.5),6)+' &nbsp; <b>95% interval</b> '+fm(q(.025),5)+' to '+fm(q(.975),5)+' &nbsp; (min '+fm(lo,4)+', max '+fm(hi,4)+')<br><b>Delta method</b> (first-order): value '+fm(nom,6)+' ± '+fm(sdD,5)+(sd>0&&Math.abs(sdD-sd)/sd>.1?' — differs from Monte Carlo by '+fm(100*Math.abs(sdD-sd)/sd,2)+' %, so the function is noticeably non-linear here':' — agrees with Monte Carlo')+'.'
      +'<table style="border-collapse:collapse;font-size:12px;width:100%;margin-top:4px" border="1" cellpadding="3"><tr><th>Variable</th><th>Mean</th><th>SD</th><th>Share of variance</th><th>Correlation with result</th></tr>'+rows+'</table>'
      +'<div class="small">'+n+' valid trials'+(S.bad?' ('+S.bad+' non-finite discarded)':'')+' in '+fm(performance.now()-t0,3)+' ms. Same seed ⇒ same result.</div>';
     setTimeout(()=>{P.chart('Monte Carlo — '+mcF.value,note,{type:'bar',data:{labels:cnt.map((_,i)=>fm(lo+(i+.5)*w,4)),datasets:[{label:'Frequency',data:cnt,backgroundColor:'#3b6fb6aa',borderColor:'#3b6fb6',borderWidth:1,barPercentage:1,categoryPercentage:1}]},options:{plugins:{legend:{display:false}},scales:{x:{title:{display:true,text:'Result'},ticks:{maxTicksLimit:8}},y:{title:{display:true,text:'Count'}}}}});setStatus('Monte Carlo: mean '+fm(mean,5)+', SD '+fm(sd,4)+' ('+n+' trials).')},30)}
    catch(e){setStatus('Monte Carlo: '+e.message)}})}
 P.addAfter('aGLM','aMC','🎲 Monte Carlo / Error Propagation…',dialog);
 const b=document.getElementById('aMC');if(b)b.insertAdjacentHTML('beforeend',' <span class="tag">new</span>');
 P.mc183=dialog;
 try{P.bump('v105',183,'Monte Carlo and error propagation: any formula, normal / uniform / triangular / lognormal / constant inputs, seeded RNG up to 1 000 000 trials, percentiles, histogram, first-order delta-method comparison, variance share and correlation per input')}catch(e){}
}catch(e){console.error('step183',e)}})();
;
/* ===== step 184 (plan 1/20): Large-data safety — 247 spread-argument calls (Math.max(...a), Math.min.apply(null,a)) replaced by loop-based helpers; 200 000+ row imports no longer crash ===== */
(function(){try{const P=window.PSX;if(P)P.bump('v106',184,'Large-data safety: importing or plotting 200 000+ rows used to fail with "Maximum call stack size exceeded"; 247 spread-argument min/max calls now use safe loops (tested to 600 000 rows)');}catch(e){}})();
