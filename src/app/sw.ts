import { defaultCache } from "@serwist/next/worker";
import type { PrecacheEntry, RuntimeCaching, SerwistGlobalConfig } from "serwist";
import { NetworkOnly, Serwist } from "serwist";

// `__SW_MANIFEST` is replaced with the precache manifest at build time.
declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

// Custom rules run before the defaults (first match wins).
const privateRoutes: RuntimeCaching[] = [
  {
    // The admin pages list other people's names and emails: always ask the
    // network, so a demoted admin or the next person on a shared device can't
    // open a stored copy offline.
    matcher: ({ sameOrigin, url }) =>
      sameOrigin && (url.pathname === "/admin" || url.pathname.startsWith("/admin/")),
    handler: new NetworkOnly(),
  },
  {
    // Exports, the calendar feed, session checks and auth are personal and
    // time-sensitive; never serve them from a stored copy.
    matcher: ({ sameOrigin, url }) => sameOrigin && url.pathname.startsWith("/api/"),
    handler: new NetworkOnly(),
  },
];

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  // A new worker waits until the user taps Reload in the update prompt (it sends SKIP_WAITING).
  skipWaiting: false,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: [...privateRoutes, ...defaultCache],
  fallbacks: {
    entries: [
      {
        // Shown when a page can't be fetched and has no stored copy.
        url: "/offline",
        matcher: ({ request }) => request.destination === "document",
      },
    ],
  },
});

serwist.addEventListeners();
