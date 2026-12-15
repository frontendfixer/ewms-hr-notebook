import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { APP_COMMIT, APP_VERSION } from "@/lib/app-version";

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json(
      { status: "ok", version: APP_VERSION, commit: APP_COMMIT || undefined },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      { status: "degraded", version: APP_VERSION, commit: APP_COMMIT || undefined },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
