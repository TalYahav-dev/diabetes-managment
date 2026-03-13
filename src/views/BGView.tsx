import { useState } from "react";
import { Link } from "react-router-dom";

import BGChart from "../components/BGChart";
import { useMealHistory } from "../hooks/useMeals";
import { useNightscout } from "../hooks/useNightscout";
import { useOnlineStatus } from "../hooks/useOnlineStatus";
import { useServerConfig } from "../hooks/useServerConfig";
import {
  getNightscoutDirectionLabel,
  getNightscoutDirectionSymbol,
  isBgInTargetRange
} from "../services/nightscout";
import type { NightscoutRangeHours } from "../types";
import { formatMealTimestamp, formatTimeSince, subtractHours } from "../utils/date";

const RANGE_OPTIONS: NightscoutRangeHours[] = [3, 6, 12, 24];

function rangeButtonClasses(isActive: boolean) {
  return [
    "rounded-full px-4 py-2 text-sm font-medium transition",
    isActive
      ? "bg-slate-950 text-white"
      : "border border-slate-200 bg-white text-slate-700 hover:border-teal-300 hover:text-teal-900"
  ].join(" ");
}

export default function BGView() {
  const { config: serverConfig, isLoading: isLoadingServerConfig } = useServerConfig();
  const isOnline = useOnlineStatus();
  const mealHistory = useMealHistory();
  const [rangeHours, setRangeHours] = useState<NightscoutRangeHours>(6);
  const { currentEntry, entries, error, isConfigured, isLoading, lastUpdatedAt, refresh } = useNightscout({
    enabled: serverConfig?.integrations.nightscout.configured ?? false,
    rangeHours
  });

  const now = new Date();
  const rangeStart = subtractHours(now, rangeHours);
  const mealsInRange = (mealHistory ?? [])
    .filter((meal) => meal.timestamp >= rangeStart && meal.timestamp <= now)
    .sort((left, right) => left.timestamp.getTime() - right.timestamp.getTime());
  const isCurrentBgInTarget = currentEntry ? isBgInTargetRange(currentEntry.sgv) : null;
  const currentBgStatus = currentEntry
    ? currentEntry.sgv < 70
      ? "Low"
      : currentEntry.sgv > 180
        ? "High"
        : "In target"
    : "No reading";

  return (
    <div className="space-y-6">
      <section className="rounded-[1.75rem] border border-white/70 bg-white/85 p-6 shadow-[0_18px_45px_-32px_rgba(15,23,42,0.55)]">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <h2 className="text-2xl font-semibold text-slate-900">BG / CGM</h2>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
              Nightscout readings are plotted with a 70-180 mg/dL target band and meal markers from the local meal
              log. The chart stays inactive until Nightscout is configured on the server.
            </p>
          </div>
          <div className="flex gap-3">
            <button
              className="inline-flex items-center justify-center rounded-full border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-60"
              disabled={!isConfigured || !isOnline || isLoading}
              onClick={() => refresh()}
              type="button"
            >
              {isLoading ? "Refreshing..." : "Refresh"}
            </button>
            <Link
              className="inline-flex items-center justify-center rounded-full bg-slate-950 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-slate-800"
              to="/settings"
            >
              Integration status
            </Link>
          </div>
        </div>
      </section>

      {!isConfigured ? (
        <section className="rounded-[1.75rem] border border-dashed border-amber-300 bg-amber-50/90 p-6 text-sm leading-6 text-amber-900">
          {isLoadingServerConfig
            ? "Checking server integration status."
            : "Configure Nightscout on the server, then return here to load current BG readings and chart history."}
        </section>
      ) : (
        <>
          {!isOnline ? (
            <section className="rounded-[1.75rem] border border-amber-200 bg-amber-50/90 p-6 text-sm leading-6 text-amber-900">
              You are offline. Nightscout refresh is paused until the connection returns.
            </section>
          ) : null}

          <section className="grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_repeat(3,minmax(0,1fr))]">
            <article className="rounded-[1.75rem] bg-slate-950 px-6 py-6 text-white shadow-[0_28px_70px_-38px_rgba(15,23,42,0.85)]">
              <p className="text-sm uppercase tracking-[0.16em] text-teal-200">Current BG</p>
              {currentEntry ? (
                <>
                  <div className="mt-3 flex items-end gap-3">
                    <p className="text-5xl font-semibold tracking-tight">{currentEntry.sgv}</p>
                    <div className="pb-1">
                      <p className="text-2xl font-semibold text-teal-200">
                        {getNightscoutDirectionSymbol(currentEntry.direction)}
                      </p>
                      <p className="text-xs uppercase tracking-[0.12em] text-slate-300">
                        {getNightscoutDirectionLabel(currentEntry.direction)}
                      </p>
                    </div>
                  </div>
                  <p className="mt-3 text-sm text-slate-300">
                    {currentBgStatus} • {formatTimeSince(currentEntry.date)} • {formatMealTimestamp(currentEntry.date)}
                  </p>
                </>
              ) : (
                <p className="mt-4 text-sm text-slate-300">
                  {isLoading ? "Loading current Nightscout reading..." : "No SGV reading returned for this range yet."}
                </p>
              )}
            </article>

            <article className="rounded-[1.75rem] border border-white/70 bg-white/85 p-5 shadow-[0_18px_45px_-32px_rgba(15,23,42,0.55)]">
              <p className="text-sm uppercase tracking-[0.16em] text-slate-500">Target status</p>
              <p className="mt-3 text-3xl font-semibold text-slate-950">{currentBgStatus}</p>
              <p className="mt-2 text-sm text-slate-600">
                {isCurrentBgInTarget === null
                  ? "Waiting for Nightscout data."
                  : isCurrentBgInTarget
                    ? "The latest reading is inside the 70-180 mg/dL target range."
                    : "The latest reading is outside the target range."}
              </p>
            </article>

            <article className="rounded-[1.75rem] border border-white/70 bg-white/85 p-5 shadow-[0_18px_45px_-32px_rgba(15,23,42,0.55)]">
              <p className="text-sm uppercase tracking-[0.16em] text-slate-500">Last sync</p>
              <p className="mt-3 text-3xl font-semibold text-slate-950">
                {lastUpdatedAt ? formatTimeSince(lastUpdatedAt) : "Not yet"}
              </p>
              <p className="mt-2 text-sm text-slate-600">
                {lastUpdatedAt ? formatMealTimestamp(lastUpdatedAt) : "No successful Nightscout sync has completed."}
              </p>
            </article>

            <article className="rounded-[1.75rem] border border-white/70 bg-white/85 p-5 shadow-[0_18px_45px_-32px_rgba(15,23,42,0.55)]">
              <p className="text-sm uppercase tracking-[0.16em] text-slate-500">Window</p>
              <p className="mt-3 text-3xl font-semibold text-slate-950">{rangeHours}h</p>
              <p className="mt-2 text-sm text-slate-600">
                {entries.length} reading(s) and {mealsInRange.length} meal marker(s) in the selected range.
              </p>
            </article>
          </section>

          <section className="rounded-[1.75rem] border border-white/70 bg-white/90 p-6 shadow-[0_18px_45px_-32px_rgba(15,23,42,0.55)]">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <h3 className="text-lg font-semibold text-slate-900">History range</h3>
                <p className="mt-1 text-sm leading-6 text-slate-600">
                  Switch between 3, 6, 12, and 24 hours. Meal markers use locally saved meal timestamps.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {RANGE_OPTIONS.map((option) => (
                  <button
                    key={option}
                    className={rangeButtonClasses(option === rangeHours)}
                    onClick={() => setRangeHours(option)}
                    type="button"
                  >
                    {option}h
                  </button>
                ))}
              </div>
            </div>

            {error ? (
              <div className="mt-5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                {error}
              </div>
            ) : null}

            {entries.length > 0 ? (
              <div className="mt-5 space-y-4">
                <BGChart entries={entries} meals={mealsInRange} />
                <div className="flex flex-wrap gap-3 text-xs font-medium uppercase tracking-[0.12em] text-slate-500">
                  <span className="rounded-full bg-emerald-100 px-3 py-1 text-emerald-900">Target range 70-180 mg/dL</span>
                  <span className="rounded-full bg-amber-100 px-3 py-1 text-amber-900">Meal markers from local logs</span>
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-slate-700">Nightscout SGV line</span>
                </div>
              </div>
            ) : !isLoading ? (
              <div className="mt-5 rounded-[1.75rem] border border-dashed border-slate-300 bg-white/70 p-6 text-sm leading-6 text-slate-500">
                No SGV entries were returned for the selected range. Check the server Nightscout configuration and
                data availability.
              </div>
            ) : (
              <div className="mt-5 rounded-[1.75rem] border border-dashed border-slate-300 bg-white/70 p-6 text-sm text-slate-500">
                Loading Nightscout readings...
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
