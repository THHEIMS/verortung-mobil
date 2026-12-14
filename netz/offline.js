/* Offline-Fassung „Verteilungsnetz Erfurt“: lokaler Ersatz für Datenbank und Benutzer, Paket-Import, Änderungs-Export */
window.OFFLINE_APP=1;
(function(){
const DBN='verteilungsnetz-offline',K='\u0001';
let dbp=null,DOCS=null,META={};
const idb=()=>dbp||(dbp=new Promise((res,rej)=>{const r=indexedDB.open(DBN,1);
  r.onupgradeneeded=()=>{const d=r.result;for(const s of ['files','docs','meta'])if(!d.objectStoreNames.contains(s))d.createObjectStore(s)};
  r.onsuccess=()=>res(r.result);r.onerror=()=>{dbp=null;rej(r.error)}}));
const rq=r=>new Promise((res,rej)=>{r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});
async function all(st){const s=(await idb()).transaction(st).objectStore(st);const [ks,vs]=await Promise.all([rq(s.getAllKeys()),rq(s.getAll())]);return ks.map((k,i)=>[k,vs[i]])}
async function tx(st,fn){const t=(await idb()).transaction(st,'readwrite');fn(t.objectStore(st));
  return new Promise((res,rej)=>{t.oncomplete=()=>res();t.onerror=()=>rej(t.error);t.onabort=()=>rej(t.error||new Error('Speicher voll?'))})}
const clone=o=>JSON.parse(JSON.stringify(o));
async function docs(){if(!DOCS)DOCS=new Map(await all('docs'));return DOCS}
async function meta(){const m=await all('meta');META=Object.fromEntries(m);return META}
const subs={};
function snap(c){const d=[];for(const v of DOCS.values())if(v.c===c)d.push({id:v.id,data:()=>clone(v.data)});return{docs:d,metadata:{fromCache:false}}}
function emit(c){for(const cb of subs[c]||[])try{cb(snap(c))}catch(e){console.error(e)}}
const fdb=Object.freeze({collection(c){return{
  doc(id){const k=c+K+id;return{
    async set(data){await docs();const rec={c,id,data:clone(data),dirty:1,lt:Date.now()};await tx('docs',s=>s.put(rec,k));DOCS.set(k,rec);badge();setTimeout(()=>emit(c))},
    async get(){await docs();const v=DOCS.get(k);return{id,exists:!!v,data:()=>v?clone(v.data):undefined}},
    async delete(){await docs();const v=DOCS.get(k);if(!v)return;const rec={c,id,data:null,del:1,dirty:1,lt:Date.now()};await tx('docs',s=>s.put(rec,k));DOCS.delete(k);badge();setTimeout(()=>emit(c))}}},
  onSnapshot(cb,err){(subs[c]=subs[c]||[]).push(cb);docs().then(()=>cb(snap(c))).catch(e=>err&&err(e));return()=>{subs[c]=subs[c].filter(x=>x!==cb)}}}}});
const fuser=Object.freeze({id:async()=>META.uid||'iphone',
  profiles:async ids=>Object.fromEntries((ids||[]).map(i=>[i,(META.names||{})[i]||{name:i===(META.uid||'iphone')?'ich (iPhone)':'unbekannt'}]))});
let READY=null;
window.claude=Object.freeze({use:n=>n==='db'?READY.then(ok=>ok?fdb:null):n==='user'?READY.then(ok=>ok?fuser:null):Promise.resolve(null)});
READY=(async()=>{try{await meta();await docs();return !!META.paket}catch(e){console.error(e);return false}})();

/* Service Worker: App-Dateien offline, Daten aus dem lokalen Speicher */
const swOK='serviceWorker' in navigator;
if(swOK)navigator.serviceWorker.register('sw.js').catch(e=>console.error(e));
try{navigator.storage&&navigator.storage.persist&&navigator.storage.persist()}catch(e){}

const $=id=>document.getElementById(id);
const fmt=t=>t?new Date(t).toLocaleString('de-DE',{dateStyle:'short',timeStyle:'short'}):'–';
function msg(t){if(typeof toast==='function')toast(t);else{const e=$('ofmsg');if(e)e.textContent=t}}
function dirty(){return DOCS?[...DOCS.values()].filter(v=>v.dirty).length+[...(DELS||[])].length:0}
let DELS=null;
function badge(){const n=DOCS?[...DOCS.values()].filter(v=>v.dirty).length:0,b=$('ofx');if(b)b.textContent='Änderungen fürs Büro exportieren ('+n+')';
  const s=$('ofst');if(s)s.textContent='Offline · Stand '+fmt(META.at)+(n?' · '+n+' offen':'')}

function loadZip(){return new Promise((res,rej)=>{if(window.JSZip)return res();const s=document.createElement('script');s.src='lib/jszip.min.js';s.onload=res;s.onerror=()=>rej(new Error('JSZip fehlt'));document.head.appendChild(s)})}
const MIME={json:'application/json',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp'};
const ts=(c,d)=>d?((c==='zone'?d.at:d.updated)||0):0;
async function importZip(file,out){
  out('Paket wird gelesen …');await loadZip();
  const z=await JSZip.loadAsync(file);const pk=z.file('paket.json'),st=z.file('status.json');
  if(!pk||!st)throw new Error('Kein Offline-Paket der Verteilungsnetz-App');
  const P=JSON.parse(await pk.async('string'));if(P.app!=='verteilungsnetz')throw new Error('Falsche App im Paket');
  const S=JSON.parse(await st.async('string'));
  const names=Object.keys(z.files).filter(n=>!z.files[n].dir&&n!=='paket.json'&&n!=='status.json');
  let i=0;const batch=[];
  for(const n of names){const ext=n.split('.').pop().toLowerCase();const b=await z.files[n].async('blob');batch.push([n,new Blob([b],{type:MIME[ext]||'application/octet-stream'})]);
    if(++i%5===0)out('Dateien: '+i+' / '+names.length)}
  await tx('files',s=>{s.clear();for(const [k,v] of batch)s.put(v,k)});
  await docs();const next=new Map();let kept=0;
  for(const c of ['kreise','bma','zone'])for(const [id,d] of Object.entries(S[c]||{}))next.set(c+K+id,{c,id,data:d,dirty:0});
  for(const [k,v] of DOCS)if(v.dirty){const sv=next.get(k);if(!sv||ts(v.c,v.data)>ts(v.c,sv.data)){next.set(k,v);kept++}}
  await tx('docs',s=>{s.clear();for(const [k,v] of next)s.put(v,k)});DOCS=next;
  await tx('meta',s=>{s.put(P.at,'at');s.put(1,'paket');s.put(S.uid||null,'uid');s.put(S.names||{},'names');s.put(Date.now(),'imported')});
  await meta();out(names.length+' Dateien übernommen'+(kept?' · '+kept+' eigene Änderungen behalten':''));return kept}

async function exportChanges(){await docs();const d=[...DOCS.values()].filter(v=>v.dirty&&!v.del);
  if(!d.length){msg('Keine offenen Änderungen');return}
  const now=new Date(),p=x=>String(x).padStart(2,'0');
  const body=JSON.stringify({app:'verteilungsnetz',v:1,at:Date.now(),base:META.at||0,docs:d.map(v=>({c:v.c,id:v.id,data:v.data}))});
  const name='Verteilungsnetz_Aenderungen_'+String(now.getFullYear()).slice(2)+p(now.getMonth()+1)+p(now.getDate())+'_'+p(now.getHours())+p(now.getMinutes())+'.json';
  const f=new File([body],name,{type:'application/json'});
  try{if(navigator.canShare&&navigator.canShare({files:[f]})){await navigator.share({files:[f],title:name});msg(d.length+' Änderungen übergeben. Im Büro: Online-App → ⋯ → „iPhone-Änderungen einlesen“');return}}
  catch(e){if(e&&e.name==='AbortError')return}
  const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},15000);msg(d.length+' Änderungen gespeichert')}

const CSS=`#ofov{position:fixed;inset:0;z-index:9999;background:#f4f6f9;display:flex;align-items:center;justify-content:center;padding:20px;font:16px/1.5 -apple-system,system-ui,sans-serif;color:#111}
#ofov .box{max-width:460px;width:100%;background:#fff;border-radius:14px;padding:22px;box-shadow:0 4px 24px rgba(0,0,0,.08)}
#ofov h2{margin:0 0 8px;font-size:22px}#ofov ol{padding-left:20px;margin:8px 0 16px}#ofov li{margin:4px 0}
#ofov label.btn{display:flex;align-items:center;justify-content:center;min-height:48px;border-radius:10px;background:#1f5faf;color:#fff;font-weight:600;cursor:pointer}
#ofov input{position:absolute;opacity:0;width:1px;height:1px}#ofmsg{margin-top:12px;color:#555;min-height:1.5em}
#ofst{font-size:12px;opacity:.8;white-space:nowrap}`;
function overlay(first){const o=document.createElement('div');o.id='ofov';o.innerHTML=`<div class="box"><h2>${first?'Daten einrichten':'Daten aktualisieren'}</h2>
<p>Die App arbeitet ohne Internet. Die Daten liegen nur auf diesem Gerät und kommen aus einem Offline-Paket der Online-App.</p>
<ol><li>Online-App „Verteilungsnetz Erfurt“ öffnen (claude.ai)</li><li>⋯ → „Offline-Paket fürs iPhone (ZIP)“ → in „Dateien“ sichern</li><li>Hier das Paket wählen</li></ol>
<label class="btn">Offline-Paket wählen …<input type="file" id="ofzip" accept=".zip,application/zip"></label>
${first?'':'<p style="text-align:center;margin:12px 0 0"><a href="#" id="ofcl">Abbrechen</a></p>'}<div id="ofmsg" aria-live="polite"></div></div>`;
  document.body.appendChild(o);const out=t=>{$('ofmsg').textContent=t};
  if($('ofcl'))$('ofcl').onclick=e=>{e.preventDefault();o.remove()};
  $('ofzip').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;
    try{await importZip(f,out);out('Fertig – App wird neu geladen …');await swReady();setTimeout(()=>location.reload(),600)}catch(err){out('Fehler: '+(err&&err.message||err))}}}
function swReady(){if(!swOK)return Promise.resolve();return Promise.race([navigator.serviceWorker.ready,new Promise(r=>setTimeout(r,4000))])}

document.addEventListener('DOMContentLoaded',async()=>{
  const st=document.createElement('style');st.textContent=CSS;document.head.appendChild(st);
  const ok=await READY;
  if(ok&&swOK&&!navigator.serviceWorker.controller){await swReady();if(navigator.serviceWorker.controller||!sessionStorage.getItem('ofrl')){sessionStorage.setItem('ofrl',1);location.reload();return}}
  if(!ok){overlay(true);return}
  const mp=$('mpan');if(mp){mp.insertAdjacentHTML('beforeend','<button id="ofx"></button><button id="ofi">Offline-Paket aktualisieren …</button>');
    $('ofx').onclick=()=>exportChanges();$('ofi').onclick=()=>overlay(false)}
  const kb=$('kall');if(kb)kb.hidden=true;
  const db=$('dbst');if(db){const s=document.createElement('span');s.id='ofst';db.after(s);db.hidden=true}
  badge()});
})();
