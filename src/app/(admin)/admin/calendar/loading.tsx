export default function CalendarLoading() {
  return (
    <div aria-label="Loading calendar" aria-busy="true" className="grid gap-6">
      <div className="h-16 animate-pulse rounded-lg bg-muted" />
      <div className="h-[34rem] animate-pulse rounded-xl bg-muted" />
    </div>
  );
}
