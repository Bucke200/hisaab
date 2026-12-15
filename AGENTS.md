# AGENTS.md

Shared conventions for every agent working on Hisaab. `docs/DESIGN.md` is the contract: read the sections named in your task before writing code. If the design blocks you, stop and ask the lead rather than changing the API spec, data model or error codes.

## File ownership and stub handoffs

- Each agent edits only the paths assigned to it in the ownership table in `docs/DESIGN.md` (Multi-agent build plan → "Agents and ownership").
- Shared files (root `package.json`, root configs, `docs/DESIGN.md`) belong to the lead.
- Where a later agent plugs into an earlier agent's file, the earlier agent creates a stub and hands it over. The later agent fills in the stub files and never edits the file that mounts them:
  - `backend-core` mounts empty `Router` stubs at `server/src/routes/{groups,expenses,settlements}.js`; `backend-features` fills them in and does not edit `server/src/routes/index.js`.
  - `frontend-shell` registers every route in `client/src/App.jsx` against placeholder pages; `frontend-features` fills in those page files and does not edit `client/src/App.jsx`.
- One branch and one git worktree per agent (`git worktree add ../hisaab-<agent> -b feat/<agent>`).
- Definition of done: your tests pass, `npm run lint` is clean, no `TODO`s, and a short PR description states what you built and any choice the design left open.

## Code conventions

- **Modules:** Node.js 20 LTS, ES modules everywhere. Every workspace `package.json` sets `"type": "module"`; use `import`/`export`, never `require`, and include `.js` extensions in relative server imports. React components use `.jsx`.
- **Naming:** `camelCase` for files, functions and variables; `PascalCase` for React components (`ExpenseForm.jsx`) and Mongoose models (`User`, `Group`, `Expense`, `Settlement`); `UPPER_SNAKE_CASE` for constants and error codes. API JSON fields are `camelCase`, ids are returned as `id` (never `_id`), dates are ISO 8601 UTC strings, and money fields end in `Paise`.
- **Error shape:** every API failure returns `{ "error": { "code": "...", "message": "...", "details"?: ... } }` via `ApiError` and the central error handler. Use the exact codes and status codes in the `docs/DESIGN.md` error and API tables; include `details` only when useful (validation errors use `[{ path, message }]`). Never send stack traces in production.
- **Money:** all amounts are stored, sent over the API and added up as **integer paise** (INR only). Never use floating point for money; convert to rupees only for display. Percentages are integer basis points (1% = 100 bp, 100% = 10,000 bp). Parse rupee/percent strings on the client with `lib/money.js` (`parseRupees`, `parsePercent`), and compute equal/percentage splits with `allocate` by largest remainder so shares always sum to the total. Keep `server/src/domain/` pure (no I/O or HTTP).
- **Auth and validation:** every request body, path parameter and query string is validated with zod in middleware before a controller runs (`req.valid` holds parsed input). Every POST, PATCH and DELETE requires `X-Requested-With: hisaab`. Protected routes use `requireAuth`; group routes use `loadGroupForMember` and return 404 (not 403) to non-members.
- **Line endings and formatting:** LF line endings; ESLint + Prettier are the source of truth. No `TODO`s in merged code.

## Tests and commands

- **Layout:** pure domain unit tests in `server/tests/unit/` (Jest); Supertest API tests in `server/tests/integration/` using `mongodb-memory-server`; shared helpers (in-memory db setup, factories, logged-in agent) in `server/tests/helpers/`. Client component and lib tests use Vitest + React Testing Library next to the code they test (`client/src/**/*.test.{js,jsx}`). Test files are named `*.test.js` / `*.test.jsx`.
- **Content:** every worked example in `docs/DESIGN.md` A1–A5 and the Goa trip balances must appear as a test with the same numbers. Write the failing test before a bug fix, and keep the server `allocate` and client `lib/money.js` `allocate` cases in step.
- **Commands (from the repo root):** `npm run dev`, `npm run lint`, `npm test`, `npm run build`, `npm run seed`; single workspace: `npm --workspace=server test`, `npm --workspace=client test`, `npm --workspace=client run build`. CI runs these on every push and pull request.
