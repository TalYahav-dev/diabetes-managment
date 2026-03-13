import type { Meal } from "../types";
import MealCard from "../components/MealCard";
import { deleteMeal, useMealHistory } from "../hooks/useMeals";
import { formatDayLabel } from "../utils/date";

function groupMealsByDay(meals: Meal[]) {
  return meals.reduce<Map<string, Meal[]>>((groups, meal) => {
    const key = new Date(meal.timestamp).toDateString();
    const existingGroup = groups.get(key) ?? [];
    existingGroup.push(meal);
    groups.set(key, existingGroup);
    return groups;
  }, new Map<string, Meal[]>());
}

export default function MealHistory() {
  const meals = useMealHistory();

  async function handleDelete(meal: Meal) {
    const confirmed = window.confirm(`Delete "${meal.description}" from meal history?`);
    if (!confirmed) {
      return;
    }

    await deleteMeal(meal.id);
  }

  if (meals === undefined) {
    return (
      <div className="rounded-[1.75rem] border border-dashed border-slate-300 bg-white/70 p-6 text-sm text-slate-500">
        Loading meal history...
      </div>
    );
  }

  if (meals.length === 0) {
    return (
      <div className="rounded-[1.75rem] border border-dashed border-slate-300 bg-white/70 p-6 text-sm leading-6 text-slate-500">
        No meals saved yet. Add the first meal from the dashboard to build your history.
      </div>
    );
  }

  const groupedMeals = Array.from(groupMealsByDay(meals).entries());

  return (
    <div className="space-y-6">
      <section className="rounded-[1.75rem] border border-white/70 bg-white/85 p-6 shadow-[0_18px_45px_-32px_rgba(15,23,42,0.55)]">
        <h2 className="text-xl font-semibold text-slate-900">Meal history</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
          Meals are grouped by day and stored locally in IndexedDB. Delete also clears linked future meal-food records.
        </p>
      </section>

      {groupedMeals.map(([dayKey, dayMeals]) => (
        <section key={dayKey} className="space-y-4">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h3 className="text-lg font-semibold text-slate-900">{formatDayLabel(dayMeals[0].timestamp)}</h3>
              <p className="text-sm text-slate-500">{dayMeals.length} meal(s)</p>
            </div>
            <p className="text-sm font-medium text-slate-500">
              {dayMeals.reduce((sum, meal) => sum + meal.carbsFinal, 0).toFixed(1)} g total
            </p>
          </div>
          <div className="space-y-4">
            {dayMeals.map((meal) => (
              <MealCard key={meal.id} meal={meal} onDelete={handleDelete} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

