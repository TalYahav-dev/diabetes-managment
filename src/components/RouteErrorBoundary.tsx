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
      <section className="w-full rounded-[2.5rem] bg-[#f5f0fa] p-8 clay-lg">
        <p className="text-sm uppercase tracking-[0.2em] font-bold text-[#be123c]">Application error</p>
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-[#3d3252]">{title}</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-[#7b6f96]">{description}</p>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <Link
            className="inline-flex items-center justify-center rounded-full bg-[#8b5cf6] px-5 py-3 text-sm font-bold text-white clay-btn hover:bg-[#7c3aed]"
            to="/"
          >
            Back to dashboard
          </Link>
          <button
            className="inline-flex items-center justify-center rounded-full bg-[#ede8f5] px-5 py-3 text-sm font-bold text-[#6b5f83] clay-btn hover:bg-[#f5f0fa]"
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
