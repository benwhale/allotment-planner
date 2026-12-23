/** Stands in until the tabs arrive with the shell (F0, third PR). */
export function Welcome() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 p-6">
      <img src="./icons/icon.svg" alt="" className="size-20" />
      <h1 className="text-title">Allotment Planner</h1>
      <p className="text-body text-ink-muted">
        The app is being built. The map, watering and planting screens will appear here as they are
        finished.
      </p>
      <a
        href="./design/concept.html"
        className="inline-flex min-h-12 items-center justify-center rounded-control bg-leaf px-4 font-semibold text-on-leaf"
      >
        See the design concept
      </a>
    </main>
  );
}
