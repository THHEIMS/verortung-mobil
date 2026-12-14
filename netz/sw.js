// Service Worker „Verteilungsnetz offline“: App-Dateien im Cache, Projektdaten aus dem lokalen Speicher (IndexedDB)
const VERSION='31efbd5d26';
const CACHE='vnetz-'+VERSION;
const FILES=['./','index.html','offline.js','manifest.webmanifest','icon-192.png','icon-512.png','apple-touch-icon.png','lib/jszip.min.js'];
const DATA=/^(data|bma|gewerke|kaiser)\.json$|^plan\/|^bma-plan\//;
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(u=>new Request(u,{cache:'reload'})))).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('vnetz-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
let dbP=null;
function db(){if(!dbP)dbP=new Promise((res,rej)=>{const r=indexedDB.open('verteilungsnetz-offline',1);
  r.onupgradeneeded=()=>{const d=r.result;for(const s of ['files','docs','meta'])if(!d.objectStoreNames.contains(s))d.createObjectStore(s)};
  r.onsuccess=()=>{const d=r.result;d.onversionchange=()=>{d.close();dbP=null};res(d)};r.onerror=()=>{dbP=null;rej(r.error)}});return dbP}
function getFile(k){return db().then(d=>new Promise((res,rej)=>{const g=d.transaction('files').objectStore('files').get(k);g.onsuccess=()=>res(g.result);g.onerror=()=>rej(g.error)}))}
const SCOPE=new URL(self.registration.scope).pathname;
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);if(u.origin!==self.location.origin||e.request.method!=='GET')return;
  if(!u.pathname.startsWith(SCOPE))return;
  const rel=decodeURIComponent(u.pathname.slice(SCOPE.length));
  if(DATA.test(rel)){e.respondWith(getFile(rel).then(b=>b?new Response(b,{headers:{'Content-Type':b.type||'application/octet-stream','Cache-Control':'no-store'}}):new Response('nicht im Offline-Paket',{status:404})).catch(()=>new Response('',{status:500})));return}
  e.respondWith(caches.open(CACHE).then(async c=>{
    const hit=await c.match(e.request,{ignoreSearch:true})||(e.request.mode==='navigate'?await c.match('index.html'):null);
    const net=fetch(e.request,{cache:'no-cache'}).then(r=>{if(r.ok&&r.type==='basic')c.put(e.request,r.clone());return r}).catch(()=>null);
    if(hit){e.waitUntil(net);return hit}
    return (await net)||new Response('Offline',{status:503})}));
});
