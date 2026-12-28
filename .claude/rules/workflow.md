---
description: Git policy, commit authorship, verification checklist, and restricted files. Always active.
---

# Workflow

## Git

- Run `git commit` and `git push` **only when explicitly requested by the owner**. Never commit "to save progress": leave changes in the working tree and report what changed.
- **Commit author is always the owner (`LuckyFoxCode`)**, never an agent. Before the first commit, verify `git config user.name` and `git config user.email`. Never modify global git config; touch local config only if asked.
- Never add `Co-Authored-By`, "Generated with…", AI session links, or similar trailers to commits or PRs.
- **Commit messages, PRs, issues, and GitHub comments must be strictly in English with zero AI attribution.**
- Always communicate with the owner in Russian in chat.
- Commit format: Conventional Commits (`type(scope): subject`, English).
- Never use `--no-verify`, force-push, or `git reset --hard` over unsaved changes.
- Work directly on `main` for this solo project (no `dev` branch ceremony). Use a temporary branch (`type/short-description`) only if testing a risky experiment.

## Verification

After code changes (once Sprint 2 scripts exist), run the relevant checks locally:

```bash
pnpm check
pnpm typecheck
pnpm test:coverage
pnpm build
```

Target high unit test coverage for pure logic in `src/config/` and `src/services/`. Mock `fetch` / HTTP clients in tests; never hit live Telegram or Discord APIs during unit tests.

## Do Not Edit Manually

| Path                                     | Reason                                              |
| ---------------------------------------- | --------------------------------------------------- |
| `.env`, `.env.*` (except `.env.example`) | Owner secrets; excluded from git                    |
| `exports/`                               | Private Telegram Desktop exports; excluded from git |
| `data/`, `logs/`                         | Local post history and logs; excluded from git      |
| `pnpm-lock.yaml` (including formatter)   | Managed exclusively by `pnpm`                       |
| `dist/`                                  | Generated TypeScript build output                   |

## Dependencies & Documentation

- Pin concrete semver ranges (`^x.y.z`) in `package.json`; never use `latest`.
- Update `CLAUDE.md` or `.claude/rules/` in the same task whenever a change invalidates a documented rule or script.
