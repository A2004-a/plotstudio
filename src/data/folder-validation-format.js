/* ===== step 75 (user request): Import Folder from laptop/desktop — one worksheet + one graph per file, stored in a real Project-Explorer folder (nested sub-folders, saved with the project + autosave); Publication folder tree; graphs linked to their worksheets ===== */
(function(){
 if(window.__ps75) return; window.__ps75=true;
 const P=window.PSX=window.PSX||{}, $=id=>document.getElementById(id);
 P.cur=P.cur||''; window._psFolders=window._psFolders||{};
 const esc=s=>String(s).replace(/[&<>"]/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[m]));
 const tick=()=>new Promise(r=>setTimeout(r,0));
 const fmtSz=n=>n<1024?n+' B':n<1048576?(n/1024).toFixed(1)+' KB':(n/1048576).toFixed(1)+' MB';
 P.hideItem=it=>((it&&it.folder)||'')!==(P.cur||'');
 P.newItemFolder=()=>P.cur||'';

 /* ---------- folder tree in Project Explorer ---------- */
 function allPaths(){const set=new Set(Object.keys(window._psFolders||{}).filter(k=>k));
  const add=f=>{if(!f)return;const p=f.split('/');for(let i=1;i<=p.length;i++)set.add(p.slice(0,i).join('/'))};
  (window.sheets||[]).forEach(s=>add(s.folder));(window.graphs||[]).forEach(g=>add(g.folder));(window.reports||[]).forEach(r=>add(r.folder));[...set].forEach(add);
  return [...set].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}))}
 function cnt(path){let s=0,g=0,r=0;(window.sheets||[]).forEach(x=>{if((x.folder||'')===path)s++});(window.graphs||[]).forEach(x=>{if((x.folder||'')===path)g++});(window.reports||[]).forEach(x=>{if((x.folder||'')===path)r++});return{s,g,r}}
 function renderTree(){
  const box=$('ps75Tree'); if(!box) return; const cur=P.cur||'';
  const row=(path,label,depth,icon)=>{const c=cnt(path),on=cur===path;
   return '<div class="tree-node'+(on?' active':'')+'" data-p="'+esc(path)+'" style="padding-left:'+(4+depth*12)+'px" title="'+esc(path||'Project root')+'"><span class="ic">'+icon+'</span><span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+esc(label)+'</span><span class="small" style="opacity:.6;white-space:nowrap">'+c.g+'📈 '+c.s+'🗂'+(c.r?' '+c.r+'📄':'')+'</span>'+
    (path&&on?'<span class="ps75act" data-a="move" title="Move the active worksheet + graph into this folder">⇥</span><span class="ps75act" data-a="ren" title="Rename folder">✎</span><span class="ps75act" data-a="del" title="Delete folder and everything in it">🗑</span>':'')+'</div>'};
  let h=row('','Project (root)',0,'📂');
  allPaths().forEach(p=>{const parts=p.split('/');h+=row(p,parts[parts.length-1],parts.length,p===cur?'📂':'📁')});
  box.innerHTML=h;
 }
 P.renderFolders=renderTree;
 function refreshAll(){try{renderSheetTabs()}catch(e){}try{renderGraphTabs()}catch(e){}try{if(window.renderReportTabs)renderReportTabs()}catch(e){}renderTree()}
 function openFirstIn(path){
  const gs=window.graphs||[],ss=window.sheets||[];
  const gi=gs.findIndex(g=>(g.folder||'')===path&&g.sheetRef), si=ss.findIndex(s=>(s.folder||'')===path);
  try{ if(gi>=0)loadGraph(gi); else if(si>=0)loadSheet(si); }catch(e){console.warn('ps75 open',e)}
 }
 function selectFolder(path,open){P.cur=path;refreshAll();if(open)openFirstIn(path);if(window.scheduleAutosave)scheduleAutosave()}
 P.selectFolder=selectFolder;
 function promptName(title,val,cb){
  showPrompt(title,'<label>Folder name<br><input class="num" style="width:100%" id="ps75PN" value="'+esc(val||'')+'"></label>',()=>{const v=($('ps75PN').value||'').replace(/[\/\\]/g,'-').trim();if(v)cb(v)});
 }
 function treeClick(e){
  const row=e.target.closest('.tree-node'); if(!row) return; const path=row.dataset.p, act=e.target.closest('.ps75act');
  if(!act){selectFolder(path,true);return}
  const a=act.dataset.a;
  if(a==='move'){snapshotState();const s=sheets[activeSheetIdx],g=graphs[activeGraphIdx],vr=document.getElementById('view-report');if(s)s.folder=path;if(g)g.folder=path;if(vr&&vr.classList.contains('active')&&window.reports&&reports[activeReportIdx])reports[activeReportIdx].folder=path;refreshAll();setStatus('Moved active item into folder “'+path+'”.');scheduleAutosave()}
  else if(a==='ren'){const old=path,parts=old.split('/'),base=parts.pop();promptName('Rename folder',base,nv=>{const np=(parts.concat(nv)).join('/'),fix=f=>f===old?np:(f&&f.startsWith(old+'/')?np+f.slice(old.length):f);
    snapshotState();sheets.forEach(s=>{s.folder=fix(s.folder||'')});graphs.forEach(g=>{g.folder=fix(g.folder||'')});(window.reports||[]).forEach(r=>{r.folder=fix(r.folder||'')});
    const m=window._psFolders,nm={};Object.keys(m).forEach(k=>{nm[fix(k)]=m[k]});window._psFolders=nm;if(P.cur)P.cur=fix(P.cur);refreshAll();scheduleAutosave()})}
  else if(a==='del'){const inF=x=>{const f=x.folder||'';return f===path||f.startsWith(path+'/')},n=sheets.filter(inF).length+graphs.filter(inF).length;
   showConfirm('Delete folder','Delete folder “'+path+'” with its '+sheets.filter(inF).length+' worksheet(s), '+graphs.filter(inF).length+' graph(s), and '+(window.reports||[]).filter(inF).length+' report(s)? (Ctrl+Z undoes this.)',()=>{
    snapshotState();const keepS=sheets.filter(x=>!inF(x)),keepG=graphs.filter(x=>!inF(x)),keepR=(window.reports||[]).filter(x=>!inF(x));
    sheets.splice(0,sheets.length,...keepS);graphs.splice(0,graphs.length,...keepG);if(window.reports){reports.splice(0,reports.length,...keepR);if(window.activeReportIdx>=reports.length)window.activeReportIdx=reports.length-1;}
    if(!sheets.length)sheets.push({name:'Sheet1',columns:[{name:'A',longName:'X',type:'X',values:new Array(10).fill('')},{name:'B',longName:'Y',type:'Y',values:new Array(10).fill('')}],numRows:10,folder:''});
    if(!graphs.length)graphs.push(defaultGraphConfig('Graph1'));
    Object.keys(window._psFolders).forEach(k=>{if(k===path||k.startsWith(path+'/'))delete window._psFolders[k]});
    P.cur='';activeSheetIdx=0;columns=sheets[0].columns;numRows=sheets[0].numRows;window._excludedRowIndices=new Set();renderSheet();activeGraphIdx=0;applyGraphToUI(0);refreshAll();setStatus('Folder deleted.');scheduleAutosave()})}
 }
 function initTree(){
  if($('ps75Tree')) return; const pt=$('projectTree'); if(!pt) return;
  const t=pt.querySelector('.tree-title'); if(!t) return;
  const w=document.createElement('div');
  w.innerHTML='<div class="tree-title" style="margin-top:0;display:flex;align-items:center;justify-content:space-between"><span>Folders</span><span><button class="btn" id="ps75ImpBtn" title="Import a folder from your laptop / desktop" style="padding:1px 7px;font-size:12px">📁⇩</button> <button class="btn" id="ps75NewBtn" title="New folder" style="padding:1px 7px;font-size:12px">＋</button></span></div><div id="ps75Tree" style="padding:3px 4px;max-height:190px;overflow:auto"></div>';
  while(w.firstChild)t.after(w.lastChild);
  $('ps75Tree').addEventListener('click',treeClick);
  $('ps75ImpBtn').onclick=()=>openDialog();
  $('ps75NewBtn').onclick=()=>promptName('New folder','',nv=>{const p=(P.cur?P.cur+'/':'')+nv;window._psFolders[p]=window._psFolders[p]||{source:'(empty)',created:new Date().toISOString()};selectFolder(p,false)});
  renderTree();
 }

 /* ---------- parsing ---------- */
 const TEXT=/\.(csv|tsv|txt|dat|asc|prn|tab|log)$/i, XL=/\.(xlsx|xlsm|xls|ods)$/i, JS=/\.json$/i;
 const kindOf=n=>TEXT.test(n)?'text':XL.test(n)?'xlsx':JS.test(n)?'json':null;
 const isNum=v=>{if(v==null)return false;const t=String(v).trim();return t!==''&&isFinite(+t)};
 const mode=a=>{const m=new Map();let b=null,bc=0;a.forEach(v=>{const c=(m.get(v)||0)+1;m.set(v,c);if(c>bc){bc=c;b=v}});return b};
 function sniff(lines){const smp=lines.slice(0,40);
  for(const d of ['\t',';','|',',']){const c=smp.map(l=>l.split(d).length-1),m=mode(c);if(m&&c.filter(x=>x===m).length/c.length>=.6)return d}
  const c=smp.map(l=>l.trim().split(/\s+/).length-1),m=mode(c);if(m&&c.filter(x=>x===m).length/c.length>=.6)return 'ws';return null}
 function textRows(text){
  text=text.replace(/^\uFEFF/,'');
  const lines=text.split(/\r\n|\n|\r/).filter(l=>l.trim()!==''&&!/^\s*(#|%|\/\/)/.test(l)); if(!lines.length)return null;
  const d=sniff(lines); let rows;
  if(d==='ws')rows=lines.map(l=>l.trim().split(/\s+/));
  else if(d&&window.Papa)rows=Papa.parse(lines.join('\n'),{delimiter:d,skipEmptyLines:true}).data;
  else if(d)rows=lines.map(l=>l.split(d)); else rows=lines.map(l=>[l.trim()]);
  rows=rows.map(r=>r.map(c=>String(c==null?'':c).trim()));
  if(d&&d!==',')rows=rows.map(r=>r.map(c=>/^[-+]?\d+,\d+(?:[eE][-+]?\d+)?$/.test(c)?c.replace(',','.'):c));
  return rows;
 }
 function makeTable(rows,hm){
  if(!rows||!rows.length)return null;
  const lens=rows.map(r=>r.length),M=mode(lens)||__psMax([...lens]);
  let s=lens.findIndex(l=>l===M); if(s<0)s=0; rows=rows.slice(s).map(r=>{r=r.slice(0,M);while(r.length<M)r.push('');return r});
  const keep=[];for(let j=0;j<M;j++)if(rows.some(r=>r[j]!==''))keep.push(j);
  if(!keep.length)return null; rows=rows.map(r=>keep.map(j=>r[j]));
  const nn=r=>r.filter(c=>c!=='').length,nm=r=>r.filter(isNum).length,r0=rows[0],r1=rows[1];
  const auto=nm(r0)<nn(r0)&&(!r1||nm(r1)>nm(r0)||nm(r0)===0);
  let head=null; if(hm==='yes'||(hm==='auto'&&auto)){head=r0;rows=rows.slice(1)}
  head=(head||r0.map((_,j)=>'')).map((h,j)=>h||('Col '+(j+1)));
  return {head,rows};
 }
 function jsonTable(txt,hm){
  const j=JSON.parse(txt.replace(/^\uFEFF/,'')),S=v=>v==null?'':typeof v==='object'?JSON.stringify(v):String(v);
  if(Array.isArray(j)){ if(!j.length)return null;
   if(j.every(v=>typeof v!=='object'||v===null))return{head:['value'],rows:j.map(v=>[S(v)])};
   if(j.every(Array.isArray))return makeTable(j.map(r=>r.map(S)),hm);
   const keys=[];j.slice(0,200).forEach(o=>o&&typeof o==='object'&&Object.keys(o).forEach(k=>{if(!keys.includes(k)&&keys.length<60)keys.push(k)}));
   return{head:keys,rows:j.map(o=>keys.map(k=>S(o&&o[k])))};}
  if(j&&typeof j==='object'){const ks=Object.keys(j).filter(k=>Array.isArray(j[k]));
   if(ks.length){const n=__psMax([...ks.map(k=>j[k].length)]);return{head:ks,rows:Array.from({length:n},(_,i)=>ks.map(k=>S(j[k][i])))}}}
  return null;
 }
 async function readTables(it,o){
  const f=it.file,k=it.kind;
  if(k==='text'){const t=makeTable(textRows(await f.text()),o.header);return t?[{name:'',t}]:[]}
  if(k==='json'){const t=jsonTable(await f.text(),o.header);return t?[{name:'',t}]:[]}
  if(k==='xlsx'){ if(!window.XLSX)throw new Error('Spreadsheet reader not available');
   const wb=XLSX.read(await f.arrayBuffer(),{type:'array'}),out=[];
   wb.SheetNames.forEach(n=>{const rows=XLSX.utils.sheet_to_json(wb.Sheets[n],{header:1,raw:true,defval:''}).map(r=>r.map(c=>c==null?'':String(c).trim()));
    const t=makeTable(rows.filter(r=>r.some(c=>c!=='')),o.header);if(t)out.push({name:wb.SheetNames.length>1?n:'',t})});
   return out;}
  return [];
 }

 /* ---------- building worksheets + graphs ---------- */
 const uniq=(base,exists,max)=>{base=(base||'Data').replace(/[\r\n\t]+/g,' ').trim().slice(0,max||26)||'Data';let n=base,i=2;while(exists(n)){const suf=' ('+i+')';n=base.slice(0,(max||26)-suf.length)+suf;i++}return n};
 function build(tab,o){
  let {head,rows}=tab; if(rows.length>o.maxRows)rows=rows.slice(0,o.maxRows);
  const num=head.map((h,j)=>{let ne=0,nu=0;for(const r of rows){const v=r[j];if(v!==''&&v!=null){ne++;if(isNum(v))nu++}}return ne>0&&nu/ne>=.8});
  let cols=head.map((h,j)=>({h,vals:rows.map(r=>r[j]==null?'':String(r[j])),num:num[j]}));
  let xi=cols.findIndex(c=>c.num), ys=[];
  if(xi>=0){cols.forEach((c,j)=>{if(c.num&&j!==xi)ys.push(j)});
   if(!ys.length){cols.unshift({h:'Index',vals:rows.map((_,i)=>String(i+1)),num:true});xi=0;ys=[1+cols.slice(1).findIndex(c=>c.num)]}}
  ys=ys.slice(0,12);
  const columns=cols.map((c,j)=>({name:colLetter(j),longName:c.h,type:j===xi?'X':ys.includes(j)?'Y':'none',values:c.vals}));
  const nr=Math.max(rows.length,1);
  return{columns,numRows:nr,xi,ys,truncated:tab.rows.length>rows.length,rows:rows.length,cols:columns.length,
   xr:xi>=0?(()=>{const v=cols[xi].vals.filter(isNum).map(Number);return v.length?[__psMin([...v]),__psMax([...v])]:null})():null};
 }

 /* ---------- dialog ---------- */
 let S=null;
 async function walk(entry,path,out){
  if(entry.isFile){await new Promise(r=>entry.file(f=>{out.push({file:f,rel:path+entry.name});r()},r))}
  else if(entry.isDirectory){const rd=entry.createReader();let b;do{b=await new Promise((res,rej)=>rd.readEntries(res,rej));for(const e of b)await walk(e,path+entry.name+'/',out)}while(b.length)}
 }
 function setItems(list){
  S.items=list.map(x=>{const rel=(x.rel||x.file.webkitRelativePath||x.file.name).replace(/\\/g,'/');return{file:x.file,rel,kind:kindOf(x.file.name),size:x.file.size,on:true}});
  const first=(S.items[0]||{}).rel||''; const rootName=first.includes('/')?first.split('/')[0]:'Imported files';
  if(!S.nameTouched&&$('ps75Name'))$('ps75Name').value=rootName; S.root=rootName; refreshList();
 }
 const opt=()=>({sub:$('ps75Sub').checked,txt:$('ps75Txt').checked,xl:$('ps75Xl').checked,js:$('ps75Js').checked,graph:$('ps75Gr').checked,gtype:$('ps75Gt').value,index:$('ps75Ix').checked,header:$('ps75Hd').value,maxRows:Math.max(10,+$('ps75MR').value||100000),maxFiles:Math.max(1,+$('ps75MF').value||200),name:($('ps75Name').value||'Imported').replace(/[\/\\]/g,'-').trim()||'Imported'});
 function eligible(){const o=opt();return S.items.filter(it=>{
   if(!it.kind)return false; if(it.kind==='text'&&!o.txt)return false; if(it.kind==='xlsx'&&!o.xl)return false; if(it.kind==='json'&&!o.js)return false;
   if(!o.sub&&it.rel.split('/').length>2)return false; return true})}
 function refreshList(){
  const el=$('ps75List'); if(!el)return; const o=opt(),ok=new Set(eligible());
  const vis=S.items.slice().sort((a,b)=>(ok.has(b)-ok.has(a))||a.rel.localeCompare(b.rel,undefined,{numeric:true}));
  el.innerHTML=vis.slice(0,400).map(it=>{const i=S.items.indexOf(it),can=ok.has(it);return '<div class="'+(can&&it.on?'':'off')+'"><input type="checkbox" data-i="'+i+'" '+(can&&it.on?'checked':'')+(can?'':' disabled')+'><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="'+esc(it.rel)+'">'+esc(it.rel)+'</span><span class="sz">'+(it.kind||'skipped')+' · '+fmtSz(it.size)+'</span></div>'}).join('')+(vis.length>400?'<div>…and '+(vis.length-400)+' more</div>':'');
  const n=[...ok].filter(i=>i.on).length;
  $('ps75Sum').textContent=S.items.length?(n+' of '+S.items.length+' files will be imported'+(n>o.maxFiles?' (first '+o.maxFiles+')':'')):'No folder chosen yet';
  $('ps75Go').disabled=!n;
 }
 function openDialog(pre){
  if($('ps75Back')) return;
  S={items:[],nameTouched:false,busy:false};
  const types=['line','scatter','lineMarkers','bar'],cs=$('chartTypeSelect'),opts=types.map(v=>{const o=cs&&[...cs.options].find(x=>x.value===v);return o?'<option value="'+v+'"'+(v==='lineMarkers'?' selected':'')+'>'+esc(o.text)+'</option>':''}).join('');
  const back=document.createElement('div');back.id='ps75Back';
  back.innerHTML='<div id="ps75Box" role="dialog" aria-modal="true" aria-label="Import folder"><h3><span>📁 Import Folder → Project Folder</span><button type="button" class="x" aria-label="Close">✕</button></h3><div id="ps75Body">'+
   '<div id="ps75Drop">Drop a folder here from your laptop / desktop, or<br><button type="button" class="btn primary" id="ps75PickDir">📁 Choose folder…</button> <button type="button" class="btn" id="ps75PickFiles">📄 Choose files…</button>'+
   '<input type="file" id="ps75InDir" webkitdirectory directory multiple hidden><input type="file" id="ps75InFiles" multiple hidden accept=".csv,.tsv,.txt,.dat,.asc,.prn,.tab,.log,.xlsx,.xlsm,.xls,.ods,.json"></div>'+
   '<div class="ps75grid">'+
   '<label class="full">Project folder name <input type="text" id="ps75Name" placeholder="Imported"></label>'+
   '<label><input type="checkbox" id="ps75Sub" checked> Include sub-folders (nested)</label><label>Header row <select id="ps75Hd"><option value="auto">Auto-detect</option><option value="yes">First row is header</option><option value="no">No header</option></select></label>'+
   '<label><input type="checkbox" id="ps75Txt" checked> CSV / TSV / TXT / DAT</label><label><input type="checkbox" id="ps75Xl" checked> Spreadsheet (.xlsx / .xls)</label>'+
   '<label><input type="checkbox" id="ps75Js" checked> JSON</label><label><input type="checkbox" id="ps75Ix" checked> Add an “_Index” worksheet</label>'+
   '<label><input type="checkbox" id="ps75Gr" checked> Create a graph for each worksheet</label><label>Graph type <select id="ps75Gt">'+opts+'</select></label>'+
   '<label>Max rows / sheet <input type="number" id="ps75MR" value="100000" min="10"></label><label>Max files <input type="number" id="ps75MF" value="200" min="1"></label></div>'+
   '<div id="ps75List" aria-live="polite"></div><div id="ps75Prog"></div></div>'+
   '<div id="ps75Foot"><span id="ps75Sum">No folder chosen yet</span><button type="button" class="btn primary" id="ps75Go" disabled>Import</button><button type="button" class="btn" id="ps75Cancel">Cancel</button></div></div>';
  document.body.appendChild(back);
  const close=()=>{back.remove();document.removeEventListener('keydown',esc2,true)},esc2=e=>{if(e.key==='Escape'&&!S.busy){e.stopPropagation();close()}};
  document.addEventListener('keydown',esc2,true);
  back.addEventListener('click',e=>{if(!S.busy&&(e.target===back||e.target.closest('h3 .x')||e.target.id==='ps75Cancel'))close()});
  $('ps75PickDir').onclick=()=>$('ps75InDir').click(); $('ps75PickFiles').onclick=()=>$('ps75InFiles').click();
  $('ps75InDir').onchange=e=>setItems([...e.target.files].map(f=>({file:f})));
  $('ps75InFiles').onchange=e=>{S.root='Imported files';setItems([...e.target.files].map(f=>({file:f,rel:f.name})))};
  const drop=$('ps75Drop');
  ['dragenter','dragover'].forEach(ev=>drop.addEventListener(ev,e=>{e.preventDefault();drop.classList.add('over')}));
  ['dragleave','drop'].forEach(ev=>drop.addEventListener(ev,e=>{e.preventDefault();drop.classList.remove('over')}));
  drop.addEventListener('drop',async e=>{
   const its=[...(e.dataTransfer.items||[])].map(i=>i.webkitGetAsEntry&&i.webkitGetAsEntry()).filter(Boolean),out=[];
   if(its.length){for(const en of its)await walk(en,'',out);setItems(out)} else setItems([...e.dataTransfer.files].map(f=>({file:f,rel:f.name})));
  });
  $('ps75Name').addEventListener('input',()=>{S.nameTouched=true});
  ['ps75Sub','ps75Txt','ps75Xl','ps75Js','ps75MF'].forEach(id=>$(id).addEventListener('change',refreshList));
  $('ps75List').addEventListener('change',e=>{const i=e.target.dataset.i;if(i!=null){S.items[+i].on=e.target.checked;refreshList()}});
  $('ps75Go').onclick=()=>doImport(close);
  refreshList(); P.dialogState=S;
  if(pre)setItems(pre);
 }

 async function doImport(close){
  if(S.busy)return; S.busy=true; const o=opt(); const todo=eligible().filter(i=>i.on).slice(0,o.maxFiles);
  const prog=$('ps75Prog'); $('ps75Go').disabled=true; $('ps75Cancel').disabled=true;
  prog.innerHTML='<progress max="'+todo.length+'" value="0"></progress><div class="small" id="ps75Pt"></div>';
  snapshotState(); syncActiveSheetFromState(); try{syncActiveGraphFromUI()}catch(e){}
  const rootPath=uniq(o.name,n=>!!window._psFolders[n]||sheets.some(s=>(s.folder||'').split('/')[0]===n)||graphs.some(g=>(g.folder||'').split('/')[0]===n),60);
  const made=[],skipped=[],index=[]; let nS=0,nG=0,firstG=-1,firstS=-1;
  const folders=new Set([rootPath]);
  for(let n=0;n<todo.length;n++){
   const it=todo[n]; $('ps75Pt').textContent=(n+1)+'/'+todo.length+'  '+it.rel; prog.firstChild.value=n; if(n%3===0)await tick();
   try{
    if(it.size>30*1048576){skipped.push([it.rel,'larger than 30 MB']);continue}
    const tabs=await readTables(it,o); if(!tabs.length){skipped.push([it.rel,'no tabular data found']);continue}
    const parts=it.rel.split('/'); parts.pop(); if(parts.length)parts.shift(); // drop the chosen root folder's own name
    const folder=[rootPath].concat(o.sub?parts:[]).join('/'); folders.add(folder); {const pp=folder.split('/');for(let i=1;i<=pp.length;i++)folders.add(pp.slice(0,i).join('/'))}
    for(const tb of tabs){
     const b=build(tb.t,o), base=it.file.name.replace(/\.[^.]+$/,'')+(tb.name?' · '+tb.name:'');
     const sname=uniq(base,x=>sheets.some(s=>s.name===x)),sh={name:sname,columns:b.columns,numRows:b.numRows,folder,src:it.rel+(tb.name?'#'+tb.name:'')};
     sheets.push(sh); nS++; if(firstS<0)firstS=sheets.length-1;
     let gname='';
     if(o.graph&&b.xi>=0&&b.ys.length){
      gname=uniq(base,x=>graphs.some(g=>g.name===x));
      const g=Object.assign(defaultGraphConfig(gname),{type:o.gtype,xCol:b.xi,yCols:b.ys.slice(),folder,sheetRef:sname,title:base,xAxisLabel:b.columns[b.xi].longName,yAxisLabel:b.ys.length===1?b.columns[b.ys[0]].longName:''});
      graphs.push(g); nG++; if(firstG<0)firstG=graphs.length-1;
     }
     index.push([it.rel,sname,String(b.rows),String(b.cols),b.xi>=0?b.columns[b.xi].longName:'—',b.xr?String(+b.xr[0].toPrecision(6)):'',b.xr?String(+b.xr[1].toPrecision(6)):'',gname||'—',b.truncated?'truncated to '+o.maxRows+' rows':'ok']);
     made.push(sname);
    }
   }catch(err){skipped.push([it.rel,String(err&&err.message||err).slice(0,80)])}
  }
  if(o.index&&index.length){
   const heads=['File','Worksheet','Rows','Columns','X column','X min','X max','Graph','Note'];
   const cols=heads.map((h,j)=>({name:colLetter(j),longName:h,type:'none',values:index.map(r=>r[j])}));
   sheets.push({name:uniq('_Index',x=>sheets.some(s=>s.name===x)),columns:cols,numRows:index.length,folder:rootPath,src:'index'});nS++;
  }
  skipped.forEach(s=>{});
  folders.forEach(f=>{window._psFolders[f]=Object.assign(window._psFolders[f]||{},{source:o.name,imported:new Date().toISOString(),files:todo.length-skipped.length,skipped:skipped.length})});
  P.cur=rootPath;
  try{ if(firstG>=0){loadGraph(firstG);switchView('graph')} else if(firstS>=0){loadSheet(firstS);switchView('sheet')} }catch(e){console.warn('ps75 open',e)}
  refreshAll(); scheduleAutosave();
  const msg='Imported folder “'+rootPath+'”: '+nS+' worksheet(s), '+nG+' graph(s)'+(skipped.length?', '+skipped.length+' skipped':'')+'.';
  setStatus(msg);
  $('ps75Body').innerHTML='<h4 style="margin:4px 0">✅ '+esc(msg)+'</h4><p class="small">The folder is now in the <b>Folders</b> tree of the Project Explorer (left). It is saved with <b>File ▸ Save Project</b> and autosaved. Click a worksheet to see its data, or its graph to see the plot — each graph is linked to its own worksheet.</p>'+
   (skipped.length?'<h4 style="margin:8px 0 2px">Skipped</h4><ul id="ps75Res" class="small">'+skipped.slice(0,40).map(s=>'<li>'+esc(s[0])+' — '+esc(s[1])+'</li>').join('')+(skipped.length>40?'<li>…and '+(skipped.length-40)+' more</li>':'')+'</ul>':'');
  const foot=$('ps75Foot'); foot.innerHTML='<span id="ps75Sum"></span><button type="button" class="btn primary" id="ps75Done">Close</button>'; $('ps75Done').onclick=()=>{S.busy=false;close()}; $('ps75Done').focus();
  S.busy=false; P.lastImport={folder:rootPath,sheets:nS,graphs:nG,skipped};
 }

 /* ---------- entry points ---------- */
 function addEntries(){
  const imp=$('mImportCsv');
  if(imp&&!$('mImportFolder')){const b=document.createElement('button');b.id='mImportFolder';b.innerHTML='📁 Import Folder (laptop / desktop)… <span class="tag">new</span>';imp.before(b);b.addEventListener('click',()=>openDialog())}
  const tb=$('tbImport');
  if(tb&&!$('tbImportFolder')){const b=document.createElement('button');b.className=tb.className;b.id='tbImportFolder';b.textContent='📁 Folder';b.title='Import a whole folder: one worksheet + graph per file';tb.after(b);b.onclick=()=>openDialog()}
  initTree();
 }
 P.importFolder=openDialog;
 if(document.readyState==='complete')addEntries();else window.addEventListener('load',()=>{addEntries();setTimeout(addEntries,800)});
 P.bump&&P.bump('v55',75,'Import Folder from laptop/desktop: one worksheet + linked graph per file inside a stored, nested Project-Explorer folder (tree, rename, move, delete); folders saved with project and autosave');
})();
;
/* ===== step 80: worksheet conditional formatting — highlight rules per column (greater/less/between/equal/text/blank/duplicates/top-N/bottom-N) + 2-colour scales; saved with the project, undo-safe, works with huge sheets ===== */
(function(){
  if(window.__ps80) return; window.__ps80=true;
  const $=id=>document.getElementById(id);
  const esc=s=>String(s).replace(/[&<>"]/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[m]));
  const num=v=>{ const t=String(v===undefined||v===null?'':v).trim(); if(t==='') return NaN; let x=Number(t); if(isNaN(x)) x=Number(t.replace(/,/g,'')); return x; };
  const PS=window.PS80=window.PS80||{num,esc};
  PS.selBounds=function(){ const a=window.selAnchor,f=window.selFocus; if(!a||!f) return null; return {ciMin:Math.min(a.ci,f.ci),ciMax:Math.max(a.ci,f.ci),riMin:Math.min(a.ri,f.ri),riMax:Math.max(a.ri,f.ri)}; };
  PS.curCol=-1;
  const OPS=[['gt','is greater than'],['ge','is ≥'],['lt','is less than'],['le','is ≤'],['eq','equals'],['ne','is not equal to'],['btw','is between'],['contains','text contains'],['blank','is blank'],['dup','is a duplicate'],['top','is in the top N'],['bot','is in the bottom N'],['scale','colour scale (low → high)']];
  const opName=o=>(OPS.find(x=>x[0]===o)||[0,o])[1];

  /* ---------- small dialog helper (shared with later steps) ---------- */
  PS.dialog=function(title,html,buttons,onOpen){
    const old=$('ps80Back'); if(old) old.remove();
    const back=document.createElement('div'); back.id='ps80Back';
    back.innerHTML='<div id="ps80Box" role="dialog" aria-modal="true" aria-label="'+esc(title)+'"><h3><span>'+esc(title)+'</span><button type="button" aria-label="Close">✕</button></h3><div id="ps80Body">'+html+'</div><div id="ps80Foot"></div></div>';
    document.body.appendChild(back);
    const close=()=>{ back.remove(); document.removeEventListener('keydown',key,true); };
    const key=e=>{ if(e.key==='Escape'){ e.stopPropagation(); close(); } };
    document.addEventListener('keydown',key,true);
    back.addEventListener('mousedown',e=>{ if(e.target===back) close(); });
    back.querySelector('h3 button').onclick=close;
    const foot=back.querySelector('#ps80Foot');
    const bodyEl=back.querySelector('#ps80Body');
    const isResultView = !!(bodyEl && (bodyEl.querySelector('table') || (!bodyEl.querySelector('input:not([type=hidden]),select,textarea') && (bodyEl.textContent||'').trim().length>20)));
    if(isResultView && typeof window.psExtractReportFromHtml==='function'){
      const rb=document.createElement('button'); rb.type='button'; rb.textContent='📄 Save as Report Sheet';
      rb.onclick=()=>{ const htmlNow=bodyEl.innerHTML; close(); window.psExtractReportFromHtml(title, htmlNow, {open:true}); };
      foot.appendChild(rb);
    }
    (buttons||[['Close',null]]).forEach(([label,fn])=>{ const b=document.createElement('button'); b.type='button'; b.textContent=label; b.onclick=()=>{ if(!fn){ close(); return; } if(fn(bodyEl)!==false) close(); }; foot.appendChild(b); });
    if(onOpen) onOpen(back.querySelector('#ps80Body'),close);
    const f=back.querySelector('select,input,button'); if(f) f.focus();
    return {close,body:back.querySelector('#ps80Body')};
  };
  PS.targetCols=function(){
    let lo=PS.curCol,hi=PS.curCol;
    try{ const b=PS.selBounds(); if(b&&PS.curCol<0){ lo=b.ciMin; hi=b.ciMax; } else if(b&&PS.curCol>=b.ciMin&&PS.curCol<=b.ciMax){ lo=b.ciMin; hi=b.ciMax; } }catch(e){}
    if(lo<0){ if(window.selFocus){ lo=hi=window.selFocus.ci; } }
    if(lo<0||lo===undefined) return [];
    const out=[]; for(let i=lo;i<=hi;i++) if(columns[i]) out.push(i); return out;
  };

  /* ---------- rule evaluation ---------- */
  function prep(c,rules){
    const st={}, n=numRows, vals=c.values;
    if(rules.some(r=>/^(top|bot|scale)$/.test(r.op))){
      const a=[]; let mn=Infinity,mx=-Infinity;
      for(let i=0;i<n;i++){ const x=num(vals[i]); if(isFinite(x)){ a.push(x); if(x<mn) mn=x; if(x>mx) mx=x; } }
      st.min=mn; st.max=mx; st.desc=a.slice().sort((p,q)=>q-p); st.asc=st.desc.slice().reverse();
    }
    if(rules.some(r=>r.op==='dup')){ st.cnt=new Map(); for(let i=0;i<n;i++){ const k=String(vals[i]===undefined?'':vals[i]).trim(); if(k!=='') st.cnt.set(k,(st.cnt.get(k)||0)+1); } }
    return st;
  }
  const hex=h=>{ h=String(h||'#ffffff').replace('#',''); if(h.length===3) h=h.replace(/./g,'$&$&'); return [0,2,4].map(i=>parseInt(h.substr(i,2),16)||0); };
  const lerp=(a,b,t)=>'rgb('+hex(a).map((v,i)=>Math.round(v+(hex(b)[i]-v)*t)).join(',')+')';
  function test(r,v,st){
    const s=String(v===undefined||v===null?'':v).trim(), x=num(v), A=parseFloat(r.a), B=parseFloat(r.b);
    switch(r.op){
      case 'gt': return isFinite(x)&&isFinite(A)&&x>A;
      case 'ge': return isFinite(x)&&isFinite(A)&&x>=A;
      case 'lt': return isFinite(x)&&isFinite(A)&&x<A;
      case 'le': return isFinite(x)&&isFinite(A)&&x<=A;
      case 'eq': return isFinite(A)&&isFinite(x)?x===A:(s!==''&&s.toLowerCase()===String(r.a).trim().toLowerCase());
      case 'ne': return s!==''&&(isFinite(A)&&isFinite(x)?x!==A:s.toLowerCase()!==String(r.a).trim().toLowerCase());
      case 'btw': return isFinite(x)&&isFinite(A)&&isFinite(B)&&x>=Math.min(A,B)&&x<=Math.max(A,B);
      case 'contains': return r.a!==''&&s.toLowerCase().indexOf(String(r.a).toLowerCase())>=0;
      case 'blank': return s==='';
      case 'dup': return s!==''&&(st.cnt.get(s)||0)>1;
      case 'top': { if(!isFinite(x)||!st.desc.length) return false; const N=Math.max(1,parseInt(r.a)||10); return x>=st.desc[Math.min(N,st.desc.length)-1]; }
      case 'bot': { if(!isFinite(x)||!st.asc.length) return false; const N=Math.max(1,parseInt(r.a)||10); return x<=st.asc[Math.min(N,st.asc.length)-1]; }
    }
    return false;
  }
  PS.cfTest=test;

  /* ---------- paint ---------- */
  let queued=false;
  function paint(){
    queued=false;
    const table=$('sheet'); if(!table||typeof columns==='undefined') return;
    table.querySelectorAll('td[data-ps80]').forEach(td=>{ td.style.backgroundColor=''; const i=td.firstElementChild; if(i){ i.style.color=''; } td.removeAttribute('data-ps80'); });
    const cache={};
    table.querySelectorAll('td input[data-ci]').forEach(inp=>{
      const ci=+inp.dataset.ci, c=columns[ci]; if(!c||!c.cf||!c.cf.length) return;
      const st=cache[ci]||(cache[ci]=prep(c,c.cf)), v=c.values[+inp.dataset.ri];
      let bg='',fg='';
      for(const r of c.cf){
        if(r.op==='scale'){ const x=num(v); if(isFinite(x)&&st.max>st.min&&!bg){ bg=lerp(r.bg,r.bg2,(x-st.min)/(st.max-st.min)); fg=r.fg||''; } else if(isFinite(x)&&st.max===st.min&&!bg){ bg=lerp(r.bg,r.bg2,.5); } }
        else if(test(r,v,st)){ bg=r.bg||''; fg=r.fg||''; break; }
      }
      if(bg||fg){ const td=inp.closest('td'); td.setAttribute('data-ps80','1'); if(bg) td.style.backgroundColor=bg; if(fg) inp.style.color=fg; }
    });
    if(PS.afterPaint) PS.afterPaint();
  }
  PS.repaint=function(){ if(!queued){ queued=true; requestAnimationFrame(paint); } };
  const sheetEl=$('sheet');
  if(sheetEl) new MutationObserver(PS.repaint).observe(sheetEl,{childList:true});
  document.addEventListener('change',e=>{ if(e.target&&e.target.closest&&e.target.closest('#sheet')) PS.repaint(); },true);
  document.addEventListener('input',e=>{ if(e.target&&e.target.closest&&e.target.closest('#sheet')) PS.repaint(); },true);
  document.addEventListener('paste',()=>setTimeout(PS.repaint,50),true);

  /* ---------- dialog ---------- */
  function openCF(){
    const cols=PS.targetCols(); if(!cols.length){ setStatus('Click a cell (or right-click a column header) first.'); return; }
    const ci=cols[0], multi=cols.length>1;
    const title='Conditional Formatting — '+(multi?cols.length+' columns':columns[ci].name+(columns[ci].longName?' ('+columns[ci].longName+')':''));
    const html='<div id="ps80List"></div><hr style="opacity:.3">'+
      '<label for="ps80Op">Format cells where the value…</label><select id="ps80Op">'+OPS.map(o=>'<option value="'+o[0]+'">'+o[1]+'</option>').join('')+'</select>'+
      '<div class="row"><div><label for="ps80A" id="ps80AL">Value</label><input id="ps80A"></div><div id="ps80BW"><label for="ps80B">and</label><input id="ps80B"></div></div>'+
      '<div class="row"><div><label for="ps80Bg" id="ps80BgL">Fill</label><input type="color" id="ps80Bg" value="#ffc7ce"></div><div id="ps80Bg2W" style="display:none"><label for="ps80Bg2">High colour</label><input type="color" id="ps80Bg2" value="#63be7b"></div><div id="ps80FgW"><label for="ps80Fg">Text</label><input type="color" id="ps80Fg" value="#9c0006"></div></div>'+
      (multi?'<label><input type="checkbox" id="ps80All" checked> Apply to all '+cols.length+' selected columns</label>':'')+
      '<p style="margin:8px 0 0"><button type="button" id="ps80Add">Add rule</button> <button type="button" id="ps80Clr">Clear all rules</button></p>'+
      '<p style="font-size:11px;opacity:.7;margin:8px 0 0">Rules are checked top to bottom; the first match wins. Colour scales fill from the low colour to the high colour. Formatting is saved with the project.</p>';
    PS.dialog(title,html,[['Done',null]],body=>{
      const q=s=>body.querySelector(s);
      const targets=()=>(multi&&q('#ps80All')&&q('#ps80All').checked)?cols:[ci];
      const list=()=>{
        const c=columns[ci], rs=c.cf||[];
        q('#ps80List').innerHTML=rs.length?rs.map((r,i)=>'<div class="ps80rule"><span class="sw" style="background:'+(r.op==='scale'?'linear-gradient(90deg,'+r.bg+','+r.bg2+')':r.bg)+';color:'+(r.fg||'#000')+'">'+(r.op==='scale'?'':'Aa')+'</span><span>'+opName(r.op)+(/^(blank|dup|scale)$/.test(r.op)?'':' <b>'+esc(r.a)+'</b>'+(r.op==='btw'?' and <b>'+esc(r.b)+'</b>':''))+'</span><button type="button" data-i="'+i+'" aria-label="Delete rule">✕</button></div>').join(''):'<p style="opacity:.7;margin:0">No rules on this column yet.</p>';
        q('#ps80List').querySelectorAll('button').forEach(b=>b.onclick=()=>{ snapshotState(); c.cf.splice(+b.dataset.i,1); if(!c.cf.length) delete c.cf; list(); PS.repaint(); scheduleAutosave(); });
      };
      const sync=()=>{ const o=q('#ps80Op').value, noVal=/^(blank|dup|scale)$/.test(o); q('#ps80A').parentNode.style.display=noVal?'none':''; q('#ps80BW').style.display=o==='btw'?'':'none';
        q('#ps80AL').textContent=/^(top|bot)$/.test(o)?'N (how many)':o==='contains'?'Text':'Value'; q('#ps80Bg2W').style.display=o==='scale'?'':'none'; q('#ps80FgW').style.display=o==='scale'?'none':''; q('#ps80BgL').textContent=o==='scale'?'Low colour':'Fill'; };
      q('#ps80Op').onchange=sync; sync(); list();
      q('#ps80Add').onclick=()=>{
        const op=q('#ps80Op').value, a=q('#ps80A').value, b=q('#ps80B').value;
        if(!/^(blank|dup|scale)$/.test(op)){ if(a.trim()===''&&op!=='top'&&op!=='bot'){ setStatus('Type a value for the rule.'); return; } if(op==='btw'&&(!isFinite(parseFloat(a))||!isFinite(parseFloat(b)))){ setStatus('“Between” needs two numbers.'); return; } }
        snapshotState();
        targets().forEach(t=>{ const c=columns[t]; (c.cf=c.cf||[]).push({op,a,b,bg:q('#ps80Bg').value,bg2:q('#ps80Bg2').value,fg:op==='scale'?'':q('#ps80Fg').value}); });
        list(); PS.repaint(); scheduleAutosave(); setStatus('Conditional formatting rule added.');
      };
      q('#ps80Clr').onclick=()=>{ snapshotState(); targets().forEach(t=>{ delete columns[t].cf; }); list(); PS.repaint(); scheduleAutosave(); setStatus('Conditional formatting cleared.'); };
    });
  }
  PS.openCF=openCF;
  PS.clearAllCF=function(){ snapshotState(); columns.forEach(c=>{ delete c.cf; }); PS.repaint(); scheduleAutosave(); setStatus('All conditional formatting cleared on this sheet.'); };

  /* ---------- column-header right-click menu (extended by step 81) ---------- */
  const _role=(r)=>()=>{ if(window.psSetColRole){ (PS.targetCols().length?PS.targetCols():[PS.curCol]).forEach(ci=>psSetColRole(ci,r)); } };
  PS.headerItems=[
    ['Set as X (Independent)',_role('X')],
    ['Set as Y (Dependent)',_role('Y')],
    ['Set as Y Error (yEr±)',_role('yEr')],
    ['Set as X Error (xEr±)',_role('xEr')],
    ['Set as Label (L)',_role('none')],
    ['Set as Disregard',_role('disregard')],
    ['Conditional Formatting…',openCF],
    ['Clear conditional formatting',()=>{ PS.targetCols().forEach(t=>delete columns[t].cf); PS.repaint(); scheduleAutosave(); setStatus('Formatting cleared.'); }]
  ];
  function closeMenu(){ const m=$('ps80Menu'); if(m) m.remove(); }
  document.addEventListener('contextmenu',e=>{
    const th=e.target&&e.target.closest&&e.target.closest('#sheet th.colhead'); if(!th) return;
    e.preventDefault(); PS.curCol=+th.dataset.ci; closeMenu();
    const m=document.createElement('div'); m.id='ps80Menu'; m.setAttribute('role','menu');
    const one=!PS.targetCols||PS.targetCols().length<2, twice=/^(Set as (X \(independent\)|Y \(dependent\)|Label \/ text)|Sort worksheet [↑↓] by this column)$/; /* the menu above already offers these for a single column */
    PS.headerItems.filter(q=>!(one&&twice.test(q[0]))).forEach(([l,fn])=>{ const d=document.createElement('div'); d.textContent=l; d.tabIndex=0; d.setAttribute('role','menuitem'); const go=()=>{ closeMenu(); try{ fn(); }catch(err){ setStatus('Error: '+err.message); } }; d.onclick=go; d.onkeydown=ev=>{ if(ev.key==='Enter') go(); }; m.appendChild(d); });
    document.body.appendChild(m);
    m.style.left=Math.min(e.clientX,innerWidth-m.offsetWidth-4)+'px'; m.style.top=Math.min(e.clientY,innerHeight-m.offsetHeight-4)+'px';
  });
  document.addEventListener('mousedown',e=>{ if(!(e.target.closest&&e.target.closest('#ps80Menu'))) closeMenu(); },true);
  document.addEventListener('keydown',e=>{ if(e.key==='Escape') closeMenu(); });
  document.addEventListener('focusin',e=>{ const i=e.target; if(i&&i.matches&&i.matches('#sheet td input[data-ci]')) PS.curCol=-1; });

  /* ---------- menu entries ---------- */
  const reg=window._psAnalysis; if(reg){ reg.add('Conditional Formatting…',openCF,true); reg.add('Clear All Conditional Formatting',PS.clearAllCF); }
  if(window.PSX&&PSX.bump) PSX.bump('v60',80,'Worksheet conditional formatting: 12 rule types + colour scales per column, header right-click menu, saved with the project');
  setTimeout(PS.repaint,300);
})();
;
/* ===== step 81: data validation (whole / decimal / list / text length, reject-warn-mark) + Column Tools (cumulative sum, differences, rank, z-score, % of total, round, text→number, trim, fill blanks, reverse, duplicate, remove blank / duplicate rows) ===== */
(function(){
  if(window.__ps81||!window.PS80) return; window.__ps81=true;
  const PS=window.PS80, $=id=>document.getElementById(id), num=PS.num, esc=PS.esc;
  const VOPS=[['btw','between'],['nbtw','not between'],['gt','greater than'],['ge','≥'],['lt','less than'],['le','≤'],['eq','equal to'],['ne','not equal to']];
  function cmp(d,x){ const A=parseFloat(d.a),B=parseFloat(d.b); switch(d.op){ case 'btw':return x>=Math.min(A,B)&&x<=Math.max(A,B); case 'nbtw':return x<Math.min(A,B)||x>Math.max(A,B); case 'gt':return x>A; case 'ge':return x>=A; case 'lt':return x<A; case 'le':return x<=A; case 'eq':return x===A; case 'ne':return x!==A; } return true; }
  function valid(d,v){
    const s=String(v===undefined||v===null?'':v).trim(); if(s==='') return true;
    const x=num(v);
    switch(d.type){
      case 'whole': return isFinite(x)&&Number.isInteger(x)&&cmp(d,x);
      case 'decimal': return isFinite(x)&&cmp(d,x);
      case 'list': return String(d.list||'').split(',').map(t=>t.trim().toLowerCase()).indexOf(s.toLowerCase())>=0;
      case 'len': return cmp(d,s.length);
    }
    return true;
  }
  PS.dvValid=valid;
  const describe=d=>({whole:'Whole number',decimal:'Decimal number',list:'List',len:'Text length'}[d.type]||d.type)+(d.type==='list'?': '+d.list:' '+(VOPS.find(o=>o[0]===d.op)||[0,''])[1]+' '+d.a+(/btw/.test(d.op)?' and '+d.b:''));
  const msgOf=d=>d.msg||('Value must be: '+describe(d));

  /* ---------- mark invalid cells (runs after every conditional-format paint) ---------- */
  PS.afterPaint=function(){
    const table=$('sheet'); if(!table) return;
    table.querySelectorAll('input[data-ps81]').forEach(i=>{ i.style.outline=''; i.style.outlineOffset=''; i.removeAttribute('title'); i.removeAttribute('data-ps81'); i.removeAttribute('aria-invalid'); });
    table.querySelectorAll('td input[data-ci]').forEach(inp=>{
      const c=columns[+inp.dataset.ci]; if(!c||!c.dv) return;
      if(!valid(c.dv,c.values[+inp.dataset.ri])){ inp.setAttribute('data-ps81','1'); inp.setAttribute('aria-invalid','true'); inp.style.outline='2px solid #d00'; inp.style.outlineOffset='-2px'; inp.title=msgOf(c.dv); }
    });
  };

  /* ---------- enforce on edit ---------- */
  let oldVal='';
  document.addEventListener('focusin',e=>{ const i=e.target; if(i&&i.matches&&i.matches('#sheet td input[data-ci]')) oldVal=i.value; },true);
  document.addEventListener('change',e=>{
    const i=e.target; if(!i||!i.matches||!i.matches('#sheet td input[data-ci]')) return;
    const ci=+i.dataset.ci, ri=+i.dataset.ri, c=columns[ci]; if(!c||!c.dv) return;
    if(valid(c.dv,i.value)) return;
    if(c.dv.mode==='reject'){ c.values[ri]=oldVal; i.value=oldVal; setStatus('Rejected: '+msgOf(c.dv)); }
    else setStatus((c.dv.mode==='warn'?'Warning: ':'Invalid: ')+msgOf(c.dv));
    PS.repaint();
  });

  function countInvalid(){ let n=0,first=null; columns.forEach((c,ci)=>{ if(!c.dv) return; for(let r=0;r<numRows;r++) if(!valid(c.dv,c.values[r])){ n++; if(!first) first={ci,ri:r}; } }); return {n,first}; }
  function findInvalid(){
    const {n,first}=countInvalid(); if(!n){ setStatus('No invalid cells — every validated column passes.'); return; }
    setStatus(n+' invalid cell'+(n===1?'':'s')+' (outlined in red). Jumped to the first.');
    try{ window.selAnchor=window.selFocus={ci:first.ci,ri:first.ri}; const w=$('sheetWrap'); if(w&&numRows>300){ w.scrollTop=Math.max(0,first.ri*sheetRowHeight-w.clientHeight/2); renderSheet(); } const inp=$('sheet').querySelector('input[data-ci="'+first.ci+'"][data-ri="'+first.ri+'"]'); if(inp){ inp.scrollIntoView({block:'center'}); inp.focus(); } }catch(e){}
  }

  /* ---------- validation dialog ---------- */
  function openDV(){
    const cols=PS.targetCols(); if(!cols.length){ setStatus('Click a cell (or right-click a column header) first.'); return; }
    const ci=cols[0], cur=columns[ci].dv||{type:'decimal',op:'btw',a:'0',b:'100',list:'',mode:'reject',msg:''}, multi=cols.length>1;
    const html='<label for="dvT">Allow</label><select id="dvT"><option value="whole">Whole number</option><option value="decimal">Decimal number</option><option value="list">List of allowed values</option><option value="len">Text length</option></select>'+
      '<div id="dvNum"><label for="dvO">Data</label><select id="dvO">'+VOPS.map(o=>'<option value="'+o[0]+'">'+o[1]+'</option>').join('')+'</select><div class="row"><div><label for="dvA" id="dvAL">Minimum</label><input id="dvA"></div><div id="dvBW"><label for="dvB">Maximum</label><input id="dvB"></div></div></div>'+
      '<div id="dvLst"><label for="dvL">Allowed values (comma separated)</label><input id="dvL" placeholder="control, treated, blank"></div>'+
      '<label for="dvM">When a value is not allowed</label><select id="dvM"><option value="reject">Reject it (restore the old value)</option><option value="warn">Accept it but warn me</option><option value="mark">Accept it, just mark it red</option></select>'+
      '<label for="dvMsg">Message (optional)</label><input id="dvMsg" placeholder="Shown in the status bar and as a tooltip">'+
      (multi?'<label><input type="checkbox" id="dvAll" checked> Apply to all '+cols.length+' selected columns</label>':'')+
      '<p id="dvCnt" style="margin:8px 0 0;font-size:12px"></p><p style="font-size:11px;opacity:.7;margin:6px 0 0">Blank cells are always allowed. Invalid cells are outlined in red, also after paste or fill. Use Analysis ▸ Find Invalid Cells to jump to them.</p>';
    PS.dialog('Data Validation — '+(multi?cols.length+' columns':columns[ci].name),html,[['Apply',b=>{
      const q=s=>b.querySelector(s), t=q('#dvT').value, d={type:t,op:q('#dvO').value,a:q('#dvA').value,b:q('#dvB').value,list:q('#dvL').value,mode:q('#dvM').value,msg:q('#dvMsg').value};
      if(t==='list'&&!d.list.trim()){ setStatus('Type at least one allowed value.'); return false; }
      if(t!=='list'&&(!isFinite(parseFloat(d.a))||(/btw/.test(d.op)&&!isFinite(parseFloat(d.b))))){ setStatus('Enter the limit number(s).'); return false; }
      snapshotState(); const targets=(multi&&q('#dvAll').checked)?cols:[ci]; targets.forEach(x=>{ columns[x].dv=Object.assign({},d); });
      PS.repaint(); scheduleAutosave(); const n=countInvalid().n; setStatus('Validation applied.'+(n?' '+n+' existing cell(s) are invalid.':'')); },
      ],['Remove validation',b=>{ snapshotState(); const all=b.querySelector('#dvAll'); (multi&&all&&all.checked?cols:[ci]).forEach(x=>{ delete columns[x].dv; }); PS.repaint(); scheduleAutosave(); setStatus('Validation removed.'); }]],
    (b)=>{
      const q=s=>b.querySelector(s);
      q('#dvT').value=cur.type; q('#dvO').value=cur.op||'btw'; q('#dvA').value=cur.a||''; q('#dvB').value=cur.b||''; q('#dvL').value=cur.list||''; q('#dvM').value=cur.mode||'reject'; q('#dvMsg').value=cur.msg||'';
      const sync=()=>{ const t=q('#dvT').value, o=q('#dvO').value; q('#dvNum').style.display=t==='list'?'none':''; q('#dvLst').style.display=t==='list'?'':'none'; q('#dvBW').style.display=/btw/.test(o)?'':'none'; q('#dvAL').textContent=/btw/.test(o)?'Minimum':'Value'; };
      q('#dvT').onchange=q('#dvO').onchange=sync; sync();
      const n=countInvalid().n; q('#dvCnt').textContent=columns[ci].dv?(n?n+' cell(s) currently fail validation.':'All cells currently pass.'):'';
    });
  }

  /* ---------- column tools ---------- */
  const fmt=x=>(x===null||x===undefined||!isFinite(x))?'':String(+x.toPrecision(12));
  function newCol(src,suffix,vals){
    const idx=columns.length, name=colLetter(idx%26)+(idx>=26?Math.floor(idx/26):'');
    columns.push({name,longName:(src.longName||src.name)+' '+suffix,type:'Y',units:src.units||'',comments:'',values:vals}); return columns[columns.length-1];
  }
  const TOOLS=[
    ['cumsum','Cumulative sum',v=>{ let s=0; return v.map(x=>isFinite(x)?(s+=x):''); }],
    ['diff','Differences (Δ between rows)',v=>v.map((x,i)=>i&&isFinite(x)&&isFinite(v[i-1])?x-v[i-1]:'')],
    ['rank','Rank (1 = largest, ties averaged)',v=>{ const idx=v.map((x,i)=>[x,i]).filter(p=>isFinite(p[0])).sort((a,b)=>b[0]-a[0]), r=new Array(v.length).fill(''); for(let i=0;i<idx.length;){ let j=i; while(j+1<idx.length&&idx[j+1][0]===idx[i][0]) j++; const avg=(i+j)/2+1; for(let k=i;k<=j;k++) r[idx[k][1]]=avg; i=j+1; } return r; }],
    ['zscore','Standardize (z-score)',v=>{ const a=v.filter(isFinite), n=a.length; if(n<2) return v.map(()=>''); const m=a.reduce((p,q)=>p+q,0)/n, sd=Math.sqrt(a.reduce((p,q)=>p+(q-m)*(q-m),0)/(n-1)); return v.map(x=>isFinite(x)&&sd>0?(x-m)/sd:''); }],
    ['pct','Percent of column total',v=>{ const t=v.filter(isFinite).reduce((p,q)=>p+q,0); return v.map(x=>isFinite(x)&&t!==0?x/t*100:''); }],
    ['round','Round to N decimals…',(v,p)=>{ const n=Math.max(0,Math.min(12,parseInt(p)||0)), f=Math.pow(10,n); return v.map(x=>isFinite(x)?Math.round(x*f)/f:''); },'Decimals'],
    ['text2num','Convert text to numbers (strip units, %, commas, spaces)',null],
    ['trim','Trim spaces in text',null],
    ['fillup','Fill blank cells with the value above',null],
    ['fillmean','Fill blank cells with the column mean',null],
    ['reverse','Reverse row order',null],
    ['dup','Duplicate this column (copy at the end)',null],
    ['rowsblank','Delete rows where this column is blank',null],
    ['rowsdup','Delete rows with a repeated value in this column',null],
  ];
  function runTool(id,ci,param,inPlace){
    const c=columns[ci], raw=c.values.slice(0,numRows), v=raw.map(num), T=TOOLS.find(t=>t[0]===id);
    snapshotState();
    const out=(suffix,vals)=>{ if(inPlace){ for(let i=0;i<numRows;i++) c.values[i]=vals[i]===undefined?'':(typeof vals[i]==='number'?fmt(vals[i]):vals[i]); } else { const nc=newCol(c,suffix,vals.map(x=>typeof x==='number'?fmt(x):x)); void nc; } };
    switch(id){
      case 'text2num': { const r=raw.map(s=>{ const t=String(s).trim().replace(/[\s,%$€£]/g,'').replace(/[^\d.eE+\-]/g,''); const x=parseFloat(t); return isFinite(x)?x:''; }); out('(numeric)',r); break; }
      case 'trim': out('(trimmed)',raw.map(s=>String(s).replace(/\s+/g,' ').trim())); break;
      case 'fillup': { let last=''; out('(filled)',raw.map(s=>{ if(String(s).trim()==='') return last; last=s; return s; })); break; }
      case 'fillmean': { const a=v.filter(isFinite), m=a.length?a.reduce((p,q)=>p+q,0)/a.length:0; out('(filled)',raw.map((s,i)=>String(s).trim()===''?m:s)); break; }
      case 'reverse': { const r=raw.slice().reverse(); out('(reversed)',r); break; }
      case 'dup': { newCol(c,'(copy)',raw.slice()); break; }
      case 'rowsblank': case 'rowsdup': {
        const keep=[]; const seen=new Set();
        for(let i=0;i<numRows;i++){ const s=String(raw[i]).trim(); if(id==='rowsblank'){ if(s!=='') keep.push(i); } else { if(s===''||!seen.has(s)){ keep.push(i); seen.add(s); } } }
        const removed=numRows-keep.length; if(!removed){ setStatus('Nothing to remove.'); return; }
        columns.forEach(col=>{ col.values=keep.map(i=>col.values[i]===undefined?'':col.values[i]); }); numRows=keep.length; window._excludedRowIndices=new Set();
        renderSheet(); scheduleAutosave(); setStatus(removed+' row(s) removed from every column.'); return;
      }
      default: out('('+id+')',T[2](v,param));
    }
    renderSheet(); if(typeof renderSheetTabs==='function') renderSheetTabs(); scheduleAutosave(); PS.repaint();
    setStatus(T[1].replace(/…$/,'')+' done on '+c.name+(inPlace?' (in place).':' → new column '+columns[columns.length-1].name+'.'));
  }
  function openTools(){
    const cols=PS.targetCols(); if(!cols.length){ setStatus('Click a cell (or right-click a column header) first.'); return; }
    const ci=cols[0];
    const html='<label for="ctT">Tool for column '+esc(columns[ci].name)+'</label><select id="ctT">'+TOOLS.map(t=>'<option value="'+t[0]+'">'+esc(t[1])+'</option>').join('')+'</select>'+
      '<div id="ctP" style="display:none"><label for="ctPV" id="ctPL">Decimals</label><input id="ctPV" value="2"></div>'+
      '<label id="ctIPW"><input type="checkbox" id="ctIP"> Replace values in place (otherwise a new column is added)</label>'+
      '<p style="font-size:11px;opacity:.7;margin:8px 0 0">Row tools change every column of the sheet. Everything here can be undone with Ctrl+Z.</p>';
    PS.dialog('Column Tools',html,[['Run',b=>{ const id=b.querySelector('#ctT').value; runTool(id,ci,b.querySelector('#ctPV').value,b.querySelector('#ctIP').checked); }],['Close',null]],b=>{
      const sync=()=>{ const id=b.querySelector('#ctT').value, T=TOOLS.find(t=>t[0]===id); b.querySelector('#ctP').style.display=T[3]?'':'none'; b.querySelector('#ctIPW').style.display=/^(dup|rowsblank|rowsdup)$/.test(id)?'none':''; };
      b.querySelector('#ctT').onchange=sync; sync();
    });
  }
  PS.openDV=openDV; PS.openTools=openTools; PS.findInvalid=findInvalid;

  PS.headerItems.push(['Data Validation…',openDV],['Column Tools…',openTools],['Find invalid cells',findInvalid]);
  const reg=window._psAnalysis; if(reg){ reg.add('Data Validation…',openDV,true); reg.add('Find Invalid Cells',findInvalid); reg.add('Column Tools…',openTools); }
  if(window.PSX&&PSX.bump) PSX.bump('v61',81,'Data validation (whole/decimal/list/length; reject, warn or mark) and 14 column tools: cumulative sum, differences, rank, z-score, % of total, round, text→number, trim, fill blanks, reverse, duplicate, delete blank / repeated rows');
  setTimeout(PS.repaint,350);
})();
