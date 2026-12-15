import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { Prisma, PrismaClient } from "@/generated/prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

function createAdapter() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not set");
  }
  const parsed = new URL(url);
  const allowPublicKeyRetrieval =
    parsed.searchParams.get("allowPublicKeyRetrieval") !== "false";
  const sslParam = (
    parsed.searchParams.get("ssl") ??
    parsed.searchParams.get("sslmode") ??
    ""
  ).toLowerCase();
  const ssl =
    sslParam === "true" || sslParam === "1" || sslParam === "require" || sslParam === "required"
      ? { rejectUnauthorized: false }
      : sslParam === "verify-full" || sslParam === "verify_identity" || sslParam === "verify-ca"
        ? { rejectUnauthorized: true }
        : undefined;
  return new PrismaMariaDb({
    host: parsed.hostname,
    port: parsed.port ? Number(parsed.port) : 3306,
    user: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
    database: parsed.pathname.replace(/^\//, ""),
    connectionLimit: 5,
    allowPublicKeyRetrieval,
    ...(ssl ? { ssl } : {}),
  });
}

/** Default interactive tx timeout is 5s; remote MariaDB often needs more headroom. */
export const INTERACTIVE_TX_OPTIONS = {
  maxWait: 10_000,
  timeout: 20_000,
} as const;

/**
 * Serialize per-user mutations (accruals, balance updates, settlement creation)
 * inside an interactive transaction without requiring schema changes.
 */
export async function lockUserRow(tx: Prisma.TransactionClient, userId: string): Promise<void> {
  if (typeof tx.$queryRaw !== "function") return;
  await tx.$queryRaw`SELECT id FROM user WHERE id = ${userId} FOR UPDATE`;
}

/** Serialize status transitions or reverts on a single work event inside a transaction. */
export async function lockWorkEventRow(
  tx: Prisma.TransactionClient,
  userId: string,
  eventId: string,
): Promise<void> {
  if (typeof tx.$queryRaw !== "function") return;
  await tx.$queryRaw`SELECT id FROM work_event WHERE id = ${eventId} AND userId = ${userId} FOR UPDATE`;
}

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    adapter: createAdapter(),
    transactionOptions: INTERACTIVE_TX_OPTIONS,
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
