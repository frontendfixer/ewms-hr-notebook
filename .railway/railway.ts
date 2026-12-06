import { defineRailway, github, project, service } from "railway/iac";
// This repository manages only its own resources in the environment. Other
// repositories export their own partial name.
// See https://docs.railway.com/infrastructure-as-code#multi-repo-projects
export const partial = "ewms-hr-notebook";
export default defineRailway(() => {
  const ewmsHrNotebook = service("ewms-hr-notebook", {
    source: github("frontendfixer/ewms-hr-notebook", { branch: "main", checkSuites: false }),
    build: { buildEnvironment: "V3", builder: "RAILPACK" },
    start: "bun run start",
    healthcheck: "/api/health",
    healthcheckTimeout: 30,
    preDeploy: "bunx prisma db push",
    replicas: { "asia-southeast1-eqsg3a": 1 },
    deploy: { restartPolicyMaxRetries: 3, sleepApplication: true },
    domains: ["ewms.frontendfixer.dev"],
  });

  return project("Frontendfixer.dev", {
    variables: { managed: false },
    resources: [ewmsHrNotebook],
  });
});
