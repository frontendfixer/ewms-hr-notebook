import { prisma } from "@/lib/db";
import type { Prisma, WorkEventType } from "@/generated/prisma/client";
import { isAdminRole, isBanActive } from "@/lib/admin-access";
import { clampPage, type AdminStatus } from "@/lib/admin-paging";
import { ITEM_EVENT_TYPES, periodStart, type AdminPeriod } from "@/lib/admin-usage";

export const ADMIN_PAGE_SIZE = 25;

/** Item counts per account: numbers and one date, never the items themselves. */
export type AdminItemCounts = {
  month: number;
  year: number;
  all: number;
  /** When the latest live item was recorded; null if they have none. */
  lastAddedAt: Date | null;
};

/**
 * What the admin overview may show: who the account is, its sign-in state and
 * how much it is used (item counts). Deliberately nothing from the content of
 * the person's records (events, balances, claims, profile): admins moderate
 * accounts, they don't read people's data.
 */
export type AdminUserRow = {
  id: string;
  name: string;
  email: string;
  image: string | null;
  isAdmin: boolean;
  banned: boolean;
  banReason: string | null;
  banExpires: Date | null;
  createdAt: Date;
  /** Latest update of an unexpired session; null when none is active (not "never signed in"). */
  lastActiveAt: Date | null;
  activeSessions: number;
  items: AdminItemCounts;
};

export type AdminUserPage = {
  rows: AdminUserRow[];
  /** Chip counts, each within the current search. */
  counts: Record<AdminStatus, number>;
  /** Accounts matching the search and the selected filter. */
  total: number;
  page: number;
  pageCount: number;
  /** Admins in the whole system, whatever the search: explains the last-admin rule. */
  adminCount: number;
};

/** Users whose role list includes "admin" (the same rule as isAdminRole). */
const ADMIN_WHERE: Prisma.UserWhereInput = {
  OR: [
    { role: "admin" },
    { role: { startsWith: "admin," } },
    { role: { endsWith: ",admin" } },
    { role: { contains: ",admin," } },
  ],
};

/** Live entries of the kinds people add by hand, recorded since `from` (or ever). */
function itemsWhere(from: Date | null): Prisma.WorkEventWhereInput {
  return {
    eventType: { in: ITEM_EVENT_TYPES as unknown as WorkEventType[] },
    voidedAt: null,
    ...(from ? { recordedAt: { gte: from } } : {}),
  };
}

/** Counts per user for `userIds` since `from`, plus the latest recording time. */
async function countItems(userIds: string[], from: Date | null) {
  const groups = await prisma.workEvent.groupBy({
    by: ["userId"],
    where: { userId: { in: userIds }, ...itemsWhere(from) },
    _count: { _all: true },
    _max: { recordedAt: true },
  });
  return new Map(groups.map((g) => [g.userId, { count: g._count._all, last: g._max.recordedAt }]));
}

/** The same rule as isBanActive, evaluated in the database. */
function suspendedWhere(now: Date): Prisma.UserWhereInput {
  return { banned: true, OR: [{ banExpires: null }, { banExpires: { gt: now } }] };
}

export const adminUserService = {
  countAdmins(): Promise<number> {
    return prisma.user.count({
      where: { AND: [ADMIN_WHERE, { NOT: suspendedWhere(new Date()) }] },
    });
  },

  async list(input: {
    query?: string;
    status?: AdminStatus;
    page?: number;
    period?: AdminPeriod;
  }): Promise<AdminUserPage> {
    const query = input.query?.trim();
    const status = input.status ?? "all";
    // One clock for the whole request, so the counts, the filter and the rows agree.
    const now = new Date();
    const search: Prisma.UserWhereInput = query
      ? { OR: [{ name: { contains: query } }, { email: { contains: query } }] }
      : {};
    const period = input.period ?? "month";
    const since = periodStart(period, now);
    const filters: Record<AdminStatus, Prisma.UserWhereInput> = {
      all: search,
      admins: { AND: [search, ADMIN_WHERE] },
      suspended: { AND: [search, suspendedWhere(now)] },
      // Nothing added in the selected period: who signed up and went quiet.
      inactive: { AND: [search, { workEvents: { none: itemsWhere(since) } }] },
    };

    const [all, admins, suspended, inactive, adminCount] = await Promise.all([
      prisma.user.count({ where: filters.all }),
      prisma.user.count({ where: filters.admins }),
      prisma.user.count({ where: filters.suspended }),
      prisma.user.count({ where: filters.inactive }),
      adminUserService.countAdmins(),
    ]);
    const counts = { all, admins, suspended, inactive };
    const total = counts[status];
    const pageCount = Math.max(1, Math.ceil(total / ADMIN_PAGE_SIZE));
    const page = clampPage(input.page, pageCount);

    const users =
      total === 0
        ? []
        : await prisma.user.findMany({
            where: filters[status],
            orderBy: [{ createdAt: "desc" }, { id: "asc" }],
            skip: (page - 1) * ADMIN_PAGE_SIZE,
            take: ADMIN_PAGE_SIZE,
            select: {
              id: true,
              name: true,
              email: true,
              image: true,
              role: true,
              banned: true,
              banReason: true,
              banExpires: true,
              createdAt: true,
              sessions: { where: { expiresAt: { gt: now } }, select: { updatedAt: true } },
            },
          });

    // Count each window for just this page's users (at most one page of them).
    const ids = users.map((u) => u.id);
    const [inMonth, inYear, ever] = ids.length
      ? await Promise.all([
          countItems(ids, periodStart("month", now)),
          countItems(ids, periodStart("year", now)),
          countItems(ids, null),
        ])
      : [new Map(), new Map(), new Map()];

    return {
      rows: users.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        image: u.image,
        isAdmin: isAdminRole(u.role),
        banned: isBanActive(u, now),
        banReason: u.banReason,
        banExpires: u.banExpires,
        createdAt: u.createdAt,
        lastActiveAt: u.sessions.reduce<Date | null>(
          (latest, s) => (!latest || s.updatedAt > latest ? s.updatedAt : latest),
          null,
        ),
        activeSessions: u.sessions.length,
        items: {
          month: inMonth.get(u.id)?.count ?? 0,
          year: inYear.get(u.id)?.count ?? 0,
          all: ever.get(u.id)?.count ?? 0,
          lastAddedAt: ever.get(u.id)?.last ?? null,
        },
      })),
      counts,
      total,
      page,
      pageCount,
      adminCount,
    };
  },
};
