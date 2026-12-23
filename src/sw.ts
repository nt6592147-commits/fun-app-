/// <reference lib="webworker" />
import { clientsClaim } from 'workbox-core';
import {
  cleanupOutdatedCaches,
  createHandlerBoundToURL,
  matchPrecache,
  precacheAndRoute,
  type PrecacheEntry,
} from 'workbox-precaching';
import { NavigationRoute, registerRoute, setCatchHandler } from 'workbox-routing';
import { CacheFirst, NetworkOnly, StaleWhileRevalidate } from 'workbox-strategies';
import { ExpirationPlugin } from 'workbox-expiration';
import { CacheableResponsePlugin } from 'workbox-cacheable-response';
import { resolveSafeDestination } from './utils/pushHelpers';
import { shouldBypassServiceWorkerCache } from './utils/pwa';

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: (PrecacheEntry | string)[];
};

// Clean up outdated precaches from previous deployments and take control once activated
clientsClaim();
cleanupOutdatedCaches();

// Precache app shell, static assets, icons, and offline.html fallback
const manifestEntries = self.__WB_MANIFEST || [];
precacheAndRoute(manifestEntries);

// Allow the app's update prompt to activate a waiting service worker cleanly
self.addEventListener('message', (event: ExtendableMessageEvent) => {
  const data = event.data as { type?: unknown } | null;
  if (data && typeof data === 'object' && data.type === 'SKIP_WAITING') {
    void self.skipWaiting();
  }
});

// STRICT SECURITY RULE: Never cache API routes, Supabase calls, auth/tokens, or mutations
registerRoute(
  ({ url, request }) =>
    shouldBypassServiceWorkerCache(url.href, request.method, self.location.origin),
  new NetworkOnly()
);

// SPA navigation fallback: serve precached app shell when available, bypassing /api/* and /offline.html
if (manifestEntries.some((entry) => (typeof entry === 'string' ? entry : entry.url) === 'index.html')) {
  const navigationHandler = createHandlerBoundToURL('/index.html');
  registerRoute(
    new NavigationRoute(navigationHandler, {
      denylist: [/^\/api\//, /^\/offline\.html$/],
    })
  );
} else {
  // Dev mode fallback: try network first and show offline.html when unreachable
  registerRoute(
    ({ request, url }) =>
      request.mode === 'navigate' &&
      !shouldBypassServiceWorkerCache(url.href, request.method, self.location.origin),
    async ({ request }) => {
      try {
        return await fetch(request);
      } catch {
        const offline = (await matchPrecache('/offline.html')) || (await caches.match('/offline.html'));
        if (offline) return offline;
        return new Response(
          '<!doctype html><html><body style="background:#07060B;color:#fff;font-family:sans-serif;text-align:center;padding:48px"><h1>You are offline</h1><p>Check your connection and try again.</p></body></html>',
          { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
        );
      }
    }
  );
}

// Same-origin static image caching (excludes private uploads & Supabase storage)
registerRoute(
  ({ url, request }) =>
    request.method === 'GET' &&
    request.destination === 'image' &&
    url.origin === self.location.origin &&
    !shouldBypassServiceWorkerCache(url.href, request.method, self.location.origin),
  new StaleWhileRevalidate({
    cacheName: 'hushdrop-static-images',
    plugins: [
      new ExpirationPlugin({ maxEntries: 64, maxAgeSeconds: 60 * 60 * 24 * 30 }),
      new CacheableResponsePlugin({ statuses: [0, 200] }),
    ],
  })
);

// Google Fonts caching
registerRoute(
  /^https:\/\/fonts\.googleapis\.com\/.*/i,
  new CacheFirst({
    cacheName: 'google-fonts-cache',
    plugins: [
      new ExpirationPlugin({ maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 }),
      new CacheableResponsePlugin({ statuses: [0, 200] }),
    ],
  })
);

registerRoute(
  /^https:\/\/fonts\.gstatic\.com\/.*/i,
  new CacheFirst({
    cacheName: 'gstatic-fonts-cache',
    plugins: [
      new ExpirationPlugin({ maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 }),
      new CacheableResponsePlugin({ statuses: [0, 200] }),
    ],
  })
);

// Offline document fallback for any uncached navigation failure
setCatchHandler(async ({ request }) => {
  if (request.destination === 'document') {
    const offline =
      (await matchPrecache('/offline.html')) || (await caches.match('/offline.html'));
    if (offline) return offline;
  }
  return Response.error();
});

interface IncomingPushPayload {
  title?: unknown;
  body?: unknown;
  url?: unknown;
  tag?: unknown;
}

// -----------------------------------------------------------------------------
// Web Push Notification Event Handling
// -----------------------------------------------------------------------------
self.addEventListener('push', (event: PushEvent) => {
  let payload: IncomingPushPayload = {};
  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object') {
        payload = parsed as IncomingPushPayload;
      }
    } catch {
      try {
        const text = event.data.text().trim();
        if (text) {
          payload = { title: 'Whisper', body: text.slice(0, 140) };
        }
      } catch {
        payload = {};
      }
    }
  }

  const title =
    typeof payload.title === 'string' && payload.title.trim()
      ? payload.title.trim().slice(0, 80)
      : 'Whisper';
  const body =
    typeof payload.body === 'string' && payload.body.trim()
      ? payload.body.trim().slice(0, 180)
      : 'You have new activity on Whisper.';
  const destination = resolveSafeDestination(payload.url, '/inbox');
  const tag =
    typeof payload.tag === 'string' && payload.tag.trim()
      ? payload.tag.trim().slice(0, 64)
      : 'hushdrop-activity';

  const notificationOptions = {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag,
    renotify: false,
    vibrate: [120, 60, 120],
    data: { url: destination },
  } as NotificationOptions;

  event.waitUntil(
    self.registration.showNotification(title, notificationOptions)
  );
});

self.addEventListener('notificationclick', (event: NotificationEvent) => {
  event.notification.close();
  const rawUrl = (event.notification.data as { url?: unknown } | undefined)?.url;
  const safePath = resolveSafeDestination(rawUrl, '/inbox');
  const targetUrl = new URL(safePath, self.location.origin).href;

  event.waitUntil(
    (async () => {
      const windowClients = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });

      for (const client of windowClients) {
        if (client.url.startsWith(self.location.origin)) {
          await client.focus();
          if (client.url.endsWith('/offline.html') && 'navigate' in client) {
            try {
              await client.navigate(targetUrl);
              return;
            } catch {
              // Fall through to postMessage
            }
          }
          client.postMessage({ type: 'PUSHDROP_NAVIGATE', url: safePath });
          return;
        }
      }

      if (self.clients.openWindow) {
        await self.clients.openWindow(targetUrl);
      }
    })()
  );
});

self.addEventListener('pushsubscriptionchange', (event: Event) => {
  const pushEvent = event as ExtendableEvent & {
    oldSubscription?: PushSubscription;
    newSubscription?: PushSubscription;
  };
  pushEvent.waitUntil(
    (async () => {
      const clients = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });
      for (const client of clients) {
        client.postMessage({
          type: 'PUSHDROP_SUBSCRIPTION_CHANGE',
          oldEndpoint: pushEvent.oldSubscription?.endpoint || null,
          newSubscription: pushEvent.newSubscription ? pushEvent.newSubscription.toJSON() : null,
        });
      }
    })()
  );
});
