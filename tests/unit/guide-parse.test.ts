// The guide's Markdown parser: anchors, headings, and the rules that keep hostile or careless Markdown
// from reaching the page (raw HTML, odd links, images from anywhere but the guide's own folder).
import { describe, expect, it } from "vitest";
import { readImageSize } from "@/lib/guide/image-size";
import { parseGuide, resolveImageSrc, safeHref, slugify } from "@/lib/guide/parse";

describe("slugify", () => {
  it("lowercases, drops punctuation and joins words with dashes", () => {
    expect(slugify("Night Duty (NDA)!")).toBe("night-duty-nda");
  });
  it("keeps Devanagari letters and their vowel signs", () => {
    expect(slugify("नाइट ड्यूटी")).toBe("नाइट-ड्यूटी");
  });
});

describe("parseGuide", () => {
  const md = [
    "# Title",
    "",
    "<!-- anchor: first-part -->",
    "## First part",
    "",
    "Some text.",
    "",
    "### A sub part",
    "",
    "<!-- anchor: claims -->",
    "## Claims & bills",
    "",
    "## Claims & bills",
    "",
    "![Home](../../public/guide/en/home.webp)",
  ].join("\n");

  it("reads the title and keeps it out of the body", () => {
    const parsed = parseGuide(md, "en");
    expect(parsed.title).toBe("Title");
    expect(parsed.tokens.some((t) => t.type === "heading" && t.depth === 1)).toBe(false);
  });

  it("uses the anchor comment as the heading id, else a slug, and keeps ids unique", () => {
    const { headings } = parseGuide(md, "en");
    expect(headings.map((h) => [h.level, h.id])).toEqual([
      [2, "first-part"],
      [3, "a-sub-part"],
      [2, "claims"],
      [2, "claims-bills"],
    ]);
  });

  it("lists the guide's images in order", () => {
    expect(parseGuide(md, "en").images).toEqual([{ name: "home.webp", alt: "Home" }]);
  });

  it("drops raw HTML other than the anchor comment", () => {
    const parsed = parseGuide("<script>alert(1)</script>\n\nHello <b onclick=x>there</b>", "en");
    expect(JSON.stringify(parsed.tokens)).not.toContain("<script>");
    expect(parsed.tokens.some((t) => t.type === "html")).toBe(false);
  });
});

describe("safeHref", () => {
  it("allows in-page anchors, app paths and https links", () => {
    expect(safeHref("#claims")?.kind).toBe("anchor");
    expect(safeHref("/settings/holidays")?.kind).toBe("internal");
    expect(safeHref("https://example.com/a?b=1")?.kind).toBe("external");
  });
  it("refuses everything else", () => {
    for (const bad of [
      "javascript:alert(1)",
      "JaVaScRiPt:alert(1)",
      "data:text/html,x",
      "//evil.example",
      "http://example.com",
      "/\\evil.example",
      "mailto:a@b.c",
      "",
    ]) {
      expect(safeHref(bad), bad).toBeNull();
    }
  });
});

describe("resolveImageSrc", () => {
  it("maps the repo path to the served path, for the file's own language only", () => {
    expect(resolveImageSrc("../../public/guide/en/home.webp", "en")).toEqual({
      url: "/guide/en/home.webp",
      name: "home.webp",
    });
    expect(resolveImageSrc("../../public/guide/hi/home.webp", "en")).toBeNull();
  });
  it("refuses remote images and any other file", () => {
    for (const bad of [
      "https://evil.example/x.webp",
      "../../public/logo.png",
      "../../public/guide/en/../../logo.webp",
      "../../public/guide/en/x.svg",
      "/etc/passwd",
    ]) {
      expect(resolveImageSrc(bad, "en"), bad).toBeNull();
    }
  });
});

describe("readImageSize", () => {
  const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));

  it("reads a lossy WebP", () => {
    const buf = new Uint8Array(30);
    buf.set(ascii("RIFF"), 0);
    buf.set(ascii("WEBP"), 8);
    buf.set(ascii("VP8 "), 12);
    buf.set([780 & 255, 780 >> 8, 1688 & 255, 1688 >> 8], 26);
    expect(readImageSize(buf)).toEqual({ width: 780, height: 1688 });
  });

  it("reads a lossless WebP", () => {
    const buf = new Uint8Array(30);
    buf.set(ascii("RIFF"), 0);
    buf.set(ascii("WEBP"), 8);
    buf.set(ascii("VP8L"), 12);
    const bits = (390 - 1) | ((844 - 1) << 14);
    buf.set([bits & 255, (bits >> 8) & 255, (bits >> 16) & 255, (bits >>> 24) & 255], 21);
    expect(readImageSize(buf)).toEqual({ width: 390, height: 844 });
  });

  it("reads an extended WebP and a PNG, and gives null for anything else", () => {
    const x = new Uint8Array(30);
    x.set(ascii("RIFF"), 0);
    x.set(ascii("WEBP"), 8);
    x.set(ascii("VP8X"), 12);
    x.set([1279 & 255, 1279 >> 8, 0, 799 & 255, 799 >> 8, 0], 24);
    expect(readImageSize(x)).toEqual({ width: 1280, height: 800 });

    const png = new Uint8Array(24);
    png.set([0x89, ...ascii("PNG")], 0);
    new DataView(png.buffer).setUint32(16, 100);
    new DataView(png.buffer).setUint32(20, 50);
    expect(readImageSize(png)).toEqual({ width: 100, height: 50 });

    expect(readImageSize(new Uint8Array(40))).toBeNull();
  });
});
