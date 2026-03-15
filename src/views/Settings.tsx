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
    ? "bg-[#d1fae5] text-[#065f46]"
    : "bg-[#ffe4e6] text-[#be123c]";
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
        <section className="rounded-[2rem] bg-[#f5f0fa] p-6 clay">
          <h2 className="text-2xl font-bold text-[#3d3252]">Settings</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#7b6f96]">
            Loading local settings, reminders, and backup controls from IndexedDB.
          </p>
        </section>

        <div className="animate-pulse rounded-[2rem] bg-[#f5f0fa] p-6 clay">
          <div className="h-5 w-40 rounded-full bg-[#ede8f5]" />
          <div className="mt-4 h-20 rounded-[1.5rem] bg-[#ede8f5]" />
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div className="h-14 rounded-2xl bg-[#ede8f5]" />
            <div className="h-14 rounded-2xl bg-[#ede8f5]" />
          </div>
        </div>

        <div className="animate-pulse rounded-[2rem] bg-[#f5f0fa] p-6 clay">
          <div className="h-5 w-48 rounded-full bg-[#ede8f5]" />
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            <div className="h-24 rounded-[1.5rem] bg-[#ede8f5]" />
            <div className="h-24 rounded-[1.5rem] bg-[#ede8f5]" />
            <div className="h-24 rounded-[1.5rem] bg-[#ede8f5]" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section className="rounded-[2rem] bg-[#f5f0fa] p-6 clay">
        <h2 className="text-2xl font-bold text-[#3d3252]">Settings</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-[#7b6f96]">
          Local preferences, reminders, and backups still live in IndexedDB on this device. Integration secrets now
          stay on the server, not in the browser.
        </p>
      </section>

      <form className="space-y-5" onSubmit={handleSubmit}>
        <section className="rounded-[2rem] bg-[#f5f0fa] p-6 clay">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <h3 className="text-lg font-bold text-[#3d3252]">Server-managed integrations</h3>
              <p className="mt-1 max-w-3xl text-sm leading-6 text-[#7b6f96]">
                OpenAI, Nightscout, and USDA credentials are now read from the Node server environment. This browser
                no longer stores those values in IndexedDB.
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row">
              <button
                className="inline-flex items-center justify-center rounded-full bg-[#ede8f5] px-4 py-2.5 text-sm font-bold text-[#6b5f83] clay-btn hover:bg-[#f5f0fa] disabled:cursor-not-allowed"
                disabled={isLoadingServerConfig}
                onClick={() => void refreshServerConfig()}
                type="button"
              >
                {isLoadingServerConfig ? "Checking..." : "Refresh status"}
              </button>
              <button
                className="inline-flex items-center justify-center rounded-full bg-[#8b5cf6] px-4 py-2.5 text-sm font-bold text-white clay-btn hover:bg-[#7c3aed] disabled:cursor-not-allowed"
                disabled={isTestingNightscout || !serverConfig?.integrations.nightscout.configured}
                onClick={() => void handleNightscoutTest()}
                type="button"
              >
                {isTestingNightscout ? "Testing..." : "Test Nightscout"}
              </button>
            </div>
          </div>

          <div className="mt-4 rounded-[1.5rem] bg-[#ede8f5] px-4 py-4 text-sm leading-6 text-[#7b6f96] clay-inset">
            Configure
            <code className="mx-1 rounded-lg bg-[#f5f0fa] px-1.5 py-0.5 text-xs font-bold text-[#6b5f83]">OPENAI_API_KEY</code>,
            <code className="mx-1 rounded-lg bg-[#f5f0fa] px-1.5 py-0.5 text-xs font-bold text-[#6b5f83]">USDA_API_KEY</code>,
            <code className="mx-1 rounded-lg bg-[#f5f0fa] px-1.5 py-0.5 text-xs font-bold text-[#6b5f83]">NIGHTSCOUT_URL</code>, and
            <code className="mx-1 rounded-lg bg-[#f5f0fa] px-1.5 py-0.5 text-xs font-bold text-[#6b5f83]">NIGHTSCOUT_AUTH</code>
            on the server, then restart it. Legacy browser-stored integration values are scrubbed automatically.
          </div>

          {serverConfigError ? (
            <div className="mt-4 rounded-2xl bg-[#ffe4e6] px-4 py-3 text-sm font-medium text-[#be123c] clay-inset">
              {serverConfigError}
            </div>
          ) : null}

          <div className="mt-4 grid gap-4 md:grid-cols-3">
            <div className="rounded-[1.5rem] bg-[#ede8f5] px-4 py-4 clay-sm">
              <p className="text-sm uppercase tracking-[0.16em] font-bold text-[#8b7fa8]">OpenAI</p>
              <p className="mt-2 text-2xl font-extrabold text-[#3d3252]">
                {serverConfig?.integrations.openai.configured ? "Configured" : isLoadingServerConfig ? "Checking" : "Missing"}
              </p>
              <p className="mt-2 text-sm text-[#7b6f96]">
                {serverConfig?.integrations.openai.configured
                  ? `Server model: ${serverConfig.integrations.openai.model ?? "gpt-4o-mini"}`
                  : "Meal-photo estimation stays disabled until the server has an OpenAI key."}
              </p>
            </div>
            <div className="rounded-[1.5rem] bg-[#ede8f5] px-4 py-4 clay-sm">
              <p className="text-sm uppercase tracking-[0.16em] font-bold text-[#8b7fa8]">Nightscout</p>
              <p className="mt-2 text-2xl font-extrabold text-[#3d3252]">
                {serverConfig?.integrations.nightscout.configured ? "Configured" : isLoadingServerConfig ? "Checking" : "Missing"}
              </p>
              <p className="mt-2 text-sm text-[#7b6f96]">
                {serverConfig?.integrations.nightscout.configured
                  ? "BG polling now runs through the server-side proxy."
                  : "Dashboard and BG chart stay disabled until the server has Nightscout access."}
              </p>
            </div>
            <div className="rounded-[1.5rem] bg-[#ede8f5] px-4 py-4 clay-sm">
              <p className="text-sm uppercase tracking-[0.16em] font-bold text-[#8b7fa8]">USDA</p>
              <p className="mt-2 text-2xl font-extrabold text-[#3d3252]">
                {serverConfig?.integrations.usda.configured ? "Configured" : isLoadingServerConfig ? "Checking" : "Optional"}
              </p>
              <p className="mt-2 text-sm text-[#7b6f96]">
                {serverConfig?.integrations.usda.configured
                  ? "Food search includes USDA fallback results through the server."
                  : "Open Food Facts still works without USDA; add a USDA key on the server for better coverage."}
              </p>
            </div>
          </div>

          {nightscoutStatus ? (
            <div className={`mt-4 rounded-2xl px-4 py-3 text-sm font-medium clay-inset ${statusMessageClasses(nightscoutStatus.tone)}`}>
              {nightscoutStatus.message}
            </div>
          ) : null}
        </section>

        <section className="rounded-[2rem] bg-[#f5f0fa] p-6 clay">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <h3 className="text-lg font-bold text-[#3d3252]">Reminders</h3>
              <p className="mt-1 max-w-3xl text-sm leading-6 text-[#7b6f96]">
                Configure meal, water, or custom reminders. Foreground checks run every 30 seconds while the app is
                open, and background periodic sync is registered when the browser supports it.
              </p>
            </div>
            <button
              className="inline-flex items-center justify-center rounded-full bg-[#8b5cf6] px-4 py-2.5 text-sm font-bold text-white clay-btn hover:bg-[#7c3aed]"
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
            <div className="rounded-[1.5rem] bg-[#ede8f5] px-4 py-4 clay-sm">
              <p className="text-sm uppercase tracking-[0.16em] font-bold text-[#8b7fa8]">Permission</p>
              <p className="mt-2 text-2xl font-extrabold text-[#3d3252]">{permissionLabel()}</p>
              <p className="mt-2 text-sm text-[#7b6f96]">
                {isNotificationSupported
                  ? "Grant permission so the app can show local reminder notifications."
                  : "This browser cannot show notifications."}
              </p>
            </div>
            <div className="rounded-[1.5rem] bg-[#ede8f5] px-4 py-4 clay-sm">
              <p className="text-sm uppercase tracking-[0.16em] font-bold text-[#8b7fa8]">Background sync</p>
              <p className="mt-2 text-2xl font-extrabold text-[#3d3252]">{backgroundSyncLabel()}</p>
              <p className="mt-2 text-sm text-[#7b6f96]">
                If unsupported, reminders still fire while the app stays open in the foreground.
              </p>
            </div>
            <div className="rounded-[1.5rem] bg-[#ede8f5] px-4 py-4 clay-sm">
              <p className="text-sm uppercase tracking-[0.16em] font-bold text-[#8b7fa8]">Active reminders</p>
              <p className="mt-2 text-2xl font-extrabold text-[#3d3252]">
                {reminders?.filter((reminder) => reminder.enabled).length ?? 0}
              </p>
              <p className="mt-2 text-sm text-[#7b6f96]">
                {reminders?.length ?? 0} total reminder{(reminders?.length ?? 0) === 1 ? "" : "s"} saved locally.
              </p>
            </div>
          </div>

          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
            <button
              className="inline-flex items-center justify-center rounded-full bg-[#ede8f5] px-4 py-2.5 text-sm font-bold text-[#6b5f83] clay-btn hover:bg-[#f5f0fa] disabled:cursor-not-allowed"
              disabled={!isNotificationSupported || permission === "granted"}
              onClick={() => void handleNotificationPermissionClick()}
              type="button"
            >
              {permission === "granted" ? "Notifications enabled" : "Enable notifications"}
            </button>
            <p className="text-sm text-[#8b7fa8]">
              Permission can be changed later in browser settings if needed.
            </p>
          </div>

          {reminderStatus ? (
            <div className={`mt-4 rounded-2xl px-4 py-3 text-sm font-medium clay-inset ${statusMessageClasses(reminderStatus.tone)}`}>
              {reminderStatus.message}
            </div>
          ) : null}

          {isReminderFormOpen ? (
            <div className="mt-5 rounded-[2rem] bg-[#ede8f5]/60 p-5 clay-sm">
              <h4 className="text-base font-bold text-[#3d3252]">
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
              <div className="rounded-[1.5rem] bg-[#ede8f5] p-4 text-sm text-[#8b7fa8] clay-inset">
                Loading reminders...
              </div>
            ) : reminders.length === 0 ? (
              <div className="rounded-[1.5rem] bg-[#ede8f5] p-4 text-sm leading-6 text-[#8b7fa8] clay-inset">
                No reminders saved yet. Add meal, water, or custom reminders here.
              </div>
            ) : (
              reminders.map((reminder) => (
                <article
                  key={reminder.id}
                  className="rounded-[1.5rem] bg-[#f5f0fa] px-4 py-4 clay-sm"
                >
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-base font-bold text-[#3d3252]">{reminder.label}</h4>
                        <span className="rounded-full bg-[#ede8f5] px-3 py-1 text-xs font-bold uppercase tracking-[0.12em] text-[#6b5f83] clay-tag">
                          {reminder.type}
                        </span>
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-bold uppercase tracking-[0.12em] clay-tag ${
                            reminder.enabled
                              ? "bg-[#d1fae5] text-[#065f46]"
                              : "bg-[#ede8f5] text-[#8b7fa8]"
                          }`}
                        >
                          {reminder.enabled ? "Enabled" : "Paused"}
                        </span>
                      </div>
                      <p className="mt-2 text-sm text-[#7b6f96]">
                        {reminder.timeOfDay} • {formatReminderDays(reminder.daysOfWeek)}
                      </p>
                      {reminder.lastFiredAt ? (
                        <p className="mt-1 text-sm text-[#8b7fa8]">
                          Last fired: {formatMealTimestamp(reminder.lastFiredAt)}
                        </p>
                      ) : (
                        <p className="mt-1 text-sm text-[#8b7fa8]">Not fired yet.</p>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        className="rounded-full bg-[#ede8f5] px-3 py-2 text-sm font-bold text-[#6b5f83] clay-btn hover:bg-[#f5f0fa]"
                        onClick={() => void setReminderEnabled(reminder.id, !reminder.enabled)}
                        type="button"
                      >
                        {reminder.enabled ? "Pause" : "Enable"}
                      </button>
                      <button
                        className="rounded-full bg-[#ede8f5] px-3 py-2 text-sm font-bold text-[#6b5f83] clay-btn hover:bg-[#f5f0fa]"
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
                        className="rounded-full bg-[#ffe4e6] px-3 py-2 text-sm font-bold text-[#be123c] clay-btn hover:bg-[#fecdd3]"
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

        <section className="rounded-[2rem] bg-[#f5f0fa] p-6 clay">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <h3 className="text-lg font-bold text-[#3d3252]">Backup & restore</h3>
              <p className="mt-1 max-w-3xl text-sm leading-6 text-[#7b6f96]">
                Export every Dexie table to a JSON backup, then validate imports before any current local data is
                replaced. Export and import both work fully offline.
              </p>
            </div>
          </div>

          <div className="mt-4 grid gap-4 md:grid-cols-3">
            <div className="rounded-[1.5rem] bg-[#ede8f5] px-4 py-4 clay-sm">
              <p className="text-sm uppercase tracking-[0.16em] font-bold text-[#8b7fa8]">Local records</p>
              <p className="mt-2 text-2xl font-extrabold text-[#3d3252]">
                {backupInventory ? totalSavedRecords : "..."}
              </p>
              <p className="mt-2 text-sm text-[#7b6f96]">
                {backupInventory
                  ? totalSavedRecords === 0
                    ? "No meals, foods, reminders, or saved settings are stored yet."
                    : "All currently saved Dexie rows included in the backup."
                  : "Loading current IndexedDB summary."}
              </p>
            </div>
            <div className="rounded-[1.5rem] bg-[#ede8f5] px-4 py-4 clay-sm">
              <p className="text-sm uppercase tracking-[0.16em] font-bold text-[#8b7fa8]">Meals with photos</p>
              <p className="mt-2 text-2xl font-extrabold text-[#3d3252]">
                {backupInventory ? backupInventory.mealsWithPhotos : "..."}
              </p>
              <p className="mt-2 text-sm text-[#7b6f96]">
                Full meal photos and thumbnails can be excluded to keep the backup smaller.
              </p>
            </div>
            <div className="rounded-[1.5rem] bg-[#ede8f5] px-4 py-4 clay-sm">
              <p className="text-sm uppercase tracking-[0.16em] font-bold text-[#8b7fa8]">Import mode</p>
              <p className="mt-2 text-2xl font-extrabold text-[#3d3252]">Replace all</p>
              <p className="mt-2 text-sm text-[#7b6f96]">
                Validation runs first, then import replaces current local meals, foods, reminders, and settings.
              </p>
            </div>
          </div>

          <p className="mt-4 text-sm leading-6 text-[#7b6f96]">
            {backupInventory
              ? `Tables: ${backupInventory.meals} meals, ${backupInventory.foods} foods, ${backupInventory.mealFoods} meal-food rows, ${backupInventory.reminders} reminders, ${backupInventory.settings} settings.`
              : "Loading current table counts..."}
          </p>

          <div className="mt-5 grid gap-5 xl:grid-cols-2">
            <div className="rounded-[1.5rem] bg-[#ede8f5]/60 p-5 clay-sm">
              <h4 className="text-base font-bold text-[#3d3252]">Export</h4>
              <p className="mt-2 text-sm leading-6 text-[#7b6f96]">
                Download a backup in {form.exportFormat.toUpperCase()} format for safekeeping or device migration.
              </p>

              <label className="mt-4 flex items-start gap-3 rounded-[1.25rem] bg-[#f5f0fa] px-4 py-3 clay-inset">
                <input
                  checked={includePhotosInExport}
                  className="mt-1 h-4 w-4 rounded accent-[#8b5cf6]"
                  onChange={(event) => setIncludePhotosInExport(event.target.checked)}
                  type="checkbox"
                />
                <span className="text-sm leading-6 text-[#7b6f96]">
                  Include full-size meal photos and thumbnails. Disable this for smaller backups when image restore is
                  not required.
                </span>
              </label>

              <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
                <button
                  className="inline-flex items-center justify-center rounded-full bg-[#8b5cf6] px-4 py-2.5 text-sm font-bold text-white clay-btn hover:bg-[#7c3aed] disabled:cursor-not-allowed"
                  disabled={isExporting}
                  onClick={() => void handleExportBackup()}
                  type="button"
                >
                  {isExporting ? "Preparing backup..." : "Download backup"}
                </button>
                <p className="text-sm text-[#8b7fa8]">Backups stay entirely local to this browser session.</p>
              </div>
            </div>

            <div className="rounded-[1.5rem] bg-[#ede8f5]/60 p-5 clay-sm">
              <h4 className="text-base font-bold text-[#3d3252]">Import</h4>
              <p className="mt-2 text-sm leading-6 text-[#7b6f96]">
                Choose a previously exported JSON file. The file is validated first, then you confirm the replacement.
              </p>

              <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
                <label className="inline-flex cursor-pointer items-center justify-center rounded-full bg-[#ede8f5] px-4 py-2.5 text-sm font-bold text-[#6b5f83] clay-btn hover:bg-[#f5f0fa]">
                  <input
                    accept=".json,application/json"
                    className="sr-only"
                    disabled={isPreparingImport || isImporting}
                    onChange={handleImportFileChange}
                    type="file"
                  />
                  {isPreparingImport ? "Validating..." : "Choose backup file"}
                </label>
                <p className="text-sm text-[#8b7fa8]">Invalid files are rejected before any local write happens.</p>
              </div>
            </div>
          </div>

          {backupStatus ? (
            <div className={`mt-4 rounded-2xl px-4 py-3 text-sm font-medium clay-inset ${statusMessageClasses(backupStatus.tone)}`}>
              {backupStatus.message}
            </div>
          ) : null}

          {pendingImport ? (
            <div className="mt-5 rounded-[2rem] bg-[#ede8f5]/60 p-5 clay-sm">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                <div>
                  <h4 className="text-base font-bold text-[#3d3252]">Validated import ready</h4>
                  <p className="mt-1 text-sm leading-6 text-[#7b6f96]">
                    {pendingImport.fileName} • exported {formatMealTimestamp(pendingImport.summary.exportedAt)}
                  </p>
                </div>
                <button
                  className="rounded-full bg-[#ede8f5] px-3 py-2 text-sm font-bold text-[#6b5f83] clay-btn hover:bg-[#f5f0fa]"
                  disabled={isImporting}
                  onClick={() => setPendingImport(null)}
                  type="button"
                >
                  Clear
                </button>
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                <div className="rounded-[1.5rem] bg-[#f5f0fa] px-4 py-4 clay-sm">
                  <p className="text-sm uppercase tracking-[0.16em] font-bold text-[#8b7fa8]">Meals</p>
                  <p className="mt-2 text-2xl font-extrabold text-[#3d3252]">{pendingImport.summary.meals}</p>
                </div>
                <div className="rounded-[1.5rem] bg-[#f5f0fa] px-4 py-4 clay-sm">
                  <p className="text-sm uppercase tracking-[0.16em] font-bold text-[#8b7fa8]">Foods</p>
                  <p className="mt-2 text-2xl font-extrabold text-[#3d3252]">{pendingImport.summary.foods}</p>
                </div>
                <div className="rounded-[1.5rem] bg-[#f5f0fa] px-4 py-4 clay-sm">
                  <p className="text-sm uppercase tracking-[0.16em] font-bold text-[#8b7fa8]">Meal foods</p>
                  <p className="mt-2 text-2xl font-extrabold text-[#3d3252]">{pendingImport.summary.mealFoods}</p>
                </div>
                <div className="rounded-[1.5rem] bg-[#f5f0fa] px-4 py-4 clay-sm">
                  <p className="text-sm uppercase tracking-[0.16em] font-bold text-[#8b7fa8]">Reminders</p>
                  <p className="mt-2 text-2xl font-extrabold text-[#3d3252]">{pendingImport.summary.reminders}</p>
                </div>
                <div className="rounded-[1.5rem] bg-[#f5f0fa] px-4 py-4 clay-sm">
                  <p className="text-sm uppercase tracking-[0.16em] font-bold text-[#8b7fa8]">Settings</p>
                  <p className="mt-2 text-2xl font-extrabold text-[#3d3252]">{pendingImport.summary.settings}</p>
                </div>
                <div className="rounded-[1.5rem] bg-[#f5f0fa] px-4 py-4 clay-sm">
                  <p className="text-sm uppercase tracking-[0.16em] font-bold text-[#8b7fa8]">Photo sets</p>
                  <p className="mt-2 text-2xl font-extrabold text-[#3d3252]">{pendingImport.summary.mealsWithPhotos}</p>
                </div>
              </div>

              <div
                className={`mt-4 rounded-2xl px-4 py-3 text-sm font-medium clay-inset ${
                  pendingImport.summary.includePhotos
                    ? "bg-[#d1fae5] text-[#065f46]"
                    : "bg-[#fef3c7] text-[#92400e]"
                }`}
              >
                {pendingImport.summary.includePhotos
                  ? `This backup includes meal photos for ${pendingImport.summary.mealsWithPhotos} meal(s).`
                  : "This backup excludes meal photos. Meal descriptions, carb values, and timestamps will restore, but images will remain empty."}
              </div>

              <p className="mt-4 text-sm leading-6 text-[#7b6f96]">
                Confirming the import replaces the current local Dexie tables on this device. Invalid JSON cannot be
                imported.
              </p>

              <div className="mt-5 flex flex-col gap-3 sm:flex-row">
                <button
                  className="inline-flex items-center justify-center rounded-full bg-[#8b5cf6] px-4 py-2.5 text-sm font-bold text-white clay-btn hover:bg-[#7c3aed] disabled:cursor-not-allowed"
                  disabled={isImporting}
                  onClick={() => void handleConfirmImport()}
                  type="button"
                >
                  {isImporting ? "Importing..." : "Confirm import"}
                </button>
                <button
                  className="inline-flex items-center justify-center rounded-full bg-[#ede8f5] px-4 py-2.5 text-sm font-bold text-[#6b5f83] clay-btn hover:bg-[#f5f0fa] disabled:cursor-not-allowed"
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

        <section className="rounded-[2rem] bg-[#f5f0fa] p-6 clay">
          <h3 className="text-lg font-bold text-[#3d3252]">App defaults</h3>
          <div className="mt-4 grid gap-5 md:grid-cols-3">
            <label className="block">
              <span className="mb-2 block text-sm font-bold text-[#6b5f83]">Carb unit</span>
              <select
                className="w-full rounded-2xl border-0 bg-[#ede8f5] px-4 py-3 text-[#3d3252] outline-none transition focus:bg-[#f5f0fa] clay-inset"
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
              <span className="mb-2 block text-sm font-bold text-[#6b5f83]">Theme</span>
              <select
                className="w-full rounded-2xl border-0 bg-[#ede8f5] px-4 py-3 text-[#3d3252] outline-none transition focus:bg-[#f5f0fa] clay-inset"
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
              <span className="mb-2 block text-sm font-bold text-[#6b5f83]">Export format</span>
              <select
                className="w-full rounded-2xl border-0 bg-[#ede8f5] px-4 py-3 text-[#3d3252] outline-none transition focus:bg-[#f5f0fa] clay-inset"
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
          <div className="rounded-2xl bg-[#ede8f5] px-4 py-3 text-sm font-medium text-[#6b5f83] clay-inset">{status}</div>
        ) : null}

        <button
          className="inline-flex items-center justify-center rounded-full bg-[#8b5cf6] px-5 py-3 text-sm font-bold text-white clay-btn hover:bg-[#7c3aed] disabled:cursor-not-allowed"
          disabled={isSaving}
          type="submit"
        >
          {isSaving ? "Saving..." : "Save settings"}
        </button>
      </form>
    </div>
  );
}
