import { WifiOff } from "lucide-react";
import { LogoTile } from "@/components/brand/logo";
import { OfflineReload } from "./offline-reload";

export const metadata = { title: "Offline" };

// Static on purpose: the service worker precaches one copy at install time, so it must not depend on
// the request (cookie, Accept-Language) that happened to trigger the install.
export const dynamic = "force-static";

// Precached by the service worker and shown when a page can't be loaded without a connection.
export default function OfflinePage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
      <LogoTile size="md" />
      <WifiOff className="size-8 text-muted-foreground" aria-hidden />
      <h1 className="text-xl font-semibold">You&apos;re offline</h1>
      <p className="max-w-xs text-sm text-muted-foreground">
        This page isn&apos;t available without a connection. It reloads by itself once you&apos;re back online.
      </p>
      <OfflineReload />
    </main>
  );
}
