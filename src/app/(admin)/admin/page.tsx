import Link from "next/link";
import { Search } from "lucide-react";
import { requireAdmin } from "@/lib/auth-server";
import { adminUserService, type AdminUserRow } from "@/lib/services/admin-user-service";
import { UserActions } from "@/components/admin/user-actions";
import { UserAvatar } from "@/components/user-avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "Admin · Users" };

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <Card className="p-3">
      <p className="text-2xl font-semibold tabular-nums">{value}</p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </Card>
  );
}

function UserCard({ row, isSelf }: { row: AdminUserRow; isSelf: boolean }) {
  return (
    <Card className="space-y-3 p-3">
      <div className="flex items-start gap-3">
        <UserAvatar name={row.name} image={row.image} size="md" decorative />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{row.name}</p>
          <p className="truncate text-xs text-muted-foreground">{row.email}</p>
        </div>
        <div className="flex flex-wrap justify-end gap-1.5">
          {row.isAdmin && <Badge variant="info">Admin</Badge>}
          {row.banned && <Badge variant="critical">Suspended</Badge>}
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        Joined {formatDate(row.createdAt)} ·{" "}
        {row.lastActiveAt ? `Last seen ${formatDate(row.lastActiveAt)}` : "Not signed in"} ·{" "}
        {row.activeSessions} {row.activeSessions === 1 ? "session" : "sessions"}
      </p>
      {row.banned && (
        <p className="text-xs text-muted-foreground">
          Suspended{row.banReason ? `: ${row.banReason}` : ""}
          {row.banExpires ? ` (until ${formatDate(row.banExpires)})` : ""}
        </p>
      )}
      <UserActions
        userId={row.id}
        name={row.name}
        isAdmin={row.isAdmin}
        banned={row.banned}
        isSelf={isSelf}
        activeSessions={row.activeSessions}
      />
    </Card>
  );
}

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[]; page?: string | string[] }>;
}) {
  const me = await requireAdmin();
  const params = await searchParams;
  const q = first(params.q)?.trim() ?? "";
  const { rows, total, adminCount, bannedCount, page, pageCount } = await adminUserService.list({
    query: q,
    page: Number(first(params.page)),
  });

  const href = (p: number) => {
    const next = new URLSearchParams();
    if (q) next.set("q", q);
    if (p > 1) next.set("page", String(p));
    const qs = next.toString();
    return qs ? `/admin?${qs}` : "/admin";
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold leading-tight">Users</h1>
        <p className="text-sm text-muted-foreground">
          Accounts and sign-in only. Records, balances and claims are private to each person.
        </p>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <Stat label={q ? "Matching" : "Users"} value={total} />
        <Stat label="Admins" value={adminCount} />
        <Stat label="Suspended" value={bannedCount} />
      </div>

      <form action="/admin" className="flex gap-2" role="search">
        <div className="relative min-w-0 flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder="Search name or email"
            aria-label="Search users"
            className="h-10 w-full rounded-xl border border-input bg-background pl-9 pr-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
        <Button type="submit" variant="secondary">
          Search
        </Button>
      </form>

      {rows.length === 0 ? (
        <Card className="p-6 text-center text-sm text-muted-foreground">
          {q ? `No one matches “${q}”.` : "No users yet."}
        </Card>
      ) : (
        <ul className="space-y-3">
          {rows.map((row) => (
            <li key={row.id}>
              <UserCard row={row} isSelf={row.id === me.id} />
            </li>
          ))}
        </ul>
      )}

      {pageCount > 1 && (
        <nav aria-label="Pages" className="flex items-center justify-between text-sm">
          {page > 1 ? (
            <Link href={href(page - 1)} className="text-primary hover:underline">
              ← Previous
            </Link>
          ) : (
            <span />
          )}
          <span className="text-muted-foreground">
            Page {page} of {pageCount}
          </span>
          {page < pageCount ? (
            <Link href={href(page + 1)} className="text-primary hover:underline">
              Next →
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </div>
  );
}
