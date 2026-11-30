import type { NextConfig } from "next";
import withPWAInit from "@ducanh2912/next-pwa";

const withPWA = withPWAInit({
  dest: "public",
  disable: process.env.NODE_ENV === "development",
  register: true,
  cacheOnFrontEndNav: true,
  reloadOnOnline: true,
  // Custom rules run before the defaults.
  extendDefaultRuntimeCaching: true,
  workboxOptions: {
    // The admin pages list other people's names and emails: always ask the
    // network, so a demoted admin or the next person on a shared device can't
    // open a stored copy offline.
    runtimeCaching: [
      {
        urlPattern: ({ sameOrigin, url }: { sameOrigin: boolean; url: URL }) =>
          sameOrigin && (url.pathname === "/admin" || url.pathname.startsWith("/admin/")),
        handler: "NetworkOnly",
        options: { cacheName: "admin-network-only" },
      },
    ],
    skipWaiting: true,
    clientsClaim: true,
    disableDevLogs: true,
  },
});

const nextConfig: NextConfig = {
  turbopack: {},
};

export default withPWA(nextConfig);
