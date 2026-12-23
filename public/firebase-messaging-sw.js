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

  messaging.onBackgroundMessage(async (payload) => {
    if (payload.notification) {
      return;
    }

    let theme = "default";
    try {
      const res = await fetch("/api/theme", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        if (data && (data.theme === "christmas" || data.theme === "tet")) {
          theme = data.theme;
        }
      }
    } catch {
      // Fallback về icon mặc định nếu lỗi mạng
    }

    const themeIcon = `/icons/${theme}-192.png`;
    const title = payload.data?.title || "Thông báo mới từ iSimple";
    const options = {
      body: payload.data?.body || "",
      icon: themeIcon,
      badge: themeIcon,
      tag: payload.data?.tag || "isimple-push",
      renotify: false,
      data: payload.data || {},
    };
    return self.registration.showNotification(title, options);
  });
}

self.addEventListener("notificationclick", (event) => {
  const notif = event.notification;
  const rawData = notif.data || {};
  const msgData = rawData.FCM_MSG?.data || rawData;
  const title = notif.title || msgData.title || "Thông báo mới";
  const body = notif.body || msgData.body || "";
  const notifType = msgData.notifType || "notification";
  const refId = msgData.refId || "";
  const eventDate = msgData.eventDate || "";
  const senderName = msgData.senderName || "";
  const priority = msgData.priority || "normal";
  notif.close();

  const targetParams = new URLSearchParams({
    notifTitle: title,
    notifBody: body,
    notifType,
  });
  if (refId) targetParams.set("refId", refId);
  if (eventDate) targetParams.set("eventDate", eventDate);
  if (senderName) targetParams.set("notifSender", senderName);
  if (priority) targetParams.set("notifPriority", priority);
  const targetUrl = `/?${targetParams.toString()}`;

  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ("focus" in client) {
          client.postMessage({
            type: "OPEN_NOTIFICATION",
            title,
            body,
            notifType,
            refId,
            eventDate,
            senderName,
            priority,
            createdAt: Date.now(),
          });
          return client.focus();
        }
      }
      if (clients.openWindow) return clients.openWindow(targetUrl);
    })
  );
});
