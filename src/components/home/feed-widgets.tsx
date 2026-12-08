import Link from "next/link";
import {
  AlertTriangle,
  Award,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Moon,
  Palmtree,
  Train,
  Wallet,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { DOMAIN_STYLES, domainLabel } from "@/lib/design-tokens";
import { cn, formatCurrency, formatShortDate, trimNumber } from "@/lib/utils";
import { activityText, reminderKey, reminderView } from "@/lib/feed-text";
import { leaveTypeShortLabel } from "@/lib/leave-types";
import type { I18n, PlainKey } from "@/i18n/translate";
import type { FeedItem } from "@/lib/services/feed-service";
import { EVENT_ICONS } from "@/components/event-icons";
import { getI18n } from "@/i18n/server";

type Reminder = Extract<FeedItem, { type: "REMINDER" }>;
type Activity = Extract<FeedItem, { type: "ACTIVITY" }>;

export function HomeHeader({
  greeting,
  today,
  holiday,
}: {
  greeting: string;
  today: string;
  /** "Diwali tomorrow", already worded in the user's language. */
  holiday?: string;
}) {
  return (
    <header className="min-w-0 px-1">
      <h1 className="truncate text-lg font-semibold leading-tight">{greeting}</h1>
      <p className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
        <span className="shrink-0">{today}</span>
        {holiday && (
          <>
            <span aria-hidden>·</span>
            <Link
              href="/settings/holidays"
              className="flex min-w-0 items-center gap-1 hover:text-foreground"
            >
              <CalendarDays className="h-3.5 w-3.5 shrink-0" aria-hidden />
              <span className="truncate">{holiday}</span>
            </Link>
          </>
        )}
      </p>
    </header>
  );
}

export async function BalancePanel({
  crBalance,
  clBalance,
  lapBalance,
  lhapBalance,
  pendingMoney,
}: {
  crBalance: number;
  clBalance: number;
  lapBalance: number;
  lhapBalance: number;
  pendingMoney: number;
}) {
  const { t, locale } = await getI18n();
  const tiles = [
    { id: "CR", label: domainLabel("CR", t), value: crBalance, href: "/timeline?filter=CR", domain: "CR" as const },
    { id: "CL", label: leaveTypeShortLabel("CL", t), value: clBalance, href: "/leaves", domain: "LEAVE" as const },
    { id: "LAP", label: leaveTypeShortLabel("LAP", t), value: lapBalance, href: "/leaves", domain: "LEAVE" as const },
    { id: "LHAP", label: leaveTypeShortLabel("LHAP", t), value: lhapBalance, href: "/leaves", domain: "LEAVE" as const },
  ];
  const due = pendingMoney > 0;

  return (
    <Card className="overflow-hidden">
      <div className="grid grid-cols-4 divide-x divide-border/60">
        {tiles.map(({ id, label, value, href, domain }) => {
          const styles = DOMAIN_STYLES[domain];
          return (
            <Link
              key={id}
              href={href}
              aria-label={t("home.balance.aria", { label, value: trimNumber(value), count: value })}
              className="flex flex-col items-center px-1 pb-2.5 pt-3 transition-colors hover:bg-accent/60 active:bg-accent"
            >
              <span
                className={cn(
                  "flex items-center gap-1 text-[11px] font-semibold",
                  styles.label,
                )}
              >
                <span className={cn("h-1.5 w-1.5 rounded-full", styles.dot)} aria-hidden />
                {label}
              </span>
              <span className="mt-0.5 text-xl font-bold tabular-nums leading-tight">
                {trimNumber(value)}
              </span>
              <span className="text-[10px] text-muted-foreground">{t("home.balance.days")}</span>
            </Link>
          );
        })}
      </div>
      <Link
        href="/claims"
        className={cn(
          "flex items-center gap-2 border-t border-border/60 px-3 py-2.5 text-sm transition-colors",
          due ? "bg-amber-500/10 hover:bg-amber-500/15" : "hover:bg-accent/60",
        )}
      >
        <Wallet
          className={cn(
            "h-4 w-4 shrink-0",
            due ? DOMAIN_STYLES.TRAVEL.label : "text-muted-foreground",
          )}
          aria-hidden
        />
        <span className="flex-1 text-muted-foreground">{t("home.claimsDue")}</span>
        <span
          className={cn(
            "font-semibold tabular-nums",
            due ? DOMAIN_STYLES.TRAVEL.label : "text-muted-foreground",
          )}
        >
          {due ? formatCurrency(pendingMoney, locale) : t("home.allSettled")}
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
      </Link>
    </Card>
  );
}

function ReminderRow({ item, i18n }: { item: Reminder; i18n: I18n }) {
  const urgent = item.priority === "high";
  const { title, body, action } = reminderView(item, i18n);
  return (
    <div className={cn("flex items-center gap-3 px-3 py-2.5", urgent && "bg-amber-500/10")}>
      <AlertTriangle
        className={cn(
          "h-4 w-4 shrink-0",
          urgent ? "text-amber-600 dark:text-amber-400" : "text-amber-500/70",
        )}
        aria-hidden
      />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium leading-snug">{title}</p>
        {body && <p className="text-xs text-muted-foreground">{body}</p>}
      </div>
      <Link
        href={action.href}
        className={cn(
          "inline-flex min-h-9 shrink-0 items-center justify-center rounded-lg px-3 py-1 text-center text-xs font-medium",
          urgent
            ? "bg-primary text-primary-foreground"
            : "bg-primary/10 text-primary hover:bg-primary/15",
        )}
      >
        {action.label}
      </Link>
    </div>
  );
}

const VISIBLE_REMINDERS = 2;

export async function AttentionList({ items }: { items: Reminder[] }) {
  if (items.length === 0) return null;
  const i18n = await getI18n();
  const { t } = i18n;
  const head = items.slice(0, VISIBLE_REMINDERS);
  const rest = items.slice(VISIBLE_REMINDERS);

  return (
    <section aria-labelledby="home-attention">
      <h2
        id="home-attention"
        className="mb-1.5 flex items-center gap-1.5 px-1 text-xs font-semibold text-muted-foreground"
      >
        {t("home.attention")}
        <span className="rounded-full bg-amber-500/15 px-1.5 py-px text-[11px] text-amber-700 dark:text-amber-300">
          {items.length}
        </span>
      </h2>
      <Card className="divide-y divide-border/60 overflow-hidden">
        {head.map((item) => (
          <ReminderRow key={reminderKey(item)} item={item} i18n={i18n} />
        ))}
        {rest.length > 0 && (
          <details className="group">
            <summary className="flex min-h-10 cursor-pointer list-none items-center justify-center gap-1 px-3 text-xs font-medium text-primary hover:bg-accent/60 [&::-webkit-details-marker]:hidden">
              <span className="group-open:hidden">{t("home.showMore", { count: rest.length })}</span>
              <span className="hidden group-open:inline">{t("home.showLess")}</span>
              <ChevronDown
                className="h-3.5 w-3.5 transition-transform group-open:rotate-180"
                aria-hidden
              />
            </summary>
            <div className="divide-y divide-border/60 border-t border-border/60">
              {rest.map((item) => (
                <ReminderRow key={reminderKey(item)} item={item} i18n={i18n} />
              ))}
            </div>
          </details>
        )}
      </Card>
    </section>
  );
}

const FIRST_RUN_ACTIONS = [
  { href: "/add/night-duty", label: "event.nightDuty", icon: Moon, domain: "NIGHT_DUTY" },
  { href: "/add/travel", label: "event.travel", icon: Train, domain: "TRAVEL" },
  { href: "/add/leave", label: "domain.LEAVE", icon: Palmtree, domain: "LEAVE" },
  { href: "/add/cr", label: "domain.CR", icon: Award, domain: "CR" },
] as const satisfies ReadonlyArray<{ href: string; label: PlainKey; icon: typeof Moon; domain: keyof typeof DOMAIN_STYLES }>;

export async function RecentActivity({ items }: { items: Activity[] }) {
  const i18n = await getI18n();
  const { t, locale } = i18n;
  if (items.length === 0) {
    return (
      <section aria-labelledby="home-start">
        <h2 id="home-start" className="mb-1.5 px-1 text-xs font-semibold text-muted-foreground">
          {t("home.getStarted")}
        </h2>
        <Card className="p-3">
          <p className="mb-2 text-sm text-muted-foreground">
            {t("home.firstEntry")}
          </p>
          <div className="grid grid-cols-4 gap-2">
            {FIRST_RUN_ACTIONS.map(({ href, label, icon: Icon, domain }) => {
              const styles = DOMAIN_STYLES[domain];
              return (
                <Link
                  key={href}
                  href={href}
                  className={cn(
                    "flex flex-col items-center gap-1 rounded-lg py-2.5 text-[11px] font-medium",
                    styles.card,
                    styles.label,
                  )}
                >
                  <Icon className="h-5 w-5" aria-hidden />
                  {t(label)}
                </Link>
              );
            })}
          </div>
        </Card>
      </section>
    );
  }

  return (
    <section aria-labelledby="home-recent">
      <div className="mb-1.5 flex items-center justify-between px-1">
        <h2 id="home-recent" className="text-xs font-semibold text-muted-foreground">
          {t("home.recent")}
        </h2>
        <Link href="/timeline" className="text-xs font-medium text-primary hover:underline">
          {t("home.viewAll")}
        </Link>
      </div>
      <Card className="divide-y divide-border/60 overflow-hidden">
        {items.map((item, i) => {
          const Icon = EVENT_ICONS[item.kind];
          const styles = DOMAIN_STYLES[item.kind];
          return (
            <Link
              key={item.id}
              href={`/timeline/${item.id}`}
              // Rows 4+ only fit on wider screens; mobile shows the latest three.
              className={cn(
                "min-h-11 min-w-0 items-center gap-3 px-3 py-2 transition-colors hover:bg-accent/60 active:bg-accent",
                i < 3 ? "flex" : "hidden sm:flex",
              )}
            >
              <span
                className={cn(
                  "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg",
                  styles.icon,
                )}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden />
              </span>
              <span className="min-w-0 flex-1 truncate text-sm">{activityText(item.event, i18n)}</span>
              <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                {formatShortDate(item.occurredAt, locale)}
              </span>
            </Link>
          );
        })}
      </Card>
    </section>
  );
}
