# Hisaab: split group expenses, settle in the fewest payments

[![CI](https://github.com/Bucke200/hisaab/actions/workflows/ci.yml/badge.svg)](https://github.com/Bucke200/hisaab/actions/workflows/ci.yml)

Hisaab is a MERN web app for splitting shared expenses in a group (a hostel wing, a trip, flatmates) and settling up in the fewest payments. Record who paid, split the amount equally, by exact amounts or by percentage, see every member's net balance exact to the paisa, and get at most _n − 1_ suggested payments that bring the group to zero. It is the submission for the Frigga Cloud Software Developer Intern assessment; the full contract lives in [`docs/DESIGN.md`](docs/DESIGN.md).

- **Repo:** <https://github.com/Bucke200/hisaab>
- **Live demo:** <https://hisaab-mocha.vercel.app/>
- **Demo login:** `aarav@demo.in` / `demo1234` (seeded demo group **"Goa trip"**: Aarav is owed ₹800.00, Bhavya ₹300.00, Chetan owes ₹200.00, Diya owes ₹900.00, with three suggested transfers; Bhavya `bhavya@demo.in`, Chetan `chetan@demo.in` and Diya `diya@demo.in` share the same password)

## Features

All must-have requirements (F1–F10) are implemented:

- **F1 — Accounts:** register with name, email and password; log in; log out; stay logged in across refreshes (httpOnly session cookie).
- **F2 — Groups:** create a group and list your groups, each with your net balance in that group.
- **F3 — Members:** add a registered user to a group by email (up to 50 members).
- **F4 — Expenses:** add an expense with description, amount, payer, date and participants, split **equally**, by **exact amounts**, or by **percentage**.
- **F5 — Edit and delete expenses:** any group member can edit or delete any expense in the group; the last editor is recorded and shown as "edited by ⟨name⟩".
- **F6 — Paginated list:** a group's expenses, newest first, paginated (page size 20 by default, max 50).
- **F7 — Balances:** every member's net balance in a group, exact to the paisa (green if owed, red if owing).
- **F8 — Settle-up suggestions:** at most _n − 1_ suggested payments, deterministic for the same balances.
- **F9 — Settlements:** record a settlement payment (with an overpayment warning), list recorded payments, and delete a mistaken settlement so balances update immediately.
- **F10 — Seed script:** creates four demo users and the "Goa trip" group with three expenses (and refuses to run in production without `--force`).

Stretch items F11–F13 are also implemented:

- **F11 — Expense categories:** an optional category on each expense (`food`, `transport`, `stay`, `activities`, `shopping`, `other`) with a per-category spending total (plus an "Uncategorised" bucket for expenses without one).
- **F12 — Remove a member:** remove a member whose net balance is exactly zero and who has no expenses or settlements in the group (otherwise 422 `MEMBER_HAS_HISTORY`; the group creator can never be removed).
- **F13 — CSV export:** export all of a group's expenses as CSV with columns `id,date,description,category,amountPaise,amountRupees,paidBy,splitType,splits,createdBy,updatedBy` (RFC 4180 escaping, no pagination cap).

_20-second GIF (`docs/screenshots/demo.gif`): add expense → balances → record payment — to be recorded during the manual end-to-end run._

<!-- fill: record docs/screenshots/demo.gif and embed it here with ![Demo](docs/screenshots/demo.gif) -->

## Tech stack

| Layer        | Choice                                                                          |
| ------------ | ------------------------------------------------------------------------------- |
| Runtime      | Node.js 20 LTS, ES modules                                                      |
| API          | Express 5                                                                       |
| Database     | MongoDB Atlas M0 + Mongoose 8                                                   |
| Validation   | zod                                                                             |
| Auth         | jsonwebtoken (HS256) + bcryptjs in an httpOnly cookie                           |
| Security     | helmet, cookie-parser, express-rate-limit, `X-Requested-With` CSRF header check |
| Frontend     | React 18 + Vite + React Router 6                                                |
| Server state | TanStack Query 5                                                                |
| HTTP client  | Axios                                                                           |
| Styling      | Tailwind CSS                                                                    |
| Tests        | Jest + Supertest + mongodb-memory-server; Vitest + React Testing Library        |
| Quality      | ESLint + Prettier, GitHub Actions CI                                            |

## Architecture

Hisaab is a two-tier app: a React single-page app on Vercel calls a stateless Express REST API on Render, which stores everything in MongoDB Atlas. The API holds no session state, so any instance can serve any request.

```mermaid
flowchart TB
    subgraph Client["React SPA on Vercel"]
        Pages["<b>Pages + UI</b><br/>routes, forms, lists"]
        Query["<b>Query hooks</b><br/>cache and refetch"]
        Axios["<b>Axios client</b><br/>CSRF header, errors"]
        Pages --> Query --> Axios
    end

    subgraph API["Express API on Render"]
        MW["<b>Middleware</b><br/>helmet, cookie + body parsing<br/>rate limit, CSRF check<br/>requireAuth (cookie), validate<br/>loadGroupForMember"]
        Ctrl["<b>Controller</b><br/>reads req.valid, calls one service<br/>sends status and JSON"]
        Svc["<b>Service</b><br/>business rules: membership<br/>ownership, exact-sum check"]
        Domain["<b>Domain (pure functions)</b><br/>money, allocate, balances, settle"]
        Models["<b>Mongoose models</b><br/>User, Group, Expense, Settlement"]
        Err["<b>Error handler</b><br/>any thrown error becomes<br/>one JSON error shape"]
        MW --> Ctrl --> Svc
        Svc --> Domain
        Svc --> Models
        MW -. "401 / 403 / 400 / 404" .-> Err
        Ctrl -. throws .-> Err
        Svc -. "422 / 409 / 500" .-> Err
    end

    Atlas[("<b>MongoDB Atlas</b><br/>4 collections,<br/>indexed by group")]

    Axios <-->|"same origin via Vercel rewrite"| MW
    Models --> Atlas

    style MW stroke-width:2px
```

Each request leaves the React app through Axios, passes the middleware checks, and only then reaches a controller. Services call pure domain functions for arithmetic and Mongoose models for storage. Anything thrown along the way ends in the error handler, which sends the standard error JSON. The Mermaid source for this and the build-order diagram is in [`docs/diagrams.md`](docs/diagrams.md).

### Backend layering

1. **Route** maps method + path to a middleware chain. No logic.
2. **Middleware:** `requireAuth` verifies the JWT cookie and sets `req.userId`; `validate(schema)` parses body, params and query with zod into `req.valid`; `loadGroupForMember` fetches the group and returns **404** (not 403) to non-members; `requireCsrfHeader` rejects POST/PATCH/DELETE without `X-Requested-With: hisaab`.
3. **Controller** reads the validated request, calls one service function, and sends the status code and JSON. No database calls.
4. **Service** holds the business rules (membership, exact-split check, last editor) and calls models and pure domain functions.
5. **Domain** modules (`money`, `allocate`, `balances`, `settle`) are pure functions with no I/O; all arithmetic lives here and is unit-tested in isolation.
6. **Model** is the Mongoose schema and its indexes (`toJSON` maps `_id` to `id`, drops `__v` and `passwordHash`).
7. **Error middleware** turns any thrown error into the standard error response.

`app.js` builds the Express app without listening so tests can import it; `server.js` connects to MongoDB, listens and shuts down gracefully.

### Data model

| Collection   | Key fields                                                                                                                                                                                                                                                        | Rules and indexes                                                                                                              |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `User`       | `name`, `email`, `passwordHash`                                                                                                                                                                                                                                   | email unique + lowercased; `passwordHash` is `select: false`                                                                   |
| `Group`      | `name`, `members` (1–50 refs to `User`), `createdBy`                                                                                                                                                                                                              | index `{ members: 1 }` serves "my groups"                                                                                      |
| `Expense`    | `group`, `description`, `category?` (enum `food` / `transport` / `stay` / `activities` / `shopping` / `other`), `amountPaise`, `paidBy`, `splitType` (`equal` / `exact` / `percentage`), `splits[{ user, amountPaise, input }]`, `date`, `createdBy`, `updatedBy` | splits sum to `amountPaise`, unique members only; index `{ group: 1, date: -1, _id: -1 }` (its `group` prefix serves balances) |
| `Settlement` | `group`, `from`, `to`, `amountPaise`, `note?`, `createdBy`                                                                                                                                                                                                        | `from` ≠ `to`, both members; index `{ group: 1, createdAt: -1 }`                                                               |

Every write touches exactly one document, so each write is atomic without multi-document transactions. Splits are embedded (always read and written with the expense, bounded at 50); users are referenced and populated when needed. Balances are never stored; they are derived from expenses and settlements on every read.

### How the money works

- **Integer paise only.** Amounts are stored, sent over the API and added up as integers in paise (₹1 = 100 paise). Rupee strings exist only in inputs and on screen; the client parses `"0.29"` as 29 paise and `"1,200"` as 120,000 paise (floats would give `Math.floor(0.29 * 100) === 28`). Percentages are integer basis points (1% = 100 bp, 100% = 10,000 bp).
- **Largest-remainder allocation.** Equal and percentage splits both go through `allocate(total, weights)`: floor each proportional share, then give the leftover paise (0 to _n − 1_) to the largest remainders, breaking ties by user id ascending so results never depend on request order. Shares always sum exactly to the total: ₹100 three ways is 3,334 / 3,333 / 3,333; ₹999.99 at 33.33 / 33.33 / 33.34% is 33,330 / 33,330 / 33,339 paise. Exact splits are validated to sum to the total (422 `SPLIT_SUM_MISMATCH` with both sums in `details`).
- **Balances are derived on read.** `net(u) = paid by u − u's shares + settlements sent by u − settlements received by u`. Two aggregations per group (Expense and Settlement) each use `$facet` to compute paid, owed, sent and received in one round trip, filtered by the indexed `group` field; the four lists feed the pure `computeNet`, which includes members with no activity at 0. One catch: `aggregate` does not cast strings to ObjectId the way `find` does, so `$match` receives `new mongoose.Types.ObjectId(groupId)`; passing a raw string silently matches nothing (an integration test guards this). Because balances come from history, an edit or delete needs no reverse adjustment and cannot drift.
- **Greedy settle-up.** `simplifyDebts` repeatedly matches the largest debtor with the largest creditor for the smaller amount, removing whoever reaches zero. Each step removes at least one person, so _k_ members with non-zero balances settle in at most _k − 1_ payments. For the seeded **Goa trip** (Aarav +80,000, Bhavya +30,000, Chetan −20,000, Diya −90,000 paise): **Diya pays Aarav ₹800**, **Chetan pays Bhavya ₹200**, **Diya pays Bhavya ₹100** — 3 payments for 4 people. Greedy meets the _n − 1_ bound but is not always the true minimum: for nets P +60,000, Q +40,000, R −40,000, S −30,000, T −30,000 it produces 4 payments where 3 suffice (a unit test documents this gap; see [Known limitations and future work](#known-limitations-and-future-work)).

## Setup

**Prerequisites:** Node.js 20 LTS and npm; a MongoDB connection string (a local MongoDB or Docker container, or a free MongoDB Atlas cluster). With Docker, a local database is one command: `docker run -d --name hisaab-mongo -p 27017:27017 mongo:7`, matching the example `MONGODB_URI`.

```bash
git clone https://github.com/Bucke200/hisaab.git
cd hisaab
npm install
cp server/.env.example server/.env
cp client/.env.example client/.env
```

On Windows PowerShell use `Copy-Item server/.env.example server/.env` instead of `cp`.

`npm install` at the root installs both npm workspaces (`server` and `client`). Then edit `server/.env`:

| Variable               | Example                            | Notes                                                                                                                                                                                                                                                                |
| ---------------------- | ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `MONGODB_URI`          | `mongodb://127.0.0.1:27017/hisaab` | Include the database name in the path                                                                                                                                                                                                                                |
| `JWT_SECRET`           | 64 hex characters                  | Required; at least 32 random bytes. Generate with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`                                                                                                                                         |
| `JWT_EXPIRES_IN`       | `7d`                               | Session token lifetime                                                                                                                                                                                                                                               |
| `NODE_ENV`             | `development`                      | `development`, `test` or `production`                                                                                                                                                                                                                                |
| `PORT`                 | `5000`                             | Render sets this in production                                                                                                                                                                                                                                       |
| `RATE_LIMIT_IP_SOURCE` | `ip`                               | Optional, defaults to `ip`; or the name of a proxy header trusted for client IPs. A comma-separated header is parsed from the right using `RATE_LIMIT_IP_HOPS` entries, never the client-written leftmost entry (decide after deploy, see [Deployment](#deployment)) |
| `RATE_LIMIT_IP_HOPS`   | `1`                                | Optional, defaults to `1`; which comma-separated entry from the right of `RATE_LIMIT_IP_SOURCE` is the client IP (match the trusted proxy hop count)                                                                                                                 |

`config/env.js` parses these with zod at startup and exits with a clear message if a required value is missing. `client/.env` is optional: no `VITE_` variables are required because the client always calls `/api` on its own origin (Vite proxy locally, Vercel rewrite in production). Real `.env` files are gitignored.

## Run

| Command         | What it does                                                                                                                                                                                                                                                                                      |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`   | Runs API and client together: Express API on <http://localhost:5000> (`node --watch`), Vite client on <http://localhost:5173> with `/api` proxied to port 5000                                                                                                                                    |
| `npm run seed`  | Wipes and recreates the demo data: four users (`aarav@demo.in`, `bhavya@demo.in`, `chetan@demo.in`, `diya@demo.in`, password `demo1234`) and the "Goa trip" group with E1–E3. Refuses to run when `NODE_ENV=production` unless `--force` is passed (`npm --workspace=server run seed -- --force`) |
| `npm test`      | Server Jest suite, then client Vitest suite                                                                                                                                                                                                                                                       |
| `npm run lint`  | ESLint and Prettier check across the repo                                                                                                                                                                                                                                                         |
| `npm run build` | Production build of the client to `client/dist`                                                                                                                                                                                                                                                   |

Open <http://localhost:5173>. Register a fresh account, or run `npm run seed` first and log in as `aarav@demo.in` / `demo1234` to see the "Goa trip" group. The API health check is at <http://localhost:5000/api/health>.

## Screenshots

These screenshots were captured from the deployed app at <https://hisaab-mocha.vercel.app/> using the seeded demo data (the "Goa trip" group and the four demo users).

### Login

![Login page](docs/screenshots/login.png)

### My groups

![My groups list with Goa trip](docs/screenshots/groups.png)

### Expense form — equal split

![Expense form with equal split](docs/screenshots/expense-equal.png)

### Expense form — exact amounts

![Expense form with exact amounts](docs/screenshots/expense-exact.png)

### Expense form — percentage split

![Expense form with percentage split](docs/screenshots/expense-percentage.png)

### Balances with suggested transfers

![Balances with suggested transfers](docs/screenshots/balances.png)

### Settled state

![Settled state with everyone settled up](docs/screenshots/settled.png)

### Validation error

![Validation error on the expense form](docs/screenshots/validation-error.png)

## AI development experience

The design doc was the contract: `docs/DESIGN.md` froze the API specification, data model and error codes before any code was written, and `AGENTS.md` held the shared conventions (ES modules, naming, error shape, integer paise, test layout, file ownership). **OpenCode agents wrote most of the first draft of the code under my direction.** So far I have set up the repo, written the design doc and agent prompts, reviewed and merged every branch, and fixed follow-up issues. The screenshots were captured from the live app and are embedded below; still pending (and marked as placeholders in this README): the 20-second demo GIF (`docs/screenshots/demo.gif`) and the remaining Code0 activities (Activities 1–4 are documented in `docs/code0/`).

**Workflow.** OpenCode orchestration ran in phases, with a lead session using discovery/planner/coder/reviewer subagents:

1. **Phase 0 (me):** scaffold, lint, CI, design doc, agent files, `.env.example` files.
2. **Phase 1 — three parallel coder agents, each in its own git worktree and branch:** `domain` (pure money, allocate, balances, settle modules + unit/property tests), `backend-core` (Express app, auth, middleware, error handling, route stubs), and `frontend-shell` (Vite + Tailwind SPA shell, auth context, API client, `lib/money.js`, placeholder pages, router).
3. **Phase 2 — two parallel coder agents, again in worktrees:** `backend-features` (group/expense/settlement models, services, controllers, validators, all group/expense/balance/settlement endpoints, seed script, integration tests) and `frontend-features` (all feature screens, forms, hooks and component tests), filling in the stubs handed over by Phase 1 without editing the files that mount them.
4. **Review on every branch:** a read-only `reviewer` agent checked each branch against the design doc before merge. I read every diff, merged to `main` as each branch went green, and recorded three lines per merge in [`docs/NOTES.md`](docs/NOTES.md) (what it does, one design choice and why, one thing checked by hand).
5. **Phase 3 — stretch features after deployment:** two more parallel worktree agents, `backend-stretch` and `frontend-stretch`, built F11–F13 (expense categories and totals, zero-net member removal, CSV export), each followed by a reviewer pass and its own merge notes in [`docs/NOTES.md`](docs/NOTES.md).

**What worked.**

- The frozen contract and file-ownership table let agents work in parallel without merge conflicts; stub handoffs (`routes/*.js` mounted by `backend-core`, `App.jsx` routes registered by `frontend-shell`) kept boundaries clean.
- Turning every worked example in A1–A5 and the Goa trip into tests caught arithmetic drift before it reached the UI; the Goa balances integration test matches the design JSON exactly.
- The reviewer pass added useful non-blocking observations (new 404 codes `EXPENSE_NOT_FOUND` / `SETTLEMENT_NOT_FOUND`, `PATCH` keeping the existing date when omitted, extra `['expense', expenseId]` query key) that were easy to accept or note deliberately.
- The worked-example, hand-check notes per merge made the final README and interview prep much faster.

**What did not work smoothly.**

- **Worktrees on Windows:** fresh worktrees checked files out with CRLF, so Prettier (`endOfLine: lf`) failed; fixed with `.gitattributes` (`* text=auto eol=lf`) and `.prettierrc.json` `endOfLine: "lf"`. Installing dependencies per worktree also needed care around `node_modules` on Windows.
- **SHA-256 git repository:** `actions/checkout@v4` failed to check out this repo in CI; SHA-256 repository support only arrived in checkout v6.0.3, so the workflow was bumped to `actions/checkout@v6`.
- **Post-merge review pass:** going over the merged code by hand found real bugs that the per-branch tests missed: stale TanStack Query cache after session expiry, a signed JWT with a malformed `sub` producing 400 instead of 401 `INVALID_TOKEN`, `Load more` skipping past a failed expenses page, and the seed production guard running after env validation. All were fixed with tests where testable (see the [bug log](#bug-log)).

## Code0 tasks

Frigga asks for 3–5 documented Code0 activities: what it did, what I checked myself, and the outcome. Code0 is planned to run alongside the OpenCode build. Activities 1, 2, 3 and 4 have been run with write-ups linked at [`docs/code0/expense-request-trace.md`](docs/code0/expense-request-trace.md), [`docs/code0/domain-allocation-settlement-tests.md`](docs/code0/domain-allocation-settlement-tests.md), [`docs/code0/member-removal-balance-bug.md`](docs/code0/member-removal-balance-bug.md) and [`docs/code0/backend-auth-membership-security-review.md`](docs/code0/backend-auth-membership-security-review.md); Activity 5 is still pending (its placeholder cells/screenshot are filled in when run).

### Activity 1 — Trace the add-expense request

| Field                | Entry                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| When / Code0 feature | 2026-12-17 · Code0 chat + Code Graph / function tracing (graph unavailable — repo not indexed, trace verified from source)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Task                 | Trace `POST /api/groups/:groupId/expenses` from route to `allocate` and back; compare with the request lifecycle in `docs/DESIGN.md`; note any layer that leaks logic.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Prompt               | Summary of the prompt given: trace `POST /api/groups/:groupId/expenses` end to end using the code graph — router/middleware chain (`requireCsrfHeader`, `requireAuth`, `validate`, `loadGroupForMember`) → controller → `expenseService.createExpense` → `buildSplits` → `allocate` → Mongoose `Expense` save → 201 response; name file/function, validations/transforms and possible errors per hop; compare with the backend layering in `docs/DESIGN.md` and flag any layer that leaks logic.                                                                                                                                                                                                                                                                                                                            |
| Result               | Code-graph lookup was unavailable (repo not indexed), so the trace was verified from the working-tree source: app-level CSRF check → group-router auth → route validation → group membership lookup → controller → expense service and split calculation → Mongoose create/populate → controller returns 201. Layer findings: route/middleware/controller/service/model roles match the design; deltas noted — design names it `expenseService.create` vs `createExpense`; `validate` stores parsed data on `req.valid` instead of replacing request values; `allocate` has no explicit input validation and relies on the zod schema; the model does not duplicate request-level rules (future-date limit, percentage total). Full write-up: [`docs/code0/expense-request-trace.md`](docs/code0/expense-request-trace.md). |
| What I verified      | Every hop checked against the source files (`app.js`, `requireCsrfHeader`, `requireAuth`, `validate`, `loadGroupForMember`, `expenseController`, `expenseService`, `domain/allocate`, `Expense` model) and status/error codes confirmed; the flagged design deltas are real and harmless.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Outcome              | No logic leaks found; no code changes needed; write-up saved at `docs/code0/expense-request-trace.md` and screenshot at `docs/code0/activity-1.png`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Screenshot           | ![Code0 trace of the add-expense request](docs/code0/activity-1.png)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |

### Activity 2 — Extra tests for `simplifyDebts` and `allocate`

| Field                | Entry                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| When / Code0 feature | 2026-12-17 · Test Writer specialist                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Task                 | Generate extra tests for `simplifyDebts` and `allocate`; recompute 2–3 expected values by hand, reject wrong ones, keep useful edge cases.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Prompt               | Generate additional Jest unit tests for `allocate(total, parts)` in `server/src/domain/allocate.js` and `simplifyDebts(nets)` in `server/src/domain/settle.js`; read `docs/DESIGN.md` A2/A5 and the existing tests in `server/tests/unit/{allocate,settle}.test.js` so new cases don't duplicate existing coverage (tie-breaking, duplicate weights, single participant, leftover paise distribution, zero/negative nets, equal-amount multi-debtor cases); match the ESM `@jest/globals` style; give input, expected output and a one-line justification per case; do not change production code.                                                                                                                                                                                                                                                                               |
| Result               | Code0 Test Writer added 6 new cases across the two suites — `allocate`: single participant with zero and positive totals; two leftover paise to the highest remainders regardless of input order (`allocate(7, [D:4, B:2, A:1, C:3])` → `D 3, B 1, A 1, C 2`); duplicate-weight tie broken by ascending user id (`allocate(10, [C:3, B:3, A:3])` → `C 3, B 3, A 4`). `simplifyDebts`: equal multi-debtor amounts (`B→A 100`, `C→A 100`); equal creditors and equal debtors (`C→A 100`, `D→B 100`); one creditor with three equal debtors (`B→A 50`, `C→A 50`, `D→A 50`). All six expected outputs were correct, so all were kept; no production code changed. Tests added to `server/tests/unit/allocate.test.js` and `server/tests/unit/settle.test.js`. Full write-up: [`docs/code0/domain-allocation-settlement-tests.md`](docs/code0/domain-allocation-settlement-tests.md). |
| What I verified      | Recomputed all six expected outputs by hand — largest-remainder floors and remainders for 7 paise at weights 4/2/1/3 give `D 3, B 1, A 1, C 2` (sum 7); 10 paise at three equal weights 3/3/3 leaves one paisa to the smallest id → `C 3, B 3, A 4`; and the debtor/creditor id order in the three `simplifyDebts` cases — then ran the two targeted unit suites: 2 suites, 21 tests pass, and the full server suite passes.                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Outcome              | Kept all six Code0-proposed cases in the unit suites; no wrong expectations to reject and no production code changed; write-up saved at `docs/code0/domain-allocation-settlement-tests.md` and screenshot at `docs/code0/activity-2.png`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Screenshot           | ![Code0 Test Writer adding allocation and settlement cases](docs/code0/activity-2.png)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |

### Activity 3 — Find the cause of the first real bug

| Field                | Entry                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| When / Code0 feature | When the first real bug appears · Bug Hunter specialist                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Task                 | Find the cause of the member-removal balance bug (a zero-net member referenced by old expenses or settlements could be removed, after which edits or deletes broke the zero-sum invariant and old expense edits returned 422 `INVALID_PARTICIPANT`); write a failing test first, then confirm the fix passes.                                                                                                                                                                                                                                                                                           |
| Prompt               | Summary of the bug report given to Code0: symptom plus repro (group of A, B, C; C pays an expense split equally among A, B and C; A and B each settle with C so all nets are 0; remove C; delete the expense; balances show A and B owed money with empty transfers and `settled: true`); trace `removeMember`, balance aggregation, `computeNet` and settle; explain why invariant 3 breaks; propose the minimal fix and add a failing regression test in `server/tests/integration/groups.test.js`.                                                                                                   |
| Result               | Root cause found: `balanceService.computeGroupNets` feeds only current member ids to `computeNet`, so the removed member's −20,000 paise is omitted after the expense is deleted while the two settlements still add +10,000 each to A and B; with no debtors `settle.js` emits no transfers and `settled` (`transfers.length === 0`) reports true. The fix guard (`MEMBER_HAS_HISTORY`, commit `d74fa9b`) was already in the checkout; the regression test was updated to the reported amounts. Full write-up: [`docs/code0/member-removal-balance-bug.md`](docs/code0/member-removal-balance-bug.md). |
| What I verified      | Groups integration suite passes (22/22); numbers hand-checked (post-delete nets +10,000 / +10,000 / −20,000 sum to 0, two transfers from Chetan totalling 20,000, `settled: false`); temporarily bypassed the guard to confirm the test fails at removal (`Expected: 422; Received: 200`), then restored it and confirmed it passes; lint clean.                                                                                                                                                                                                                                                        |
| Outcome              | Kept the history-guard fix (`422 MEMBER_HAS_HISTORY` with `{ expenseCount, settlementCount }`) and the tightened regression test; write-up committed at [`docs/code0/member-removal-balance-bug.md`](docs/code0/member-removal-balance-bug.md).                                                                                                                                                                                                                                                                                                                                                         |
| Screenshot           | ![Code0 Bug Hunter root-cause analysis](docs/code0/activity-3.png)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |

### Activity 4 — Security review of auth and membership checks

| Field                | Entry                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| When / Code0 feature | 2026-12-17 · Security Reviewer specialist                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Task                 | Review auth, token handling and membership checks, including cookie flags and the CSRF header check; confirm each finding against the code and fix or document why not.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Prompt               | Perform a security review of the Hisaab backend auth and membership code — middleware `requireAuth`, `requireCsrfHeader`, `validate`, `rateLimits`, `loadGroupForMember`; `server/src/routes/*.js`; `authController`/`authService` and the group-scoped controllers. Check JWT verification (HS256 pinned, cookie `HttpOnly`/`Secure`/`SameSite=Lax`/`Path=/api`, `maxAge` from `exp`), bcrypt cost and dummy-hash timing guard, CSRF header on all POST/PATCH/DELETE, rate limits (per-email and per-IP with `RATE_LIMIT_IP_HOPS` parsing), non-members getting 404 not 403, zod validation / mass assignment, and that every group route runs `requireAuth` + `loadGroupForMember`. Report findings ranked by severity with file:line and concrete attack scenarios; say explicitly when a control is fine. |
| Result               | No security vulnerabilities found in the reviewed scope (overall risk: Low). Controls confirmed: HS256-pinned JWT verification; cookie flags `HttpOnly`, `Secure` in production, `SameSite=Lax`, `Path=/api`, `maxAge` derived from the token expiry; bcrypt hashing with the dummy-hash timing guard; `X-Requested-With: hisaab` CSRF header required on POST/PATCH/DELETE; per-email and per-IP auth rate limits with `RATE_LIMIT_IP_HOPS` parsing; membership-scoped group lookup returning 404 to non-members; zod validation and explicit field selection (no raw-body spread); auth and membership middleware on every group route. Full write-up: [`docs/code0/backend-auth-membership-security-review.md`](docs/code0/backend-auth-membership-security-review.md).                                    |
| What I verified      | Checked each confirmed control against the source — cookie attributes and `maxAge` from `exp` in `authController`, `algorithms: ['HS256']` in `requireAuth`, global `requireCsrfHeader`, `pickHeaderEntry` in `rateLimits`, `Group.findOne({ _id, members: req.userId })` in `loadGroupForMember` — and confirmed the documented limitations still apply (7-day stateless JWT with no server-side revocation). No findings to fix.                                                                                                                                                                                                                                                                                                                                                                            |
| Outcome              | No code changes needed; controls confirmed; review saved at `docs/code0/backend-auth-membership-security-review.md` and screenshot at `docs/code0/activity-4.png`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Screenshot           | ![Code0 Security Reviewer finding no vulnerabilities](docs/code0/activity-4.png)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |

### Activity 5 — Review `frontend-features` or refactor form errors

| Field                | Entry                                                                                                                                                |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| When / Code0 feature | Before submission · PR Reviewer specialist, or a refactor                                                                                            |
| Task                 | Review the `frontend-features` branch, or pull repeated form-error code into a hook; run the full test suite and the manual script after any change. |
| Prompt               | _To be filled after running the activity._                                                                                                           |
| Result               | _To be filled after running the activity._                                                                                                           |
| What I verified      | _To be filled after running the activity._                                                                                                           |
| Outcome              | _To be filled after running the activity._                                                                                                           |
| Screenshot           | _To be added after running the activity: `docs/code0/activity-5.png`._                                                                               |

<!-- fill: activity 5 — prompt, result, verification, outcome, and screenshot at docs/code0/activity-5.png -->

## Deployment

The app runs on three free tiers: MongoDB Atlas (database), Render (API) and Vercel (frontend).

### MongoDB Atlas

1. Create a free M0 cluster (Mumbai region, closest to users and Render's Singapore region) and a database user with read/write on the `hisaab` database only.
2. Network access: add the outbound IP ranges listed in the Render service's **Connect → Outbound** tab for its region (Singapore) to Atlas Network Access; these ranges are shared across Render services in the same region and can change, so re-check the Outbound tab if Atlas starts refusing connections. Add your own IP address too for local development.
3. Copy the connection string into `MONGODB_URI`. Indexes are created by Mongoose `autoIndex` on first start, and the seed script runs `syncIndexes()`.

### Render (API)

1. New Web Service from the GitHub repo; leave **Root Directory** at the repository root (do not set `server`) because the npm workspace lockfile and both workspaces live at the repo root; region Singapore; **Build Command** `npm ci`; **Start Command** `node server/src/server.js`; health check path `/api/health`; auto-deploy on push to `main`. With npm workspaces the build and start commands run from the repo root, which is why the root directory is not `server`.
2. Set `MONGODB_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN` (`7d`) and `NODE_ENV=production` (Render sets `PORT`); optionally set `NODE_VERSION=20` since the root `engines` field is `>=20`. Include `RATE_LIMIT_IP_SOURCE` if needed: requests pass through Vercel's rewrite and Render's proxy, so with `trust proxy` set to 1 `req.ip` may be Vercel's egress address. After deploy, log `req.ip` and the forwarding headers once and set `RATE_LIMIT_IP_SOURCE` either to `ip` (default) or to the name of a header a proxy sets that the client cannot override (never the leftmost `X-Forwarded-For`, which clients can fake). If that header is comma-separated, set `RATE_LIMIT_IP_HOPS` (default `1`) to the number of trusted proxy hops so the server takes the entry that many from the right (the rightmost entry when `1`). The per-email login limit (10 failed logins per 15 minutes) keeps password guessing covered whichever way that goes.
3. Free services sleep after a period without traffic, so the first request after a pause is slow; the login and register pages show "Waking up the server…" if a request takes over 3 seconds.

### Vercel (frontend)

1. Import the repo; root directory `client`; framework preset Vite (build `npm run build`, output `dist`). The lockfile lives at the repo root (npm workspaces), so do not add a separate lockfile under `client/`.
2. `client/vercel.json` rewrites `/api/*` to the deployed Render API (`https://hisaab-9t2b.onrender.com/api/:path*`) and then falls back to `/index.html` for SPA deep links:

```json
{
  "rewrites": [
    {
      "source": "/api/:path*",
      "destination": "https://hisaab-9t2b.onrender.com/api/:path*"
    },
    { "source": "/(.*)", "destination": "/index.html" }
  ]
}
```

3. The client calls `/api` on its own origin, so Vercel needs no API URL variable. After the first deploy, log in on the Vercel URL and check in dev tools that the `hisaab_token` cookie is set on the Vercel domain (`HttpOnly`, `Secure`, `SameSite=Lax`).

### Seed the deployed database

Run `npm run seed` once from the repo root with the Atlas `MONGODB_URI` in `server/.env` (or the environment): it wipes and recreates the four demo users and the "Goa trip" group. If `NODE_ENV=production` is set locally, pass `--force` via `npm --workspace=server run seed -- --force`. The script refuses to run in production without `--force` so it cannot wipe real data by accident.

### Post-deploy smoke test

1. `GET https://hisaab-9t2b.onrender.com/api/health` returns `{ "status": "ok", "db": "up" }`.
2. Log in on the [live app](https://hisaab-mocha.vercel.app/) as `aarav@demo.in` / `demo1234`; "Goa trip" shows "You are owed ₹800.00".
3. Open Balances; the three transfers from A5 appear (Diya → Aarav ₹800, Chetan → Bhavya ₹200, Diya → Bhavya ₹100).
4. Hard-refresh on `/groups/<id>`; the page loads, so the SPA fallback rewrite works.
5. Dev tools show the `hisaab_token` cookie with `HttpOnly`, `Secure` and `SameSite=Lax`, and the first request after Render has slept still succeeds through the rewrite. If the rewrite times out while Render wakes, note it under limitations; TanStack Query retries queries.

**Pitfalls to check first:** 401 on every request after login means the cookie was not stored (the client must call `/api` on the Vercel origin, not Render directly); API calls returning HTML mean the SPA fallback is listed before the `/api` rewrite in `vercel.json`; a 503 from health points at Atlas network access or a typo in `MONGODB_URI`; a rate limiter blocking everyone points at proxy/IP configuration (`trust proxy` / `RATE_LIMIT_IP_SOURCE` / `RATE_LIMIT_IP_HOPS`).

## Testing

The test pyramid puts most cases on the pure domain functions, a full set of API tests against an in-memory MongoDB, and component tests in the client toolchain; one manual end-to-end script runs on the deployed app.

### Unit tests (Jest, `server/tests/unit`)

- **`money` / `parseRupees` / `parsePercent`:** A1 examples (`"19.9"` → 1,990; `"0.29"` → 29; `"1,200"` → 120,000; `"12.345"`, `"0"`, `"-5"`, `"abc"` rejected; `"9999999.99"` → 999,999,999; `"33.33"` → 3,333 bp; `"100.01"` rejected).
- **`allocate`:** A2 equal split of ₹100 among 3 → 3,334 / 3,333 / 3,333; percentage split of ₹999.99 at 3,333 / 3,333 / 3,334 → 33,330 / 33,330 / 33,339; single participant with zero and positive totals; leftover paise distribution regardless of input order; duplicate-weight tie-breaking by ascending user id; determinism across participant order; 1 paisa among 3; maximum amount without overflow; plus a **1,000-case seeded property test** asserting shares sum to the total, stay within one paisa of the exact real share, and are non-negative.
- **`computeNet`:** Goa trip → +80,000 / +30,000 / −20,000 / −90,000 paise; inactive member appears at 0; settlement D → A of 80,000; property test that nets always sum to 0.
- **`simplifyDebts`:** Goa trip → exactly the three transfers in A5 order; the P/Q/R/S/T counterexample → 4 transfers with the optimum of 3 documented; equal multi-debtor amounts, equal creditors with equal debtors, and one creditor with three equal debtors (deterministic by user id); all-zero and two-person cases; property test that applying transfers zeroes everyone and uses at most (non-zero members − 1) payments.
- **`pickHeaderEntry` (rate-limit IP header parsing):** `RATE_LIMIT_IP_HOPS=1` returns the rightmost entry, `2` the second-from-right, a spoofed leftmost entry is ignored, missing/empty/too-few entries return `null`, whitespace is trimmed and a single-value header works.

### Integration tests (Jest + Supertest + mongodb-memory-server, `server/tests/integration`)

Each test starts from an in-memory MongoDB, clears collections between tests, and uses a logged-in `supertest.agent` that keeps the cookie and sends the CSRF header. Suites cover auth (cookie flags, duplicate email, weak password, wrong password vs unknown email, expired token, `alg: none`, missing CSRF header, malformed `sub`, env validation including `RATE_LIMIT_IP_HOPS` default 1, logout with a valid session, without a session and with an expired JWT, logout without the CSRF header), groups (create, list with `myNetPaise`, non-member 404, invalid id 400, add member by email, unknown email 404, existing member 409, 51st member 422 `GROUP_FULL`, member removal of a pristine member with re-add by email, self-removal, `MEMBER_NOT_FOUND`, `CANNOT_REMOVE_CREATOR`, `MEMBER_HAS_BALANCE` with `netPaise` for either sign, `MEMBER_HAS_HISTORY` with `{ expenseCount, settlementCount }` — the repro where C pays an expense split among A, B and C and A and B settle C returns `{ expenseCount: 1, settlementCount: 2 }`, and deleting the expense leaves nets summing to 0 with C still a member; settlement-only history returns `{ expenseCount: 0, settlementCount: 2 }`), expenses (equal/exact/percentage create, exact mismatch 422 with details, invalid percentage sum 400, non-member participant 422, duplicate participant 400, any-member PATCH sets `updatedBy`, non-member PATCH 404, PATCH recomputes splits, DELETE 204, pagination newest first, category create/PATCH/clear/invalid enum, category totals sorting and `null` bucket, CSV export headers/columns/RFC 4180 escaping/unpaginated), balances (the exact Goa trip JSON, update after deleting E3, ObjectId `$match` regression test), settlements (record, delete, sign flip on overpayment, validation), and errors (malformed JSON, unknown route, per-email rate limit 429).

### Frontend tests (Vitest + React Testing Library)

13 test files cover `lib/money.js` (including the same 1,000-case seeded `allocate` property test as the server), `api/client.js` (request interceptor adds `X-Requested-With: hisaab` while preserving existing headers; auth-exempt 401 paths including `/auth/logout` never invoke the unauthorized handler while a protected path does; error normalization for missing responses → `NETWORK_ERROR`, absent/non-JSON payload fallback code and message, `details` forwarded), `MoneyInput` ("12.345" error linked with `aria-describedby`), `SplitEditor` (exact mode running total and submit only at ₹0; percentage mode "0.01% left" and preview at 100%), `ExpenseForm` (equal submit converted to paise, exact submit blocked until balanced, server field errors after stripping the `body.` prefix, category select/submit/edit hydration), `CategoryTotals` (category buckets and `Uncategorised`), `MemberList` (creator/non-zero/zero-net Remove states, confirm dialog, mutation, server error message toast), `GroupDetail` (CategoryTotals placement, Export CSV, member removal wiring), `RecordPaymentDialog` (prefilled suggestion, overpayment warning), `SettlementList`, `ProtectedRoute`, `AuthContext` (clears query cache on session expiry; no stale notice across login flows), and query hooks (query keys, invalidation, `Load more` not advancing past a failed page, `useRemoveMember`/`useExpenseTotals` keys and invalidations).

### Current test counts and coverage

Latest local run (2026-12-17):

- **Server:** 164 tests in 10 suites, all passing (5 unit suites, 5 integration suites). Line coverage from `jest --coverage`: **94.14%** overall, **100%** in `src/domain`, **98.08%** in `src/services` (also 100% lines in controllers, routes, validators and utils).
- **Client:** 72 tests in 13 files, all passing.

Run them from the repo root:

```bash
npm test                                  # server Jest suite, then client Vitest suite
npm --workspace=server test               # server only
npm --workspace=server test -- --coverage # server only, with coverage table
npm --workspace=client test               # client only
npm run lint                              # ESLint + Prettier check
npm run build                             # client production build
```

### CI

[`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs on every push and pull request on Ubuntu with Node 20: `npm ci`, `npm run lint`, `npm --workspace=server test`, `npm --workspace=client test`, and `npm --workspace=client run build`. The workflow uses `actions/checkout@v6` because this repo uses SHA-256 object format (supported from checkout v6.0.3).

### Manual end-to-end script (deployed app)

Run on the live app: <https://hisaab-mocha.vercel.app/>; Render API <https://hisaab-9t2b.onrender.com>.

1. Register two users in two browsers (one normal, one private window).
2. User 1 creates "Goa trip" and adds user 2 by email; user 2 refreshes and sees it.
3. Add an equal, an exact and a percentage expense; check the shares shown match the form preview.
4. Try an exact split that does not add up; confirm the form blocks it, then send it with the browser dev tools to confirm the server's 422.
5. Open Balances; record each suggested payment; confirm "Everyone is settled up".
6. User 2 edits user 1's expense and the list shows "edited by" user 2. A third user outside the group sends a direct `PATCH` and gets 404.
7. Log out; open a group URL directly; confirm redirect to login and back after login.
8. Log out (or use a fresh window), wait for the Render service to sleep, reload the login page, and confirm the "Waking up the server…" message appears before login completes.

The screenshots in this README were captured on the live app with the seeded demo data; this script can be re-run after any deploy and the screenshots refreshed if the UI changes.

### Bug log

| Date       | Symptom                                                                                                                                                    | Root cause                                                                                                                                                                              | Fix                                                                                                                                                                                                                                                  | Test that now covers it                                                                                                                                          |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-15 | CI could not check out the repository (`actions/checkout@v4` failed on the SHA-256 repo)                                                                   | SHA-256 git repository support only landed in `actions/checkout` v6.0.3                                                                                                                 | Bumped the workflow step to `actions/checkout@v6`                                                                                                                                                                                                    | CI workflow run                                                                                                                                                  |
| 2026-12-15 | After session expiry, stale cached group data and query errors lingered into the next login                                                                | The 401 handler reset auth state but did not clear the TanStack Query cache                                                                                                             | `queryClient.clear()` in the unauthorized handler (plus `clearSessionExpired` so the notice does not stick across Login → Register → Login)                                                                                                          | `client/src/auth/AuthContext.test.jsx`                                                                                                                           |
| 2026-12-15 | A signed JWT with a non-ObjectId `sub` returned 400 from `/api/auth/me`                                                                                    | `requireAuth` accepted any non-empty string `sub` and Mongoose `findById` threw a `CastError`                                                                                           | Validate `sub` as a 24-hex ObjectId with `isObjectIdString` in `requireAuth` and `getCurrentUser`, returning 401 `INVALID_TOKEN`                                                                                                                     | `server/tests/integration/auth.test.js`                                                                                                                          |
| 2026-12-15 | `npm run lint` linted generated `client/dist` files after a build                                                                                          | ESLint config did not ignore `dist` at any depth                                                                                                                                        | Added `**/dist/` (and coverage) ignores to `eslint.config.js`, matching `.prettierignore`                                                                                                                                                            | `npm run lint` after `npm run build`                                                                                                                             |
| 2026-12-15 | Prettier failed on fresh worktrees on Windows                                                                                                              | Git checked out CRLF line endings while Prettier enforces `endOfLine: "lf"`                                                                                                             | Added `.gitattributes` (`* text=auto eol=lf`) and `endOfLine: "lf"` in `.prettierrc.json`                                                                                                                                                            | `npm run lint` (Prettier check) on a clean checkout                                                                                                              |
| 2026-12-15 | `NODE_ENV=production npm run seed` errored on env validation instead of refusing to seed                                                                   | `seed.js` imported `env.js` (which validates `MONGODB_URI` / `JWT_SECRET`) before checking the production guard                                                                         | Check the production guard before importing dotenv / env / models, then check again after `.env` loads                                                                                                                                               | Manual check of `NODE_ENV=production npm run seed` without `--force`                                                                                             |
| 2026-12-15 | In the expenses list, after a page failed to load, "Load more" skipped to the next page                                                                    | `useExpensePages.loadMore` only checked `hasMore && !isLoadingMore`, not whether the current page errored                                                                               | Added `canLoadMore = hasMore && !failed` and gated `loadMore` on it                                                                                                                                                                                  | `client/src/hooks/queries.test.jsx` ("does not load more while a page is in error")                                                                              |
| 2026-12-16 | Removing a settled-up member who still had expenses or settlements broke the group balance invariant and left history pointing at a non-member             | `removeMember` checked only the member's net balance, not whether any expense or settlement referenced them; balances list current members only, so remaining nets stopped summing to 0 | Count `Expense` (`paidBy` or `splits.user`) and `Settlement` (`from` or `to`) references after the balance check and return 422 `MEMBER_HAS_HISTORY` with `{ expenseCount, settlementCount }`; confirm copy now says the removed member loses access | `server/tests/integration/groups.test.js` (expense+settlements repro, settlement-only history, pristine removal) and `client/src/components/MemberList.test.jsx` |
| 2026-12-16 | Logging out after the session expired showed "Session expired. Please log in again." instead of logging out cleanly                                        | `POST /api/auth/logout` required a valid session, so a missing or expired token returned 401 and the client's 401 handler set the session-expired notice                                | Removed auth from logout (CSRF header still checked), so it always returns 204 and clears the cookie; added `/auth/logout` to the client's `AUTH_EXEMPT_PATHS`                                                                                       | `server/tests/integration/auth.test.js` (logout without session, expired JWT, missing CSRF header) and `client/src/api/client.test.js`                           |
| 2026-12-16 | `RATE_LIMIT_IP_SOURCE` used a raw comma-separated proxy header as one rate-limit key, so clients could rotate the leftmost entry to evade the per-IP limit | `clientIp` returned the whole trimmed header value instead of selecting a trusted hop                                                                                                   | Added `RATE_LIMIT_IP_HOPS` (default 1) and pure `pickHeaderEntry(headerValue, hops)` that takes the `hops`-th entry from the right and falls back to `req.ip`                                                                                        | `server/tests/unit/rateLimits.test.js` and `server/tests/integration/auth.test.js` (env default)                                                                 |

## Known limitations and future work

### Known limitations

- **Balances are recomputed on every request.** Two indexed aggregations per group are fast at group scale (the design targets under 300 ms for 50 members and 1,000 expenses on free tiers), but a group with very many expenses would need a cached balance updated in a transaction.
- **Settle-up is greedy, not optimal.** It always gives at most _n − 1_ payments, but not always the true minimum (counterexample in A5: 4 payments where 3 suffice).
- **INR only.** No multiple currencies or conversion.
- **Membership: no invites, creator-locked removal.** Members must already have an account (no email invites), and there is no self-service "leave group". A member can be removed only when their net balance is exactly zero, they have no expense or settlement history in the group (otherwise 422 `MEMBER_HAS_HISTORY`), and they are not the creator; the creator can never be removed.
- **Shared edit rights, light audit.** Any member can edit or delete any expense, or delete any settlement in the group (settlements can be created, listed and deleted, but not edited). Only the last editor (`updatedBy`, expenses only) is kept; there is no full edit history and no undo for deletes.
- **Sessions are 7-day JWTs with no revocation.** No refresh tokens; logout clears the cookie only in that browser, and a copied cookie stays valid until it expires.
- **No real-time updates.** Other members' changes appear on navigation, focus or reload.
- **Duplicated split preview logic.** The client `lib/money.js` has its own copy of `allocate` for live previews, kept in step with the server by shared test cases; a shared package would remove it.
- **Free-tier hosting.** The Render API sleeps when idle, so the first request is slow (the login and register pages show "Waking up the server…" if a request takes over 3 seconds; `ProtectedRoute` only shows its "Checking your session" spinner); Atlas network access is restricted to Render's regional outbound IP ranges (plus the developer's IP); those ranges are shared by other Render services in the region and can change, so re-check the Render Outbound tab if connections fail.
- **SHA-256 repository caveat.** This repo uses SHA-256 git object format: `actions/checkout` needs v6+ (v6.0.3 added support), and some third-party developer integrations may not support SHA-256 repositories yet.

### Future work

- **Optimal settle-up for small groups:** exact search over subsets that sum to zero is practical up to about 15 members, with greedy as the fallback.
- **Invites and leaving:** email invites with a signed link; a self-service "leave group" flow for members with no history.
- **Stronger sessions:** refresh tokens and server-side session revocation.
- **Shared money package:** a `@hisaab/core` package for the money functions used by both client and server.
- **More expense features:** monthly charts and receipt photos (a non-goal for this submission); expense categories (F11) and CSV export (F13) are now implemented.
- **Live updates:** WebSockets or server-sent events when another member adds an expense.
- **UPI deep links** for "Pay ₹800 to Aarav" on each suggested transfer.

## API reference

The API is JSON over HTTPS under `/api`, with 21 endpoints (the CSV export returns `text/csv`). Every POST, PATCH and DELETE must send `X-Requested-With: hisaab`, or it gets 403 `CSRF_HEADER_MISSING`. Ids are 24-hex ObjectIds returned as `id` (never `_id`); money fields end in `Paise` and are integers; dates are ISO 8601 UTC strings. Paginated lists return `{ items, page, limit, total }` (`page` defaults to 1, `limit` to 20, max 50); `GET /api/groups` returns a plain array.

**Auth column:** **No** = public; **Yes** = logged-in cookie (`hisaab_token`); **Member** = logged in and a member of the group (non-members get **404**, never 403).

| Method | Path                                   | Auth   | Body / query                           | Success                                                                                                                                                                                                    |
| ------ | -------------------------------------- | ------ | -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/api/health`                          | No     | —                                      | 200 `{ status: "ok", db: "up" }`; 503 `{ status: "error", db: "down" }` if the database is down (not the error envelope)                                                                                   |
| POST   | `/api/auth/register`                   | No     | `name, email, password`                | 201 `{ user }` + session cookie                                                                                                                                                                            |
| POST   | `/api/auth/login`                      | No     | `email, password`                      | 200 `{ user }` + session cookie                                                                                                                                                                            |
| POST   | `/api/auth/logout`                     | No     | —                                      | 204, clears the session cookie (idempotent; works without a valid session; CSRF header still required)                                                                                                     |
| GET    | `/api/auth/me`                         | Yes    | —                                      | 200 `{ user }`                                                                                                                                                                                             |
| GET    | `/api/groups`                          | Yes    | —                                      | 200 `[{ id, name, memberCount, myNetPaise, updatedAt }]`                                                                                                                                                   |
| POST   | `/api/groups`                          | Yes    | `name`                                 | 201 group                                                                                                                                                                                                  |
| GET    | `/api/groups/:groupId`                 | Member | —                                      | 200 group with populated `members`                                                                                                                                                                         |
| POST   | `/api/groups/:groupId/members`         | Member | `email`                                | 201 group                                                                                                                                                                                                  |
| DELETE | `/api/groups/:groupId/members/:userId` | Member | —                                      | 200 updated group                                                                                                                                                                                          |
| GET    | `/api/groups/:groupId/expenses`        | Member | `?page&limit`                          | 200 list of expenses (`{ items, page, limit, total }`)                                                                                                                                                     |
| POST   | `/api/groups/:groupId/expenses`        | Member | expense input                          | 201 expense                                                                                                                                                                                                |
| GET    | `/api/groups/:groupId/expenses/totals` | Member | —                                      | 200 `{ totalPaise, count, categories: [{ category, totalPaise, count }] }` (`category` is `null` for uncategorised; non-empty buckets only, sorted by `totalPaise` desc, `null` last, then `category` asc) |
| GET    | `/api/groups/:groupId/expenses/export` | Member | —                                      | 200 `text/csv; charset=utf-8` with `Content-Disposition: attachment; filename="<slug>-expenses.csv"`                                                                                                       |
| GET    | `/api/expenses/:expenseId`             | Member | —                                      | 200 expense                                                                                                                                                                                                |
| PATCH  | `/api/expenses/:expenseId`             | Member | full expense input (recomputes splits) | 200 expense with `updatedBy` set                                                                                                                                                                           |
| DELETE | `/api/expenses/:expenseId`             | Member | —                                      | 204                                                                                                                                                                                                        |
| GET    | `/api/groups/:groupId/balances`        | Member | —                                      | 200 `{ members: [{ user, netPaise }], transfers: [{ from, to, amountPaise }], settled }`                                                                                                                   |
| GET    | `/api/groups/:groupId/settlements`     | Member | `?page&limit`                          | 200 list of settlements (`{ items, page, limit, total }`)                                                                                                                                                  |
| POST   | `/api/groups/:groupId/settlements`     | Member | `from, to, amountPaise, note?`         | 201 settlement                                                                                                                                                                                             |
| DELETE | `/api/settlements/:settlementId`       | Member | —                                      | 204                                                                                                                                                                                                        |

An expense input is `{ description, category?, amountPaise, paidBy, date, splitType, participants: [{ user, value? }] }`; `category` is one of the 6 enum values (`food`, `transport`, `stay`, `activities`, `shopping`, `other`) or null, and an expense response always includes `category` (the enum value or `null`). `value` is omitted for `equal`, paise for `exact`, and basis points (summing to 10,000) for `percentage`. `PATCH /api/expenses/:expenseId` takes the full expense input (omitting or clearing `category` clears it) and recomputes the splits. `DELETE /api/groups/:groupId/members/:userId` removes a member only when their net balance is exactly zero, they have no expense or settlement history in the group, and they are not the group creator; checks run in order: 404 `MEMBER_NOT_FOUND`, 422 `CANNOT_REMOVE_CREATOR`, 422 `MEMBER_HAS_BALANCE` (`details: { netPaise }`), 422 `MEMBER_HAS_HISTORY` (`details: { expenseCount, settlementCount }`). A settlement may be larger than what `from` currently owes (balances flip sign; the client warns before saving), and any member can delete a mistaken settlement to restore balances.

### Error shape

Every failure except the `GET /api/health` 503 health probe returns the same shape, produced by `ApiError` and the central error handler. The health probe is the one exception: when the database is down it returns `503 { "status": "error", "db": "down" }` directly instead of the error envelope.

```json
{
  "error": {
    "code": "SPLIT_SUM_MISMATCH",
    "message": "Split amounts add up to ₹1,450.00 but the expense is ₹1,500.00 (₹50.00 short).",
    "details": { "expectedPaise": 150000, "actualPaise": 145000 }
  }
}
```

Common codes: 400 `VALIDATION_ERROR` (`details: [{ path, message }]`), `MALFORMED_JSON`, `INVALID_ID`; 401 `AUTH_REQUIRED`, `TOKEN_EXPIRED`, `INVALID_TOKEN`, `INVALID_CREDENTIALS`; 403 `CSRF_HEADER_MISSING`; 404 `GROUP_NOT_FOUND`, `EXPENSE_NOT_FOUND`, `SETTLEMENT_NOT_FOUND`, `USER_NOT_FOUND`, `MEMBER_NOT_FOUND`, `ROUTE_NOT_FOUND`; 409 `EMAIL_TAKEN`, `ALREADY_MEMBER`; 413 `PAYLOAD_TOO_LARGE`; 422 `SPLIT_SUM_MISMATCH`, `INVALID_PARTICIPANT`, `GROUP_FULL`, `CANNOT_REMOVE_CREATOR`, `MEMBER_HAS_BALANCE` (`details: { netPaise }`), `MEMBER_HAS_HISTORY` (`details: { expenseCount, settlementCount }`); 429 `RATE_LIMITED`; 500 `INTERNAL_ERROR`. Stack traces are never sent in production. Full request/response examples, validation rules, auth details and the core algorithms are in [`docs/DESIGN.md`](docs/DESIGN.md).
