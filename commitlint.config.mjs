// Commit messages (and PR titles, which become the squash-merge commit) follow
// Conventional Commits; semantic-release reads them to pick the next version.
export default {
  extends: ["@commitlint/config-conventional"],
  rules: {
    "header-max-length": [2, "always", 100],
    // Bodies carry URLs and pasted output; don't fail on long lines.
    "body-max-line-length": [0],
    "footer-max-line-length": [0],
  },
};
