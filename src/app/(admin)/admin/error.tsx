"use client";

import Link from "next/link";

// The admin console is English only (D1), so this page does not use the translations: the app-wide error
// page would show the member's language here.
export default function AdminError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 p-6 text-center">
      <h1 className="text-xl font-semibold">Something went wrong</h1>
      <p className="max-w-xs text-sm text-muted-foreground">
        The admin page could not be shown. Try again, or go back to the admin home.
      </p>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => retry()}
          className="rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground"
        >
          Try again
        </button>
        <Link href="/admin" className="rounded-lg border border-border px-3 py-2 text-sm font-medium">
          Admin home
        </Link>
      </div>
    </main>
  );
}
