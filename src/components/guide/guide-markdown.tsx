import type { ReactNode } from "react";
import Link from "next/link";
import type { Token, Tokens } from "marked";
import type { Locale } from "@/i18n/config";
import type { ImageSize } from "@/lib/guide/image-size";
import { resolveImageSrc, safeHref, type GuideHeadingToken } from "@/lib/guide/parse";
import { cn } from "@/lib/utils";

// Turns the guide's tokens (see src/lib/guide/parse.ts) into React elements. Everything is built from
// element props, never from HTML strings, so React escapes all text. Raw HTML in the Markdown has already
// been dropped by the parser, links are limited to safe ones, and images to the guide's own screenshots.

type Ctx = { locale: Locale; sizes: Record<string, ImageSize> };

const LINK = "font-medium text-primary underline-offset-2 hover:underline";

function Inline({ tokens, ctx }: { tokens: Token[] | undefined; ctx: Ctx }): ReactNode {
  return (tokens ?? []).map((token, i) => <InlineToken key={i} token={token} ctx={ctx} />);
}

function InlineToken({ token, ctx }: { token: Token; ctx: Ctx }): ReactNode {
  switch (token.type) {
    case "text":
    case "escape": {
      const t = token as Tokens.Text;
      return t.tokens?.length ? <Inline tokens={t.tokens} ctx={ctx} /> : t.text;
    }
    case "strong":
      return (
        <strong className="font-semibold">
          <Inline tokens={(token as Tokens.Strong).tokens} ctx={ctx} />
        </strong>
      );
    case "em":
      return <em><Inline tokens={(token as Tokens.Em).tokens} ctx={ctx} /></em>;
    case "del":
      return <del><Inline tokens={(token as Tokens.Del).tokens} ctx={ctx} /></del>;
    case "codespan":
      return (
        <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[0.85em]">
          {(token as Tokens.Codespan).text}
        </code>
      );
    case "br":
      return <br />;
    case "link": {
      const link = token as Tokens.Link;
      const body = <Inline tokens={link.tokens} ctx={ctx} />;
      const safe = safeHref(link.href);
      if (!safe) return body; // refused: show the words, not the link
      if (safe.kind === "internal") return <Link href={safe.href} className={LINK}>{body}</Link>;
      if (safe.kind === "anchor") return <a href={safe.href} className={LINK}>{body}</a>;
      return (
        <a href={safe.href} target="_blank" rel="noopener noreferrer" className={LINK}>
          {body}
        </a>
      );
    }
    case "image":
      return <Figure image={token as Tokens.Image} ctx={ctx} />;
    default:
      return null; // inline html and anything unknown
  }
}

/** A screenshot. Portrait ones (phones) are framed and capped in width; landscape ones use the full column. */
function Figure({ image, ctx }: { image: Tokens.Image; ctx: Ctx }) {
  const src = resolveImageSrc(image.href, ctx.locale);
  if (!src) return null; // not one of the guide's screenshots for this language
  const size = ctx.sizes[src.name];
  const portrait = !!size && size.height > size.width;
  return (
    <figure className={cn("my-4 break-inside-avoid", portrait ? "mx-auto w-full max-w-[300px]" : "w-full")}>
      {/* A plain <img>: the files are already sized screenshots, and next/image would add an optimizer request each. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src.url}
        alt={image.text}
        width={size?.width}
        height={size?.height}
        loading="lazy"
        decoding="async"
        className="h-auto w-full rounded-2xl border border-border/70 bg-card shadow-md print:max-h-[60vh] print:w-auto print:max-w-full print:shadow-none"
      />
      {image.title && (
        <figcaption className="mt-2 text-center text-xs text-muted-foreground">{image.title}</figcaption>
      )}
    </figure>
  );
}

/** A paragraph that holds only images becomes a row of figures (two phone shots sit side by side). */
function imagesOnly(tokens: Token[] | undefined): Tokens.Image[] | null {
  const images: Tokens.Image[] = [];
  for (const token of tokens ?? []) {
    if (token.type === "image") images.push(token as Tokens.Image);
    else if (token.type === "br" || (token.type === "text" && !(token as Tokens.Text).text.trim())) continue;
    else return null;
  }
  return images.length ? images : null;
}

function Block({ token, ctx }: { token: Token; ctx: Ctx }): ReactNode {
  switch (token.type) {
    case "heading": {
      const heading = token as GuideHeadingToken | Tokens.Heading;
      const id = "id" in heading ? heading.id : undefined;
      if (heading.depth === 2) {
        return (
          <h2 id={id} className="mb-3 mt-12 scroll-mt-6 border-b border-border/60 pb-2 text-2xl font-bold tracking-tight">
            <Inline tokens={heading.tokens} ctx={ctx} />
          </h2>
        );
      }
      if (heading.depth === 3) {
        return (
          <h3 id={id} className="mb-2 mt-8 scroll-mt-6 text-lg font-semibold">
            <Inline tokens={heading.tokens} ctx={ctx} />
          </h3>
        );
      }
      return (
        <h4 className="mb-1 mt-5 font-semibold">
          <Inline tokens={heading.tokens} ctx={ctx} />
        </h4>
      );
    }
    case "paragraph": {
      const p = token as Tokens.Paragraph;
      const images = imagesOnly(p.tokens);
      if (images) {
        return (
          <div className={cn("my-4 grid gap-4", images.length > 1 && "sm:grid-cols-2")}>
            {images.map((image, i) => (
              <Figure key={i} image={image} ctx={ctx} />
            ))}
          </div>
        );
      }
      return (
        <p className="my-3 leading-relaxed">
          <Inline tokens={p.tokens} ctx={ctx} />
        </p>
      );
    }
    case "text": // a bare text block inside a tight list item
      return <Inline tokens={(token as Tokens.Text).tokens ?? [token]} ctx={ctx} />;
    case "list": {
      const list = token as Tokens.List;
      const Tag = list.ordered ? "ol" : "ul";
      return (
        <Tag
          start={list.ordered && list.start !== "" && list.start !== 1 ? Number(list.start) : undefined}
          className={cn("my-3 space-y-1.5 ps-6 leading-relaxed", list.ordered ? "list-decimal" : "list-disc")}
        >
          {list.items.map((item, i) => (
            <li key={i} className="ps-1 marker:text-muted-foreground">
              <Blocks tokens={item.tokens} ctx={ctx} />
            </li>
          ))}
        </Tag>
      );
    }
    case "blockquote":
      return (
        <blockquote className="my-4 rounded-e-xl border-s-4 border-primary/50 bg-primary/5 px-4 py-1 [&>p]:my-2">
          <Blocks tokens={(token as Tokens.Blockquote).tokens} ctx={ctx} />
        </blockquote>
      );
    case "table": {
      const table = token as Tokens.Table;
      const align = (a: "left" | "right" | "center" | null) =>
        a === "right" ? "text-end" : a === "center" ? "text-center" : "text-start";
      return (
        <div className="my-4 overflow-x-auto rounded-xl border border-border/70">
          <table className="w-full border-collapse text-sm">
            <thead className="bg-muted/60">
              <tr>
                {table.header.map((cell, i) => (
                  <th key={i} className={cn("px-3 py-2 font-semibold", align(cell.align))}>
                    <Inline tokens={cell.tokens} ctx={ctx} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row, r) => (
                <tr key={r} className="border-t border-border/60">
                  {row.map((cell, i) => (
                    <td key={i} className={cn("px-3 py-2 align-top", align(cell.align))}>
                      <Inline tokens={cell.tokens} ctx={ctx} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
    case "code":
      return (
        <pre className="my-4 overflow-x-auto rounded-xl bg-muted p-3 font-mono text-sm">
          <code>{(token as Tokens.Code).text}</code>
        </pre>
      );
    case "hr":
      return <hr className="my-8 border-border/60" />;
    default:
      return null; // html, space, definitions
  }
}

function Blocks({ tokens, ctx }: { tokens: Token[]; ctx: Ctx }): ReactNode {
  return tokens.map((token, i) => <Block key={i} token={token} ctx={ctx} />);
}

export function GuideMarkdown({
  tokens,
  locale,
  sizes,
}: {
  tokens: Token[];
  locale: Locale;
  sizes: Record<string, ImageSize>;
}) {
  return <Blocks tokens={tokens} ctx={{ locale, sizes }} />;
}
