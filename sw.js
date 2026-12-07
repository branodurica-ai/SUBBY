// SUBBY – jednoduchý service worker (umožní pridať appku na plochu; dáta idú vždy zo siete)
self.addEventListener('install',e=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{});
