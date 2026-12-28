const CACHE_NAME = 'elite-pullup-coach-v11';
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/styles.css',
  './js/app.js',
  './js/store.js',
  './js/timer.js',
  './js/charts.js',
  './js/engine/curve.js',
  './js/engine/program.js',
  './js/engine/programTiers.js',
  './js/engine/autoregulation.js',
  './js/ui/onboardingView.js',
  './js/ui/calibrationView.js',
  './js/ui/todayView.js',
  './js/ui/programView.js',
  './js/ui/progressView.js',
  './js/ui/historyView.js',
  './js/ui/settingsView.js',
  './assets/icon.svg',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Network-first strategy: always picks up new deploys immediately when online,
// and falls back seamlessly to local cache when offline at the gym.
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response && response.status === 200 && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return response;
      })
      .catch(() => caches.match(event.request).then((cached) => cached || caches.match('./index.html')))
  );
});
