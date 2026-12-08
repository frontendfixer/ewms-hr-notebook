import type { Translator } from "@/i18n/translate";

/**
 * Better Auth sends a failed or cancelled sign-in back to /login with
 * `?error=<code>`. Say something useful for the common ones.
 */
export function loginErrorMessage(
  code: string | undefined | null,
  t: Translator,
): string | null {
  if (!code) return null;
  switch (code.toLowerCase()) {
    case "access_denied":
      return t("login.error.cancelled");
    case "state_mismatch":
    case "state_not_found":
    case "state_invalid":
    case "state_security_mismatch":
    case "invalid_state":
    case "please_restart_the_process":
      return t("login.error.expired");
    case "banned_user":
      return t("login.error.suspended");
    case "account_not_linked":
    case "unable_to_link_account":
    case "account_already_linked_to_different_user":
      return t("login.error.linked");
    default:
      return t("login.error.default");
  }
}
