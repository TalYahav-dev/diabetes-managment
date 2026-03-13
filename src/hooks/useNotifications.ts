import { useEffect, useRef, useState } from "react";

import { useReminders, updateReminderLastFiredAt } from "./useReminders";
import {
  buildReminderNotification,
  getDueReminders,
  REMINDER_CHECK_INTERVAL_MS,
  REMINDER_PERIODIC_SYNC_MIN_INTERVAL_MS,
  REMINDER_PERIODIC_SYNC_TAG
} from "../services/reminders";

type NotificationPermissionState = NotificationPermission | "unsupported";
type BackgroundSyncState = "unknown" | "unsupported" | "blocked" | "registered";

interface UseNotificationsOptions {
  scheduler?: boolean;
}

interface PeriodicSyncRegistrationLike {
  getTags?: () => Promise<string[]>;
  register: (tag: string, options: { minInterval: number }) => Promise<void>;
}

interface ServiceWorkerRegistrationWithPeriodicSync extends ServiceWorkerRegistration {
  periodicSync?: PeriodicSyncRegistrationLike;
}

function getNotificationPermissionState(): NotificationPermissionState {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "unsupported";
  }

  return Notification.permission;
}

async function showReminderNotification(title: string, options: NotificationOptions) {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
    if ("Notification" in window) {
      new Notification(title, options);
    }
    return;
  }

  const registration = await navigator.serviceWorker.ready;
  await registration.showNotification(title, options);
}

export function useNotifications({ scheduler = false }: UseNotificationsOptions = {}) {
  const reminders = useReminders();
  const [permission, setPermission] = useState<NotificationPermissionState>(getNotificationPermissionState);
  const [backgroundSyncState, setBackgroundSyncState] = useState<BackgroundSyncState>("unknown");
  const isForegroundCheckRunningRef = useRef(false);

  useEffect(() => {
    function syncPermissionState() {
      setPermission(getNotificationPermissionState());
    }

    syncPermissionState();
    window.addEventListener("focus", syncPermissionState);
    document.addEventListener("visibilitychange", syncPermissionState);

    return () => {
      window.removeEventListener("focus", syncPermissionState);
      document.removeEventListener("visibilitychange", syncPermissionState);
    };
  }, []);

  useEffect(() => {
    let isCancelled = false;

    async function inspectAndRegisterPeriodicSync() {
      if (!("serviceWorker" in navigator)) {
        if (!isCancelled) {
          setBackgroundSyncState("unsupported");
        }
        return;
      }

      try {
        const registration = (await navigator.serviceWorker.ready) as ServiceWorkerRegistrationWithPeriodicSync;

        if (!registration.periodicSync) {
          if (!isCancelled) {
            setBackgroundSyncState("unsupported");
          }
          return;
        }

        if (permission !== "granted") {
          if (!isCancelled) {
            setBackgroundSyncState("unknown");
          }
          return;
        }

        if ("permissions" in navigator && "query" in navigator.permissions) {
          try {
            const permissionStatus = await navigator.permissions.query({
              // `periodic-background-sync` is still experimental and not present in TS DOM types.
              name: "periodic-background-sync" as PermissionName
            });

            if (permissionStatus.state === "denied") {
              if (!isCancelled) {
                setBackgroundSyncState("blocked");
              }
              return;
            }
          } catch {
            // Ignore browsers that do not expose this permission name.
          }
        }

        if (!scheduler) {
          if (!isCancelled) {
            setBackgroundSyncState("unknown");
          }
          return;
        }

        const tags = registration.periodicSync.getTags ? await registration.periodicSync.getTags() : [];
        if (!tags.includes(REMINDER_PERIODIC_SYNC_TAG)) {
          await registration.periodicSync.register(REMINDER_PERIODIC_SYNC_TAG, {
            minInterval: REMINDER_PERIODIC_SYNC_MIN_INTERVAL_MS
          });
        }

        if (!isCancelled) {
          setBackgroundSyncState("registered");
        }
      } catch {
        if (!isCancelled) {
          setBackgroundSyncState("blocked");
        }
      }
    }

    void inspectAndRegisterPeriodicSync();

    return () => {
      isCancelled = true;
    };
  }, [permission, scheduler]);

  useEffect(() => {
    if (!scheduler || permission !== "granted" || !reminders || reminders.length === 0) {
      return;
    }

    let isCancelled = false;
    const loadedReminders = reminders;

    async function checkDueReminders() {
      if (isForegroundCheckRunningRef.current || document.visibilityState !== "visible") {
        return;
      }

      isForegroundCheckRunningRef.current = true;

      try {
        const dueReminders = getDueReminders(loadedReminders, new Date());

        for (const dueReminder of dueReminders) {
          if (isCancelled) {
            return;
          }

          const { title, options } = buildReminderNotification(
            dueReminder.reminder,
            dueReminder.scheduledFor
          );
          await showReminderNotification(title, options);
          await updateReminderLastFiredAt(dueReminder.reminder.id, new Date());
        }
      } finally {
        isForegroundCheckRunningRef.current = false;
      }
    }

    void checkDueReminders();
    const intervalId = window.setInterval(() => {
      void checkDueReminders();
    }, REMINDER_CHECK_INTERVAL_MS);

    return () => {
      isCancelled = true;
      window.clearInterval(intervalId);
    };
  }, [permission, reminders, scheduler]);

  async function requestPermission() {
    if (permission === "unsupported" || !("Notification" in window)) {
      return "unsupported" as const;
    }

    const nextPermission = await Notification.requestPermission();
    setPermission(nextPermission);
    return nextPermission;
  }

  return {
    backgroundSyncState,
    isNotificationSupported: permission !== "unsupported",
    permission,
    requestPermission
  };
}
