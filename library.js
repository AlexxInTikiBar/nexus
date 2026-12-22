'use strict';
// Organization is a view over the existing document metadata; no file is copied or moved.
const libCollator=new Intl.Collator('fr',{numeric:true,sensitivity:'base'});
const libNormalize=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const libTokens=q=>libNormalize(q).split(/\s+/).filter(Boolean);
const libHas=(hay,t)=>hay.includes(t);
const libSearchCache=new WeakMap();
function libIndex(d,subjectName=''){
 const values=[d.title,d.filename,d.chapter,d.type,subjectName,(d.tags||[]).join(' '),d.description,d.extracted_text,d.academic_year,d.term];
 const old=libSearchCache.get(d);
 if(old&&values.every((v,i)=>v===old.values[i]))return old;
 const [title,file,chapter,type,matter,tags,desc,text,year,term]=values.map(libNormalize);
 const idx={values,title,file,chapter,type,matter,tags,desc,text,year,term,hay:[title,file,chapter,type,matter,tags,desc,text,year,term].join(' ')};
 libSearchCache.set(d,idx);return idx;
}
function libScore(d,q,subjectName=''){
 const tokens=Array.isArray(q)?q:libTokens(q);if(!tokens.length)return 0;
 const idx=libIndex(d,subjectName);if(!tokens.every(t=>libHas(idx.hay,t)))return -1;
 let score=0;for(const t of tokens){score+=libHas(idx.title,t)?10:libHas(idx.chapter,t)?7:libHas(idx.tags,t)?6:libHas(idx.matter,t)?5:libHas(idx.file,t)?4:libHas(idx.desc,t)?3:1}
 if(idx.title.includes(tokens.join(' ')))score+=8;
 return score;
}
function libFilter(store, opts={}){
 const bySubject=new Map(store.subjects.map(s=>[s.id,s.name])),tokens=libTokens(opts.query);
 return store.docs.map(d=>{
  if((opts.subject&&opts.subject!==d.subject_id)||(opts.type&&opts.type!==d.type)||(opts.year&&opts.year!==(d.academic_year||'BA1'))||(opts.term&&opts.term!==(d.term||'Q1'))||(opts.chapter&& (opts.chapter==='__unfiled__'?!!String(d.chapter||'').trim():opts.chapter!==d.chapter)))return null;
  const score=libScore(d,tokens,bySubject.get(d.subject_id));return score<0?null:{d,score};
 }).filter(Boolean).sort((a,b)=>{
  const recent=String(b.d.created_at||'').localeCompare(String(a.d.created_at||''));
  if(opts.sort==='recent')return recent||libCollator.compare(a.d.title,b.d.title);
  if(opts.sort==='oldest')return -recent||libCollator.compare(a.d.title,b.d.title);
  if(tokens.length&&opts.sort==='relevance')return b.score-a.score||libCollator.compare(a.d.title,b.d.title);
  return libCollator.compare(a.d.title,b.d.title)||recent
 }).map(x=>x.d)
}
function libGroups(docs){
 const groups=new Map();
 for(const d of docs){const year=d.academic_year||'BA1',term=d.term||'Q1',chapter=String(d.chapter||'').trim(),key=JSON.stringify([d.subject_id,year,term,chapter]);if(!groups.has(key))groups.set(key,{key,subjectId:d.subject_id,year,term,chapter,docs:[]});groups.get(key).docs.push(d)}
 return [...groups.values()].sort((a,b)=>libCollator.compare(a.year,b.year)||libCollator.compare(a.term,b.term)||Number(!a.chapter)-Number(!b.chapter)||libCollator.compare(a.chapter,b.chapter));
}
let libView='folders',libSort='relevance';
const libDisclosure=new Map();
function libraryResetState(){libView='folders';libSort='relevance';libDisclosure.clear()}
function libCurrent(){return {subject:filter||fileFilter,type:typeFilter,year:yearFilter,term:termChoice,chapter:chapterFilter,query,sort:libSort}}
function libIsFiltering(){return !!(query.trim()||typeFilter||yearFilter||termChoice||chapterFilter)}
function libRows(){const rows=libFilter(data,libCurrent());return libView==='favorites'?rows.filter(d=>personalIds().has(d.id)):rows}
function libFileType(d){if(!d.filename)return {label:'Note',icon:'✎',class:'note-file'};const ext=d.filename.split('.').pop().toLowerCase();return {label:(ext.length<=6?ext.toUpperCase():'Fichier'),icon:ext==='pdf'?'PDF':['doc','docx'].includes(ext)?'DOC':['xlsx','xls','csv'].includes(ext)?'XLS':['png','jpg','jpeg','webp'].includes(ext)?'IMG':'▤',class:ext==='pdf'?'pdf-file':'other-file'}}
function libDocumentRow(d,withSubject=false){
 const f=libFileType(d),meta=[withSubject?subject(d.subject_id).name:'',d.type,d.filename?f.label:'',d.filename?size(d.size_bytes):''].filter(Boolean).join(' · ');
 return '<div class="lib-doc-row"><button class="lib-doc-main" data-doc="'+esc(d.id)+'"><span class="lib-file '+f.class+'">'+esc(f.icon)+'</span><span class="lib-doc-text"><b>'+esc(d.title)+'</b><small>'+esc(meta)+'</small></span></button><span class="lib-doc-date">'+esc(date(d.created_at))+'</span><div class="lib-doc-actions">'+personalButton(d)+(canEdit(d)?'<button class="lib-open lib-classify" data-classify="'+esc(d.id)+'" title="Classer">Classer</button>':'')+'<button class="lib-open" data-doc="'+esc(d.id)+'">Ouvrir</button></div></div>'
}
function libCard(s){
 const docs=data.docs.filter(d=>d.subject_id===s.id),notes=docs.filter(d=>!d.filename).length,chapters=new Set(docs.map(d=>String(d.chapter||'').trim()).filter(Boolean)).size,c=nSafeColor(s.color);
 return '<button class="lib-folder" data-lib="subject" data-id="'+esc(s.id)+'" style="--folder-color:'+c+'"><span class="lib-folder-icon" aria-hidden="true"><span></span></span><span class="lib-folder-body"><b>'+esc(s.name)+'</b><small>'+docs.length+' document'+(docs.length===1?'':'s')+' · '+chapters+' chapitre'+(chapters===1?'':'s')+'</small>'+(notes?'<small>'+notes+' note'+(notes===1?'':'s')+'</small>':'')+'</span><span class="lib-folder-count">'+docs.length+'</span></button>'
}
function libFolderHome(){
 const recent=[...data.docs].sort((a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||''))).slice(0,5);
 return '<div class="lib-section-title"><h2>Matières</h2><span class="muted">'+data.subjects.length+' dossiers</span></div><div class="lib-folder-grid">'+data.subjects.map(libCard).join('')+'</div>'+(recent.length?'<div class="lib-section-title"><h2>Documents récents</h2><button class="linkbtn" data-lib="all">Tous les documents</button></div><div class="lib-recent panel">'+recent.map(d=>libDocumentRow(d,true)).join('')+'</div>':'')
}
function libChapterView(docs,all=false){
 const groups=libGroups(docs),byMatter=new Map();
 for(const g of groups){if(!byMatter.has(g.subjectId))byMatter.set(g.subjectId,[]);byMatter.get(g.subjectId).push(g)}
 return [...byMatter.entries()].sort((a,b)=>libCollator.compare(subject(a[0]).name,subject(b[0]).name)).map(([id,gs])=>{
  const c=nSafeColor(subject(id).color);
  return '<section class="lib-matter-group">'+(all?'<div class="lib-section-title"><h2><i class="lib-dot" style="background:'+c+'"></i>'+esc(subject(id).name)+'</h2><button class="linkbtn" data-lib="subject" data-id="'+esc(id)+'">Ouvrir le dossier</button></div>':'')+
  gs.map((g,i)=>'<details class="lib-chapter" data-lib-group="'+esc(g.key)+'" '+((query.trim()||libDisclosure.get(g.key)===true||(libDisclosure.get(g.key)!==false&&(gs.length<=3||i===0)))?'open':'')+'><summary><span class="lib-chapter-icon" style="color:'+c+'">▰</span><span class="lib-chapter-name"><b>'+esc(g.chapter||'Sans chapitre')+'</b><small>'+esc(g.year)+' · '+esc(g.term)+'</small></span><span class="lib-chapter-count">'+g.docs.length+' document'+(g.docs.length===1?'':'s')+'</span><span class="lib-chevron" aria-hidden="true">⌄</span></summary><div class="lib-chapter-docs">'+g.docs.map(d=>libDocumentRow(d)).join('')+'</div></details>').join('')+'</section>'
 }).join('')
}
function libResults(){
 const scope=filter||fileFilter,docs=libRows(),home=!scope&&!libIsFiltering()&&libView==='folders';
 if(home)return libFolderHome();
 const label=libView==='favorites'?'Mes favoris':query.trim()?'Résultats de recherche':scope?'Chapitres':'Tous les documents';
 const count=docs.length+' document'+(docs.length===1?'':'s');
 if(!docs.length&&libView==='favorites')return '<div class="panel empty"><strong>'+(personalState.ready?'Aucun favori correspondant':'Favoris indisponibles')+'</strong><p>'+(personalState.ready?'Clique sur une étoile à côté d’un document pour le retrouver ici.':'Actualise NEXUS pour réessayer.')+'</p><button class="secondary" data-lib="home">Retour aux dossiers</button></div>';
 if(!docs.length)return '<div class="lib-section-title"><h2>'+esc(label)+'</h2><span class="muted">'+count+'</span></div><div class="panel empty"><strong>'+ (libIsFiltering()?'Aucun document correspondant':'Ce dossier est vide')+'</strong><p>'+(libIsFiltering()?'Essaie un autre terme ou retire certains filtres.':'Importe un fichier ou crée une note dans cette matière.')+'</p>'+(libIsFiltering()?'<button class="secondary" data-lib="clear">Réinitialiser les filtres</button>':'<button class="primary" data-lib="import">Importer</button>')+'</div>';
 // Search results are ranked globally rather than being buried in collapsed folders.
 return '<div class="lib-section-title"><h2>'+esc(label)+'</h2><span class="muted" role="status">'+count+'</span></div>'+((query.trim()||libView==='favorites')?'<div class="panel lib-recent">'+docs.map(d=>libDocumentRow(d,true)).join('')+'</div>':libChapterView(docs,!scope))
}
function libraryPage(){
 const scope=filter||fileFilter,s=scope?subject(scope):null;
 const relevant=data.docs.filter(d=>!scope||d.subject_id===scope),docCount=relevant.length;
 const chapters=[...new Set(relevant.map(d=>d.chapter).filter(Boolean))].sort(libCollator.compare);
 const c=s?nSafeColor(s.color):'#9d8aff';
 return '<div class="lib-header"><div><div class="lib-breadcrumb">'+(s?'<button class="linkbtn" data-lib="home">Bibliothèque</button><span> / </span><span>'+esc(s.name)+'</span>':'Bibliothèque')+'</div><h1>'+ (s?'<span class="lib-heading-dot" style="background:'+c+'"></span>':'')+esc(s?s.name:'Bibliothèque')+'</h1><p class="muted">'+docCount+' document'+(docCount===1?'':'s')+(s?' · '+chapters.length+' chapitre'+(chapters.length===1?'':'s'):' · '+data.subjects.length+' matières')+'</p></div><div class="actions">'+(s?'<button class="secondary" data-lib="brain" data-id="'+esc(scope)+'">Voir dans le cerveau</button>':'')+'<button class="secondary" data-act="note" data-subject-id="'+esc(scope||'')+'">＋ Nouvelle note</button><button class="primary" data-lib="import">Importer</button></div></div>'+demoBanner()+
 '<section class="panel lib-toolbar"><div class="lib-toolbar-top"><label class="lib-search-label"><span aria-hidden="true">⌕</span><input id="libSearch" type="search" aria-label="Rechercher dans les documents" placeholder="Rechercher un titre, un chapitre, un mot…" value="'+esc(query)+'"></label><label class="lib-sort-label"><span class="muted">Trier par</span><select id="libSort" aria-label="Trier par">'+[['relevance','Pertinence / titre'],['title','Titre A–Z'],['recent','Plus récents'],['oldest','Plus anciens']].map(([v,t])=>'<option value="'+v+'" '+(libSort===v?'selected':'')+'>'+t+'</option>').join('')+'</select></label></div>'+
 '<div class="lib-filters"><label>Matière<select id="libSubject"><option value="">Toutes</option>'+data.subjects.map(s=>'<option value="'+esc(s.id)+'" '+(scope===s.id?'selected':'')+'>'+esc(s.name)+'</option>').join('')+'</select></label><label>Type<select id="libType">'+options(['Cours','Exercice','Examen','Synthèse','Note','Autre'],typeFilter,'Tous')+'</select></label><label>Année<select id="libYear">'+options([...new Set([...years,...relevant.map(d=>d.academic_year||'BA1')])],yearFilter,'Toutes')+'</select></label><label>Quadrimestre<select id="libTerm">'+options([...new Set([...terms,...relevant.map(d=>d.term||'Q1')])],termChoice,'Tous')+'</select></label><label>Chapitre<select id="libChapter"><option value="">Tous</option><option value="__unfiled__" '+(chapterFilter==='__unfiled__'?'selected':'')+'>Sans chapitre</option>'+options(chapters,chapterFilter)+'</select></label></div>'+
 '<div class="lib-toolbar-foot"><div class="lib-segment" '+(s?'hidden':'')+'><button data-lib="home" aria-pressed="'+(libView==='folders')+'">Dossiers</button><button data-lib="all" aria-pressed="'+(libView==='all')+'">Tous les documents</button></div><button class="secondary lib-favorites-tab" data-lib="favorites" aria-pressed="'+(libView==='favorites')+'">★ Mes favoris</button><button class="linkbtn" data-lib="clear" id="libClear" '+(!libIsFiltering()?'hidden':'')+'>Effacer les filtres</button></div></section><div id="libraryResults">'+libResults()+'</div>';
}
function libRefreshResults(){const r=$('#libraryResults');if(r)r.innerHTML=libResults();const clear=$('#libClear');if(clear)clear.hidden=!libIsFiltering()}
function bindLibrary(){
 $('#libSearch').oninput=e=>{query=e.target.value;libRefreshResults()};
 $('#libSubject').onchange=e=>{filter=e.target.value;fileFilter='';chapterFilter='';render()};
 for(const [id,set] of [['libType',v=>typeFilter=v],['libYear',v=>yearFilter=v],['libTerm',v=>termChoice=v],['libChapter',v=>chapterFilter=v],['libSort',v=>{libSort=v;if(libView!=='favorites'&&!filter&&!fileFilter&&!libIsFiltering()){libView='all';document.querySelector('[data-lib=home]')?.setAttribute('aria-pressed','false');document.querySelector('.lib-segment [data-lib=all]')?.setAttribute('aria-pressed','true')}}]])$('#'+id).onchange=e=>{set(e.target.value);libRefreshResults()};
}
function libOpenSubject(id){libView='folders';if(!data.subjects.some(s=>s.id===id))return;close();query='';fileFilter='';typeFilter='';resetExtraFilters();go('library',id)}
document.addEventListener('click',e=>{const b=e.target.closest('button[data-lib]');if(!b)return;const act=b.dataset.lib;
 if(act==='subject'){libOpenSubject(b.dataset.id);return}
 if(act==='brain'){const id=b.dataset.id;nReset();go('brain');if(neuroRuntime?.canvas.isConnected)nSelect(neuroRuntime,id);return}
 if(act==='import'){importChooser();return}
 if(act==='clear'){query='';typeFilter='';resetExtraFilters();render();return}
 if(act==='favorites'){filter=fileFilter=query=typeFilter='';resetExtraFilters();libView='favorites';go('library');return}
 if(act==='home'||act==='all'){filter=fileFilter=query=typeFilter='';resetExtraFilters();libView=act==='home'?'folders':'all';go('library');return}
 if(act==='search-results'){const q=$('#globalSearch')?.value||'';close();filter=fileFilter=typeFilter='';resetExtraFilters();query=q;libView='all';libSort='relevance';go('library')}
});
document.addEventListener('click',e=>{const summary=e.target.closest('.lib-chapter>summary');if(summary)libDisclosure.set(summary.parentElement.dataset.libGroup,!summary.parentElement.open)});
function libraryGlobalSearch(){
 modal('Rechercher dans NEXUS','<input id="globalSearch" type="search" aria-label="Recherche globale" placeholder="Titre, matière, chapitre, mot-clé…"><div class="searchresult" id="searchResults"></div><button class="secondary" data-lib="search-results">Voir dans la bibliothèque</button>');
 const input=$('#globalSearch'),update=()=>{const q=input.value,docs=libFilter(data,{query:q,sort:q.trim()?'relevance':'recent'});$('#searchResults').innerHTML='<p class="muted">'+docs.length+' document(s)</p>'+(docs.length?docs.slice(0,25).map(d=>'<button data-doc="'+esc(d.id)+'"><b>'+esc(d.title)+'</b><small class="muted" style="display:block">'+esc([subject(d.subject_id).name,d.chapter,d.type].filter(Boolean).join(' · '))+'</small></button>').join(''):'<p class="muted">Aucun résultat.</p>')};input.oninput=update;update();input.focus()
}
function bindChapterSuggestions(form){
 const sub=form?.querySelector('[name="subject_id"]'),field=form?.querySelector('[name="chapter"]');if(!sub||!field)return;
 const list=document.createElement('datalist');list.id='nexusChapterChoices';field.setAttribute('list',list.id);field.after(list);
 const update=()=>{list.innerHTML=[...new Set(data.docs.filter(d=>d.subject_id===sub.value).map(d=>String(d.chapter||'').trim()).filter(Boolean))].sort(libCollator.compare).map(s=>'<option value="'+esc(s)+'"></option>').join('')};
 sub.addEventListener('change',update);update();
}
