import Link from "next/link";
import { Ban, ChevronLeft, ChevronRight, Search, ShieldCheck, UserRound } from "lucide-react";
import { requireAdmin } from "@/lib/auth-server";
import { adminUserService, ADMIN_PAGE_SIZE, type AdminUserRow } from "@/lib/services/admin-user-service";
import { buildAdminHref, parseStatus, type AdminStatus } from "@/lib/admin-paging";
import { ADMIN_PERIODS, PERIOD_LABELS, parsePeriod, type AdminPeriod } from "@/lib/admin-usage";
import { AccountDialog, ADMIN_RESULTS_ID, type AccountSummary } from "@/components/admin/account-dialog";
import { UserAvatar } from "@/components/user-avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn, formatDate } from "@/lib/utils";

export const metadata = { title: "Admin · Users" };

const FILTERS: { key: AdminStatus; label: string; noun: [string, string] }[] = [
  { key: "all", label: "All", noun: ["account", "accounts"] },
  { key: "admins", label: "Admins", noun: ["admin", "admins"] },
  { key: "suspended", label: "Suspended", noun: ["suspended account", "suspended accounts"] },
  { key: "inactive", label: "No items", noun: ["account with no items", "accounts with no items"] },
];

/** Desktop columns: Account / Access / Sessions / Items / Last session activity / chevron. */
const COLUMNS = "lg:grid lg:grid-cols-[minmax(0,1fr)_9rem_5.5rem_6rem_10rem_1rem] lg:gap-4";

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** Icon + text, so the state never depends on colour alone. */
function Tag({
  icon: Icon,
  tone,
  children,
}: {
  icon: typeof Ban;
  tone: "self" | "admin" | "suspended";
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-px text-[11px] font-medium leading-5",
        tone === "self" && "bg-muted text-foreground",
        tone === "admin" && "bg-primary/10 text-primary",
        tone === "suspended" && "bg-destructive/10 text-destructive",
      )}
    >
      <Icon className="h-3 w-3" aria-hidden />
      {children}
    </span>
  );
}

function toSummary(row: AdminUserRow): AccountSummary {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    isAdmin: row.isAdmin,
    banned: row.banned,
    banReason: row.banReason,
    banUntil: row.banned && row.banExpires ? formatDate(row.banExpires) : null,
    joined: formatDate(row.createdAt),
    lastActive: row.lastActiveAt ? formatDate(row.lastActiveAt) : null,
    activeSessions: row.activeSessions,
    itemsMonth: row.items.month,
    itemsYear: row.items.year,
    itemsAll: row.items.all,
    lastItem: row.items.lastAddedAt ? formatDate(row.items.lastAddedAt) : null,
  };
}

function UserRow({
  row,
  isSelf,
  adminCount,
  period,
}: {
  row: AdminUserRow;
  isSelf: boolean;
  adminCount: number;
  period: AdminPeriod;
}) {
  const items = row.items[period];
  return (
    <AccountDialog
      account={toSummary(row)}
      isSelf={isSelf}
      adminCount={adminCount}
      triggerClassName={cn(
        "flex min-h-14 w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-accent/40 active:bg-accent/60 focus-visible:relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring lg:px-4",
        COLUMNS,
      )}
    >
      <span className="flex min-w-0 flex-1 items-center gap-3">
        <UserAvatar name={row.name} image={row.image} size="sm" decorative />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{row.name}</span>
          <span className="block truncate text-xs text-muted-foreground">{row.email}</span>
          {(isSelf || row.isAdmin || row.banned) && (
            <span className={cn("mt-1 flex flex-wrap gap-1", !isSelf && "lg:hidden")}>
              {isSelf && (
                <Tag icon={UserRound} tone="self">
                  You
                </Tag>
              )}
              {row.isAdmin && (
                <span className="contents lg:hidden">
                  <Tag icon={ShieldCheck} tone="admin">
                    Admin
                  </Tag>
                </span>
              )}
              {row.banned && (
                <span className="contents lg:hidden">
                  <Tag icon={Ban} tone="suspended">
                    Suspended
                  </Tag>
                </span>
              )}
            </span>
          )}
        </span>
      </span>
      <span className="hidden flex-wrap gap-1 lg:flex">
        <span className="sr-only">Access: </span>
        {row.isAdmin ? (
          <Tag icon={ShieldCheck} tone="admin">
            Admin
          </Tag>
        ) : (
          <span className="text-sm text-muted-foreground">Member</span>
        )}
        {row.banned && (
          <Tag icon={Ban} tone="suspended">
            Suspended
          </Tag>
        )}
      </span>
      <span className="hidden text-sm tabular-nums lg:block">
        <span className="sr-only">Active sessions: </span>
        {row.activeSessions}
      </span>
      {/* Items added in the selected period: a column on desktop, a stacked count on phones. */}
      <span className="shrink-0 text-right lg:text-left">
        <span className="sr-only">Items added {PERIOD_LABELS[period].phrase}: </span>
        <span
          className={cn(
            "block text-sm font-medium tabular-nums",
            items === 0 && "font-normal text-muted-foreground",
          )}
        >
          {items}
        </span>
        <span aria-hidden className="block text-[11px] leading-3 text-muted-foreground lg:hidden">
          {items === 1 ? "item" : "items"}
        </span>
      </span>
      <span className="hidden text-sm text-muted-foreground lg:block">
        <span className="sr-only">Last session activity: </span>
        {row.lastActiveAt ? (
          formatDate(row.lastActiveAt)
        ) : (
          <>
            <span aria-hidden>—</span>
            <span className="sr-only">no active sessions</span>
          </>
        )}
      </span>
      <ChevronRight className="-mr-1 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
    </AccountDialog>
  );
}

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const me = await requireAdmin();
  const params = await searchParams;
  const q = first(params.q)?.trim() ?? "";
  const status = parseStatus(params.status);
  const period = parsePeriod(params.period);
  const { rows, counts, total, page, pageCount, adminCount } = await adminUserService.list({
    query: q,
    status,
    period,
    page: Number(first(params.page)),
  });

  const filter = FILTERS.find((f) => f.key === status) ?? FILTERS[0];
  const from = (page - 1) * ADMIN_PAGE_SIZE + 1;
  const to = from + rows.length - 1;
  const noun = filter.noun[total === 1 ? 0 : 1];
  // "No items" depends on the period, so say which one.
  const inPeriod =
    status !== "inactive" ? "" : period === "all" ? " ever" : ` ${PERIOD_LABELS[period].phrase}`;
  const summary =
    total === 0
      ? `No ${filter.noun[1]}${inPeriod}${q ? ` match “${q}”` : ""}`
      : `${pageCount > 1 ? `${from}–${to} of ${total}` : total} ${noun}${inPeriod}${q ? ` matching “${q}”` : ""}`;
  const nobodyYet = counts.all === 0 && !q;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold leading-tight lg:text-xl">Users</h1>
        <p className="text-sm text-muted-foreground">
          Manage account access and sign-in. You see how many items people add, never what they are.
        </p>
      </div>

      {/* The one sticky part: finding the right account is the main job here. */}
      <div className="sticky top-[calc(var(--admin-bar)+env(safe-area-inset-top))] z-20 -mx-4 space-y-2 border-b border-border/60 bg-background/95 px-4 py-2 backdrop-blur lg:-mx-6 lg:flex lg:items-center lg:gap-4 lg:space-y-0 lg:px-6">
        <form action="/admin" role="search" className="flex min-w-0 gap-2 lg:max-w-md lg:flex-1">
          {status !== "all" && <input type="hidden" name="status" value={status} />}
          {period !== "month" && <input type="hidden" name="period" value={period} />}
          <label htmlFor="admin-search" className="sr-only">
            Search by name or email
          </label>
          <div className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <input
              id="admin-search"
              type="search"
              name="q"
              defaultValue={q}
              placeholder="Name or email"
              autoComplete="off"
              enterKeyHint="search"
              className="h-11 w-full rounded-xl border border-input bg-background pl-9 pr-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
            />
          </div>
          <Button type="submit" variant="secondary" className="h-11 shrink-0">
            Search
          </Button>
        </form>

        <nav
          aria-label="Filter accounts"
          className="-mx-4 flex gap-1.5 overflow-x-auto px-4 [scrollbar-width:none] lg:mx-0 lg:ml-auto lg:px-0 [&::-webkit-scrollbar]:hidden"
        >
          {FILTERS.map(({ key, label }) => {
            const active = key === status;
            return (
              <Link
                key={key}
                href={buildAdminHref(q, key, 1, period)}
                aria-current={active ? "true" : undefined}
                className={cn(
                  "flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:min-h-9",
                  active
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border bg-card text-muted-foreground hover:bg-accent",
                )}
              >
                {label}
                <span className={cn("tabular-nums", active ? "text-primary/80" : "text-muted-foreground")}>
                  {counts[key]}
                </span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <p
          id={ADMIN_RESULTS_ID}
          tabIndex={-1}
          aria-live="polite"
          className="min-w-0 break-words px-1 text-xs text-muted-foreground focus-visible:outline-none"
        >
          {summary}
        </p>
        {/* Which period the item counts cover. */}
        <nav aria-label="Period for item counts" className="flex items-center gap-2 text-xs text-muted-foreground">
          <span aria-hidden>Items</span>
          <div className="flex rounded-full border border-border bg-card p-0.5">
            {ADMIN_PERIODS.map((p) => (
              <Link
                key={p}
                href={buildAdminHref(q, status, 1, p)}
                aria-current={p === period ? "true" : undefined}
                className={cn(
                  "flex min-h-9 items-center rounded-full px-3 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  p === period ? "bg-primary/10 text-primary" : "hover:bg-accent",
                )}
              >
                {PERIOD_LABELS[p].short}
              </Link>
            ))}
          </div>
        </nav>
      </div>

      {rows.length === 0 ? (
        <Card className="px-4 py-10 text-center">
          <p className="text-sm font-medium">{nobodyYet ? "No users yet" : "No matching accounts"}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {nobodyYet
              ? "Accounts appear here after someone signs in for the first time."
              : status === "inactive" && !q
                ? "Everyone added something in this period."
                : "Try another name or email, or show everyone."}
          </p>
          {!nobodyYet && (
            <Link
              href="/admin"
              className="mt-3 inline-flex min-h-11 items-center rounded-xl px-3 text-sm font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Reset filters
            </Link>
          )}
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div
            aria-hidden
            className={cn(
              "hidden border-b border-border/60 px-4 py-2 text-xs font-medium text-muted-foreground",
              COLUMNS,
            )}
          >
            <span>Account</span>
            <span>Access</span>
            <span>Sessions</span>
            <span>Items · {PERIOD_LABELS[period].short.toLowerCase()}</span>
            <span>Last session activity</span>
            <span />
          </div>
          <ul aria-label="Accounts" className="divide-y divide-border/60">
            {rows.map((row) => (
              <li key={row.id}>
                <UserRow row={row} isSelf={row.id === me.id} adminCount={adminCount} period={period} />
              </li>
            ))}
          </ul>
        </Card>
      )}

      {pageCount > 1 && (
        <nav aria-label="Pages" className="flex items-center justify-between gap-2 text-sm">
          {page > 1 ? (
            <Link
              href={buildAdminHref(q, status, page - 1, period)}
              className="inline-flex min-h-11 items-center gap-1 rounded-xl px-2 font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden />
              Previous
            </Link>
          ) : (
            <span />
          )}
          <span className="text-muted-foreground">
            Page {page} of {pageCount}
          </span>
          {page < pageCount ? (
            <Link
              href={buildAdminHref(q, status, page + 1, period)}
              className="inline-flex min-h-11 items-center gap-1 rounded-xl px-2 font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Next
              <ChevronRight className="h-4 w-4" aria-hidden />
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </div>
  );
}
