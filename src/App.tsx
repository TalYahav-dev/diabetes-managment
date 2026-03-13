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
      <header className="sticky top-0 z-20 border-b border-white/70 bg-white/75 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div>
            <p className="text-xs uppercase tracking-[0.24em] text-teal-700">Diabetes meal tracker</p>
            <h1 className="mt-1 text-lg font-semibold text-slate-950">
              <Link to="/">Personal carb logging PWA</Link>
            </h1>
          </div>
          <div className="flex items-center gap-3">
            <span
              className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-medium uppercase tracking-[0.14em] ${
                isOnline
                  ? "border border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border border-amber-200 bg-amber-50 text-amber-800"
              }`}
            >
              {isOnline ? "Online" : "Offline"}
            </span>
            <Link
              className="inline-flex items-center justify-center rounded-full bg-slate-950 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800"
              to="/meals/new"
            >
              New meal
            </Link>
          </div>
        </div>
      </header>

      {!isOnline ? (
        <div className="border-b border-amber-200 bg-amber-50">
          <div className="mx-auto max-w-5xl px-4 py-3 text-sm text-amber-900 sm:px-6">
            Offline mode is active. Meal logging, reminders, history, and export/import still work locally. Food
            search, OpenAI estimation, and Nightscout refresh need a connection.
          </div>
        </div>
      ) : null}

      {showPwaMessage ? (
        <div className="border-b border-teal-200 bg-teal-50">
          <div className="mx-auto flex max-w-5xl flex-col gap-3 px-4 py-3 text-sm text-teal-950 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <p>{offlineReady ? "App is ready for offline use." : "A newer version is available."}</p>
            <div className="flex gap-3">
              {needRefresh ? (
                <button
                  className="rounded-full bg-teal-700 px-4 py-2 font-medium text-white transition hover:bg-teal-800"
                  onClick={() => void updateServiceWorker(true)}
                  type="button"
                >
                  Reload
                </button>
              ) : null}
              <button
                className="rounded-full border border-teal-300 px-4 py-2 font-medium text-teal-900 transition hover:bg-white"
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
