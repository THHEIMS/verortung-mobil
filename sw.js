// Service Worker der Offline-App „Verortung“: App-Dateien offline vorhalten und Bilder aus dem lokalen Speicher ausliefern
const VERSION='6387e79473';
const CACHE='verortung-'+VERSION;
const FILES=["./", "index.html", "manifest.webmanifest", "icon-192.png", "icon-512.png", "apple-touch-icon.png", "lib/pdf.min.js", "lib/pdf.worker.min.js", "lib/jspdf.umd.min.js", "lib/jszip.min.js"];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(u=>new Request(u,{cache:'reload'})))).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('verortung-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
let dbP=null;
function db(){if(!dbP)dbP=new Promise((res,rej)=>{const r=indexedDB.open('verortung',1);
  r.onupgradeneeded=()=>{const d=r.result;if(!d.objectStoreNames.contains('docs'))d.createObjectStore('docs');if(!d.objectStoreNames.contains('blobs'))d.createObjectStore('blobs')};
  r.onsuccess=()=>{const d=r.result;d.onversionchange=()=>{d.close();dbP=null};res(d)};r.onerror=()=>{dbP=null;rej(r.error)}});return dbP}
function getBlob(id){return db().then(d=>new Promise((res,rej)=>{const g=d.transaction('blobs').objectStore('blobs').get(id);g.onsuccess=()=>res(g.result);g.onerror=()=>rej(g.error)}))}
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);if(u.origin!==self.location.origin)return;
  const i=u.pathname.indexOf('/_blob/');
  if(i>=0){const id=decodeURIComponent(u.pathname.slice(i+7));
    e.respondWith(getBlob(id).then(b=>b?new Response(b,{headers:{'Content-Type':b.type||'image/jpeg','Cache-Control':'no-store'}}):new Response('',{status:404})).catch(()=>new Response('',{status:500})));return}
  if(e.request.method!=='GET')return;
  // App-Dateien: sofort aus dem Cache, im Hintergrund aktualisieren
  e.respondWith(caches.open(CACHE).then(async c=>{
    const hit=await c.match(e.request,{ignoreSearch:true})||(e.request.mode==='navigate'?await c.match('index.html'):null);
    const net=fetch(e.request,{cache:'no-cache'}).then(r=>{if(r.ok&&r.type==='basic')c.put(e.request,r.clone());return r}).catch(()=>null);
    if(hit){e.waitUntil(net);return hit}
    return (await net)||new Response('Offline',{status:503})}));
});
