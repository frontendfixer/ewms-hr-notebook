// The user guide's two Markdown files (docs/guide/en.md, docs/guide/hi.md) and the screenshots they show.
// These checks keep the two languages in step and the images real, so an edit that breaks the guide fails here.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ALLOWED_LATIN, GLOSSARY } from "@/i18n/glossary";
import { LOCALES, type Locale } from "@/i18n/config";
import { parseGuide, safeHref } from "@/lib/guide/parse";
import { CATALOGS, HINDI_BANNED_VARIANTS } from "./i18n-helpers";

const ROOT = process.cwd();
const read = (locale: Locale) => readFileSync(path.join(ROOT, "docs", "guide", `${locale}.md`), "utf8");
const MD = { en: read("en"), hi: read("hi") } as const;
const PARSED = { en: parseGuide(MD.en, "en"), hi: parseGuide(MD.hi, "hi") } as const;

/** Per-file and per-language limits keep the repository (and the first visit to the guide) light. */
const MAX_IMAGE_BYTES = 220 * 1024;
const MAX_LANGUAGE_BYTES = 4.5 * 1024 * 1024;

/** Latin words the Hindi guide may use besides the catalog's ALLOWED_LATIN: names of browsers and systems, and the
 * labels those browsers show (the guide quotes them as the browser writes them), and the language names. */
const GUIDE_LATIN = [
  ...ALLOWED_LATIN,
  "Chrome",
  "Safari",
  "Edge",
  "Android",
  "iPhone",
  "English",
  "Install app",
  "Add to Home screen",
  "Add to Home Screen",
  "Share",
];

describe.each(LOCALES)("the %s guide", (locale) => {
  const parsed = PARSED[locale];
  const md = MD[locale];

  it("has one title, and every section heading carries an ASCII anchor comment", () => {
    expect(parsed.title).toBeTruthy();
    const headings = md.split("\n").flatMap((line, i, lines) => (/^#{2,3} /.test(line) ? [{ line, before: lines[i - 1] }] : []));
    expect(headings.length).toBe(parsed.headings.length);
    for (const { line, before } of headings) {
      expect(before, `no anchor before "${line}"`).toMatch(/^<!-- anchor: [a-z0-9]+(-[a-z0-9]+)* -->$/);
    }
  });

  it("has unique anchors, and every in-page link points at one", () => {
    const ids = parsed.headings.map((h) => h.id);
    expect(new Set(ids).size).toBe(ids.length);
    const links = [...md.matchAll(/\]\(#([^)]+)\)/g)].map((m) => m[1]);
    for (const link of links) expect(ids, `#${link}`).toContain(link);
  });

  it("has only safe links and no raw HTML other than anchor comments", () => {
    for (const [, href] of md.matchAll(/(?<!!)\[[^\]]*\]\(([^)\s]+)\)/g)) {
      expect(safeHref(href), `link ${href}`).not.toBeNull();
    }
    const html = md.replace(/<!-- anchor: [a-z0-9-]+ -->/g, "").replace(/`[^`]*`/g, "");
    expect(html, "raw HTML").not.toMatch(/<\/?[a-zA-Z!][^>]*>/);
  });

  it("shows only its own language's screenshots, and every one exists and has alt text", () => {
    const refs = [...md.matchAll(/!\[([^\]]*)\]\(([^)\s]+)\)/g)];
    expect(refs.length).toBeGreaterThan(20);
    for (const [, alt, src] of refs) {
      expect(alt.trim(), `alt text for ${src}`).not.toBe("");
      expect(src, src).toMatch(new RegExp(`^\\.\\./\\.\\./public/guide/${locale}/[a-z0-9]+(-[a-z0-9]+)*\\.webp$`));
      expect(existsSync(path.join(ROOT, "docs", "guide", src)), `${src} is missing`).toBe(true);
    }
  });

  it("has no screenshot nobody shows, and stays inside the size budget", () => {
    const dir = path.join(ROOT, "public", "guide", locale);
    const used = new Set(parsed.images.map((image) => image.name));
    let total = 0;
    for (const file of readdirSync(dir)) {
      expect(used.has(file), `${file} is not shown in ${locale}.md`).toBe(true);
      const size = statSync(path.join(dir, file)).size;
      expect(size, `${file} is ${Math.round(size / 1024)} KB`).toBeLessThanOrEqual(MAX_IMAGE_BYTES);
      total += size;
    }
    expect(total, `${locale} screenshots are ${(total / 1048576).toFixed(1)} MB`).toBeLessThanOrEqual(MAX_LANGUAGE_BYTES);
  });
});

describe("English and Hindi stay in step", () => {
  it("have the same sections, in the same order, with the same anchors", () => {
    const shape = (l: Locale) => PARSED[l].headings.map((h) => `${h.level}:${h.id}`);
    expect(shape("hi")).toEqual(shape("en"));
  });

  it("show the same screenshots in the same order", () => {
    const names = (l: Locale) => PARSED[l].images.map((image) => image.name);
    expect(names("hi")).toEqual(names("en"));
  });

  it("link to the same places", () => {
    const links = (l: Locale) => [...MD[l].matchAll(/(?<!!)\[[^\]]*\]\(([^)\s]+)\)/g)].map((m) => m[1]);
    expect(links("hi")).toEqual(links("en"));
  });
});

describe("the Hindi guide follows the glossary", () => {
  const prose = MD.hi
    .replace(/<!-- anchor: [a-z0-9-]+ -->/g, "")
    .replace(/\]\([^)]*\)/g, "]") // link and image targets
    .replace(/`[^`]*`/g, ""); // inline code: keys, numbers, URLs

  it("is Devanagari, with Latin only for brand, browser and language names", () => {
    const stripped = GUIDE_LATIN.reduce((text, word) => text.replaceAll(word, ""), prose);
    const latin = stripped.match(/[A-Za-z]+/g) ?? [];
    expect(latin, "Latin words in the Hindi guide").toEqual([]);
    expect(prose).not.toMatch(/[०-९]/); // Latin digits only, as in the app
  });

  it("never uses a spelling the glossary rules out", () => {
    for (const variant of HINDI_BANNED_VARIANTS) expect(prose, variant).not.toContain(variant);
  });

  it("spells each glossary term the glossary way in the section where English uses it", () => {
    const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const usedIn = (english: string, term: string) =>
      new RegExp(`(?<![A-Za-z])${escape(term)}${term === term.toUpperCase() ? "" : "s?"}(?![A-Za-z])`, term === term.toUpperCase() ? "" : "i").test(english);
    const hasWord = (hindi: string, term: string) =>
      new RegExp(`(?<![\\p{L}\\p{M}])${escape(term)}(?![\\p{L}\\p{M}])`, "u").test(hindi);

    /** Text of each `##` section by anchor, ignoring link targets, image paths, code and anchors. */
    const sections = (md: string) => {
      const clean = md.replace(/\]\([^)]*\)/g, "]").replace(/`[^`]*`/g, "");
      const out = new Map<string, string>();
      for (const part of clean.split(/(?=<!-- anchor: [a-z0-9-]+ -->\n## )/)) {
        const id = /^<!-- anchor: ([a-z0-9-]+) -->\n## /.exec(part)?.[1];
        if (id) out.set(id, part);
      }
      return out;
    };
    const en = sections(MD.en);
    const hi = sections(MD.hi);
    expect(en.size).toBeGreaterThan(10);
    const missing: string[] = [];
    for (const [id, english] of en) {
      const hindi = hi.get(id) ?? "";
      // Terms are looked for outside UI-name-free asides only; a term in English must appear in the Hindi section.
      for (const term of GLOSSARY) {
        if (usedIn(english, term.en) && !hasWord(hindi, term.hi)) missing.push(`${id}: "${term.en}" -> "${term.hi}"`);
      }
    }
    expect(missing).toEqual([]);
  });
});

describe("the guide quotes the app's own words", () => {
  /** Bold text that is explanation, not a name on screen. Keep this short; a new entry needs a reason. */
  const PROSE_BOLD: Record<Locale, string[]> = {
    en: [
      "personal HR notebook for Indian Railways work", "Good to know", "not applied in HRMS", "expires first", "English", "हिन्दी", "Step 1 of 3: Your profile",
      "Step 2 of 3: Pay & rest day", "Step 3 of 3: Leave balances", "Tip", "Important", "once a month",
      "skip your weekly rest day and holidays", "The + button", "The search bar", "Pay Level 7 and below",
      // Names the browser or phone shows, quoted as it writes them.
      "Android (Chrome)", "iPhone (Safari)", "Computer (Chrome or Edge)", "⋮", "Install app", "Add to Home screen",
      "Add to Home Screen", "Share", "Save as PDF",
      // The questions of the FAQ.
      "Why is a day \"Not counted\" in my leave?", "Why can't I take CR leave for these dates?",
      "Why can't I record my night duty?", "My balance is different from HRMS", "I entered something wrong",
      "Can other people see my records?", "Which numbers does EWMS use for DA, NDA and TA?",
    ],
    hi: [
      "जरूरी बातें", "English", "हिन्दी", "चरण 1/3: आपकी प्रोफाइल", "चरण 2/3: पे और रेस्ट डे", "चरण 3/3: लीव बैलेंस",
      "सुझाव", "महीने में एक बार", "साप्ताहिक रेस्ट डे और छुट्टियाँ नहीं गिनी जातीं", "+ बटन", "खोज पट्टी",
      "पे लेवल 7 और उससे नीचे",
      "Android (Chrome)", "iPhone (Safari)", "कंप्यूटर (Chrome या Edge)", "⋮", "Install app", "Add to Home screen",
      "Add to Home Screen", "Share", "पीडीएफ के रूप में सेव करें",
      "मेरी लीव में कोई दिन “गिनती में नहीं” क्यों दिख रहा है?", "इन तारीखों पर सीआर लीव क्यों नहीं ली जा रही?",
      "नाइट ड्यूटी दर्ज क्यों नहीं हो रही?", "मेरा बैलेंस एचआरएमएस से अलग है", "मैंने कुछ गलत भर दिया",
      "क्या मेरे रिकॉर्ड दूसरे लोग देख सकते हैं?", "EWMS डीए, एनडीए और टीए के लिए कौन-सी दरें इस्तेमाल करता है?",
    ],
  };

  /** Every `**bold**` run in a guide is the name of something in the app (a button, a screen, a status), so it
   * must be written exactly as the app's catalog has it. Explanatory bold is listed in PROSE_BOLD. */
  it.each(LOCALES)("%s: every bold UI name exists in the catalog", (locale) => {
    const catalog = Object.values(CATALOGS[locale]).flatMap((m) => (typeof m === "string" ? [m] : Object.values(m)));
    const known = (text: string) => catalog.some((value) => value.includes(text));
    const bolds = [...new Set([...MD[locale].matchAll(/\*\*([^*\n]+)\*\*/g)].map((m) => m[1].trim().replace(/[.:,;।]$/, "")))];
    const unknown = bolds.filter((b) => !known(b) && !PROSE_BOLD[locale].includes(b));
    // Reported as one list so a maintainer sees every mismatch at once.
    expect(unknown, `bold text that is not a UI label in ${locale}.ts`).toEqual([]);
  });

  it("no two screenshots of one language are the same picture (a shot that did not scroll or open)", () => {
    for (const locale of LOCALES) {
      const dir = path.join(ROOT, "public", "guide", locale);
      const seen = new Map<string, string>();
      for (const file of readdirSync(dir)) {
        const hash = createHash("sha256").update(readFileSync(path.join(dir, file))).digest("hex");
        expect(seen.get(hash), `${locale}/${file} is identical to ${locale}/${seen.get(hash)}`).toBeUndefined();
        seen.set(hash, file);
      }
    }
  });
});
