import type { Reminder } from "../types";

export const REMINDER_PERIODIC_SYNC_TAG = "diabetes-meal-tracker-reminders";
export const REMINDER_CHECK_INTERVAL_MS = 30_000;
export const REMINDER_PERIODIC_SYNC_MIN_INTERVAL_MS = 15 * 60_000;

export const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

export interface DueReminder {
  reminder: Reminder;
  scheduledFor: Date;
}

function uniqueSortedDays(daysOfWeek: number[]) {
  return Array.from(new Set(daysOfWeek))
    .filter((day) => Number.isInteger(day) && day >= 0 && day <= 6)
    .sort((left, right) => left - right);
}

export function normaliseReminderDays(daysOfWeek: number[]) {
  const safeDays = uniqueSortedDays(daysOfWeek);

  return safeDays.length > 0 ? safeDays : [new Date().getDay()];
}

export function parseReminderTime(timeOfDay: string) {
  const match = timeOfDay.trim().match(/^(\d{2}):(\d{2})$/);
  if (!match) {
    return null;
  }

  const hours = Number(match[1]);
  const minutes = Number(match[2]);

  if (!Number.isInteger(hours) || !Number.isInteger(minutes) || hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
    return null;
  }

  return { hours, minutes };
}

export function defaultReminderLabel(type: Reminder["type"]) {
  switch (type) {
    case "meal":
      return "Time to eat";
    case "water":
      return "Time to drink water";
    case "custom":
    default:
      return "Reminder";
  }
}

export function formatReminderDays(daysOfWeek: number[]) {
  const safeDays = normaliseReminderDays(daysOfWeek);

  if (safeDays.length === 7) {
    return "Every day";
  }

  if (safeDays.length === 5 && safeDays.every((day, index) => day === index + 1)) {
    return "Weekdays";
  }

  if (safeDays.length === 2 && safeDays[0] === 0 && safeDays[1] === 6) {
    return "Weekends";
  }

  return safeDays.map((day) => WEEKDAY_LABELS[day]).join(", ");
}

export function getReminderScheduledFor(reminder: Reminder, referenceDate = new Date()) {
  if (!reminder.enabled) {
    return null;
  }

  const parsedTime = parseReminderTime(reminder.timeOfDay);
  if (!parsedTime) {
    return null;
  }

  const allowedDays = normaliseReminderDays(reminder.daysOfWeek);
  if (!allowedDays.includes(referenceDate.getDay())) {
    return null;
  }

  const scheduledFor = new Date(referenceDate);
  scheduledFor.setHours(parsedTime.hours, parsedTime.minutes, 0, 0);

  return scheduledFor;
}

export function getDueReminders(reminders: Reminder[], referenceDate = new Date()): DueReminder[] {
  return reminders
    .filter((reminder) => reminder.enabled)
    .map((reminder) => {
      const scheduledFor = getReminderScheduledFor(reminder, referenceDate);

      if (!scheduledFor || scheduledFor.getTime() > referenceDate.getTime()) {
        return null;
      }

      if (reminder.lastFiredAt && reminder.lastFiredAt.getTime() >= scheduledFor.getTime()) {
        return null;
      }

      return {
        reminder,
        scheduledFor
      } satisfies DueReminder;
    })
    .filter((item): item is DueReminder => item !== null);
}

export function buildReminderNotification(reminder: Reminder, scheduledFor: Date) {
  const tag = `reminder:${reminder.id}:${scheduledFor.toISOString()}`;
  const body =
    reminder.type === "water"
      ? "Hydrate and log the next drink if needed."
      : reminder.type === "meal"
        ? "Open the app to log the meal and carbs."
        : "Open the app to review this reminder.";

  return {
    title: reminder.label,
    options: {
      body,
      data: {
        reminderId: reminder.id,
        url: "/settings"
      },
      tag
    }
  };
}

export function createDefaultReminderTime(referenceDate = new Date()) {
  return `${String(referenceDate.getHours()).padStart(2, "0")}:${String(referenceDate.getMinutes()).padStart(2, "0")}`;
}
