// Pages added in Phase 6: the app's own 404 and error pages, in both languages (Next's defaults are English).
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const server = vi.hoisted(() => ({ locale: "en" as "en" | "hi" }));
vi.mock("@/i18n/server", async () => {
  const { I18N } = await import("./i18n-helpers");
  return { getT: async () => I18N[server.locale].t, getI18n: async () => I18N[server.locale] };
});

import ErrorPage from "@/app/error";
import NotFound from "@/app/not-found";
import { I18nProvider } from "@/i18n/client";
import { CATALOGS } from "./i18n-helpers";

const text = (html: string) => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

describe("the 404 page", () => {
  it("is English for English and Hindi for Hindi, with a way home", async () => {
    server.locale = "en";
    const en = renderToStaticMarkup(await NotFound());
    expect(text(en)).toContain("Page not found");
    expect(en).toContain('href="/home"');
    server.locale = "hi";
    const hi = renderToStaticMarkup(await NotFound());
    expect(text(hi)).toContain("पेज नहीं मिला");
    expect(text(hi)).not.toMatch(/[A-Za-z]/);
    expect(hi).toContain('href="/home"');
  });
});

describe("the error page", () => {
  const render = (locale: "en" | "hi") =>
    renderToStaticMarkup(
      <I18nProvider locale={locale} messages={CATALOGS[locale]}>
        <ErrorPage error={new Error("boom: stored English detail")} retry={() => {}} />
      </I18nProvider>,
    );

  it("speaks the user's language and never shows the error's own English text", () => {
    expect(text(render("en"))).toContain("Something went wrong");
    const hi = render("hi");
    expect(text(hi)).toContain("कुछ गड़बड़ हो गई");
    expect(text(hi)).toContain("फिर से कोशिश करें");
    expect(text(hi)).not.toMatch(/[A-Za-z]/);
    expect(hi).not.toContain("boom");
  });
});
