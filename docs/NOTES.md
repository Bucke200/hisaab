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

- New 404 codes `EXPENSE_NOT_FOUND` / `SETTLEMENT_NOT_FOUND` (DESIGN did not name them at merge time; now documented, with non-members still getting `GROUP_NOT_FOUND`).
- `PATCH` keeps the existing date if omitted.
- `seed.js` validates env before the production guard.
- Extra `['expense', expenseId]` query key for edit mode.

## feat/backend-stretch — 2026-12-16

- **What it does:** Stretch F11–F13 API: `Expense.category` enum with create/PATCH/clear and serialized `category: null` when unset, `GET /groups/:groupId/expenses/totals` category totals, `DELETE /groups/:groupId/members/:userId` zero-net member removal, `GET /groups/:groupId/expenses/export` RFC 4180 CSV, seeded categories, and integration tests.
- **Design choice:** The zero-net check uses a shared unpopulated `computeGroupNets` (the same `$facet` aggregations and `computeNet` as balances) so the group document is never populated before `group.save()` and is saved only after a clean pull.
- **Checked by hand:** Re-derived the Goa trip category totals (food ₹1,600.00 from 2 expenses, transport ₹900.00 from 1; total ₹2,500.00, 3 expenses) and the CSV escaping of a description containing commas and quotes.

## feat/frontend-stretch — 2026-12-16

- **What it does:** Stretch F11–F13 UI: `ExpenseForm` category select, `ExpenseRow` category badge, "Spending by category" `CategoryTotals` card (including `Uncategorised`), `MemberList` removal flow (creator/non-zero disabled, zero-net confirm, self-removal to `/`), "Export CSV" button on the Expenses tab, API modules/hooks/invalidations, and component/page/hook tests.
- **Design choice:** `exportExpensesCsv` uses a plain GET string (no `responseType: 'blob'`) so JSON error normalization and the 401 redirect in `api/client.js` keep working, while the Blob download happens client-side with the filename from `Content-Disposition`.
- **Checked by hand:** `MemberList` Remove is disabled for the creator and non-zero balances and enabled at exactly 0, and Export CSV triggers a download with the filename from `Content-Disposition`.

### Reviewer observations (non-blocking)

- Self-removal invalidations can refetch before `navigate('/')` runs, racing the redirect (the navigation wins in practice).
- `URL.revokeObjectURL` is called synchronously right after the anchor click; deferring it would be safer in slower browsers.
- New error codes `MEMBER_NOT_FOUND` (404), `CANNOT_REMOVE_CREATOR` (422) and `MEMBER_HAS_BALANCE` (422, `details: { netPaise }`) were not named in DESIGN; now documented.
- ~~Historical-expense editing caveat after a member is removed: past expenses/settlements keep the removed user's id, so editing an old expense that still lists them returns 422 `INVALID_PARTICIPANT` until reassigned to current members.~~ **Removed by the 2026-12-16 fix commit (d74fa9b):** the F12 history guard now blocks member removal with 422 `MEMBER_HAS_HISTORY` whenever any expense or settlement references the member, so this situation can no longer arise.
