import Link from "next/link";
import { splitLinkText } from "@/lib/link-text";

/** Renders a message whose [[marked part]] is a link to `href`. */
export function LinkedText({
  message,
  href,
  linkClassName = "text-primary underline",
}: {
  message: string;
  href: string;
  linkClassName?: string;
}) {
  return (
    <>
      {splitLinkText(message).map((part, i) =>
        part.link ? (
          <Link key={i} href={href} className={linkClassName}>
            {part.text}
          </Link>
        ) : (
          part.text
        ),
      )}
    </>
  );
}
