import { type ChangeEvent, type FormEvent, useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";

import ReminderForm from "../components/ReminderForm";
import { db } from "../db";
import { deleteReminder, saveReminder, setReminderEnabled, useReminders } from "../hooks/useReminders";
import { useNotifications } from "../hooks/useNotifications";
import { clearLegacyClientSecrets, saveSettings, useSettingsSnapshot } from "../hooks/useSettings";
import { clearCachedServerConfig, useServerConfig } from "../hooks/useServerConfig";
import {
  buildExportPayload,
  getExportFileName,
  importDataSnapshot,
  parseImportPayload,
  type ParsedImportPreview
} from "../services/exportImport";
import { formatReminderDays } from "../services/reminders";
import { testNightscoutConnection } from "../services/nightscout";
import type { AppSettingValueMap, Reminder } from "../types";
import { DEFAULT_SETTINGS } from "../types";
import { formatMealTimestamp } from "../utils/date";

interface StatusMessage {
  message: string;
  tone: "error" | "success";
}

interface PendingImportState extends ParsedImportPreview {
  fileName: string;
}

function statusMessageClasses(tone: StatusMessage["tone"]) {
  return tone === "success"
    ? "border border-emerald-200 bg-emerald-50 text-emerald-800"
    : "border border-rose-200 bg-rose-50 text-rose-700";
}

export default function Settings() {
  const settings = useSettingsSnapshot();
  const reminders = useReminders();
  const {
    config: serverConfig,
    error: serverConfigError,
    isLoading: isLoadingServerConfig,
    refresh: refreshServerConfig
  } = useServerConfig();
  const backupInventory = useLiveQuery(async () => {
    const [meals, foods, mealFoods, remindersCount, settingsCount, mealsWithPhotos] = await Promise.all([
      db.meals.count(),
      db.foods.count(),
      db.mealFoods.count(),
      db.reminders.count(),
      db.settings.count(),
      db.meals.filter((meal) => meal.photoBlob !== null || meal.photoThumbnail !== null).count()
    ]);

    return {
      foods,
      mealFoods,
      meals,
      mealsWithPhotos,
      reminders: remindersCount,
      settings: settingsCount
    };
  }, []);
  const { backgroundSyncState, isNotificationSupported, permission, requestPermission } = useNotifications();
  const [form, setForm] = useState<AppSettingValueMap>(DEFAULT_SETTINGS);
  const [isSaving, setIsSaving] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [isTestingNightscout, setIsTestingNightscout] = useState(false);
  const [nightscoutStatus, setNightscoutStatus] = useState<StatusMessage | null>(null);
  const [editingReminder, setEditingReminder] = useState<Reminder | null>(null);
  const [isReminderFormOpen, setIsReminderFormOpen] = useState(false);
  const [reminderStatus, setReminderStatus] = useState<StatusMessage | null>(null);
  const [includePhotosInExport, setIncludePhotosInExport] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [isPreparingImport, setIsPreparingImport] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [backupStatus, setBackupStatus] = useState<StatusMessage | null>(null);
  const [pendingImport, setPendingImport] = useState<PendingImportState | null>(null);

  useEffect(() => {
    if (!settings) {
      return;
    }

    setForm(settings);
  }, [settings]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSaving(true);
    setStatus(null);

    try {
      await saveSettings({
        defaultCarbUnit: form.defaultCarbUnit,
        exportFormat: form.exportFormat,
        theme: form.theme
      });
      setStatus("Settings saved locally.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Unable to save settings.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleExportBackup() {
    setIsExporting(true);
    setBackupStatus(null);

    try {
      const { payload, summary } = await buildExportPayload({
        includePhotos: includePhotosInExport
      });
      const serializedPayload = JSON.stringify(payload, null, 2);
      const exportBlob = new Blob([serializedPayload], { type: "application/json" });
      const downloadUrl = URL.createObjectURL(exportBlob);
      const downloadLink = document.createElement("a");

      downloadLink.href = downloadUrl;
      downloadLink.download = getExportFileName(summary.exportedAt, form.exportFormat);
      downloadLink.click();
      window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 0);

      setBackupStatus({
        message: summary.includePhotos
          ? `Backup downloaded with ${summary.mealsWithPhotos} meal photo set(s).`
          : "Backup downloaded without meal photos.",
        tone: "success"
      });
    } catch (error) {
      setBackupStatus({
        message: error instanceof Error ? error.message : "Unable to export a backup.",
        tone: "error"
      });
    } finally {
      setIsExporting(false);
    }
  }

  async function handleImportFileChange(event: ChangeEvent<HTMLInputElement>) {
    const selectedFile = event.target.files?.[0];

    event.target.value = "";

    if (!selectedFile) {
      return;
    }

    setIsPreparingImport(true);
    setBackupStatus(null);
    setPendingImport(null);

    try {
      const preview = await parseImportPayload(await selectedFile.text());

      setPendingImport({
        ...preview,
        fileName: selectedFile.name
      });
      setBackupStatus({
        message: `Validated ${selectedFile.name}. Confirm import to replace the current local data.`,
        tone: "success"
      });
    } catch (error) {
      setBackupStatus({
        message: error instanceof Error ? error.message : "Unable to validate that backup file.",
        tone: "error"
      });
    } finally {
      setIsPreparingImport(false);
    }
  }

  async function handleConfirmImport() {
    if (!pendingImport) {
      return;
    }

    const confirmed = window.confirm(
      "Replace all local meals, foods, reminders, and settings on this device with the validated backup?"
    );

    if (!confirmed) {
      return;
    }

    setIsImporting(true);
    setBackupStatus(null);

    try {
      await importDataSnapshot(pendingImport.data);
      await clearLegacyClientSecrets();
      clearCachedServerConfig();
      setEditingReminder(null);
      setIsReminderFormOpen(false);
      setNightscoutStatus(null);
      setReminderStatus(null);
      setStatus(null);
      setPendingImport(null);
      setBackupStatus({
        message: `Backup imported from ${pendingImport.fileName}. Local data has been replaced.`,
        tone: "success"
      });
    } catch (error) {
      setBackupStatus({
        message: error instanceof Error ? error.message : "Unable to import that backup file.",
        tone: "error"
      });
    } finally {
      setIsImporting(false);
    }
  }

  async function handleNightscoutTest() {
    if (!serverConfig?.integrations.nightscout.configured) {
      setNightscoutStatus({
        message: "Nightscout is not configured on the server.",
        tone: "error"
      });
      return;
    }

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setNightscoutStatus({
        message: "You are offline. Reconnect before testing Nightscout.",
        tone: "error"
      });
      return;
    }

    setIsTestingNightscout(true);
    setNightscoutStatus(null);

    try {
      const result = await testNightscoutConnection();

      setNightscoutStatus({
        message: result.latestEntry
          ? `Connected. Latest SGV ${result.latestEntry.sgv} mg/dL at ${formatMealTimestamp(result.latestEntry.date)}.`
          : "Connected, but Nightscout returned no SGV entries.",
        tone: "success"
      });
    } catch (error) {
      setNightscoutStatus({
        message: error instanceof Error ? error.message : "Nightscout connection test failed.",
        tone: "error"
      });
    } finally {
      setIsTestingNightscout(false);
    }
  }

  async function handleReminderSave(reminderForm: {
    daysOfWeek: number[];
    enabled?: boolean;
    label: string;
    timeOfDay: string;
    type: Reminder["type"];
  }) {
    await saveReminder(reminderForm, editingReminder?.id);
    setReminderStatus({
      message: editingReminder ? "Reminder updated." : "Reminder added.",
      tone: "success"
    });
    setEditingReminder(null);
    setIsReminderFormOpen(false);
  }

  async function handleReminderDelete(reminder: Reminder) {
    const confirmed = window.confirm(`Delete reminder "${reminder.label}"?`);
    if (!confirmed) {
      return;
    }

    await deleteReminder(reminder.id);
    setReminderStatus({
      message: "Reminder deleted.",
      tone: "success"
    });
    if (editingReminder?.id === reminder.id) {
      setEditingReminder(null);
      setIsReminderFormOpen(false);
    }
  }

  async function handleNotificationPermissionClick() {
    const nextPermission = await requestPermission();

    setReminderStatus({
      message:
        nextPermission === "granted"
          ? "Notifications enabled."
          : nextPermission === "denied"
            ? "Notification permission was denied."
            : nextPermission === "unsupported"
              ? "This browser does not support notifications."
              : "Notification permission request was dismissed.",
      tone: nextPermission === "granted" ? "success" : "error"
    });
  }

  function permissionLabel() {
    if (permission === "unsupported") {
      return "Unsupported";
    }

    return permission[0].toUpperCase() + permission.slice(1);
  }

  function backgroundSyncLabel() {
    switch (backgroundSyncState) {
      case "registered":
        return "Registered";
      case "blocked":
        return "Blocked";
      case "unsupported":
        return "Unsupported";
      case "unknown":
      default:
        return "Checking";
    }
  }

  const totalSavedRecords = backupInventory
    ? backupInventory.meals +
      backupInventory.foods +
      backupInventory.mealFoods +
      backupInventory.reminders +
      backupInventory.settings
    : 0;

  if (!settings) {
    return (
      <div className="space-y-6">
        <section className="rounded-[1.75rem] border border-white/70 bg-white/85 p-6 shadow-[0_18px_45px_-32px_rgba(15,23,42,0.55)]">
          <h2 className="text-2xl font-semibold text-slate-900">Settings</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
            Loading local settings, reminders, and backup controls from IndexedDB.
          </p>
        </section>

        <div className="animate-pulse rounded-[1.75rem] border border-white/70 bg-white/80 p-6 shadow-[0_18px_45px_-32px_rgba(15,23,42,0.2)]">
          <div className="h-5 w-40 rounded-full bg-slate-200" />
          <div className="mt-4 h-20 rounded-[1.5rem] bg-slate-100" />
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div className="h-14 rounded-2xl bg-slate-100" />
            <div className="h-14 rounded-2xl bg-slate-100" />
          </div>
        </div>

        <div className="animate-pulse rounded-[1.75rem] border border-white/70 bg-white/80 p-6 shadow-[0_18px_45px_-32px_rgba(15,23,42,0.2)]">
          <div className="h-5 w-48 rounded-full bg-slate-200" />
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            <div className="h-24 rounded-[1.5rem] bg-slate-100" />
            <div className="h-24 rounded-[1.5rem] bg-slate-100" />
            <div className="h-24 rounded-[1.5rem] bg-slate-100" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section className="rounded-[1.75rem] border border-white/70 bg-white/85 p-6 shadow-[0_18px_45px_-32px_rgba(15,23,42,0.55)]">
        <h2 className="text-2xl font-semibold text-slate-900">Settings</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
          Local preferences, reminders, and backups still live in IndexedDB on this device. Integration secrets now
          stay on the server, not in the browser.
        </p>
      </section>

      <form className="space-y-5" onSubmit={handleSubmit}>
        <section className="rounded-[1.75rem] border border-white/70 bg-white/90 p-6 shadow-[0_18px_45px_-32px_rgba(15,23,42,0.55)]">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <h3 className="text-lg font-semibold text-slate-900">Server-managed integrations</h3>
              <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-600">
                OpenAI, Nightscout, and USDA credentials are now read from the Node server environment. This browser
                no longer stores those values in IndexedDB.
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row">
              <button
                className="inline-flex items-center justify-center rounded-full border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-60"
                disabled={isLoadingServerConfig}
                onClick={() => void refreshServerConfig()}
                type="button"
              >
                {isLoadingServerConfig ? "Checking..." : "Refresh status"}
              </button>
              <button
                className="inline-flex items-center justify-center rounded-full bg-slate-950 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-400"
                disabled={isTestingNightscout || !serverConfig?.integrations.nightscout.configured}
                onClick={() => void handleNightscoutTest()}
                type="button"
              >
                {isTestingNightscout ? "Testing..." : "Test Nightscout"}
              </button>
            </div>
          </div>

          <div className="mt-4 rounded-[1.5rem] bg-slate-50 px-4 py-4 text-sm leading-6 text-slate-600">
            Configure
            <code className="mx-1 rounded bg-white px-1.5 py-0.5 text-xs text-slate-700">OPENAI_API_KEY</code>,
            <code className="mx-1 rounded bg-white px-1.5 py-0.5 text-xs text-slate-700">USDA_API_KEY</code>,
            <code className="mx-1 rounded bg-white px-1.5 py-0.5 text-xs text-slate-700">NIGHTSCOUT_URL</code>, and
            <code className="mx-1 rounded bg-white px-1.5 py-0.5 text-xs text-slate-700">NIGHTSCOUT_AUTH</code>
            on the server, then restart it. Legacy browser-stored integration values are scrubbed automatically.
          </div>

          {serverConfigError ? (
            <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              {serverConfigError}
            </div>
          ) : null}

          <div className="mt-4 grid gap-4 md:grid-cols-3">
            <div className="rounded-[1.5rem] bg-slate-50 px-4 py-4">
              <p className="text-sm uppercase tracking-[0.16em] text-slate-500">OpenAI</p>
              <p className="mt-2 text-2xl font-semibold text-slate-950">
                {serverConfig?.integrations.openai.configured ? "Configured" : isLoadingServerConfig ? "Checking" : "Missing"}
              </p>
              <p className="mt-2 text-sm text-slate-600">
                {serverConfig?.integrations.openai.configured
                  ? `Server model: ${serverConfig.integrations.openai.model ?? "gpt-4o-mini"}`
                  : "Meal-photo estimation stays disabled until the server has an OpenAI key."}
              </p>
            </div>
            <div className="rounded-[1.5rem] bg-slate-50 px-4 py-4">
              <p className="text-sm uppercase tracking-[0.16em] text-slate-500">Nightscout</p>
              <p className="mt-2 text-2xl font-semibold text-slate-950">
                {serverConfig?.integrations.nightscout.configured ? "Configured" : isLoadingServerConfig ? "Checking" : "Missing"}
              </p>
              <p className="mt-2 text-sm text-slate-600">
                {serverConfig?.integrations.nightscout.configured
                  ? "BG polling now runs through the server-side proxy."
                  : "Dashboard and BG chart stay disabled until the server has Nightscout access."}
              </p>
            </div>
            <div className="rounded-[1.5rem] bg-slate-50 px-4 py-4">
              <p className="text-sm uppercase tracking-[0.16em] text-slate-500">USDA</p>
              <p className="mt-2 text-2xl font-semibold text-slate-950">
                {serverConfig?.integrations.usda.configured ? "Configured" : isLoadingServerConfig ? "Checking" : "Optional"}
              </p>
              <p className="mt-2 text-sm text-slate-600">
                {serverConfig?.integrations.usda.configured
                  ? "Food search includes USDA fallback results through the server."
                  : "Open Food Facts still works without USDA; add a USDA key on the server for better coverage."}
              </p>
            </div>
          </div>

          {nightscoutStatus ? (
            <div className={`mt-4 rounded-2xl px-4 py-3 text-sm ${statusMessageClasses(nightscoutStatus.tone)}`}>
              {nightscoutStatus.message}
            </div>
          ) : null}
        </section>

        <section className="rounded-[1.75rem] border border-white/70 bg-white/90 p-6 shadow-[0_18px_45px_-32px_rgba(15,23,42,0.55)]">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <h3 className="text-lg font-semibold text-slate-900">Reminders</h3>
              <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-600">
                Configure meal, water, or custom reminders. Foreground checks run every 30 seconds while the app is
                open, and background periodic sync is registered when the browser supports it.
              </p>
            </div>
            <button
              className="inline-flex items-center justify-center rounded-full bg-slate-950 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-slate-800"
              onClick={() => {
                setEditingReminder(null);
                setIsReminderFormOpen(true);
                setReminderStatus(null);
              }}
              type="button"
            >
              Add reminder
            </button>
          </div>

          <div className="mt-4 grid gap-4 md:grid-cols-3">
            <div className="rounded-[1.5rem] bg-slate-50 px-4 py-4">
              <p className="text-sm uppercase tracking-[0.16em] text-slate-500">Permission</p>
              <p className="mt-2 text-2xl font-semibold text-slate-950">{permissionLabel()}</p>
              <p className="mt-2 text-sm text-slate-600">
                {isNotificationSupported
                  ? "Grant permission so the app can show local reminder notifications."
                  : "This browser cannot show notifications."}
              </p>
            </div>
            <div className="rounded-[1.5rem] bg-slate-50 px-4 py-4">
              <p className="text-sm uppercase tracking-[0.16em] text-slate-500">Background sync</p>
              <p className="mt-2 text-2xl font-semibold text-slate-950">{backgroundSyncLabel()}</p>
              <p className="mt-2 text-sm text-slate-600">
                If unsupported, reminders still fire while the app stays open in the foreground.
              </p>
            </div>
            <div className="rounded-[1.5rem] bg-slate-50 px-4 py-4">
              <p className="text-sm uppercase tracking-[0.16em] text-slate-500">Active reminders</p>
              <p className="mt-2 text-2xl font-semibold text-slate-950">
                {reminders?.filter((reminder) => reminder.enabled).length ?? 0}
              </p>
              <p className="mt-2 text-sm text-slate-600">
                {reminders?.length ?? 0} total reminder{(reminders?.length ?? 0) === 1 ? "" : "s"} saved locally.
              </p>
            </div>
          </div>

          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
            <button
              className="inline-flex items-center justify-center rounded-full border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-60"
              disabled={!isNotificationSupported || permission === "granted"}
              onClick={() => void handleNotificationPermissionClick()}
              type="button"
            >
              {permission === "granted" ? "Notifications enabled" : "Enable notifications"}
            </button>
            <p className="text-sm text-slate-500">
              Permission can be changed later in browser settings if needed.
            </p>
          </div>

          {reminderStatus ? (
            <div className={`mt-4 rounded-2xl px-4 py-3 text-sm ${statusMessageClasses(reminderStatus.tone)}`}>
              {reminderStatus.message}
            </div>
          ) : null}

          {isReminderFormOpen ? (
            <div className="mt-5 rounded-[1.75rem] border border-slate-200 bg-slate-50/70 p-5">
              <h4 className="text-base font-semibold text-slate-900">
                {editingReminder ? "Edit reminder" : "New reminder"}
              </h4>
              <div className="mt-4">
                <ReminderForm
                  initialReminder={editingReminder}
                  onCancel={() => {
                    setEditingReminder(null);
                    setIsReminderFormOpen(false);
                  }}
                  onSave={handleReminderSave}
                />
              </div>
            </div>
          ) : null}

          <div className="mt-5 space-y-3">
            {reminders === undefined ? (
              <div className="rounded-[1.5rem] border border-dashed border-slate-300 bg-white/70 p-4 text-sm text-slate-500">
                Loading reminders...
              </div>
            ) : reminders.length === 0 ? (
              <div className="rounded-[1.5rem] border border-dashed border-slate-300 bg-white/70 p-4 text-sm leading-6 text-slate-500">
                No reminders saved yet. Add meal, water, or custom reminders here.
              </div>
            ) : (
              reminders.map((reminder) => (
                <article
                  key={reminder.id}
                  className="rounded-[1.5rem] border border-white/70 bg-white px-4 py-4 shadow-[0_12px_32px_-28px_rgba(15,23,42,0.55)]"
                >
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-base font-semibold text-slate-900">{reminder.label}</h4>
                        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium uppercase tracking-[0.12em] text-slate-700">
                          {reminder.type}
                        </span>
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-medium uppercase tracking-[0.12em] ${
                            reminder.enabled
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          {reminder.enabled ? "Enabled" : "Paused"}
                        </span>
                      </div>
                      <p className="mt-2 text-sm text-slate-600">
                        {reminder.timeOfDay} • {formatReminderDays(reminder.daysOfWeek)}
                      </p>
                      {reminder.lastFiredAt ? (
                        <p className="mt-1 text-sm text-slate-500">
                          Last fired: {formatMealTimestamp(reminder.lastFiredAt)}
                        </p>
                      ) : (
                        <p className="mt-1 text-sm text-slate-500">Not fired yet.</p>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        className="rounded-full border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
                        onClick={() => void setReminderEnabled(reminder.id, !reminder.enabled)}
                        type="button"
                      >
                        {reminder.enabled ? "Pause" : "Enable"}
                      </button>
                      <button
                        className="rounded-full border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
                        onClick={() => {
                          setEditingReminder(reminder);
                          setIsReminderFormOpen(true);
                          setReminderStatus(null);
                        }}
                        type="button"
                      >
                        Edit
                      </button>
                      <button
                        className="rounded-full border border-rose-200 px-3 py-2 text-sm font-medium text-rose-700 transition hover:bg-rose-50"
                        onClick={() => void handleReminderDelete(reminder)}
                        type="button"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </article>
              ))
            )}
          </div>
        </section>

        <section className="rounded-[1.75rem] border border-white/70 bg-white/90 p-6 shadow-[0_18px_45px_-32px_rgba(15,23,42,0.55)]">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <h3 className="text-lg font-semibold text-slate-900">Backup & restore</h3>
              <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-600">
                Export every Dexie table to a JSON backup, then validate imports before any current local data is
                replaced. Export and import both work fully offline.
              </p>
            </div>
          </div>

          <div className="mt-4 grid gap-4 md:grid-cols-3">
            <div className="rounded-[1.5rem] bg-slate-50 px-4 py-4">
              <p className="text-sm uppercase tracking-[0.16em] text-slate-500">Local records</p>
              <p className="mt-2 text-2xl font-semibold text-slate-950">
                {backupInventory ? totalSavedRecords : "…"}
              </p>
              <p className="mt-2 text-sm text-slate-600">
                {backupInventory
                  ? totalSavedRecords === 0
                    ? "No meals, foods, reminders, or saved settings are stored yet."
                    : "All currently saved Dexie rows included in the backup."
                  : "Loading current IndexedDB summary."}
              </p>
            </div>
            <div className="rounded-[1.5rem] bg-slate-50 px-4 py-4">
              <p className="text-sm uppercase tracking-[0.16em] text-slate-500">Meals with photos</p>
              <p className="mt-2 text-2xl font-semibold text-slate-950">
                {backupInventory ? backupInventory.mealsWithPhotos : "…"}
              </p>
              <p className="mt-2 text-sm text-slate-600">
                Full meal photos and thumbnails can be excluded to keep the backup smaller.
              </p>
            </div>
            <div className="rounded-[1.5rem] bg-slate-50 px-4 py-4">
              <p className="text-sm uppercase tracking-[0.16em] text-slate-500">Import mode</p>
              <p className="mt-2 text-2xl font-semibold text-slate-950">Replace all</p>
              <p className="mt-2 text-sm text-slate-600">
                Validation runs first, then import replaces current local meals, foods, reminders, and settings.
              </p>
            </div>
          </div>

          <p className="mt-4 text-sm leading-6 text-slate-600">
            {backupInventory
              ? `Tables: ${backupInventory.meals} meals, ${backupInventory.foods} foods, ${backupInventory.mealFoods} meal-food rows, ${backupInventory.reminders} reminders, ${backupInventory.settings} settings.`
              : "Loading current table counts..."}
          </p>

          <div className="mt-5 grid gap-5 xl:grid-cols-2">
            <div className="rounded-[1.5rem] border border-slate-200 bg-slate-50/70 p-5">
              <h4 className="text-base font-semibold text-slate-900">Export</h4>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                Download a backup in {form.exportFormat.toUpperCase()} format for safekeeping or device migration.
              </p>

              <label className="mt-4 flex items-start gap-3 rounded-[1.25rem] border border-slate-200 bg-white px-4 py-3">
                <input
                  checked={includePhotosInExport}
                  className="mt-1 h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-500"
                  onChange={(event) => setIncludePhotosInExport(event.target.checked)}
                  type="checkbox"
                />
                <span className="text-sm leading-6 text-slate-600">
                  Include full-size meal photos and thumbnails. Disable this for smaller backups when image restore is
                  not required.
                </span>
              </label>

              <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
                <button
                  className="inline-flex items-center justify-center rounded-full bg-slate-950 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-400"
                  disabled={isExporting}
                  onClick={() => void handleExportBackup()}
                  type="button"
                >
                  {isExporting ? "Preparing backup..." : "Download backup"}
                </button>
                <p className="text-sm text-slate-500">Backups stay entirely local to this browser session.</p>
              </div>
            </div>

            <div className="rounded-[1.5rem] border border-slate-200 bg-slate-50/70 p-5">
              <h4 className="text-base font-semibold text-slate-900">Import</h4>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                Choose a previously exported JSON file. The file is validated first, then you confirm the replacement.
              </p>

              <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
                <label className="inline-flex cursor-pointer items-center justify-center rounded-full border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-white">
                  <input
                    accept=".json,application/json"
                    className="sr-only"
                    disabled={isPreparingImport || isImporting}
                    onChange={handleImportFileChange}
                    type="file"
                  />
                  {isPreparingImport ? "Validating..." : "Choose backup file"}
                </label>
                <p className="text-sm text-slate-500">Invalid files are rejected before any local write happens.</p>
              </div>
            </div>
          </div>

          {backupStatus ? (
            <div className={`mt-4 rounded-2xl px-4 py-3 text-sm ${statusMessageClasses(backupStatus.tone)}`}>
              {backupStatus.message}
            </div>
          ) : null}

          {pendingImport ? (
            <div className="mt-5 rounded-[1.75rem] border border-slate-200 bg-slate-50/70 p-5">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                <div>
                  <h4 className="text-base font-semibold text-slate-900">Validated import ready</h4>
                  <p className="mt-1 text-sm leading-6 text-slate-600">
                    {pendingImport.fileName} • exported {formatMealTimestamp(pendingImport.summary.exportedAt)}
                  </p>
                </div>
                <button
                  className="rounded-full border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-white"
                  disabled={isImporting}
                  onClick={() => setPendingImport(null)}
                  type="button"
                >
                  Clear
                </button>
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                <div className="rounded-[1.5rem] bg-white px-4 py-4">
                  <p className="text-sm uppercase tracking-[0.16em] text-slate-500">Meals</p>
                  <p className="mt-2 text-2xl font-semibold text-slate-950">{pendingImport.summary.meals}</p>
                </div>
                <div className="rounded-[1.5rem] bg-white px-4 py-4">
                  <p className="text-sm uppercase tracking-[0.16em] text-slate-500">Foods</p>
                  <p className="mt-2 text-2xl font-semibold text-slate-950">{pendingImport.summary.foods}</p>
                </div>
                <div className="rounded-[1.5rem] bg-white px-4 py-4">
                  <p className="text-sm uppercase tracking-[0.16em] text-slate-500">Meal foods</p>
                  <p className="mt-2 text-2xl font-semibold text-slate-950">{pendingImport.summary.mealFoods}</p>
                </div>
                <div className="rounded-[1.5rem] bg-white px-4 py-4">
                  <p className="text-sm uppercase tracking-[0.16em] text-slate-500">Reminders</p>
                  <p className="mt-2 text-2xl font-semibold text-slate-950">{pendingImport.summary.reminders}</p>
                </div>
                <div className="rounded-[1.5rem] bg-white px-4 py-4">
                  <p className="text-sm uppercase tracking-[0.16em] text-slate-500">Settings</p>
                  <p className="mt-2 text-2xl font-semibold text-slate-950">{pendingImport.summary.settings}</p>
                </div>
                <div className="rounded-[1.5rem] bg-white px-4 py-4">
                  <p className="text-sm uppercase tracking-[0.16em] text-slate-500">Photo sets</p>
                  <p className="mt-2 text-2xl font-semibold text-slate-950">{pendingImport.summary.mealsWithPhotos}</p>
                </div>
              </div>

              <div
                className={`mt-4 rounded-2xl px-4 py-3 text-sm ${
                  pendingImport.summary.includePhotos
                    ? "border border-emerald-200 bg-emerald-50 text-emerald-800"
                    : "border border-amber-200 bg-amber-50 text-amber-900"
                }`}
              >
                {pendingImport.summary.includePhotos
                  ? `This backup includes meal photos for ${pendingImport.summary.mealsWithPhotos} meal(s).`
                  : "This backup excludes meal photos. Meal descriptions, carb values, and timestamps will restore, but images will remain empty."}
              </div>

              <p className="mt-4 text-sm leading-6 text-slate-600">
                Confirming the import replaces the current local Dexie tables on this device. Invalid JSON cannot be
                imported.
              </p>

              <div className="mt-5 flex flex-col gap-3 sm:flex-row">
                <button
                  className="inline-flex items-center justify-center rounded-full bg-slate-950 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-400"
                  disabled={isImporting}
                  onClick={() => void handleConfirmImport()}
                  type="button"
                >
                  {isImporting ? "Importing..." : "Confirm import"}
                </button>
                <button
                  className="inline-flex items-center justify-center rounded-full border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-60"
                  disabled={isImporting}
                  onClick={() => setPendingImport(null)}
                  type="button"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : null}
        </section>

        <section className="rounded-[1.75rem] border border-white/70 bg-white/90 p-6 shadow-[0_18px_45px_-32px_rgba(15,23,42,0.55)]">
          <h3 className="text-lg font-semibold text-slate-900">App defaults</h3>
          <div className="mt-4 grid gap-5 md:grid-cols-3">
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-slate-700">Carb unit</span>
              <select
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-900 outline-none transition focus:border-teal-500 focus:bg-white"
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    defaultCarbUnit: event.target.value as AppSettingValueMap["defaultCarbUnit"]
                  }))
                }
                value={form.defaultCarbUnit}
              >
                <option value="grams">grams</option>
              </select>
            </label>

            <label className="block">
              <span className="mb-2 block text-sm font-medium text-slate-700">Theme</span>
              <select
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-900 outline-none transition focus:border-teal-500 focus:bg-white"
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    theme: event.target.value as AppSettingValueMap["theme"]
                  }))
                }
                value={form.theme}
              >
                <option value="system">system</option>
                <option value="light">light</option>
              </select>
            </label>

            <label className="block">
              <span className="mb-2 block text-sm font-medium text-slate-700">Export format</span>
              <select
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-900 outline-none transition focus:border-teal-500 focus:bg-white"
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    exportFormat: event.target.value as AppSettingValueMap["exportFormat"]
                  }))
                }
                value={form.exportFormat}
              >
                <option value="json">json</option>
              </select>
            </label>
          </div>
        </section>

        {status ? (
          <div className="rounded-2xl border border-slate-200 bg-white/70 px-4 py-3 text-sm text-slate-600">{status}</div>
        ) : null}

        <button
          className="inline-flex items-center justify-center rounded-full bg-slate-950 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-400"
          disabled={isSaving}
          type="submit"
        >
          {isSaving ? "Saving..." : "Save settings"}
        </button>
      </form>
    </div>
  );
}
