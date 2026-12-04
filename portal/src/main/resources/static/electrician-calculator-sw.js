'use strict';
// Scope only this generic calculator page. Never cache API, login or user responses.
const CACHE='ewb-electrician-calculator-v1',PAGE='/electrician-calculator.html';
async function validResponse(response){return response.ok&&!response.redirected&&new URL(response.url).pathname===PAGE&&(response.headers.get('content-type')||'').includes('text/html')}
self.addEventListener('install',event=>event.waitUntil((async()=>{const response=await fetch(PAGE,{cache:'reload',credentials:'same-origin'});if(!await validResponse(response))throw Error('Calculator not available');const cache=await caches.open(CACHE);await cache.put(PAGE,response);await self.skipWaiting()})()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{const url=new URL(event.request.url);if(event.request.method!=='GET'||url.origin!==self.location.origin||url.pathname!==PAGE||url.search)return;event.respondWith((async()=>{try{const response=await fetch(event.request);if(await validResponse(response)){const cache=await caches.open(CACHE);await cache.put(PAGE,response.clone())}return response}catch(e){const cache=await caches.open(CACHE);return await cache.match(PAGE)||Response.error()}})())});
