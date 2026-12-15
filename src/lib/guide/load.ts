// Reads the guide from disk. Server only (it uses `fs`); the pure parsing is in `parse.ts`.
//
// The Markdown lives in docs/guide/<lang>.md and the screenshots in public/guide/<lang>/. Production
// reads each file once and keeps it; development reads it on every request so an edit shows on refresh.

import { open, readFile } from "node:fs/promises";
import path from "node:path";
import type { Locale } from "@/i18n/config";
import { readImageSize, type ImageSize } from "./image-size";
import { parseGuide, type ParsedGuide } from "./parse";

const cache = process.env.NODE_ENV === "production";
const guides = new Map<Locale, Promise<ParsedGuide>>();
const sizes = new Map<string, Promise<ImageSize | null>>();

export function guideFile(locale: Locale): string {
  return path.join(process.cwd(), "docs", "guide", `${locale}.md`);
}

export function guideImageFile(locale: Locale, name: string): string {
  return path.join(process.cwd(), "public", "guide", locale, name);
}

export function loadGuide(locale: Locale): Promise<ParsedGuide> {
  const read = async () => parseGuide(await readFile(guideFile(locale), "utf8"), locale);
  if (!cache) return read();
  let found = guides.get(locale);
  if (!found) {
    found = read();
    // A failed read must not be remembered, or the guide would stay down until a restart.
    found.catch(() => guides.delete(locale));
    guides.set(locale, found);
  }
  return found;
}

async function readSize(file: string): Promise<ImageSize | null> {
  try {
    const handle = await open(file, "r");
    try {
      const head = Buffer.alloc(32);
      const { bytesRead } = await handle.read(head, 0, 32, 0);
      return readImageSize(head.subarray(0, bytesRead));
    } finally {
      await handle.close();
    }
  } catch {
    return null;
  }
}

/** Pixel sizes of the guide's screenshots by file name; a missing or unreadable file is simply absent. */
export async function loadImageSizes(locale: Locale, names: string[]): Promise<Record<string, ImageSize>> {
  const found: Record<string, ImageSize> = {};
  await Promise.all(
    [...new Set(names)].map(async (name) => {
      const file = guideImageFile(locale, name);
      let size = cache ? sizes.get(file) : undefined;
      if (!size) {
        size = readSize(file);
        if (cache) sizes.set(file, size);
      }
      const resolved = await size;
      if (resolved) found[name] = resolved;
    }),
  );
  return found;
}
