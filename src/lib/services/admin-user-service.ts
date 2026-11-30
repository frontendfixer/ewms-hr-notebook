import { prisma } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { isAdminRole, isBanActive } from "@/lib/admin-access";
import { clampPage, type AdminStatus } from "@/lib/admin-paging";

export const ADMIN_PAGE_SIZE = 25;

/**
 * What the admin overview may show: who the account is and its sign-in state.
 * Deliberately nothing from the person's records (events, balances, claims,
 * profile): admins moderate accounts, they don't read people's data.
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

/** The same rule as isBanActive, evaluated in the database. */
function suspendedWhere(now: Date): Prisma.UserWhereInput {
  return { banned: true, OR: [{ banExpires: null }, { banExpires: { gt: now } }] };
}

export const adminUserService = {
  countAdmins(): Promise<number> {
    return prisma.user.count({ where: ADMIN_WHERE });
  },

  async list(input: { query?: string; status?: AdminStatus; page?: number }): Promise<AdminUserPage> {
    const query = input.query?.trim();
    const status = input.status ?? "all";
    // One clock for the whole request, so the counts, the filter and the rows agree.
    const now = new Date();
    const search: Prisma.UserWhereInput = query
      ? { OR: [{ name: { contains: query } }, { email: { contains: query } }] }
      : {};
    const filters: Record<AdminStatus, Prisma.UserWhereInput> = {
      all: search,
      admins: { AND: [search, ADMIN_WHERE] },
      suspended: { AND: [search, suspendedWhere(now)] },
    };

    const [all, admins, suspended, adminCount] = await Promise.all([
      prisma.user.count({ where: filters.all }),
      prisma.user.count({ where: filters.admins }),
      prisma.user.count({ where: filters.suspended }),
      adminUserService.countAdmins(),
    ]);
    const counts = { all, admins, suspended };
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
      })),
      counts,
      total,
      page,
      pageCount,
      adminCount,
    };
  },
};
