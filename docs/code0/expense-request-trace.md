# Expense creation request trace

Traced `POST /api/groups/:groupId/expenses` through the current Hisaab checkout. The code-graph lookup could not return a graph because this repository was not indexed, so the trace was verified by reading the working-tree source. The working tree was clean before this note was created.

## Request path

1. `server/src/app.js` (`createApp`) parses cookies and JSON (10 KB limit), then runs `requireCsrfHeader` before mounting `/api`.
2. `server/src/middleware/requireCsrfHeader.js` (`requireCsrfHeader`) requires `X-Requested-With: hisaab` for POST, PATCH and DELETE. Missing or invalid header becomes 403 `CSRF_HEADER_MISSING`. The JSON parser's malformed and oversized body errors map to 400 `MALFORMED_JSON` and 413 `PAYLOAD_TOO_LARGE`.
3. `server/src/routes/index.js` mounts the groups router. In `server/src/routes/groups.js`, `router.use(requireAuth)` runs before the route. `server/src/middleware/requireAuth.js` (`requireAuth`) verifies the `hisaab_token` JWT with HS256, validates its subject as an ObjectId string, and sets `req.userId`. Failures include 401 `AUTH_REQUIRED`, `TOKEN_EXPIRED` and `INVALID_TOKEN`.
4. The `POST /:groupId/expenses` route applies `validate(createExpenseSchema)`. `server/src/middleware/validate.js` (`validate`) parses body, params and query with zod and stores parsed data at `req.valid`; schema failures become 400 `VALIDATION_ERROR` with issue details. `server/src/validators/expense.js` checks the 24-hex group and payer IDs, description, positive integer paise amount (up to 1,000,000,000), category, date, and split-type-specific participant constraints: 1–50 unique participants, exact shares in positive integer paise, and percentages in integer basis points totaling 10,000. Dates are transformed to `Date`; the group ID is lowercased.
5. `server/src/middleware/loadGroupForMember.js` (`loadGroupForMember`) queries `Group.findOne` using the validated group ID and `req.userId`; absent groups and non-members both become 404 `GROUP_NOT_FOUND`. It attaches the group as `req.group`.
6. `server/src/controllers/expenseController.js` (`createExpense`) passes `req.group`, `req.userId` and `req.valid.body` to `expenseService.createExpense`, then returns its result with status 201.
7. `server/src/services/expenseService.js` (`createExpense`) checks payer and participant membership (`422 INVALID_PARTICIPANT`). `buildSplits` checks exact-share totals (`422 SPLIT_SUM_MISMATCH`, including expected and actual paise) or prepares equal/percentage weights. `server/src/domain/allocate.js` (`allocate`) calculates integer shares using largest remainder and breaks remainder ties by user ID.
8. The service calls `Expense.create` from `server/src/models/Expense.js`. The Mongoose schema validates required fields, amount bounds and integer paise, split type, split count and uniqueness, and that split amounts sum to the total. The service populates referenced users and serializes the response. Mongoose validation errors map to 400 `VALIDATION_ERROR`, cast errors to 400 `INVALID_ID`; unhandled errors map to 500 `INTERNAL_ERROR`.
9. `createExpense` sends the serialized expense as 201 JSON, including `id`, group, description, category, amount, payer, splits, date, creator/updater and timestamps.

## Layering findings

- The route is declarative; CSRF, authentication, validation and group membership are middleware; the controller delegates and selects the 201 response. These match the Route → Middleware → Controller portions of `docs/DESIGN.md`.
- The service owns business checks (split-member membership and exact-sum consistency) and coordinates domain allocation and persistence, consistent with the design. The model supplies persistence-level guards.
- The code uses `expenseService.createExpense`, while the design lifecycle text calls it `expenseService.create`.
- The design says validation replaces request values with parsed values. The implementation instead stores parsed values in `req.valid`; this route uses that parsed data downstream, so it does not skip validation or rely on raw body/params.
- `allocate` has no explicit input validation. This route's zod schema supplies a positive amount and valid positive weights, but other direct callers must honor those preconditions.
- The model does not duplicate every request-level rule (for example, future-date limits or percentage-input totals). Those are enforced on this API path by zod; direct model writes would not get all of those checks.

Screenshot: activity-1.png.
