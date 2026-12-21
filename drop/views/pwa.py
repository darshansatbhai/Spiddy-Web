"""
Progressive Web App (PWA) views — manifest, service worker, favicon.
"""

import os

from django.conf import settings
from django.http import FileResponse, HttpResponse, JsonResponse


def favicon_view(request):
    """Serve favicon.ico with high compatibility for Googlebot and browsers"""
    ico_path = os.path.join(settings.BASE_DIR, 'drop', 'static', 'drop', 'images', 'favicon.ico')
    if os.path.exists(ico_path):
        return FileResponse(open(ico_path, 'rb'), content_type='image/x-icon')
    return HttpResponse(status=404)


def manifest_view(request):
    manifest_data = {
        "id": "/",
        "name": "SPIDDY Web Drop - Anonymous File Sharing & Spider-Verse Rooms",
        "short_name": "SpiddyWeb",
        "description": "Fast, temporary, encrypted anonymous file sharing & Spider-Verse chat rooms.",
        "start_url": "/",
        "scope": "/",
        "display": "standalone",
        "background_color": "#09090B",
        "theme_color": "#E11D2E",
        "orientation": "portrait-primary",
        "icons": [
            {
                "src": "/static/drop/images/android-chrome-192x192.png?v=2",
                "sizes": "192x192",
                "type": "image/png",
                "purpose": "any"
            },
            {
                "src": "/static/drop/images/android-chrome-512x512.png?v=2",
                "sizes": "512x512",
                "type": "image/png",
                "purpose": "any"
            },
            {
                "src": "/static/drop/images/android-chrome-512x512.png?v=2",
                "sizes": "512x512",
                "type": "image/png",
                "purpose": "maskable"
            }
        ]
    }
    return JsonResponse(manifest_data, content_type='application/manifest+json')


def service_worker_view(request):
    sw_code = """
const CACHE_NAME = 'spiddy-cache-v2';
const STATIC_ASSETS = [
  '/',
  '/upload/',
  '/receive/',
  '/static/drop/css/output.css',
  '/static/drop/js/crypto.js',
  '/static/drop/images/android-chrome-192x192.png',
  '/static/drop/images/android-chrome-512x512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_ASSETS).catch(() => {});
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      );
    })
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  // Never intercept cross-origin (R2/CDN), WebSockets, uploads, file downloads, or live room APIs
  if (url.origin !== self.location.origin) return;
  if (
    url.pathname.startsWith('/ws/') ||
    url.pathname.startsWith('/file/') ||
    url.pathname.startsWith('/upload/') ||
    url.pathname.startsWith('/room/')
  ) {
    return;
  }
  event.respondWith(
    fetch(event.request).catch(() => caches.match(event.request))
  );
});
"""
    return HttpResponse(sw_code, content_type='application/javascript')
