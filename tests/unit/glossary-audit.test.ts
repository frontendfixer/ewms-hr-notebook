// The glossary lives in three places: the readable doc, the checked copy (src/i18n/glossary.ts) and the
// catalog (hi.ts). Phase 6 audit: the first two must say the same thing, and the catalog must not use
// spellings the glossary rules out.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { GLOSSARY } from "@/i18n/glossary";
import { hi } from "@/i18n/messages/hi";

const doc = readFileSync("docs/I18N-GLOSSARY.md", "utf8");

/** Terms the doc spells out in a sentence rather than a table row ("Also transliterated ..."). */
const SENTENCE_TERMS = new Set(["CSV", "km"]);

/** `English | Hindi` rows of the two tables, one pair per term ("Light / Dark" is two). */
function docPairs(): Map<string, string> {
  const pairs = new Map<string, string>();
  for (const line of doc.split("\n")) {
    if (!line.startsWith("|") || /^\|[-\s|]+\|$/.test(line)) continue;
    const cells = line.split("|").slice(1, -1).map((cell) => cell.trim());
    if (cells.length < 2 || cells[0] === "English") continue;
    const english = cells[0].replace(/\s*\([^)]*\)/g, "").split(" / ").map((s) => s.trim());
    const hindi = cells[1].split(" / ").map((s) => s.trim());
    english.forEach((en, i) => pairs.set(en, hindi.length === english.length ? hindi[i] : hindi[0]));
  }
  return pairs;
}

describe("glossary: doc and src/i18n/glossary.ts", () => {
  const pairs = docPairs();

  it("read the tables (guards the parser)", () => {
    expect(pairs.size).toBeGreaterThan(55);
    expect(pairs.get("CR")).toBe("सीआर");
    expect(pairs.get("Dark")).toBe("डार्क");
    expect(pairs.get("Claims")).toBe("क्लेम");
  });

  it("every term in the doc is in the checked copy with the same spelling", () => {
    const checked = new Map(GLOSSARY.map((term) => [term.en, term.hi]));
    for (const [en, hindi] of pairs) expect(checked.get(en), `${en} (doc: ${hindi})`).toBe(hindi);
  });

  it("every term in the checked copy is in the doc", () => {
    for (const { en, hi: hindi } of GLOSSARY) {
      if (SENTENCE_TERMS.has(en)) {
        expect(doc, en).toContain(hindi);
      } else {
        expect(pairs.get(en), `${en} is missing from docs/I18N-GLOSSARY.md`).toBe(hindi);
      }
    }
  });

  it("has one spelling per English term", () => {
    const seen = new Map<string, string>();
    for (const { en, hi: hindi } of GLOSSARY) {
      expect(seen.get(en) ?? hindi, en).toBe(hindi);
      seen.set(en, hindi);
    }
  });
});

describe("glossary: the Hindi catalog", () => {
  const text = Object.values(hi)
    .flatMap((value) => (typeof value === "string" ? [value] : Object.values(value)))
    .join("\n");

  // Spellings that drift from the glossary: English plurals (the plural rule), the older words the Phase 6
  // audit unified ("इतिहास" not "हिस्ट्री", "चरण" not "स्टेप"), and variants of "entry".
  it.each(["क्लेम्स", "लीव्स", "रिपोर्ट्स", "बिल्स", "क्रेडिट्स", "ट्रैवल्स", "एन्ट्री", "इंट्री", "हिस्ट्री", "स्टेप"])(
    "never spells %s",
    (variant) => {
      expect(text).not.toContain(variant);
    },
  );

  it("uses the same word for a step and for history everywhere", () => {
    expect(text).toContain("चरण");
    expect(text).toContain("इतिहास");
  });
});
