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
      <section className="rounded-[2.5rem] bg-gradient-to-br from-[#c4b5fd] via-[#a78bfa] to-[#8b5cf6] px-6 py-8 text-white clay-lg">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm uppercase tracking-[0.24em] font-bold text-white/80">Today</p>
            <h2 className="mt-2 max-w-lg text-3xl font-extrabold tracking-tight">
              Fast local logging for meals and carb totals.
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-white/75">
              Meals, meal photos, food-based carb rollups, OpenAI photo estimates, and Nightscout BG snapshots now
              live in the same local-first workflow.
            </p>
          </div>
          <Link
            className="inline-flex items-center justify-center rounded-full bg-white/25 px-5 py-3 text-sm font-bold text-white backdrop-blur clay-btn hover:bg-white/35"
            to="/meals/new"
          >
            Log meal
          </Link>
        </div>
      </section>

      <section className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        <article className="rounded-[2rem] bg-[#f5f0fa] p-5 clay">
          <p className="text-sm uppercase tracking-[0.16em] font-bold text-[#8b7fa8]">Daily carbs</p>
          <p className="mt-3 text-4xl font-extrabold text-[#3d3252]">{totalCarbs.toFixed(1)} g</p>
          <p className="mt-2 text-sm text-[#7b6f96]">Confirmed carbs from meals logged today.</p>
        </article>
        <article className="rounded-[2rem] bg-[#f5f0fa] p-5 clay">
          <p className="text-sm uppercase tracking-[0.16em] font-bold text-[#8b7fa8]">Meals logged</p>
          <p className="mt-3 text-4xl font-extrabold text-[#3d3252]">{meals?.length ?? 0}</p>
          <p className="mt-2 text-sm text-[#7b6f96]">Chronological list with edit support from the history view.</p>
        </article>
        <article className="rounded-[2rem] bg-[#f5f0fa] p-5 clay sm:col-span-2 xl:col-span-1">
          <p className="text-sm uppercase tracking-[0.16em] font-bold text-[#8b7fa8]">AI-assisted meals</p>
          <p className="mt-3 text-4xl font-extrabold text-[#3d3252]">{aiEstimatedMeals}</p>
          <p className="mt-2 text-sm leading-6 text-[#7b6f96]">
            {aiEstimatedMeals > 0
              ? "Meals with a saved OpenAI photo estimate now show their AI total in history alongside the confirmed carbs."
              : "No AI estimate saved today yet. Capture a meal photo and run OpenAI estimation from the meal form."}
          </p>
        </article>
        <article className="rounded-[2rem] bg-[#f5f0fa] p-5 clay sm:col-span-2 xl:col-span-3">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="text-sm uppercase tracking-[0.16em] font-bold text-[#8b7fa8]">Current BG</p>
              {!isNightscoutConfigured ? (
                <>
                  <p className="mt-3 text-2xl font-bold text-[#3d3252]">
                    {isLoadingServerConfig ? "Checking Nightscout..." : "Nightscout not configured"}
                  </p>
                  <p className="mt-2 text-sm leading-6 text-[#7b6f96]">
                    {isLoadingServerConfig
                      ? "Loading server integration status."
                      : "Configure Nightscout on the server to show the latest BG here and unlock the full `/bg` chart view."}
                  </p>
                </>
              ) : currentEntry ? (
                <>
                  <div className="mt-3 flex items-end gap-3">
                    <p className="text-4xl font-extrabold text-[#3d3252]">{currentEntry.sgv}</p>
                    <div className="pb-1">
                      <p className="text-xl font-bold text-[#8b5cf6]">
                        {getNightscoutDirectionSymbol(currentEntry.direction)}
                      </p>
                      <p className="text-xs uppercase tracking-[0.12em] font-bold text-[#a99bc2]">mg/dL</p>
                    </div>
                  </div>
                  <p className="mt-2 text-sm text-[#7b6f96]">
                    {formatTimeSince(currentEntry.date)}
                    {bgError ? ` • ${bgError}` : null}
                  </p>
                </>
              ) : (
                <>
                  <p className="mt-3 text-2xl font-bold text-[#3d3252]">
                    {isNightscoutLoading ? "Loading Nightscout..." : "No reading yet"}
                  </p>
                  <p className="mt-2 text-sm leading-6 text-[#7b6f96]">
                    {bgError ?? "Once data arrives, the latest BG and trend arrow will show here."}
                  </p>
                </>
              )}
            </div>
            <div className="flex gap-3">
              <Link
                className="inline-flex items-center justify-center rounded-full bg-[#ede8f5] px-4 py-2.5 text-sm font-bold text-[#6b5f83] clay-btn hover:bg-[#f5f0fa]"
                to="/settings"
              >
                Settings
              </Link>
              <Link
                className="inline-flex items-center justify-center rounded-full bg-[#8b5cf6] px-4 py-2.5 text-sm font-bold text-white clay-btn hover:bg-[#7c3aed]"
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
          <h2 className="text-xl font-bold text-[#3d3252]">Today&apos;s meals</h2>
          <Link className="text-sm font-bold text-[#8b5cf6] hover:text-[#7c3aed]" to="/meals">
            View full history
          </Link>
        </div>

        {meals === undefined ? (
          <div className="rounded-[2rem] bg-[#ede8f5] p-6 text-sm text-[#8b7fa8] clay-inset">
            Loading meals...
          </div>
        ) : meals.length === 0 ? (
          <div className="rounded-[2rem] bg-[#ede8f5] p-6 text-sm leading-6 text-[#8b7fa8] clay-inset">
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
