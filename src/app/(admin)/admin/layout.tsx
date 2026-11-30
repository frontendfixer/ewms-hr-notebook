import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getSession } from "@/lib/auth-server";
import { LogoTile } from "@/components/brand/logo";
import { SessionKeepAlive } from "@/components/auth/session-keep-alive";

export const metadata = { title: "Admin" };

// No auth check here: a layout isn't re-run on client navigation. Each page and
// action under /admin calls requireAdmin() itself. The session is read only to
// keep it alive while an admin works here, as the app shell does.
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  return (
    <div className="min-h-dvh">
      {session?.user && <SessionKeepAlive email={session.user.email} />}
      <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-border/60 bg-background/95 px-4 pb-3 pt-[calc(0.75rem+env(safe-area-inset-top))] backdrop-blur">
        <LogoTile size="sm" />
        <span className="text-sm font-semibold">Admin</span>
        <Link
          href="/home"
          className="ml-auto inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden />
          Back to app
        </Link>
      </header>
      <main className="mx-auto w-full min-w-0 max-w-3xl p-4 pb-16">{children}</main>
    </div>
  );
}
