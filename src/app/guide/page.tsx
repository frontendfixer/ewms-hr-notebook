import Link from "next/link";
import { ArrowUp, ChevronDown } from "lucide-react";
import { GuideLanguageLink } from "@/components/guide/guide-language-link";
import { GuideMarkdown } from "@/components/guide/guide-markdown";
import { GuidePrintButton } from "@/components/guide/guide-print-button";
import { BrandDisclaimer, LogoTile } from "@/components/brand/logo";
import { buttonVariants } from "@/components/ui/button";
import { LOCALES, LOCALE_NAMES, isLocale, type Locale } from "@/i18n/config";
import { getLocale, loadMessages } from "@/i18n/server";
import { createI18n } from "@/i18n/translate";
import { loadGuide, loadImageSizes } from "@/lib/guide/load";
import { cn } from "@/lib/utils";

// The tab title stays English, like the sign-in page's: tab titles are not translated (docs/I18N-PLAN.md).
export const metadata = { title: "User guide" };

// Public on purpose: it is shared with people before they have an account, so nothing here reads the
// session. The Markdown is docs/guide/en.md and docs/guide/hi.md (see docs/guide/README.md).
export default async function GuidePage({
  searchParams,
}: {
  searchParams: Promise<{ lang?: string | string[] }>;
}) {
  // `?lang=hi` wins so a shared link opens in the language it was shared in; otherwise the reader's own
  // language (cookie, then Accept-Language). It never writes the cookie.
  const requested = (await searchParams).lang;
  const asked = Array.isArray(requested) ? requested[0] : requested;
  const locale: Locale = isLocale(asked) ? asked : await getLocale();
  const other: Locale = LOCALES.find((l) => l !== locale) ?? "en";

  const { t } = createI18n(locale, await loadMessages(locale));
  const guide = await loadGuide(locale);
  const sizes = await loadImageSizes(
    locale,
    guide.images.map((image) => image.name),
  );
  const contents = guide.headings.filter((heading) => heading.level === 2);

  const toc = (
    <ol className="space-y-1 text-sm">
      {contents.map((heading) => (
        <li key={heading.id}>
          <a
            href={`#${heading.id}`}
            className="flex min-h-11 items-center rounded-lg px-3 py-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            {heading.text}
          </a>
        </li>
      ))}
    </ol>
  );

  return (
    <main
      id="top"
      lang={locale}
      className="min-h-dvh bg-gradient-to-b from-primary/5 via-background to-background pb-[calc(2rem+env(safe-area-inset-bottom))] [&:lang(hi)]:leading-relaxed"
    >
      <div className="mx-auto max-w-5xl px-4 pt-[calc(1rem+env(safe-area-inset-top))] sm:px-6">
        <header className="flex flex-wrap items-center justify-between gap-3 print:hidden">
          <Link href="/" aria-label={t("brand.homeAria")} className="flex items-center gap-3">
            <LogoTile size="md" />
            <span className="text-base font-bold tracking-tight">EWMS</span>
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <GuideLanguageLink
              href={`?lang=${other}`}
              lang={other}
              label={t("guide.readIn", { language: LOCALE_NAMES[other] })}
            />
            <GuidePrintButton label={t("guide.print")} />
            <Link href="/" className={cn(buttonVariants({ size: "sm" }), "h-11")}>
              {t("guide.openApp")}
            </Link>
          </div>
        </header>

        <div className="mb-8 mt-8">
          <h1 className="text-3xl font-bold tracking-tight">{t("guide.title")}</h1>
          <p className="mt-2 text-base text-muted-foreground">{t("guide.intro")}</p>
          <p className="mt-1 text-xs text-muted-foreground">{t("guide.sampleData")}</p>
        </div>

        <div className="gap-10 lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
          {/* Phone: a collapsed list at the top. Wide screens: a column that stays in view while reading. */}
          <details className="mb-6 rounded-2xl border border-border/70 bg-card p-1 lg:hidden print:hidden">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-xl px-3 text-sm font-semibold">
              {t("guide.contents")}
              <ChevronDown className="h-4 w-4" aria-hidden />
            </summary>
            <nav aria-label={t("guide.contents")} className="px-1 pb-2">
              {toc}
            </nav>
          </details>
          <nav
            aria-label={t("guide.contents")}
            className="sticky top-6 hidden max-h-[calc(100dvh-3rem)] self-start overflow-y-auto lg:block print:hidden"
          >
            <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground [&:lang(hi)]:tracking-normal">
              {t("guide.contents")}
            </p>
            {toc}
          </nav>

          <article className="min-w-0 max-w-3xl">
            <GuideMarkdown tokens={guide.tokens} locale={locale} sizes={sizes} />
            <p className="mt-12 print:hidden">
              <a
                href="#top"
                className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-primary hover:underline"
              >
                <ArrowUp className="h-4 w-4" aria-hidden />
                {t("guide.backToTop")}
              </a>
            </p>
          </article>
        </div>

        <BrandDisclaimer className="mt-10">{t("brand.disclaimer")}</BrandDisclaimer>
      </div>
    </main>
  );
}
