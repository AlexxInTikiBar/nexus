'use strict';
// Spatial knowledge explorer. All data comes from NEXUS' existing authorized browser state.
// Positions are deterministic, derived and never stored or sent to external services.
const neuroLimits={docs:240,terms:100};
const neuroKinds={root:'NEXUS',subject:'Matière',doc:'Document',concept:'Notion'};
const neuroColor={concept:'#5ce7d2',manual:'#dbacff',membership:'#7784a6',term:'#53b9b5'};
let neuroState={scope:'',search:'',concepts:true,documents:true,manual:true,auto:false,labels:true,focus:false,selection:'root',yaw:.52,pitch:-.22,zoom:1,center:{x:0,y:0,z:0}};
let neuroRuntime=null;
const nClamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const nNorm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
function nHash(s){let h=2166136261;for(const c of String(s)){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return h>>>0}
function nSphere(i,n){const y=1-2*(i+.5)/Math.max(n,1),r=Math.sqrt(Math.max(0,1-y*y)),a=i*2.39996323;return {x:r*Math.cos(a),y,z:r*Math.sin(a)}}
function nScale(v,s){return {x:v.x*s,y:v.y*s,z:v.z*s}}
function nAdd(a,b){return {x:a.x+b.x,y:a.y+b.y,z:a.z+b.z}}
function nDistance(a,b){return Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)}
function nDirection(id){return nSphere(nHash(id)%997,997)}
function nSafeColor(s){return /^#[0-9a-f]{6}$/i.test(s||'')?s:'#998cff'}
const nStop=new Set(('document documents cours chapitre chapitres exercice exercices exemple exemples page pages figure figures tableau tableaux pratique general generale introduction conclusion definition definitions question questions suivant suivante suivants suivantes utiliser utilisation partie parties valeur valeurs calculer resultat resultats trouver donne donnees different differents differentes permet permettre methode methodes notion notions etudiant etudiants solution solutions texte fichier fichiers aussi ainsi alors faire chaque voici meme autre autres premiere premier deux trois quatre cinq sans toutes tous tout seulement lorsque entre selon donc cela celle celui celles ceux doit doivent peut pouvez niveau notes note version correction corrige').split(' '));
function nTerms(d){
 const raw=[...(d.tags||[]).map(t=>({name:String(t).trim(),weight:20})),...conceptsFor(d).filter(t=>!nStop.has(t)).map((t,i)=>({name:t,weight:Math.max(1,12-i)}))];
 const m=new Map();for(const t of raw){const key=nNorm(t.name).trim();if(key.length<3||key.length>70||nStop.has(key)||/^\d+$/.test(key))continue;if(!m.has(key)||m.get(key).weight<t.weight)m.set(key,t)}
 return [...m.entries()].slice(0,9).map(([key,t])=>({key,...t}));
}
function buildNeuro(store,opts={}){
 const subjects=[...store.subjects].sort((a,b)=>a.name.localeCompare(b.name,'fr'));
 const query=nNorm(opts.search||'').trim();const terms=query.split(/\s+/).filter(Boolean);
 const allDocs=store.docs.filter(d=>!opts.scope||d.subject_id===opts.scope);
 const matches=allDocs.filter(d=>!terms.length||terms.every(t=>nNorm([d.title,d.chapter,d.description,(d.tags||[]).join(' '),subjects.find(s=>s.id===d.subject_id)?.name, d.extracted_text||''].join(' ')).includes(t)));
 const docs=matches.slice(0,neuroLimits.docs).sort((a,b)=>String(a.id).localeCompare(String(b.id)));
 const allowedSubs=subjects.filter(s=>!opts.scope||s.id===opts.scope);
 const nodes=[{id:'root',kind:'root',label:'NEXUS',color:'#b8a0ff',x:0,y:0,z:0,r:14}],edges=[];
 const map=new Map([['root',nodes[0]]]);const edgeKeys=new Set();
 const add=n=>{nodes.push(n);map.set(n.id,n);return n};
 const edge=(a,b,kind,label)=>{if(!map.has(a)||!map.has(b)||a===b)return;const key=[a,b].sort().join('|')+'|'+kind;if(edgeKeys.has(key))return;edgeKeys.add(key);edges.push({a,b,kind,label})};
 const concepts=new Map();
 allowedSubs.forEach((s,i)=>{
   const p=nScale(nSphere(i,allowedSubs.length),235);
   const sn=add({id:s.id,kind:'subject',label:s.name,color:nSafeColor(s.color),r:10,subjectId:s.id,...p});edge('root',sn.id,'membership','Matière');
   const group=docs.filter(d=>d.subject_id===s.id);
   group.forEach((d,j)=>{
      const dir=nSphere(j,group.length);const distance=76+Math.min(68,Math.sqrt(group.length)*8);
      const pos=nAdd(nScale(p,1.10),nScale(dir,distance));
      add({id:d.id,kind:'doc',label:d.title,color:sn.color,r:5,subjectId:s.id,doc:d,...pos});edge(sn.id,d.id,'membership','Document de la matière');
      if(opts.concepts!==false)for(const t of nTerms(d)){let c=concepts.get(t.key);if(!c){c={key:t.key,label:t.name,weight:0,docs:[],subjects:new Set()};concepts.set(t.key,c)}c.docs.push(d.id);c.subjects.add(s.id);c.weight+=t.weight}
   });
 });
 const termsRanked=[...concepts.values()].sort((a,b)=>(b.subjects.size*15+b.docs.length*5+b.weight)-(a.subjects.size*15+a.docs.length*5+a.weight)||a.key.localeCompare(b.key));
 for(const [i,t] of termsRanked.slice(0,neuroLimits.terms).entries()){
   const parents=t.docs.map(id=>map.get(id)).filter(Boolean);
   const avg=parents.reduce((p,n)=>nAdd(p,n),{x:0,y:0,z:0});let p=nScale(avg,1/parents.length);
   const jitter=nDirection('term:'+t.key);
   p=nAdd(nScale(p,t.subjects.size>1?.62:1.04),nScale(jitter,t.subjects.size>1?113:64));
   if(Math.hypot(p.x,p.y,p.z)<55)p=nAdd(p,nScale(jitter,75));
   // Spread intersecting concept nodes while keeping close to their evidence.
   for(let j=0;j<4;j++){const hit=nodes.find(n=>nDistance(p,n)<18);if(!hit)break;p=nAdd(p,nScale(nDirection(t.key+j),25))}
   const id='concept:'+t.key;
   add({id,kind:'concept',label:t.label,color:neuroColor.concept,r:t.subjects.size>1?6.7:4,subjectIds:[...t.subjects],docIds:t.docs,...p});
   for(const d of t.docs)edge(id,d,'term','Mot-clé commun ou extrait du document');
 }
 for(const l of store.links||[])edge(l.source_id,l.target_id,'manual',l.label||'Lien manuel');
 const neighbors=new Map(nodes.map(n=>[n.id,[]]));for(const e of edges){neighbors.get(e.a).push({id:e.b,edge:e});neighbors.get(e.b).push({id:e.a,edge:e})}
 return {nodes,edges,map,neighbors,totalDocs:matches.length,shownDocs:docs.length,totalTerms:termsRanked.length};
}
function nProject(n,w,h,v){
 const dx=n.x-v.center.x,dy=n.y-v.center.y,dz=n.z-v.center.z;
 const x=dx*Math.cos(v.yaw)-dz*Math.sin(v.yaw),z1=dx*Math.sin(v.yaw)+dz*Math.cos(v.yaw);
 const y=dy*Math.cos(v.pitch)-z1*Math.sin(v.pitch),z=dy*Math.sin(v.pitch)+z1*Math.cos(v.pitch);
 const f=1100/Math.max(260,1100-z),scale=Math.min(w,h)/850*v.zoom;
 return {...n,px:w/2+x*scale*f,py:h/2+y*scale*f,depth:z,pr:Math.max(2.6,n.r*scale*f)};
}
/* A document-first view: the same private data, without automatic concept clutter.
   The focus layout is screen-space while the global scene is still rotatable 3D. */
function nFocusLayout(docs,w,h){
 const result=[],cx=w*.5,cy=h*.50;
 const rx=Math.max(42,w*.5-100),ry=Math.max(42,h*.5-132);
 const rings=docs.length<=9?1:docs.length<=22?2:Math.ceil(docs.length/15);
 let at=0;
 for(let ring=0;ring<rings;ring++){
  const remaining=docs.length-at,n=Math.ceil(remaining/(rings-ring)),factor=rings===1?1:.48+.52*(ring/Math.max(1,rings-1));
  for(let i=0;i<n;i++){
   const angle=(docs.length<=2?0:-Math.PI/2)+2*Math.PI*i/n+(ring%2?Math.PI/n:0);
   result.push({id:docs[at++].id,px:cx+Math.cos(angle)*rx*factor,py:cy+Math.sin(angle)*ry*factor,pr:Math.max(4,Math.min(8,12-rings)),depth:0,kind:'doc'});
  }
 }
 return result
}
function nFocusDocs(store,id,q=''){
 const terms=nNorm(q).trim().split(/\s+/).filter(Boolean);
 return store.docs.filter(d=>d.subject_id===id&&terms.every(t=>nNorm([d.title,d.chapter,d.type,d.description,d.filename,(d.tags||[]).join(' '),d.extracted_text||''].join(' ')).includes(t))).sort((a,b)=>String(a.chapter||'').localeCompare(b.chapter||'','fr')||a.title.localeCompare(b.title,'fr'))
}
function brainPage(){
 return '<div class="brain-heading"><div><h1>Cerveau collectif</h1><p class="muted">Sélectionne une matière pour explorer ses documents.</p></div><div class="actions"><button class="secondary" data-act="note">＋ Nouvelle note</button><button class="secondary" data-page="library">Bibliothèque</button></div></div>'+demoBanner()+
 '<div class="neuro-panel brain-panel panel" id="neuroPanel"><div class="brain-toolbar"><div class="brain-global"><span class="brain-live"></span><b id="neuroMode">Vue globale</b><span id="neuroCounts" class="muted" aria-live="polite"></span></div><div class="actions"><button class="secondary" data-neuro="reset" id="brainBack" hidden>Vue globale</button><button class="secondary" data-neuro="expand">Plein écran</button></div></div>'+
 '<div class="neuro-layout"><div class="neuro-stage brain-stage"><canvas id="neuroCanvas" tabindex="0" aria-label="Cerveau 3D. Clique sur une matière ou utilise la liste à droite. Flèches pour tourner, Échap pour revenir à la vue globale."></canvas><div class="neuro-overlay"><div class="brain-focus-banner" id="brainFocusBanner" hidden></div><div class="brain-legend" id="brainLegend"><span><i class="n-lg subject"></i> Matière</span><span><i class="n-lg doc"></i> Document / note</span></div><div class="neuro-stage-controls" id="brainControls"><button class="secondary" data-neuro="rotate" aria-pressed="false">Rotation auto</button><button class="secondary" data-neuro="minus" aria-label="Dézoomer">−</button><button class="secondary" data-neuro="plus" aria-label="Zoomer">+</button></div><div class="neuro-help" id="brainHelp">Glisse pour tourner · molette pour zoomer · clique sur une matière</div></div><div id="neuroTip" class="neuro-tooltip" hidden></div></div>'+
 '<aside class="neuro-inspector brain-inspector"><div id="neuroDetail"></div><div class="brain-search"><label for="neuroSearch">Rechercher</label><input id="neuroSearch" type="search" placeholder="Titre, chapitre, mot-clé…" maxlength="120" value="'+esc(neuroState.search)+'"></div><div id="neuroList"></div></aside></div></div>';
}
function nReset(){Object.assign(neuroState,{scope:'',search:'',yaw:.52,pitch:-.22,zoom:1,center:{x:0,y:0,z:0},focus:false,selection:'root',auto:false,concepts:false})}
function nDetails(rt){
 const id=neuroState.scope,s=data.subjects.find(x=>x.id===id),q=neuroState.search;
 $('#brainBack').hidden=!s;$('#brainControls').hidden=!!s;$('#brainLegend').hidden=!!s;$('#neuroMode').textContent=s?'Matière sélectionnée':'Vue globale';
 const banner=$('#brainFocusBanner');banner.hidden=!s;
 if(s){banner.style.setProperty('--focus-color',nSafeColor(s.color));banner.innerHTML='<span class="focus-light"></span><div><b>'+esc(s.name)+'</b><small>'+nFocusDocs(data,id).length+' documents et notes</small></div>'}
 $('#brainHelp').textContent=s?'Clique sur un document pour l’ouvrir · Échap pour revenir':'Glisse pour tourner · molette pour zoomer · clique sur une matière';
 const docs=s?nFocusDocs(data,id,q):[];
 $('#neuroCounts').textContent=s?docs.length+' document(s)':data.subjects.length+' matières · '+data.docs.length+' documents';
 const detail=$('#neuroDetail');
 if(s){
  detail.innerHTML='<div class="brain-subject-head" style="--focus-color:'+nSafeColor(s.color)+'"><span class="brain-subject-orb"></span><div><h2>'+esc(s.name)+'</h2><p class="muted">'+nFocusDocs(data,id).length+' documents et notes</p></div></div><div class="actions"><button class="primary" data-act="note" data-subject-id="'+esc(id)+'">＋ Note</button><button class="secondary" data-neuro="library">Bibliothèque</button></div>';
 }else detail.innerHTML='<h2>Matières</h2><p class="muted">Choisis une matière pour te concentrer sur ses documents.</p>';
 const list=$('#neuroList');
 if(s){
  const groups=new Map();for(const d of docs){const key=d.chapter||'Sans chapitre';if(!groups.has(key))groups.set(key,[]);groups.get(key).push(d)}
  list.innerHTML=docs.length?[...groups.entries()].map(([key,rows])=>'<section class="brain-doc-group"><h3>'+esc(key)+'</h3>'+rows.map(d=>'<button class="brain-doc" data-doc="'+esc(d.id)+'"><span class="brain-doc-icon" style="color:'+nSafeColor(s.color)+'">'+(d.filename?'▤':'✎')+'</span><span><b>'+esc(d.title)+'</b><small>'+esc(d.type)+' · '+esc(d.academic_year||'BA1')+' / '+esc(d.term||'Q1')+'</small></span><i aria-hidden="true">›</i></button>').join('')+'</section>').join(''):'<p class="brain-empty muted">'+(q?'Aucun document correspondant.':'Aucun document pour cette matière.')+'</p>';
 }else{
  const term=nNorm(q).trim();
  const subs=data.subjects.filter(s=>!term||nNorm(s.name).includes(term)||nFocusDocs(data,s.id,q).length);
  list.innerHTML=subs.map(s=>'<button class="brain-subject-btn" data-neuro="select" data-node="'+esc(s.id)+'" style="--focus-color:'+nSafeColor(s.color)+'"><span class="brain-subject-dot"></span><span>'+esc(s.name)+'</span><small>'+nFocusDocs(data,s.id).length+'</small></button>').join('')||'<p class="brain-empty muted">Aucune matière correspondante.</p>';
 }
 // Sidebar remains useful to change the focus directly.
 document.querySelectorAll('.subject').forEach(b=>b.classList.toggle('active',!!s&&b.dataset.subject===s.id));
}
function nSelect(rt,id){
 if(id==='root'){nLeave(rt);return}
 const s=data.subjects.find(x=>x.id===id);
 if(!s){const d=data.docs.find(x=>x.id===id);if(d)docModal(d.id);return}
 if(neuroState.scope===s.id)return;neuroState.scope=s.id;neuroState.selection=s.id;neuroState.focus=true;neuroState.auto=false;neuroState.search='';rt.focusId=s.id;rt.transition=0;rt.hover=null;$('#neuroSearch').value='';nDetails(rt);nUpdateRotate();rt.dirty=true;
}
function nLeave(rt){
 neuroState.scope='';neuroState.selection='root';neuroState.search='';neuroState.focus=false;neuroState.auto=false;rt.hover=null;$('#neuroSearch').value='';nDetails(rt);nUpdateRotate();rt.dirty=true
}
function nUpdateRotate(){const b=document.querySelector('[data-neuro="rotate"]');if(b){b.textContent=neuroState.auto?'Arrêter rotation':'Rotation auto';b.setAttribute('aria-pressed',String(neuroState.auto))}}
function initBrain(){
 const canvas=$('#neuroCanvas');if(!canvas)return;
 if(neuroRuntime){cancelAnimationFrame(neuroRuntime.frame);neuroRuntime.observer?.disconnect()}
 const ctx=canvas.getContext('2d');const rt={canvas,ctx,graph:buildNeuro(data,{concepts:false}),projected:[],frame:0,dirty:true,hover:null,drag:null,last:0,observer:null,focusId:neuroState.scope,transition:neuroState.scope?1:0};neuroRuntime=rt;
 if(!data.subjects.some(s=>s.id===neuroState.scope)){neuroState.scope='';neuroState.focus=false;rt.focusId='';rt.transition=0}
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const stars=Array.from({length:115},(_,i)=>({x:(nHash('s'+i)%10000)/10000,y:(nHash('y'+i)%10000)/10000,r:i%13===0?1.4:.6,alpha:.10+(i%7)*.055}));
 const drawLabel=(n,w,h,occupied,force=false)=>{const label=n.label.length>39?n.label.slice(0,37)+'…':n.label;ctx.font=(n.kind==='subject'?'600 13px':'500 12px')+' system-ui';const tw=Math.min(w-8,ctx.measureText(label).width+14),lh=22;const x=nClamp(n.px-tw/2,4,Math.max(4,w-tw-4)),y=nClamp(n.py+n.pr+7,4,h-lh-4);const b={x,y,w:tw,h:lh};if(!force&&occupied.some(o=>!(b.x+b.w<o.x||o.x+o.w<b.x||b.y+b.h<o.y||o.y+o.h<b.y)))return;occupied.push(b);rt.labelHits.push({...b,n});ctx.fillStyle='rgba(6,12,25,.89)';ctx.beginPath();ctx.roundRect?ctx.roundRect(x,y,tw,lh,6):ctx.rect(x,y,tw,lh);ctx.fill();ctx.fillStyle='#e7efff';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(label,x+tw/2,y+lh/2,tw-6)};
 const dot=(n,r,glow=true)=>{if(glow){const g=ctx.createRadialGradient(n.px,n.py,0,n.px,n.py,r*3.4);g.addColorStop(0,n.color+'66');g.addColorStop(1,n.color+'00');ctx.fillStyle=g;ctx.beginPath();ctx.arc(n.px,n.py,r*3.4,0,Math.PI*2);ctx.fill()}const g=ctx.createRadialGradient(n.px-r*.28,n.py-r*.3,0,n.px,n.py,r);g.addColorStop(0,'#ffffff');g.addColorStop(.24,n.color);g.addColorStop(1,n.color+'8a');ctx.fillStyle=g;ctx.beginPath();ctx.arc(n.px,n.py,r,0,Math.PI*2);ctx.fill()};
 const draw=ts=>{
  if(!canvas.isConnected){rt.observer?.disconnect();if(neuroRuntime===rt)neuroRuntime=null;return}
  const dt=Math.min(40,ts-(rt.last||ts));rt.last=ts;
  if(neuroState.auto&&!neuroState.scope&&!rt.drag){neuroState.yaw+=dt*.00015;rt.dirty=true}
  const target=neuroState.scope?1:0;if(Math.abs(target-rt.transition)>.001){rt.transition=reduced?target:rt.transition+(target-rt.transition)*Math.min(1,dt/90);if(Math.abs(target-rt.transition)<.008)rt.transition=target;rt.dirty=true}
  if(rt.dirty&&ctx){
   rt.dirty=false;const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h){rt.frame=requestAnimationFrame(draw);return}const dpr=Math.min(window.devicePixelRatio||1,2);
   if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)}
   ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
   rt.labelHits=[];const t=rt.transition,focused=data.subjects.find(s=>s.id===rt.focusId),active=!!neuroState.scope;
   for(const star of stars){ctx.fillStyle='rgba(138,162,225,'+star.alpha+')';ctx.beginPath();ctx.arc(star.x*w,star.y*h,star.r,0,Math.PI*2);ctx.fill()}
   const projected=rt.graph.nodes.map(n=>nProject(n,w,h,neuroState)).sort((a,b)=>a.depth-b.depth),pm=new Map(projected.map(n=>[n.id,n]));
   ctx.globalAlpha=(1-t)*.18;ctx.strokeStyle='#5e7199';ctx.lineWidth=1;
   for(const radius of [160,235,320]){ctx.beginPath();for(let j=0;j<=96;j++){const a=j*Math.PI/48,p=nProject({x:radius*Math.cos(a),y:0,z:radius*Math.sin(a),r:1},w,h,neuroState);j?ctx.lineTo(p.px,p.py):ctx.moveTo(p.px,p.py)}ctx.stroke()}
   for(const e of rt.graph.edges){const a=pm.get(e.a),b=pm.get(e.b);if(!a||!b)continue;ctx.globalAlpha=(e.kind==='manual'?.35:.34)*(1-t*.87);ctx.strokeStyle=e.kind==='manual'?'#d8b8ff':(a.kind==='root'?b.color:a.color);ctx.lineWidth=e.kind==='manual'?1.3:.85;ctx.beginPath();ctx.moveTo(a.px,a.py);ctx.lineTo(b.px,b.py);ctx.stroke()}
   const occupied=[];for(const n of projected){const hover=rt.hover===n.id&&!active;ctx.globalAlpha=(1-t*.91)*(hover?1:n.kind==='doc'?.8:1);dot(n,Math.max(n.kind==='doc'?3:n.kind==='subject'?8:12,n.pr)+(hover?3:0),n.kind!=='doc'||hover)}
   if(t<.96){for(const n of [...projected].sort((a,b)=>Number(b.kind==='root')-Number(a.kind==='root')||Number(b.kind==='subject')-Number(a.kind==='subject'))){if(n.kind==='doc'&&rt.hover!==n.id)continue;ctx.globalAlpha=(1-t)**2;drawLabel(n,w,h,occupied,rt.hover===n.id)}}
   const hits=active?[]:projected;
   if(focused&&t>0){
    const c=nSafeColor(focused.color),cx=w/2,cy=h*.5,docs=nFocusDocs(data,focused.id,active?neuroState.search:'');
    const fp=nFocusLayout(docs,w,h),base=pm.get(focused.id)||{px:cx,py:cy},focusCenter={px:base.px+(cx-base.px)*t,py:base.py+(cy-base.py)*t,color:c};
    ctx.globalAlpha=t;const aura=ctx.createRadialGradient(cx,cy,20,cx,cy,Math.max(90,Math.min(w,h)*.47));aura.addColorStop(0,c+'26');aura.addColorStop(.5,c+'0d');aura.addColorStop(1,c+'00');ctx.fillStyle=aura;ctx.fillRect(0,0,w,h);
    ctx.strokeStyle=c;ctx.globalAlpha=t*.24;ctx.lineWidth=1;ctx.beginPath();ctx.arc(focusCenter.px,focusCenter.py,43,0,Math.PI*2);ctx.stroke();ctx.beginPath();ctx.arc(focusCenter.px,focusCenter.py,53,0,Math.PI*2);ctx.stroke();
    if(active)rt.labelHits=[];const nodes=fp.map((p,i)=>{const old=pm.get(p.id)||base;return {...p,px:old.px+(p.px-old.px)*t,py:old.py+(p.py-old.py)*t,doc:docs[i],label:docs[i].title,color:c}});
    for(const n of nodes){ctx.globalAlpha=t*.65;ctx.strokeStyle=c;ctx.lineWidth=rt.hover===n.id?2:1.15;ctx.beginPath();ctx.moveTo(focusCenter.px,focusCenter.py);ctx.lineTo(n.px,n.py);ctx.stroke();ctx.globalAlpha=t;dot(n,n.pr+(rt.hover===n.id?3:0))}
    ctx.globalAlpha=t;dot(focusCenter,23);ctx.strokeStyle=c;ctx.beginPath();ctx.arc(focusCenter.px,focusCenter.py,30,0,Math.PI*2);ctx.stroke();
    ctx.fillStyle='#fff';ctx.font='700 18px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(String(docs.length),focusCenter.px,focusCenter.py);
    const used=[{x:focusCenter.px-65,y:focusCenter.py-40,w:130,h:80}];
    for(const n of [...nodes].sort((a,b)=>Number(b.id===rt.hover)-Number(a.id===rt.hover))){if(docs.length>40&&n.id!==rt.hover)continue;ctx.globalAlpha=t;drawLabel(n,w,h,used,n.id===rt.hover)}
    if(active)hits.push(...nodes);
   }
   rt.projected=hits;ctx.globalAlpha=1;
  }
  rt.frame=requestAnimationFrame(draw)
 };
 const tip=$('#neuroTip');
 const hit=e=>{const b=canvas.getBoundingClientRect(),x=e.clientX-b.left,y=e.clientY-b.top;const label=[...(rt.labelHits||[])].reverse().find(p=>(neuroState.scope?p.n.kind==='doc':true)&&x>=p.x&&x<=p.x+p.w&&y>=p.y&&y<=p.y+p.h);if(label)return label.n;return [...rt.projected].reverse().sort((a,b)=>Math.hypot(a.px-x,a.py-y)-Math.hypot(b.px-x,b.py-y)).find(p=>Math.hypot(p.px-x,p.py-y)<=Math.max(p.kind==='subject'?16:10,p.pr+7))};
 canvas.onpointerdown=e=>{if(e.button!==0)return;rt.drag={x:e.clientX,y:e.clientY,sx:e.clientX,sy:e.clientY,moved:false};canvas.setPointerCapture(e.pointerId);tip.hidden=true};
 canvas.onpointermove=e=>{if(rt.drag){const d=rt.drag;if(Math.hypot(e.clientX-d.sx,e.clientY-d.sy)>4)d.moved=true;if(d.moved&&!neuroState.scope){neuroState.yaw+=(e.clientX-d.x)*.008;neuroState.pitch=nClamp(neuroState.pitch+(e.clientY-d.y)*.008,-1.55,1.55);rt.dirty=true}d.x=e.clientX;d.y=e.clientY;return}const n=hit(e);if(rt.hover!==n?.id){rt.hover=n?.id||null;rt.dirty=true}canvas.style.cursor=n?'pointer':neuroState.scope?'default':'grab';if(n){const b=canvas.getBoundingClientRect();tip.textContent=(n.kind==='subject'?'Matière · ':n.kind==='doc'?'Document · ':'')+n.label;tip.hidden=false;tip.style.left=nClamp(e.clientX-b.left+12,8,Math.max(8,b.width-tip.offsetWidth-8))+'px';tip.style.top=nClamp(e.clientY-b.top+12,8,Math.max(8,b.height-tip.offsetHeight-8))+'px'}else tip.hidden=true};
 canvas.onpointerleave=()=>{if(!rt.drag){tip.hidden=true;rt.hover=null;rt.dirty=true}};
 canvas.onpointerup=e=>{if(rt.drag&&!rt.drag.moved){const n=hit(e);if(n)nSelect(rt,n.id)}rt.drag=null};
 canvas.onpointercancel=()=>{rt.drag=null};
 canvas.addEventListener('wheel',e=>{if(neuroState.scope)return;e.preventDefault();neuroState.zoom=nClamp(neuroState.zoom*(e.deltaY<0?1.12:.89),.55,3);rt.dirty=true},{passive:false});
 canvas.onkeydown=e=>{if(neuroState.scope)return;const m={ArrowLeft:[-.12,0],ArrowRight:[.12,0],ArrowUp:[0,-.12],ArrowDown:[0,.12]}[e.key];if(m){e.preventDefault();neuroState.yaw+=m[0];neuroState.pitch=nClamp(neuroState.pitch+m[1],-1.55,1.55);rt.dirty=true}};
 $('#neuroSearch').oninput=e=>{neuroState.search=e.target.value;nDetails(rt);rt.dirty=true};
 if(typeof ResizeObserver!=='undefined'){rt.observer=new ResizeObserver(()=>{rt.dirty=true});rt.observer.observe(canvas)}
 nDetails(rt);nUpdateRotate();rt.frame=requestAnimationFrame(draw)
}
function clearNeuroWorkspace(){if(neuroRuntime){cancelAnimationFrame(neuroRuntime.frame);neuroRuntime.observer?.disconnect();neuroRuntime=null}nReset()}
document.addEventListener('click',async e=>{const b=e.target.closest('button[data-neuro]');if(!b||!neuroRuntime?.canvas.isConnected)return;const rt=neuroRuntime;
 switch(b.dataset.neuro){
 case 'select':nSelect(rt,b.dataset.node);break;
 case 'library':{libView='folders';const id=neuroState.scope;if(document.fullscreenElement)await document.exitFullscreen().catch(()=>{});query='';fileFilter='';typeFilter='';resetExtraFilters();go('library',id);break}
 case 'reset':nLeave(rt);break;
 case 'rotate':neuroState.auto=!neuroState.auto;nUpdateRotate();break;
 case 'plus':neuroState.zoom=nClamp(neuroState.zoom*1.18,.55,3);break;
 case 'minus':neuroState.zoom=nClamp(neuroState.zoom/1.18,.55,3);break;
 case 'expand':{const p=$('#neuroPanel');if(document.fullscreenElement===p){await document.exitFullscreen().catch(()=>{});break}if(p.classList.contains('expanded')){p.classList.remove('expanded');b.textContent='Plein écran';break}try{if(!p.requestFullscreen)throw Error();await p.requestFullscreen()}catch{p.classList.add('expanded');b.textContent='Quitter le plein écran'}break}
 }rt.dirty=true});
document.addEventListener('fullscreenchange',()=>{const b=document.querySelector('[data-neuro="expand"]');if(b)b.textContent=document.fullscreenElement?'Quitter le plein écran':'Plein écran';if(neuroRuntime)neuroRuntime.dirty=true});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#modal')?.open&&neuroRuntime?.canvas.isConnected){if($('#neuroPanel')?.classList.contains('expanded')){$('#neuroPanel').classList.remove('expanded');const b=$('[data-neuro="expand"]');if(b)b.textContent='Plein écran'}else if(neuroState.scope)nLeave(neuroRuntime)}});
