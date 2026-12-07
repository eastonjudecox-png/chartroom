import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';

const rootDir = fileURLToPath(new URL('.', import.meta.url));

const base = process.env.GITHUB_PAGES === 'true' ? '/chartroom/' : '/';

function serviceWorker(): Plugin {
  return {
    name: 'chartroom-sw',
    apply: 'build',
    generateBundle(_options, bundle) {
      const assets = Object.keys(bundle)
        .filter((file) => !file.endsWith('.map'))
        .map((file) => `${base}${file}`);
      const shell = ['', 'index.html', 'auth-action.html', 'manifest.webmanifest', 'favicon.svg', 'icons/icon-32.png', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', 'brand/icon.svg', 'brand/logo.svg'].map(
        (file) => `${base}${file}`,
      );
      const precache = [...new Set([...shell, ...assets])];
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: `const CACHE='chartroom-shell-v1';
const BASE=${JSON.stringify(base)};
const PRECACHE=${JSON.stringify(precache)};
self.addEventListener('install',(event)=>{event.waitUntil(caches.open(CACHE).then((cache)=>cache.addAll(PRECACHE)).then(()=>self.skipWaiting()));});
self.addEventListener('activate',(event)=>{event.waitUntil(caches.keys().then((keys)=>Promise.all(keys.filter((key)=>key!==CACHE).map((key)=>caches.delete(key)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',(event)=>{
  const url=new URL(event.request.url);
  if(url.origin!==self.location.origin||event.request.method!=='GET')return;
  event.respondWith((async()=>{
    if(event.request.mode==='navigate'){
      try{
        const fresh=await fetch(event.request);
        const cache=await caches.open(CACHE);
        await cache.put(BASE+'index.html',fresh.clone());
        return fresh;
      }catch{
        return (await caches.match(event.request))||(await caches.match(BASE+'index.html'))||Response.error();
      }
    }
    const cached=await caches.match(event.request);
    if(cached)return cached;
    const response=await fetch(event.request);
    if(response.ok){
      const cache=await caches.open(CACHE);
      await cache.put(event.request,response.clone());
    }
    return response;
  })());
});
`,
      });
    },
  };
}

export default defineConfig({
  base,
  plugins: [serviceWorker()],
  build: {
    sourcemap: false,
    target: 'es2022',
    rollupOptions: {
      input: {
        main: resolve(rootDir, 'index.html'),
        authAction: resolve(rootDir, 'auth-action.html'),
      },
    },
  },
});
