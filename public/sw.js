// Trainwreck service worker. The app shell is cached on install so it opens offline;
// records are cached the first time they play, so a crate you've heard works with no signal.
const SHELL = 'tw-shell-__BUILD__'
const MEDIA = 'tw-media-v1'

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(__ASSETS__)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('tw-shell-') && k !== SHELL).map(k => caches.delete(k)))).then(() => self.clients.claim()))
})

self.addEventListener('fetch', e => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== location.origin) return
  // records and sounds never change: cache first, keep forever
  if (/\/(tracks|sfx|fonts)\//.test(url.pathname) && !url.pathname.endsWith('crate.json')) {
    e.respondWith(caches.open(MEDIA).then(async c => {
      const hit = await c.match(req, { ignoreVary: true })
      if (hit) return hit
      const res = await fetch(req)
      if (res.ok && res.status === 200) c.put(req, res.clone())
      return res
    }))
    return
  }
  // the page and the crate list: network first so updates land, cache when offline
  if (req.mode === 'navigate' || url.pathname.endsWith('crate.json')) {
    e.respondWith(fetch(req).then(res => { const copy = res.clone(); caches.open(SHELL).then(c => c.put(req.mode === 'navigate' ? './' : req, copy)); return res })
      .catch(() => caches.match(req.mode === 'navigate' ? './' : req, { ignoreVary: true }).then(r => r || caches.match('./index.html'))))
    return
  }
  // hashed assets: cache first
  e.respondWith(caches.match(req, { ignoreVary: true }).then(hit => hit || fetch(req)))
})
