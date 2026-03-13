import FoodSearchPanel from "../components/FoodSearchPanel";

export default function FoodSearch() {
  return (
    <div className="space-y-6">
      <section className="rounded-[1.75rem] border border-white/70 bg-white/85 p-6 shadow-[0_18px_45px_-32px_rgba(15,23,42,0.55)]">
        <h2 className="text-2xl font-semibold text-slate-900">Food search</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
          Search foods and inspect carb totals by portion. Open this panel from a meal to attach foods directly to
          the entry.
        </p>
      </section>

      <FoodSearchPanel
        description="Use this standalone view to inspect carb values. When opened from a meal form, the same search UI adds items directly to that meal."
      />
    </div>
  );
}
