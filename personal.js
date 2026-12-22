'use strict';
// Favorites are account-specific on Supabase; demo bookmarks never leave the browser.
const personalState={owner:null,ids:new Set(),busy:new Set(),ready:false,revision:0};
const personalOwner=()=>demo?'demo':session?.user?.id||null;
function personalReset(){personalState.owner=null;personalState.ids=new Set();personalState.busy=new Set();personalState.ready=false;personalState.revision++}
function personalDemo(){
 if(personalState.owner==='demo')return;
 personalReset();personalState.owner='demo';personalState.ready=true;
 try{const rows=JSON.parse(localStorage.getItem('nexus-demo-favorites')||'[]');if(Array.isArray(rows))personalState.ids=new Set(rows.filter(x=>typeof x==='string'))}catch{}
}
function personalIds(){if(demo)personalDemo();return personalState.owner===personalOwner()?personalState.ids:new Set()}
async function personalSync(owner){
 if(!owner||demo||session?.user?.id!==owner)return;
 if(personalState.owner!==owner){personalReset();personalState.owner=owner}
 const revision=++personalState.revision;
 try{const rows=await api('favorites','?select=document_id');
 if(personalOwner()!==owner||personalState.revision!==revision||personalState.busy.size)return;
 personalState.ids=new Set(rows.map(r=>r.document_id));personalState.ready=true;
 }catch(e){if(personalOwner()===owner&&personalState.revision===revision){personalState.ready=false;console.warn('Favoris indisponibles:',e.message)}}
}
function personalButton(d,wide=false){const active=personalIds().has(d.id);return '<button class="favorite-btn'+(wide?' viewer-favorite':'')+(active?' starred':'')+'" data-favorite="'+esc(d.id)+'" aria-pressed="'+active+'" title="'+(active?'Retirer des favoris':'Ajouter aux favoris')+'" aria-label="'+(active?'Retirer des favoris':'Ajouter aux favoris')+'">'+(active?'★':'☆')+(wide?' '+(active?'Retirer des favoris':'Ajouter aux favoris'):'')+'</button>'}
function personalRefresh(id){
 if(page==='library')libRefreshResults();
 for(const b of document.querySelectorAll('[data-favorite]')){if(b.dataset.favorite!==id)continue;const on=personalIds().has(id),label=on?'Retirer des favoris':'Ajouter aux favoris';b.classList.toggle('starred',on);b.setAttribute('aria-pressed',String(on));b.setAttribute('aria-label',label);b.title=label;b.textContent=(on?'★':'☆')+(b.classList.contains('viewer-favorite')?' '+label:'');b.disabled=false}
}
async function personalToggle(id){
 if(!data.docs.some(d=>d.id===id))return;
 const owner=personalOwner();if(demo)personalDemo();if(!owner||personalState.owner!==owner||!personalState.ready)throw new Error('Favoris indisponibles. Actualise NEXUS puis réessaie.');
 if(personalState.busy.has(id))return;const removing=personalState.ids.has(id),busy=personalState.busy;busy.add(id);personalState.revision++;
 try{
  if(demo){const next=new Set(personalState.ids);removing?next.delete(id):next.add(id);localStorage.setItem('nexus-demo-favorites',JSON.stringify([...next]));personalState.ids=next}
  else if(removing)await api('favorites','?document_id=eq.'+encodeURIComponent(id)+'&user_id=eq.'+encodeURIComponent(owner),'DELETE');
  else{try{await api('favorites','','POST',{user_id:owner,document_id:id})}catch(e){if(!/duplicate key/i.test(e.message))throw e}}
  if(personalOwner()!==owner||personalState.busy!==busy)return;
  removing?personalState.ids.delete(id):personalState.ids.add(id);personalRefresh(id);toast(removing?'Favori retiré.':'Ajouté à tes favoris.')
 }finally{busy.delete(id)}
}
function quickClassify(id){
 const d=data.docs.find(x=>x.id===id);if(!d||!canEdit(d))return;
 const returnToViewer=$('#modal').classList.contains('document-viewer');
 modal('Classer — '+d.title,'<form id="quickClassForm" class="modal-body" style="padding:0"><label>Matière<select name="subject_id" required>'+data.subjects.map(s=>'<option value="'+esc(s.id)+'" '+(d.subject_id===s.id?'selected':'')+'>'+esc(s.name)+'</option>').join('')+'</select></label><div class="field-grid"><label>Année<select name="academic_year">'+options(years,d.academic_year||'BA1')+'</select></label><label>Quadrimestre<select name="term">'+options(terms,d.term||'Q1')+'</select></label></div><label>Chapitre<input name="chapter" maxlength="150" value="'+esc(d.chapter||'')+'" placeholder="Choisir ou saisir un chapitre"></label><label>Type<select name="type">'+options(['Cours','Exercice','Examen','Synthèse','Note','Autre'],d.type)+'</select></label><div id="classError" class="error"></div><div class="modal-actions"><button type="button" class="secondary" '+(returnToViewer?'data-doc="'+esc(id)+'"':'data-close')+'>Annuler</button><button type="submit" class="primary">Enregistrer le classement</button></div></form>');
 const form=$('#quickClassForm');bindChapterSuggestions(form);const owner=personalOwner();
 form.onsubmit=async e=>{e.preventDefault();const button=form.querySelector('[type=submit]'),f=new FormData(form),patch={subject_id:f.get('subject_id'),academic_year:f.get('academic_year'),term:f.get('term'),chapter:String(f.get('chapter')||'').trim(),type:f.get('type')};button.disabled=true;
 try{if(owner!==personalOwner()||!canEdit(d))throw new Error('Session modifiée.');if(!data.subjects.some(s=>s.id===patch.subject_id))throw new Error('Matière invalide.');
 if(demo){Object.assign(d,patch);persist();render()}else{const rows=await api('documents','?id=eq.'+encodeURIComponent(d.id),'PATCH',patch);if(!rows.length)throw new Error('Modification non autorisée.');if(owner!==personalOwner())return;await sync()}
 if(owner===personalOwner()&&form.isConnected){if(returnToViewer)docModal(id);else close();toast('Classement actualisé.')}
 }catch(e){if(form.isConnected){$('#classError').textContent=e.message;button.disabled=false}}
 };
}
function previewKind(name){return /\.pdf$/i.test(name||'')?'pdf':/\.(png|jpe?g|gif|webp|bmp)$/i.test(name||'')?'image':/\.(txt|md|csv|py|json|log|html|xml|tex|c|h|cpp|js|ts)$/i.test(name||'')?'text':null}
let quickPreviewSerial=0;
function quickPreviewDispose(){quickPreviewSerial++;if(previewPDFTask){const task=previewPDFTask;previewPDFTask=null;task.destroy().catch(()=>{})}if(previewURL){URL.revokeObjectURL(previewURL);previewURL=null}}
function viewerDescription(d){return String(d.description||'').replace(/\[NEXUS-LECTURE [^\]]+\]/g,'').trim()}
function viewerNote(d){const desc=viewerDescription(d),body=String(d.extracted_text||'').trim();return [body,desc&&desc!==body?desc:''].filter(Boolean).join('\n\n')}
function viewerPanel(d){
 const original=linkedReading(d),desc=viewerDescription(d),s=subject(d.subject_id),meta=[['Matière',s.name],['Type',d.type],['Année / quadrimestre',(d.academic_year||'BA1')+' / '+(d.term||'Q1')],['Chapitre',d.chapter||'Sans chapitre'],['Ajouté le',date(d.created_at)]];
 if(d.filename)meta.push(['Fichier',d.filename],['Taille',size(d.size_bytes)]);
 return '<aside class="viewer-side" aria-label="Informations et actions du document"><div class="viewer-actions">'+
 (d.filename?'<button class="primary" data-download="'+esc(d.id)+'">Télécharger le fichier</button>':'')+personalButton(d,true)+
 (original?'<button class="secondary" data-source-page="'+original.page+'" data-source-doc="'+esc(original.doc.id)+'">PDF original · page '+original.page+'</button>':'')+
 (canEdit(d)?'<button class="secondary" data-classify="'+esc(d.id)+'">Classer</button><button class="secondary" data-edit="'+esc(d.id)+'">Modifier</button>':'')+
 '<button class="secondary" data-act="link" data-from="'+esc(d.id)+'">Relier à un document</button></div><div class="viewer-meta"><h3>Informations</h3><dl>'+meta.map(([label,value])=>'<div><dt>'+esc(label)+'</dt><dd>'+esc(value)+'</dd></div>').join('')+'</dl>'+
 (d.tags?.length?'<div class="actions viewer-tags">'+d.tags.map(t=>'<span class="tag">#'+esc(t)+'</span>').join('')+'</div>':'')+
 (d.filename&&desc?'<h3>Description</h3><p class="viewer-description">'+esc(desc)+'</p>':'')+'</div>'+
 (canEdit(d)?'<button class="danger viewer-delete" data-delete="'+esc(d.id)+'">Supprimer le document</button>':'')+'</aside>'
}
function viewerShell(d,main){
 modal(d.title,'<div class="viewer-layout"><section class="viewer-main" aria-label="Aperçu du document">'+main+'</section>'+viewerPanel(d)+'</div>','document-viewer');
}
async function quickPreview(id){
 const d=data.docs.find(x=>x.id===id);if(!d)return;const kind=previewKind(d.filename);
 if(kind==='pdf')return previewPDF(id);
 if(!d.filename){viewerShell(d,'<div class="viewer-note"><div class="viewer-note-paper">'+esc(viewerNote(d)||'Note vide.')+'</div></div>');return}
 if(!kind){const text=String(d.extracted_text||'').trim();viewerShell(d,'<div class="viewer-no-preview"><h3>Aperçu non disponible pour ce format</h3><p class="muted">Télécharge le fichier pour l’ouvrir dans son application.</p>'+(text?'<h3>Texte indexé</h3><pre class="quick-text-preview">'+esc(text)+'</pre>':'')+'</div>');return}
 const owner=personalOwner();viewerShell(d,'<div class="viewer-file" id="quickPreviewContent"><p class="viewer-status">Chargement du fichier…</p></div>');
 const serial=++quickPreviewSerial,host=$('#quickPreviewContent'),active=()=>serial===quickPreviewSerial&&owner===personalOwner()&&host.isConnected&&$('#modal').open;
 try{const blob=await fileBlob(d);if(!active())return;
 if(kind==='text'){const text=await blob.slice(0,200000).text();if(!active())return;const pre=document.createElement('pre');pre.className='quick-text-preview';pre.textContent=text+(blob.size>200000?'\n\n[Aperçu limité aux premiers 200 Ko]':'');host.replaceChildren(pre)}
 else{const type=/\.png$/i.test(d.filename)?'image/png':/\.gif$/i.test(d.filename)?'image/gif':/\.webp$/i.test(d.filename)?'image/webp':/\.bmp$/i.test(d.filename)?'image/bmp':'image/jpeg';previewURL=URL.createObjectURL(new Blob([blob],{type}));const img=document.createElement('img');img.className='quick-image-preview';img.alt=d.title;img.onerror=()=>{if(active()){const p=document.createElement('p');p.textContent='Impossible d’afficher cette image. Tu peux télécharger le fichier.';host.replaceChildren(p)}};img.src=previewURL;host.replaceChildren(img)}
 }catch(e){if(active())host.textContent='Aperçu impossible : '+e.message}
}
document.addEventListener('click',async e=>{const b=e.target.closest('button[data-favorite],button[data-classify],button[data-quick-preview]');if(!b)return;
 try{if(b.dataset.favorite){b.disabled=true;await personalToggle(b.dataset.favorite)}else if(b.dataset.classify)quickClassify(b.dataset.classify);else await quickPreview(b.dataset.quickPreview)}catch(err){error(err)}finally{b.disabled=false}
});
