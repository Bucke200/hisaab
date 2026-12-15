# Merge notes

Three lines per merged branch (see `docs/DESIGN.md`, Multi-agent build plan → Ground rules): what it does, one design choice and why, one thing checked by hand.

## feat/domain — 2026-12-15

- **What it does:** Pure integer-paise domain modules (`money`, `allocate`, `balances`, `settle`) with unit and seeded property tests covering DESIGN.md A1–A5 and the Goa trip.
- **Design choice:** `byId` tie-break uses plain `<` / `>` on hex ids rather than `localeCompare`, so allocation and settlement order are deterministic across environments and locales.
- **Checked by hand:** Recomputed the Goa nets (A +80,000, B +30,000, C −20,000, D −90,000 paise) and all three `simplifyDebts` transfers against the greedy max-creditor/max-debtor rule.

## feat/backend-core — 2026-12-15

- **What it does:** Express 5 app, `User` model, cookie auth endpoints (`register`, `login`, `logout`, `me`), event/middleware stack (`requireAuth`, `requireCsrfHeader`, `validate`, `errorHandler`, `notFound`, `rateLimits`), route stubs for groups/expenses/settlements, and integration tests.
- **Design choice:** Validation error detail paths carry a `body.` / `query.` / `params.` prefix as the validate spec describes, and the client strips the prefix when mapping field errors.
- **Checked by hand:** Verified cookie flags (`HttpOnly`, `SameSite=Lax`, `Path=/api`, `Secure` in production, `maxAge` from JWT `exp`) on the wire and confirmed `alg:none` tokens are rejected with 401.

## feat/frontend-shell — 2026-12-15

- **What it does:** Vite + Tailwind v4 SPA shell with Axios API client, `AuthContext` / `ProtectedRoute`, login/register UI, shared UI components, `lib/money.js`, and placeholder pages for `Groups`, `GroupDetail`, `ExpenseFormPage` plus tests.
- **Design choice:** `AuthContext` exposes `sessionExpired` so the login screen can show its expiry notice after a 401 redirect instead of relying on router state.
- **Checked by hand:** Confirmed `client/src/lib/money.js` `allocate` matches the server domain `allocate` on the A1 and A2 worked examples.

### Reviewer observations (non-blocking)

- `/api/health` 503 body shape differs slightly from the 200 shape; revisit if clients start parsing it.
- `getCurrentUser` could harden against Mongoose `CastError` for malformed ids once group routes land.

## feat/backend-features — 2026-12-15

- **What it does:** `Group`/`Expense`/`Settlement` models, validators, `loadGroupForMember`, services/controllers filling the route stubs for all 13 group/expense/balance/settlement endpoints, seed script, and integration tests.
- **Design choice:** Balances and `myNetPaise` are always derived from Mongo aggregations (`$facet`, `ObjectId` cast in `$match`) feeding the pure `computeNet`/`simplifyDebts`, with `GET /groups` using two aggregations across all my groups.
- **Checked by hand:** The Goa trip balances integration test matches DESIGN's JSON (+80,000 / +30,000 / −20,000 / −90,000 and the three transfers) and the exact-split 422 message/details.

## feat/frontend-features — 2026-12-15

- **What it does:** API modules + TanStack Query hooks and all feature screens (Groups, GroupDetail tabs, ExpenseFormPage, SplitEditor, BalanceList/SettleUpList/SettlementList, RecordPaymentDialog, MemberList) replacing the placeholders.
- **Design choice:** Form state keeps raw strings until submit and the live split preview uses `lib/money` `allocate`, with percentage preview shares shown only when percentages total 100% so the preview can never diverge from server validation.
- **Checked by hand:** SplitEditor exact/percentage tests ("0.01% left", submit enabled only at ₹0) and MoneyInput "12.345" error.

### Reviewer observations (non-blocking)

- New 404 codes `EXPENSE_NOT_FOUND` / `SETTLEMENT_NOT_FOUND` (DESIGN did not name them; non-members still get `GROUP_NOT_FOUND`).
- `PATCH` keeps the existing date if omitted.
- `seed.js` validates env before the production guard.
- Extra `['expense', expenseId]` query key for edit mode.
