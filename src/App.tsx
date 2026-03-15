import { useEffect } from "react";
import { Link, Outlet } from "react-router-dom";
import { useRegisterSW } from "virtual:pwa-register/react";

import BottomNav from "./components/BottomNav";
import { useNotifications } from "./hooks/useNotifications";
import { useOnlineStatus } from "./hooks/useOnlineStatus";
import { clearLegacyClientSecrets } from "./hooks/useSettings";

export default function App() {
  useNotifications({ scheduler: true });
  const isOnline = useOnlineStatus();
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker
  } = useRegisterSW();

  const showPwaMessage = needRefresh || offlineReady;

  useEffect(() => {
    void clearLegacyClientSecrets();
  }, []);

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 bg-[#f0e6f6]/80 backdrop-blur-lg clay-sm">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div>
            <p className="text-xs uppercase tracking-[0.24em] font-bold text-[#8b5cf6]">Diabetes meal tracker</p>
            <h1 className="mt-1 text-lg font-bold text-[#3d3252]">
              <Link to="/">Personal carb logging PWA</Link>
            </h1>
          </div>
          <div className="flex items-center gap-3">
            <span
              className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-bold uppercase tracking-[0.14em] clay-tag ${
                isOnline
                  ? "bg-[#d1fae5] text-[#065f46]"
                  : "bg-[#fef3c7] text-[#92400e]"
              }`}
            >
              {isOnline ? "Online" : "Offline"}
            </span>
            <Link
              className="inline-flex items-center justify-center rounded-full bg-[#8b5cf6] px-4 py-2 text-sm font-bold text-white clay-btn hover:bg-[#7c3aed]"
              to="/meals/new"
            >
              New meal
            </Link>
          </div>
        </div>
      </header>

      {!isOnline ? (
        <div className="bg-[#fef3c7]/80 clay-sm">
          <div className="mx-auto max-w-5xl px-4 py-3 text-sm font-medium text-[#92400e] sm:px-6">
            Offline mode is active. Meal logging, reminders, history, and export/import still work locally. Food
            search, OpenAI estimation, and Nightscout refresh need a connection.
          </div>
        </div>
      ) : null}

      {showPwaMessage ? (
        <div className="bg-[#ede9fe]/80 clay-sm">
          <div className="mx-auto flex max-w-5xl flex-col gap-3 px-4 py-3 text-sm font-medium text-[#4c1d95] sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <p>{offlineReady ? "App is ready for offline use." : "A newer version is available."}</p>
            <div className="flex gap-3">
              {needRefresh ? (
                <button
                  className="rounded-full bg-[#8b5cf6] px-4 py-2 font-bold text-white clay-btn hover:bg-[#7c3aed]"
                  onClick={() => void updateServiceWorker(true)}
                  type="button"
                >
                  Reload
                </button>
              ) : null}
              <button
                className="rounded-full bg-[#ede8f5] px-4 py-2 font-bold text-[#6b5f83] clay-btn hover:bg-[#f5f0fa]"
                onClick={() => {
                  setNeedRefresh(false);
                  setOfflineReady(false);
                }}
                type="button"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <main className="mx-auto max-w-5xl px-4 py-6 pb-[calc(env(safe-area-inset-bottom)+8rem)] sm:px-6 sm:py-8 sm:pb-8">
        <Outlet />
      </main>

      <BottomNav />
    </div>
  );
}
