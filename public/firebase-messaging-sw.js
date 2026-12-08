/* Firebase Cloud Messaging & PWA Background Push Service Worker */
importScripts("https://www.gstatic.com/firebasejs/11.1.0/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/11.1.0/firebase-messaging-compat.js");

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

const urlParams = new URL(location.href).searchParams;
const apiKey = urlParams.get("apiKey");
const projectId = urlParams.get("projectId");
const messagingSenderId = urlParams.get("messagingSenderId");
const appId = urlParams.get("appId");

if (apiKey && projectId && messagingSenderId && appId) {
  firebase.initializeApp({
    apiKey,
    projectId,
    messagingSenderId,
    appId,
  });

  const messaging = firebase.messaging();

  messaging.onBackgroundMessage((payload) => {
    // Nếu payload đã có notification thì trình duyệt/FCM tự hiển thị 1 lần, không gọi showNotification() nữa để tránh trùng lặp
    if (payload.notification) {
      return;
    }

    const title = payload.data?.title || "Thông báo mới từ iSimple";
    const options = {
      body: payload.data?.body || "",
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      tag: payload.data?.tag || "isimple-push",
      renotify: false,
      data: payload.data || {},
    };
    return self.registration.showNotification(title, options);
  });
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ("focus" in client) return client.focus();
      }
      if (clients.openWindow) return clients.openWindow("/");
    })
  );
});
