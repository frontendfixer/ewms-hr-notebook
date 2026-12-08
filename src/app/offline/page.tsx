import { WifiOff } from "lucide-react";
import { LogoTile } from "@/components/brand/logo";
import { createI18n } from "@/i18n/translate";
import { en } from "@/i18n/messages/en";
import { hi } from "@/i18n/messages/hi";
import { OfflineReload } from "./offline-reload";

const english = createI18n("en", en).t;
const hindi = createI18n("hi", hi).t;

export const metadata = { title: `${english("offline.title")} · ${hindi("offline.title")}` };

// Static on purpose: the service worker precaches one copy at install time, so it must not depend on
// the request (cookie, Accept-Language) that happened to trigger the install. That copy cannot know
// which language the person reads, so it shows both, each marked with its own language.
export const dynamic = "force-static";

// Precached by the service worker and shown when a page can't be loaded without a connection.
export default function OfflinePage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
      <LogoTile size="md" />
      <WifiOff className="size-8 text-muted-foreground" aria-hidden />
      <section lang="en" className="flex flex-col items-center gap-2">
        <h1 className="text-xl font-semibold">{english("offline.title")}</h1>
        <p className="max-w-xs text-sm text-muted-foreground">{english("offline.body")}</p>
      </section>
      <section lang="hi" className="flex flex-col items-center gap-2">
        <h2 className="text-xl font-semibold">{hindi("offline.title")}</h2>
        <p className="max-w-xs text-sm text-muted-foreground">{hindi("offline.body")}</p>
      </section>
      <OfflineReload />
    </main>
  );
}
