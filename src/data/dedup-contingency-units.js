/* ===== step 185 (plan 2/20): Accessibility pass 2 — every button, select, input and textarea gets an accessible name and tooltip (kept up to date for dialogs opened later) ===== */
(function(){try{
 const P=window.PSX; if(!P) return;
 const SYM={'+':'Add','−':'Remove','-':'Remove','×':'Close','✕':'Close','✖':'Close','↶':'Undo','↷':'Redo','🕘':'History','⟳':'Refresh','↻':'Refresh','▶':'Run','⏵':'Run','⏸':'Pause','⚙':'Settings','🔍':'Search','⋯':'More','…':'More','◀':'Previous','▲':'Collapse','▼':'Expand','🔒':'Lock','🗑':'Delete','💾':'Save','📂':'Open','📋':'Copy','✂':'Cut','🎨':'Colours','📈':'Graph','📊':'Chart','🔗':'Link'};
 const pretty=id=>String(id||'').replace(/([a-z0-9])([A-Z])/g,'$1 $2').replace(/[_\-]+/g,' ').replace(/^(btn|b|bt|ps|a)\s+/i,'').replace(/\s+/g,' ').trim();
 function nameOf(el){
  let t=(el.getAttribute('aria-label')||el.title||'').trim(); if(t) return t;
  t=(el.textContent||'').replace(/\s+/g,' ').replace(/\bnew\b$/,'').trim();
  if(t){const s=SYM[t]||SYM[t[0]]; return t.length<=2&&s?s:(/^[\w\s]/.test(t)||t.length>2?t:(s||t))}
  const svgT=el.querySelector&&el.querySelector('svg title,img[alt]'); if(svgT){const a=svgT.textContent||svgT.alt; if(a) return a}
  if(el.id) return pretty(el.id); if(el.dataset){const d=el.dataset.tip||el.dataset.cmd||el.dataset.action||el.dataset.tool||el.dataset.type; if(d) return pretty(d)}
  if(el.className&&typeof el.className==='string'){const c=el.className.split(/\s+/).find(x=>x&&!/^(btn|tool|small|active|icon|mini|ps)$/i.test(x)); if(c) return pretty(c)}
  return '';
 }
 function fieldName(el){
  let t=(el.getAttribute('aria-label')||'').trim(); if(t) return t;
  if(el.id){const l=document.querySelector('label[for="'+CSS.escape(el.id)+'"]'); if(l&&l.textContent.trim()) return l.textContent.trim()}
  const l=el.closest('label'); if(l){const c=l.cloneNode(true);c.querySelectorAll('input,select,textarea,button').forEach(x=>x.remove());const s=c.textContent.replace(/\s+/g,' ').trim(); if(s) return s}
  t=(el.title||el.placeholder||'').trim(); if(t) return t;
  const prev=el.previousElementSibling; if(prev&&/^(LABEL|SPAN|DIV|B|STRONG)$/.test(prev.tagName)){const s=prev.textContent.replace(/\s+/g,' ').trim(); if(s&&s.length<48) return s}
  return pretty(el.id||el.name||'');
 }
 let fixed=0;
 const Q=(r,sel)=>{const a=[...(r.querySelectorAll?r.querySelectorAll(sel):[])];if(r.matches&&r.matches(sel))a.unshift(r);return a};
 function label(root){
  Q(root||document,'button,[role=button],a.btn').forEach(b=>{
   if(b.getAttribute('aria-label')&&b.title) return;
   const n=nameOf(b); if(!n) return;
   if(!b.title){b.title=n;fixed++} if(!b.getAttribute('aria-label')){b.setAttribute('aria-label',n)}
  });
  Q(root||document,'select,input:not([type=hidden]),textarea').forEach(f=>{
   if(f.getAttribute('aria-label')||f.getAttribute('aria-labelledby')) return;
   const n=fieldName(f); if(n){f.setAttribute('aria-label',n.slice(0,80));fixed++}
  });
 }
 label(document);
 let tm=0; const q185=new Set();
 const mo=new MutationObserver(ms=>{
  for(const r of ms){ if(r.type!=='childList')continue; const tg=r.target; if(tg&&tg.closest&&tg.closest('#sheet'))continue;
   r.addedNodes.forEach(n=>{ if(n.nodeType===1){ if(!(n.closest&&n.closest('#sheet'))) q185.add(n); } else if(n.nodeType===3&&tg&&tg.nodeType===1) q185.add(tg); }); }
  if(!q185.size||tm)return;
  tm=setTimeout(()=>{tm=0;const q=[...q185];q185.clear();q.forEach(n=>{if(n.isConnected)label(n)})},250);
 });
 mo.observe(document.body,{childList:true,subtree:true});
 P.labelAll=()=>{fixed=0;label(document);return fixed};
 P.a11yAudit=()=>({buttonsUnlabeled:[...document.querySelectorAll('button')].filter(b=>!b.title&&!b.getAttribute('aria-label')).length,
   fieldsUnlabeled:[...document.querySelectorAll('select,input:not([type=hidden]),textarea')].filter(f=>!f.getAttribute('aria-label')&&!f.getAttribute('aria-labelledby')&&!(f.id&&document.querySelector('label[for="'+CSS.escape(f.id)+'"]'))&&!f.closest('label')).length});
 try{P.bump('v107',185,'Accessibility pass 2: every button, select, input and text area now has a tooltip / accessible name (derived from its text, icon, id or surrounding label) and stays labelled when dialogs open later')}catch(e){}
}catch(e){console.error('step185',e)}})();
;
/* ===== step 186 (plan 3/20): Remove duplicates / unique values — choose key columns, trim + case options, delete (keep first / last), flag, or list unique values with counts ===== */
(function(){try{
 const P=window.PSX; if(!P) return;
 const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
 function keyOf(ci,r,trim,ic){let k='';for(const j of ci){let v=String(columns[j].values[r]??'');if(trim)v=v.trim();if(ic)v=v.toLowerCase();k+=v+'\u0001'}return k}
 function analyse(ci,o){const n=numRows,seen=new Map(),first=[],dup=[],cnt=new Map();
  for(let r=0;r<n;r++){const blank=ci.every(j=>String(columns[j].values[r]??'').trim()==='');if(blank)continue;
   const k=keyOf(ci,r,o.trim,o.ic);if(seen.has(k)){dup.push(r);cnt.set(k,cnt.get(k)+1)}else{seen.set(k,r);first.push(r);cnt.set(k,1)}}
  return{seen,first,dup,cnt,n}}
 P.dedupe=(ci,o)=>{o=Object.assign({mode:'first',trim:true,ic:false},o||{});const A=analyse(ci,o);
  if(o.mode==='first'||o.mode==='last'){
   let drop;
   if(o.mode==='first')drop=new Set(A.dup);
   else{const last=new Map();for(let r=0;r<A.n;r++){const blank=ci.every(j=>String(columns[j].values[r]??'').trim()==='');if(!blank)last.set(keyOf(ci,r,o.trim,o.ic),r)}
    drop=new Set();for(let r=0;r<A.n;r++){const blank=ci.every(j=>String(columns[j].values[r]??'').trim()==='');if(!blank&&last.get(keyOf(ci,r,o.trim,o.ic))!==r)drop.add(r)}}
   if(!drop.size)return{removed:0,kept:A.n,unique:A.first.length};
   snapshotState();
   columns.forEach(c=>{c.values=c.values.filter((_,r)=>!drop.has(r))});
   numRows=Math.max(A.n-drop.size,1);columns.forEach(c=>{while(c.values.length<numRows)c.values.push('')});
   try{const sh=sheets[activeSheetIdx];if(sh)sh.numRows=numRows}catch(e){}
   renderSheet();scheduleAutosave();return{removed:drop.size,kept:A.n-drop.size,unique:A.first.length}}
  if(o.mode==='flag'){const dupSet=new Set(A.dup),occ=new Map(),vals=[];
   for(let r=0;r<A.n;r++){const blank=ci.every(j=>String(columns[j].values[r]??'').trim()==='');if(blank){vals.push('');continue}
    const k=keyOf(ci,r,o.trim,o.ic);occ.set(k,(occ.get(k)||0)+1);vals.push(occ.get(k)>1?'duplicate #'+occ.get(k):'unique')}
   P.addCol('Duplicate flag',vals,'L');return{flagged:A.dup.length,unique:A.first.length}}
  if(o.mode==='unique'){const rows=A.first,cols=ci.map(j=>rows.map(r=>String(columns[j].values[r]??'')));
   ci.forEach((j,i)=>P.addCol((columns[j].longName||columns[j].name)+' (unique)',cols[i],columns[j].type==='X'?'Y':columns[j].type));
   P.addCol('Count',rows.map(r=>A.cnt.get(keyOf(ci,r,o.trim,o.ic))),'Y');return{unique:rows.length,flagged:A.dup.length}}};
 function dialog(){
  if(!columns.length)return setStatus('Add data first.');
  showPrompt('Remove duplicates / unique values',
   '<div class="small">Rows count as duplicates when <b>all ticked columns</b> hold the same values. Blank rows are ignored.</div><div id="ddCols" style="max-height:130px;overflow:auto;border:1px solid #ccc;padding:6px;margin:6px 0">'
   +columns.map((c,i)=>'<label style="display:block"><input type="checkbox" class="ddC" value="'+i+'" checked> '+esc(P.cn(c))+'</label>').join('')+'</div>'
   +'<label>Action <select id="ddM" style="width:100%"><option value="first">Delete duplicate rows (keep first)</option><option value="last">Delete duplicate rows (keep last)</option><option value="flag">Flag duplicates in a new column (no deletion)</option><option value="unique">List unique values with counts in new columns</option></select></label><br><br>'
   +'<label><input type="checkbox" id="ddT" checked> Ignore leading / trailing spaces</label><br><label><input type="checkbox" id="ddI"> Ignore upper / lower case</label>'
   +'<div id="ddP" class="small" style="margin-top:8px"></div>',
   ()=>{const ci=[...document.querySelectorAll('.ddC')].filter(x=>x.checked).map(x=>+x.value);if(!ci.length)return setStatus('Tick at least one column.');
    const r=P.dedupe(ci,{mode:ddM.value,trim:ddT.checked,ic:ddI.checked});
    setStatus(r.removed!==undefined?(r.removed?'Removed '+r.removed+' duplicate row(s); '+r.kept+' row(s) remain.':'No duplicates found.'):(r.flagged+' duplicate row(s), '+r.unique+' unique.'))});
  const upd=()=>{const ci=[...document.querySelectorAll('.ddC')].filter(x=>x.checked).map(x=>+x.value);if(!ci.length){ddP.textContent='';return}
   const A=analyse(ci,{trim:ddT.checked,ic:ddI.checked});ddP.textContent='Preview: '+A.dup.length+' duplicate row(s) among '+(A.dup.length+A.first.length)+' non-blank rows ('+A.first.length+' unique).'};
  setTimeout(()=>{['.ddC','#ddT','#ddI'].forEach(s=>document.querySelectorAll(s).forEach(e=>e.addEventListener('change',upd)));upd()},40)}
 P.addAfter('mSortCol','mRemDup','⧉ Remove Duplicates / Unique Values…',dialog);
 const b=document.getElementById('mRemDup');if(b)b.insertAdjacentHTML('beforeend',' <span class="tag">new</span>');
 P.dedupe186=dialog;
 try{P.bump('v108',186,'Remove duplicates / unique values: key columns, trim and case options, delete (keep first or last), flag in a new column, or list unique values with counts; live preview and undo')}catch(e){}
}catch(e){console.error('step186',e)}})();
;
/* ===== step 187 (plan 4/20): Contingency tables — cross-tabulation, chi-square (Yates for 2×2), Fisher exact, McNemar, odds ratio, Cramér's V, expected counts and standardised residuals ===== */
(function(){try{
 const P=window.PSX; if(!P) return;
 const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])),fm=P.f;
 const lf=n=>n<2?0:P.lgamma(n+1);
 function crosstab(a,b){const ra=[],cb=[],ma=new Map(),mb=new Map(),cells=new Map();
  for(let i=0;i<a.length;i++){const x=String(a[i]??'').trim(),y=String(b[i]??'').trim();if(x===''||y==='')continue;
   if(!ma.has(x)){ma.set(x,ra.length);ra.push(x)}if(!mb.has(y)){mb.set(y,cb.length);cb.push(y)}const k=ma.get(x)+','+mb.get(y);cells.set(k,(cells.get(k)||0)+1)}
  const num=l=>l.every(v=>isFinite(v)&&v!=='');const so=(l,m)=>{const t=l.slice();if(num(t))t.sort((p,q)=>p-q);else t.sort();return t};
  const ro=so(ra),co=so(cb);return{rows:ro,cols:co,O:ro.map(r=>co.map(c=>cells.get(ma.get(r)+','+mb.get(c))||0))}}
 function fisher2(a,b,c,d){const r1=a+b,r2=c+d,c1=a+c,n=r1+r2,lp=x=>lf(r1)+lf(r2)+lf(c1)+lf(n-c1)-lf(n)-lf(x)-lf(r1-x)-lf(c1-x)-lf(r2-c1+x);
  const lo=Math.max(0,c1-r2),hi=Math.min(r1,c1),p0=lp(a);let p=0,pl=0,pr=0;
  for(let x=lo;x<=hi;x++){const q=lp(x);if(q<=p0+1e-7)p+=Math.exp(q);if(x<=a)pl+=Math.exp(q);if(x>=a)pr+=Math.exp(q)}return{p:Math.min(1,p),left:Math.min(1,pl),right:Math.min(1,pr)}}
 function binomTwo(k,n){const lp=x=>lf(n)-lf(x)-lf(n-x)-n*Math.LN2,p0=lp(k);let p=0;for(let x=0;x<=n;x++){const q=lp(x);if(q<=p0+1e-9)p+=Math.exp(q)}return Math.min(1,p)}
 function analyse(O){const R=O.length,C=O[0].length,rs=O.map(r=>r.reduce((s,v)=>s+v,0)),cs=O[0].map((_,j)=>O.reduce((s,r)=>s+r[j],0)),n=rs.reduce((s,v)=>s+v,0);
  if(R<2||C<2||n<1)throw new Error('Need at least a 2×2 table with data.');
  const E=O.map((r,i)=>r.map((_,j)=>rs[i]*cs[j]/n));let chi=0,low=0;E.forEach((r,i)=>r.forEach((e,j)=>{if(e<5)low++;if(e>0)chi+=(O[i][j]-e)**2/e}));
  const df=(R-1)*(C-1),res={R,C,rs,cs,n,E,chi,df,p:P.chiP(chi,df),lowPct:100*low/(R*C),
   V:Math.sqrt(chi/(n*Math.min(R-1,C-1))),resid:O.map((r,i)=>r.map((o,j)=>{const e=E[i][j];const v=e*(1-rs[i]/n)*(1-cs[j]/n);return v>0?(o-e)/Math.sqrt(v):NaN}))};
  if(R===2&&C===2){const[[a,b],[c,d]]=O;const det=Math.abs(a*d-b*c),y=Math.max(0,det-n/2);res.yates=rs[0]*rs[1]*cs[0]*cs[1]>0?n*y*y/(rs[0]*rs[1]*cs[0]*cs[1]):NaN;res.yatesP=P.chiP(res.yates,1);
   res.fisher=fisher2(a,b,c,d);const z=(a===0||b===0||c===0||d===0)?[a+.5,b+.5,c+.5,d+.5]:[a,b,c,d];res.OR=(z[0]*z[3])/(z[1]*z[2]);const se=Math.sqrt(1/z[0]+1/z[1]+1/z[2]+1/z[3]);res.orLo=Math.exp(Math.log(res.OR)-1.959964*se);res.orHi=Math.exp(Math.log(res.OR)+1.959964*se);res.orCorr=z!==O;res.phi=(a*d-b*c)/Math.sqrt(rs[0]*rs[1]*cs[0]*cs[1]);
   const nd=b+c;res.mcn={b,c,stat:nd?(Math.abs(b-c)-1)**2/nd:0,p:nd?(nd<=25?binomTwo(Math.min(b,c),nd):P.chiP((Math.abs(b-c)-1)**2/nd,1)):1,exact:nd<=25}}
  return res}
 P.contingency=analyse;P.crosstab=crosstab;P.fisher2=fisher2;
 const TH='style="border:1px solid #999;padding:3px 7px;background:#e8eef7;text-align:right"',TD='style="border:1px solid #ccc;padding:3px 7px;text-align:right"';
 function tbl(rl,cl,M,f,tot){const hd='<tr><th '+TH+'></th>'+cl.map(c=>'<th '+TH+'>'+esc(c)+'</th>').join('')+(tot?'<th '+TH+'>Total</th>':'')+'</tr>';
  return '<table style="border-collapse:collapse;font-size:12px">'+hd+M.map((r,i)=>'<tr><th '+TH+'>'+esc(rl[i])+'</th>'+r.map((v,j)=>'<td '+TD+(f&&Math.abs(v)>=2&&f.res?' title="|z|≥2"':'')+'>'+(f?f(v,i,j):v)+'</td>').join('')+(tot?'<td '+TD+'><b>'+tot[0][i]+'</b></td>':'')+'</tr>').join('')+(tot?'<tr><th '+TH+'>Total</th>'+tot[1].map(v=>'<td '+TD+'><b>'+v+'</b></td>').join('')+'<td '+TD+'><b>'+tot[2]+'</b></td></tr>':'')+'</table>'}
 function show(rl,cl,O,title){let R;try{R=analyse(O)}catch(e){return setStatus('Contingency: '+e.message)}
  const pf=p=>p<0.0001?'< 0.0001':fm(p,4);
  let h='<div style="max-height:62vh;overflow:auto;font-size:13px"><b>Observed counts</b><br>'+tbl(rl,cl,O,null,[R.rs,R.cs,R.n])
   +'<br><b>Expected counts</b><br>'+tbl(rl,cl,R.E,v=>fm(v,2))+'<br><b>Standardised residuals</b> <span class="small">(|z| ≥ 2 flags cells that drive the association)</span><br>'
   +tbl(rl,cl,R.resid,v=>isFinite(v)?'<span style="'+(Math.abs(v)>=2?'color:#c0392b;font-weight:bold':'')+'">'+fm(v,2)+'</span>':'—')
   +'<br><b>Tests</b><table style="border-collapse:collapse;font-size:12px">'
   +'<tr><td '+TD+'>Pearson χ²('+R.df+')</td><td '+TD+'>'+fm(R.chi,4)+'</td><td '+TD+'>p = '+pf(R.p)+'</td></tr>';
  if(R.yates!==undefined)h+='<tr><td '+TD+'>χ² with Yates correction (1)</td><td '+TD+'>'+fm(R.yates,4)+'</td><td '+TD+'>p = '+pf(R.yatesP)+'</td></tr>'
   +'<tr><td '+TD+'>Fisher exact (two-sided)</td><td '+TD+'>—</td><td '+TD+'>p = '+pf(R.fisher.p)+'</td></tr>'
   +'<tr><td '+TD+'>Fisher exact (one-sided: less / greater)</td><td '+TD+'>—</td><td '+TD+'>'+pf(R.fisher.left)+' / '+pf(R.fisher.right)+'</td></tr>'
   +'<tr><td '+TD+'>McNemar (paired b='+R.mcn.b+', c='+R.mcn.c+')</td><td '+TD+'>'+(R.mcn.exact?'exact':'χ² = '+fm(R.mcn.stat,4))+'</td><td '+TD+'>p = '+pf(R.mcn.p)+'</td></tr>';
  h+='</table><br><b>Effect size</b><br>Cramér\'s V = '+fm(R.V,4)+' ('+(R.V<.1?'negligible':R.V<.3?'small':R.V<.5?'medium':'large')+')'
   +(R.phi!==undefined?'; φ = '+fm(R.phi,4)+'<br>Odds ratio = '+fm(R.OR,4)+', 95% CI '+fm(R.orLo,3)+' – '+fm(R.orHi,3)+(R.orCorr?' (0.5 added to every cell because one cell is 0)':''):'')
   +(R.lowPct>20?'<br><span style="color:#c0392b">⚠ '+fm(R.lowPct,0)+'% of expected counts are below 5 — the χ² approximation is unreliable'+(R.yates!==undefined?'; prefer Fisher exact.':'; combine categories or use an exact test.')+'</span>':'')+'</div>';
  showPrompt(title||'Contingency table',h,()=>{});setStatus('Contingency: χ²('+R.df+') = '+fm(R.chi,3)+', p = '+pf(R.p)+', Cramér\'s V = '+fm(R.V,3)+'.')}
 function dialog(){
  if(!columns.length)return setStatus('Add data first.');
  showPrompt('Contingency table / chi-square / Fisher / McNemar',
   '<label>Layout<br><select id="ctL" style="width:100%"><option value="cat">Two categorical columns (cross-tabulate the raw values)</option><option value="cnt">Selected columns already hold counts (rows × columns)</option></select></label><br><br>'
   +'<div id="ctA"><label>Row variable<br><select id="ctR" style="width:100%">'+P.opts(0)+'</select></label><br><br><label>Column variable<br><select id="ctC" style="width:100%">'+P.opts(Math.min(1,columns.length-1))+'</select></label></div>'
   +'<div id="ctB" style="display:none"><div class="small">Tick the count columns; each worksheet row is a table row.</div><div style="max-height:110px;overflow:auto;border:1px solid #ccc;padding:6px">'+columns.map((c,i)=>'<label style="display:block"><input type="checkbox" class="ctK" value="'+i+'"'+(i<2?' checked':'')+'> '+esc(P.cn(c))+'</label>').join('')+'</div></div>',
   ()=>{if(ctL.value==='cat'){const a=columns[+ctR.value].values,b=columns[+ctC.value].values,t=crosstab(a,b);if(t.rows.length<2||t.cols.length<2)return setStatus('Each variable needs at least two different values.');show(t.rows,t.cols,t.O,'Cross-tabulation: '+(columns[+ctR.value].longName||columns[+ctR.value].name)+' × '+(columns[+ctC.value].longName||columns[+ctC.value].name))}
    else{const ci=[...document.querySelectorAll('.ctK')].filter(x=>x.checked).map(x=>+x.value);if(ci.length<2)return setStatus('Tick at least two count columns.');
     const cols=ci.map(j=>P.num(columns[j])),keep=[];for(let r=0;r<numRows;r++)if(cols.every(c=>isFinite(c[r])&&c[r]>=0))keep.push(r);if(keep.length<2)return setStatus('Need at least two rows of non-negative counts.');
     show(keep.map(r=>'Row '+(r+1)),ci.map(j=>columns[j].longName||columns[j].name),keep.map(r=>cols.map(c=>c[r])),'Contingency table (counts)')}});
  setTimeout(()=>{ctL.onchange=()=>{ctA.style.display=ctL.value==='cat'?'':'none';ctB.style.display=ctL.value==='cat'?'none':''}},30)}
 P.addAfter('aAnova2','aCont','▦ Contingency Table (χ², Fisher, McNemar)…',dialog);
 const b=document.getElementById('aCont');if(b)b.insertAdjacentHTML('beforeend',' <span class="tag">new</span>');
 P.cont187=dialog;
 try{P.bump('v109',187,'Contingency tables: cross-tabulate two categorical columns or use a count table; Pearson chi-square, Yates, Fisher exact (two- and one-sided), McNemar, odds ratio with CI, Cramér\'s V, phi, expected counts, standardised residuals and low-count warning')}catch(e){}
}catch(e){console.error('step187',e)}})();
;
/* ===== step 188 (plan 5/20): Homogeneity of variance — Bartlett, Levene (mean), Brown–Forsythe (median) and Fligner–Killeen tests with per-group SD table and an ANOVA-choice hint ===== */
(function(){try{
 const P=window.PSX; if(!P) return;
 const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])),fm=P.f;
 const mean=a=>a.reduce((s,v)=>s+v,0)/a.length,med=a=>{const s=a.slice().sort((x,y)=>x-y),n=s.length;return n%2?s[(n-1)/2]:(s[n/2-1]+s[n/2])/2};
 const vr=a=>{const m=mean(a);return a.reduce((s,v)=>s+(v-m)**2,0)/(a.length-1)};
 function bartlett(G){const k=G.length,n=G.map(g=>g.length),N=n.reduce((s,v)=>s+v,0),v=G.map(vr),sp=v.reduce((s,x,i)=>s+(n[i]-1)*x,0)/(N-k);
  const num=(N-k)*Math.log(sp)-v.reduce((s,x,i)=>s+(n[i]-1)*Math.log(x),0),den=1+(1/(3*(k-1)))*(n.reduce((s,m)=>s+1/(m-1),0)-1/(N-k)),T=num/den;return{stat:T,df:k-1,p:P.chiP(T,k-1)}}
 function levene(G,center){const k=G.length,n=G.map(g=>g.length),N=n.reduce((s,v)=>s+v,0),Z=G.map(g=>{const c=center==='median'?med(g):mean(g);return g.map(x=>Math.abs(x-c))}),zm=Z.map(mean),zg=Z.flat().reduce((s,v)=>s+v,0)/N;
  const num=n.reduce((s,m,i)=>s+m*(zm[i]-zg)**2,0),den=Z.reduce((s,z,i)=>s+z.reduce((t,x)=>t+(x-zm[i])**2,0),0),W=(N-k)/(k-1)*num/den;return{stat:W,df:k-1,df2:N-k,p:P.pF(W,k-1,N-k)}}
 function fligner(G){const k=G.length,n=G.map(g=>g.length),N=n.reduce((s,v)=>s+v,0),A=G.map(g=>{const m=med(g);return g.map(x=>Math.abs(x-m))}),all=[];A.forEach((a,gi)=>a.forEach(v=>all.push({v,gi})));
  all.sort((a,b)=>a.v-b.v);const rk=new Array(all.length);for(let i=0;i<all.length;){let j=i;while(j+1<all.length&&all[j+1].v===all[i].v)j++;const r=(i+j)/2+1;for(let t=i;t<=j;t++)rk[t]=r;i=j+1}
  const sc=new Array(k).fill(0);all.forEach((o,i)=>{sc[o.gi]+=P.qnorm(.5+rk[i]/(2*(N+1)))});const a=all.map((o,i)=>P.qnorm(.5+rk[i]/(2*(N+1)))),am=mean(a),V=a.reduce((s,x)=>s+(x-am)**2,0)/(N-1);
  const T=sc.reduce((s,t,i)=>s+n[i]*(t/n[i]-am)**2,0)/V;return{stat:T,df:k-1,p:P.chiP(T,k-1)}}
 P.varTests=(G)=>{if(G.length<2||G.some(g=>g.length<2))throw new Error('Need at least two groups with two or more values each.');return{bartlett:bartlett(G),levene:levene(G,'mean'),bf:levene(G,'median'),fligner:fligner(G)}};
 const TH='style="border:1px solid var(--line,#999);padding:3px 7px;background:var(--bg-muted,#e8eef7);color:var(--ink,#0f172a);text-align:left"',TD='style="border:1px solid var(--line,#ccc);padding:3px 7px"';
 function show(names,G){let R;try{R=P.varTests(G)}catch(e){return setStatus('Variance tests: '+e.message)}
  const pf=p=>p<0.0001?'< 0.0001':fm(p,4),row=(n,t,note)=>'<tr><td '+TD+'>'+n+'</td><td '+TD+'>'+fm(t.stat,4)+'</td><td '+TD+'>'+t.df+(t.df2?', '+t.df2:'')+'</td><td '+TD+'><b>'+pf(t.p)+'</b></td><td '+TD+' class="small">'+note+'</td></tr>';
  const minP=Math.min(R.bf.p,R.fligner.p),sd=G.map(g=>Math.sqrt(vr(g))),ratio=Math.max(...sd)/Math.min(...sd);
  const h='<div style="max-height:62vh;overflow:auto;font-size:13px"><table style="border-collapse:collapse;font-size:12px"><tr><th '+TH+'>Group</th><th '+TH+'>n</th><th '+TH+'>Mean</th><th '+TH+'>SD</th><th '+TH+'>Variance</th></tr>'
   +G.map((g,i)=>'<tr><td '+TD+'>'+esc(names[i])+'</td><td '+TD+'>'+g.length+'</td><td '+TD+'>'+fm(mean(g),4)+'</td><td '+TD+'>'+fm(sd[i],4)+'</td><td '+TD+'>'+fm(vr(g),4)+'</td></tr>').join('')+'</table>'
   +'<br><table style="border-collapse:collapse;font-size:12px"><tr><th '+TH+'>Test</th><th '+TH+'>Statistic</th><th '+TH+'>df</th><th '+TH+'>p</th><th '+TH+'>Best when</th></tr>'
   +row('Bartlett χ²',R.bartlett,'data are close to normal (sensitive to non-normality)')+row('Levene F (mean)',R.levene,'general purpose')+row('Brown–Forsythe F (median)',R.bf,'skewed or heavy-tailed data (recommended default)')+row('Fligner–Killeen χ²',R.fligner,'most robust to outliers and non-normality')+'</table>'
   +'<br><b>Largest / smallest SD ratio:</b> '+fm(ratio,3)+'<br><b>Reading it:</b> '+(minP<0.05?'variances differ significantly (p &lt; 0.05) — prefer Welch\'s t-test / Welch ANOVA or a rank test instead of the classic equal-variance versions.':'no significant difference in variances — the equal-variance t-test / ANOVA assumption is reasonable.')+'</div>';
  showPrompt('Homogeneity of variance',h,()=>{});setStatus('Variance tests: Brown–Forsythe p = '+pf(R.bf.p)+', Bartlett p = '+pf(R.bartlett.p)+', Fligner–Killeen p = '+pf(R.fligner.p)+'.')}
 function dialog(){
  if(columns.length<1)return setStatus('Add data first.');
  showPrompt('Homogeneity of variance (Bartlett, Levene, Fligner–Killeen)',
   '<label>Layout<br><select id="hvL" style="width:100%"><option value="cols">Each ticked column is one group</option><option value="grp">One values column + one group-label column</option></select></label><br><br>'
   +'<div id="hvA"><div style="max-height:130px;overflow:auto;border:1px solid #ccc;padding:6px">'+columns.map((c,i)=>'<label style="display:block"><input type="checkbox" class="hvK" value="'+i+'"'+(i<3?' checked':'')+'> '+esc(P.cn(c))+'</label>').join('')+'</div></div>'
   +'<div id="hvB" style="display:none"><label>Values<br><select id="hvV" style="width:100%">'+P.opts(1)+'</select></label><br><br><label>Group labels<br><select id="hvG" style="width:100%">'+P.opts(0)+'</select></label></div>',
   ()=>{if(hvL.value==='cols'){const ci=[...document.querySelectorAll('.hvK')].filter(x=>x.checked).map(x=>+x.value);if(ci.length<2)return setStatus('Tick at least two columns.');show(ci.map(j=>columns[j].longName||columns[j].name),ci.map(j=>P.num(columns[j]).filter(isFinite)))}
    else{const v=P.num(columns[+hvV.value]),g=columns[+hvG.value].values,m=new Map();v.forEach((x,i)=>{const k=String(g[i]??'').trim();if(k===''||!isFinite(x))return;if(!m.has(k))m.set(k,[]);m.get(k).push(x)});const names=[...m.keys()];if(names.length<2)return setStatus('Need at least two different group labels.');show(names,names.map(k=>m.get(k)))}});
  setTimeout(()=>{hvL.onchange=()=>{hvA.style.display=hvL.value==='cols'?'':'none';hvB.style.display=hvL.value==='cols'?'none':''}},30)}
 P.addAfter('aAnova','aVarT','≈ Homogeneity of Variance (Bartlett, Levene, Fligner)…',dialog);
 const b=document.getElementById('aVarT');if(b)b.insertAdjacentHTML('beforeend',' <span class="tag">new</span>');
 P.var188=dialog;
 try{P.bump('v110',188,'Homogeneity of variance: Bartlett, Levene, Brown–Forsythe and Fligner–Killeen tests for two or more groups (separate columns or value + label columns), per-group SD table and a Welch/rank-test hint')}catch(e){}
}catch(e){console.error('step188',e)}})();
;
/* ===== step 189 (plan 6/20): Unit converter — 14 quantity families, 130+ units, temperature offsets, custom y = a·x + b; writes a new column or overwrites in place and updates the Units row ===== */
(function(){try{
 const P=window.PSX; if(!P) return;
 const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
 /* factor = how many SI base units in one of this unit */
 const U={
  'Length (m)':{m:1,km:1e3,cm:1e-2,mm:1e-3,'µm':1e-6,nm:1e-9,pm:1e-12,Å:1e-10,fm:1e-15,in:.0254,ft:.3048,yd:.9144,mi:1609.344,nmi:1852,mil:2.54e-5,au:149597870700,ly:9460730472580800,pc:30856775814913670},
  'Mass (kg)':{kg:1,g:1e-3,mg:1e-6,'µg':1e-9,t:1e3,lb:.45359237,oz:.028349523125,st:6.35029318,'short ton':907.18474,'long ton':1016.0469088,u:1.66053906660e-27,ct:2e-4},
  'Time (s)':{s:1,ms:1e-3,'µs':1e-6,ns:1e-9,ps:1e-12,min:60,h:3600,day:86400,week:604800,year:31557600,fs:1e-15},
  'Temperature':{K:1,'°C':1,'°F':1,'°R':1},
  'Pressure (Pa)':{Pa:1,kPa:1e3,MPa:1e6,GPa:1e9,hPa:100,bar:1e5,mbar:100,atm:101325,Torr:101325/760,mmHg:133.322387415,psi:6894.757293168,inHg:3386.389,'dyn/cm²':.1,'kgf/cm²':98066.5},
  'Energy (J)':{J:1,kJ:1e3,MJ:1e6,mJ:1e-3,cal:4.184,kcal:4184,Wh:3600,kWh:3.6e6,eV:1.602176634e-19,keV:1.602176634e-16,MeV:1.602176634e-13,erg:1e-7,BTU:1055.05585262,ftlb:1.3558179483,'L·atm':101.325,'cm⁻¹':1.98644586e-23},
  'Power (W)':{W:1,kW:1e3,MW:1e6,mW:1e-3,'µW':1e-6,hp:745.69987158,'hp (metric)':735.49875,'BTU/h':.29307107,'cal/s':4.184,'erg/s':1e-7},
  'Force (N)':{N:1,kN:1e3,mN:1e-3,'µN':1e-6,dyn:1e-5,lbf:4.4482216152605,kgf:9.80665,ozf:.27801385},
  'Area (m²)':{'m²':1,'km²':1e6,'cm²':1e-4,'mm²':1e-6,'in²':6.4516e-4,'ft²':.09290304,'yd²':.83612736,'mi²':2589988.110336,acre:4046.8564224,ha:1e4,barn:1e-28},
  'Volume (m³)':{'m³':1,L:1e-3,mL:1e-6,'µL':1e-9,'cm³':1e-6,'mm³':1e-9,'in³':1.6387064e-5,'ft³':.028316846592,'gal (US)':.003785411784,'qt (US)':9.46352946e-4,'pt (US)':4.73176473e-4,'fl oz (US)':2.95735295625e-5,'gal (UK)':.00454609,tsp:4.92892159e-6,tbsp:1.478676478e-5,cup:2.365882365e-4,bbl:.158987294928},
  'Speed (m/s)':{'m/s':1,'km/h':1/3.6,mph:.44704,knot:.514444444,'ft/s':.3048,c:299792458,'cm/s':.01,Mach:340.29},
  'Frequency (Hz)':{Hz:1,kHz:1e3,MHz:1e6,GHz:1e9,THz:1e12,mHz:1e-3,rpm:1/60,'rad/s':1/(2*Math.PI)},
  'Angle (rad)':{rad:1,'°':Math.PI/180,mrad:1e-3,arcmin:Math.PI/10800,arcsec:Math.PI/648000,grad:Math.PI/200,turn:2*Math.PI},
  'Data (byte)':{B:1,KB:1e3,MB:1e6,GB:1e9,TB:1e12,KiB:1024,MiB:1048576,GiB:1073741824,TiB:1099511627776,bit:.125,kbit:125,Mbit:125000,Gbit:125e6}};
 const toK={K:v=>v,'°C':v=>v+273.15,'°F':v=>(v-32)*5/9+273.15,'°R':v=>v*5/9},fromK={K:v=>v,'°C':v=>v-273.15,'°F':v=>(v-273.15)*9/5+32,'°R':v=>v*9/5};
 function conv(cat,from,to,v){if(cat==='Temperature')return fromK[to](toK[from](v));const t=U[cat];return v*t[from]/t[to]}
 P.unitConvert=conv;P.unitTable=U;
 const opt=(a,sel)=>a.map(k=>'<option'+(k===sel?' selected':'')+'>'+esc(k)+'</option>').join('');
 function dialog(){
  if(!columns.length)return setStatus('Add data first.');
  const cats=Object.keys(U);
  showPrompt('Unit converter',
   '<label>Column<br><select id="ucC" style="width:100%">'+P.opts(columns.length>1?1:0)+'</select></label><br><br>'
   +'<label>Quantity<br><select id="ucQ" style="width:100%">'+opt(cats.concat(['Custom y = a·x + b']),'Length (m)')+'</select></label><br><br>'
   +'<div id="ucS"><label>From <select id="ucF"></select></label> &nbsp; → &nbsp; <label>To <select id="ucT"></select></label></div>'
   +'<div id="ucK" style="display:none">y = <input id="ucA" type="number" value="1" step="any" style="width:90px"> · x + <input id="ucB" type="number" value="0" step="any" style="width:90px"> &nbsp; unit label <input id="ucU" value="" style="width:70px"></div><br>'
   +'<label>Result <select id="ucM"><option value="new">New column</option><option value="over">Replace this column</option></select></label>'
   +'<div id="ucP" class="small" style="margin-top:8px"></div>',
   ()=>{const ci=+ucC.value,src=P.num(columns[ci]);let f,unit,tag;
    if(ucQ.value.startsWith('Custom')){const a=+ucA.value,b=+ucB.value;f=v=>a*v+b;unit=ucU.value;tag='custom'}
    else{const q=ucQ.value,fr=ucF.value,to=ucT.value;f=v=>conv(q,fr,to,v);unit=to;tag=fr+'→'+to}
    const out=src.map(v=>isFinite(v)?f(v):NaN);
    if(ucM.value==='over'){snapshotState();columns[ci].values=out.map((v,i)=>isFinite(v)?String(+v.toPrecision(12)):columns[ci].values[i]);if(unit&&columns.length)(columns[ci].units=columns[ci].units||'',columns[ci].units=unit);renderSheet();scheduleAutosave()}
    else{const c=P.addCol((columns[ci].longName||columns[ci].name)+' ('+tag+')',out,columns[ci].type==='X'?'Y':columns[ci].type);if(c&&unit)c.units=unit;renderSheet()}
    setStatus('Converted '+out.filter(isFinite).length+' value(s) ('+tag+').')});
  const fill=()=>{const q=ucQ.value,cu=q.startsWith('Custom');ucS.style.display=cu?'none':'';ucK.style.display=cu?'':'none';if(!cu){const ks=Object.keys(U[q]);const base=ks[0];ucF.innerHTML=opt(ks,base);ucT.innerHTML=opt(ks,ks[1]||base)}pv()};
  const pv=()=>{const c=P.num(columns[+ucC.value]).find(isFinite);if(c===undefined){ucP.textContent='';return}let r;if(ucQ.value.startsWith('Custom'))r=(+ucA.value)*c+(+ucB.value);else r=conv(ucQ.value,ucF.value,ucT.value,c);ucP.textContent='Preview: '+c+' → '+(+r.toPrecision(8))};
  setTimeout(()=>{ucQ.onchange=fill;[ucF,ucT,ucC,ucA,ucB].forEach(e=>e.addEventListener('input',pv));[ucF,ucT,ucC].forEach(e=>e.addEventListener('change',pv));fill()},40)}
 P.addAfter('mSortCol','mUnitConv','⚖ Unit Converter…',dialog);
 const b=document.getElementById('mUnitConv');if(b)b.insertAdjacentHTML('beforeend',' <span class="tag">new</span>');
 P.unit189=dialog;
 try{P.bump('v111',189,'Unit converter: 14 quantity families (length, mass, time, temperature, pressure, energy, power, force, area, volume, speed, frequency, angle, data) with 130+ units, plus custom y = a·x + b; new column or in-place, Units row updated, live preview')}catch(e){}
}catch(e){console.error('step189',e)}})();
