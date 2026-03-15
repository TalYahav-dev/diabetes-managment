import FoodSearchPanel from "../components/FoodSearchPanel";

export default function FoodSearch() {
  return (
    <div className="space-y-6">
      <section className="rounded-[2rem] bg-[#f5f0fa] p-6 clay">
        <h2 className="text-2xl font-bold text-[#3d3252]">Food search</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-[#7b6f96]">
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
