import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth-server";
import { LoginPanel } from "@/components/auth/login-panel";
import { loginErrorMessage } from "@/lib/login-errors";
import { isDevLoginEnabled } from "@/lib/dev-login";
import { getT } from "@/i18n/server";

export const metadata = { title: "Sign in" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[]; signedout?: string }>;
}) {
  // Already signed in (say, opening the installed app): skip the login screen.
  const session = await getSession();
  if (session?.user) redirect("/");

  const params = await searchParams;
  const t = await getT();
  const error = Array.isArray(params.error) ? params.error[0] : params.error;

  return (
    <LoginPanel
      error={loginErrorMessage(error, t)}
      signedOut={params.signedout === "1"}
      devLogin={isDevLoginEnabled()}
    />
  );
}
