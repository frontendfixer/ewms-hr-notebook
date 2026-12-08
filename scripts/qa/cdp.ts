// A tiny Chrome DevTools Protocol driver for the QA scripts: headless Chrome, no dependencies.
// Not part of the app; run by scripts such as scripts/qa/offline-language.ts.
import { spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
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

  async viewport(width: number, height: number, mobile = false, dark = false): Promise<void> {
    await this.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
    await this.send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }],
    });
  }

  async setCookie(name: string, value: string, url: string, httpOnly = true): Promise<void> {
    await this.send("Network.setCookie", { name, value, url, httpOnly });
  }

  /** Navigates and waits for the load event plus a short settle, so client effects have run. */
  async goto(url: string, settleMs = 700): Promise<void> {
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
