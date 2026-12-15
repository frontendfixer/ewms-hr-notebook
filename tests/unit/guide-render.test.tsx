// The guide page and its renderer: both languages, safe output, the language toggle.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const server = vi.hoisted(() => ({ locale: "en" as "en" | "hi" }));
vi.mock("@/i18n/server", async () => {
  const { CATALOGS, I18N } = await import("./i18n-helpers");
  return {
    getLocale: async () => server.locale,
    loadMessages: async (locale: "en" | "hi") => CATALOGS[locale],
    getT: async () => I18N[server.locale].t,
  };
});

import GuidePage from "@/app/guide/page";
import { GuideMarkdown } from "@/components/guide/guide-markdown";
import { parseGuide } from "@/lib/guide/parse";

const render = async (searchParams: { lang?: string | string[] } = {}) =>
  renderToStaticMarkup(await GuidePage({ searchParams: Promise.resolve(searchParams) }));
const text = (html: string) => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

describe("the guide page", () => {
  it("renders in English, with contents, a Hindi toggle and a way into the app", async () => {
    server.locale = "en";
    const html = await render();
    expect(html).toContain("EWMS user guide");
    expect(html).toContain('lang="en"');
    expect(html).toContain("Contents");
    expect(html).toContain("Read in हिन्दी");
    expect(html).toContain('href="?lang=hi"');
    expect(html).toContain('href="/"');
    expect(html).toContain('id="getting-started"');
  });

  it("renders in Hindi when the language is Hindi", async () => {
    server.locale = "hi";
    const html = await render();
    expect(html).toContain("EWMS यूजर गाइड");
    expect(html).toContain('lang="hi"');
    expect(html).toContain("English में पढ़ें");
    expect(html).toContain('href="?lang=en"');
    expect(html).toContain('id="getting-started"');
  });

  it("lets ?lang override the reader's own language, and ignores a language it does not know", async () => {
    server.locale = "en";
    expect(await render({ lang: "hi" })).toContain("EWMS यूजर गाइड");
    expect(await render({ lang: ["hi", "en"] })).toContain("EWMS यूजर गाइड");
    expect(await render({ lang: "fr" })).toContain("EWMS user guide");
    server.locale = "hi";
    expect(await render({ lang: "en" })).toContain("EWMS user guide");
  });

  it("only points at the guide's own screenshots, for the language shown", async () => {
    for (const locale of ["en", "hi"] as const) {
      server.locale = locale;
      const sources = [...(await render()).matchAll(/<img[^>]*src="([^"]+)"/g)].map((m) => m[1]);
      expect(sources.length).toBeGreaterThan(5);
      for (const src of sources) expect(src).toMatch(new RegExp(`^/guide/${locale}/[a-z0-9-]+\\.webp$`));
    }
  });

  it("has no text from the other language's UI in either guide's chrome", async () => {
    server.locale = "hi";
    expect(text(await render())).not.toContain("Read in");
  });
});

describe("the Markdown renderer", () => {
  const html = (md: string) => {
    const parsed = parseGuide(md, "en");
    return renderToStaticMarkup(<GuideMarkdown tokens={parsed.tokens} locale="en" sizes={{}} />);
  };

  it("escapes text and drops raw HTML", () => {
    const out = html("Hello <script>alert(1)</script> & <img src=x onerror=alert(1)>");
    expect(out).not.toContain("<script");
    expect(out).not.toContain("onerror");
    expect(out).toContain("&amp;");
  });

  it("shows the words of a refused link without the link", () => {
    const out = html("[click me](javascript:alert(1))");
    expect(out).toContain("click me");
    expect(out).not.toContain("javascript:");
    expect(out).not.toContain("<a ");
  });

  it("opens https links safely in a new tab, and keeps app and in-page links in the app", () => {
    const out = html("[a](https://example.com) [b](/settings) [c](#faq)");
    expect(out).toMatch(/<a href="https:\/\/example.com"[^>]*target="_blank"[^>]*rel="noopener noreferrer"/);
    expect(out).toContain('href="/settings"');
    expect(out).toContain('href="#faq"');
  });

  it("does not render remote images", () => {
    expect(html("![x](https://evil.example/x.webp)")).not.toContain("<img");
  });

  it("renders lists, tables and callouts", () => {
    const out = html("1. one\n2. two\n\n- a\n  - nested\n\n| h | i |\n|---|---|\n| 1 | 2 |\n\n> Note");
    expect(out).toContain("<ol");
    expect(out).toContain("<ul");
    expect(out).toContain("<table");
    expect(out).toContain("<blockquote");
  });
});
