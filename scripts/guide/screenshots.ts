// Takes the user guide's screenshots: public/guide/en/*.webp and public/guide/hi/*.webp.
//
//   bun run build && bun run guide:screenshots            # every shot, both languages, production build
//   bun run guide:screenshots -- --only=home,claims       # just these shots
//   bun run guide:screenshots -- --lang=hi                # one language
//
// Needs Docker (a throwaway MySQL 8), Chrome (CHROME_BIN, default google-chrome-stable) and a production
// build (`bun run build`; or pass --build). What it does, in order:
//   1. starts a throwaway mysql:8 container (no volume, removed on exit) on GUIDE_DB_PORT (default 3407);
//   2. `prisma db push` into it, then seeds the fictional demo account (scripts/guide/seed.ts);
//   3. starts `next start` on GUIDE_PORT (default 3200) against that database, with its own session secret
//      and the development-only sign-in switched off;
//   4. opens headless Chrome signed in as the demo user (a signed Better Auth session cookie, minted here)
//      and takes every shot in scripts/guide/shots.ts in both languages;
//   5. stops Chrome, the server and the container.
// It refuses to touch any database that is not on this machine and named "...guide...". CI does not run it
// (no Docker there); the content tests only check the committed images.
//
// Flags: --out-dir=<dir> (default public/guide)  --only=a,b  --lang=en|hi  --keep (leave the container up)
//        --reuse-db (the container is already up; reseed only if the demo user is missing)
//        --attach (use a server already running on --port; its BETTER_AUTH_SECRET must equal GUIDE_SECRET)
//        --build (run `bun run build` first)  --dev (use `next dev` instead of a production build: slower, shows
//        the dev indicator's absence only after a CSS tweak; for trying out new shots)  --port=<n>
// GUIDE_DATABASE_URL uses an existing local "guide" database instead of Docker.
import { type ChildProcess, spawn, spawnSync } from "node:child_process";
import { createHmac, randomBytes } from "node:crypto";
import { existsSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Browser, sleep } from "../qa/cdp";
import { assertGuideDatabase, GUIDE_USERS } from "./db-guard";
import { type Lang, SHOTS, type Shot, type ShotContext, translators, VIEWS } from "./shots";

const SESSION_COOKIE = "better-auth.session_token";
const CONTAINER = "ewms-guide-mysql";

function argValue(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv.find((arg) => arg.startsWith(prefix))?.slice(prefix.length);
}
const flag = (name: string) => process.argv.includes(`--${name}`);

const DEV = flag("dev");
const KEEP = flag("keep");
const REUSE_DB = flag("reuse-db");
const PORT = Number(argValue("port") ?? process.env.GUIDE_PORT ?? 3200);
const DB_PORT = Number(process.env.GUIDE_DB_PORT ?? 3407);
const BASE = `http://localhost:${PORT}`;
const OUT_DIR = path.resolve(argValue("out-dir") ?? "public/guide");
const ONLY = argValue("only")?.split(",").filter(Boolean);
const LANGS: Lang[] = argValue("lang") ? [argValue("lang") as Lang] : ["en", "hi"];
/** Set once this run has started the container, so a failure stops only what it started. */
let startedContainer = false;

function run(command: string, args: string[], env: NodeJS.ProcessEnv = process.env): void {
  const result = spawnSync(command, args, { env, stdio: "inherit" });
  if (result.status !== 0) throw new Error(`${command} ${args.join(" ")} failed (exit ${result.status})`);
}

async function startDatabase(): Promise<{ url: string; ownContainer: boolean }> {
  const external = process.env.GUIDE_DATABASE_URL;
  if (external) return { url: external, ownContainer: false };
  const url = `mysql://root:guide@127.0.0.1:${DB_PORT}/ewms_guide`;
  if (REUSE_DB) return { url, ownContainer: false };
  spawnSync("docker", ["rm", "-f", CONTAINER], { stdio: "ignore" });
  run("docker", [
    "run", "-d", "--rm", "--name", CONTAINER,
    "-e", "MYSQL_ROOT_PASSWORD=guide", "-e", "MYSQL_DATABASE=ewms_guide",
    "-p", `127.0.0.1:${DB_PORT}:3306`,
    "--tmpfs", "/var/lib/mysql",
    "mysql:8",
  ]);
  return { url, ownContainer: true };
}

async function waitForDatabase(prisma: { $queryRaw: (q: TemplateStringsArray) => Promise<unknown> }): Promise<void> {
  for (let i = 0; i < 90; i++) {
    try {
      await prisma.$queryRaw`SELECT 1`;
      return;
    } catch {
      await sleep(2000);
    }
  }
  throw new Error("the database never became ready");
}

async function main() {
  process.env.TZ = "UTC";
  if (!DEV && !existsSync(".next/BUILD_ID") && !flag("build")) {
    throw new Error("No production build: run `bun run build` first (or pass --build, or --dev to use `next dev`).");
  }
  const unknown = (ONLY ?? []).filter((name) => !SHOTS.some((shot) => shot.name === name));
  if (unknown.length) throw new Error(`Unknown shot(s): ${unknown.join(", ")}`);

  const { url: databaseUrl, ownContainer } = await startDatabase();
  startedContainer = ownContainer;
  assertGuideDatabase(databaseUrl);
  // Before anything imports src/lib/db, which reads it once: Bun has already loaded .env (the dev database).
  process.env.DATABASE_URL = databaseUrl;
  // --attach: a server you started yourself is already running (with this same secret in BETTER_AUTH_SECRET,
  // and DATABASE_URL pointing at the guide database): handy while working on a shot.
  const ATTACH = flag("attach");
  const secret = process.env.GUIDE_SECRET ?? randomBytes(32).toString("hex");
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    TZ: "UTC",
    DATABASE_URL: databaseUrl,
    BETTER_AUTH_URL: BASE,
    BETTER_AUTH_SECRET: secret,
    DEV_LOGIN: "0",
    NEXT_TELEMETRY_DISABLED: "1",
  };

  let server: ChildProcess | null = null;
  // en-IN: native date inputs then read day/month/year, as the guide's readers see them.
  const browser = new Browser(Number(process.env.GUIDE_CHROME_PORT ?? 9555), undefined, ["--lang=en-IN"]);
  const failures: string[] = [];
  const sizes: Record<string, number> = { en: 0, hi: 0 };
  const { prisma } = await import("../../src/lib/db");

  const stopServer = async () => {
    const group = server?.pid;
    server = null;
    if (!group) return;
    for (const signal of ["SIGTERM", "SIGKILL"] as const) {
      try {
        process.kill(-group, signal);
      } catch {
        return; // already gone
      }
      await sleep(1500);
    }
  };

  // Ctrl-C or a kill must not leave the detached server, Chrome or the container running.
  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.once(signal, () => {
      void (async () => {
        await browser.stop().catch(() => undefined);
        await stopServer();
        if (ownContainer && !KEEP) spawnSync("docker", ["stop", CONTAINER], { stdio: "ignore" });
        process.exit(130);
      })();
    });
  }

  try {
    await waitForDatabase(prisma);
    run("bunx", ["prisma", "db", "push"], env); // never --accept-data-loss: a throwaway database needs no loss
    const { lookupGuideIds, seedGuideData } = await import("./seed");
    const ids = (REUSE_DB ? await lookupGuideIds() : null) ?? (await seedGuideData());

    // One signed-in session per account, as Better Auth hands them out: `<token>.<base64 HMAC-SHA256>`.
    const cookies: Record<"demo" | "freshEn" | "freshHi", string> = { demo: "", freshEn: "", freshHi: "" };
    for (const [key, account] of Object.entries(GUIDE_USERS) as [keyof typeof cookies, { id: string }][]) {
      const token = randomBytes(24).toString("base64url");
      await prisma.session.create({
        data: { userId: account.id, token, expiresAt: new Date(Date.now() + 4 * 3_600_000) },
      });
      cookies[key] = encodeURIComponent(`${token}.${createHmac("sha256", secret).update(token).digest("base64")}`);
    }

    if (flag("build") && !DEV && !ATTACH) run("bun", ["run", "build"], env);
    if (!ATTACH) {
      // Something else already answering on the port would pass the health check below, and the screenshots
      // would be taken of that server, not of this build and database.
      const busy = await fetch(`${BASE}/api/health`, { signal: AbortSignal.timeout(1500) }).then(
        () => true,
        () => false,
      );
      if (busy) throw new Error(`port ${PORT} is already in use: stop what is on it, or set GUIDE_PORT`);
      server = spawn("bunx", ["next", DEV ? "dev" : "start", "-p", String(PORT)], {
        env,
        stdio: "ignore",
        detached: true, // its own process group, so the whole tree can be stopped together
      });
    }
    let serverExited = false;
    server?.on("exit", () => {
      serverExited = true;
    });
    let up = false;
    for (let i = 0; i < 400 && !up && !serverExited; i++) {
      try {
        up = (await fetch(`${BASE}/api/health`)).ok;
      } catch {
        await sleep(500);
      }
    }
    if (!up) throw new Error("the Next.js server did not start");

    await browser.start();
    const today = (() => {
      const [y, m, d] = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date()).split("-").map(Number);
      return new Date(y, m - 1, d);
    })();

    const shots: Shot[] = ONLY ? SHOTS.filter((shot) => ONLY.includes(shot.name)) : SHOTS;
    for (const lang of LANGS) {
      mkdirSync(path.join(OUT_DIR, lang), { recursive: true });
      for (const shot of shots) {
        const ctx: ShotContext = { b: browser, lang, ids, t: translators[lang], today };
        const file = path.join(OUT_DIR, lang, `${shot.name}.webp`);
        try {
          const view = VIEWS[shot.view ?? "phone"];
          await browser.clearCookies();
          await browser.clearStorage(BASE); // e.g. the "continue as ..." hint the sign-in page remembers
          await browser.setCookie("locale", lang, BASE);
          const user = shot.user ?? "demo";
          if (user === "demo") await browser.setCookie(SESSION_COOKIE, cookies.demo, BASE);
          if (user === "fresh") {
            await browser.setCookie(SESSION_COOKIE, lang === "en" ? cookies.freshEn : cookies.freshHi, BASE);
          }
          await browser.media("screen");
          await browser.viewport(view.width, view.height, view.mobile, shot.dark ?? false, view.scale);

          const target = typeof shot.path === "function" ? shot.path(ctx) : shot.path;
          await browser.goto(`${BASE}${target}`, DEV ? 1500 : 800);
          if (DEV) {
            // The dev-only indicator is not part of the product.
            await browser.eval(
              `(() => { const s = document.createElement("style"); s.textContent = "nextjs-portal { display: none !important }"; document.head.append(s); })()`,
            );
          }
          const landed = await browser.eval<string>("location.pathname");
          const wanted = new URL(target, BASE).pathname;
          if (landed !== wanted) throw new Error(`was sent to ${landed} instead of ${wanted}`);
          if (wanted !== "/offline") {
            const pageLang = await browser.eval<string>("document.documentElement.lang");
            if (pageLang !== lang) throw new Error(`the page is in "${pageLang}", not "${lang}"`);
          }
          const text = shot.waitText?.(ctx);
          if (text) {
            if (!(await browser.waitFor(`document.body.innerText.toLowerCase().includes(${JSON.stringify(text.toLowerCase())})`, DEV ? 90_000 : 30_000))) {
              const again = await browser.eval<string>(
                `JSON.stringify({ has: document.body.innerText.toLowerCase().includes(${JSON.stringify(text.toLowerCase())}), len: document.body.innerText.length, state: document.readyState, at: location.pathname, tail: document.body.innerText.slice(-80) })`,
              );
              throw new Error(`the page never showed "${text}" (${again})`);
            }
          }
          await browser.waitFor(`!document.querySelector('[aria-busy="true"], .animate-pulse')`, 15_000);
          await browser.fontsReady();
          await sleep(DEV ? 900 : 600);
          await shot.setup?.(ctx);
          await sleep(500);
          await browser.fontsReady();
          const bytes = await browser.screenshot(file);
          sizes[lang] += bytes;
          console.log(`ok    ${lang}/${shot.name}  ${(bytes / 1024).toFixed(0)} KB`);
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          failures.push(`${lang}/${shot.name}: ${message}`);
          console.error(`FAIL  ${lang}/${shot.name}: ${message}`);
          // What the page looked like, to see why (kept out of the output folder).
          try {
            const debugDir = path.join(tmpdir(), "guide-failures");
            mkdirSync(debugDir, { recursive: true });
            const debugFile = path.join(debugDir, `${lang}-${shot.name}.webp`);
            await browser.screenshot(debugFile, 50);
            const body = await browser.eval<string>("document.body.innerText.replace(/\\s+/g, ' ').slice(0, 240)");
            console.error(`      page: ${body}\n      picture: ${debugFile}`);
          } catch {
            // The browser itself is gone; nothing more to show.
          }
        }
      }
    }
    for (const lang of LANGS) console.log(`${lang}: ${(sizes[lang] / 1024 / 1024).toFixed(2)} MB`);
  } finally {
    await browser.stop().catch(() => undefined);
    await stopServer();
    await prisma.$disconnect().catch(() => undefined);
    if (ownContainer && !KEEP) spawnSync("docker", ["stop", CONTAINER], { stdio: "ignore" });
  }
  if (failures.length > 0) {
    console.error(`\n${failures.length} shot(s) failed:\n  ${failures.join("\n  ")}`);
    process.exit(1);
  }
  console.log("\nAll shots taken.");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    if (startedContainer && !KEEP) spawnSync("docker", ["stop", CONTAINER], { stdio: "ignore" });
    process.exit(1);
  });
