# luckyfoxcode-mcp

Local `stdio` MCP server (Node.js 24+, TypeScript, ESM) acting as a personal remote control for Telegram and Discord:

- Publish text and images to configured Telegram channels (public and private) and Discord channels/forums.
- Inspect existing Discord server structure and message history before restructuring.
- Apply deliberate Discord structure updates (categories, channels, forum tags, descriptions, pinned embed cards).

Product context, channel structure, and sprint roadmap: [`docs/BRIEF.md`](docs/BRIEF.md).

Out of scope: local LLMs and 24/7 hosted bot runtimes (Twitch auto-alerts stay outside this repo, e.g. JuniperBot).

## Stack

- **Runtime:** Node.js 24+, pnpm 12, TypeScript (`strict`, `noUncheckedIndexedAccess`, `verbatimModuleSyntax`), ESM (`"type": "module"`)
- **Protocol & Validation:** `@modelcontextprotocol/sdk`, `zod`, `dotenv`
- **Code Quality:** Biome (`biome check`: lint + format + import sorting in one tool)
- **Testing:** Vitest (`@vitest/coverage-v8`) — unit tests with mocked HTTP clients (no live API calls in tests)

## Getting Started

Requires Node 24+ and pnpm 12.

```bash
pnpm install
Copy-Item .env.example .env   # macOS/Linux: cp .env.example .env
```

Planned scripts (added in Sprint 2):

```bash
pnpm format:check     # check Biome formatting
pnpm lint             # run Biome linter
pnpm check            # run Biome format + lint + import sorting
pnpm check:write      # auto-fix Biome formatting, imports, and safe lint fixes
pnpm typecheck        # run tsc --noEmit
pnpm test             # run Vitest unit tests
pnpm test:coverage    # run unit tests with coverage thresholds for src/services/ and src/config/
pnpm build            # compile TypeScript to dist/
pnpm start            # run compiled stdio MCP server
```

## Rules

- **Cross-platform (Windows + macOS):** No Docker, no symlinks, no native compiled dependencies.
- **Secrets & personal data:** Never commit `.env`, `.env.*` (except `.env.example`), `exports/`, or `data/`. Never log tokens, full auth headers, or raw `.env` contents.
- **MCP `stdout` purity:** `stdout` carries JSON-RPC stdio traffic exclusively; write all diagnostic logs to `stderr` (`console.error`).
- **Confirmation before public actions:** Before sending posts to public channels or modifying/deleting Discord channels or messages, show the exact draft or change plan and wait for explicit confirmation (unless the owner explicitly asks to execute immediately).
- **Language policy:**
  - **Repository content:** Code, comments, JSDoc, test descriptions, docs, AI rules, commit messages, PRs, issues, and GitHub comments must be strictly in English.
  - **Chat with the owner:** Always communicate in Russian in senior-mentor mode (see `.claude/rules/mentor-mode.md`).
- **Git:** Never run `git commit` or `git push` unless the owner explicitly asks. Commits must be authored by the owner (`LuckyFoxCode`) with zero AI attribution.

## Commits & Branches

Conventional Commits: `type(scope): subject`, e.g. `feat(telegram): validate photo caption length`, `fix(config): fail fast on missing token`.

- `type`: `feat`, `fix`, `docs`, `style`, `refactor`, `test`, `chore`, `ci`, `build`, `perf`.
- `scope`: lowercase area (`config`, `telegram`, `discord`, `mcp`, `scripts`, `tests`, `docs`, etc.), or omitted for repo-wide changes.
- `subject`: English, lowercase, imperative mood, no trailing period.
- Branch policy: solo project — work directly on `main` (optional `type/short-description` branch only for risky experiments).
- See [`.claude/rules/workflow.md`](.claude/rules/workflow.md) for full Git and verification rules.

## For AI Agents

Topic-specific rules live in `.claude/rules/`:

- [`mentor-mode.md`](.claude/rules/mentor-mode.md) — senior-mentor workflow, small reviewable slices, review pause after edits, and model/skill hints;
- [`workflow.md`](.claude/rules/workflow.md) — Git policy, commit authorship, verification checklist, and restricted files;
- [`architecture.md`](.claude/rules/architecture.md) — layered architecture, import boundaries, error handling, and Telegram/Discord gotchas.
