import { Fragment } from "react";

/**
 * A whole translated message with elements in place of some of its `{placeholders}`: the language
 * decides where each one goes ("{received} received of {claimed}" can be reordered in Hindi).
 * Pass each slot's name as a placeholder to `t(...)` that returns the marker from `slotMarker`.
 */
const OPEN = "⁣⁣";

export function slotMarker(name: string): string {
  return `${OPEN}${name}${OPEN}`;
}

export function SlotText({
  message,
  slots,
}: {
  message: string;
  slots: Record<string, React.ReactNode>;
}) {
  const parts = message.split(OPEN);
  // Alternating: text, slot name, text, slot name, ... An even count means a marker was never closed:
  // show the message as text rather than reading the tail as a slot name.
  if (parts.length % 2 === 0) return <>{message.replaceAll(OPEN, "")}</>;
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <Fragment key={i}>{Object.hasOwn(slots, part) ? slots[part] : null}</Fragment>
        ) : (
          part
        ),
      )}
    </>
  );
}
