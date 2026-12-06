/**
 * Deletes the service worker's runtime caches (pages, RSC payloads, ...), which hold
 * copies of signed-in pages. Called when a session ends so the next person on a
 * shared device can't open the previous person's pages offline. The precache (build
 * assets and the offline page) is kept so the app still loads.
 */
export async function clearPrivateCaches(): Promise<void> {
  if (typeof window === "undefined" || !("caches" in window)) return;
  try {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => !key.includes("precache")).map((key) => caches.delete(key)));
  } catch {
    // Storage blocked or unavailable: nothing to clear.
  }
}
