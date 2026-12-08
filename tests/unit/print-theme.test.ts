// Printing always uses the light theme: browsers print without background colours by default, so a
// dark-theme statement came out as pale text on white paper (found in the Phase 6 print check).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync("src/app/globals.css", "utf8");

describe("the dark theme and print", () => {
  it("defines the dark colours only outside print", () => {
    const start = css.indexOf("@media not print {\n  .dark {");
    expect(start).toBeGreaterThan(-1);
    // Every `.dark {` rule sits inside that block, never at the top level.
    expect(css.match(/^\.dark \{/gm)).toBeNull();
  });

  it("applies Tailwind's dark: variants only outside print", () => {
    const variant = css.slice(css.indexOf("@custom-variant dark"), css.indexOf("@custom-variant dark") + 200);
    expect(variant).toContain("@media not print");
    expect(variant).toContain(".dark");
  });
});
