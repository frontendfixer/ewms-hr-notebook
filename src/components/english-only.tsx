import { I18nProvider } from "@/i18n/client";
import { en } from "@/i18n/messages/en";

/**
 * Pins everything inside to English, whatever language the user chose. Admin is English only, so
 * the admin layout wraps its content in this: a shared component that calls `useT()` still reads
 * English there. (Lint also keeps `i18n` out of the admin files and the shared pieces they use;
 * this is the second line of defence.) Lives outside `components/i18n/` and `src/i18n/` on
 * purpose, so the admin layout may import it.
 */
export function EnglishOnly({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <I18nProvider locale="en" messages={en}>
      <div lang="en" className={className}>
        {children}
      </div>
    </I18nProvider>
  );
}
