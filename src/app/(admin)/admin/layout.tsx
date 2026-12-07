import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireAdmin } from "@/lib/auth-server";
import { LogoTile } from "@/components/brand/logo";
import { SessionKeepAlive } from "@/components/auth/session-keep-alive";
import { EnglishOnly } from "@/components/english-only";

export const metadata = { title: "Admin" };

// Admin is English only, whatever language the rest of the app is in: <EnglishOnly> pins the
// translation context and `lang`, and an ESLint rule (eslint.config.mjs) keeps `i18n` out of the
// admin files and the shared pieces they use.
// The check here is for the response status, not for security: the page's
// loading.tsx makes it stream, and a notFound() or redirect() thrown inside the
// stream arrives after a 200 has been sent. Running it above that boundary keeps
// real 404 and redirect responses. A layout isn't re-run on client navigation,
// so every page and action under /admin still calls requireAdmin() itself.
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  return (
    <EnglishOnly className="min-h-dvh overflow-x-clip [--admin-bar:3.5rem]">
      <SessionKeepAlive email={admin.email} />
      {/* Fixed height, so the page's sticky search can sit right under it. */}
      <header className="sticky top-0 z-30 h-[calc(var(--admin-bar)+env(safe-area-inset-top))] border-b border-border/60 bg-background/95 pt-[env(safe-area-inset-top)] backdrop-blur">
        <div className="mx-auto flex h-full w-full max-w-5xl items-center gap-3 px-4 lg:px-6">
          <LogoTile size="sm" />
          <span className="text-sm font-semibold">Admin</span>
          <Link
            href="/home"
            className="-mr-2 ml-auto inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
            Back to app
          </Link>
        </div>
      </header>
      <main className="mx-auto w-full min-w-0 max-w-5xl px-4 pb-16 pt-4 lg:px-6 lg:pt-6">
        {children}
      </main>
    </EnglishOnly>
  );
}
