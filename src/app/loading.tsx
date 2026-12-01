export default function Loading() {
  return (
    <main
      aria-busy="true"
      aria-label="Loading page"
      className="site-container space-y-6 py-16"
    >
      <div className="h-8 w-40 animate-pulse rounded-full bg-secondary" />
      <div className="h-14 max-w-xl animate-pulse rounded-lg bg-secondary" />
      <div className="h-5 max-w-lg animate-pulse rounded-lg bg-secondary" />
      <div className="h-12 w-44 animate-pulse rounded-full bg-secondary" />
    </main>
  );
}
