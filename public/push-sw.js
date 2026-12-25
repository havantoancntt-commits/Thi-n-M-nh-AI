/* Thiên Mệnh AI — Service Worker Web Push & Notification Click Handler */
/* Loaded via Workbox importScripts so precaching & offline caching stay intact. */

function sanitizeTargetScreen(raw) {
  if (typeof raw !== 'string') return 'dashboard';
  var allowed = [
    'dashboard',
    'profile',
    'birth-input',
    'birth-chart',
    'synthesis',
    'tu-vi',
    'bat-tu',
    'kinh-dich',
    'numerology',
    'astrology',
    'psychology',
    'career-wealth',
    'relationships',
    'council',
    'timing-radar',
    'forecast',
    'ledger',
    'calibration',
    'report',
    'settings',
    'admin',
  ];
  return allowed.indexOf(raw) !== -1 ? raw : 'dashboard';
}

self.addEventListener('push', function (event) {
  var payload = {
    title: 'Thiên Mệnh AI',
    body: 'Bạn có cập nhật thông minh mới trong không gian của mình.',
    tag: 'thien-menh-smart',
    targetScreen: 'dashboard',
  };

  if (event.data) {
    try {
      var parsed = event.data.json();
      if (parsed && typeof parsed === 'object') {
        if (typeof parsed.title === 'string' && parsed.title.trim()) {
          payload.title = parsed.title.slice(0, 120);
        }
        if (typeof parsed.body === 'string' && parsed.body.trim()) {
          payload.body = parsed.body.slice(0, 320);
        }
        if (typeof parsed.tag === 'string' && parsed.tag.trim()) {
          payload.tag = parsed.tag.slice(0, 80);
        }
        if (typeof parsed.targetScreen === 'string') {
          payload.targetScreen = sanitizeTargetScreen(parsed.targetScreen);
        }
      }
    } catch (_err) {
      try {
        var text = event.data.text();
        if (text) payload.body = text.slice(0, 320);
      } catch (_e2) {
        // fallback text already set
      }
    }
  }

  var options = {
    body: payload.body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: payload.tag,
    renotify: false,
    vibrate: [80, 40, 80],
    data: {
      targetScreen: payload.targetScreen,
      url: '/?screen=' + encodeURIComponent(payload.targetScreen),
    },
  };

  event.waitUntil(self.registration.showNotification(payload.title, options));
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  var rawScreen = event.notification && event.notification.data && event.notification.data.targetScreen;
  var screen = sanitizeTargetScreen(rawScreen);
  var targetUrl = '/?screen=' + encodeURIComponent(screen);

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (clientList) {
      for (var i = 0; i < clientList.length; i++) {
        var client = clientList[i];
        if (client.url && client.url.indexOf(self.location.origin) === 0 && 'focus' in client) {
          client.postMessage({ type: 'TM_NAVIGATE_SCREEN', screen: screen });
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
