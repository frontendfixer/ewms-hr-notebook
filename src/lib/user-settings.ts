import { prisma } from "@/lib/db";
import { SETTING_KEYS } from "@/lib/design-tokens";
import { parseRestWeekday } from "@/lib/rest-day";

export async function getUserSetting(
  userId: string,
  key: string,
  defaultValue: string,
): Promise<string> {
  const setting = await prisma.userSetting.findUnique({
    where: { userId_key: { userId, key } },
  });
  return setting?.value ?? defaultValue;
}

/** The user's weekly rest day (`Date.getDay()`), Sunday unless changed in Settings. */
export async function getRestWeekday(userId: string): Promise<number> {
  const setting = await prisma.userSetting.findUnique({
    where: { userId_key: { userId, key: SETTING_KEYS.REST_WEEKDAY } },
  });
  return parseRestWeekday(setting?.value);
}
