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
    "flex min-w-0 flex-1 items-center justify-center rounded-2xl px-3 py-3 text-sm font-bold transition",
    isActive
      ? "bg-[#8b5cf6] text-white shadow-[inset_2px_2px_5px_rgba(100,50,200,0.3),inset_-2px_-2px_5px_rgba(180,160,255,0.4)]"
      : "text-[#6b5f83] hover:bg-[#f5f0fa] hover:text-[#3d3252]"
  ].join(" ");
}

export default function BottomNav() {
  return (
    <nav
      aria-label="Primary"
      className="sticky bottom-0 z-20 bg-[#f0e6f6]/80 px-4 pb-[calc(env(safe-area-inset-bottom)+1rem)] pt-3 backdrop-blur-lg"
    >
      <div className="mx-auto flex max-w-5xl gap-2 rounded-[2rem] bg-[#ede8f5] p-2 clay">
        {navItems.map((item) => (
          <NavLink key={item.to} className={({ isActive }) => linkClasses(isActive)} end={item.to === "/"} to={item.to}>
            {item.label}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
