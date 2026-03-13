import { useLiveQuery } from "dexie-react-hooks";

import { db } from "../db";
import type { Reminder, ReminderDraft } from "../types";
import { defaultReminderLabel, normaliseReminderDays } from "../services/reminders";
import { createId } from "../utils/id";

function normaliseReminder(draft: ReminderDraft, existingReminder?: Reminder): Reminder {
  return {
    id: existingReminder?.id ?? createId(),
    type: draft.type,
    label: (draft.label.trim() || defaultReminderLabel(draft.type)).trim(),
    timeOfDay: draft.timeOfDay.trim(),
    daysOfWeek: normaliseReminderDays(draft.daysOfWeek),
    enabled: draft.enabled ?? existingReminder?.enabled ?? true,
    lastFiredAt: draft.lastFiredAt === undefined ? existingReminder?.lastFiredAt ?? null : draft.lastFiredAt
  };
}

export async function saveReminder(draft: ReminderDraft, reminderId?: string): Promise<Reminder> {
  const existingReminder = reminderId ? await db.reminders.get(reminderId) : undefined;
  const reminder = {
    ...normaliseReminder(draft, existingReminder),
    id: existingReminder?.id ?? reminderId ?? createId()
  };

  await db.reminders.put(reminder);
  return reminder;
}

export async function deleteReminder(reminderId: string) {
  await db.reminders.delete(reminderId);
}

export async function setReminderEnabled(reminderId: string, enabled: boolean) {
  await db.reminders.update(reminderId, { enabled });
}

export async function updateReminderLastFiredAt(reminderId: string, lastFiredAt: Date | null) {
  await db.reminders.update(reminderId, { lastFiredAt });
}

export function useReminders() {
  return useLiveQuery<Reminder[]>(async () => {
    const reminders = await db.reminders.toArray();

    return reminders.sort((left, right) => {
      if (left.timeOfDay !== right.timeOfDay) {
        return left.timeOfDay.localeCompare(right.timeOfDay);
      }

      return left.label.localeCompare(right.label);
    });
  }, []);
}
