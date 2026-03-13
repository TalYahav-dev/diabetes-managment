import { Link } from "react-router-dom";

import MealCard from "../components/MealCard";
import { useTodayMeals } from "../hooks/useMeals";
import { useNightscout } from "../hooks/useNightscout";
import { useServerConfig } from "../hooks/useServerConfig";
import { getNightscoutDirectionSymbol } from "../services/nightscout";
import { formatTimeSince } from "../utils/date";

export default function Dashboard() {
  const meals = useTodayMeals();
  const { config: serverConfig, isLoading: isLoadingServerConfig } = useServerConfig();
  const { currentEntry, error: bgError, isConfigured: isNightscoutConfigured, isLoading: isNightscoutLoading } =
    useNightscout({
      enabled: serverConfig?.integrations.nightscout.configured ?? false,
      rangeHours: 6
    });
  const totalCarbs = meals?.reduce((sum, meal) => sum + meal.carbsFinal, 0) ?? 0;
  const aiEstimatedMeals = meals?.filter((meal) => meal.carbsEstimated !== null).length ?? 0;

  return (
    <div className="space-y-6">
      <section className="rounded-[2rem] bg-slate-950 px-6 py-8 text-white shadow-[0_28px_70px_-38px_rgba(15,23,42,0.85)]">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm uppercase tracking-[0.24em] text-teal-200">Today</p>
            <h2 className="mt-2 max-w-lg text-3xl font-semibold tracking-tight">
              Fast local logging for meals and carb totals.
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-300">
              Meals, meal photos, food-based carb rollups, OpenAI photo estimates, and Nightscout BG snapshots now
              live in the same local-first workflow.
            </p>
          </div>
          <Link
            className="inline-flex items-center justify-center rounded-full bg-teal-400 px-5 py-3 text-sm font-semibold text-slate-950 transition hover:bg-teal-300"
            to="/meals/new"
          >
            Log meal
          </Link>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <article className="rounded-[1.75rem] border border-white/70 bg-white/85 p-5 shadow-[0_18px_45px_-32px_rgba(15,23,42,0.55)]">
          <p className="text-sm uppercase tracking-[0.16em] text-slate-500">Daily carbs</p>
          <p className="mt-3 text-4xl font-semibold text-slate-950">{totalCarbs.toFixed(1)} g</p>
          <p className="mt-2 text-sm text-slate-600">Confirmed carbs from meals logged today.</p>
        </article>
        <article className="rounded-[1.75rem] border border-white/70 bg-white/85 p-5 shadow-[0_18px_45px_-32px_rgba(15,23,42,0.55)]">
          <p className="text-sm uppercase tracking-[0.16em] text-slate-500">Meals logged</p>
          <p className="mt-3 text-4xl font-semibold text-slate-950">{meals?.length ?? 0}</p>
          <p className="mt-2 text-sm text-slate-600">Chronological list with edit support from the history view.</p>
        </article>
        <article className="rounded-[1.75rem] border border-white/70 bg-white/85 p-5 shadow-[0_18px_45px_-32px_rgba(15,23,42,0.55)] sm:col-span-2 xl:col-span-1">
          <p className="text-sm uppercase tracking-[0.16em] text-slate-500">AI-assisted meals</p>
          <p className="mt-3 text-4xl font-semibold text-slate-950">{aiEstimatedMeals}</p>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            {aiEstimatedMeals > 0
              ? "Meals with a saved OpenAI photo estimate now show their AI total in history alongside the confirmed carbs."
              : "No AI estimate saved today yet. Capture a meal photo and run OpenAI estimation from the meal form."}
          </p>
        </article>
        <article className="rounded-[1.75rem] border border-white/70 bg-white/85 p-5 shadow-[0_18px_45px_-32px_rgba(15,23,42,0.55)] sm:col-span-2 xl:col-span-3">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="text-sm uppercase tracking-[0.16em] text-slate-500">Current BG</p>
              {!isNightscoutConfigured ? (
                <>
                  <p className="mt-3 text-2xl font-semibold text-slate-950">
                    {isLoadingServerConfig ? "Checking Nightscout..." : "Nightscout not configured"}
                  </p>
                  <p className="mt-2 text-sm leading-6 text-slate-600">
                    {isLoadingServerConfig
                      ? "Loading server integration status."
                      : "Configure Nightscout on the server to show the latest BG here and unlock the full `/bg` chart view."}
                  </p>
                </>
              ) : currentEntry ? (
                <>
                  <div className="mt-3 flex items-end gap-3">
                    <p className="text-4xl font-semibold text-slate-950">{currentEntry.sgv}</p>
                    <div className="pb-1">
                      <p className="text-xl font-semibold text-teal-800">
                        {getNightscoutDirectionSymbol(currentEntry.direction)}
                      </p>
                      <p className="text-xs uppercase tracking-[0.12em] text-slate-400">mg/dL</p>
                    </div>
                  </div>
                  <p className="mt-2 text-sm text-slate-600">
                    {formatTimeSince(currentEntry.date)}
                    {bgError ? ` • ${bgError}` : null}
                  </p>
                </>
              ) : (
                <>
                  <p className="mt-3 text-2xl font-semibold text-slate-950">
                    {isNightscoutLoading ? "Loading Nightscout..." : "No reading yet"}
                  </p>
                  <p className="mt-2 text-sm leading-6 text-slate-600">
                    {bgError ?? "Once data arrives, the latest BG and trend arrow will show here."}
                  </p>
                </>
              )}
            </div>
            <div className="flex gap-3">
              <Link
                className="inline-flex items-center justify-center rounded-full border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-white"
                to="/settings"
              >
                Settings
              </Link>
              <Link
                className="inline-flex items-center justify-center rounded-full bg-slate-950 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-slate-800"
                to="/bg"
              >
                Full BG view
              </Link>
            </div>
          </div>
        </article>
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold text-slate-900">Today&apos;s meals</h2>
          <Link className="text-sm font-medium text-teal-700 hover:text-teal-900" to="/meals">
            View full history
          </Link>
        </div>

        {meals === undefined ? (
          <div className="rounded-[1.75rem] border border-dashed border-slate-300 bg-white/70 p-6 text-sm text-slate-500">
            Loading meals...
          </div>
        ) : meals.length === 0 ? (
          <div className="rounded-[1.75rem] border border-dashed border-slate-300 bg-white/70 p-6 text-sm leading-6 text-slate-500">
            No meals logged today. Start with breakfast, lunch, dinner, or a correction snack from the log meal form.
          </div>
        ) : (
          <div className="space-y-4">
            {meals.map((meal) => (
              <MealCard key={meal.id} meal={meal} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
