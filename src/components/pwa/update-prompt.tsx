"use client";

import { useEffect, useRef } from "react";
import { useT } from "@/i18n/client";
import { toast } from "sonner";

const TOAST_ID = "pwa-update";
// How often an open app asks the server whether a newer build exists.
const CHECK_EVERY_MS = 30 * 60 * 1000;

/**
 * Registers the service worker and, when a newer build has been installed in
 * the background, offers a reload. Nothing reloads by itself, so a half-filled
 * form is never wiped; "Later" leaves the old version running until the app is
 * next opened.
 */
export function UpdatePrompt() {
  // Read when the toast is shown, so a language change never re-registers the worker.
  const t = useT();
  const tRef = useRef(t);
  useEffect(() => {
    tRef.current = t;
  }, [t]);

  useEffect(() => {
    // The service worker is only built for production.
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;

    let cancelled = false;
    let timer: ReturnType<typeof setInterval> | undefined;
    let onVisible: (() => void) | undefined;

    void import("@serwist/window").then(({ Serwist }) => {
      if (cancelled) return;
      const serwist = new Serwist("/sw.js", { scope: "/", type: "classic" });

      serwist.addEventListener("waiting", () => {
        toast(tRef.current("pwa.update.title"), {
          id: TOAST_ID,
          description: tRef.current("pwa.update.description"),
          duration: Infinity,
          action: {
            label: tRef.current("pwa.update.reload"),
            onClick: () => {
              // The new worker takes over, then the page restarts on it.
              serwist.addEventListener("controlling", () => window.location.reload());
              serwist.messageSkipWaiting();
            },
          },
          cancel: { label: tRef.current("pwa.update.later"), onClick: () => {} },
        });
      });

      void serwist.register();

      const check = () => void serwist.update().catch(() => {});
      onVisible = () => {
        if (document.visibilityState === "visible") check();
      };
      document.addEventListener("visibilitychange", onVisible);
      timer = setInterval(check, CHECK_EVERY_MS);
    });

    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
      if (onVisible) document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  return null;
}
