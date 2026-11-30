---
name: release
description: Cut a new release of this app — bump the version, deploy to GitHub Pages, verify it's live, and publish a GitHub release with short user-facing notes. Use when the user says "release", "cut a release", "ship a new version", or "publish release notes".
---

# Release

A release is a version bump on `main` that gets deployed and gets a GitHub release with
readable notes. Pushing to `main` deploys automatically (`.github/workflows/deploy.yml`);
this skill wraps that with versioning, verification, and notes.

The repo is **public**: release notes describe features only — never amounts, bucket names,
or anything from the user's own data.

## 1. Preflight

Run in the repo root, after `source ~/.nvm/nvm.sh && nvm use` (no global installs):

- On `main`, working tree clean, and `git fetch` shows nothing new on `origin/main`.
  If not, stop and tell the user what's off.
- `npm run build`, `npm run lint`, `npm test` all pass. Lint warnings that already existed
  are fine; new ones are not. If anything fails, stop and report it — don't release.

## 2. What changed

- Last release: `git describe --tags --abbrev=0` (tags are `vX.Y.Z`). If there's no tag yet,
  use the first commit.
- Read `git log <last>..HEAD --oneline` and, where a message is unclear, the diff.
- Sort the commits into **user-facing** (anything that changes what the app does or shows)
  and **internal** (CI, tests, docs, refactors).
- If nothing is user-facing, say so and suggest skipping the release — a CI-only change
  doesn't need one. Continue only if the user still wants it.
- Data format: if `SCHEMA_VERSION` in `src/config.ts` changed since the last tag
  (`git diff <last>..HEAD -- src/config.ts`), the notes need an **Upgrading** section.

## 3. Propose version and notes — then wait

Version (from `package.json`):
- **minor** (0.2.0 → 0.3.0) for new features or a data format change,
- **patch** (0.2.0 → 0.2.1) for fixes and small tweaks only.

Draft the notes in the same shape as v0.2.0 (see
`gh release view v0.2.0 --json body --jq .body` for the reference):

```
## <Theme in a few words>

<One sentence: what this release is about.>

### New
- **<Feature>**: what it does for the user, in plain words.

### Changed
- **<Thing>**: what's different now.

### Fixed
- <What used to go wrong and now doesn't.>

### Upgrading            <- only if the data format changed or there's a step to take
- Data file is upgraded to **data format vN** on the first save — export a backup first.
```

Rules for the notes:
- Short and readable: one line per bullet, user-facing language, UI terms in the app's
  language (e.g. *Configurar metas*) where the user would see them.
- Leave out empty sections and internal changes.
- No personal data (see top).

Show the user the version and the draft notes and **wait for approval**. Releasing deploys
to the live app and publishes on a public repo; apply any edits they ask for.

## 4. Bump, push, deploy

```bash
npm version <X.Y.Z> --no-git-tag-version     # updates package.json + package-lock.json
git add package.json package-lock.json
git commit -m "Release v<X.Y.Z>"
git push origin main
```

Then watch the deploy run until it finishes:

```bash
gh run list --limit 1 --json databaseId,headSha     # check headSha is the release commit
gh run watch <id> --exit-status
```

If the deploy fails, stop: report the failing step's log (`gh run view <id> --log-failed`)
and don't publish the release.

## 5. Verify it's live

The footer shows `v<version> · <commit>`, baked into the bundle at build time, so check the
live bundle contains both:

```bash
H=$(git rev-parse --short HEAD)
JS=$(curl -s https://etesor.github.io/savings/ | grep -oE 'assets/index-[^"]+\.js' | head -1)
curl -s "https://etesor.github.io/savings/$JS" | grep -c "$H"       # expect 1
curl -s "https://etesor.github.io/savings/$JS" | grep -o '"<X.Y.Z>"' | head -1
```

GitHub Pages can lag a minute after the run finishes — retry briefly before calling it a
failure.

## 6. Publish the GitHub release

Write the approved notes to a file in the scratchpad (not the repo), then:

```bash
gh release create v<X.Y.Z> --target $(git rev-parse HEAD) \
  --title "v<X.Y.Z>: <Theme>" --notes-file <notes-file> --latest
git fetch --tags
```

## 7. Report

Tell the user, briefly:
- the release URL,
- the version and commit now live (what the footer will show),
- any upgrade step they need to take on their own data (backup, new settings to review),
- that an installed copy may need one reload to pick up the update.
