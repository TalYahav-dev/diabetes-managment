/// <reference lib="WebWorker" />

import { clientsClaim } from "workbox-core";
import { ExpirationPlugin } from "workbox-expiration";
import { cleanupOutdatedCaches, precacheAndRoute } from "workbox-precaching";
import { registerRoute } from "workbox-routing";
import { NetworkFirst, NetworkOnly, StaleWhileRevalidate } from "workbox-strategies";

import { db } from "./db";
import {
  buildReminderNotification,
  getDueReminders,
  REMINDER_PERIODIC_SYNC_TAG
} from "./services/reminders";

declare const self: ServiceWorkerGlobalScope;

interface PeriodicSyncEventLike extends ExtendableEvent {
  tag: string;
}

interface NotificationData {
  reminderId?: string;
  url?: string;
}

cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);
self.skipWaiting();
clientsClaim();

registerRoute(
  ({ url }) => url.origin === self.location.origin && url.pathname.startsWith("/api/nightscout/"),
  new NetworkFirst({
    cacheName: "nightscout-api",
    networkTimeoutSeconds: 10,
    plugins: [
      new ExpirationPlugin({
        maxAgeSeconds: 5 * 60,
        maxEntries: 50
      })
    ]
  })
);

registerRoute(
  ({ url }) => url.origin === self.location.origin && url.pathname.startsWith("/api/foods/"),
  new StaleWhileRevalidate({
    cacheName: "food-api",
    plugins: [
      new ExpirationPlugin({
        maxAgeSeconds: 24 * 60 * 60,
        maxEntries: 80
      })
    ]
  })
);

registerRoute(
  ({ url }) => url.origin === self.location.origin && url.pathname === "/api/openai/estimate",
  new NetworkOnly(),
  "POST"
);

async function fireDueReminderNotifications() {
  const reminders = await db.reminders.toArray();
  const dueReminders = getDueReminders(reminders, new Date());

  for (const dueReminder of dueReminders) {
    const { title, options } = buildReminderNotification(dueReminder.reminder, dueReminder.scheduledFor);

    try {
      await self.registration.showNotification(title, options);
      await db.reminders.update(dueReminder.reminder.id, { lastFiredAt: new Date() });
    } catch {
      // Ignore notification delivery failures to avoid breaking the periodic sync event.
    }
  }
}

self.addEventListener("periodicsync", (event) => {
  const periodicEvent = event as PeriodicSyncEventLike;

  if (periodicEvent.tag === REMINDER_PERIODIC_SYNC_TAG) {
    periodicEvent.waitUntil(fireDueReminderNotifications());
  }
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  const data = (event.notification.data ?? {}) as NotificationData;
  const targetUrl = new URL(data.url ?? "/", self.location.origin).toString();

  event.waitUntil(
    self.clients.matchAll({ includeUncontrolled: true, type: "window" }).then((clients) => {
      const matchingClient = clients.find((client) => "focus" in client && client.url === targetUrl);

      if (matchingClient && "focus" in matchingClient) {
        return matchingClient.focus();
      }

      return self.clients.openWindow(targetUrl);
    })
  );
});

export {};
