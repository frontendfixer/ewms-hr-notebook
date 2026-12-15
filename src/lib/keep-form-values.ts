import type { FormEvent } from "react";

/**
 * React 19 resets a `<form action={fn}>` once its action finishes, failed or not,
 * so a rejected save (a validation error, no connection) would wipe what the
 * person typed and put edit forms back to their old values. That reset fires a
 * cancelable `reset` event: pass this as the form's `onReset` to keep the values.
 * Forms that should clear after saving do it themselves (navigating away, or
 * setting their own state).
 */
export function keepFormValues(event: FormEvent<HTMLFormElement>) {
  event.preventDefault();
}
