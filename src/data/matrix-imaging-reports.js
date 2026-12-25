(function(){
 const P=window.PSX=window.PSX||{};
 P.num=c=>{const ex=window._excludedRowIndices;return(c&&c.values||[]).map((v,r)=>{if(ex&&ex.has&&ex.has(r))return NaN;const t=String(v??'').trim();return t===''?NaN:Number(t)})};P.xyPairs=(xc,yc)=>{const ex=window._excludedRowIndices,xr=xc&&xc.values||[],yr=yc&&yc.values||[],n=Math.min(xr.length,yr.length),x=[],y=[];for(let r=0;r<n;r++){if(ex&&ex.has&&ex.has(r))continue;const a=String(xr[r]??'').trim(),b=String(yr[r]??'').trim();if(a===''||b==='')continue;const xv=Number(a),yv=Number(b);if(isFinite(xv)&&isFinite(yv)){x.push(xv);y.push(yv)}}return{x,y}};
 P.cn=c=>(c.longName&&c.longName!==c.name)?c.name+' – '+c.longName:c.name;
 P.opts=(sel,none)=>(none?'<option value="-1">'+none+'</option>':'')+columns.map((c,i)=>'<option value="'+i+'"'+(i===sel?' selected':'')+'>'+P.cn(c)+'</option>').join('');
 P.f=(x,d=4)=>(typeof x!=='number'||!isFinite(x))?'—':(Math.abs(x)>=1e5||(x!==0&&Math.abs(x)<1e-3))?x.toExponential(3):String(+x.toFixed(d));
 P.table=(title,head,rows,note)=>showPrompt(title,'<div style="max-height:60vh;overflow:auto"><table class="rpt" style="border-collapse:collapse;font-size:12px;width:100%"><tr>'+head.map(h=>'<th style="border:1px solid #bbb;padding:3px 6px;background:#eef2f8;text-align:left">'+h+'</th>').join('')+'</tr>'+rows.map(r=>'<tr>'+r.map(x=>'<td style="border:1px solid #ddd;padding:3px 6px">'+x+'</td>').join('')+'</tr>').join('')+'</table></div>'+(note?'<div class="small" style="margin-top:6px">'+note+'</div>':''),()=>{});
 P.chart=(title,note,cfg)=>{showPrompt(title,'<div style="position:relative;width:min(620px,84vw);height:320px"><canvas id="psxCv"></canvas></div>'+(note?'<div class="small" style="margin-top:6px">'+note+'</div>':''),()=>{});
  setTimeout(()=>{const cv=document.getElementById('psxCv');if(!cv||!window.Chart)return;cfg.options=Object.assign({responsive:true,maintainAspectRatio:false,animation:false},cfg.options||{});cfg.options.plugins=Object.assign({annotationsPlugin:false},cfg.options.plugins||{});const o=Chart.getChart(cv);if(o)o.destroy();new Chart(cv,cfg)},40)};
 P.addCol=(name,vals,type)=>{snapshotState();const i=columns.length;columns.push({name:colLetter(i),longName:name,type:type||'Y',values:vals.map(v=>typeof v==='number'?(isFinite(v)?String(+v.toPrecision(10)):''):String(v))});if(vals.length>numRows){numRows=vals.length;columns.forEach(c=>{while(c.values.length<numRows)c.values.push('')})}renderSheet();scheduleAutosave();return columns[i]};
 P.hook=(id,fn)=>{const b=document.getElementById(id);if(!b)return;b.onclick=fn;b.querySelectorAll('.tag').forEach(t=>{if(t.textContent.trim()==='stub'){t.textContent='new';}})};
 /* special functions */
 P.lgamma=x=>{const c=[76.18009172947146,-86.50532032941677,24.01409824083091,-1.231739572450155,.1208650973866179e-2,-.5395239384953e-5];let y=x,t=x+5.5;t-=(x+.5)*Math.log(t);let s=1.000000000190015;for(const k of c)s+=k/++y;return -t+Math.log(2.5066282746310005*s/x)};
 P.gammaQ=(a,x)=>{if(x<=0)return 1;if(x<a+1){let s=1/a,d=s,n=a;for(let i=0;i<300;i++){n++;d*=x/n;s+=d;if(Math.abs(d)<Math.abs(s)*1e-14)break}return 1-s*Math.exp(-x+a*Math.log(x)-P.lgamma(a))}
  let b=x+1-a,c=1e300,d=1/b,h=d;for(let i=1;i<300;i++){const an=-i*(i-a);b+=2;d=an*d+b;if(Math.abs(d)<1e-300)d=1e-300;c=b+an/c;if(Math.abs(c)<1e-300)c=1e-300;d=1/d;const de=d*c;h*=de;if(Math.abs(de-1)<1e-14)break}return Math.exp(-x+a*Math.log(x)-P.lgamma(a))*h};
 P.chiP=(x,df)=>P.gammaQ(df/2,x/2);
 P.Phi=z=>1-.5*P.gammaQ(.5,z*z/2)*(z>=0?1:-1)+(z>=0?0:0)-(z>=0?0:1)*0;
 P.pN=z=>{const q=.5*P.gammaQ(.5,z*z/2);return z>=0?1-q:q};
 /* Kaplan–Meier */
 P.km=(t,e)=>{const d=t.map((x,i)=>({t:x,e:e[i]})).filter(r=>isFinite(r.t)&&(r.e===0||r.e===1)).sort((a,b)=>a.t-b.t);
  let n=d.length,S=1,gw=0,rows=[{t:0,n,d:0,c:0,S:1,lo:1,hi:1}],i=0;const N=n;
  while(i<d.length){const tt=d[i].t;let dd=0,cc=0;while(i<d.length&&d[i].t===tt){d[i].e?dd++:cc++;i++}
   if(dd){S*=1-dd/n;gw+=n>dd?dd/(n*(n-dd)):0;const se=S*Math.sqrt(gw);rows.push({t:tt,n,d:dd,c:cc,S,lo:Math.max(0,S-1.96*se),hi:Math.min(1,S+1.96*se)})}
   else rows.push({t:tt,n,d:0,c:cc,S,lo:rows[rows.length-1].lo,hi:rows[rows.length-1].hi,cens:1});
   n-=dd+cc}
  const med=(rows.find(r=>r.S<=.5)||{}).t;return{rows,N,events:d.filter(r=>r.e).length,median:med,data:d}};
 P.logrank=gs=>{const ts=[...new Set(gs.flatMap(g=>g.data.filter(r=>r.e).map(r=>r.t)))].sort((a,b)=>a-b),k=gs.length;if(k<2)return null;
  const O=new Array(k).fill(0),E=new Array(k).fill(0),V=Array.from({length:k},()=>new Array(k).fill(0));
  for(const t of ts){const n=gs.map(g=>g.data.filter(r=>r.t>=t).length),d=gs.map(g=>g.data.filter(r=>r.t===t&&r.e).length),N=n.reduce((a,b)=>a+b,0),D=d.reduce((a,b)=>a+b,0);if(N<2)continue;
   for(let i=0;i<k;i++){O[i]+=d[i];E[i]+=D*n[i]/N;for(let j=0;j<k;j++)V[i][j]+=D*(n[i]/N)*((i===j?1:0)-n[j]/N)*(N-D)/(N-1)}}
  const m=k-1,A=V.slice(0,m).map(r=>r.slice(0,m)),b=O.slice(0,m).map((o,i)=>o-E[i]);
  const M=A.map((r,i)=>[...r,b[i]]);for(let c=0;c<m;c++){let p=c;for(let r=c+1;r<m;r++)if(Math.abs(M[r][c])>Math.abs(M[p][c]))p=r;if(Math.abs(M[p][c])<1e-12)return null;[M[c],M[p]]=[M[p],M[c]];for(let r=0;r<m;r++){if(r===c)continue;const f=M[r][c]/M[c][c];for(let q=c;q<=m;q++)M[r][q]-=f*M[c][q]}}
  const x=M.map((r,i)=>r[m]/r[i]);const chi=b.reduce((s,v,i)=>s+v*x[i],0);return{chi,df:m,p:P.chiP(chi,m),O,E}};
 const COL=['#3366cc','#d9381e','#2a9d4a','#f08a00','#8a4fd0','#0e9aa7'];
 function survival(){
  if(columns.length<2) return setStatus('Survival analysis needs a time column and an event column (1 = event, 0 = censored).');
  showPrompt('Kaplan–Meier Survival Analysis','<label>Time column<br><select id="svT" style="width:100%">'+P.opts(0)+'</select></label><br><br><label>Event column (1 = event, 0 = censored)<br><select id="svE" style="width:100%">'+P.opts(1)+'</select></label><br><br><label>Group column (optional)<br><select id="svG" style="width:100%">'+P.opts(-1,'— none —')+'</select></label>',()=>{
   const ti=+svT.value,ei=+svE.value,gi=+svG.value;if(ti===ei)return setStatus('Time and event columns must differ.');
   const T=P.num(columns[ti]),E=P.num(columns[ei]).map(v=>v===1?1:v===0?0:NaN),G=gi>=0?columns[gi].values.map(v=>String(v??'').trim()):null;
   const keys=G?[...new Set(G.filter((g,i)=>g!==''&&isFinite(T[i])&&isFinite(E[i])))]:['All'];
   if(!keys.length) return setStatus('No valid rows (need numeric time and event 0/1).');
   const gs=keys.map(k=>{const idx=T.map((_,i)=>i).filter(i=>(G?G[i]===k:true)&&isFinite(T[i])&&isFinite(E[i]));const r=P.km(idx.map(i=>T[i]),idx.map(i=>E[i]));r.key=k;return r});
   const lr=G&&gs.length>1?P.logrank(gs):null;
   setTimeout(()=>{
    const ds=gs.map((g,i)=>({label:g.key+' (n='+g.N+')',data:g.rows.map(r=>({x:r.t,y:r.S})),stepped:'before',showLine:true,borderColor:COL[i%6],backgroundColor:COL[i%6],pointRadius:0,borderWidth:2,fill:false}));
    gs.forEach((g,i)=>{ds.push({label:'',data:g.rows.filter(r=>r.cens).map(r=>({x:r.t,y:r.S})),showLine:false,pointStyle:'crossRot',pointRadius:5,borderColor:COL[i%6],backgroundColor:COL[i%6]})});
    P.chart('Kaplan–Meier Curves'+(lr?'  (log-rank p = '+P.f(lr.p)+')':''),'Step curves = survival probability; × = censored. Median survival: '+gs.map(g=>g.key+' = '+(g.median!=null?P.f(g.median):'not reached')).join(', ')+'.',
     {type:'scatter',data:{datasets:ds},options:{scales:{x:{title:{display:true,text:columns[ti].longName||columns[ti].name},min:0},y:{title:{display:true,text:'Survival probability'},min:0,max:1}},plugins:{legend:{labels:{filter:l=>l.text!==''}}}}});
    window._psxKM={groups:gs,logrank:lr};
   },60);
   setStatus('Kaplan–Meier: '+gs.length+' group(s), '+gs.reduce((a,g)=>a+g.N,0)+' subjects'+(lr?', log-rank p = '+P.f(lr.p):'')+'. Use Analysis ▸ Survival Table to see the numbers.');
  });
 }
 function survTable(){const r=window._psxKM;if(!r)return setStatus('Run Survival Analysis first.');
  const rows=[];r.groups.forEach(g=>g.rows.filter(x=>x.d).forEach(x=>rows.push([g.key,P.f(x.t),x.n,x.d,x.c,P.f(x.S),P.f(x.lo)+' – '+P.f(x.hi)])));
  P.table('Survival Table (Kaplan–Meier)',['Group','Time','At risk','Events','Censored','S(t)','95% CI'],rows,(r.logrank?'Log-rank χ² = '+P.f(r.logrank.chi)+', df = '+r.logrank.df+', p = '+P.f(r.logrank.p)+'. ':'')+'Greenwood standard errors.')}
 P.hook('aSurvival',survival);
 const a=document.getElementById('aSurvival');
 if(a&&!document.getElementById('aSurvTable')){const b=document.createElement('button');b.id='aSurvTable';b.textContent='📋 Survival Table (last run)';b.onclick=survTable;a.after(b)}
})();
;
(function(){
 const P=window.PSX;
 /* studentized range, infinite df: P(range of k N(0,1) > w) */
 P.prangeInf=(w,k)=>{if(w<=0)return 1;if(k<2)return 0;let s=0;const a=-8,b=8,n=800,h=(b-a)/n;
  for(let i=0;i<=n;i++){const x=a+i*h,f=Math.exp(-x*x/2)/Math.sqrt(2*Math.PI)*Math.pow(Math.max(0,P.pN(x+w)-P.pN(x)),k-1);s+=f*(i===0||i===n?1:i%2?4:2)}
  return Math.min(1,Math.max(0,1-k*s*h/3))};
 P.ranks=a=>{const o=a.map((v,i)=>[v,i]).sort((x,y)=>x[0]-y[0]),r=new Array(a.length);let i=0,tie=0;
  while(i<o.length){let j=i;while(j+1<o.length&&o[j+1][0]===o[i][0])j++;const m=(i+j)/2+1;for(let q=i;q<=j;q++)r[o[q][1]]=m;const t=j-i+1;tie+=t*t*t-t;i=j+1}return{r,tie}};
 P.steelDwass=gs=>{const k=gs.length,out=[];
  for(let i=0;i<k;i++)for(let j=i+1;j<k;j++){const A=gs[i].v,B=gs[j].v,ni=A.length,nj=B.length,N=ni+nj;if(ni<2||nj<2){out.push({a:gs[i].k,b:gs[j].k,ni,nj,z:NaN,p:NaN});continue}
   const {r,tie}=P.ranks(A.concat(B)),W=r.slice(0,ni).reduce((s,v)=>s+v,0),E=ni*(N+1)/2,V=ni*nj/12*((N+1)-tie/(N*(N-1))),z=V>0?(W-E)/Math.sqrt(V):0;
   out.push({a:gs[i].k,b:gs[j].k,ni,nj,z,p:P.prangeInf(Math.SQRT2*Math.abs(z),k)})}
  return out};
 function steel(){
  if(!columns.length) return setStatus('Add data first.');
  showPrompt('Steel–Dwass Test (nonparametric all-pairs)','<label>Value column<br><select id="sdV" style="width:100%">'+P.opts(0,'— each numeric column is a group —')+'</select></label><br><br><label>Group column (used when a value column is chosen)<br><select id="sdG" style="width:100%">'+P.opts(Math.min(1,columns.length-1))+'</select></label>',()=>{
   let gs=[];const vi=+sdV.value;
   if(vi<0){columns.forEach(c=>{const v=P.num(c).filter(isFinite);if(v.length>=2)gs.push({k:c.longName||c.name,v})})}
   else{const gi=+sdG.value;if(gi===vi)return setStatus('Value and group columns must differ.');const x=P.num(columns[vi]),m=new Map();
    x.forEach((v,i)=>{const g=String(columns[gi].values[i]??'').trim();if(g!==''&&isFinite(v)){if(!m.has(g))m.set(g,[]);m.get(g).push(v)}});m.forEach((v,k)=>gs.push({k,v}))}
   if(gs.length<3) return setStatus('Steel–Dwass needs at least 3 groups with 2+ values each (use Mann–Whitney for 2).');
   const res=P.steelDwass(gs);
   P.table('Steel–Dwass Test — '+gs.length+' groups',['Group 1','Group 2','n₁','n₂','z (rank-sum)','Adj. p','Result'],res.map(r=>[r.a,r.b,r.ni,r.nj,P.f(r.z,3),P.f(r.p),isFinite(r.p)?(r.p<.05?'<b style="color:#c0392b">significant</b>':'n.s.'):'—']),'Rank-sum z with tie correction; p-values from the studentized range distribution (family-wise error controlled at 5%).');
   setStatus('Steel–Dwass: '+res.filter(r=>r.p<.05).length+' of '+res.length+' pairs significant at 5%.');
  });
 }
 P.hook('appSteel',steel);
})();
;
(function(){
 const P=window.PSX;
 P.nm=(f,x0,steps,it)=>{const n=x0.length;let S=[x0.slice()];for(let i=0;i<n;i++){const p=x0.slice();p[i]+=steps[i]||(Math.abs(p[i])*.1||.1);S.push(p)}
  let F=S.map(f);for(let k=0;k<(it||3000);k++){const o=F.map((v,i)=>i).sort((a,b)=>F[a]-F[b]);S=o.map(i=>S[i]);F=o.map(i=>F[i]);
   if(Math.abs(F[n]-F[0])<=1e-14*(Math.abs(F[0])+1e-14)&&k>50)break;
   const c=S[0].map((_,j)=>S.slice(0,n).reduce((s,p)=>s+p[j],0)/n),mv=(t)=>c.map((v,j)=>v+t*(S[n][j]-v)),r=mv(-1),fr=f(r);
   if(fr<F[0]){const e=mv(-2),fe=f(e);if(fe<fr){S[n]=e;F[n]=fe}else{S[n]=r;F[n]=fr}}
   else if(fr<F[n-1]){S[n]=r;F[n]=fr}
   else{const q=mv(fr<F[n]?-.5:.5),fq=f(q);if(fq<Math.min(fr,F[n])){S[n]=q;F[n]=fq}else{for(let i=1;i<=n;i++){S[i]=S[0].map((v,j)=>v+.5*(S[i][j]-v));F[i]=f(S[i])}}}}
  const b=F.indexOf(__psMin([...F]));return{x:S[b],f:F[b]}};
 P.inv=A=>{const n=A.length,M=A.map((r,i)=>[...r,...Array.from({length:n},(_,j)=>+(i===j))]);for(let c=0;c<n;c++){let p=c;for(let r=c+1;r<n;r++)if(Math.abs(M[r][c])>Math.abs(M[p][c]))p=r;if(Math.abs(M[p][c])<1e-300)return null;[M[c],M[p]]=[M[p],M[c]];const d=M[c][c];for(let j=0;j<2*n;j++)M[c][j]/=d;for(let r=0;r<n;r++)if(r!==c){const f=M[r][c];for(let j=0;j<2*n;j++)M[r][j]-=f*M[c][j]}}return M.map(r=>r.slice(n))};
 P.fitModel=(m,x,y,p0)=>{const sse=p=>{let s=0;for(let i=0;i<x.length;i++){const d=y[i]-m(p,x[i]);s+=isFinite(d)?d*d:1e30}return s};
  let best=P.nm(sse,p0,p0.map(v=>Math.abs(v)*.2||.1));for(let r=0;r<4;r++){const q=P.nm(sse,best.x,best.x.map(v=>Math.abs(v)*.05||.01));if(q.f<best.f)best=q}
  const p=best.x,n=x.length,k=p.length,my=y.reduce((a,b)=>a+b,0)/n,sst=y.reduce((a,b)=>a+(b-my)**2,0),r2=sst?1-best.f/sst:NaN,dof=Math.max(1,n-k),s2=best.f/dof;
  const J=x.map(xi=>p.map((v,j)=>{const h=Math.abs(v)*1e-6||1e-7,a=p.slice(),b=p.slice();a[j]+=h;b[j]-=h;return(m(a,xi)-m(b,xi))/(2*h)})),JT=p.map((_,i)=>p.map((_,j)=>J.reduce((s,r)=>s+r[i]*r[j],0))),C=P.inv(JT);
  return{p,sse:best.f,r2,adj:1-(1-r2)*(n-1)/dof,rmse:Math.sqrt(best.f/n),se:C?p.map((_,i)=>Math.sqrt(Math.max(0,C[i][i]*s2))):p.map(()=>NaN)}};
 const G=(p,x)=>p[0]+p[1]*Math.exp(-.5*((x-p[2])/p[3])**2),L=(p,x)=>p[0]+p[1]/(1+((x-p[2])/p[3])**2),
  B=(p,x)=>x<p[2]?p[0]:p[0]+p[1]*(Math.exp(-(x-p[2])/Math.abs(p[4]))-Math.exp(-(x-p[2])/Math.abs(p[3]))),
  S=(p,x)=>p[0]+p[1]/Math.cosh((x-p[2])/p[3])**2;
 const MODELS={gauss:['Gaussian pulse',G,['y0','A','xc','w']],lorentz:['Lorentzian pulse',L,['y0','A','xc','w']],sech2:['Sech² (soliton) pulse',S,['y0','A','xc','w']],biexp:['Double-exponential (rise/decay)',B,['y0','A','x0','τ_rise','τ_decay']]};
 P.pulseFit=(key,x,y)=>{const mn=__psMin([...y]),mx=__psMax([...y]),im=y.indexOf(mx),xr=__psMax([...x])-__psMin([...x]),xc=x[im];
  let p0=key==='biexp'?[mn,(mx-mn)*2,__psMin([...x]),xr*.02,xr*.2]:[mn,mx-mn,xc,xr/10];
  let best=P.fitModel(MODELS[key][1],x,y,p0);
  if(key==='biexp')for(const [a,b] of [[.05,.4],[.01,.1],[.1,.6]]){const q=P.fitModel(B,x,y,[mn,(mx-mn)*2,__psMin([...x]),xr*a,xr*b]);if(q.sse<best.sse)best=q}
  else for(const w of [xr/30,xr/5]){const q=P.fitModel(MODELS[key][1],x,y,[mn,mx-mn,xc,w]);if(q.sse<best.sse)best=q}
  best.names=MODELS[key][2];best.fn=MODELS[key][1];return best};
 function pulse(){
  if(columns.length<2) return setStatus('Pulse Fit needs an X column and a Y column.');
  showPrompt('Pulse Fit','<label>X column<br><select id="pfX" style="width:100%">'+P.opts(0)+'</select></label><br><br><label>Y column<br><select id="pfY" style="width:100%">'+P.opts(1)+'</select></label><br><br><label>Pulse model<br><select id="pfM" style="width:100%">'+Object.keys(MODELS).map(k=>'<option value="'+k+'">'+MODELS[k][0]+'</option>').join('')+'</select></label><br><br><label><input type="checkbox" id="pfC"> Add fitted curve as a new column</label>',()=>{
   const xi=+pfX.value,yi=+pfY.value,key=pfM.value,add=pfC.checked;if(xi===yi)return setStatus('X and Y columns must differ.');
   const X=P.num(columns[xi]),Y=P.num(columns[yi]),x=[],y=[];X.forEach((v,i)=>{if(isFinite(v)&&isFinite(Y[i])){x.push(v);y.push(Y[i])}});
   if(x.length<8) return setStatus('Need at least 8 valid (x, y) points for a pulse fit.');
   const r=P.pulseFit(key,x,y),o=x.map((_,i)=>i).sort((a,b)=>x[a]-x[b]),x0=x[o[0]],x1=x[o[o.length-1]],line=[];for(let i=0;i<=300;i++){const t=x0+(x1-x0)*i/300;line.push({x:t,y:r.fn(r.p,t)})}
   if(add)P.addCol('PulseFit('+columns[yi].name+')',X.map(v=>isFinite(v)?r.fn(r.p,v):''));
   setTimeout(()=>P.chart('Pulse Fit — '+MODELS[key][0]+'   R² = '+P.f(r.r2),r.names.map((n,i)=>n+' = '+P.f(r.p[i])+' ± '+P.f(r.se[i])).join(';  ')+'.  RMSE = '+P.f(r.rmse)+', adj. R² = '+P.f(r.adj)+'.',
    {type:'scatter',data:{datasets:[{label:'Data',data:x.map((v,i)=>({x:v,y:y[i]})),backgroundColor:'#3366cc',pointRadius:3},{label:'Fit',type:'line',data:line,borderColor:'#d9381e',borderWidth:2,pointRadius:0}]},options:{scales:{x:{title:{display:true,text:columns[xi].longName||columns[xi].name}},y:{title:{display:true,text:columns[yi].longName||columns[yi].name}}}}}),60);
   setStatus('Pulse fit ('+MODELS[key][0]+'): R² = '+P.f(r.r2)+'.');
  });
 }
 P.hook('appPulse',pulse);
})();
;
(function(){
 const P=window.PSX;
 const MAPS={Viridis:['#440154','#3b528b','#21908d','#5dc863','#fde725'],Plasma:['#0d0887','#7e03a8','#cc4778','#f89540','#f0f921'],'Blue–Red':['#2c4fa3','#8fb6e6','#f4f4f4','#f0a07c','#b3202a'],Gray:['#000000','#404040','#808080','#c0c0c0','#ffffff'],Terrain:['#2b6cb0','#4caf50','#d9c66b','#8d6e63','#ffffff']};
 const hex=h=>[1,3,5].map(i=>parseInt(h.substr(i,2),16));
 P.cmap=(name,t)=>{const s=MAPS[name]||MAPS.Viridis,k=Math.max(0,Math.min(.9999,t))*(s.length-1),i=Math.floor(k),f=k-i,a=hex(s[i]),b=hex(s[i+1]);return a.map((v,j)=>Math.round(v+(b[j]-v)*f))};
 P.matrix=()=>{const m=[];for(let i=0;i<numRows;i++){const r=columns.map(c=>{const t=String(c.values[i]??'').trim();return t===''?NaN:Number(t)});if(r.some(isFinite))m.push(r)}return m};
 P.contourSegs=(m,lv)=>{const R=m.length,C=m[0].length,out=[];const ip=(a,b)=>(lv-a)/(b-a);
  for(let i=0;i<R-1;i++)for(let j=0;j<C-1;j++){const v=[m[i][j],m[i][j+1],m[i+1][j+1],m[i+1][j]];if(v.some(x=>!isFinite(x)))continue;
   const pts=[];const E=[[j,i,j+1,i,0,1],[j+1,i,j+1,i+1,1,2],[j+1,i+1,j,i+1,2,3],[j,i+1,j,i,3,0]];
   E.forEach(([x0,y0,x1,y1,a,b])=>{if((v[a]<lv)!==(v[b]<lv)){const t=ip(v[a],v[b]);pts.push([x0+(x1-x0)*t,y0+(y1-y0)*t])}});
   if(pts.length===2)out.push(pts);else if(pts.length===4){out.push([pts[0],pts[1]]);out.push([pts[2],pts[3]])}}
  return out};
 function newMatrix(){
  showPrompt('New Matrix Sheet','<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><label>Rows (Y)<br><input class="num" id="mxR" value="40" style="width:100%"></label><label>Columns (X)<br><input class="num" id="mxC" value="40" style="width:100%"></label><label>X from<br><input class="num" id="mxX0" value="-3" style="width:100%"></label><label>X to<br><input class="num" id="mxX1" value="3" style="width:100%"></label><label>Y from<br><input class="num" id="mxY0" value="-3" style="width:100%"></label><label>Y to<br><input class="num" id="mxY1" value="3" style="width:100%"></label></div><br><label>Z = f(x, y)  (JavaScript math, e.g. sin(x)*cos(y))<br><input id="mxF" value="exp(-(x*x+y*y)/2)*cos(2*x)" style="width:100%"></label>',()=>{
   const R=Math.min(500,Math.max(2,parseInt(mxR.value)||0)),C=Math.min(500,Math.max(2,parseInt(mxC.value)||0)),x0=+mxX0.value,x1=+mxX1.value,y0=+mxY0.value,y1=+mxY1.value;
   if(![x0,x1,y0,y1].every(isFinite)) return setStatus('Enter numeric ranges.');
   let fn;try{fn=new Function('x','y','with(Math){return ('+mxF.value+')}')}catch(e){return setStatus('Formula error: '+e.message)}
   try{fn(0,0)}catch(e){return setStatus('Formula error: '+e.message)}
   addSheet();const sh=sheets[activeSheetIdx];sh.name='Matrix'+(sheets.filter(s=>s.isMatrix).length+1);sh.isMatrix=true;sh.matrix={x0,x1,y0,y1};
   columns.length=0;for(let j=0;j<C;j++){const x=x0+(x1-x0)*j/(C-1),v=[];for(let i=0;i<R;i++){const y=y0+(y1-y0)*i/(R-1);let z=NaN;try{z=fn(x,y)}catch(e){}v.push(isFinite(z)?String(+z.toPrecision(8)):'')}columns.push({name:colLetter(j),longName:'x='+(+x.toPrecision(4)),type:'Y',values:v})}
   numRows=R;sheets[activeSheetIdx].columns=columns;sheets[activeSheetIdx].numRows=R;renderSheet();renderSheetTabs();scheduleAutosave();setStatus('Matrix sheet created: '+R+' × '+C+'. Use Worksheet ▸ Matrix Heatmap / Contour to view it.');
  });
 }
 function heat(){
  const m=P.matrix();if(m.length<2||m[0].length<2) return setStatus('Need a worksheet with at least a 2×2 block of numbers (Matrix sheet or a grid).');
  const R=m.length,C=m[0].length,all=m.flat().filter(isFinite),mn=__psMin([...all]),mx=__psMax([...all]);
  showPrompt('Matrix Heatmap / Contour','<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:6px"><label>Colormap <select id="hmM">'+Object.keys(MAPS).map(k=>'<option>'+k+'</option>').join('')+'</select></label><label>Contour levels <input class="num" id="hmL" value="8" style="width:46px"></label><label><input type="checkbox" id="hmK" checked> lines</label><button id="hmS" type="button">💾 PNG</button></div><canvas id="hmCv" width="640" height="440" style="max-width:100%;border:1px solid #ccc"></canvas><div class="small">'+R+' rows × '+C+' columns · min '+P.f(mn)+' · max '+P.f(mx)+'</div>',()=>{});
  const draw=()=>{const cv=document.getElementById('hmCv'),g=cv&&cv.getContext('2d');if(!g)return;const W=cv.width,H=cv.height,L=48,T=10,Rr=70,B=24,pw=W-L-Rr,ph=H-T-B,cw=pw/C,rh=ph/R,mp=hmM.value,topDown=!!(typeof sheets!=='undefined'&&sheets[activeSheetIdx]&&sheets[activeSheetIdx].matrix&&sheets[activeSheetIdx].matrix.imageTopDown),yRow=i=>topDown?i:(R-1-i);
   g.fillStyle='#fff';g.fillRect(0,0,W,H);
   for(let i=0;i<R;i++)for(let j=0;j<C;j++){const v=m[i][j];if(!isFinite(v))continue;const c=P.cmap(mp,(v-mn)/((mx-mn)||1));g.fillStyle='rgb('+c+')';g.fillRect(L+j*cw,T+yRow(i)*rh,Math.ceil(cw)+.5,Math.ceil(rh)+.5)}
   const nl=Math.max(0,Math.min(30,parseInt(hmL.value)||0));
   if(hmK.checked&&nl>0){g.strokeStyle='rgba(0,0,0,.65)';g.lineWidth=1;for(let k=1;k<=nl;k++){const lv=mn+(mx-mn)*k/(nl+1);g.beginPath();P.contourSegs(m,lv).forEach(([a,b])=>{g.moveTo(L+(a[0]+.5)*cw,T+(yRow(a[1])+.5)*rh);g.lineTo(L+(b[0]+.5)*cw,T+(yRow(b[1])+.5)*rh)});g.stroke()}}
   g.strokeStyle='#333';g.strokeRect(L,T,pw,ph);
   for(let k=0;k<ph;k++){const c=P.cmap(mp,1-k/ph);g.fillStyle='rgb('+c+')';g.fillRect(W-Rr+14,T+k,16,1.5)}
   g.fillStyle='#222';g.font='11px sans-serif';g.fillText(P.f(mx,3),W-Rr+34,T+10);g.fillText(P.f((mx+mn)/2,3),W-Rr+34,T+ph/2+4);g.fillText(P.f(mn,3),W-Rr+34,T+ph);
   g.fillText('col 1',L,H-8);g.fillText('col '+C,L+pw-30,H-8);g.fillText(topDown?'row 1':'row '+R,4,T+10);g.fillText(topDown?'row '+R:'row 1',4,T+ph)};
  setTimeout(()=>{if(!document.getElementById('hmM'))return;draw();[hmM,hmL,hmK].forEach(e=>e.onchange=draw);hmS.onclick=()=>{hmCv.toBlob(b=>psSave(b,'matrix_heatmap.png'))}},40);
 }
 P.newMatrix=newMatrix; P.hook('mMatrixSheet',newMatrix);
 const b=document.getElementById('mMatrixSheet');
 if(b&&!document.getElementById('mMatrixHeat')){const n=document.createElement('button');n.id='mMatrixHeat';n.textContent='🗺 Matrix Heatmap / Contour…';n.onclick=heat;b.after(n)}
})();
;
(function(){
 const P=window.PSX,I=P.img={};
 I.blur=(a,w,h,s)=>{const r=Math.max(1,Math.ceil(s*3)),k=[];let t=0;for(let i=-r;i<=r;i++){const v=Math.exp(-i*i/(2*s*s));k.push(v);t+=v}k.forEach((v,i)=>k[i]=v/t);
  const cl=(v,n)=>v<0?0:v>=n?n-1:v,tmp=new Float32Array(a.length),o=new Float32Array(a.length);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){let s2=0;for(let i=-r;i<=r;i++)s2+=a[y*w+cl(x+i,w)]*k[i+r];tmp[y*w+x]=s2}
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){let s2=0;for(let i=-r;i<=r;i++)s2+=tmp[cl(y+i,h)*w+x]*k[i+r];o[y*w+x]=s2}return o};
 I.sobel=(a,w,h)=>{const o=new Float32Array(a.length),g=(x,y)=>a[Math.min(h-1,Math.max(0,y))*w+Math.min(w-1,Math.max(0,x))];let mx=0;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const gx=-g(x-1,y-1)-2*g(x-1,y)-g(x-1,y+1)+g(x+1,y-1)+2*g(x+1,y)+g(x+1,y+1),gy=-g(x-1,y-1)-2*g(x,y-1)-g(x+1,y-1)+g(x-1,y+1)+2*g(x,y+1)+g(x+1,y+1),m=Math.hypot(gx,gy);o[y*w+x]=m;if(m>mx)mx=m}
  return o.map(v=>mx?v/mx*255:0)};
 I.median=(a,w,h)=>{const o=new Float32Array(a.length);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const v=[];for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++)v.push(a[Math.min(h-1,Math.max(0,y+j))*w+Math.min(w-1,Math.max(0,x+i))]);v.sort((p,q)=>p-q);o[y*w+x]=v[4]}return o};
 I.otsu=a=>{const hst=new Array(256).fill(0);a.forEach(v=>hst[Math.max(0,Math.min(255,Math.round(v)))]++);const n=a.length;let sum=0;hst.forEach((c,i)=>sum+=i*c);let sb=0,wb=0,best=0,th=127;
  for(let t=0;t<256;t++){wb+=hst[t];if(!wb)continue;const wf=n-wb;if(!wf)break;sb+=t*hst[t];const d=sb/wb-(sum-sb)/wf,v=wb*wf*d*d;if(v>best){best=v;th=t}}return th};
 I.thresh=(a,t)=>a.map(v=>v>t?255:0);
 I.invert=a=>a.map(v=>255-v);
 I.equalize=a=>{const hst=new Array(256).fill(0);a.forEach(v=>hst[Math.max(0,Math.min(255,Math.round(v)))]++);const cdf=[];let c=0;hst.forEach((v,i)=>{c+=v;cdf[i]=c});const m=cdf.find(v=>v>0),n=a.length;return a.map(v=>(cdf[Math.max(0,Math.min(255,Math.round(v)))]-m)/Math.max(1,n-m)*255)};
 I.stretch=a=>{let lo=Infinity,hi=-Infinity;a.forEach(v=>{if(v<lo)lo=v;if(v>hi)hi=v});return a.map(v=>hi>lo?(v-lo)/(hi-lo)*255:v)};
 I.hist=a=>{const h=new Array(256).fill(0);a.forEach(v=>h[Math.max(0,Math.min(255,Math.round(v)))]++);return h};
 function imaging(){
  const S={w:0,h:0,orig:null,cur:null};
  showPrompt('Image Processing','<input type="file" id="ipF" accept="image/*"><div style="margin:8px 0;display:flex;gap:6px;flex-wrap:wrap;align-items:center"><select id="ipO"><option value="blur">Gaussian blur (σ)</option><option value="median">Median 3×3</option><option value="sobel">Edge detect (Sobel)</option><option value="otsu">Threshold – Otsu (auto)</option><option value="thresh">Threshold – manual (0–255)</option><option value="invert">Invert</option><option value="equalize">Equalize histogram</option><option value="stretch">Stretch contrast</option></select><input class="num" id="ipP" value="2" style="width:60px" title="parameter (σ or threshold)"><button id="ipA" type="button">Apply</button><button id="ipR" type="button">Reset</button></div><canvas id="ipC" width="320" height="240" style="max-width:100%;border:1px solid #ccc;background:#eee"></canvas><div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap"><button id="ipM" type="button">▦ Send to Matrix sheet</button><button id="ipH" type="button">📊 Histogram → column</button><button id="ipS" type="button">💾 PNG</button></div><div class="small" id="ipI">Choose an image (grayscale analysis, resized to max 200 px).</div>',()=>{});
  const draw=()=>{const cv=ipC;if(!S.cur)return;cv.width=S.w;cv.height=S.h;const g=cv.getContext('2d'),d=g.createImageData(S.w,S.h);S.cur.forEach((v,i)=>{const c=Math.max(0,Math.min(255,v));d.data[i*4]=d.data[i*4+1]=d.data[i*4+2]=c;d.data[i*4+3]=255});g.putImageData(d,0,0);ipI.textContent=S.w+' × '+S.h+' px, mean intensity '+P.f(S.cur.reduce((a,b)=>a+b,0)/S.cur.length,1)};
  setTimeout(()=>{
   if(!document.getElementById('ipF'))return; /* dialog already closed */
   ipF.onchange=()=>{const f=ipF.files[0];if(!f)return;const img=new Image();img.onload=()=>{const k=Math.min(1,200/Math.max(img.width,img.height));S.w=Math.max(2,Math.round(img.width*k));S.h=Math.max(2,Math.round(img.height*k));const c=document.createElement('canvas');c.width=S.w;c.height=S.h;const g=c.getContext('2d');g.drawImage(img,0,0,S.w,S.h);const d=g.getImageData(0,0,S.w,S.h).data;S.orig=new Float32Array(S.w*S.h);for(let i=0;i<S.orig.length;i++)S.orig[i]=.299*d[i*4]+.587*d[i*4+1]+.114*d[i*4+2];S.cur=S.orig.slice();draw()};img.src=URL.createObjectURL(f)};
   ipA.onclick=()=>{if(!S.cur)return ipI.textContent='Load an image first.';const op=ipO.value,p=parseFloat(ipP.value);let r;
    if(op==='blur')r=I.blur(S.cur,S.w,S.h,Math.max(.3,p||1));else if(op==='median')r=I.median(S.cur,S.w,S.h);else if(op==='sobel')r=I.sobel(S.cur,S.w,S.h);else if(op==='otsu'){const t=I.otsu(S.cur);r=I.thresh(S.cur,t);ipI.textContent='Otsu threshold = '+t}else if(op==='thresh')r=I.thresh(S.cur,isFinite(p)?p:128);else if(op==='invert')r=I.invert(S.cur);else if(op==='equalize')r=I.equalize(S.cur);else r=I.stretch(S.cur);
    S.cur=Float32Array.from(r);const t=ipI.textContent;draw();if(op==='otsu')ipI.textContent=t};
   ipR.onclick=()=>{if(S.orig){S.cur=S.orig.slice();draw()}};
   ipS.onclick=()=>{if(S.cur)ipC.toBlob(b=>psSave(b,'processed.png'))};
   ipH.onclick=()=>{if(!S.cur)return;const h=I.hist(S.cur);P.addCol('Intensity',[...Array(256).keys()],'X');P.addCol('Pixel count',h,'Y');setStatus('Added intensity histogram columns (0–255).')};
   ipM.onclick=()=>{if(!S.cur)return;const w=S.w,h=S.h,cur=S.cur;document.getElementById('promptModal').classList.remove('show');addSheet();const sh=sheets[activeSheetIdx];sh.name='Image'+(sheets.filter(s=>s.isMatrix).length+1);sh.isMatrix=true;sh.matrix={x0:0,x1:w-1,y0:h-1,y1:0,imageTopDown:true};columns.length=0;
    for(let x=0;x<w;x++){const v=[];for(let y=0;y<h;y++)v.push(String(Math.round(cur[y*w+x])));columns.push({name:colLetter(x),longName:'px '+(x+1),type:'Y',values:v})}numRows=h;sh.columns=columns;sh.numRows=h;renderSheet();renderSheetTabs();scheduleAutosave();setStatus('Image sent to a matrix sheet ('+h+' × '+w+'). Open Worksheet ▸ Matrix Heatmap to view it.')};
  },40);
 }
 P.hook('aImage',imaging);
})();
;
(function(){
 const P=window.PSX,esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
 P.colStats=c=>{const a=P.num(c).filter(isFinite).sort((x,y)=>x-y),n=a.length;if(n<2)return null;const m=a.reduce((s,v)=>s+v,0)/n,sd=Math.sqrt(a.reduce((s,v)=>s+(v-m)**2,0)/(n-1)),md=n%2?a[(n-1)/2]:(a[n/2-1]+a[n/2])/2;return{n,mean:m,sd,min:a[0],med:md,max:a[n-1]}};
 P.reportHtml=(o,img)=>{const th='style="border:1px solid #999;padding:3px 7px;background:#e8eef7;text-align:left"',td='style="border:1px solid #bbb;padding:3px 7px"';let h='<h1 style="font-family:Calibri,Arial">'+esc(o.title)+'</h1><p style="color:#555">'+(o.author?esc(o.author)+' · ':'')+new Date().toLocaleString()+' · generated by PlotStudio</p>';
  if(o.notes)h+='<p>'+esc(o.notes).replace(/\n/g,'<br>')+'</p>';
  if(o.graph&&img)h+='<h2>Graph</h2><p><img src="'+img+'" width="640" alt="graph"></p>';
  if(o.stats){const rows=columns.map(c=>[c,P.colStats(c)]).filter(r=>r[1]);if(rows.length)h+='<h2>Descriptive statistics</h2><table style="border-collapse:collapse;font-size:10pt"><tr>'+['Column','N','Mean','SD','Min','Median','Max'].map(x=>'<th '+th+'>'+x+'</th>').join('')+'</tr>'+rows.map(([c,s])=>'<tr><td '+td+'>'+esc(P.cn(c))+'</td>'+[s.n,P.f(s.mean),P.f(s.sd),P.f(s.min),P.f(s.med),P.f(s.max)].map(x=>'<td '+td+'>'+x+'</td>').join('')+'</tr>').join('')+'</table>'}
  if(o.data){const R=Math.min(numRows,o.rows);h+='<h2>Data ('+R+' of '+numRows+' rows)</h2><table style="border-collapse:collapse;font-size:9pt"><tr>'+columns.map(c=>'<th '+th+'>'+esc(P.cn(c))+'</th>').join('')+'</tr>';for(let i=0;i<R;i++)h+='<tr>'+columns.map(c=>'<td '+td+'>'+esc(c.values[i]??'')+'</td>').join('')+'</tr>';h+='</table>'}
  return '\x3Chtml xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>'+esc(o.title)+'</title></head><body style="font-family:Calibri,Arial,sans-serif">'+h+'</body></html>'};
 const b64=s=>{const u=new TextEncoder().encode(s);let b='';for(let i=0;i<u.length;i+=8192)b+=String.fromCharCode.apply(null,u.subarray(i,i+8192));return btoa(b).replace(/.{76}/g,'$&\r\n')};
 P.mhtml=(html,png)=>{const B='----=_PlotStudio_'+Date.now();let m='MIME-Version: 1.0\r\nContent-Type: multipart/related; boundary="'+B+'"; type="text/html"\r\n\r\n--'+B+'\r\nContent-Type: text/html; charset="utf-8"\r\nContent-Transfer-Encoding: base64\r\nContent-Location: file:///report.htm\r\n\r\n'+b64(html)+'\r\n\r\n';
  if(png)m+='--'+B+'\r\nContent-Type: image/png\r\nContent-Transfer-Encoding: base64\r\nContent-Location: file:///graph.png\r\n\r\n'+png.replace(/^data:image\/png;base64,/,'').replace(/.{76}/g,'$&\r\n')+'\r\n\r\n';return m+'--'+B+'--'};
 const dl=(blob,name)=>psSave(blob,name);
 function report(){
  showPrompt('Generate Report','<label>Title<br><input id="rpT" value="PlotStudio Report" style="width:100%"></label><br><br><label>Author (optional)<br><input id="rpA" style="width:100%"></label><br><br><label>Notes (optional)<br><textarea id="rpN" rows="3" style="width:100%"></textarea></label><br><label><input type="checkbox" id="rpG" checked> Graph image</label> &nbsp; <label><input type="checkbox" id="rpS" checked> Statistics</label> &nbsp; <label><input type="checkbox" id="rpD" checked> Data table</label> <label>max rows <input class="num" id="rpR" value="50" style="width:52px"></label><br><br><label>Format <select id="rpF"><option value="doc">Word document (.doc)</option><option value="html">Web page (.html)</option><option value="pdf">Print / Save as PDF</option></select></label>',()=>{
   const o={title:rpT.value||'Report',author:rpA.value,notes:rpN.value,graph:rpG.checked,stats:rpS.checked,data:rpD.checked,rows:Math.max(1,parseInt(rpR.value)||50)},fmt=rpF.value;let png=null;
   if(o.graph){try{if(!(window.PSExport?window.PSExport.hasGraph():chart))plotGraph();if(window.PSExport)png=window.PSExport.capturePngUrl({scale:2,bg:'#ffffff',title:false});else{const cv=document.getElementById('mainChart');if(cv&&chart)png=cv.toDataURL('image/png')}}catch(e){}}
   const nm=(o.title.replace(/[^\w\-]+/g,'_')||'report');
   if(fmt==='doc'){dl(new Blob([P.mhtml(P.reportHtml(o,png?'file:///graph.png':null),png)],{type:'application/msword'}),nm+'.doc');setStatus('Report saved as '+nm+'.doc (opens in Word).')}
   else if(fmt==='html'){dl(new Blob([P.reportHtml(o,png)],{type:'text/html'}),nm+'.html');setStatus('Report saved as '+nm+'.html.')}
   else{const w=window.open('','_blank');if(!w)return setStatus('Pop-up blocked — allow pop-ups to print the report.');w.document.write(P.reportHtml(o,png));w.document.close();setTimeout(()=>w.print(),400);setStatus('Report opened — choose “Save as PDF” in the print dialog.')}
  });
 }
 P.hook('mExportReport',report);
 const b=document.getElementById('mExportReport');if(b)b.textContent='📝 Generate Report (Document / HTML / PDF)…';
})();
;
(function(){
 const P=window.PSX;
 P.loadTable=(head,rows,name)=>{addSheet();const sh=sheets[activeSheetIdx];sh.name=(name||'Import').slice(0,24);columns.length=0;const C=__psMax([head.length,...rows.map(r=>r.length),1]);
  for(let j=0;j<C;j++)columns.push({name:colLetter(j),longName:String(head[j]??''),type:j===0?'X':'Y',values:rows.map(r=>r[j]==null?'':String(r[j]))});
  numRows=Math.max(rows.length,1);columns.forEach(c=>{while(c.values.length<numRows)c.values.push('')});sh.columns=columns;sh.numRows=numRows;renderSheet();renderSheetTabs();scheduleAutosave();return[rows.length,C]};
 P.sqlTuples=s=>{const out=[];let i=0;while(i<s.length){if(s[i]!=='('){i++;continue}i++;const row=[];let cur='',q=null,str=false,depth=0;
   for(;i<s.length;i++){const ch=s[i];if(q){if(ch===q&&s[i+1]===q){cur+=q;i++}else if(ch===q)q=null;else cur+=ch;continue}
    if(ch==="'"||ch==='"'){q=ch;str=true;continue}if(ch==='(')depth++;if(ch===')'){if(depth){depth--;cur+=ch;continue}row.push(str?cur:cur.trim());i++;break}
    if(ch===','&&!depth){row.push(str?cur:cur.trim());cur='';str=false;continue}cur+=ch}
   out.push(row.map(v=>/^null$/i.test(v)?'':v))}return out};
 P.parseAny=text=>{text=text.replace(/^\uFEFF/,'').trim();if(!text)throw new Error('Nothing to import.');
  if(/^[\[{]/.test(text)){const j=JSON.parse(text);let a=Array.isArray(j)?j:(j.rows&&j.columns?[j.columns,...j.rows]:(j.data||Object.values(j).find(Array.isArray)||[j]));
   if(a.length&&Array.isArray(a[0])){const hd=a[0].every(v=>typeof v==='string')&&a.length>1&&a[1].some(v=>typeof v!=='string')?a[0]:a[0].map((_,i)=>'col'+(i+1));return{head:hd,rows:hd===a[0]?a.slice(1):a}}
   if(a.length&&typeof a[0]==='object'){const hd=[...new Set(a.flatMap(r=>Object.keys(r)))];return{head:hd,rows:a.map(r=>hd.map(k=>{const v=r[k];return v==null?'':typeof v==='object'?JSON.stringify(v):v}))}}
   if(typeof a[0]!=='object')return{head:['value'],rows:a.map(v=>[v])};throw new Error('Unrecognized JSON layout.')}
  if(/insert\s+into/i.test(text)){let head=null,rows=[];const ct=/create\s+table[^(]*\(([\s\S]*?)\)\s*;/i.exec(text);if(ct)head=ct[1].split(/,(?![^(]*\))/).map(x=>x.trim().split(/\s+/)[0].replace(/[`"\[\]]/g,'')).filter(x=>x&&!/^(primary|foreign|unique|constraint|key)$/i.test(x));
   const re=/insert\s+into\s+[`"\[]?[\w.]+[`"\]]?\s*(?:\(([^)]*)\))?\s*values\s*([\s\S]*?);/gi;let m;while((m=re.exec(text))){if(m[1])head=m[1].split(',').map(x=>x.trim().replace(/[`"\[\]']/g,''));rows=rows.concat(P.sqlTuples(m[2]))}
   if(!rows.length)throw new Error('No INSERT rows found.');return{head:head||rows[0].map((_,i)=>'col'+(i+1)),rows}}
  const r=Papa.parse(text,{skipEmptyLines:true,dynamicTyping:false});if(!r.data.length)throw new Error('No rows found.');const hd=r.data[0],num=v=>v!==''&&isFinite(Number(v));
  return hd.some(v=>num(v))?{head:hd.map((_,i)=>'col'+(i+1)),rows:r.data}:{head:hd,rows:r.data.slice(1)}};
 P.fixUrl=u=>{u=u.trim();let m;if((m=/drive\.google\.com\/file\/d\/([\w-]+)/.exec(u)))return'https://drive.google.com/uc?export=download&id='+m[1];if((m=/docs\.google\.com\/spreadsheets\/d\/([\w-]+)/.exec(u)))return'https://docs.google.com/spreadsheets/d/'+m[1]+'/export?format=csv'+((/gid=(\d+)/.exec(u)||[])[1]?'&gid='+RegExp.$1:'');
  if(/dropbox\.com/.test(u))return u.replace(/[?&]dl=0/,'').replace(/(\?|$)/,(x,y)=>y==='?'?'?dl=1&':'?dl=1');if(/github\.com\/.+\/blob\//.test(u))return u.replace('github.com','raw.githubusercontent.com').replace('/blob/','/');return u};
 const finish=(t,name)=>{try{const d=P.parseAny(t),[r,c]=P.loadTable(d.head,d.rows,name);setStatus('Imported '+r+' rows × '+c+' columns into a new worksheet.')}catch(e){setStatus('Import failed: '+e.message)}};
 function cloud(){
  showPrompt('Import from URL / Cloud CSV','<label>File or share link (CSV, TSV, JSON, SQL)<br><input id="clU" placeholder="https://…" style="width:100%"></label><div class="small" style="margin:6px 0">Public share links, cloud mirrors, and plain URLs are supported. The server must allow cross-origin (CORS) requests; if the browser blocks it, download the file and use the paste box below.</div><label>…or paste data here<br><textarea id="clT" rows="5" style="width:100%" placeholder="CSV / TSV / JSON / SQL INSERT statements"></textarea></label>',async()=>{
   const t=clT.value.trim(),u=clU.value.trim();if(t)return finish(t,'Pasted');if(!u)return setStatus('Enter a link or paste data.');
   setStatus('Downloading…');try{const r=await fetch(P.fixUrl(u));if(!r.ok)throw new Error('HTTP '+r.status);finish(await r.text(),'URL')}catch(e){setStatus('Could not download ('+e.message+'). Likely blocked by CORS or a private link — download the file and paste/import it instead.')}});
 }
 function db(){
  showPrompt('Database Import (SQL dump / JSON rows)','<div class="small" style="margin-bottom:6px">Browsers cannot open live ODBC connections, but you can import a table export: a <b>.sql</b> dump with INSERT statements, a <b>JSON</b> array of records, or CSV.</div><input type="file" id="dbF" accept=".sql,.json,.csv,.tsv,.txt"><br><br><label>…or paste text<br><textarea id="dbT" rows="6" style="width:100%" placeholder="INSERT INTO t (a,b) VALUES (1,\'x\'),(2,\'y\');"></textarea></label>',()=>{
   const f=dbF.files[0];if(f){const rd=new FileReader();rd.onload=()=>finish(String(rd.result),f.name.replace(/\.\w+$/,''));rd.readAsText(f)}else finish(dbT.value,'Database')});
 }
 P.hook('mImportCloud',cloud);P.hook('mImportOdbc',db);
 const a=document.getElementById('mImportCloud');if(a)a.textContent='☁ Import from URL / Cloud CSV…';
 const b=document.getElementById('mImportOdbc');if(b)b.textContent='🗄 Database / SQL / JSON Import…';
})();
;
(function(){
 const P=window.PSX;
 P.inflate=async u8=>{if(typeof DecompressionStream==='undefined')throw new Error('This browser cannot decompress .mat files (needs a recent Chrome, Edge, Firefox or Safari).');const s=new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate'));return new Uint8Array(await new Response(s).arrayBuffer())};
 const SZ={1:1,2:1,3:2,4:2,5:4,6:4,7:4,9:8,12:8,13:8};
 const rd=(dv,o,t,le)=>t===1?dv.getInt8(o):t===2?dv.getUint8(o):t===3?dv.getInt16(o,le):t===4?dv.getUint16(o,le):t===5?dv.getInt32(o,le):t===6?dv.getUint32(o,le):t===7?dv.getFloat32(o,le):t===9?dv.getFloat64(o,le):t===12?Number(dv.getBigInt64(o,le)):Number(dv.getBigUint64(o,le));
 P.parseMat=async buf=>{const u8=buf instanceof Uint8Array?buf:new Uint8Array(buf),le=String.fromCharCode(u8[126],u8[127])==='IM',vars=[];
  if(u8.length<136||!/^MATL/.test(String.fromCharCode(...u8.slice(0,4))))throw new Error('Not a valid .mat matrix file.');
  const el=async(a,o,end)=>{while(o+8<=end){const dv=new DataView(a.buffer,a.byteOffset,a.byteLength);let t=dv.getUint32(o,le),n,d;if(t>>>16){n=t>>>16;t&=0xffff;d=o+4;o+=8}else{n=dv.getUint32(o+4,le);d=o+8;o+=8+(t===15?n:Math.ceil(n/8)*8)}
    if(d+n>end)break;if(t===15){const x=await P.inflate(a.slice(d,d+n));await el(x,0,x.length)}else if(t===14){const v=await P.mat1(a,d,d+n,le);if(v)vars.push(v)}}};
  await el(u8,128,u8.length);return vars};
 P.mat1=async(a,o,end,le)=>{const dv=new DataView(a.buffer,a.byteOffset,a.byteLength),sub=[];
  while(o+8<=end){let t=dv.getUint32(o,le),n,d;if(t>>>16){n=t>>>16;t&=0xffff;d=o+4;o+=8}else{n=dv.getUint32(o+4,le);d=o+8;o+=8+Math.ceil(n/8)*8}if(d+n<=end)sub.push([t,d,n])}
  if(sub.length<4)return null;const cls=dv.getUint32(sub[0][1],le)&0xff,cx=!!(dv.getUint32(sub[0][1],le)&0x800);if(cls<6||cls>15)return null;
  const dims=[];for(let i=0;i<sub[1][2]/4;i++)dims.push(dv.getInt32(sub[1][1]+i*4,le));const name=String.fromCharCode(...a.slice(sub[2][1],sub[2][1]+sub[2][2])),[t,d,n]=sub[3],sz=SZ[t];if(!sz)return null;const cnt=Math.floor(n/sz),v=new Array(cnt);
  for(let i=0;i<cnt;i++)v[i]=rd(dv,d+i*SZ[t],t,le);if(dims.length!==2)return null;return{name,r:dims[0],c:dims[1],v,complex:cx}};
 P.parseNpy=buf=>{const u8=new Uint8Array(buf);if(u8[0]!==0x93||String.fromCharCode(...u8.slice(1,6))!=='NUMPY')throw new Error('Not a NumPy .npy file.');const mj=u8[6],dv=new DataView(u8.buffer,u8.byteOffset,u8.byteLength),hl=mj===1?dv.getUint16(8,true):dv.getUint32(8,true),ho=mj===1?10:12,h=new TextDecoder().decode(u8.slice(ho,ho+hl));
  const ds=/'descr':\s*'([^']+)'/.exec(h)[1],fo=/'fortran_order':\s*True/.test(h),sh=(/'shape':\s*\(([^)]*)\)/.exec(h)[1].split(',').map(s=>s.trim()).filter(Boolean).map(Number)),le=ds[0]!=='>',k=ds.slice(1),
   T={f8:9,f4:7,i4:5,i8:12,i2:3,i1:1,u1:2,u2:4,u4:6,u8:13}[k];if(!T)throw new Error('Unsupported dtype '+ds);const n=sh.reduce((a,b)=>a*b,1),v=new Array(n);for(let i=0;i<n;i++)v[i]=rd(dv,ho+hl+i*SZ[T],T,le);
  const R=sh.length>1?sh[0]:n,C=sh.length>1?sh[1]:1;return{name:'array',r:R,c:C,v:fo?v:Array.from({length:n},(_,i)=>v[(i%R)*C+Math.floor(i/R)])}};
 function sci(){
  showPrompt('Import Matrix .mat / NumPy .npy','<div class="small" style="margin-bottom:6px">Reads binary v5 .mat (compressed or not, v5-v7) numeric matrices and NumPy .npy arrays. Each matrix column becomes a worksheet column. (HDF5-based .mat v7.3 and proprietary DAQ binary files are not supported.)</div><input type="file" id="scF" accept=".mat,.npy">',()=>{
   const f=scF.files[0];if(!f)return setStatus('Choose a .mat or .npy file.');const rdr=new FileReader();rdr.onload=async()=>{try{
    const vars=/\.npy$/i.test(f.name)?[P.parseNpy(rdr.result)]:await P.parseMat(rdr.result);if(!vars.length)return setStatus('No numeric matrices found in this file (v7.3/HDF5 files are not supported).');
    const head=[],cols=[];vars.forEach(m=>{for(let j=0;j<m.c;j++){head.push(m.c>1?m.name+'('+(j+1)+')':m.name);cols.push(Array.from({length:m.r},(_,i)=>m.v[j*m.r+i]))}});
    const R=__psMax([...cols.map(c=>c.length)]),rows=Array.from({length:R},(_,i)=>cols.map(c=>c[i]!==undefined?String(+(+c[i]).toPrecision(12)):''));P.loadTable(head,rows,f.name.replace(/\.\w+$/,''));setStatus('Imported '+vars.length+' variable(s): '+cols.length+' column(s) × '+R+' rows.')}catch(e){setStatus('Import failed: '+e.message)}};rdr.readAsArrayBuffer(f)});
 }
 P.hook('mImportSci',sci);const b=document.getElementById('mImportSci');if(b)b.textContent='🧪 Matrix .mat / NumPy .npy Import…';
})();
;
(function(){
 const P=window.PSX;
 const AGG={sum:a=>a.reduce((s,v)=>s+v,0),mean:a=>a.reduce((s,v)=>s+v,0)/a.length,max:a=>__psMax([...a]),min:a=>__psMin([...a]),count:a=>a.length,
  sd:a=>{const m=AGG.mean(a);return Math.sqrt(a.reduce((s,v)=>s+(v-m)**2,0)/(a.length-1))},median:a=>{const b=[...a].sort((x,y)=>x-y),n=b.length;return n%2?b[(n-1)/2]:(b[n/2-1]+b[n/2])/2}};
 const colByName=n=>columns.findIndex(c=>c.name===n);
 const nums=c=>P.num(c).filter(isFinite);
 P.macro=(src,log)=>{const V={};let ops=0;
  const prep=e=>e.replace(/\b(sum|mean|max|min|count|sd|median)\(\s*([A-Za-z_]\w*)\s*\)/g,(m,f,n)=>{const i=colByName(n);if(i<0)return m;const a=nums(columns[i]);if(!a.length)throw new Error('Column '+n+' has no numbers');return '('+AGG[f](a)+')'});
  const scalar=e=>{e=prep(e);return new Function('V','with(Math){with(V){return ('+e+')}}')(V)};
  const vec=(e,out)=>{e=prep(e);const names=columns.map(c=>c.name),fn=new Function(...names,'i','V','with(Math){with(V){return ('+e+')}}');const o=[];
   for(let i=0;i<numRows;i++){const args=columns.map(c=>{const t=String(c.values[i]??'').trim();return t===''?NaN:Number(t)});let r;try{r=fn(...args,i+1,V)}catch(er){throw er}o.push(typeof r==='number'&&isFinite(r)?String(+r.toPrecision(12)):'')}return o};
  src.split('\n').forEach((raw,ln)=>{let line=raw.replace(/(\/\/|#).*$/,'').trim().replace(/;$/,'');if(!line)return;ops++;
   try{let m;
    if((m=/^type\s+(.*)$/i.exec(line))){const t=m[1];log(/^["'`]/.test(t)?t.replace(/^["'`]|["'`]$/g,''):String(+scalar(t)||scalar(t)))}
    else if((m=/^sort\s+([A-Za-z_]\w*)(\s+desc)?$/i.exec(line))){const i=colByName(m[1]);if(i<0)throw new Error('No column '+m[1]);snapshotState();const k=columns[i].values.map((v,r)=>[parseFloat(v),r,String(v)]);const d=m[2]?-1:1;k.sort((a,b)=>(isNaN(a[0])||isNaN(b[0]))?(isNaN(a[0])-isNaN(b[0]))||a[2].localeCompare(b[2])*d:(a[0]-b[0])*d);const ord=k.map(x=>x[1]);columns.forEach(c=>{c.values=ord.map(r=>c.values[r]??'')});renderSheet();log('sorted by '+m[1])}
    else if((m=/^(?:new|add)\s+(?:column\s+)?(\w+)?$/i.exec(line))){const c=P.addCol(m[1]||'New',new Array(numRows).fill(''));log('added column '+c.name)}
    else if((m=/^(?:del|delete)\s+([A-Za-z_]\w*)$/i.exec(line))){const i=colByName(m[1]);if(i<0)throw new Error('No column '+m[1]);if(columns.length<2)throw new Error('Cannot delete the last column');snapshotState();columns.splice(i,1);renderSheet();log('deleted '+m[1])}
    else if(/^plot$/i.test(line)){switchView('graph');if(!chart)plotGraph();else if(typeof plotGraph==='function')plotGraph();log('plotted')}
    else if((m=/^([A-Za-z_]\w*)\s*=\s*(.+)$/.exec(line))&&!/^[=!<>]/.test(m[2])){const i=colByName(m[1]);
     if(i>=0){snapshotState();columns[i].values=vec(m[2]);log('column '+m[1]+' updated ('+numRows+' rows)')}
     else{V[m[1]]=scalar(m[2]);log(m[1]+' = '+V[m[1]])}}
    else{const r=scalar(line);log(String(r))}
   }catch(e){throw new Error('line '+(ln+1)+': '+e.message)}});
  if(ops){renderSheet();scheduleAutosave()}};
 const EX='// Macro commands (one per line, // for comments)\n// Column names are the letters shown in the sheet header.\nscale = 2.5\nC = A*scale + sin(B)      // fills column C row by row\nD = (A - mean(A))/sd(A)   // z-score using whole-column stats\ntype "Mean of A:"\ntype mean(A)\nsort A desc\nplot';
 function console_(){
  let saved='';try{saved=localStorage.getItem('ps_macro')||''}catch(e){}
  showPrompt('Macro Console','<textarea id="mcS" rows="9" style="width:100%;font-family:monospace;font-size:12px">'+(saved||EX).replace(/&/g,'&amp;').replace(/</g,'&lt;')+'</textarea><div style="margin:6px 0"><button id="mcR" type="button">▶ Run</button> <button id="mcX" type="button">Examples</button></div><pre id="mcO" style="background:#111;color:#9f9;padding:6px;min-height:60px;max-height:160px;overflow:auto;font-size:12px;margin:0">Ready. Commands: name = expr · type expr · sort COL [desc] · new NAME · del COL · plot · aggregates sum/mean/max/min/count/sd/median(COL)</pre>',()=>{});
  setTimeout(()=>{mcR.onclick=()=>{const out=[];try{localStorage.setItem('ps_macro',mcS.value)}catch(e){}try{P.macro(mcS.value,s=>out.push(s));out.push('✔ done')}catch(e){out.push('✖ '+e.message)}mcO.textContent=out.join('\n');setStatus('Macro finished.')};mcX.onclick=()=>{mcS.value=EX}},40);
 }
 P.hook('mMacroConsole',console_);const b=document.getElementById('mMacroConsole');if(b)b.textContent='⌨ Macro Console (scripted column math)…';
})();
;
(function(){
 const P=window.PSX;P.ufn=P.ufn||{};
 const KEY='ps_userfns';
 P.defineFns=src=>{const ok=[],bad=[];src.split('\n').forEach((raw,i)=>{const l=raw.replace(/(\/\/|#).*$/,'').trim();if(!l)return;const m=/^([A-Za-z_]\w*)\s*\(([^)]*)\)\s*=\s*(.+)$/.exec(l);
  if(!m){bad.push('line '+(i+1)+': use  name(args) = expression');return}
  const [,n,a,e]=m;if((n in window)&&!P.ufn[n]){bad.push('line '+(i+1)+': "'+n+'" is a reserved name');return}
  try{const f=new Function(...a.split(',').map(s=>s.trim()).filter(Boolean),'with(Math){return ('+e+')}');f.apply(null,a.split(',').filter(s=>s.trim()).map(()=>1));P.ufn[n]=f;window[n]=f;ok.push(n+'('+a.trim()+')')}catch(er){if(!(er instanceof ReferenceError)||/is not defined/.test(er.message)){bad.push('line '+(i+1)+': '+er.message)}else bad.push('line '+(i+1)+': '+er.message)}});return{ok,bad}};
 try{const s=localStorage.getItem(KEY);if(s)P.defineFns(s)}catch(e){}
 function ui(){
  let s='';try{s=localStorage.getItem(KEY)||''}catch(e){}
  showPrompt('User Functions','<div class="small" style="margin-bottom:6px">Define reusable functions (JavaScript math). They work in the <b>Macro Console</b> and below. Example: <code>gauss(x,m,s) = exp(-0.5*((x-m)/s)**2)</code></div><textarea id="ufS" rows="5" style="width:100%;font-family:monospace;font-size:12px">'+(s||'sq(x) = x*x\ngauss(x,m,s) = exp(-0.5*((x-m)/s)**2)\ncelsius(f) = (f-32)*5/9').replace(/&/g,'&amp;').replace(/</g,'&lt;')+'</textarea><div style="margin:6px 0"><button id="ufD" type="button">💾 Save / Compile</button></div><label>Apply to column <select id="ufC">'+P.opts(0)+'</select> function <select id="ufN"></select> extra args <input id="ufX" placeholder="e.g. 5, 2" style="width:90px"></label> <button id="ufA" type="button">Apply → new column</button><div class="small" id="ufM" style="margin-top:6px"></div>',()=>{});
  setTimeout(()=>{const fill=()=>{ufN.innerHTML=Object.keys(P.ufn).map(k=>'<option>'+k+'</option>').join('')};fill();
   ufD.onclick=()=>{Object.keys(P.ufn).forEach(k=>{delete window[k];delete P.ufn[k]});const r=P.defineFns(ufS.value);try{localStorage.setItem(KEY,ufS.value)}catch(e){}fill();ufM.textContent=(r.ok.length?'Defined: '+r.ok.join(', ')+'. ':'')+r.bad.join(' | ')};
   ufA.onclick=()=>{const f=P.ufn[ufN.value];if(!f)return ufM.textContent='Save a function first.';const ex=ufX.value.split(',').map(s=>s.trim()).filter(Boolean).map(Number);if(ex.some(v=>!isFinite(v)))return ufM.textContent='Extra args must be numbers.';
    const X=P.num(columns[+ufC.value]);const out=X.map(v=>{if(!isFinite(v))return '';try{const r=f(v,...ex);return isFinite(r)?r:''}catch(e){return ''}});P.addCol(ufN.value+'('+columns[+ufC.value].name+')',out);ufM.textContent='Added column.';setStatus('Applied '+ufN.value+' to column '+columns[+ufC.value].name+'.')}},40);
 }
 P.hook('mUserFunctions',ui);const b=document.getElementById('mUserFunctions');if(b)b.textContent='ƒ User Functions (custom formulas)…';
})();
;
(function(){
 const P=window.PSX;
 P.addAfter=(after,id,label,fn)=>{const a=document.getElementById(after);if(!a||document.getElementById(id))return;const b=document.createElement('button');b.id=id;b.innerHTML=label;b.onclick=fn;a.after(b);return b};
 P.polyAt=(xs,ys,deg,x0,w)=>{const m=deg+1,N=Array.from({length:m},()=>new Array(m).fill(0)),B=new Array(m).fill(0);
  for(let i=0;i<xs.length;i++){const wt=w?w[i]:1,pw=[1];for(let k=1;k<=2*deg;k++)pw.push(pw[k-1]*(xs[i]-x0));for(let r=0;r<m;r++){for(let c=0;c<m;c++)N[r][c]+=wt*pw[r+c];B[r]+=wt*pw[r]*ys[i]}}
  const C=P.inv(N);return C?C[0].reduce((s,v,j)=>s+v*B[j],0):NaN};
 P.savgol=(y,w,d)=>{const n=y.length,h=(w-1)/2,o=new Array(n);for(let i=0;i<n;i++){const s=Math.max(0,Math.min(n-w,i-h)),xs=[],ys=[];for(let j=s;j<s+w;j++){xs.push(j);ys.push(y[j])}o[i]=P.polyAt(xs,ys,d,i)}return o};
 P.medfilt=(y,w)=>{const n=y.length,h=(w-1)/2;return y.map((_,i)=>{const a=y.slice(Math.max(0,i-h),Math.min(n,i+h+1)).sort((p,q)=>p-q),k=a.length;return k%2?a[(k-1)/2]:(a[k/2-1]+a[k/2])/2})};
 P.lowess=(x,y,f)=>{const n=x.length,k=Math.max(3,Math.ceil(f*n)),rw=new Array(n).fill(1);let fit=new Array(n);
  for(let it=0;it<3;it++){for(let i=0;i<n;i++){const d=x.map(v=>Math.abs(v-x[i])),sd=[...d].sort((a,b)=>a-b),h=sd[k-1]||1e-12,w=d.map((v,j)=>{const u=v/(h||1e-12);return u<1?Math.pow(1-u**3,3)*rw[j]:0});fit[i]=P.polyAt(x,y,1,x[i],w)}
   if(it<2){const r=y.map((v,i)=>Math.abs(v-fit[i])),s=[...r].sort((a,b)=>a-b),m=((s[(n-1)>>1]+s[n>>1])/2||0)*6||1e-12;for(let i=0;i<n;i++){const u=r[i]/m;rw[i]=u<1?(1-u*u)**2:0}}}return fit};
 function smooth(){
  if(!columns.length)return setStatus('Add data first.');
  showPrompt('Smoothing Filters','<label>Y column<br><select id="smY" style="width:100%">'+P.opts(Math.min(1,columns.length-1))+'</select></label><br><br><label>Method<br><select id="smM" style="width:100%"><option value="sg">Savitzky–Golay</option><option value="med">Median filter</option><option value="lo">LOWESS (robust local regression)</option></select></label><br><br><label>Window points (odd, SG/median) or fraction 0–1 (LOWESS)<br><input class="num" id="smW" value="7" style="width:100%"></label><br><label>Polynomial order (SG)<br><input class="num" id="smP" value="2" style="width:100%"></label><br><label>X column (LOWESS)<br><select id="smX" style="width:100%">'+P.opts(0)+'</select></label>',()=>{
   const yi=+smY.value,m=smM.value,Y=P.num(columns[yi]),idx=Y.map((v,i)=>i).filter(i=>isFinite(Y[i])),y=idx.map(i=>Y[i]),n=y.length;let r;
   if(n<5)return setStatus('Need at least 5 numeric points.');
   if(m==='lo'){let f=parseFloat(smW.value);if(!(f>0&&f<=1))f=.3;if(n>3000)return setStatus('LOWESS is limited to 3000 points.');const X=P.num(columns[+smX.value]),xs=idx.map(i=>X[i]);if(xs.some(v=>!isFinite(v)))return setStatus('X column has gaps where Y has data.');r=P.lowess(xs,y,f)}
   else{let w=parseInt(smW.value);if(!(w>=3))w=5;if(w%2===0)w++;w=Math.min(w,n%2?n:n-1);if(m==='sg'){const d=Math.min(parseInt(smP.value)||2,w-1);r=P.savgol(y,w,d)}else r=P.medfilt(y,w)}
   const out=new Array(numRows).fill('');idx.forEach((i,k)=>out[i]=r[k]);P.addCol({sg:'SavGol',med:'Median',lo:'LOWESS'}[m]+'('+columns[yi].name+')',out);setStatus('Added smoothed column ('+{sg:'Savitzky–Golay',med:'median',lo:'LOWESS'}[m]+').')});
 }
 P.addAfter('aSmooth','aSmoothPro','〜 Smoothing Filters (SG / Median / LOWESS)…',smooth);
})();
;
(function(){
 const P=window.PSX;
 P.spline=(x,y)=>{const n=x.length,h=[],a=[],c=new Array(n).fill(0);for(let i=0;i<n-1;i++)h[i]=x[i+1]-x[i];
  const l=new Array(n).fill(1),mu=new Array(n).fill(0),z=new Array(n).fill(0);
  for(let i=1;i<n-1;i++){const al=3*((y[i+1]-y[i])/h[i]-(y[i]-y[i-1])/h[i-1]);l[i]=2*(x[i+1]-x[i-1])-h[i-1]*mu[i-1];mu[i]=h[i]/l[i];z[i]=(al-h[i-1]*z[i-1])/l[i]}
  const b=[],d=[];for(let j=n-2;j>=0;j--){c[j]=z[j]-mu[j]*c[j+1];b[j]=(y[j+1]-y[j])/h[j]-h[j]*(c[j+1]+2*c[j])/3;d[j]=(c[j+1]-c[j])/(3*h[j])}
  return t=>{let i=0,lo=0,hi=n-2;while(lo<=hi){const m=(lo+hi)>>1;if(x[m]<=t){i=m;lo=m+1}else hi=m-1}const u=t-x[i];return y[i]+b[i]*u+c[i]*u*u+d[i]*u*u*u}};
 P.interp=(x,y,m,kind)=>{const f=kind==='spline'&&x.length>2?P.spline(x,y):(t=>{let i=0,lo=0,hi=x.length-2;while(lo<=hi){const k=(lo+hi)>>1;if(x[k]<=t){i=k;lo=k+1}else hi=k-1}return y[i]+(y[i+1]-y[i])*(t-x[i])/(x[i+1]-x[i])});
  const X=[],Y=[];for(let i=0;i<m;i++){const t=x[0]+(x[x.length-1]-x[0])*i/(m-1);X.push(t);Y.push(f(t))}return{X,Y}};
 P.cumTrapz=(x,y)=>{const o=[0];for(let i=1;i<x.length;i++)o.push(o[i-1]+(x[i]-x[i-1])*(y[i]+y[i-1])/2);return o};
 P.deriv=(x,y)=>y.map((_,i)=>{const a=Math.max(0,i-1),b=Math.min(y.length-1,i+1);return(y[b]-y[a])/(x[b]-x[a])});
 function tool(){
  if(columns.length<2)return setStatus('Needs an X column and a Y column.');
  showPrompt('Interpolate / Integrate / Differentiate','<label>X column<br><select id="ipX" style="width:100%">'+P.opts(0)+'</select></label><br><br><label>Y column<br><select id="ipY" style="width:100%">'+P.opts(1)+'</select></label><br><br><label>Operation<br><select id="ipT" style="width:100%"><option value="lin">Interpolate – linear</option><option value="spline">Interpolate – cubic spline</option><option value="int">Integrate (cumulative trapezoid + area)</option><option value="der">Differentiate (dy/dx)</option></select></label><br><br><label>Output points (interpolation)<br><input class="num" id="ipN" value="200" style="width:100%"></label>',()=>{
   const xi=+ipX.value,yi=+ipY.value;if(xi===yi)return setStatus('X and Y columns must differ.');const X=P.num(columns[xi]),Y=P.num(columns[yi]),p=[];X.forEach((v,i)=>{if(isFinite(v)&&isFinite(Y[i]))p.push([v,Y[i]])});p.sort((a,b)=>a[0]-b[0]);
   const x=[],y=[];p.forEach(q=>{if(x.length&&q[0]===x[x.length-1])return;x.push(q[0]);y.push(q[1])});if(x.length<3)return setStatus('Need at least 3 points with distinct X.');
   const op=ipT.value,nm=columns[yi].name;
   if(op==='lin'||op==='spline'){const m=Math.min(5000,Math.max(3,parseInt(ipN.value)||200)),r=P.interp(x,y,m,op);P.addCol('X interp',r.X,'X');P.addCol(nm+' '+(op==='lin'?'linear':'spline'),r.Y);setStatus('Interpolated to '+m+' points (new columns).')}
   else if(op==='int'){const c=P.cumTrapz(x,y);P.addCol('∫'+nm+'dx',c);setStatus('Area under curve = '+P.f(c[c.length-1],6)+' (trapezoid rule). Cumulative integral added as a column.')}
   else{P.addCol('d'+nm+'/dx',P.deriv(x,y));setStatus('Derivative added as a column (central differences, sorted by X).')}
  });
 }
 P.addAfter('aSmoothPro','aInterp','⤳ Interpolate / Integrate / Differentiate…',tool);
})();
