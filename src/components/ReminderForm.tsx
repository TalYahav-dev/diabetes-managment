import { type FormEvent, useEffect, useState } from "react";

import {
  createDefaultReminderTime,
  defaultReminderLabel,
  normaliseReminderDays,
  WEEKDAY_LABELS
} from "../services/reminders";
import type { Reminder, ReminderDraft } from "../types";

interface ReminderFormProps {
  initialReminder?: Reminder | null;
  onCancel: () => void;
  onSave: (draft: ReminderDraft) => Promise<void> | void;
}

interface ReminderFormState {
  daysOfWeek: number[];
  enabled: boolean;
  label: string;
  timeOfDay: string;
  type: Reminder["type"];
}

function createInitialState(reminder?: Reminder | null): ReminderFormState {
  if (reminder) {
    return {
      daysOfWeek: reminder.daysOfWeek,
      enabled: reminder.enabled,
      label: reminder.label,
      timeOfDay: reminder.timeOfDay,
      type: reminder.type
    };
  }

  return {
    daysOfWeek: [1, 2, 3, 4, 5, 6, 0],
    enabled: true,
    label: defaultReminderLabel("water"),
    timeOfDay: createDefaultReminderTime(),
    type: "water"
  };
}

export default function ReminderForm({ initialReminder = null, onCancel, onSave }: ReminderFormProps) {
  const [form, setForm] = useState<ReminderFormState>(() => createInitialState(initialReminder));
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setForm(createInitialState(initialReminder));
    setError(null);
  }, [initialReminder]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!form.timeOfDay.match(/^\d{2}:\d{2}$/)) {
      setError("Choose a valid reminder time.");
      return;
    }

    if (normaliseReminderDays(form.daysOfWeek).length === 0) {
      setError("Pick at least one day.");
      return;
    }

    setIsSaving(true);
    setError(null);

    try {
      await onSave({
        daysOfWeek: normaliseReminderDays(form.daysOfWeek),
        enabled: form.enabled,
        label: form.label,
        timeOfDay: form.timeOfDay,
        type: form.type
      });
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Unable to save reminder.");
    } finally {
      setIsSaving(false);
    }
  }

  function toggleDay(day: number) {
    setForm((current) => {
      const nextDays = current.daysOfWeek.includes(day)
        ? current.daysOfWeek.filter((candidate) => candidate !== day)
        : [...current.daysOfWeek, day];

      return {
        ...current,
        daysOfWeek: nextDays
      };
    });
  }

  return (
    <form className="space-y-5" onSubmit={handleSubmit}>
      <div className="grid gap-5 md:grid-cols-2">
        <label className="block">
          <span className="mb-2 block text-sm font-bold text-[#6b5f83]">Type</span>
          <select
            className="w-full rounded-2xl border-0 bg-[#ede8f5] px-4 py-3 text-[#3d3252] outline-none transition focus:bg-[#f5f0fa] clay-inset"
            onChange={(event) => {
              const nextType = event.target.value as Reminder["type"];
              setForm((current) => ({
                ...current,
                label: current.label === defaultReminderLabel(current.type) ? defaultReminderLabel(nextType) : current.label,
                type: nextType
              }));
            }}
            value={form.type}
          >
            <option value="water">water</option>
            <option value="meal">meal</option>
            <option value="custom">custom</option>
          </select>
        </label>

        <label className="block">
          <span className="mb-2 block text-sm font-bold text-[#6b5f83]">Time</span>
          <input
            className="w-full rounded-2xl border-0 bg-[#ede8f5] px-4 py-3 text-[#3d3252] outline-none transition focus:bg-[#f5f0fa] clay-inset"
            onChange={(event) => setForm((current) => ({ ...current, timeOfDay: event.target.value }))}
            required
            type="time"
            value={form.timeOfDay}
          />
        </label>
      </div>

      <label className="block">
        <span className="mb-2 block text-sm font-bold text-[#6b5f83]">Label</span>
        <input
          className="w-full rounded-2xl border-0 bg-[#ede8f5] px-4 py-3 text-[#3d3252] outline-none transition focus:bg-[#f5f0fa] clay-inset"
          onChange={(event) => setForm((current) => ({ ...current, label: event.target.value }))}
          placeholder={defaultReminderLabel(form.type)}
          type="text"
          value={form.label}
        />
      </label>

      <div>
        <span className="mb-2 block text-sm font-bold text-[#6b5f83]">Days</span>
        <div className="flex flex-wrap gap-2">
          {WEEKDAY_LABELS.map((label, day) => {
            const isActive = form.daysOfWeek.includes(day);

            return (
              <button
                key={label}
                className={`rounded-full px-3 py-2 text-sm font-bold transition ${
                  isActive
                    ? "bg-[#8b5cf6] text-white shadow-[inset_2px_2px_4px_rgba(100,50,200,0.3),inset_-2px_-2px_4px_rgba(180,160,255,0.4)]"
                    : "bg-[#ede8f5] text-[#6b5f83] clay-btn hover:bg-[#f5f0fa]"
                }`}
                onClick={() => toggleDay(day)}
                type="button"
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      <label className="flex items-center gap-3 rounded-[1.5rem] bg-[#ede8f5] px-4 py-4 text-sm font-medium text-[#6b5f83] clay-inset">
        <input
          checked={form.enabled}
          className="h-4 w-4 accent-[#8b5cf6]"
          onChange={(event) => setForm((current) => ({ ...current, enabled: event.target.checked }))}
          type="checkbox"
        />
        Reminder is enabled immediately after saving.
      </label>

      {error ? (
        <div className="rounded-2xl bg-[#ffe4e6] px-4 py-3 text-sm font-medium text-[#be123c] clay-inset">{error}</div>
      ) : null}

      <div className="flex flex-col gap-3 sm:flex-row">
        <button
          className="inline-flex items-center justify-center rounded-full bg-[#8b5cf6] px-5 py-3 text-sm font-bold text-white clay-btn hover:bg-[#7c3aed] disabled:cursor-not-allowed"
          disabled={isSaving}
          type="submit"
        >
          {isSaving ? "Saving..." : initialReminder ? "Save reminder" : "Add reminder"}
        </button>
        <button
          className="inline-flex items-center justify-center rounded-full bg-[#ede8f5] px-5 py-3 text-sm font-bold text-[#6b5f83] clay-btn hover:bg-[#f5f0fa]"
          onClick={onCancel}
          type="button"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
