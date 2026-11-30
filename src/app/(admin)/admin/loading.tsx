/** Same shape as the users page (title, sticky search, one card of rows), so nothing jumps. */
function Block({ className }: { className: string }) {
  return <div className={`animate-pulse rounded-xl bg-muted ${className}`} />;
}

export default function AdminLoading() {
  return (
    <div className="space-y-4" role="status" aria-label="Loading users">
      <div className="space-y-2">
        <Block className="h-6 w-20" />
        <Block className="h-4 w-full max-w-sm" />
      </div>
      <div className="space-y-2 py-2 lg:flex lg:items-center lg:gap-4 lg:space-y-0">
        <Block className="h-11 w-full lg:max-w-md" />
        <div className="flex gap-1.5 lg:ml-auto">
          <Block className="h-11 w-16 rounded-full lg:h-9" />
          <Block className="h-11 w-20 rounded-full lg:h-9" />
          <Block className="h-11 w-24 rounded-full lg:h-9" />
        </div>
      </div>
      <Block className="h-3 w-24" />
      <div className="divide-y divide-border/60 overflow-hidden rounded-xl border border-border/60 bg-card">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="flex min-h-14 items-center gap-3 px-3 py-2.5 lg:px-4">
            <Block className="h-8 w-8 shrink-0 rounded-full" />
            <div className="min-w-0 flex-1 space-y-1.5">
              <Block className="h-3.5 w-2/5" />
              <Block className="h-3 w-3/5" />
            </div>
            <Block className="hidden h-3.5 w-16 lg:block" />
            <Block className="hidden h-3.5 w-10 lg:block" />
            <Block className="hidden h-3.5 w-24 lg:block" />
          </div>
        ))}
      </div>
    </div>
  );
}
