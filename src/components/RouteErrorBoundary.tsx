import { Link, isRouteErrorResponse, useRouteError } from "react-router-dom";

export default function RouteErrorBoundary() {
  const error = useRouteError();

  let title = "Something went wrong";
  let description = "The app hit an unexpected error while rendering this screen.";

  if (isRouteErrorResponse(error)) {
    title = `${error.status} ${error.statusText}`;
    description =
      typeof error.data === "string" && error.data.trim()
        ? error.data
        : "The requested screen could not be loaded.";
  } else if (error instanceof Error && error.message.trim()) {
    description = error.message;
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-3xl items-center px-4 py-10 sm:px-6">
      <section className="w-full rounded-[2rem] border border-rose-200 bg-white/95 p-8 shadow-[0_28px_70px_-38px_rgba(15,23,42,0.28)]">
        <p className="text-sm uppercase tracking-[0.2em] text-rose-700">Application error</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-slate-950">{title}</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600">{description}</p>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <Link
            className="inline-flex items-center justify-center rounded-full bg-slate-950 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800"
            to="/"
          >
            Back to dashboard
          </Link>
          <button
            className="inline-flex items-center justify-center rounded-full border border-slate-300 px-5 py-3 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
            onClick={() => window.location.reload()}
            type="button"
          >
            Reload app
          </button>
        </div>
      </section>
    </main>
  );
}
