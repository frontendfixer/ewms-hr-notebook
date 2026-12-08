// Offline-language check (Phase 6 of docs/I18N-PLAN.md): after the language is switched, no page may come
// back from the service worker's stored copies in the old language.
//
//   bun run build && bun run qa:offline
//
// What it does, against the production build (the service worker only exists there):
//   1. starts `next start` on QA_PORT (default 3100) with a throwaway user and session in the LOCAL database
//      (it refuses any other database) and opens it in headless Chrome;
//   2. in English, visits pages so the service worker stores them, then switches to Hindi from Settings;
//   3. stops the server for real and reloads: a page visited before the switch must not come back in
//      English (the stored copies are dropped, so it is the bilingual offline page), and a page visited
//      after it must come back in Hindi;
//   4. does the same the other way (Hindi to English);
//   5. deletes the user and session, and stops the server and Chrome.
// Exit code 0 when every check passes. Needs Chrome (CHROME_BIN, default google-chrome-stable).

import { type ChildProcess, spawn } from "node:child_process";
import { createHmac, randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { prisma } from "../../src/lib/db";
import { isLocalDatabase } from "../../src/lib/dev-login";
import { Browser, sleep } from "./cdp";

const PORT = Number(process.env.QA_PORT ?? 3100);
const BASE = `http://localhost:${PORT}`;
const SESSION_COOKIE = "better-auth.session_token";

// Pages the user opens before the switch, and the one opened after it. `stale` pages are only ever
// visited before the switch; `fresh` ones after it.
const STALE = ["/settings", "/timeline"];
const FRESH = ["/more"];

let failures = 0;
function check(ok: boolean, what: string, detail = "") {
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${what}${detail ? `  (${detail})` : ""}`);
}

async function main() {
  if (!existsSync(".next/BUILD_ID")) throw new Error("No production build: run `bun run build` first.");
  const databaseUrl = process.env.DATABASE_URL;
  if (!isLocalDatabase(databaseUrl)) {
    throw new Error("Refusing to run: DATABASE_URL is not a local database (a throwaway user is created in it).");
  }
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) throw new Error("BETTER_AUTH_SECRET is not set (it signs the session cookie).");

  // A throwaway account that has finished onboarding, so every page renders (empty) instead of redirecting.
  // It is created inside the `try` below, so whatever fails afterwards, the `finally` removes it.
  const suffix = randomBytes(4).toString("hex");
  const userId = `qa-offline-${suffix}`;
  let signed = "";

  let server: ChildProcess | null = null;
  const browser = new Browser(Number(process.env.QA_CHROME_PORT ?? 9444));
  const startServer = async () => {
    server = spawn("bunx", ["next", "start", "-p", String(PORT)], {
      env: { ...process.env, TZ: "UTC", BETTER_AUTH_URL: BASE, NODE_ENV: "production" },
      stdio: "ignore",
      // Its own process group, so the whole tree (bunx, next, the server) can be stopped together.
      detached: true,
    });
    for (let i = 0; i < 100; i++) {
      try {
        if ((await fetch(`${BASE}/api/health`)).ok) return;
      } catch {
        // Not up yet.
      }
      await sleep(300);
    }
    throw new Error("the production server did not start");
  };
  const stopServer = async () => {
    const group = server?.pid;
    server = null;
    if (group) {
      try {
        process.kill(-group, "SIGTERM");
      } catch {
        // Already gone.
      }
    }
    for (let i = 0; i < 75; i++) {
      if (i === 40 && group) {
        try {
          process.kill(-group, "SIGKILL");
        } catch {
          // Already gone.
        }
      }
      try {
        await fetch(`${BASE}/api/health`, { signal: AbortSignal.timeout(500) });
      } catch {
        return; // Refusing connections: it is down.
      }
      await sleep(200);
    }
    throw new Error("the production server did not stop");
  };

  /** What a page reload came back as. */
  const readPage = async (path: string): Promise<"hi" | "en" | "offline-page" | "other"> => {
    await browser.goto(`${BASE}${path}`, 900);
    return browser.eval(`(() => {
      const bilingual = !!document.querySelector('main section[lang="en"]') && !!document.querySelector('main section[lang="hi"]');
      if (bilingual) return "offline-page";
      const lang = document.documentElement.lang;
      return lang === "hi" || lang === "en" ? lang : "other";
    })()`);
  };

  /** Visits `path` and the service worker stores it once the page has loaded. */
  const visit = async (path: string, expected: "hi" | "en") => {
    const lang = await readPage(path);
    check(lang === expected, `online ${path} is in ${expected}`, `got ${lang}`);
  };

  const switchTo = async (lang: "hi" | "en") => {
    await browser.goto(`${BASE}/settings`, 900);
    const clicked = await browser.eval<boolean>(
      `(() => { const b = document.querySelector('button[lang="${lang}"]'); if (!b) return false; b.click(); return true; })()`,
    );
    check(clicked, `the ${lang} button is on the settings page`);
    const switched = await browser.waitFor(`document.documentElement.lang === '${lang}'`, 15_000);
    check(switched, `the page re-renders in ${lang} after the switch`);
    await sleep(1500); // the stored page copies are cleared right after the action returns
  };

  /** The language of every stored page copy that is not a build asset. */
  const storedPageLanguages = (): Promise<string[]> =>
    browser.eval(`(async () => {
      const found = [];
      for (const key of await caches.keys()) {
        if (key.includes('precache')) continue;
        const cache = await caches.open(key);
        for (const request of await cache.keys()) {
          const response = await cache.match(request);
          const type = response?.headers.get('content-type') ?? '';
          if (!type.includes('text/html')) continue;
          const html = await response.clone().text();
          found.push(new URL(request.url).pathname + ' ' + (/<html[^>]*lang="(\\w+)"/.exec(html)?.[1] ?? '?'));
        }
      }
      return found;
    })()`);

  try {
    await prisma.user.create({
      data: {
        id: userId,
        name: "QA Offline",
        email: `qa-offline-${suffix}@ewms.local`,
        role: "user",
        profile: { create: { onboardingDone: true } },
      },
    });
    const token = randomBytes(24).toString("base64url");
    await prisma.session.create({
      data: { userId, token, expiresAt: new Date(Date.now() + 3_600_000) },
    });
    signed = encodeURIComponent(`${token}.${createHmac("sha256", secret).update(token).digest("base64")}`);

    await startServer();
    await browser.start();
    await browser.viewport(412, 800, true);
    await browser.setCookie(SESSION_COOKIE, signed, BASE);
    await browser.setCookie("locale", "en", BASE);

    // Install the service worker, then reload once so this page is controlled by it.
    await browser.goto(`${BASE}/home`, 1200);
    const ready = await browser.waitFor(
      `navigator.serviceWorker && navigator.serviceWorker.getRegistration().then(r => r && r.active).then(a => (window.__swActive = !!a)) && window.__swActive`,
      20_000,
    );
    check(ready, "the service worker is registered and active");
    await sleep(2500); // precache the build assets and /offline
    const precached = await browser.eval<boolean>(
      `caches.keys().then(async keys => { for (const k of keys) { if (k.includes('precache') && (await (await caches.open(k)).keys()).some(r => new URL(r.url).pathname === '/offline')) return true; } return false; })`,
    );
    check(precached, "the /offline page is precached");
    await browser.goto(`${BASE}/home`, 800);
    check(
      await browser.eval<boolean>("!!navigator.serviceWorker.controller"),
      "the service worker controls the page",
    );

    // English first.
    for (const path of ["/home", ...STALE]) await visit(path, "en");
    const before = await storedPageLanguages();
    check(before.length > 0, "the service worker stored page copies in English", before.join(", "));
    for (const path of STALE) {
      check(before.includes(`${path} en`), `the service worker stored ${path} in English`, before.join(", "));
    }

    // Switch to Hindi: the stored English copies must be gone.
    await switchTo("hi");
    const afterSwitch = await storedPageLanguages();
    check(
      !afterSwitch.some((entry) => entry.endsWith(" en")),
      "no English page copy is left after switching to Hindi",
      afterSwitch.join(", ") || "none stored",
    );
    for (const path of FRESH) await visit(path, "hi");
    const hindiCopies = await storedPageLanguages();
    for (const path of FRESH) {
      check(hindiCopies.includes(`${path} hi`), `the service worker stored ${path} in Hindi`, hindiCopies.join(", "));
    }

    // The server goes away for real. Pages come back from the worker only.
    await stopServer();
    for (const path of STALE) {
      const lang = await readPage(path);
      check(lang === "offline-page", `offline ${path} (visited in English before the switch) comes back as the bilingual offline page`, `got ${lang}`);
    }
    for (const path of FRESH) {
      const lang = await readPage(path);
      check(lang === "hi", `offline ${path} (visited in Hindi) comes back in Hindi`, `got ${lang}`);
    }
    check((await readPage("/never-visited")) === "offline-page", "offline, an unvisited page is the bilingual offline page");

    // And back: Hindi to English.
    await startServer();
    await switchTo("en");
    const afterBack = await storedPageLanguages();
    check(
      !afterBack.some((entry) => entry.endsWith(" hi")),
      "no Hindi page copy is left after switching back to English",
      afterBack.join(", ") || "none stored",
    );
    await visit("/more", "en");
    await stopServer();
    check((await readPage("/more")) === "en", "offline /more (visited in English) comes back in English");
    check((await readPage("/timeline")) === "offline-page", "offline /timeline (not visited since the switch back) is the bilingual offline page");
  } finally {
    await browser.stop().catch(() => undefined);
    await stopServer().catch(() => undefined);
    // A leftover throwaway user is a failure to report, not something to hide.
    try {
      await prisma.session.deleteMany({ where: { userId } });
      await prisma.user.deleteMany({ where: { id: userId } });
      check((await prisma.user.count({ where: { id: userId } })) === 0, "the throwaway user was deleted");
    } catch (error) {
      check(false, "the throwaway user was deleted", String(error));
    }
    await prisma.$disconnect();
  }
}

main()
  .then(() => {
    console.log(failures === 0 ? "\nAll offline-language checks passed." : `\n${failures} check(s) failed.`);
    process.exit(failures === 0 ? 0 : 1);
  })
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
