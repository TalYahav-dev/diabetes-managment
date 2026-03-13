const dateTimeFormatter = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short"
});

const dayFormatter = new Intl.DateTimeFormat(undefined, {
  weekday: "short",
  month: "short",
  day: "numeric"
});

const timeFormatter = new Intl.DateTimeFormat(undefined, {
  timeStyle: "short"
});

export function startOfDay(date: Date): Date {
  const nextDate = new Date(date);
  nextDate.setHours(0, 0, 0, 0);
  return nextDate;
}

export function endOfDay(date: Date): Date {
  const nextDate = new Date(date);
  nextDate.setHours(23, 59, 59, 999);
  return nextDate;
}

export function formatDateTimeInput(date: Date): string {
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return localDate.toISOString().slice(0, 16);
}

export function parseDateTimeInput(value: string): Date {
  return new Date(value);
}

export function formatMealTimestamp(date: Date): string {
  return dateTimeFormatter.format(date);
}

export function formatDayLabel(date: Date): string {
  const today = startOfDay(new Date()).getTime();
  const candidate = startOfDay(date).getTime();

  if (candidate === today) {
    return "Today";
  }

  if (candidate === today - 86_400_000) {
    return "Yesterday";
  }

  return dayFormatter.format(date);
}

export function formatTimeLabel(date: Date): string {
  return timeFormatter.format(date);
}

export function formatTimeSince(date: Date, referenceDate = new Date()): string {
  const diffMs = Math.max(0, referenceDate.getTime() - date.getTime());
  const diffMinutes = Math.round(diffMs / 60_000);

  if (diffMinutes <= 0) {
    return "just now";
  }

  if (diffMinutes < 60) {
    return `${diffMinutes} min ago`;
  }

  const hours = Math.floor(diffMinutes / 60);
  const minutes = diffMinutes % 60;

  if (minutes === 0) {
    return `${hours}h ago`;
  }

  return `${hours}h ${minutes}m ago`;
}

export function subtractHours(date: Date, hours: number): Date {
  return new Date(date.getTime() - hours * 3_600_000);
}
