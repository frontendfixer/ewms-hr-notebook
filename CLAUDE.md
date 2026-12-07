@AGENTS.md

## Commits and PR titles

Releases are automated from commit messages (Conventional Commits, see README "Versioning and commit messages"). Every PR is squash-merged and **the PR title becomes the commit on `main`**, so:

- Write commit messages and PR titles as `type(scope): summary` — lowercase type, imperative summary, no trailing period, header ≤ 100 chars. A `commit-msg` hook and a CI check reject anything else.
- Types: `feat` (new user-visible capability → minor release), `fix` (bug fix → patch), `perf` (patch), `revert` (patch); `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build` (no release). Choose the type for what the change does to users, not to the code: a UI redesign users will see is `feat`, a dependency bump is `chore`.
- A breaking change gets `!` (`feat!: ...`) and a `BREAKING CHANGE:` footer saying what to do about it (e.g. a schema change that needs a manual `prisma db push` step). It does not bump the major; majors are cut by hand.
- Don't edit `package.json`'s version or `CHANGELOG.md`, and don't write `chore(release):` commits: the release job owns them.
- Never write the literal text `[skip ci]` (or `[ci skip]`, `[no ci]`, `[skip actions]`) in a commit message, PR title or PR description. The PR description becomes the squash commit body, and GitHub then skips every workflow for that push, including the release. Describe it in words instead ("the skip-CI marker").
