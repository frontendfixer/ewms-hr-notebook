import { NextResponse } from "next/server";
import { getI18n } from "@/i18n/server";
import { requireUserId } from "@/lib/auth-server";
import { serializeFeed } from "@/lib/feed-api";
import { feedService } from "@/lib/services/feed-service";

export async function GET() {
  const userId = await requireUserId();
  const i18n = await getI18n();
  const feed = await feedService.getFeed(userId);
  const balances = await feedService.getBalancesSummary(userId);
  // Display text follows the user's language; the entries' stored payloads and remarks stay out of the response.
  return NextResponse.json({ feed: serializeFeed(feed, i18n), balances });
}
