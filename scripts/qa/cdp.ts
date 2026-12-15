// A tiny Chrome DevTools Protocol driver for the QA scripts: headless Chrome, no dependencies.
// Not part of the app; run by scripts such as scripts/qa/offline-language.ts.
import { spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

export const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

type Pending = { resolve: (value: Record<string, unknown>) => void; reject: (error: Error) => void };

export class Browser {
  private proc: ChildProcess | null = null;
  private ws: WebSocket | null = null;
  private nextId = 0;
  private pending = new Map<number, Pending>();
  private profile = mkdtempSync(path.join(tmpdir(), "ewms-qa-chrome-"));
  /** Console errors and warnings since the last `clearLogs()`. */
  logs: string[] = [];

  constructor(
    private port = 9333,
    private chrome = process.env.CHROME_BIN ?? "google-chrome-stable",
    /** Extra Chrome flags, e.g. `--lang=en-IN` so native date inputs show day/month/year. */
    private extraArgs: string[] = [],
  ) {}

  async start(): Promise<void> {
    this.proc = spawn(
      this.chrome,
      [
        "--headless=new",
        `--remote-debugging-port=${this.port}`,
        `--user-data-dir=${this.profile}`,
        "--no-first-run",
        "--no-sandbox",
        "--disable-gpu",
        "--hide-scrollbars",
        ...this.extraArgs,
        "about:blank",
      ],
      { stdio: "ignore" },
    );
    let wsUrl: string | undefined;
    for (let i = 0; i < 100 && !wsUrl; i++) {
      try {
        const targets = (await (await fetch(`http://127.0.0.1:${this.port}/json`)).json()) as {
          type: string;
          webSocketDebuggerUrl: string;
        }[];
        wsUrl = targets.find((target) => target.type === "page")?.webSocketDebuggerUrl;
      } catch {
        // Chrome is still starting.
      }
      if (!wsUrl) await sleep(200);
    }
    if (!wsUrl) throw new Error("Chrome did not start (is google-chrome-stable installed? set CHROME_BIN)");
    const ws = new WebSocket(wsUrl);
    this.ws = ws;
    await new Promise<void>((resolve, reject) => {
      ws.onopen = () => resolve();
      ws.onerror = () => reject(new Error("could not connect to Chrome's DevTools port"));
    });
    ws.onmessage = (event) => {
      const message = JSON.parse(String(event.data)) as {
        id?: number;
        result?: Record<string, unknown>;
        error?: unknown;
        method?: string;
        params?: Record<string, unknown>;
      };
      if (message.id !== undefined) {
        const waiting = this.pending.get(message.id);
        this.pending.delete(message.id);
        if (message.error) waiting?.reject(new Error(JSON.stringify(message.error)));
        else waiting?.resolve(message.result ?? {});
      } else if (message.method === "Runtime.consoleAPICalled") {
        const params = message.params as { type: string; args: { value?: unknown; description?: string }[] };
        if (params.type === "error" || params.type === "warning") {
          this.logs.push(
            `[${params.type}] ${params.args.map((arg) => String(arg.value ?? arg.description ?? "")).join(" ").slice(0, 300)}`,
          );
        }
      }
    };
    await this.send("Page.enable");
    await this.send("Runtime.enable");
    await this.send("Network.enable");
    // A headless page that was last painted while another one had the focus stops running animation frames,
    // and React's streamed content only swaps in on one: keep the page focused and visible.
    await this.send("Emulation.setFocusEmulationEnabled", { enabled: true });
    await this.send("Page.bringToFront");
  }

  send(method: string, params: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
    const id = ++this.nextId;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws?.send(JSON.stringify({ id, method, params }));
    });
  }

  clearLogs() {
    this.logs.length = 0;
  }

  /** Dark mode and print media are remembered, so changing one never resets the other. */
  private dark = false;
  private media_: "screen" | "print" = "screen";

  private async applyMedia(): Promise<void> {
    await this.send("Emulation.setEmulatedMedia", {
      media: this.media_ === "print" ? "print" : "",
      features: [{ name: "prefers-color-scheme", value: this.dark ? "dark" : "light" }],
    });
  }

  async viewport(width: number, height: number, mobile = false, dark = false, scale = 1): Promise<void> {
    await this.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: scale, mobile });
    this.dark = dark;
    await this.applyMedia();
  }

  /** Emulates the print stylesheet (`print`) or the normal one (`screen`). */
  async media(type: "screen" | "print"): Promise<void> {
    this.media_ = type;
    await this.applyMedia();
  }

  async setCookie(name: string, value: string, url: string, httpOnly = true): Promise<void> {
    await this.send("Network.setCookie", { name, value, url, httpOnly });
  }

  /** Navigates and waits for the load event plus a short settle, so client effects have run. */
  async goto(url: string, settleMs = 700): Promise<void> {
    await this.send("Page.bringToFront");
    await this.send("Page.navigate", { url });
    await sleep(300);
    await this.waitFor("document.readyState === 'complete'", 20_000);
    await sleep(settleMs);
  }

  async eval<T = unknown>(expression: string): Promise<T> {
    const result = (await this.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    })) as { result?: { value?: T }; exceptionDetails?: { text?: string; exception?: { description?: string } } };
    if (result.exceptionDetails) {
      throw new Error(`eval failed: ${result.exceptionDetails.exception?.description ?? result.exceptionDetails.text}`);
    }
    return result.result?.value as T;
  }

  async waitFor(expression: string, timeoutMs = 8000): Promise<boolean> {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      try {
        if (await this.eval<boolean>(`!!(${expression})`)) return true;
      } catch {
        // The page is navigating; try again.
      }
      await sleep(150);
    }
    return false;
  }

  /** Forgets everything the site stored in the browser (local storage, caches), so no shot inherits another's state. */
  async clearStorage(origin: string): Promise<void> {
    await this.send("Storage.clearDataForOrigin", { origin, storageTypes: "local_storage,session_storage,cache_storage" });
  }

  async clearCookies(): Promise<void> {
    await this.send("Network.clearBrowserCookies");
  }

  /** Waits for web fonts (the Devanagari face included) to finish loading. */
  async fontsReady(): Promise<void> {
    await this.eval("document.fonts.ready.then(() => true)");
  }

  /** The centre of the first visible element matching `selector` (scrolled into view), or null. */
  private async centreOf(selector: string, text?: string): Promise<{ x: number; y: number } | null> {
    return this.eval<{ x: number; y: number } | null>(`(() => {
      const visible = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none"; };
      const clean = (v) => (v || "").replace(/\\s+/g, " ").trim();
      const wanted = ${JSON.stringify(text ?? null)};
      const el = [...document.querySelectorAll(${JSON.stringify(selector)})].find((e) =>
        visible(e) && (wanted === null || clean(e.textContent) === wanted || clean(e.getAttribute("aria-label")) === wanted));
      if (!el) return null;
      el.scrollIntoView({ block: "center", inline: "center" });
      const r = el.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`);
  }

  private async mouseClick(x: number, y: number): Promise<void> {
    await this.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
    await this.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
    await this.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
    await sleep(250);
  }

  /** A real mouse click on the first visible match. Throws when there is none, so a shot never captures the wrong screen. */
  async click(selector: string): Promise<void> {
    const point = await this.centreOf(selector);
    if (!point) throw new Error(`click: nothing visible matches ${selector}`);
    await this.mouseClick(point.x, point.y);
  }

  /** A real click on the first visible element of `selector` whose text (or aria-label) is exactly `text`. */
  async clickText(text: string, selector = "button,a,[role=button],summary,label"): Promise<void> {
    const point = await this.centreOf(selector, text);
    if (!point) throw new Error(`clickText: no visible ${selector} with the text "${text}"`);
    await this.mouseClick(point.x, point.y);
  }

  /** True when a visible element of `selector` has exactly this text (or aria-label). */
  async hasText(text: string, selector = "button,a,[role=button],h1,h2,h3,p,span,label"): Promise<boolean> {
    return (await this.centreOf(selector, text)) !== null;
  }

  /** Sets an input, textarea or select the way a user would, so React-controlled fields update. */
  async fill(selector: string, value: string): Promise<void> {
    const ok = await this.eval<boolean>(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return false;
      const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype
        : el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, "value").set.call(el, ${JSON.stringify(value)});
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    })()`);
    if (!ok) throw new Error(`fill: nothing matches ${selector}`);
    await sleep(120);
  }

  /**
   * Scrolls an element of `selector` containing `text` (the first one, when `text` is omitted) to the top, below sticky
   * headers. Of the elements that contain the text, the innermost is used: an outer wrapper holds the text too, and
   * scrolling to it would land at the top of the page.
   */
  async scrollTo(selector: string, text?: string, offset = 72): Promise<void> {
    const ok = await this.eval<boolean>(`(() => {
      const wanted = ${JSON.stringify(text ?? null)};
      const matches = [...document.querySelectorAll(${JSON.stringify(selector)})].filter((e) => wanted === null || (e.textContent || "").includes(wanted));
      const el = matches.find((e) => !matches.some((other) => other !== e && e.contains(other)));
      if (!el) return false;
      el.scrollIntoView({ block: "start" });
      window.scrollBy(0, -${offset});
      return true;
    })()`);
    if (!ok) throw new Error(`scrollTo: nothing matches ${selector}${text ? ` containing "${text}"` : ""}`);
    await sleep(200);
  }

  /** Saves the viewport as a WebP and returns the file size in bytes. */
  async screenshot(file: string, quality = 72): Promise<number> {
    const result = (await this.send("Page.captureScreenshot", { format: "webp", quality, fromSurface: true })) as {
      data: string;
    };
    const bytes = Buffer.from(result.data, "base64");
    writeFileSync(file, bytes);
    return bytes.length;
  }

  async stop(): Promise<void> {
    try {
      this.ws?.close();
    } catch {
      // Already closed.
    }
    this.proc?.kill("SIGTERM");
    await sleep(400);
    rmSync(this.profile, { recursive: true, force: true });
  }
}
