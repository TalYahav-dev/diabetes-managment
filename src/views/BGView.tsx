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
    "rounded-full px-4 py-2 text-sm font-bold transition",
    isActive
      ? "bg-[#8b5cf6] text-white shadow-[inset_2px_2px_4px_rgba(100,50,200,0.3),inset_-2px_-2px_4px_rgba(180,160,255,0.4)]"
      : "bg-[#ede8f5] text-[#6b5f83] clay-btn hover:bg-[#f5f0fa]"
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
      <section className="rounded-[2rem] bg-[#f5f0fa] p-6 clay">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <h2 className="text-2xl font-bold text-[#3d3252]">BG / CGM</h2>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-[#7b6f96]">
              Nightscout readings are plotted with a 70-180 mg/dL target band and meal markers from the local meal
              log. The chart stays inactive until Nightscout is configured on the server.
            </p>
          </div>
          <div className="flex gap-3">
            <button
              className="inline-flex items-center justify-center rounded-full bg-[#ede8f5] px-4 py-2.5 text-sm font-bold text-[#6b5f83] clay-btn hover:bg-[#f5f0fa] disabled:cursor-not-allowed"
              disabled={!isConfigured || !isOnline || isLoading}
              onClick={() => refresh()}
              type="button"
            >
              {isLoading ? "Refreshing..." : "Refresh"}
            </button>
            <Link
              className="inline-flex items-center justify-center rounded-full bg-[#8b5cf6] px-4 py-2.5 text-sm font-bold text-white clay-btn hover:bg-[#7c3aed]"
              to="/settings"
            >
              Integration status
            </Link>
          </div>
        </div>
      </section>

      {!isConfigured ? (
        <section className="rounded-[2rem] bg-[#fef3c7]/70 p-6 text-sm leading-6 font-medium text-[#92400e] clay-inset">
          {isLoadingServerConfig
            ? "Checking server integration status."
            : "Configure Nightscout on the server, then return here to load current BG readings and chart history."}
        </section>
      ) : (
        <>
          {!isOnline ? (
            <section className="rounded-[2rem] bg-[#fef3c7]/70 p-6 text-sm leading-6 font-medium text-[#92400e] clay-inset">
              You are offline. Nightscout refresh is paused until the connection returns.
            </section>
          ) : null}

          <section className="grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_repeat(3,minmax(0,1fr))]">
            <article className="rounded-[2.5rem] bg-gradient-to-br from-[#fbcfe8] via-[#f9a8d4] to-[#f472b6] px-6 py-6 text-white clay-lg">
              <p className="text-sm uppercase tracking-[0.16em] font-bold text-white/80">Current BG</p>
              {currentEntry ? (
                <>
                  <div className="mt-3 flex items-end gap-3">
                    <p className="text-5xl font-extrabold tracking-tight">{currentEntry.sgv}</p>
                    <div className="pb-1">
                      <p className="text-2xl font-bold text-white/90">
                        {getNightscoutDirectionSymbol(currentEntry.direction)}
                      </p>
                      <p className="text-xs uppercase tracking-[0.12em] font-bold text-white/70">
                        {getNightscoutDirectionLabel(currentEntry.direction)}
                      </p>
                    </div>
                  </div>
                  <p className="mt-3 text-sm text-white/75">
                    {currentBgStatus} • {formatTimeSince(currentEntry.date)} • {formatMealTimestamp(currentEntry.date)}
                  </p>
                </>
              ) : (
                <p className="mt-4 text-sm text-white/75">
                  {isLoading ? "Loading current Nightscout reading..." : "No SGV reading returned for this range yet."}
                </p>
              )}
            </article>

            <article className="rounded-[2rem] bg-[#f5f0fa] p-5 clay">
              <p className="text-sm uppercase tracking-[0.16em] font-bold text-[#8b7fa8]">Target status</p>
              <p className="mt-3 text-3xl font-extrabold text-[#3d3252]">{currentBgStatus}</p>
              <p className="mt-2 text-sm text-[#7b6f96]">
                {isCurrentBgInTarget === null
                  ? "Waiting for Nightscout data."
                  : isCurrentBgInTarget
                    ? "The latest reading is inside the 70-180 mg/dL target range."
                    : "The latest reading is outside the target range."}
              </p>
            </article>

            <article className="rounded-[2rem] bg-[#f5f0fa] p-5 clay">
              <p className="text-sm uppercase tracking-[0.16em] font-bold text-[#8b7fa8]">Last sync</p>
              <p className="mt-3 text-3xl font-extrabold text-[#3d3252]">
                {lastUpdatedAt ? formatTimeSince(lastUpdatedAt) : "Not yet"}
              </p>
              <p className="mt-2 text-sm text-[#7b6f96]">
                {lastUpdatedAt ? formatMealTimestamp(lastUpdatedAt) : "No successful Nightscout sync has completed."}
              </p>
            </article>

            <article className="rounded-[2rem] bg-[#f5f0fa] p-5 clay">
              <p className="text-sm uppercase tracking-[0.16em] font-bold text-[#8b7fa8]">Window</p>
              <p className="mt-3 text-3xl font-extrabold text-[#3d3252]">{rangeHours}h</p>
              <p className="mt-2 text-sm text-[#7b6f96]">
                {entries.length} reading(s) and {mealsInRange.length} meal marker(s) in the selected range.
              </p>
            </article>
          </section>

          <section className="rounded-[2rem] bg-[#f5f0fa] p-6 clay">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <h3 className="text-lg font-bold text-[#3d3252]">History range</h3>
                <p className="mt-1 text-sm leading-6 text-[#7b6f96]">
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
              <div className="mt-5 rounded-2xl bg-[#ffe4e6] px-4 py-3 text-sm font-medium text-[#be123c] clay-inset">
                {error}
              </div>
            ) : null}

            {entries.length > 0 ? (
              <div className="mt-5 space-y-4">
                <BGChart entries={entries} meals={mealsInRange} />
                <div className="flex flex-wrap gap-3 text-xs font-bold uppercase tracking-[0.12em] text-[#8b7fa8]">
                  <span className="rounded-full bg-[#d1fae5] px-3 py-1 text-[#065f46] clay-tag">Target range 70-180 mg/dL</span>
                  <span className="rounded-full bg-[#fef3c7] px-3 py-1 text-[#92400e] clay-tag">Meal markers from local logs</span>
                  <span className="rounded-full bg-[#ede8f5] px-3 py-1 text-[#6b5f83] clay-tag">Nightscout SGV line</span>
                </div>
              </div>
            ) : !isLoading ? (
              <div className="mt-5 rounded-[2rem] bg-[#ede8f5] p-6 text-sm leading-6 text-[#8b7fa8] clay-inset">
                No SGV entries were returned for the selected range. Check the server Nightscout configuration and
                data availability.
              </div>
            ) : (
              <div className="mt-5 rounded-[2rem] bg-[#ede8f5] p-6 text-sm text-[#8b7fa8] clay-inset">
                Loading Nightscout readings...
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
