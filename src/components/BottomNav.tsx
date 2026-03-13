import { NavLink } from "react-router-dom";

const navItems = [
  { label: "Dashboard", to: "/" },
  { label: "BG", to: "/bg" },
  { label: "History", to: "/meals" },
  { label: "Foods", to: "/foods" },
  { label: "Settings", to: "/settings" }
] as const;

function linkClasses(isActive: boolean) {
  return [
    "flex min-w-0 flex-1 items-center justify-center rounded-2xl px-3 py-3 text-sm font-medium transition",
    isActive ? "bg-teal-700 text-white shadow-sm" : "text-slate-600 hover:bg-white/80 hover:text-slate-900"
  ].join(" ");
}

export default function BottomNav() {
  return (
    <nav
      aria-label="Primary"
      className="sticky bottom-0 z-20 border-t border-white/70 bg-white/85 px-4 pb-[calc(env(safe-area-inset-bottom)+1rem)] pt-3 backdrop-blur"
    >
      <div className="mx-auto flex max-w-5xl gap-2 rounded-[1.75rem] bg-slate-100/70 p-2">
        {navItems.map((item) => (
          <NavLink key={item.to} className={({ isActive }) => linkClasses(isActive)} end={item.to === "/"} to={item.to}>
            {item.label}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
