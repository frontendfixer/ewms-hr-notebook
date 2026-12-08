import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Generated PWA assets (Serwist)
    "public/sw*",
    "public/swe-worker*",
  ]),
  // Admin is English only, so nothing admin is built from may pull in translations: the admin files
  // themselves, and the shared pieces they use (UI primitives take their labels from the caller).
  {
    files: [
      "src/app/(admin)/**",
      "src/components/admin/**",
      "src/components/ui/**",
      "src/components/user-avatar.tsx",
      "src/components/brand/**",
      "src/components/auth/session-keep-alive.tsx",
      "src/lib/admin-*.ts",
      "src/lib/services/admin-*.ts",
      "src/actions/admin*.ts",
      "src/lib/action-toast.ts",
    ],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              // Aliased and relative, e.g. "@/i18n/client" or "../../i18n/server".
              regex: "(^|/)i18n(/|$)",
              message: "Admin screens and the shared pieces they use are English only: pass labels in.",
            },
          ],
        },
      ],
      // no-restricted-imports does not look at import("...").
      "no-restricted-syntax": [
        "error",
        {
          selector: "ImportExpression[source.value=/(^|\\/)i18n(\\/|$)/]",
          message: "Admin screens and the shared pieces they use are English only: pass labels in.",
        },
      ],
    },
  },
]);

export default eslintConfig;
