# Discovery: Phase 0 starting state for Hisaab

Repo root: `C:\projects\hisaab` (Windows/win32, not a git repo). Generated Dec 15, 2026. Overwrites the previous stale map (which claimed `docs/` was empty).

## 1. Inventory

Root entries: only `.opencode/` and `docs/`. **No `.git`, `.github`, `package.json`, `README.md`, `AGENTS.md`, `.gitignore`, `.env.example`, ESLint/Prettier config, or application source/tests exist yet.**

Total: 87 files across 2 root dirs.

### docs/ (2 files)
- `docs/Hisaab design doc.md` (1104 lines) — the full design contract: requirements, architecture, data model, algorithms A1–A5, API spec, validation, frontend, testing, deployment, multi-agent plan, README outline, explain-it checklist.
- `docs/diagrams.md` (85 lines) — two mermaid diagrams (Architecture, Build order) with captions; no PNG assets.

### .opencode/context/ (1 file)
- `.opencode/context/discovery.md` — this file; generated discovery output, overwritten each run.

### .opencode/agents/ (6 files)
- `.opencode/agents/overseer.md` (38 lines) — primary orchestrator; never edits; delegates to discovery/planner/coder/reviewer/fallback.
- `.opencode/agents/discovery.md` (17 lines) — read-only explorer; may write only `.opencode/context/*`.
- `.opencode/agents/planner.md` (17 lines) — planner; may write only `.opencode/context/*`; no shell.
- `.opencode/agents/coder.md` (14 lines) — implements one scoped change and runs tests.
- `.opencode/agents/reviewer.md` (20 lines) — read-only reviewer; shell only for `git diff*` and `npm test*`.
- `.opencode/agents/fallback.md` (14 lines) — retries failed coder/reviewer tasks from scratch.

### .opencode/skills/ (78 files, 27 skill dirs)
Every skill dir has `SKILL.md`; most also have `agents/openai.yaml` skill metadata.

- `writing-for-agents/SKILL.md` — writing docs/skills for agents.
- `writing-for-agents/SKILL-MECHANICS.md` — mechanics detail for that skill.
- `writing-for-agents/agents/openai.yaml` — skill agent metadata (OpenAI YAML).
- `wizard/SKILL.md` — interactive bash wizard generator.
- `wizard/template.sh` — bash wizard template.
- `wizard/agents/openai.yaml` — skill agent metadata.
- `improve-codebase-architecture/SKILL.md` — architecture improvement workflow.
- `improve-codebase-architecture/HTML-REPORT.md` — HTML report format.
- `improve-codebase-architecture/agents/openai.yaml` — skill agent metadata.
- `wayfinder/SKILL.md` — wayfinder navigation skill.
- `wayfinder/agents/openai.yaml` — skill agent metadata.
- `implement-spec/SKILL.md` — implement-a-spec workflow.
- `implement-spec/agents/openai.yaml` — skill agent metadata.
- `wait-what/SKILL.md` — clarification/re-prompt skill.
- `wait-what/agents/openai.yaml` — skill agent metadata.
- `diagnosing-bugs/SKILL.md` — bug diagnosis loop.
- `diagnosing-bugs/scripts/hitl-loop.template.sh` — human-in-the-loop diagnosis script template.
- `diagnosing-bugs/agents/openai.yaml` — skill agent metadata.
- `grill-with-docs/SKILL.md` — grilling backed by docs.
- `grill-with-docs/agents/openai.yaml` — skill agent metadata.
- `code-review/SKILL.md` — code review workflow.
- `code-review/agents/openai.yaml` — skill agent metadata.
- `grill-me/SKILL.md` — grilling skill.
- `grill-me/agents/openai.yaml` — skill agent metadata.
- `handoff/SKILL.md` — handoff workflow.
- `handoff/agents/openai.yaml` — skill agent metadata.
- `implement/SKILL.md` — implementation skill.
- `implement/agents/openai.yaml` — skill agent metadata.
- `ask-matt/SKILL.md` — ask-matt skill.
- `ask-matt/PHASE-BOUNDARIES.md` — phase boundary notes.
- `ask-matt/agents/openai.yaml` — skill agent metadata.
- `codebase-design/SKILL.md` — deep-module design vocabulary.
- `codebase-design/DESIGN-IT-TWICE.md` — design-twice exercise.
- `codebase-design/DEEPENING.md` — deepening notes.
- `codebase-design/agents/openai.yaml` — skill agent metadata.
- `domain-modeling/SKILL.md` — domain model/glossary/ADR workflow.
- `domain-modeling/GLOSSARY-FORMAT.md` — glossary format.
- `domain-modeling/ADR-FORMAT.md` — ADR format.
- `domain-modeling/agents/openai.yaml` — skill agent metadata.
- `tdd/SKILL.md` — test-driven development.
- `tdd/tests.md` — test guidance.
- `tdd/mocking.md` — mocking guidance.
- `tdd/agents/openai.yaml` — skill agent metadata.
- `grilling/SKILL.md` — grilling skill.
- `grilling/agents/openai.yaml` — skill agent metadata.
- `triage/SKILL.md` — triage workflow.
- `triage/OUT-OF-SCOPE.md` — out-of-scope notes.
- `triage/AGENT-BRIEF.md` — agent brief format.
- `triage/agents/openai.yaml` — skill agent metadata.
- `research/SKILL.md` — research workflow.
- `research/agents/openai.yaml` — skill agent metadata.
- `pr/SKILL.md` — PR body workflow.
- `pr/CREDITS.md` — credits.
- `pr/agents/openai.yaml` — skill agent metadata.
- `prototype/SKILL.md` — prototype workflow.
- `prototype/UI.md` — UI prototype guidance.
- `prototype/LOGIC.md` — logic prototype guidance.
- `prototype/agents/openai.yaml` — skill agent metadata.
- `retro/SKILL.md` — retrospective skill.
- `retro/agents/openai.yaml` — skill agent metadata.
- `to-tickets/SKILL.md` — turn work into tickets.
- `to-tickets/agents/openai.yaml` — skill agent metadata.
- `setup-matt-pocock-skills/SKILL.md` — skill setup workflow.
- `setup-matt-pocock-skills/domain.md` — domain setup notes.
- `setup-matt-pocock-skills/issue-tracker-local.md` — local issue tracker setup.
- `setup-matt-pocock-skills/issue-tracker-github.md` — GitHub issue tracker setup.
- `setup-matt-pocock-skills/issue-tracker-gitlab.md` — GitLab issue tracker setup.
- `setup-matt-pocock-skills/triage-labels.md` — triage label conventions.
- `setup-matt-pocock-skills/agents/openai.yaml` — skill agent metadata.
- `teach/SKILL.md` — teaching skill.
- `teach/MISSION-FORMAT.md` — mission format.
- `teach/LEARNING-RECORD-FORMAT.md` — learning record format.
- `teach/RESOURCES-FORMAT.md` — resources format.
- `teach/agents/openai.yaml` — skill agent metadata.
- `to-spec/SKILL.md` — turn work into a spec.
- `to-spec/agents/openai.yaml` — skill agent metadata.
- `to-questionnaire/SKILL.md` — turn work into a questionnaire.
- `to-questionnaire/agents/openai.yaml` — skill agent metadata.

### Explicitly absent (Phase 0 must create)
`server/`, `client/`, root `package.json`, `server/package.json`, `client/package.json`, `server/.env.example`, `client/.env.example`, `AGENTS.md`, `README.md`, `.gitignore`, `.github/workflows/ci.yml`, `docs/DESIGN.md`, `docs/NOTES.md`, `docs/code0/`, `docs/images/`, `docs/screenshots/`, ESLint/Prettier configs, and any git history.

## 2. docs/Hisaab design doc.md line map

- (a) **Repository structure**: heading L121; code block L123–172; follow-up note L174 (app.js/server.js split). Tree shows `server/` + `client/` packages, docs, `.opencode/agents/`, `.github/workflows/ci.yml`, `AGENTS.md`, `README.md`; no root `package.json` in the tree.
- (b) **Technology choices**: heading L80; table L82–96; next section starts L98 ("Backend layering").
- (c) **Multi-agent build plan**: section L939–1018.
  - Ground rules: heading L943; rules L945–952 (L945 = design doc as contract, L946 = file ownership/shared files, L947 = branch + worktree per agent, L948 = definition of done, L949 = diff review + NOTES.md, L950 = merge often); AGENTS.md note L952.
  - Agents and ownership table: heading L954; table L956–963.
  - Phases: heading L965; diagram caption L967; notes L969; Phase 0–3 list L971–974 (L971 = exact Phase 0 checklist); timebox L976.
  - Adjacent: example agent file L978–998; prompting tips L1000–1004; Code0 usage L1006–1018.
- (d) **Environment variables**: heading L873; table L875–882 (MONGODB_URI, JWT_SECRET, JWT_EXPIRES_IN, NODE_ENV, PORT, RATE_LIMIT_IP_SOURCE); note L884 (both `.env.example` files). Related deployment context: L869–871, Render env setup L894–901, Vercel rewrite L903–918.
- (e) **README outline**: heading L1024; numbered list L1026–1037. Surrounding: README framing L1020–1022; known limitations L1039–1049; future work L1051–1059.

### Lines referencing images/, PNGs, or diagrams.md
Literal matches (only two):
- L166 — repository tree: `docs/images/  # architecture.png, build-order.png for the README` (PNGs no longer exist).
- L974 — Phase 3: save "the two diagrams as PNGs in `docs/images/`".

Related diagram references (no file path, but affected by the missing diagrams):
- L76 — architecture diagram caption in System architecture.
- L967 — build-order diagram caption in Phases.
- L1029 — README outline item 4 wants "the architecture diagram".

No line references `diagrams.md` by name. `docs/images/` does not exist.

## 3. docs/diagrams.md line map

- **Architecture diagram**: caption heading L3 (`## Architecture`); lead-in caption L5; mermaid block L7–37 (flowchart TB: React SPA on Vercel → Express API on Render → MongoDB Atlas, plus error handler); explanatory paragraph L39.
- **Build order diagram**: caption heading L41 (`## Build order`); lead-in caption L43; mermaid block L45–83 (Phase 0 → Phase 1 3 agents → early deploy → Phase 2 2 agents → Phase 3, reviewer dashed edges); footer paragraph L85.

## 4. .opencode/agents permissions and models

| Agent | Mode | Model (frontmatter) | Edit | Shell |
| --- | --- | --- | --- | --- |
| `overseer` | primary | `opencode-go/deepseek-v4.1-flash#max` | deny | deny (can delegate to discovery, planner, coder, reviewer, fallback) |
| `discovery` | subagent | `opencode-go/subq-savant-1.4-free#max` | deny, except `.opencode/context/*` allow | deny |
| `planner` | subagent | `opencode-go/gemini-4-argon#high` | deny, except `.opencode/context/*` allow | deny |
| `coder` | subagent | `opencode-go/deepseek-v4.1-flash#max` | allow `*` | allow `*` |
| `reviewer` | subagent | `opencode-go/deepseek-v4.1-flash#max` | deny | deny, except `git diff*` and `npm test*` allow |
| `fallback` | subagent | `opencode-go/muse-ember-1.1-free#max` | allow `*` | allow `*` |

## 5. Risks / ambiguities for Phase 0

1. **No git repo.** Ground rule 3 (L947) requires one branch and one worktree per agent, and CI/Code0 assume a GitHub repo. Phase 0 must `git init`, add `.gitignore`, and make an initial commit before any worktree can be created.
2. **Workspace layout undecided.** Phase 0 (L971) asks for a root `package.json` with `dev`/`test`/`lint`; the tree (L124–171) shows separate `server/package.json` and `client/package.json`; README setup (L1030–1031) says `npm install` and `npm run dev` at the root. npm workspaces vs two independent packages plus root orchestration (e.g. concurrently) is not specified — decide before scaffolding.
3. **`docs/DESIGN.md` missing.** Ground rule 1 (L945) requires the design doc saved as exactly `docs/DESIGN.md`; only `docs/Hisaab design doc.md` exists.
4. **Diagram assets removed.** `docs/images/` and the PNGs are gone, but L166 and L974 still reference them; `diagrams.md` is mermaid-only. Decide whether to regenerate PNGs, point README at `diagrams.md`, or keep mermaid inline; then fix those lines.
5. **All Phase 0 artifacts missing**: `AGENTS.md`, `README.md`, `.github/workflows/ci.yml`, `.gitignore`, both `.env.example` files, ESLint/Prettier configs, root scripts, `docs/NOTES.md`, `docs/code0/`, `docs/screenshots/`.
6. **Windows environment.** Design doc snippets assume Unix-style tooling and the Render/Vercel deploy targets are Linux. Watch CRLF vs LF (Prettier/ESLint), shell syntax in npm scripts, `git worktree` paths, and `mongodb-memory-server` binary downloads on win32.
7. **Vendored `.opencode/skills/` tree** is not shown in the design doc's repository structure (only `.opencode/agents/` is). Decide whether it is committed, ignored, or excluded from lint/CI.
8. **No toolchain verified.** No lockfiles, no Node version pin (design says Node 20 LTS), no MongoDB/Docker check; `npm ci` in CI needs a lockfile that does not exist yet.
9. **Stale context file.** The previous `.opencode/context/discovery.md` claimed `docs/` was empty and glob returned 0 results; this run's glob returned all 87 files, so treat the earlier note as obsolete.
