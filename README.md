# Broadcast calendar

Helper functions for the broadcast calendar used in radio and television
advertising.

| Package | Works with |
|---|---|
| [`date-fns-broadcast`](packages/date-fns-broadcast/README.md) | [date-fns](https://date-fns.org/) and `Date` |

[CONTEXT.md](CONTEXT.md) defines the terms used here, and [docs](docs) holds the
design decisions.

## Development

```sh
pnpm install
pnpm test
pnpm typecheck
pnpm lint
pnpm build
```

## Releasing

1. In a PR that changes a published package, run `pnpm changeset` and commit the
   file it writes.
2. To release, run `pnpm version-packages` on a branch. It bumps versions and
   updates changelogs. Merge that as a PR.
3. On `main`, once CI has passed, run `pnpm release`. It publishes to npm, tags
   each package and creates its GitHub release.
