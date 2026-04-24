# Changesets

Bump versions and write changelogs for `@dropkit/sdk` and `@dropkit/cli`.

## Flow

1. Make your change on a branch.
2. Run `bun run changeset`. Pick the packages you touched and the bump type (patch / minor / major). Write a one-line summary. Commit the generated markdown file alongside your code change.
3. Open a PR. Merge to `main`.
4. The release workflow opens a "Version Packages" PR that consumes the changeset files and bumps `package.json` versions. Merge that PR to publish.

For tiny cross-cutting changes (docs, CI), you can skip changesets.
