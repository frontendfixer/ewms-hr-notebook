// Turns the guide's Markdown (docs/guide/en.md, docs/guide/hi.md) into tokens the page can render.
// Pure (no fs, no React), so tests can feed it text. Only `marked`'s lexer is used: the page turns tokens
// into React elements itself, so no raw HTML ever reaches the browser and there is no XSS path.
//
// What editors can write is documented in docs/guide/README.md. Anything else is dropped, not guessed at.

import { marked, type Token, type Tokens } from "marked";
import type { Locale } from "@/i18n/config";

export type GuideHeading = { level: 2 | 3; id: string; text: string };
/** A level 2 or 3 heading token, with the id the page gives it. */
export type GuideHeadingToken = Tokens.Heading & { id: string };
export type GuideImage = { name: string; alt: string };
export type ParsedGuide = {
  /** The single `#` title of the file (the page prints its own title, from the catalog). */
  title: string | null;
  tokens: Token[];
  headings: GuideHeading[];
  images: GuideImage[];
};

/** `<!-- anchor: getting-started -->` on the line before a heading gives it a fixed, ASCII id. */
const ANCHOR_COMMENT = /^\s*<!--\s*anchor:\s*([a-z0-9]+(?:-[a-z0-9]+)*)\s*-->\s*$/;

/** Where screenshots live in the repo, as the Markdown refers to them so they also show on GitHub. */
const REPO_IMAGE = /^(?:\.\.\/)+public\/guide\/(en|hi)\/([a-z0-9]+(?:-[a-z0-9]+)*\.webp)$/;
const SITE_IMAGE = /^\/guide\/(en|hi)\/([a-z0-9]+(?:-[a-z0-9]+)*\.webp)$/;

/** GitHub-style slug for a heading with no anchor comment. Keeps letters, marks and digits of any script. */
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s-]/gu, "")
    .trim()
    .replace(/\s+/g, "-");
}

/**
 * The URL a screenshot is served at, or null when the Markdown points anywhere else. Only the guide's own
 * images for this language are allowed: no remote images (they would leak the reader's IP and can change),
 * and no other file from `public/`.
 */
export function resolveImageSrc(src: string, locale: Locale): { url: string; name: string } | null {
  const match = REPO_IMAGE.exec(src) ?? SITE_IMAGE.exec(src);
  if (!match || match[1] !== locale) return null;
  return { url: `/guide/${locale}/${match[2]}`, name: match[2] };
}

export type SafeLink =
  | { kind: "anchor"; href: string }
  | { kind: "internal"; href: string }
  | { kind: "external"; href: string };

/** Links the guide may contain: an in-page `#anchor`, an app path `/…`, or `https://…`. Anything else (javascript:, data:, //host) is refused. */
export function safeHref(href: string): SafeLink | null {
  const value = href.trim();
  if (/^#[\p{L}\p{M}\p{N}_-]+$/u.test(value)) return { kind: "anchor", href: value };
  if (value.startsWith("/") && !value.startsWith("//") && !/[\\\s]/.test(value)) {
    return { kind: "internal", href: value };
  }
  if (/^https:\/\/[^\s/]+[^\s]*$/.test(value)) return { kind: "external", href: value };
  return null;
}

/** Plain text of a token list, for headings and the contents list. */
export function tokensToText(tokens: Token[] | undefined): string {
  if (!tokens) return "";
  return tokens
    .map((token) => {
      if (token.type === "br") return " ";
      if (token.type === "html") return "";
      if ("tokens" in token && token.tokens) return tokensToText(token.tokens);
      if ("text" in token && typeof token.text === "string") return token.text;
      return "";
    })
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}

function collectImages(tokens: Token[] | undefined, locale: Locale, into: GuideImage[]) {
  for (const token of tokens ?? []) {
    if (token.type === "image") {
      const resolved = resolveImageSrc((token as Tokens.Image).href, locale);
      if (resolved) into.push({ name: resolved.name, alt: (token as Tokens.Image).text });
    }
    const children = (token as { tokens?: Token[] }).tokens;
    if (children) collectImages(children, locale, into);
    if (token.type === "list") {
      for (const item of (token as Tokens.List).items) collectImages(item.tokens, locale, into);
    }
    if (token.type === "table") {
      const table = token as Tokens.Table;
      for (const cell of table.header) collectImages(cell.tokens, locale, into);
      for (const row of table.rows) for (const cell of row) collectImages(cell.tokens, locale, into);
    }
  }
}

export function parseGuide(markdown: string, locale: Locale): ParsedGuide {
  const lexed = marked.lexer(markdown, { gfm: true });
  const tokens: Token[] = [];
  const headings: GuideHeading[] = [];
  const used = new Set<string>();
  let title: string | null = null;
  let pendingAnchor: string | null = null;

  for (const token of lexed) {
    if (token.type === "html") {
      // Only the anchor comment means anything; every other raw HTML block is dropped.
      const match = ANCHOR_COMMENT.exec((token as Tokens.HTML).raw.trim());
      if (match) pendingAnchor = match[1];
      continue;
    }
    if (token.type === "space") continue;

    if (token.type === "heading") {
      const heading = token as Tokens.Heading;
      const text = tokensToText(heading.tokens);
      if (heading.depth === 1) {
        title ??= text;
        pendingAnchor = null;
        continue;
      }
      if (heading.depth === 2 || heading.depth === 3) {
        let id = pendingAnchor ?? (slugify(text) || "section");
        for (let n = 2; used.has(id); n++) id = `${pendingAnchor ?? (slugify(text) || "section")}-${n}`;
        used.add(id);
        headings.push({ level: heading.depth, id, text });
        tokens.push({ ...heading, id } satisfies GuideHeadingToken);
        pendingAnchor = null;
        continue;
      }
    }
    pendingAnchor = null;
    tokens.push(token);
  }

  const images: GuideImage[] = [];
  collectImages(tokens, locale, images);
  return { title, tokens, headings, images };
}
