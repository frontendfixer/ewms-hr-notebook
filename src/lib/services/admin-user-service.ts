import { prisma } from "@/lib/db";
import { isAdminRole, isBanActive } from "@/lib/admin-access";
import { clampPage } from "@/lib/admin-paging";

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
  lastActiveAt: Date | null;
  activeSessions: number;
};

export type AdminUserPage = {
  rows: AdminUserRow[];
  total: number;
  adminCount: number;
  bannedCount: number;
  page: number;
  pageCount: number;
};

export const adminUserService = {
  /** Users whose role list includes "admin" (the same rule as isAdminRole). */
  countAdmins(): Promise<number> {
    return prisma.user.count({
      where: {
        OR: [
          { role: "admin" },
          { role: { startsWith: "admin," } },
          { role: { endsWith: ",admin" } },
          { role: { contains: ",admin," } },
        ],
      },
    });
  },

  async list(input: { query?: string; page?: number }): Promise<AdminUserPage> {
    const query = input.query?.trim();
    const where = query
      ? { OR: [{ name: { contains: query } }, { email: { contains: query } }] }
      : {};
    const now = new Date();

    const [total, adminCount, bannedUsers] = await Promise.all([
      prisma.user.count({ where }),
      adminUserService.countAdmins(),
      prisma.user.findMany({
        where: { banned: true },
        select: { banned: true, banExpires: true },
      }),
    ]);
    const pageCount = Math.max(1, Math.ceil(total / ADMIN_PAGE_SIZE));
    const page = clampPage(input.page, pageCount);

    const users = await prisma.user.findMany({
      where,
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
      total,
      adminCount,
      bannedCount: bannedUsers.filter((u) => isBanActive(u, now)).length,
      page,
      pageCount,
    };
  },
};
