export default function Loading() {
  return (
    <div className="wrap animate-pulse" aria-label="Loading">
      <div className="mb-4 h-4 w-32 rounded-full bg-ink/10" />
      <div className="mb-10 h-12 w-2/3 rounded-2xl bg-ink/10" />
      <div className="grid gap-6 md:grid-cols-2">
        <div className="h-72 rounded-2xl bg-ink/10" />
        <div className="h-72 rounded-2xl bg-ink/10" />
      </div>
    </div>
  );
}
