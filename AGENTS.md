# luckyfoxcode-mcp — AI Agent Guide

The primary project document is [`CLAUDE.md`](CLAUDE.md). Read it before starting work (stack, commands, language policy, rules, commits, and branches).

Product context and sprint roadmap: [`docs/BRIEF.md`](docs/BRIEF.md).

Topic-specific rules live in `.claude/rules/`:

- `mentor-mode.md` — senior-mentor mode (explain architecture before code, small reviewable slices, pause for review after edits, model/skill hints);
- `workflow.md` — Git policy (commits only as `LuckyFoxCode` and only on explicit request), verification checklist, and restricted files;
- `architecture.md` — layer layout (`src/config/`, `src/clients/`, `src/services/`, `src/scripts/`, `src/index.ts`, `tests/`), import boundaries, MCP `stdout` purity, and Telegram/Discord gotchas.

If your tool does not auto-load `.claude/rules/`, read the relevant file manually before editing. There are no symlinks in this repository: everything must work identically on Windows and macOS.

**Non-negotiable rules for every agent:** PRs, issues, GitHub comments, and commit messages must be strictly in English with zero AI attribution; commit and push only as the owner (`LuckyFoxCode`) and only on explicit request. Never log or commit secrets (`.env`, tokens), `exports/`, or `data/`. Always chat with the owner in Russian.
