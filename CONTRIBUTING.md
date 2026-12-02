# Contributing

Thank you for helping! Please read the [Code of Conduct](CODE_OF_CONDUCT.md).

## Workflow
1. Open an issue first for anything non-trivial (check [docs/ROADMAP.md](docs/ROADMAP.md) for scope).
2. Fork, branch from `main` (`feat/…`, `fix/…`, `docs/…`).
3. Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).
4. Make the change **with tests**; run `npm test` and, if `app/` changed, `npm run build:sw`.
5. Open a PR using the template. Keep PRs focused and small.

## Rules that are not negotiable
- No server dependency, no runtime build step, no third-party network calls.
- Never weaken the CSP; no inline script/style; no `innerHTML` with data.
- Data safety: compound writes are transactional; the once-per-day rule stays enforced in the data layer.
- UI strings in **ar, en and de** together.
- Do not commit generated user data or secrets.

## Commit messages
Imperative, concise subject (`Fix undo after midnight`), body explaining *why*. Reference issues (`Fixes #12`).

## Contributing library content
Only original or properly licensed content. Follow the pack rules in the development guide.

## Reporting security issues
See [SECURITY.md](SECURITY.md) — do not file public issues for vulnerabilities.
