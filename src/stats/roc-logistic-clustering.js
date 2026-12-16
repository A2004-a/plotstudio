/* ===== step 61 (plan A 2/20): ROC Curve & AUC — multi-marker ROC, DeLong SE / logit CI / p vs 0.5, paired DeLong comparison, Youden optimal cutoff with Sens/Spec/PPV/NPV/Acc, auto direction, ROC points to worksheet ===== */
(function(){
 const P=window.PSX; if(!P||P.roc61) return; P.roc61=true;
 const lb=(a,x)=>{let l=0,h=a.length;while(l<h){const m=(l+h)>>1;if(a[m]<x)l=m+1;else h=m}return l};
 const ub=(a,x)=>{let l=0,h=a.length;while(l<h){const m=(l+h)>>1;if(a[m]<=x)l=m+1;else h=m}return l};
 const mean=a=>a.reduce((s,v)=>s+v,0)/a.length;
 const cov=(a,b)=>{const ma=mean(a),mb=mean(b);let s=0;for(let i=0;i<a.length;i++)s+=(a[i]-ma)*(b[i]-mb);return a.length>1?s/(a.length-1):0};
 const p2=z=>2*(1-P.pN(Math.abs(z)));
 const ZC={90:1.6448536,95:1.959964,99:2.5758293};
 /* DeLong placement values; scores: higher = positive; y: 0/1 */
 function placement(s,y){
  const pi=[],ni=[];y.forEach((v,i)=>(v?pi:ni).push(i));
  const sx=Float64Array.from(pi.map(i=>s[i])).sort(),sy=Float64Array.from(ni.map(i=>s[i])).sort(),m=pi.length,n=ni.length;
  const V10=pi.map(i=>{const x=s[i],lo=lb(sy,x),hi=ub(sy,x);return(lo+.5*(hi-lo))/n});
  const V01=ni.map(i=>{const v=s[i],lo=lb(sx,v),hi=ub(sx,v);return(m-hi+.5*(hi-lo))/m});
  return{V10,V01,auc:mean(V10),m,n};
 }
 function curve(s,y){
  const idx=s.map((_,i)=>i).sort((a,b)=>s[b]-s[a]),m=y.reduce((a,b)=>a+b,0),n=y.length-m;
  const pts=[{fpr:0,tpr:0,thr:Infinity,tp:0,fp:0}];let tp=0,fp=0,i=0;
  while(i<idx.length){const t=s[idx[i]];while(i<idx.length&&s[idx[i]]===t){y[idx[i]]?tp++:fp++;i++}pts.push({fpr:fp/n,tpr:tp/m,thr:t,tp,fp})}
  return pts;
 }
 /* cols: array of {name,s:[...]} ; y 0/1 ; opts {dir:'auto'|'high'|'low', level} */
 function compute(cols,y,opts){
  opts=opts||{};const level=opts.level||95,z=ZC[level]||1.959964,m=y.reduce((a,b)=>a+b,0),n=y.length-m;
  const res=cols.map(c=>{
   let s=c.s.slice(),flip=false;
   if(opts.dir==='low')flip=true;else if(opts.dir!=='high'){if(placement(s,y).auc<.5)flip=true}
   if(flip)s=s.map(v=>-v);
   const pl=placement(s,y),pts=curve(s,y);
   return{name:c.name,flip,s,pl,pts,auc:pl.auc};
  });
  const K=res.length,S=Array.from({length:K},()=>new Array(K).fill(0));
  for(let a=0;a<K;a++)for(let b=a;b<K;b++){const v=cov(res[a].pl.V10,res[b].pl.V10)/m+cov(res[a].pl.V01,res[b].pl.V01)/n;S[a][b]=S[b][a]=v}
  res.forEach((r,a)=>{
   const se=Math.sqrt(Math.max(0,S[a][a]));r.se=se;
   if(se>0&&r.auc>0&&r.auc<1){const l=Math.log(r.auc/(1-r.auc)),sl=se/(r.auc*(1-r.auc));r.lo=1/(1+Math.exp(-(l-z*sl)));r.hi=1/(1+Math.exp(-(l+z*sl)))}
   else{r.lo=Math.max(0,r.auc-z*se);r.hi=Math.min(1,r.auc+z*se)}
   r.z0=se>0?(r.auc-.5)/se:(r.auc>.5?Infinity:0);r.p0=isFinite(r.z0)?p2(r.z0):0;
   let best=null;r.pts.forEach(p=>{if(!isFinite(p.thr))return;const j=p.tpr+(1-p.fpr)-1;if(!best||j>best.j+1e-12)best={p,j}});
   const bp=best.p,tp=bp.tp,fp=bp.fp,fn=m-tp,tn=n-fp;
   r.opt={thr:r.flip?-bp.thr:bp.thr,sens:tp/m,spec:tn/n,ppv:tp+fp?tp/(tp+fp):NaN,npv:tn+fn?tn/(tn+fn):NaN,acc:(tp+tn)/(m+n),j:best.j,fpr:bp.fpr,tpr:bp.tpr};
  });
  const pairs=[];
  for(let a=0;a<K;a++)for(let b=a+1;b<K;b++){const v=S[a][a]+S[b][b]-2*S[a][b],se=Math.sqrt(Math.max(0,v)),d=res[a].auc-res[b].auc,zz=se>0?d/se:0;pairs.push({a,b,d,se,z:zz,p:se>0?p2(zz):1})}
  return{res,pairs,m,n,level};
 }
 P.rocCompute=compute;
 const COL=['#1f77b4','#d62728','#2ca02c','#ff7f0e','#9467bd','#8c564b','#e377c2','#17becf'];
 const esc=s=>String(s).replace(/</g,'&lt;');
 function labelInfo(ci){ /* distinct values of a column */
  const v=columns[ci].values.map(x=>String(x==null?'':x).trim()),set=[...new Set(v.filter(x=>x!==''))];return{v,set};
 }
 function dialog(){
  const sc=columns.map((c,i)=>({i,v:P.num(c)})).filter(o=>o.v.filter(isFinite).length>=6);
  if(!sc.length||columns.length<2)return setStatus('ROC needs a numeric score column and a two-class label column.');
  let defL=columns.findIndex((c,i)=>labelInfo(i).set.length===2);if(defL<0)defL=columns.length-1;
  showPrompt('ROC Curve & AUC','<div class="small" style="margin-bottom:4px">Marker / score columns (one ROC curve each; 2+ are compared with DeLong\'s test):</div><div style="max-height:120px;overflow:auto;border:1px solid #ccc;padding:4px">'
   +sc.map((o,n)=>'<label style="display:block"><input type="checkbox" class="rocC" value="'+o.i+'"'+(o.i!==defL&&n<2?' checked':'')+'> '+P.cn(columns[o.i])+'</label>').join('')+'</div><br>'
   +'<label>Class label column (exactly two values)<br><select id="rocL" style="width:100%">'+P.opts(defL)+'</select></label><br><br>'
   +'<div style="display:flex;gap:10px;flex-wrap:wrap"><label>Positive class <input id="rocP" class="num" style="width:90px" value="1"></label>'
   +'<label>Higher score means <select id="rocD"><option value="auto">Auto-detect</option><option value="high">Positive</option><option value="low">Negative</option></select></label>'
   +'<label>CI <select id="rocLv"><option>90</option><option selected>95</option><option>99</option></select> %</label></div><br>'
   +'<label><input type="checkbox" id="rocW"> Write ROC points (FPR, TPR, threshold) to the worksheet</label>',()=>{
   const ci=[...document.querySelectorAll('.rocC:checked')].map(x=>+x.value),li=+rocL.value;
   if(!ci.length)return setStatus('Select at least one score column.');
   if(ci.includes(li))return setStatus('The label column cannot also be a score column.');
   const info=labelInfo(li);if(info.set.length!==2)return setStatus('The label column must contain exactly two distinct values (found '+info.set.length+').');
   const pin=String(rocP.value).trim();let pos=info.set.includes(pin)?pin:null,note='';
   if(!pos){const nums=info.set.every(x=>isFinite(Number(x)));const sorted=info.set.slice().sort((a,b)=>nums?Number(a)-Number(b):a.localeCompare(b));pos=sorted[1];note='Positive class "'+esc(pin)+'" not found — using "'+esc(pos)+'". '}
   const cols=ci.map(i=>P.num(columns[i])),N=columns[li].values.length,keep=[];
   for(let r=0;r<N;r++)if(info.v[r]!==''&&cols.every(c=>isFinite(c[r])))keep.push(r);
   const y=keep.map(r=>info.v[r]===pos?1:0),m=y.reduce((a,b)=>a+b,0);
   if(m<2||keep.length-m<2)return setStatus('Need at least 2 positive and 2 negative cases (found '+m+' / '+(keep.length-m)+').');
   setTimeout(()=>{
    const R=compute(ci.map((i,k)=>({name:String(columns[i].longName||columns[i].name),s:keep.map(r=>cols[k][r])})),y,{dir:rocD.value,level:+rocLv.value}),f=P.f,wr=rocW.checked;
    if(wr)R.res.forEach(r=>{const pad=a=>a.concat(Array(Math.max(0,numRows-a.length)).fill(''));P.addCol('ROC FPR – '+r.name,pad(r.pts.map(p=>p.fpr)));P.addCol('ROC TPR – '+r.name,pad(r.pts.map(p=>p.tpr)));P.addCol('ROC threshold – '+r.name,pad(r.pts.map(p=>p.thr===Infinity?NaN:(r.flip?-p.thr:p.thr))))});
    const th='border:1px solid #bbb;padding:3px 6px;background:#eef2f8;text-align:left',td='border:1px solid #ddd;padding:3px 6px';
    const head=a=>'<tr>'+a.map(h=>'<th style="'+th+'">'+h+'</th>').join('')+'</tr>';
    let h='<div class="small">'+keep.length+' cases: <b>'+R.m+'</b> positive ("'+esc(pos)+'"), <b>'+R.n+'</b> negative. '+note+'DeLong variance; '+R.level+'% CI on the logit scale.</div>'
     +'<div style="max-height:44vh;overflow:auto"><table style="border-collapse:collapse;font-size:12px;width:100%;margin-top:6px">'+head(['Marker','AUC','SE','CI','p (AUC=0.5)','Cutoff*','Sens','Spec','PPV','NPV','Acc'])
     +R.res.map((r,i)=>'<tr><td style="'+td+';color:'+COL[i%8]+';font-weight:bold">'+esc(r.name)+(r.flip?' <span title="lower values indicate the positive class">↓</span>':'')+'</td><td style="'+td+'"><b>'+f(r.auc,4)+'</b></td><td style="'+td+'">'+f(r.se,4)+'</td><td style="'+td+'">'+f(r.lo,3)+' – '+f(r.hi,3)+'</td><td style="'+td+'">'+f(r.p0,5)+'</td><td style="'+td+'">'+(r.flip?'≤ ':'≥ ')+f(r.opt.thr,4)+'</td><td style="'+td+'">'+f(r.opt.sens,3)+'</td><td style="'+td+'">'+f(r.opt.spec,3)+'</td><td style="'+td+'">'+f(r.opt.ppv,3)+'</td><td style="'+td+'">'+f(r.opt.npv,3)+'</td><td style="'+td+'">'+f(r.opt.acc,3)+'</td></tr>').join('')+'</table>'
     +(R.pairs.length?'<div style="margin-top:8px"><b>Paired comparison of AUCs (DeLong)</b></div><table style="border-collapse:collapse;font-size:12px;margin-top:4px">'+head(['Pair','ΔAUC','SE','z','p'])+R.pairs.map(q=>'<tr><td style="'+td+'">'+esc(R.res[q.a].name)+' vs '+esc(R.res[q.b].name)+'</td><td style="'+td+'">'+f(q.d,4)+'</td><td style="'+td+'">'+f(q.se,4)+'</td><td style="'+td+'">'+f(q.z,3)+'</td><td style="'+td+'">'+(q.p<.05?'<b>'+f(q.p,5)+'</b>':f(q.p,5))+'</td></tr>').join('')+'</table>':'')+'</div>'
     +'<div class="small" style="margin-top:6px;color:#555">* Cutoff maximising Youden\'s J = Sens + Spec − 1. ↓ marks a marker where lower values indicate the positive class (scores were negated).'+(wr?' ROC points were written to new worksheet columns.':'')+'</div>'
     +'<div style="margin-top:8px"><button class="btn" id="rocPlot">Show ROC curve</button></div>';
    showStub('ROC analysis',h);
    setTimeout(()=>{const b=document.getElementById('rocPlot');if(b)b.onclick=()=>{document.getElementById('stubModal').classList.remove('show');setTimeout(()=>{
     const ds=R.res.map((r,i)=>({label:r.name+' (AUC = '+f(r.auc,3)+')',data:r.pts.map(p=>({x:p.fpr,y:p.tpr})),showLine:true,borderColor:COL[i%8],backgroundColor:COL[i%8],pointRadius:0,borderWidth:2,fill:false,order:1}));
     ds.push({label:'Chance',data:[{x:0,y:0},{x:1,y:1}],showLine:true,borderColor:'#888',borderDash:[6,4],pointRadius:0,borderWidth:1,fill:false});
     ds.push({label:'Optimal cutoff (Youden)',data:R.res.map(r=>({x:r.opt.fpr,y:r.opt.tpr})),showLine:false,pointStyle:'rectRot',pointRadius:7,borderColor:'#000',backgroundColor:R.res.map((r,i)=>COL[i%8])});
     P.chart('ROC curve'+(R.res.length>1?'s':''),'Diamonds mark the Youden-optimal cutoff of each marker. AUC: '+R.res.map(r=>esc(r.name)+' = '+f(r.auc,3)+' ['+f(r.lo,3)+', '+f(r.hi,3)+']').join('; ')+'.',
      {type:'scatter',data:{datasets:ds},options:{scales:{x:{type:'linear',min:0,max:1,title:{display:true,text:'1 − Specificity (false positive rate)'}},y:{type:'linear',min:0,max:1,title:{display:true,text:'Sensitivity (true positive rate)'}}}}});
    },30)}},30);
    setStatus('ROC: '+R.res.map(r=>r.name+' AUC = '+f(r.auc,3)).join(', ')+(R.pairs.length?'; DeLong p = '+R.pairs.map(q=>f(q.p,4)).join(', '):'')+'.');
   },30);
  });
 }
 P.addAfter('aKmeans','aRoc','📈 ROC Curve & AUC…',dialog);
 const b=document.getElementById('aRoc');if(b)b.insertAdjacentHTML('beforeend',' <span class="tag">new</span>');
})();
;
/* ===== step 62 (plan A 3/20): Multiple Logistic Regression — IRLS/Newton with step-halving, Wald z/p, odds ratios + CI, LR test, McFadden/Cox-Snell/Nagelkerke R², AIC/BIC, Hosmer–Lemeshow, classification table, AUC, separation warning, probabilities & residuals to worksheet, fitted-curve + calibration plots ===== */
(function(){
 const P=window.PSX; if(!P||P.logit62) return; P.logit62=true;
 const esc=s=>String(s).replace(/</g,'&lt;');
 function inv(A){const n=A.length,M=A.map((r,i)=>[...r,...Array.from({length:n},(_,j)=>i===j?1:0)]);
  for(let c=0;c<n;c++){let p=c;for(let r=c+1;r<n;r++)if(Math.abs(M[r][c])>Math.abs(M[p][c]))p=r;if(Math.abs(M[p][c])<1e-12)return null;[M[c],M[p]]=[M[p],M[c]];const d=M[c][c];for(let j=0;j<2*n;j++)M[c][j]/=d;
   for(let r=0;r<n;r++){if(r===c)continue;const f=M[r][c];if(f)for(let j=0;j<2*n;j++)M[r][j]-=f*M[c][j]}}
  return M.map(r=>r.slice(n))}
 const sig=e=>1/(1+Math.exp(-e));
 function devOf(X,y,b){let ll=0;for(let i=0;i<y.length;i++){let e=0;for(let j=0;j<b.length;j++)e+=X[i][j]*b[j];const p=Math.min(1-1e-12,Math.max(1e-12,sig(e)));ll+=y[i]?Math.log(p):Math.log(1-p)}return{ll,dev:-2*ll}}
 /* X: n×k design matrix (intercept included by caller), y: 0/1 */
 function fit(X,y){
  const n=y.length,k=X[0].length;let b=new Array(k).fill(0),cur=devOf(X,y,b),it=0,conv=false,singular=false,Hinv=null;
  for(;it<60;it++){
   const g=new Array(k).fill(0),H=Array.from({length:k},()=>new Array(k).fill(0));
   for(let i=0;i<n;i++){let e=0;for(let j=0;j<k;j++)e+=X[i][j]*b[j];const p=sig(e),w=p*(1-p),r=y[i]-p;for(let j=0;j<k;j++){g[j]+=X[i][j]*r;for(let l=j;l<k;l++)H[j][l]+=w*X[i][j]*X[i][l]}}
   for(let j=0;j<k;j++)for(let l=0;l<j;l++)H[j][l]=H[l][j];
   const Hi=inv(H);if(!Hi){singular=true;break}Hinv=Hi;
   const step=Hi.map(r=>r.reduce((s,v,j)=>s+v*g[j],0));let t=1,nb,nd;
   for(let h=0;h<30;h++){nb=b.map((v,j)=>v+t*step[j]);nd=devOf(X,y,nb);if(nd.dev<=cur.dev+1e-10)break;t/=2}
   const dd=Math.abs(cur.dev-nd.dev);b=nb;cur=nd;if(dd<1e-9*(Math.abs(cur.dev)+.1)){conv=true;it++;break}
  }
  if(!singular){const H=Array.from({length:k},()=>new Array(k).fill(0));for(let i=0;i<n;i++){let e=0;for(let j=0;j<k;j++)e+=X[i][j]*b[j];const p=sig(e),w=p*(1-p);for(let j=0;j<k;j++)for(let l=0;l<k;l++)H[j][l]+=w*X[i][j]*X[i][l]}Hinv=inv(H);if(!Hinv)singular=true}
  const prob=X.map(r=>sig(r.reduce((s,v,j)=>s+v*b[j],0)));
  return{b,ll:cur.ll,dev:cur.dev,it,conv,singular,cov:Hinv,prob,sep:b.some(v=>Math.abs(v)>20)||prob.every(p=>p<1e-6||p>1-1e-6)};
 }
 function hl(prob,y,g){
  const idx=prob.map((_,i)=>i).sort((a,b)=>prob[a]-prob[b]),n=y.length;g=Math.min(g,Math.floor(n/5))||2;const rows=[];let chi=0;
  for(let q=0;q<g;q++){const a=Math.floor(q*n/g),e=Math.floor((q+1)*n/g),ids=idx.slice(a,e);if(!ids.length)continue;const N=ids.length,O=ids.reduce((s,i)=>s+y[i],0),E=ids.reduce((s,i)=>s+prob[i],0),pb=E/N;rows.push({N,O,E,pm:pb});const v=N*pb*(1-pb);if(v>1e-12)chi+=(O-E)*(O-E)/v}
  const df=Math.max(1,rows.length-2);return{rows,chi,df,p:P.chiP(chi,df)};
 }
 function analyse(X,y,names,hasInt,opts){
  opts=opts||{};const n=y.length,k=X[0].length,F=fit(X,y);if(F.singular)return{error:'The predictors are perfectly collinear (singular matrix). Remove a redundant column.'};
  const m=y.reduce((a,b)=>a+b,0),p0=m/n,ll0=m*Math.log(p0)+(n-m)*Math.log(1-p0),G=2*(F.ll-ll0),dfm=hasInt?k-1:k;
  const co=F.b.map((b,j)=>{const se=Math.sqrt(Math.max(0,F.cov[j][j])),z=b/se;return{name:names[j],b,se,z,p:2*(1-P.pN(Math.abs(z))),or:Math.exp(b),lo:Math.exp(b-1.959964*se),hi:Math.exp(b+1.959964*se)}});
  const r2cs=1-Math.exp(2/n*(ll0-F.ll)),r2max=1-Math.exp(2/n*ll0);
  const H=hl(F.prob,y,10);let tp=0,tn=0,fp=0,fn=0;F.prob.forEach((p,i)=>{const pr=p>=.5?1:0;if(pr&&y[i])tp++;else if(!pr&&!y[i])tn++;else if(pr)fp++;else fn++});
  const roc=P.rocCompute?P.rocCompute([{name:'p',s:F.prob}],y,{dir:'high'}).res[0]:null;
  return{F,co,n,m,ll0,G,dfm,pLR:dfm>0?P.chiP(G,dfm):NaN,mcf:1-F.ll/ll0,r2cs,r2n:r2max>0?r2cs/r2max:NaN,aic:-2*F.ll+2*k,bic:-2*F.ll+k*Math.log(n),H,tp,tn,fp,fn,auc:roc?roc.auc:NaN,aucLo:roc?roc.lo:NaN,aucHi:roc?roc.hi:NaN};
 }
 P.logitFit=analyse;
 function dialog(){
  const nc=columns.map((c,i)=>({i,v:P.num(c)})).filter(o=>o.v.filter(isFinite).length>=8);
  if(columns.length<2||nc.length<1)return setStatus('Logistic regression needs a 0/1 response column and at least one numeric predictor.');
  let defY=columns.findIndex((c,i)=>{const s=new Set(c.values.map(v=>String(v??'').trim()).filter(x=>x!==''));return s.size===2});if(defY<0)defY=columns.length-1;
  showPrompt('Logistic Regression','<label>Response column (two classes)<br><select id="lgY" style="width:100%">'+P.opts(defY)+'</select></label><br><br><label>Positive (event) class <input id="lgP" class="num" style="width:90px" value="1"></label><br><br>'
   +'<div class="small" style="margin-bottom:4px">Predictors (numeric columns):</div><div style="max-height:130px;overflow:auto;border:1px solid #ccc;padding:4px">'+nc.map((o,n)=>'<label style="display:block"><input type="checkbox" class="lgC" value="'+o.i+'"'+(o.i!==defY&&n<2?' checked':'')+'> '+P.cn(columns[o.i])+'</label>').join('')+'</div><br>'
   +'<label><input type="checkbox" id="lgI" checked> Include intercept</label><br><label><input type="checkbox" id="lgW"> Write predicted probability and deviance residual to the worksheet</label>',()=>{
   const yi=+lgY.value,xi=[...document.querySelectorAll('.lgC:checked')].map(x=>+x.value).filter(i=>i!==yi);if(!xi.length)return setStatus('Select at least one predictor (other than the response).');
   const raw=columns[yi].values.map(v=>String(v??'').trim()),set=[...new Set(raw.filter(x=>x!==''))];if(set.length!==2)return setStatus('The response must have exactly two distinct values (found '+set.length+').');
   const pin=String(lgP.value).trim();let pos=set.includes(pin)?pin:null,note='';if(!pos){const nums=set.every(x=>isFinite(Number(x)));pos=set.slice().sort((a,b)=>nums?Number(a)-Number(b):a.localeCompare(b))[1];note='Positive class "'+esc(pin)+'" not found — using "'+esc(pos)+'". '}
   const cols=xi.map(i=>P.num(columns[i])),N=raw.length,keep=[];for(let r=0;r<N;r++)if(raw[r]!==''&&cols.every(c=>isFinite(c[r])))keep.push(r);
   const hasInt=lgI.checked,wr=lgW.checked,y=keep.map(r=>raw[r]===pos?1:0),X=keep.map(r=>[...(hasInt?[1]:[]),...cols.map(c=>c[r])]),names=[...(hasInt?['Intercept']:[]),...xi.map(i=>String(columns[i].longName||columns[i].name))];
   const m=y.reduce((a,b)=>a+b,0);if(m<3||keep.length-m<3)return setStatus('Need at least 3 events and 3 non-events (found '+m+' / '+(keep.length-m)+').');
   if(keep.length<=names.length+1)return setStatus('Too few cases ('+keep.length+') for '+names.length+' parameters.');
   setTimeout(()=>{
    const R=analyse(X,y,names,hasInt),f=P.f;if(R.error){setStatus(R.error);return showStub('Logistic regression',"<p>"+R.error+"</p>")}
    if(wr){const pr=Array(N).fill(NaN),dr=Array(N).fill(NaN);keep.forEach((r,i)=>{const p=Math.min(1-1e-12,Math.max(1e-12,R.F.prob[i]));pr[r]=R.F.prob[i];dr[r]=(y[i]?1:-1)*Math.sqrt(-2*(y[i]?Math.log(p):Math.log(1-p)))});P.addCol('P('+pos+')',pr);P.addCol('Deviance resid',dr)}
    const th='border:1px solid #bbb;padding:3px 6px;background:#eef2f8;text-align:left',td='border:1px solid #ddd;padding:3px 6px',head=a=>'<tr>'+a.map(h=>'<th style="'+th+'">'+h+'</th>').join('')+'</tr>';
    const warn=(R.F.sep?'<div style="background:#fff3cd;border:1px solid #e0c36a;padding:4px 6px;margin:4px 0;font-size:12px">⚠ Possible complete or quasi-complete separation — some estimates are very large and unreliable. Remove or combine predictors, or collect more data.</div>':'')+(R.F.conv?'':'<div style="background:#fff3cd;border:1px solid #e0c36a;padding:4px 6px;margin:4px 0;font-size:12px">⚠ Did not fully converge in 60 iterations.</div>');
    const h='<div class="small">'+R.n+' cases ('+R.m+' events of "'+esc(pos)+'", '+(R.n-R.m)+' others). '+note+'Newton–Raphson converged in '+R.F.it+' iterations.</div>'+warn
     +'<div style="max-height:38vh;overflow:auto"><table style="border-collapse:collapse;font-size:12px;width:100%;margin-top:6px">'+head(['Term','Coef','SE','z','p','Odds ratio','95% CI (OR)'])
     +R.co.map(c=>'<tr><td style="'+td+'">'+esc(c.name)+'</td><td style="'+td+'">'+f(c.b,4)+'</td><td style="'+td+'">'+f(c.se,4)+'</td><td style="'+td+'">'+f(c.z,3)+'</td><td style="'+td+'">'+(c.p<.05?'<b>'+f(c.p,5)+'</b>':f(c.p,5))+'</td><td style="'+td+'">'+f(c.or,4)+'</td><td style="'+td+'">'+f(c.lo,3)+' – '+f(c.hi,3)+'</td></tr>').join('')+'</table>'
     +'<table style="border-collapse:collapse;font-size:12px;margin-top:8px">'+head(['Model fit','Value'])+[['Log-likelihood',f(R.F.ll,4)],['Null log-likelihood',f(R.ll0,4)],['Residual deviance',f(R.F.dev,4)+' (df '+(R.n-R.co.length)+')'],['LR χ² (model vs null)',R.dfm>0?f(R.G,4)+', df '+R.dfm+', p = '+f(R.pLR,5):'—'],['McFadden R²',f(R.mcf,4)],['Cox–Snell R²',f(R.r2cs,4)],['Nagelkerke R²',f(R.r2n,4)],['AIC / BIC',f(R.aic,3)+' / '+f(R.bic,3)],['Hosmer–Lemeshow',"χ² = "+f(R.H.chi,3)+', df '+R.H.df+', p = '+f(R.H.p,4)+(R.H.p<.05?' (poor calibration)':'')],['AUC',f(R.auc,4)+' ['+f(R.aucLo,3)+', '+f(R.aucHi,3)+']']].map(r=>'<tr><td style="'+td+'">'+r[0]+'</td><td style="'+td+'">'+r[1]+'</td></tr>').join('')+'</table>'
     +'<table style="border-collapse:collapse;font-size:12px;margin-top:8px">'+head(['Classification (cutoff 0.5)','Pred. event','Pred. non-event'])+'<tr><td style="'+td+'">Actual event</td><td style="'+td+'">'+R.tp+'</td><td style="'+td+'">'+R.fn+'</td></tr><tr><td style="'+td+'">Actual non-event</td><td style="'+td+'">'+R.fp+'</td><td style="'+td+'">'+R.tn+'</td></tr></table>'
     +'<div class="small" style="margin-top:4px">Accuracy '+f((R.tp+R.tn)/R.n,3)+', sensitivity '+f(R.tp/(R.tp+R.fn),3)+', specificity '+f(R.tn/(R.tn+R.fp),3)+'.</div></div>'
     +'<div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap"><button class="btn" id="lgCal">Calibration plot</button>'+(xi.length===1?'<button class="btn" id="lgCurve">Fitted curve</button>':'')+'</div>'
     +(wr?'<div class="small" style="margin-top:4px;color:#555">Predicted probabilities and deviance residuals were written as new columns.</div>':'');
    showStub('Logistic regression result',h);
    setTimeout(()=>{
     const cb=document.getElementById('lgCal'),cv=document.getElementById('lgCurve'),close=fn=>()=>{document.getElementById('stubModal').classList.remove('show');setTimeout(fn,30)};
     if(cb)cb.onclick=close(()=>P.chart('Calibration (Hosmer–Lemeshow groups)','Each point is a group of cases with similar predicted risk: mean predicted probability (x) vs observed event rate (y). Points on the dashed line indicate good calibration.',{type:'scatter',data:{datasets:[{label:'Observed vs predicted',data:R.H.rows.map(r=>({x:r.pm,y:r.O/r.N})),showLine:true,borderColor:'#1f77b4',backgroundColor:'#1f77b4',pointRadius:5},{label:'Perfect',data:[{x:0,y:0},{x:1,y:1}],showLine:true,borderColor:'#888',borderDash:[6,4],pointRadius:0}]},options:{scales:{x:{type:'linear',min:0,max:1,title:{display:true,text:'Mean predicted probability'}},y:{type:'linear',min:0,max:1,title:{display:true,text:'Observed event rate'}}}}}));
     if(cv)close(()=>{})&&(cv.onclick=close(()=>{const xs=X.map(r=>r[r.length-1]),lo=__psMin([...xs]),hi=__psMax([...xs]),b=R.F.b,line=[];for(let q=0;q<=100;q++){const x=lo+(hi-lo)*q/100;line.push({x,y:sig(hasInt?b[0]+b[1]*x:b[0]*x)})}
      P.chart('Fitted logistic curve','Observed 0/1 outcomes (dots) and the fitted probability P(event | '+esc(names[names.length-1])+').',{type:'scatter',data:{datasets:[{label:'Observed',data:xs.map((x,i)=>({x,y:y[i]})),backgroundColor:'#1f77b480',borderColor:'#1f77b4',pointRadius:3},{label:'Fitted probability',data:line,showLine:true,borderColor:'#d62728',pointRadius:0,borderWidth:2}]},options:{scales:{x:{type:'linear',title:{display:true,text:names[names.length-1]}},y:{type:'linear',min:-.05,max:1.05,title:{display:true,text:'P(event)'}}}}})}));
    },30);
    setStatus('Logistic regression: '+R.n+' cases, LR χ² = '+f(R.G,3)+(R.dfm>0?', p = '+f(R.pLR,4):'')+', AUC = '+f(R.auc,3)+', Nagelkerke R² = '+f(R.r2n,3)+'.');
   },30);
  });
 }
 P.addAfter('aRoc','aLogitReg','🧮 Logistic Regression (multiple)…',dialog);
 const b=document.getElementById('aLogitReg');if(b)b.insertAdjacentHTML('beforeend',' <span class="tag">new</span>');
})();
;
/* ===== step 63 (plan A 4/20): Hierarchical Clustering & Dendrogram — single/complete/average/Ward linkage (Lance–Williams, nearest-neighbour cache), Euclidean/Manhattan/correlation distance, cluster rows or columns, cophenetic correlation, cut by k with colour-coded dendrogram, merge-height table, labels to worksheet, PNG export ===== */
(function(){
 const P=window.PSX; if(!P||P.hc63) return; P.hc63=true;
 const esc=s=>String(s).replace(/</g,'&lt;');
 const COL=['#1f77b4','#d62728','#2ca02c','#ff7f0e','#9467bd','#8c564b','#e377c2','#17becf','#bcbd22','#7f7f7f'];
 function distMatrix(V,metric){
  const n=V.length,m=V[0].length,D=new Float64Array(n*n);
  let Z=V;if(metric==='corr'){Z=V.map(v=>{const mu=v.reduce((a,b)=>a+b,0)/m;let ss=0;for(const x of v)ss+=(x-mu)*(x-mu);const s=Math.sqrt(ss)||1;return v.map(x=>(x-mu)/s)})}
  for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){let s=0;const a=Z[i],b=Z[j];
   if(metric==='man')for(let k=0;k<m;k++)s+=Math.abs(a[k]-b[k]);
   else if(metric==='corr'){for(let k=0;k<m;k++)s+=a[k]*b[k];s=1-s}
   else{for(let k=0;k<m;k++){const t=a[k]-b[k];s+=t*t}s=Math.sqrt(s)}
   D[i*n+j]=D[j*n+i]=s}
  return D;
 }
 function linkage(D0,n,method){
  const ward=method==='ward',d=new Float64Array(D0.length);for(let i=0;i<D0.length;i++)d[i]=ward?D0[i]*D0[i]:D0[i];
  const size=new Int32Array(n).fill(1),id=new Int32Array(n),act=new Uint8Array(n).fill(1),nn=new Int32Array(n),nd=new Float64Array(n);
  for(let i=0;i<n;i++)id[i]=i;
  const findNN=i=>{let b=-1,bd=Infinity;const r=i*n;for(let j=0;j<n;j++){if(j===i||!act[j])continue;const v=d[r+j];if(v<bd){bd=v;b=j}}nn[i]=b;nd[i]=bd};
  for(let i=0;i<n;i++)findNN(i);
  const merges=[];
  for(let s=0;s<n-1;s++){
   let a=-1,bd=Infinity;for(let i=0;i<n;i++)if(act[i]&&nd[i]<bd){bd=nd[i];a=i}
   const b=nn[a],h=bd,na=size[a],nb=size[b];
   for(let k=0;k<n;k++){if(!act[k]||k===a||k===b)continue;const dak=d[a*n+k],dbk=d[b*n+k],nk=size[k];let v;
    if(method==='single')v=Math.min(dak,dbk);else if(method==='complete')v=Math.max(dak,dbk);else if(method==='average')v=(na*dak+nb*dbk)/(na+nb);
    else v=((na+nk)*dak+(nb+nk)*dbk-nk*h)/(na+nb+nk);
    d[a*n+k]=d[k*n+a]=v}
   act[b]=0;size[a]=na+nb;
   merges.push({a:Math.min(id[a],id[b]),b:Math.max(id[a],id[b]),h:ward?Math.sqrt(Math.max(0,h)):h,size:na+nb});id[a]=n+s;
   for(let k=0;k<n;k++){if(!act[k]||k===a)continue;if(nn[k]===a||nn[k]===b)findNN(k);else{const v=d[k*n+a];if(v<nd[k]){nd[k]=v;nn[k]=a}}}
   if(s<n-2)findNN(a);
  }
  return merges;
 }
 function leafOrder(merges,n){
  const out=[],st=[2*n-2];while(st.length){const x=st.pop();if(x<n)out.push(x);else{const m=merges[x-n];st.push(m.b);st.push(m.a)}}return out;
 }
 function cut(merges,n,k){
  const par=Array.from({length:2*n-1},(_,i)=>i),find=x=>{while(par[x]!==x){par[x]=par[par[x]];x=par[x]}return x};
  for(let s=0;s<n-k;s++){const m=merges[s];par[find(m.a)]=n+s;par[find(m.b)]=n+s}
  const order=leafOrder(merges,n),map=new Map(),lab=new Array(n);let c=0;
  order.forEach(i=>{const r=find(i);if(!map.has(r))map.set(r,c++);lab[i]=map.get(r)});
  return lab;
 }
 function cophenetic(merges,n){
  const mem=Array.from({length:2*n-1},()=>null);for(let i=0;i<n;i++)mem[i]=[i];
  const C=new Float64Array(n*(n-1)/2),ix=(i,j)=>i<j?i*n-(i*(i+1))/2+(j-i-1):j*n-(j*(j+1))/2+(i-j-1);
  merges.forEach((m,s)=>{const A=mem[m.a],B=mem[m.b];for(const x of A)for(const y of B)C[ix(x,y)]=m.h;mem[n+s]=A.concat(B);mem[m.a]=mem[m.b]=null});
  return{C,ix};
 }
 function corr(a,b){const n=a.length;let ma=0,mb=0;for(let i=0;i<n;i++){ma+=a[i];mb+=b[i]}ma/=n;mb/=n;let s=0,sa=0,sb=0;for(let i=0;i<n;i++){const x=a[i]-ma,y=b[i]-mb;s+=x*y;sa+=x*x;sb+=y*y}return s/Math.sqrt(sa*sb)}
 function run(V,metric,method){
  const n=V.length,D=distMatrix(V,metric),merges=linkage(D,n,method),{C,ix}=cophenetic(merges,n);
  const o=new Float64Array(C.length);for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)o[ix(i,j)]=D[i*n+j];
  return{n,merges,order:leafOrder(merges,n),ccc:corr(C,o)};
 }
 P.hcRun=run;P.hcCut=cut;
 function draw(cv,R,names,k){
  const n=R.n,rowH=Math.max(4,Math.min(18,Math.floor(16000/n))),labels=n<=220&&rowH>=9,padL=labels?Math.min(160,8+7*__psMax([...names.map(s=>s.length)])):10,W=640,padR=14,padT=10,padB=26,H=padT+padB+n*rowH;
  const dpr=window.devicePixelRatio||1;cv.width=W*dpr;cv.height=H*dpr;cv.style.width=W+'px';cv.style.height=H+'px';
  const _hcDk=document.documentElement.dataset.theme==='dark'||document.body.getAttribute('data-theme')==='dark';
  const g=cv.getContext('2d');g.setTransform(dpr,0,0,dpr,0,0);g.fillStyle=_hcDk?'#181e27':'#fff';g.fillRect(0,0,W,H);
  const lab=cut(R.merges,n,k),hmax=R.merges[n-2].h||1,pw=W-padL-padR,X=h=>padL+h/hmax*pw;
  const yPos=new Float64Array(2*n-1),colr=new Array(2*n-1),pos=new Array(n);R.order.forEach((leaf,i)=>pos[leaf]=i);
  for(let i=0;i<n;i++){yPos[i]=padT+pos[i]*rowH+rowH/2;colr[i]=lab[i]}
  const hOf=i=>i<n?0:R.merges[i-n].h;g.lineWidth=1.4;
  R.merges.forEach((m,s)=>{const id=n+s,ya=yPos[m.a],yb=yPos[m.b];yPos[id]=(ya+yb)/2;
   const same=colr[m.a]===colr[m.b]&&colr[m.a]!==-1;colr[id]=same?colr[m.a]:-1;
   g.strokeStyle=same?COL[colr[m.a]%10]:(_hcDk?'#94a3b8':'#555');g.beginPath();g.moveTo(X(hOf(m.a)),ya);g.lineTo(X(m.h),ya);g.lineTo(X(m.h),yb);g.lineTo(X(hOf(m.b)),yb);g.stroke()});
  if(k>1&&k<n){const hc=(R.merges[n-k-1].h+R.merges[n-k].h)/2;g.strokeStyle='#d62728';g.setLineDash([5,4]);g.beginPath();g.moveTo(X(hc),padT);g.lineTo(X(hc),H-padB);g.stroke();g.setLineDash([])}
  g.fillStyle=_hcDk?'#e2e8f0':'#222';g.font='11px system-ui,sans-serif';g.textBaseline='middle';
  if(labels){g.textAlign='right';R.order.forEach((leaf,i)=>{g.fillStyle=COL[lab[leaf]%10];g.fillText(names[leaf].slice(0,24),padL-5,padT+i*rowH+rowH/2)})}
  g.fillStyle=_hcDk?'#cbd5e1':'#333';g.textAlign='center';g.textBaseline='top';const ticks=5;g.strokeStyle=_hcDk?'#64748b':'#999';g.lineWidth=1;g.beginPath();g.moveTo(padL,H-padB+2);g.lineTo(padL+pw,H-padB+2);g.stroke();
  for(let t=0;t<=ticks;t++){const h=hmax*t/ticks,x=X(h);g.beginPath();g.moveTo(x,H-padB+2);g.lineTo(x,H-padB+6);g.stroke();g.fillText(P.f(h,3),x,H-padB+8)}
  return lab;
 }
 function dialog(){
  const nc=columns.map((c,i)=>({i,v:P.num(c)})).filter(o=>o.v.filter(isFinite).length>=4);
  if(nc.length<2)return setStatus('Hierarchical clustering needs at least 2 numeric columns.');
  showPrompt('Hierarchical Clustering','<label>Cluster <select id="hcMode"><option value="rows">Rows (observations) using the variables below</option><option value="cols">Columns (variables) by similarity</option></select></label><br><br>'
   +'<div class="small" style="margin-bottom:4px">Variables (numeric columns):</div><div style="max-height:120px;overflow:auto;border:1px solid #ccc;padding:4px">'+nc.map((o,i)=>'<label style="display:block"><input type="checkbox" class="hcC" value="'+o.i+'" checked> '+P.cn(columns[o.i])+'</label>').join('')+'</div><br>'
   +'<div style="display:flex;gap:10px;flex-wrap:wrap"><label>Linkage <select id="hcM"><option value="ward">Ward</option><option value="average">Average (UPGMA)</option><option value="complete">Complete</option><option value="single">Single</option></select></label>'
   +'<label>Distance <select id="hcD"><option value="euc">Euclidean</option><option value="man">Manhattan</option><option value="corr">1 − Pearson r</option></select></label>'
   +'<label>Clusters k <input id="hcK0" class="num" type="number" min="1" max="50" value="3" style="width:60px"></label></div><br>'
   +'<label>Row labels <select id="hcLb">'+P.opts(-1,'(row number)')+'</select></label><br><label><input type="checkbox" id="hcS" checked> Standardize variables (rows mode, recommended)</label>',()=>{
   const ci=[...document.querySelectorAll('.hcC:checked')].map(x=>+x.value),mode=hcMode.value,method=hcM.value;let metric=hcD.value;
   if(ci.length<2)return setStatus('Select at least 2 variables.');
   if(method==='ward'&&metric!=='euc'){metric='euc'}
   const cols=ci.map(i=>P.num(columns[i])),N=__psMax([...cols.map(c=>c.length)]),keep=[];for(let r=0;r<N;r++)if(cols.every(c=>isFinite(c[r])))keep.push(r);
   const std=hcS.checked,lbi=+hcLb.value;let V,names;
   if(mode==='rows'){
    if(keep.length<3)return setStatus('Need at least 3 complete rows.');if(keep.length>1500)return setStatus('Row clustering is limited to 1500 rows (found '+keep.length+'). Bin or sample the data first.');
    const mu=cols.map(c=>keep.reduce((s,r)=>s+c[r],0)/keep.length),sd=cols.map((c,j)=>std?Math.sqrt(keep.reduce((s,r)=>s+(c[r]-mu[j])**2,0)/(keep.length-1))||1:1);
    V=keep.map(r=>cols.map((c,j)=>std?(c[r]-mu[j])/sd[j]:c[r]));names=keep.map(r=>lbi>=0?String(columns[lbi].values[r]??''):'Row '+(r+1));
   }else{
    if(keep.length<4)return setStatus('Need at least 4 complete rows to cluster variables.');if(metric==='euc'&&method!=='ward'){}
    V=cols.map(c=>keep.map(r=>c[r]));names=ci.map(i=>String(columns[i].longName||columns[i].name));
   }
   const k0=Math.max(1,Math.min(+hcK0.value||3,V.length));
   setTimeout(()=>{
    const R=run(V,metric,method),f=P.f,n=R.n;let k=Math.min(k0,n),lab=null;
    const html=()=>'<div class="small">'+n+' '+(mode==='rows'?'rows':'variables')+', '+esc(method)+' linkage, '+(metric==='euc'?'Euclidean':metric==='man'?'Manhattan':'1 − Pearson r')+' distance'+(method==='ward'&&hcD.value!=='euc'?' (Ward requires Euclidean)':'')+'. Cophenetic correlation = <b>'+f(R.ccc,4)+'</b> (closer to 1 = dendrogram preserves distances better).</div>'
     +'<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:6px 0"><label>k <input id="hcK" class="num" type="number" min="1" max="'+Math.min(n,50)+'" value="'+k+'" style="width:60px"></label><button class="btn" id="hcUpd">Update cut</button>'+(mode==='rows'?'<button class="btn" id="hcWr">Write cluster column</button>':'')+'<button class="btn" id="hcPng">Save PNG</button></div>'
     +'<div id="hcInfo" class="small" style="margin-bottom:4px"></div><div style="max-height:46vh;overflow:auto;border:1px solid var(--line,#ccc);background:var(--card,#fff)"><canvas id="hcCv" role="img" aria-label="Dendrogram"></canvas></div>'
     +'<div class="small" style="margin-top:6px"><b>Last merge heights</b> (a large jump suggests a natural cut): '+R.merges.slice(-8).map((m,i)=>'k='+(Math.min(8,n-1)-i+1)+'→'+(Math.min(8,n-1)-i)+': '+f(m.h,3)).join(' · ')+'</div>';
    const refresh=()=>{
     k=Math.max(1,Math.min(n,Math.round(+document.getElementById('hcK').value)||1));lab=draw(document.getElementById('hcCv'),R,names,k);
     const sz=new Array(k).fill(0);lab.forEach(l=>sz[l]++);
     document.getElementById('hcInfo').innerHTML='Cut into <b>'+k+'</b> cluster'+(k>1?'s':'')+': '+sz.map((s,i)=>'<span style="color:'+COL[i%10]+';font-weight:bold">C'+(i+1)+'</span> n='+s).join(', ')+(mode==='cols'?'<br>'+sz.map((s,i)=>'<b style="color:'+COL[i%10]+'">C'+(i+1)+'</b>: '+lab.map((l,j)=>l===i?esc(names[j]):null).filter(Boolean).join(', ')).join('<br>'):'');
     setStatus('Hierarchical clustering: k = '+k+', cophenetic r = '+f(R.ccc,3)+'.');
    };
    showStub('Hierarchical clustering',html());
    setTimeout(()=>{
     refresh();document.getElementById('hcUpd').onclick=refresh;document.getElementById('hcK').onkeydown=e=>{if(e.key==='Enter'){e.stopPropagation();e.preventDefault();refresh()}};
     const w=document.getElementById('hcWr');if(w)w.onclick=()=>{const out=Array(columns[0].values.length>numRows?columns[0].values.length:numRows).fill('');keep.forEach((r,i)=>out[r]=lab[i]+1);P.addCol('Cluster (k='+k+', '+method+')',out);setStatus('Cluster labels (k = '+k+') written as a new column.')};
     document.getElementById('hcPng').onclick=()=>{triggerDownload(document.getElementById('hcCv').toDataURL('image/png'),'dendrogram_k'+k+'.png')};
    },40);
   },30);
  });
 }
 P.addAfter('aKmeans','aHclust','🌳 Hierarchical Clustering & Dendrogram…',dialog);
 const b=document.getElementById('aHclust');if(b)b.insertAdjacentHTML('beforeend',' <span class="tag">new</span>');
})();
