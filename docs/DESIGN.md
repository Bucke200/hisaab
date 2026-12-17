# Hisaab design doc

Dec 15, 2026 @srinjay

## Overview

Hisaab is a MERN web app for splitting shared expenses in a group (a hostel wing, a trip, flatmates) and settling up in the fewest payments. It is the submission for the Frigga Cloud Software Developer Intern assessment, built and deployed within the 72-hour window and documented in a public GitHub repo.

**Problem.** When a group spends together, one person pays and the rest owe them. After a few days of mixed payers and uneven splits, nobody knows who owes whom, and settling pairwise takes many transfers. Hisaab records every expense, keeps exact running balances, and computes a short list of payments that brings everyone to zero.

**Users.** Students and small groups of 2 to 50 people who already trust each other. There is one role: a group member. Any registered user can create a group and add other registered users by email.

**Goals**

- Record expenses split three ways: equally, by exact amounts, or by percentage.
- Show each member's net balance at any time, exact to the paisa.
- Suggest at most n − 1 payments to settle a group of n people, and record settlements.
- Reject bad input with clear messages; never let balances drift out of sync.
- Be deployed at a public URL with a seeded demo group a reviewer can log in to.

**Non-goals for this submission**

- Multiple currencies or exchange rates (all amounts are INR).
- Real payments (UPI or card). A settlement is only a record that money moved.
- Invites for people without an account, email notifications, receipts or image uploads.
- Real-time updates between browsers; a refresh or refetch shows others' changes.

**Evaluation mapping.** Frigga weights technical implementation 25%, code quality 20%, problem-solving 15%, AI tool usage 15%, functionality and testing 10%, repo and docs 10%, and independent understanding 5%. The problem-solving weight is why the core of this design is the money and settlement algorithms in the Core algorithms section.

## Requirements

The must-have list below is the scope for submission; anything marked stretch is built only once every must-have passes its tests and is deployed.

### Functional requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| F1 | Register with name, email, password; log in; log out; stay logged in across refreshes | Must |
| F2 | Create a group; list my groups with my net balance in each | Must |
| F3 | Add a registered user to a group by email | Must |
| F4 | Add an expense: description, amount, payer, date, participants, split type (equal, exact, percentage) | Must |
| F5 | Edit and delete any expense in the group; the last editor is recorded | Must |
| F6 | List a group's expenses, newest first, paginated | Must |
| F7 | Show every member's net balance in a group | Must |
| F8 | Show suggested settle-up payments (at most n − 1) | Must |
| F9 | Record a settlement payment, list recorded payments, delete a mistaken one; balances update | Must |
| F10 | Seed script that creates demo users and a demo group | Must |
| F11 | Expense categories and a per-category total | Stretch — built |
| F12 | Remove a member whose net balance is zero and who has no expense or settlement history | Stretch — built |
| F13 | Export a group's expenses as CSV | Stretch — built |

### Non-functional requirements

- **Correctness:** every amount is an integer number of paise; the sum of an expense's shares always equals its total; the sum of all net balances in a group is always 0.
- **Security:** passwords hashed with bcrypt; JWT on every protected route; group data visible only to members; rate limit on auth routes; secrets only in environment variables.
- **Validation:** every request body, path parameter and query string is checked against a schema before a controller runs.
- **Errors:** one error shape for the whole API; no stack traces sent to clients in production.
- **Performance:** balances for a group of 50 members and 1,000 expenses return in under 300 ms on the free tiers (two aggregation queries, both on indexed fields).
- **Usability:** every screen has loading, empty and error states; forms show field-level errors; destructive actions ask for confirmation.
- **Maintainability:** layered backend, pure domain functions with unit tests, ESLint and Prettier, consistent naming.

### User workflows

1. **First run:** register, which logs you in and lands on My groups (empty state with a Create group button).
2. **Set up a group:** create "Goa trip", open it, go to Members, add three friends by email.
3. **Log an expense:** tap Add expense, enter "Dinner", ₹1,200, paid by me, split equally among all four; the form shows each share live and blocks submit until the split adds up.
4. **Uneven split:** add "Snacks" with exact amounts, or "Hotel" by percentage; the form shows the remaining amount or percentage until it reaches zero.
5. **Check balances:** open Balances; see each member's net (green if owed, red if owing) and the suggested payments.
6. **Settle up:** on a suggested payment, tap Record payment; confirm the prefilled amount; the payment disappears and balances update.
7. **Fix a mistake:** edit or delete any expense or settlement in the group; balances recompute immediately.

## System architecture

Hisaab is a two-tier app: a React single-page app on Vercel calls a stateless Express REST API on Render, which stores everything in MongoDB Atlas. The API holds no session state, so any instance can serve any request.

*Diagram: Each request is checked for auth, input and membership before data is read (Hisaab architecture · client, API layers, database)*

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
        Svc["<b>Service</b><br/>business rules: membership<br/>split rules, exact-sum check"]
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

A request leaves the React app through Axios, passes the middleware checks, and only then reaches a controller; services call pure domain functions for arithmetic and Mongoose models for storage.

### Technology choices

| Layer | Choice | Why |
| --- | --- | --- |
| Runtime | Node.js 20 LTS (≥ 20.19 for Mongoose 9), ES modules | Required stack; native `import` syntax matches the frontend |
| HTTP | Express 5 | Rejected promises in async handlers go to the error middleware automatically, so no try/catch wrapper in every controller |
| Database | MongoDB Atlas M0 + Mongoose 9 | Required stack; schemas, validation and `ref` population |
| Validation | zod 4 | One schema gives both parsing and typed errors; same library usable on the client |
| Auth | jsonwebtoken (HS256) + bcryptjs | Stateless tokens; bcryptjs is pure JS so no native build issues on Render |
| Security middleware | helmet, cookie-parser, express-rate-limit | Safe headers, reading the session cookie, brute-force limit on auth |
| Logging | morgan (dev) / JSON lines (prod) | Request logs without extra infrastructure |
| Frontend | React 18 + Vite + React Router 7 | Fast dev server, simple static build for Vercel |
| Server state | TanStack Query 5 | Caching, loading and error states, and refetch after mutations without hand-written effects |
| HTTP client | Axios | Interceptors to add the CSRF header and normalise errors |
| Styling | Tailwind CSS | Consistent spacing and colours with no custom CSS files |
| Tests | Jest + Supertest + mongodb-memory-server 12; Vitest 4 + React Testing Library | API tests against a real in-memory Mongo; component tests in the Vite toolchain |
| Quality | ESLint + Prettier, GitHub Actions CI | Lint and tests on every push |

### Backend layering

Each request passes through the same layers, and each layer has one job:

1. **Route** maps method + path to a middleware chain. No logic.
2. **Middleware:** `requireAuth` verifies the JWT and sets `req.userId`; `validate(schema)` parses body, params and query with zod and stores the parsed input on `req.valid`; `loadGroupForMember` fetches the group and returns 404 if the user is not a member.
3. **Controller** reads the validated request, calls one service function, and sends the status code and JSON. No database calls.
4. **Service** holds the business rules (payer/participant membership, exact-split sum, member add/remove rules) and calls models and pure domain functions.
5. **Domain** modules (`money`, `allocate`, `balances`, `settle`) are pure functions with no I/O. They hold all the arithmetic, so they are tested in isolation.
6. **Model** is the Mongoose schema and indexes.
7. **Error middleware** turns any thrown error into the standard error response.

### Request lifecycle: adding an expense

1. React form submits; Axios sends `POST /api/groups/:groupId/expenses` to its own origin with `X-Requested-With: hisaab`, and the browser attaches the `hisaab_token` cookie. In production a Vercel rewrite forwards `/api/*` to Render.
2. `Cache-Control: no-store` is set on `/api` responses; helmet, cookie-parser, the JSON body parser (limit 10 kb; a JSON body with a non-UTF-8 charset stops here with 415 `UNSUPPORTED_MEDIA_TYPE`) and `requireCsrfHeader` run; a POST, PATCH or DELETE without the header stops here with 403.
3. `requireAuth` verifies the token; an invalid or expired token stops here with 401.
4. `validate` checks `groupId` is a 24-hex ObjectId and the body matches `createExpenseSchema`; failure stops here with 400.
5. `loadGroupForMember` loads the group; non-member stops here with 404.
6. Controller calls `expenseService.createExpense(group, userId, body)`.
7. Service checks payer and participants are members (422 if not), converts the split input into paise shares with `allocate` or the exact-split check, and saves one Expense document.
8. Controller returns 201 with the saved expense. TanStack Query invalidates the expenses, expense-totals, balances and groups queries, so they refetch.

### Repository structure

```text
hisaab/
├─ server/
│  ├─ src/
│  │  ├─ app.js              # builds the Express app (no listen) for tests
│  │  ├─ server.js           # connects Mongo, listens, graceful shutdown
│  │  ├─ config/env.js       # reads and validates env vars with zod
│  │  ├─ db/connect.js
│  │  ├─ domain/             # pure: money.js, allocate.js, balances.js, settle.js
│  │  ├─ models/             # User.js, Group.js, Expense.js, Settlement.js
│  │  ├─ services/           # auth, group, expense, settlement, balance
│  │  ├─ controllers/
│  │  ├─ routes/             # index.js (backend-core) mounts auth.js, groups.js,
│  │  │                      #   expenses.js, settlements.js (stubs for backend-features)
│  │  ├─ middleware/         # requireAuth, requireCsrfHeader, validate, loadGroupForMember,
│  │  │                      #   errorHandler, notFound, rateLimits
│  │  ├─ validators/         # zod schemas per resource
│  │  └─ utils/ApiError.js
│  ├─ scripts/seed.js
│  ├─ tests/
│  │  ├─ unit/               # domain tests
│  │  ├─ integration/        # Supertest per resource
│  │  └─ helpers/            # in-memory db setup, factories, logged-in agent helper
│  ├─ .env.example
│  └─ package.json
├─ client/
│  ├─ src/
│  │  ├─ main.jsx, App.jsx   # providers + every route (App.jsx owned by frontend-shell)
│  │  ├─ api/                # client.js, auth.js (shell); groups, expenses, balances,
│  │  │                      #   settlements (features)
│  │  ├─ auth/               # AuthContext, ProtectedRoute
│  │  ├─ hooks/              # useGroups, useExpenses, useBalances, useSettlements, useFocusTrap
│  │  ├─ pages/              # Login, Register (shell); Groups, GroupDetail,
│  │  │                      #   ExpenseFormPage (placeholders filled by features); NotFound
│  │  ├─ components/         # ExpenseForm, SplitEditor, BalanceList, SettleUpList, SettlementList, CategoryTotals, MemberList, dialogs, ...
│  │  └─ lib/                # money.js (format, parse, preview allocate), safeNext.js, queryRetry.js
│  ├─ vite.config.js         # dev proxy /api -> http://localhost:5000
│  ├─ vercel.json            # /api rewrite to Render + SPA fallback
│  └─ .env.example
├─ docs/
│  ├─ DESIGN.md              # this doc, exported as Markdown (the contract)
│  ├─ NOTES.md               # your three lines per merge
│  ├─ code0/                 # screenshots + notes for each Code0 activity
│  ├─ diagrams.md            # Mermaid source for architecture & build-order diagrams
│  └─ screenshots/           # app screenshots for the README
├─ .opencode/agents/          # build agents (see Multi-agent build plan)
├─ .github/workflows/ci.yml
├─ AGENTS.md                  # shared conventions for every agent
└─ README.md
```

`app.js` and `server.js` are split on purpose: tests import the app without opening a port or a real database connection.

## Data model

Four collections hold everything, and each write touches exactly one document, so each individual write is atomic in MongoDB without multi-document transactions. Checks that read other collections first (member removal) are not transactional (see Known limitations). Balances are never stored; they are derived from expenses and settlements on every read (see Core algorithms).

### User

| Field | Type | Rules |
| --- | --- | --- |
| `_id` | ObjectId |  |
| `name` | String | trimmed, 1–50 chars |
| `email` | String | trimmed, lowercased, valid email, **unique index** |
| `passwordHash` | String | bcrypt hash, `select: false` so it never leaves the server by accident |
| `createdAt`, `updatedAt` | Date | `timestamps: true` |

A `toJSON` transform drops `passwordHash` and `__v` and renames `_id` to `id` for every model.

### Group

| Field | Type | Rules |
| --- | --- | --- |
| `name` | String | trimmed, 1–60 chars |
| `members` | \[ObjectId → User\] | 1–50 entries, no duplicates, creator always included |
| `createdBy` | ObjectId → User |  |
| timestamps | Date |  |

Index `{ members: 1 }` (multikey) serves "groups I belong to".

### Expense

| Field | Type | Rules |
| --- | --- | --- |
| `group` | ObjectId → Group | required |
| `description` | String | trimmed, 1–120 chars |
| `amountPaise` | Number | integer, 1 to 1,000,000,000 (₹1 crore) |
| `paidBy` | ObjectId → User | must be a group member |
| `splitType` | String | enum `equal`, `exact`, `percentage` |
| `splits` | \[{ `user`, `amountPaise`, `input` }\] | 1–50 entries, unique users, all members, each `amountPaise` ≥ 0, sum = `amountPaise` |
| `category` | String | optional enum (stretch F11) |
| `date` | Date | defaults to now, not in the future by more than a day |
| `createdBy` | ObjectId → User | who added it; a second field, updatedBy (ObjectId → User), records the last editor; null until the first edit |
| timestamps | Date |  |

`splits[].input` stores what the user typed so the edit form can show it again: `null` for equal, paise for exact, basis points for percentage (33.33% is stored as 3333). `splits[].amountPaise` is always the computed share.

Indexes: `{ group: 1, date: -1, _id: -1 }` for the paginated list (the `_id` makes the sort order stable when two expenses share a date), and `{ group: 1 }` is covered by its prefix for the balance aggregations.

### Settlement

| Field | Type | Rules |
| --- | --- | --- |
| `group` | ObjectId → Group | required |
| `from` | ObjectId → User | the payer (the person who owed) |
| `to` | ObjectId → User | the receiver; `from` ≠ `to` |
| `amountPaise` | Number | integer, 1 to 1,000,000,000 |
| `note` | String | optional, up to 120 chars |
| `createdBy` | ObjectId → User |  |
| timestamps | Date |  |

Index `{ group: 1, createdAt: -1 }`.

### Invariants

These hold after every successful write, and tests check each one:

1. For every expense, the sum of `splits[].amountPaise` equals `amountPaise`.
2. `paidBy`, every split user, and both settlement parties are members of the expense's group.
3. For every group, the sum of all members' net balances is 0.
4. A user's email maps to exactly one account (unique index, so a race between two registrations still fails on the second insert with duplicate key error 11000).

### Why embed splits but reference users

Splits are always read and written with their expense and are bounded at 50 entries, so they are embedded. Users are shared across groups and change independently, so they are referenced by id and populated only when the client needs names.

## Core algorithms

All money is integer paise, every split runs through one largest-remainder allocation function, balances are recomputed from history on each read, and a greedy matcher turns balances into at most n − 1 payments. These live in `server/src/domain/` as pure functions with no database or HTTP code.

### A1. Money representation and parsing

**Rule:** amounts are stored, sent over the API and added up as integers in paise (₹1 = 100 paise). Rupees with decimals exist only in the input box and on screen.

**Why not floats:** binary floating point cannot represent most decimal fractions exactly. In JavaScript, `0.29 * 100` evaluates to `28.999999999999996`, so `Math.floor(0.29 * 100)` gives 28 paise instead of 29. Integer arithmetic has no such error.

**Parsing steps (client, `lib/money.js`):**

1. Remove commas and spaces from the input string.
2. Match against `^(\d{1,7})(?:\.(\d{1,2}))?$`: up to 7 rupee digits, optionally a dot and 1–2 paise digits. Anything else (negative, letters, 3 decimals) is a field error.
3. Right-pad the paise part to 2 digits with zeros.
4. paise = rupees × 100 + paise part.
5. Reject 0. The 7-digit limit caps the amount at 999,999,999 paise, under the server's 1,000,000,000 maximum.

**Worked examples**

- "19.9": rupees = 19, paise part "9" padded to "90" = 90; 19 × 100 = 1,900; 1,900 + 90 = **1,990 paise**.
- "0.29": rupees = 0, paise part = 29; 0 × 100 = 0; 0 + 29 = **29 paise** (the float route gave 28).
- "1,200": commas removed gives "1200"; rupees = 1,200, no paise part, so 0; 1,200 × 100 = **120,000 paise**.
- "12.345": three decimals, no match, so the field shows "Use at most 2 decimal places".

Percentages are parsed the same way into **basis points** (1% = 100 bp) with `^(\d{1,3})(?:\.(\d{1,2}))?$`: "33.33" gives 33 × 100 + 33 = 3,300 + 33 = 3,333 bp.

**Display:** `new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(paise / 100)`. For 123,450 paise: 123,450 ÷ 100 = 1,234.5, shown as "₹1,234.50". The division happens only for display, never before storage.

### A2. Allocation by largest remainder (equal and percentage splits)

One function, `allocate(total, parts)`, splits an integer total among people in proportion to integer weights, and the shares always add up to the total exactly. An equal split uses weight 1 for each person; a percentage split uses each person's basis points as the weight.

For person i with weight wᵢ, where W is the sum of all weights and T is the total in paise:

```latex
q_i = \left\lfloor \frac{T \cdot w_i}{W} \right\rfloor, \qquad r_i = (T \cdot w_i) \bmod W, \qquad L = T - \sum_i q_i
```

**Steps:**

1. Compute W = Σ wᵢ.
2. For each person compute the floor share qᵢ and the remainder rᵢ.
3. Compute the leftover L = T − Σ qᵢ. L is always a whole number from 0 to n − 1, because each floor drops less than 1 paisa.
4. Sort people by rᵢ descending; break ties by user id ascending so the result never depends on request order.
5. Give 1 extra paisa to each of the first L people in that order.
6. Return the shares; by construction Σ shares = Σ qᵢ + L = T.

```js
// Plain < and > on the 24-character hex ids. localeCompare depends on the
// Node/ICU build's collation, so it could reorder ties between environments.
export const byId = (a, b) => (a.userId < b.userId ? -1 : a.userId > b.userId ? 1 : 0);

// total: integer paise; parts: [{ userId, weight }] with integer weight > 0
export function allocate(total, parts) {
  const W = parts.reduce((sum, p) => sum + p.weight, 0);
  const rows = parts.map((p) => ({
    userId: p.userId,
    share: Math.floor((total * p.weight) / W),
    rem: (total * p.weight) % W,
  }));
  const leftover = total - rows.reduce((sum, r) => sum + r.share, 0);
  const order = [...rows].sort((a, b) => b.rem - a.rem || byId(a, b));
  for (let i = 0; i < leftover; i++) order[i].share += 1;
  return rows.map(({ userId, share }) => ({ userId, amountPaise: share }));
}
```

**Overflow check:** the largest product is T × wᵢ = 1,000,000,000 × 10,000 = 10¹³. JavaScript integers are exact up to 2⁵³ ≈ 9.007 × 10¹⁵, and 10¹³ < 9.007 × 10¹⁵, so every product is exact.

**Worked example: equal split of ₹100 among A, B, C**

- T = 10,000 paise; weights 1, 1, 1; W = 1 + 1 + 1 = 3.
- Each person: T × 1 = 10,000; 10,000 ÷ 3 = 3,333.33…, so q = 3,333; r = 10,000 − 3 × 3,333 = 10,000 − 9,999 = 1.
- Σ q = 3,333 + 3,333 + 3,333 = 9,999; L = 10,000 − 9,999 = 1.
- All remainders are 1, so ties break by user id: A gets the extra paisa.
- Shares: A 3,334, B 3,333, C 3,333. Check: 3,334 + 3,333 + 3,333 = 10,000 ✓.

**Worked example: percentage split of ₹999.99 at 33.33% / 33.33% / 33.34%**

- T = 99,999 paise; weights 3,333, 3,333, 3,334 bp; W = 3,333 + 3,333 + 3,334 = 10,000 ✓ (the API rejects any other sum).
- A: 99,999 × 3,333 = 333,300,000 − 3,333 = 333,296,667. Divide by 10,000: q = 33,329, r = 333,296,667 − 333,290,000 = 6,667.
- B: same weight, so q = 33,329, r = 6,667.
- C: 99,999 × 3,334 = 333,400,000 − 3,334 = 333,396,666. Divide by 10,000: q = 33,339, r = 333,396,666 − 333,390,000 = 6,666.
- Σ q = 33,329 + 33,329 + 33,339 = 99,997; L = 99,999 − 99,997 = 2.
- Remainders sorted: A 6,667, B 6,667, C 6,666, so A and B each get 1 paisa.
- Shares: A 33,330, B 33,330, C 33,339. Check: 33,330 + 33,330 = 66,660; 66,660 + 33,339 = 99,999 ✓.

A "shares" split (for example 2 : 1 : 1) is the same call with weights 2, 1, 1, so it can be added later without new maths.

### A3. Exact split validation

The client sends each participant's amount in paise. The service checks, in order:

1. Every participant is a group member (422 `INVALID_PARTICIPANT` otherwise); duplicate participants are rejected earlier by zod (400 `VALIDATION_ERROR`).
2. Every amount is an integer from 1 paisa to ₹1 crore (1,000,000,000 paise); a person owing 0 should simply not be a participant (400 from zod).
3. The amounts add up to the total exactly (422 `SPLIT_SUM_MISMATCH` otherwise, with both sums in `details`).

**Passing example:** total ₹1,500 = 150,000 paise; A 70,000 + B 50,000 = 120,000; 120,000 + C 30,000 = 150,000 ✓.

**Failing example:** A 70,000 + B 50,000 = 120,000; 120,000 + C 25,000 = 145,000; difference 150,000 − 145,000 = 5,000 paise. Response message: "Split amounts add up to ₹1,450.00 but the expense is ₹1,500.00 (₹50.00 short)."

The form shows the same running difference live, so this error normally never reaches the server.

### A4. Net balance per member

A member's net balance is what they paid for others minus what others paid for them, adjusted by settlements. Positive means the group owes them; negative means they owe.

```latex
\text{net}(u) = \sum_{e:\,\text{paidBy}_e = u} T_e \; - \sum_{e} \text{share}_e(u) \; + \sum_{s:\,\text{from}_s = u} T_s \; - \sum_{s:\,\text{to}_s = u} T_s
```

A settlement from u raises u's net (they owe less), and lowers the receiver's net (they are owed less). Every expense adds T to one person and subtracts shares summing to T, and every settlement adds and subtracts the same amount, so the group total stays 0 by construction (invariant 3).

**Why derive instead of storing balances:** a stored balance must be updated in the same atomic step as every expense create, edit and delete. Miss one path, or crash between two writes, and it drifts forever. Deriving from history cannot drift, and an edit or delete needs no reverse adjustment. The cost is two aggregation queries per read, which is cheap at group scale (limitation noted in the README).

**Query (two round trips, both filtered by the indexed `group` field):**

```js
const [{ paid, owed }] = await Expense.aggregate([
  { $match: { group: groupObjectId } },
  { $facet: {
      paid: [{ $group: { _id: '$paidBy', total: { $sum: '$amountPaise' } } }],
      owed: [
        { $unwind: '$splits' },
        { $group: { _id: '$splits.user', total: { $sum: '$splits.amountPaise' } } },
      ],
  } },
]);
// Settlement.aggregate: the same $facet with sent (by $from) and received (by $to)
```

Note: `aggregate` does not cast strings to ObjectId the way `find` does, so `$match` must receive `new mongoose.Types.ObjectId(groupId)`. Passing the raw string silently matches nothing and returns all-zero balances; an integration test guards this.

The four lists then go into the pure `computeNet(memberIds, paid, owed, sent, received)`, which starts every member at 0 (members with no activity still appear) and applies the formula.

**Worked example: Goa trip (A Aarav, B Bhavya, C Chetan, D Diya)**

- E1: A pays ₹1,200 dinner, equal among A, B, C, D: 120,000 ÷ 4 = 30,000 paise each, remainder 0.
- E2: B pays ₹900 cab, equal among B, C, D: 90,000 ÷ 3 = 30,000 paise each, remainder 0.
- E3: C pays ₹400 snacks, exact: A 10,000 and D 30,000; 10,000 + 30,000 = 40,000 ✓.

| Member | Paid (paise) | Owed (paise) | Net = paid − owed |
| --- | --- | --- | --- |
| A | 120,000 | 30,000 (E1) + 10,000 (E3) = 40,000 | 120,000 − 40,000 = +80,000 |
| B | 90,000 | 30,000 (E1) + 30,000 (E2) = 60,000 | 90,000 − 60,000 = +30,000 |
| C | 40,000 | 30,000 (E1) + 30,000 (E2) = 60,000 | 40,000 − 60,000 = −20,000 |
| D | 0 | 30,000 (E1) + 30,000 (E2) + 30,000 (E3) = 90,000 | 0 − 90,000 = −90,000 |

Check: 80,000 + 30,000 = 110,000; −20,000 + (−90,000) = −110,000; 110,000 − 110,000 = 0 ✓.

### A5. Settle-up: greedy debt simplification

Given the nets, `simplifyDebts` repeatedly makes the person who owes the most pay the person owed the most, for the smaller of the two amounts.

**Steps:**

1. Split members into creditors (net > 0) and debtors (net < 0, stored as a positive amount owed). Members at 0 are skipped.
2. Sort creditors by amount descending, then debtors by amount owed descending; ties break by user id ascending.
3. Take the top creditor c and top debtor d. Let x = min(c, d).
4. Record a transfer d → c of x paise. Subtract x from both.
5. Remove anyone who reached 0. Re-sort and repeat from step 3 until both lists are empty.

```js
import { byId } from './allocate.js'; // plain < > comparison, see A2

export function simplifyDebts(nets) { // [{ userId, net }], sum of net = 0
  const byAmount = (a, b) => b.amount - a.amount || byId(a, b);
  const creditors = nets.filter((n) => n.net > 0).map((n) => ({ userId: n.userId, amount: n.net }));
  const debtors = nets.filter((n) => n.net < 0).map((n) => ({ userId: n.userId, amount: -n.net }));
  const transfers = [];
  while (creditors.length && debtors.length) {
    creditors.sort(byAmount);
    debtors.sort(byAmount);
    const c = creditors[0];
    const d = debtors[0];
    const x = Math.min(c.amount, d.amount);
    transfers.push({ from: d.userId, to: c.userId, amountPaise: x });
    c.amount -= x;
    d.amount -= x;
    if (c.amount === 0) creditors.shift();
    if (d.amount === 0) debtors.shift();
  }
  return transfers;
}
```

**Worked example (nets from A4):** creditors A 80,000, B 30,000; debtors D 90,000, C 20,000.

1. Top creditor A 80,000, top debtor D 90,000. x = min(80,000, 90,000) = 80,000. **D pays A ₹800.** A: 80,000 − 80,000 = 0, removed. D: 90,000 − 80,000 = 10,000.
2. Creditors B 30,000; debtors C 20,000, D 10,000. Top debtor C. x = min(30,000, 20,000) = 20,000. **C pays B ₹200.** B: 30,000 − 20,000 = 10,000. C: 20,000 − 20,000 = 0, removed.
3. Creditors B 10,000; debtors D 10,000. x = min(10,000, 10,000) = 10,000. **D pays B ₹100.** Both reach 0. Done.

Result: 3 payments for 4 people (n − 1 = 4 − 1 = 3). Settling each expense pairwise instead would take 7 payments (B, C, D each pay A for E1; C and D each pay B for E2; A and D each pay C for E3).

**Why at most n − 1 payments:** each loop removes at least one person, because one of the two reaches exactly 0. Total credit always equals total debt, so when the second-to-last person is removed, the last one is removed in the same step. With k people at non-zero balance, that gives at most k − 1 loops.

**Why greedy and not optimal:** the true minimum is n minus the largest number of groups the members can be split into where each group sums to 0. Finding those groups is a subset-sum style search, which is NP-hard in general. Greedy is predictable, fast and meets the n − 1 bound, which is what the README promises.

**Counterexample where greedy is not optimal** (nets in paise): P +60,000, Q +40,000, R −40,000, S −30,000, T −30,000.

1. P 60,000 vs R 40,000: x = 40,000. P 20,000 left; R done.
2. Q 40,000 vs S 30,000 (tie with T, S has the smaller id): x = 30,000. Q 10,000 left; S done.
3. P 20,000 vs T 30,000: x = 20,000. P done; T 10,000 left.
4. Q 10,000 vs T 10,000: x = 10,000. Both done.

Greedy: 4 payments. Optimal: R pays Q 40,000 (a group summing to 40,000 − 40,000 = 0), then S and T each pay P 30,000 (60,000 − 30,000 − 30,000 = 0), so 1 + 2 = 3 payments. This case is a unit test that documents the known gap.

**Complexity:** at most n loops, each sorting at most n people: O(n² log n). With n ≤ 50 that is about 50 × 50 × 6 = 15,000 comparisons, which is negligible. Two max-heaps would make it O(n log n) but add code for no visible gain.

**Determinism:** the same balances always give the same payments, because every sort breaks ties by user id. Tests rely on this.

## Authentication and authorization

Users prove who they are with a signed JWT in an httpOnly cookie that page scripts cannot read, and every group-scoped request also proves membership of that group before any data is read.

### Registration

1. zod checks name (1–50), email (valid, lowercased, at most 254 characters), password (at least 8 characters and at most 72 UTF-8 bytes; bcrypt ignores bytes past 72, so longer or multibyte-over-limit passwords are rejected rather than silently truncated).
2. Hash with bcryptjs at cost factor 10 (2¹⁰ = 1,024 key-expansion rounds; about 100 ms on a free-tier CPU, which slows guessing without slowing users).
3. Insert the user. A duplicate email fails on the unique index with Mongo error 11000, which the error handler maps to 409 `EMAIL_TAKEN`. This handles two simultaneous sign-ups correctly, which a "check then insert" would not.
4. Sign a token, set it as the session cookie (see Session cookie and CSRF), and return `{ user }` with 201, so the user is logged in straight away.

### Login

1. Find the user by lowercased email, explicitly selecting `passwordHash`.
2. If no user exists, still run `bcrypt.compare` against a fixed dummy hash. Both paths then take about the same time, so response timing does not reveal which emails are registered.
3. On mismatch return 401 `INVALID_CREDENTIALS` with the same message for wrong email and wrong password.
4. On success set the same cookie and return `{ user }`.

### Token

- Algorithm HS256; secret `JWT_SECRET` of at least 32 bytes (UTF-8 byte length; 64 hex chars recommended), read from the environment and checked at startup (the server refuses to boot without it). `JWT_EXPIRES_IN` must match `^\d+(ms|s|m|h|d)$` and defaults to `7d`.
- Payload `{ sub: userId }` only; no email or name, so a token never carries stale profile data.
- Expiry `JWT_EXPIRES_IN`, default `7d`. No refresh tokens in this version.
- `jwt.verify` is called with `algorithms: ['HS256']` pinned, so a token claiming `alg: none` or another algorithm is rejected.

### `requireAuth` middleware

1. Read the `hisaab_token` cookie (parsed by cookie-parser); if it is missing, 401 `AUTH_REQUIRED`.
2. Verify the token; `TokenExpiredError` gives 401 `TOKEN_EXPIRED`, anything else 401 `INVALID_TOKEN`.
3. Set `req.userId = payload.sub`. The user document is not loaded on every request; `GET /auth/me` loads it when needed, and returns 401 if the account no longer exists.

### Authorization rules

| Action | Who may do it | Failure |
| --- | --- | --- |
| Read a group, its expenses, balances, settlements | Any member | 404 `GROUP_NOT_FOUND` |
| Add a member | Any member | 404 if not a member; 404 `USER_NOT_FOUND` if the email has no account; 409 `ALREADY_MEMBER`; 422 `GROUP_FULL` at 50 members |
| Create an expense or settlement | Any member; payer and participants must be members | 422 `INVALID_PARTICIPANT` |
| Edit or delete an expense | Any member of the expense's group | Unknown expense id: 404 `EXPENSE_NOT_FOUND`; non-member: 404 `GROUP_NOT_FOUND` |
| Delete a settlement | Any member of the settlement's group | Unknown settlement id: 404 `SETTLEMENT_NOT_FOUND`; non-member: 404 `GROUP_NOT_FOUND` |
| Remove a member | Any member, including self-removal when allowed | 404 `MEMBER_NOT_FOUND`; 422 `CANNOT_REMOVE_CREATOR`, `MEMBER_HAS_BALANCE`, `MEMBER_HAS_HISTORY` |

Non-members get **404, not 403**, for group routes. A 403 would confirm that a group with that id exists; 404 reveals nothing.

`loadGroupForMember` runs one query, `Group.findOne({ _id: groupId, members: req.userId })`, so the existence check and the membership check are a single indexed lookup. For routes addressed by expense id (`GET`, `PATCH` and `DELETE /expenses/:id`), the service loads the expense first (unknown id → 404 `EXPENSE_NOT_FOUND`), then runs the same membership query on `expense.group` (non-member → 404 `GROUP_NOT_FOUND`); `DELETE /settlements/:id` follows the same order with `SETTLEMENT_NOT_FOUND`. On an edit the service sets `updatedBy` to the caller. The distinct 404 codes distinguish an unknown id from a non-member group (a low-risk existence oracle; see Known limitations).

### Rate limiting and other protections

- Login and register have two limits (express-rate-limit), each returning 429 `RATE_LIMITED`: 10 failed logins per 15 minutes per email address, which does not depend on IP at all, and 100 requests per 15 minutes per client IP. **The proxy problem:** requests pass through Vercel's rewrite and then Render's proxy. With `app.set('trust proxy', 1)`, `req.ip` may be Vercel's egress address. If so, every user shares one IP bucket, so one busy minute locks everyone out, and the per-IP limit protects nothing. Never key on the leftmost `X-Forwarded-For` entry either: the client writes it and can fake it. Instead the IP key comes from `RATE_LIMIT_IP_SOURCE`, either `ip` (default) or the name of a header that a proxy sets and the client cannot override. When that header is comma-separated, pure `pickHeaderEntry(headerValue, RATE_LIMIT_IP_HOPS)` splits it on commas, trims each entry, drops empty entries and returns the `RATE_LIMIT_IP_HOPS`-th entry from the right (`1` by default = the rightmost entry; `2` = second-from-right, and so on), so the client-written leftmost entry is never used. If the header is missing, empty or has fewer entries than `RATE_LIMIT_IP_HOPS`, the key falls back to `req.ip` (`unknown` when absent). Set `RATE_LIMIT_IP_HOPS` to match the number of trusted proxy hops in front of the API. After deploy, log `req.ip` and the forwarding headers once and choose the settings from what they show. The per-email limit keeps password guessing covered whichever way that goes.
- The limiter uses express-rate-limit's default in-memory store, which is per process: counters reset when Render restarts or wakes from sleep and are not shared across instances. The per-email limit also lets an attacker lock an email for 15 minutes after 10 failed attempts.
- JSON body limit 10 kb, which is far above any valid request and blocks oversized payloads.
- helmet for security headers. No CORS middleware: the browser reaches the API only through the same-origin rewrite, so a cross-origin page gets no CORS headers and the browser blocks its calls.
- Mongoose `sanitizeFilter` is on, and every input passes zod first, so objects such as `{ "$gt": "" }` can never reach a query as an operator.

### Session cookie and CSRF

The token is kept in an httpOnly cookie named `hisaab_token`, so JavaScript on the page can never read it, even if a script were injected.

**Cookie attributes:** `HttpOnly`; `Secure` in production; `SameSite=Lax`; `Path=/api`; `maxAge` computed from the signed token's own `exp` claim (`exp × 1000 − Date.now()`), so the cookie and the JWT always expire together, whatever `JWT_EXPIRES_IN` is set to.

**Why it works across Vercel and Render:** the browser only ever talks to the Vercel origin. `client/vercel.json` rewrites `/api/*` to the Render URL, so the cookie is first-party and needs neither `SameSite=None` nor CORS. Locally, Vite's `server.proxy` does the same for `/api` → `http://localhost:5000`.

**CSRF protection, two layers:**

1. `SameSite=Lax` stops the browser from sending the cookie on cross-site POST, PATCH and DELETE requests.
2. `requireCsrfHeader` rejects any POST, PATCH or DELETE without `X-Requested-With: hisaab` (403 `CSRF_HEADER_MISSING`). A cross-site HTML form cannot set custom headers, and a cross-site `fetch` with one needs a CORS preflight, which the API never approves.

GET requests change nothing, so they need no header. Login and register are POSTs, so they carry it too.

**Logout** calls `POST /api/auth/logout`, which clears the cookie with the same attributes and always returns 204, whether or not a valid session is present; it needs the CSRF header like every other POST/PATCH/DELETE but no authentication. The client then resets its auth state. A JWT cannot be revoked before it expires, so a copied cookie stays valid for up to 7 days; server-side revocation is future work.

## API specification

The API is JSON over HTTPS under `/api`, with 21 endpoints (the CSV export returns `text/csv`); every `/api` response sets `Cache-Control: no-store`; successful responses return the resource itself and every failure returns `{ "error": { "code", "message", "details"? } }`.

### Conventions

- Ids are 24-character hex ObjectIds, returned as `id` (not `_id`).
- Money fields end in `Paise` and are integers. Dates are ISO 8601 strings in UTC.
- Paginated lists (expenses, settlements) return `{ items, page, limit, total }`; `page` defaults to 1 (max 1,000,000) and `limit` to 20 (max 50). `GET /groups` is the one exception and returns a plain array, because a user belongs to few groups.
- Passwords are 8+ characters and at most 72 UTF-8 bytes; emails are at most 254 characters.
- Embedded users come in two shapes, on purpose: `{ id, name, email }` for group members and auth responses, where the email identifies people; `{ id, name }` everywhere else (payer, creator, editor, splits, balances, transfers, settlements) to keep lists small.
- Status codes: 200 OK, 201 Created, 204 No Content (delete), 400 malformed or schema-invalid input, 401 not authenticated, 403 authenticated but not allowed, 404 not found or not a member, 409 conflict, 413 payload too large, 415 unsupported media type, 422 valid shape but breaks a business rule, 429 rate limited, 500 unexpected.

### Endpoints

| Method | Path | Auth | Body / query | Success |
| --- | --- | --- | --- | --- |
| GET | `/api/health` | No |  | 200 `{ status: "ok", db: "up" }` |
| POST | `/api/auth/register` | No | `name, email, password` | 201 `{ user }` + session cookie |
| POST | `/api/auth/login` | No | `email, password` | 200 `{ user }` + session cookie |
| POST | `/api/auth/logout` | No |  | 204, clears session cookie (idempotent; CSRF header still required) |
| GET | `/api/auth/me` | Yes |  | 200 `{ user }` |
| GET | `/api/groups` | Yes |  | 200 `[{ id, name, memberCount, myNetPaise, updatedAt }]` |
| POST | `/api/groups` | Yes | `name` | 201 group |
| GET | `/api/groups/:groupId` | Member |  | 200 group with populated `members` |
| POST | `/api/groups/:groupId/members` | Member | `email` | 201 group |
| DELETE | `/api/groups/:groupId/members/:userId` | Member |  | 200 updated group (F12; see Stretch features) |
| GET | `/api/groups/:groupId/expenses` | Member | `?page&limit` | 200 list of expenses |
| POST | `/api/groups/:groupId/expenses` | Member | expense input | 201 expense |
| GET | `/api/groups/:groupId/expenses/totals` | Member |  | 200 `{ totalPaise, count, categories: [{ category, totalPaise, count }] }` (F11; see Stretch features) |
| GET | `/api/groups/:groupId/expenses/export` | Member |  | 200 `text/csv` attachment (F13; see Stretch features) |
| GET | `/api/expenses/:expenseId` | Member |  | 200 expense |
| PATCH | `/api/expenses/:expenseId` | Member | full expense input | 200 expense |
| DELETE | `/api/expenses/:expenseId` | Member |  | 204 |
| GET | `/api/groups/:groupId/balances` | Member |  | 200 balances + transfers |
| GET, POST | `/api/groups/:groupId/settlements` | Member | `from, to, amountPaise, note?` | 200 list / 201 settlement |
| DELETE | `/api/settlements/:settlementId` | Member |  | 204 |

The member-removal, expense-totals and CSV-export rows are the stretch endpoints F11–F13, specified in the Stretch features section.

`POST /api/auth/logout` (no body, no authentication required; idempotent) clears the session cookie and returns 204 even when the cookie is missing or expired. Every POST, PATCH and DELETE, including logout, must send `X-Requested-With: hisaab`, or it gets 403 `CSRF_HEADER_MISSING`.

**Settlement rules.** A settlement may be larger than what `from` currently owes: the server accepts any positive amount, because someone may really pay extra, and the balances simply flip sign. The client warns before saving an overpayment (see RecordPaymentDialog). Any member can delete a settlement that was recorded by mistake, which restores the balances.

`PATCH /expenses/:id` takes the full expense input and recomputes the splits, rather than accepting partial changes, because changing the amount alone would break the sum invariant.

`GET /groups` computes `myNetPaise` for each group with the same aggregation as balances, run once with `$match: { group: { $in: myGroupIds } }` and grouped by group and user, so the list costs two queries in total, not two per group.

### Expense input

```json
{
  "description": "Hotel",
  "amountPaise": 99999,
  "paidBy": "665f1c2e8b3e4a0012ab34cd",
  "date": "2026-12-14T18:30:00.000Z",
  "splitType": "percentage",
  "participants": [
    { "user": "665f1c2e8b3e4a0012ab34cd", "value": 3333 },
    { "user": "665f1c2e8b3e4a0012ab34ce", "value": 3333 },
    { "user": "665f1c2e8b3e4a0012ab34cf", "value": 3334 }
  ]
}
```

`date` is optional: it is an ISO 8601 datetime with offset, must be a real calendar date (e.g. 2026-02-30 is rejected) and at most one day in the future. On create it defaults to now; on `PATCH`, omitting `date` keeps the existing date.

`value` means: omitted for `equal`, paise for `exact` (integer 1 to 1,000,000,000), basis points for `percentage`. The zod schema is a discriminated union on `splitType`, so each variant has its own rules:

- `equal`: 1–50 participants, no `value`.
- `exact`: each `value` an integer from 1 to 1,000,000,000; the sum check happens in the service (422).
- `percentage`: each `value` an integer from 1 to 10,000; the values must sum to exactly 10,000 (zod `refine`, 400).
- All: `participants[].user` unique (zod `refine`), `amountPaise` integer 1 to 1,000,000,000, `description` 1–120 chars after trim.

### Expense response

```json
{
  "id": "6660a1b2c3d4e5f601234567",
  "group": "665f00aa11bb22cc33dd44ee",
  "description": "Hotel",
  "category": null,
  "amountPaise": 99999,
  "paidBy": { "id": "665f1c2e8b3e4a0012ab34cd", "name": "Aarav" },
  "splitType": "percentage",
  "splits": [
    { "user": { "id": "665f1c2e8b3e4a0012ab34cd", "name": "Aarav" }, "amountPaise": 33330, "input": 3333 },
    { "user": { "id": "665f1c2e8b3e4a0012ab34ce", "name": "Bhavya" }, "amountPaise": 33330, "input": 3333 },
    { "user": { "id": "665f1c2e8b3e4a0012ab34cf", "name": "Chetan" }, "amountPaise": 33339, "input": 3334 }
  ],
  "date": "2026-12-14T18:30:00.000Z",
  "createdBy": { "id": "665f1c2e8b3e4a0012ab34cd", "name": "Aarav" },
  "updatedBy": null,
  "createdAt": "2026-12-15T10:02:11.000Z",
  "updatedAt": "2026-12-15T10:02:11.000Z"
}
```

`updatedBy` is `null` when the expense is created and is set to `{ id, name }` of the caller on every successful `PATCH`. The client shows "edited by \<name>" whenever it is not `null`, including when the creator edited their own expense.

### Balances response

```json
{
  "members": [
    { "user": { "id": "…A", "name": "Aarav" }, "netPaise": 80000 },
    { "user": { "id": "…B", "name": "Bhavya" }, "netPaise": 30000 },
    { "user": { "id": "…C", "name": "Chetan" }, "netPaise": -20000 },
    { "user": { "id": "…D", "name": "Diya" }, "netPaise": -90000 }
  ],
  "transfers": [
    { "from": { "id": "…D", "name": "Diya" }, "to": { "id": "…A", "name": "Aarav" }, "amountPaise": 80000 },
    { "from": { "id": "…C", "name": "Chetan" }, "to": { "id": "…B", "name": "Bhavya" }, "amountPaise": 20000 },
    { "from": { "id": "…D", "name": "Diya" }, "to": { "id": "…B", "name": "Bhavya" }, "amountPaise": 10000 }
  ],
  "settled": false
}
```

These are the Goa trip numbers from A4 and A5, and they double as the expected output of the balances integration test.

### Error response example

```json
{
  "error": {
    "code": "SPLIT_SUM_MISMATCH",
    "message": "Split amounts add up to ₹1,450.00 but the expense is ₹1,500.00 (₹50.00 short).",
    "details": { "expectedPaise": 150000, "actualPaise": 145000 }
  }
}
```

## Stretch features (F11–F13) — implemented

Built after the must-haves were deployed; the core contract above is unchanged and the API now has 21 endpoints.

- **F11 — Expense categories and totals.** `Expense.category` is an optional string enum `EXPENSE_CATEGORIES = ['food', 'transport', 'stay', 'activities', 'shopping', 'other']` (unset in Mongo when null/omitted). `baseExpenseShape.category = z.enum(EXPENSE_CATEGORIES).nullable().optional()`; create and full-replacement `PATCH` set `category = body.category ?? undefined`, so omitting or clearing it clears the category; serialized expenses always include `category` (enum value or `null`). `GET /api/groups/:groupId/expenses/totals` (Member) aggregates by category with an ObjectId `$match` and returns `200 { totalPaise, count, categories: [{ category, totalPaise, count }] }` — non-empty buckets only, sorted by `totalPaise` desc, `category === null` ("Uncategorised") last, then `category` asc; an empty group returns `{ totalPaise: 0, count: 0, categories: [] }`. Errors: 400/401/404 `GROUP_NOT_FOUND`. Seed data sets Dinner and Snacks to `food` and Cab to `transport` (Goa balances unchanged).
- **F12 — Remove a member whose net balance is zero and who has no expense or settlement history.** `DELETE /api/groups/:groupId/members/:userId` (Member; requires `X-Requested-With: hisaab` else 403 `CSRF_HEADER_MISSING`; 400 for bad ids; 404 `GROUP_NOT_FOUND` for non-members). Any member may call it, including self-removal when allowed. Service checks in order: target not in `group.members` → 404 `MEMBER_NOT_FOUND`; target is `group.createdBy` → 422 `CANNOT_REMOVE_CREATOR`; the member's net (from a shared unpopulated `computeGroupNets` using the same `$facet` aggregations and `computeNet` as balances) is not 0 → 422 `MEMBER_HAS_BALANCE` with `details: { netPaise }`; any expense in the group where the member is `paidBy` or appears in `splits.user`, or any settlement where the member is `from` or `to` → 422 `MEMBER_HAS_HISTORY` with `details: { expenseCount, settlementCount }` (counts from `Expense.countDocuments` and `Settlement.countDocuments`). On success it pulls the member, saves the group and returns `200` with the populated group. **Why no history:** balances are derived from expenses and settlements but list only current members, so removing a member who still appeared in history would make group nets stop summing to zero; blocking removal keeps every historical reference pointing at a current member and avoids any `INVALID_PARTICIPANT` edit caveat after removal.
- **F13 — CSV export.** `GET /api/groups/:groupId/expenses/export` (Member; 400/401/404 `GROUP_NOT_FOUND`) returns every expense in the group, unpaginated, sorted `date` desc then `_id` desc (an empty group returns the header row only), as `200` with `Content-Type: text/csv; charset=utf-8` and `Content-Disposition: attachment; filename="<slug>-expenses.csv"` (`<slug>` = lowercased ASCII `[a-z0-9]+` runs joined by `-`, fallback `group`). Exactly 11 columns: `id,date,description,category,amountPaise,amountRupees,paidBy,splitType,splits,createdBy,updatedBy` (`date` ISO UTC; `category` and `updatedBy` empty when null; `amountRupees` is integer rupees with two paise digits, never floats; `splits` is `"<Name>:<rupees>"` joined by `"; "`). Fields containing `,`, `"`, CR or LF are quoted with `"` doubled (RFC 4180) and lines end with `\r\n`. Text fields (description, paidBy, splits, createdBy, updatedBy) starting with `=`, `+`, `-`, `@`, tab (`\t`) or CR (`\r`) are prefixed with `'` before quoting to neutralise spreadsheet formulas.

Client side: `api/expenses.js` exports `EXPENSE_CATEGORIES`, `CATEGORY_LABELS`, `getExpenseTotals` and `exportExpensesCsv` (plain GET string so JSON error normalization and the 401 redirect still work, with the Blob download built client-side); `useExpenseTotals` caches under `['expenseTotals', groupId]`, and `useRemoveMember` invalidates `['group', groupId]`, `['balances', groupId]` and `['groups']`.

## Validation and error handling

Input is checked in four layers (form, zod schema, service rule, Mongoose schema), and every error anywhere in the API ends in one middleware that returns the standard error shape.

### Validation layers

| Layer | Checks | On failure |
| --- | --- | --- |
| Client form | Required fields, rupee and percentage format, split adds up (live counter) | Field message; submit disabled |
| zod schema (`validate` middleware) | Types, lengths, ranges, ObjectId format, enum values, unique participants, percentages sum to 10,000 | 400 `VALIDATION_ERROR` with `details: [{ path, message }]` |
| Service rule | Membership of payer and participants, exact split sum, add-member conflicts, member removal rules (creator, zero net, no history) | 422, 403, 404 or 409 with a specific code |
| Mongoose schema | Last line of defence for the same constraints | 400 `VALIDATION_ERROR` |

The client checks are for speed and comfort only; the server never trusts them.

### `validate(schema)` middleware

1. Build one object `{ body, params, query }` from the request.
2. Run `schema.safeParse` on it.
3. On failure, map each zod issue to `{ path: issue.path.join('.'), message: issue.message }` and throw `ApiError(400, 'VALIDATION_ERROR', 'Some fields are invalid', details)`.
4. On success, store the parsed result on `req.valid` (trimmed strings, lowercased email, numbers coerced from query strings) so controllers never read raw input.

### `ApiError`

```js
export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}
```

Services throw `ApiError` for every expected failure. Anything else that reaches the handler is treated as a bug.

### Error handler mapping

| Error | Status | Code |
| --- | --- | --- |
| `ApiError` | its own | its own |
| Body parser `entity.parse.failed` (bad JSON) | 400 | `MALFORMED_JSON` |
| Body parser `entity.too.large` | 413 | `PAYLOAD_TOO_LARGE` |
| Unsupported charset or encoding (`charset.unsupported`, `encoding.unsupported`, status 415) | 415 | `UNSUPPORTED_MEDIA_TYPE` |
| Mongoose `ValidationError` | 400 | `VALIDATION_ERROR` |
| Mongoose `CastError` (bad id that slipped past zod) | 400 | `INVALID_ID` |
| Mongo duplicate key 11000 on `email` | 409 | `EMAIL_TAKEN` |
| `TokenExpiredError` / `JsonWebTokenError` | 401 | `TOKEN_EXPIRED` / `INVALID_TOKEN` |
| No route matched (`notFound` middleware) | 404 | `ROUTE_NOT_FOUND` |
| Anything else | 500 | `INTERNAL_ERROR`, message "Something went wrong" |

Service-thrown `ApiError` codes include 404 `EXPENSE_NOT_FOUND` and `SETTLEMENT_NOT_FOUND` for unknown ids, while `GROUP_NOT_FOUND` is returned to non-members (id lookup precedes membership). For 500s the handler logs the full error with method, path and a request id, but sends only the generic message. It reuses the `X-Request-Id` header for that log line only when it matches `[A-Za-z0-9_-]{1,64}`; otherwise it generates a UUID. Outside production (`development` and `test`) it also includes `stack` in the response to speed up debugging.

### Process-level handling

- `server.js` connects to Mongo before calling `listen`; if the connection fails it logs and exits with code 1, so Render restarts it instead of serving errors.
- `unhandledRejection` and `uncaughtException` are logged and the process exits (state may be corrupt; let the platform restart it).
- `SIGTERM` (sent by Render on redeploy): stop accepting connections, wait for in-flight requests, close the Mongo connection, exit 0.
- `GET /api/health` returns 503 when `mongoose.connection.readyState !== 1`, so the health check reflects the database too.

### Frontend error handling

- An Axios response interceptor converts every failure into `{ status, code, message, details }`. Network failures become `code: 'NETWORK_ERROR'` with "Can't reach the server. Check your connection and try again."
- Forms map `details[].path` back to fields and show the message under the field; other errors show in a banner above the submit button.
- Queries show an inline error card with a Retry button (TanStack Query `refetch`) only when there is no cached data; a failed background refetch keeps the cached screen visible. Queries retry only transient failures (network errors, 429 and 5xx) up to 2 times, never other 4xx (`lib/queryRetry.js`).
- A 401 from any route except `/auth/login`, `/auth/register`, `/auth/me` and `/auth/logout` resets the auth state and sends the user to `/login` with a "Session expired" notice. Login, register and logout show no session-expired notice, and a 401 from `/auth/me` at startup just means the user is logged out.
- A top-level React error boundary catches render crashes and shows a "Reload" screen instead of a blank page.
- Because the free Render service sleeps when idle, the first request can take a long time; the login page shows "Waking up the server…" if a request takes over 3 seconds, so slowness is not mistaken for failure.

## Frontend design

The client is a Vite React SPA with six routes. Auth state lives in one React context and all server data is fetched and cached through TanStack Query hooks, so components never call Axios directly.

### Routes

| Path | Page | Access |
| --- | --- | --- |
| `/login`, `/register` | Login, Register | Logged out only (redirect to `/` if logged in) |
| `/` | Groups: my groups, my net in each, Create group | Protected |
| `/groups/:groupId` | GroupDetail with tabs Expenses, Balances, Members (tab in `?tab=` so refresh keeps it) | Protected |
| `/groups/:groupId/expenses/new` | ExpenseFormPage in create mode | Protected |
| `/groups/:groupId/expenses/:expenseId/edit` | ExpenseFormPage in edit mode (any member) | Protected |
| `*` | NotFound | Any |

`ProtectedRoute` waits for the `/auth/me` check on first load (showing a spinner), then renders the page or redirects to `/login?next=<path>`, so the user returns to where they were after logging in. `next` is validated by `safeNext` (in-app same-origin path only; protocol-relative URLs, backslashes, control characters, absolute URLs and non-strings fall back to `/`).

### Components

- **AppLayout:** header with app name, user name, Log out; main content area.
- **GroupCard:** name, member count, "you are owed ₹X" (green) or "you owe ₹X" (red) or "settled up".
- **CreateGroupDialog:** one name field.
- **ExpenseList / ExpenseRow:** description, category badge when set, metadata line `date · You paid ₹X` (or `<Name> paid ₹X`) `· Your share ₹Y` (or `Not in split`), a per-expense net-effect line (`You are owed ₹X for this` / `You owe ₹X for this` / `No balance change`), total, Edit and Delete for every member; "edited by \<name>" shown whenever updatedBy is not null; Load more for pagination.
- **CategoryTotals:** "Spending by category" card above the expense list, with buckets sorted by total (an "Uncategorised" bucket for `null`), hidden when the group has no expenses.
- **Export CSV control:** on the Expenses tab beside Add expense; downloads the CSV response as a Blob using the filename from `Content-Disposition` (fallback `expenses.csv`) and shows a toast on failure.
- **ExpenseForm:** description, category select, MoneyInput for amount, payer select, date, participant checkboxes, split type selector, SplitEditor; Cancel is disabled while a submit is pending.
- **SplitEditor:** switches by split type:
  - equal: read-only list of computed shares;
  - exact: a MoneyInput per participant, plus "₹X left to assign" or "₹X over";
  - percentage: a percent input per participant, plus "X% left", and the computed rupee share beside each.
- **MoneyInput:** text input with `inputMode="decimal"`, parses with `parseRupees`, shows the field error.
- **BalanceList:** each member's net, sorted owed-most first.
- **SettleUpList:** each suggested transfer "Diya pays Aarav ₹800.00" with Record payment; "Everyone is settled up" when empty. Below it, **SettlementList** shows recorded payments newest first with an id tie-break (who paid whom, amount, local date, note), each with a Delete button that asks for confirmation; "Showing X of Y" with Load more past 50 payments, and a failed later page keeps the loaded rows with Retry.
- **RecordPaymentDialog:** from, to, amount prefilled from the suggestion, editable, optional note; scrollable on short screens. If the amount is more than the payer currently owes, it warns before saving and asks to confirm. When the payer owes money and the payment flips their balance, the warning reads "₹100.00 more than Diya owes; Diya's balance will flip to owed."; if the payer owes nothing or is already owed, it describes the resulting balance instead (e.g. "Diya is already owed ₹X; this payment increases what Diya is owed to ₹Y.").
- **MemberList / AddMemberForm:** names and emails; add by email (also invalidates balances). `MemberList` shows a Creator badge, disables Remove with a balance/loading/error hint unless the member is a non-creator with net 0, asks for confirmation ("They will lose access to the group."), and self-removal navigates to `/`.
- **Shared:** Spinner, EmptyState, ErrorCard (with Retry), ConfirmDialog, Toast. `useFocusTrap` keeps Tab/Shift+Tab inside `ConfirmDialog`, `RecordPaymentDialog` and `CreateGroupDialog`, restores focus to the trigger on close, and falls back to `main` if the trigger unmounted; dialogs are scrollable and wire `aria-describedby` to warnings/errors.

### State management

- **AuthContext:** `{ user, status, login, register, logout, sessionExpired, clearSessionExpired }`. JavaScript never holds the token; on start it calls `/auth/me`, and the cookie decides whether that returns the user or 401. A 401 on a protected route clears the query cache, resets auth and sets `sessionExpired` for the login notice.
- **Server state (TanStack Query):** query keys `['groups']`, `['group', groupId]`, `['expenses', groupId, page]`, `['expense', expenseId]`, `['expenseTotals', groupId]`, `['balances', groupId]`, and per-page `['settlements', groupId, page]` (loaded via `useExpensePages`/`useSettlementPages` for Load more).
- **Invalidation after mutations:**

| Mutation | Invalidates |
| --- | --- |
| Create group | `['groups']` |
| Add member | `['group', id]`, `['balances', id]`, `['groups']` |
| Remove member | `['group', id]`, `['balances', id]`, `['groups']` |
| Create expense | `['expenses', id]`, `['expenseTotals', id]`, `['balances', id]`, `['groups']` |
| Edit expense | `['expenses', id]`, `['expense', expenseId]`, `['expenseTotals', id]`, `['balances', id]`, `['groups']` |
| Delete expense | `['expenses', id]`, `['expenseTotals', id]`, `['balances', id]`, `['groups']` |
| Record or delete settlement | `['settlements', id]`, `['balances', id]`, `['groups']` |

- **Form state:** local `useState` in ExpenseForm; amounts kept as the typed strings and converted to paise only on submit, so the user's text is never reformatted while typing.

### API client

- `api/client.js` creates one Axios instance with `baseURL: '/api'` (same origin: Vite proxy locally, Vercel rewrite in production) and a 15-second timeout (long enough for a cold start).
- Request interceptor adds `X-Requested-With: hisaab` to every request; the browser sends the cookie on its own.
- Response interceptor normalises errors (see Validation and error handling) and handles 401.
- One module per resource (`auth.js`, `groups.js`, `expenses.js`, `balances.js`, `settlements.js`) exports plain functions; hooks in `hooks/` wrap them in `useQuery` and `useMutation`.

### Live split preview

`client/src/lib/money.js` holds `parseRupees`, `parsePercent`, `formatPaise` and a copy of `allocate`, so the form shows the exact shares the server will compute. The server recomputes everything and is the source of truth; the copy is only a preview. Keeping two copies is a known limitation (a shared package would remove it), and both copies run against the same test cases.

### UX states, per screen

- **Loading:** skeleton rows in lists; spinner in buttons while a mutation is pending, and the button is disabled to stop double submits.
- **Empty:** Groups "No groups yet. Create one for your next trip."; Expenses "No expenses yet. Add the first one."; Balances "Everyone is settled up."
- **Error:** ErrorCard with the server message and Retry; when cached data exists, a failed background refetch keeps showing the cached content instead of an error card.
- **Success:** toast "Expense added", "Payment recorded", and so on.
- **Destructive:** delete asks "Delete 'Dinner' (₹1,200.00)? Balances will update."
- **Accessibility:** every input has a visible label, errors are linked with `aria-describedby`, colour is never the only signal (owed and owing also say "owes" or "is owed"), dialogs trap and restore focus (see `useFocusTrap`), and everything works by keyboard.
- **Layout:** mobile-first single column, two columns (list and balances) from 1024 px.

## Testing strategy

This section started as the design-time plan; it now reflects the tests in the repository. Current counts: **server 174 tests in 10 suites** (5 unit, 5 integration) and **client 144 tests in 22 files**, all passing (see the README for the latest coverage run). The test pyramid puts most cases on the pure domain functions, a full set of API tests against an in-memory MongoDB, component/lib/hook tests in the client toolchain, and one manual end-to-end script run on the deployed app. CI runs everything except the manual script on every push.

### Unit tests (Jest, `server/tests/unit`)

**`parseRupees` and `parsePercent`**

- "19.9" → 1,990; "0.29" → 29; "1,200" → 120,000; "0" rejected; "-5" rejected; "12.345" rejected; "abc" rejected; "9999999.99" → 999,999,999.
- "33.33" → 3,333 bp; "100" → 10,000; "100.01" rejected.

**`allocate`**

- Equal ₹100 among 3 → \[3,334, 3,333, 3,333\] (A2 example).
- Percentage ₹999.99 at 3,333 / 3,333 / 3,334 → \[33,330, 33,330, 33,339\] (A2 example).
- Same input in a different participant order gives the same share per user (determinism).
- Single participant with a zero or positive total; two leftover paise assigned by remainder regardless of input order; duplicate-weight remainder ties broken by ascending user id; arbitrary integer weights such as 2 : 1 : 1.
- 1 paisa among 3 people → one person 1, two people 0.
- Maximum: 1,000,000,000 at 10,000 bp for one person → exactly 1,000,000,000 (no overflow).
- **Property test:** 1,000 random cases (total 1 to 10⁹, 1–50 people, random weights) assert (a) shares sum to the total, (b) every share differs from its exact real-number share by less than 1 paisa, (c) every share ≥ 0. A fixed random seed keeps CI repeatable.

**`computeNet`**

- Goa trip → A +80,000, B +30,000, C −20,000, D −90,000 (A4 example).
- Member with no activity appears with 0.
- Settlement D → A of 80,000 moves D to −10,000 and A to 0.
- Property: for random histories, nets always sum to 0.

**`simplifyDebts`**

- Goa trip → exactly the three transfers in A5, in that order.
- Counterexample (P, Q, R, S, T) → 4 transfers, with a comment that the optimum is 3.
- All zero → empty list; two people → one transfer.
- Equal multi-debtor amounts, equal creditors with equal debtors, and one creditor with three equal debtors settle deterministically by user id; zero-net members are ignored.
- Property: applying the transfers to the nets leaves everyone at 0, and the count is at most (non-zero members − 1).

**`pickHeaderEntry` (rate-limit IP header parsing)**

- `hops = 1` returns the rightmost entry; `hops = 2` returns the second-from-right; a spoofed leftmost entry is ignored.
- Missing, empty or fewer entries than `hops` → `null`; whitespace is trimmed and empty entries dropped; single-value header works.
- Invalid hop counts (non-integers or below 1) return `null`.

### Integration tests (Jest + Supertest + mongodb-memory-server)

Setup: `beforeAll` starts an in-memory MongoDB and connects Mongoose; `afterEach` clears all collections; `afterAll` disconnects and stops it. Factories create users and groups and return a logged-in `supertest.agent`, which keeps the cookie and sends the CSRF header, so each test reads as setup, action, assertion.

| Area | Cases |
| --- | --- |
| Auth | register 201 sets an `HttpOnly; SameSite=Lax` cookie and puts no token in the body; duplicate email 409; weak password 400; passwords rejected over 72 UTF-8 bytes (73 ASCII chars and 37 multibyte `é` = 74 bytes) and accepted at exactly 72 bytes; email over 254 characters 400; login wrong password 401 with the same message as unknown email; `/me` without the cookie 401; expired token 401 `TOKEN_EXPIRED`; `alg: none` token 401; signed token with a non-ObjectId `sub` 401 `INVALID_TOKEN`; POST without `X-Requested-With` 403 `CSRF_HEADER_MISSING`; logout returns 204 and clears the cookie with a valid session, without a session and with an expired token; logout without `X-Requested-With` 403 `CSRF_HEADER_MISSING`; environment validation (missing secrets fail, test defaults, `RATE_LIMIT_IP_HOPS` coerces and rejects < 1, `JWT_EXPIRES_IN` duration format, `JWT_SECRET` UTF-8 byte length); `Cache-Control: no-store` on API responses; malformed JSON 400 `MALFORMED_JSON`; body over 10 kb 413 `PAYLOAD_TOO_LARGE`; unsupported JSON charset 415 `UNSUPPORTED_MEDIA_TYPE`; unknown route 404 `ROUTE_NOT_FOUND`; 11th failed login for one email 429 `RATE_LIMITED` |
| Groups | create 201 with creator as member; list shows only my groups with `myNetPaise`; non-member GET 404; invalid id 400; add member by email 201; unknown email 404; existing member 409; invalid email and email over 254 characters 400; a 51st member 422 `GROUP_FULL`; two concurrent adds at the 50-member limit serialise to one 201 and one 422 with 50 unique members; member removal: pristine member removed 200 (removed member 404, nets sum to 0, re-add 201), self-removal 200, `MEMBER_NOT_FOUND` 404, `CANNOT_REMOVE_CREATOR` 422 (before the balance check), `MEMBER_HAS_BALANCE` 422 with `netPaise` (both signs), `MEMBER_HAS_HISTORY` 422 with `{ expenseCount, settlementCount }` for the settled-up expense+settlements repro and settlement-only history |
| Expenses | equal create 201 and splits sum to total; exact mismatch 422 with details; exact participant values above ₹1 crore 400; percentages not summing to 10,000 400; participant not in group 422; duplicate participant 400; strict calendar dates (2026-02-30 and 2026-02-29 rejected; 2024-02-29 and 2026-02-28 accepted); another member's PATCH 200 with updatedBy set; non-member PATCH 404; unknown id 404 `EXPENSE_NOT_FOUND`; PATCH recomputes splits; DELETE 204; pagination returns newest first with correct `total`; page and limit validated up to 1,000,000 and 50; F11 categories create/PATCH/clear/invalid enum and totals sorting with `null` bucket; F13 CSV headers, 11 columns, RFC 4180 escaping, slug filename, unpaginated export and formula neutralisation in descriptions and member names |
| Balances | Goa trip scenario returns the exact JSON in the API section; after deleting E3, balances update; aggregate `$match` uses ObjectId (regression test for the all-zero bug) |
| Settlements | record D → A 80,000 then balances show 2 remaining transfers; `from` = `to` 400; non-member party 422; DELETE by a member 204 and balances revert; an amount above what `from` owes is accepted and flips the sign; newest-first pagination and page/limit caps; unknown id 404 `SETTLEMENT_NOT_FOUND`, non-member 404 `GROUP_NOT_FOUND` |

### Frontend tests (Vitest 4 + React Testing Library)

- `lib/money.js` runs the same parse, format and `allocate` cases as the server (including the 1,000-case seeded property test), keeping both copies in step.
- `lib/safeNext.js` accepts in-app paths with query/hash and rejects protocol-relative, backslash/percent-encoded backslash, control-character, absolute and non-string targets; `lib/queryRetry.js` retries only status 0, 429 and 5xx up to the cap and never other 4xx.
- `api/client.js` adds the CSRF header, never triggers the unauthorized handler for auth-exempt 401 paths (including `/auth/logout`), and normalises errors; `AuthContext` clears the query cache on expiry; `ProtectedRoute` redirects to `/login?next=`.
- Components and pages: `MoneyInput` ("12.345" error linked with `aria-describedby`), `SplitEditor` (exact "₹X left" and submit only at ₹0; percentage "0.01% left" and preview at 100%), `ExpenseForm` (submits paise, blocks unbalanced exact splits, maps field errors, category hydration/replacement), `ExpenseRow` (payer wording as You paid/<Name> paid, Your share vs Not in split, per-expense net line, category badge, edited-by, Edit/Delete), `CategoryTotals` (buckets, Uncategorised, hidden when empty, cached totals on refetch error), `CreateGroupDialog`/`ConfirmDialog`/`RecordPaymentDialog` (focus trap and restore, Escape, fallback to `main` when the trigger unmounts; overpayment confirmation and wording for flip, zero-balance and creditor payers), `MemberList` (creator badge, hints, disabled states, confirm/removal, self-removal and error toast), `SettlementList` (newest first with plain id tie-break, local dates, Load more and failed-page Retry), `ExpenseFormPage` (initial error vs cached form on background refetch error, create/edit navigation, Cancel disabled during submit, no navigation after unmount), `Groups` and `GroupDetail` (cached data retained on refetch error, CSV export control, member-removal wiring, settlement pagination, self-removal navigation), Login/Register (clear edited field and form errors).
- Hooks: query keys (`['expense', expenseId]`, `['expenseTotals', groupId]`, per-page expenses and settlements), mutation invalidations (group, member add/remove, expense/totals, settlement), Load more not advancing past a failed page, and settlement page 2 past 50.

### Manual end-to-end script (run on the deployed URLs)

1. Register two users in two browsers (one normal, one private window).
2. User 1 creates "Goa trip" and adds user 2 by email; user 2 refreshes and sees it.
3. Add an equal, an exact and a percentage expense; check the shares shown match the form preview.
4. Try an exact split that does not add up; confirm the form blocks it, then send it with the browser dev tools to confirm the server's 422.
5. Open Balances; record each suggested payment; confirm "Everyone is settled up".
6. User 2 edits user 1's expense and the list shows "edited by" user 2. A third user outside the group sends a direct `PATCH` and gets 404.
7. Log out; open a group URL directly; confirm redirect to login and back after login.
8. Wait for the Render service to sleep, reload, and confirm the "Waking up the server" message, then normal use.

Screenshots for the README come from this run.

### Bug log

Keep a table in the README while building: date, symptom, root cause, fix, test that now covers it. Each fixed bug gets a test first (red), then the fix (green). The aggregate ObjectId bug in A4 is the first entry if it happens; it is the most common Mongo mistake in this design.

### Coverage and CI

- Target: 90%+ line coverage on `domain/` and `services/`, reported with `jest --coverage`; no target on React components. Current local run (2026-12-17): 93.56% overall lines, 100% in `src/domain` and 96.39% in `src/services`; server 174 tests in 10 suites and client 144 tests in 22 files, all passing.
- `.github/workflows/ci.yml`: on push and pull request, Node 20, `npm ci`, lint, server tests, client tests and `vite build`. A green badge goes at the top of the README.

## Deployment

The app runs on three free tiers: MongoDB Atlas (database), Render (API) and Vercel (frontend). Deploy early, as soon as `/api/health` and the login page exist, so deployment problems surface on day one instead of at the deadline.

### Environment variables

| Variable | Where | Example | Notes |
| --- | --- | --- | --- |
| `MONGODB_URI` | Render, local `.env` | `mongodb+srv://hisaab:…@cluster0.x.mongodb.net/hisaab` | Database name in the path |
| `JWT_SECRET` | Render, local `.env` | 64 hex chars | Required; at least 32 bytes (UTF-8 byte length; 64 hex chars recommended). Generate with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `JWT_EXPIRES_IN` | Render, local `.env` (optional) | `7d` | Duration such as `7d` (a number followed by `ms`, `s`, `m`, `h` or `d`); defaults to `7d` |
| `NODE_ENV` | Render | `production` | Hides stacks, switches log format |
| `PORT` | Render sets it |  | Server reads `process.env.PORT` |
| `NODE_VERSION` | Render (optional) | `20` | Pins Node 20; Mongoose 9 needs Node ≥ 20.19 |
| `RATE_LIMIT_IP_SOURCE` | Render, local .env (optional) | `ip` | Defaults to `ip`; or the name of a header a proxy sets. Comma-separated values are parsed from the right using `RATE_LIMIT_IP_HOPS` entries; the client-written leftmost entry is never used. Choose after deploy (see Rate limiting) |
| `RATE_LIMIT_IP_HOPS` | Render, local .env (optional) | `1` | Defaults to `1`; which comma-separated entry from the right of `RATE_LIMIT_IP_SOURCE` is the client IP (match the trusted proxy hop count) |

`config/env.js` parses these with zod at startup and exits with a clear message if any is missing. Both `.env.example` files list every variable with a placeholder; real `.env` files are in `.gitignore`.

### MongoDB Atlas

1. Create a free M0 cluster in the Mumbai region (closest to users and to Render's Singapore region).
2. Create a database user with read/write on the `hisaab` database only.
3. Network access: add the outbound IP ranges listed in the Render service's **Connect → Outbound** tab for its region (Singapore) to Atlas Network Access; these ranges are shared across Render services in the same region and can change, so re-check the Outbound tab if Atlas starts refusing connections. Add your own IP address too for local development.
4. Copy the connection string into `MONGODB_URI`.
5. Indexes are created by Mongoose `autoIndex` on first start; for production this is acceptable at this size, and `syncIndexes()` runs in the seed script.

### Render (API)

1. New Web Service from the GitHub repo; leave **Root Directory** at the repository root (not `server`; the npm workspace lockfile and both workspaces live at the root); region Singapore.
2. Build Command `npm ci`; Start Command `node server/src/server.js`.
3. Health check path `/api/health`.
4. Add the environment variables above, including `NODE_ENV=production` (Render sets `PORT`) and optionally `NODE_VERSION=20` (Mongoose 9 needs Node ≥ 20.19).
5. Auto-deploy on push to `main`.
6. Free services sleep after a period without traffic, so the first request after a pause is slow. The README says so, and the client shows a "Waking up the server…" message.

### Vercel (frontend)

1. Import the repo; root directory `client`; framework preset Vite (build `npm run build`, output `dist`).
2. Put the Render URL in the `/api` rewrite of `client/vercel.json`; the client calls `/api` on its own origin, so Vercel needs no API URL variable.
3. Add `client/vercel.json` with the API rewrite first and the SPA fallback second, so `/api` calls reach Render and deep links such as `/groups/abc` load the app instead of a 404:

```json
{
  "rewrites": [
    { "source": "/api/:path*", "destination": "https://hisaab-9t2b.onrender.com/api/:path*" },
    { "source": "/(.*)", "destination": "/index.html" }
  ]
}
```

4. After the first deploy, log in on the Vercel URL and check in dev tools that the `hisaab_token` cookie is set on the Vercel domain.

### Seed data

`npm run seed` from the repo root wipes and recreates the demo data: four users (Aarav, Bhavya, Chetan, Diya, all with password `demo1234`) and the Goa trip group with E1–E3 from A4 (categories food, transport and food). Run it once against Atlas after deploy. The README lists the demo login, so a reviewer can see balances and settle-up without typing anything. The seed refuses to run when `NODE_ENV=production` unless `--force` is passed, so it cannot wipe real data by accident.

### Post-deploy smoke test

1. `GET https://hisaab-9t2b.onrender.com/api/health` returns `{ "status": "ok", "db": "up" }`.
2. Log in on the Vercel URL as `aarav@demo.in`; Goa trip shows "you are owed ₹800.00".
3. Open Balances; the three transfers from A5 appear.
4. Hard-refresh on `/groups/<id>`; the page loads (rewrite works).
5. Dev tools show the `hisaab_token` cookie with `HttpOnly`, `Secure` and `SameSite=Lax`, and the first request after Render has slept still succeeds through the rewrite. If the rewrite times out while Render wakes, note it under limitations; TanStack Query's retries cover queries.

### Deployment pitfalls to check first

- 401 on every request after login: the cookie was not stored. Check that the client calls `/api` on the Vercel origin, not Render directly.
- API calls return HTML in production: the SPA fallback is listed before the `/api` rewrite in `vercel.json`.
- 503 from health: Atlas network access or a typo in `MONGODB_URI`.
- Rate limiter blocks everyone: proxy/IP configuration is wrong (`trust proxy` / `RATE_LIMIT_IP_SOURCE` / `RATE_LIMIT_IP_HOPS`); log `req.ip` and forwarding headers once and choose the settings from what they show.

## Multi-agent build plan

Five OpenCode builder subagents and one read-only reviewer work in parallel on separate branches, each owning a fixed set of files, with this document as the shared contract. You run the lead session, merge their work, and do the five Code0 activities yourself at the points where they fit naturally.

### Ground rules for every agent

1. **This doc is the contract.** In Phase 0, export it as Markdown and save it as exactly `docs/DESIGN.md` (rename the export; every agent prompt uses that path). The API specification, data model and error codes are frozen; an agent that needs a change stops and asks you instead of changing them.
2. **File ownership.** Each agent edits only its own paths (table below). Shared files (`package.json`, root config) belong to you. Where a later agent must plug into an earlier agent's file, the earlier agent creates a stub and hands it over: backend-core's `routes/index.js` already mounts `groups.js`, `expenses.js` and `settlements.js`, each an empty `Router`; frontend-shell's `App.jsx` already registers every route against placeholder pages. The later agent fills in the stub files and never edits the file that mounts them.
3. **One branch and one git worktree per agent** (`git worktree add ../hisaab-domain -b feat/domain`), so parallel agents never write into the same checkout.
4. **Definition of done:** its tests pass, `npm run lint` is clean, no `TODO`s, and a short PR description explaining what it built and any choice the doc left open.
5. **You read every diff before merging,** and write three lines per merge in `docs/NOTES.md`: what it does, one design choice and why, one thing you checked by hand. These notes are your interview prep and the source for the README.
6. **Commit and merge to `main` often,** because Code0 indexes committed code on the default branch.

A `AGENTS.md` at the repo root holds the shared conventions (ES modules, naming, error shape, paise rule, test layout), so every agent starts with the same rules.

### Agents and ownership

| Agent | Owns | Builds | Needs first |
| --- | --- | --- | --- |
| `domain` | `server/src/domain/`, `server/tests/unit/` | A1–A5: `money`, `allocate`, `balances.computeNet`, `settle.simplifyDebts` + all unit and property tests | Nothing; starts immediately |
| `backend-core` | `server/src/{app,server}.js`, `config/`, `db/`, `middleware/`, `utils/`, `routes/index.js`, auth model, service, controller, routes, validators, auth tests, test helpers. Creates the empty stubs `routes/{groups,expenses,settlements}.js` and hands them to backend-features | Express app, env check, error handler, validate, requireAuth, rate limits, health, register/login/me | Phase 0 scaffold |
| `frontend-shell` | `client/` scaffold, `App.jsx`, `api/client.js`, `api/auth.js`, `auth/`, `lib/`, `AppLayout`, Login, Register, shared components. Creates placeholder files in `pages/` for every feature route and hands them to frontend-features | Vite + Tailwind + Router + Query setup, Axios client, AuthContext, ProtectedRoute, auth pages, `lib/money.js` | Phase 0; the auth endpoints in the API spec |
| `backend-features` | Group, Expense, Settlement models; their services, controllers, validators; the route stubs `routes/{groups,expenses,settlements}.js`; `loadGroupForMember`; integration tests; `scripts/seed.js` | All group, expense, balance and settlement endpoints | `domain`, `backend-core` merged |
| `frontend-features` | The placeholder `pages/` files (Groups, GroupDetail, ExpenseFormPage), `api/{groups,expenses,balances,settlements}.js`, all feature components, `hooks/`, component tests | Every screen in the Frontend design section | `frontend-shell` merged |
| `reviewer` (read-only) | Nothing; edit permission denied | Reviews each branch against this doc before you merge; lists findings by severity | Runs on each branch |

### Phases

*Diagram: Three agents start at once; the two feature agents wait on their foundations (Build order · 4 phases, 5 builder agents)*

```mermaid
flowchart TB
    subgraph P0["Phase 0 · you"]
        Scaffold["<b>You: scaffold</b><br/>repo, lint, CI<br/>design doc, agents<br/>Code0 setup<br/>hosting accounts"]
    end

    subgraph P1["Phase 1 · 3 agents in parallel"]
        Domain["<b>domain</b><br/>money and settle maths"]
        Core["<b>backend-core</b><br/>Express, errors, auth"]
        Shell["<b>frontend-shell</b><br/>Vite, router, auth UI"]
    end

    Deploy{{"<b>Early deploy</b><br/>health + login live"}}

    subgraph P2["Phase 2 · 2 agents in parallel"]
        BF["<b>backend-features</b><br/>groups, expenses,<br/>balances, settlements"]
        FF["<b>frontend-features</b><br/>all screens and forms"]
    end

    subgraph P3["Phase 3 · you"]
        Finish["<b>You: finish</b><br/>merge and fix bugs<br/>final Code0 pass (#5)<br/>seed, smoke test<br/>screenshots, README"]
    end

    Reviewer(["<b>reviewer</b> (read-only)<br/>checks every branch<br/>before it merges"])

    Scaffold --> Domain
    Scaffold --> Core
    Scaffold --> Shell
    Core --> Deploy
    Shell --> Deploy
    Domain --> BF
    Core --> BF
    Shell --> FF
    BF --> Finish
    FF --> Finish
    Deploy -. "redeploys on every merge" .-> Finish
    Reviewer -. "reviews each branch" .-> P1
    Reviewer -. "reviews each branch" .-> P2
```

backend-features needs both domain and backend-core merged; frontend-features needs only frontend-shell. The read-only reviewer runs on every branch before you merge it.

1. **Phase 0, you:** create the repo, root `package.json` with `dev`, `test` and `lint` scripts, ESLint and Prettier, `.gitignore`, both `.env.example` files, CI workflow, `docs/DESIGN.md`, `AGENTS.md`, `.opencode/agents/*.md`. Install Code0, sign in, add the repo. Create the Atlas cluster and the empty Render and Vercel projects.
2. **Phase 1, in parallel:** `domain`, `backend-core`, `frontend-shell`. Deploy as soon as health and login work.
3. **Phase 2, in parallel:** `backend-features`, `frontend-features`.
4. **Phase 3, you:** wire everything together, the Code0 passes, bug fixes with tests, seed Atlas, manual end-to-end script, screenshots, the architecture diagram embedded in the README (Mermaid source for both diagrams in `docs/diagrams.md`, no PNGs), README.

**Timebox.** Stretch items F11–F13 stay out unless every must-have passes its tests and is deployed with at least 12 hours left. Merge each agent branch as soon as it is green instead of saving merges for the end: five branches of merges and follow-up fixes can take a full day on their own.

### Example agent file

OpenCode reads project agents from Markdown files in `.opencode/agents/`; the frontmatter sets the description and mode, and the body becomes the agent's system prompt. Field names have changed between OpenCode versions, so check the [agents docs](https://opencode.ai/docs/agents) for the version you install.

```markdown
---
description: Builds and tests Hisaab's pure money and settlement functions in server/src/domain
mode: subagent
---
You own only server/src/domain/ and server/tests/unit/. Do not edit any other file.

Implement exactly the algorithms in docs/DESIGN.md, section "Core algorithms" (A1 to A5):
integers in paise only, allocate() by largest remainder with ties broken by userId,
computeNet(), and simplifyDebts() with deterministic tie-breaks.

Write the unit and property tests listed in "Testing strategy". Every worked example in
A1 to A5 must appear as a test with the same numbers.

Done means: npm test passes, npm run lint is clean, and you have written a PR description
that explains each function in two sentences.
```

### Prompting tips for agents

- Point each agent at sections of `docs/DESIGN.md` by name instead of pasting the whole doc.
- Ask for tests before implementation on domain and services; tests written from the worked examples catch an agent that "simplifies" the maths.
- Ask the `reviewer` agent specifically for: invariant violations, missing membership checks, floats near money, and error codes that differ from the API spec.

### Where Code0 is used

Frigga grades AI tool usage at 15% and asks for 3–5 documented Code0 activities: what it did, what you checked yourself, and the outcome. Code0 runs on free OpenRouter models or drives Claude Code, Codex, Copilot CLI or Cursor; it does not drive OpenCode, so these activities ran in Code0 alongside and after the OpenCode build. Activities 1, 2, 4 and 5 were run as retrospective passes on the merged checkout on 2026-12-17 (the design planned them after the earlier merges); Activity 3 was a post-fix root-cause analysis of the F12 member-removal bug (fix already merged in `d74fa9b`).

| # | When actually run | Code0 feature | Task | What you verify |
| --- | --- | --- | --- | --- |
| 1 | 2026-12-17 retrospective pass on the merged checkout (planned after the Phase 1 merge) | Chat + Code Graph / function tracing (graph unavailable; verified from source) | Trace the add-expense request from route to `allocate` and back; compare with the request lifecycle in this doc | Each hop matches; note any layer that leaks logic |
| 2 | 2026-12-17 retrospective pass on the merged checkout (planned after `domain` merges) | Test Writer specialist | Generate extra tests for `simplifyDebts` and `allocate` | Recompute 2–3 of its expected values by hand; reject wrong ones; keep the useful edge cases |
| 3 | 2026-12-16/17 post-fix (F12 member-removal fix merged in `d74fa9b`) | Bug Hunter specialist | Root-cause analysis of the F12 member-removal balance bug (the history guard blocks removing a member with expense or settlement history) | Write a failing regression test first, confirm the fix makes it pass |
| 4 | 2026-12-17 retrospective pass on the merged checkout (planned after `backend-features` merges) | Security Reviewer specialist | Review auth, token handling and membership checks | Confirm each finding against the code; fix or document why not (ask it to check the cookie flags and the CSRF header check) |
| 5 | 2026-12-17 before submission | PR Reviewer specialist | Review the merged frontend feature code | Run the full test suite and the manual script after any change; the review itself inspected tests without running them (the client suite was green at 72 tests / 13 files from the prior commit, and is 144 tests / 22 files after the follow-up fixes) |

For each one, save a screenshot to `docs/code0/` and write the prompt, result, your check and the outcome straight away; reconstructing them at the end is slower and less convincing. The README's AI section should also say plainly that OpenCode agents wrote most of the first draft of the code under your direction. Frigga says it will test whether you can explain everything, so being upfront about the workflow is safer than having it surface in the interview.

## README, limitations and future work

The README covers Frigga's nine required items first and in their order, so a reviewer can tick them off, then adds testing, limitations and an API reference.

### README outline

1. **Hisaab: split group expenses, settle in the fewest payments.** One-paragraph description, live demo link, demo login, CI badge.
2. **Features:** the must-have list from Requirements, with a 20-second GIF of add expense → balances → record payment.
3. **Tech stack:** the technology table, shortened.
4. **Architecture:** the Mermaid architecture diagram, the backend layers, the data model in one table, and a short "How the money works" section (paise, largest remainder, derived balances, greedy settle-up with the Goa trip example).
5. **Setup:** prerequisites (Node 20, a MongoDB URI or Docker), clone, `npm install` at the root, copy both `.env.example` files.
6. **Run:** `npm run dev` (API and client together), `npm run seed`, `npm test`; URLs for each.
7. **Screenshots:** login, groups, expense form in each split mode, balances with transfers, settled state, a validation error.
8. **AI development experience:** the workflow (OpenCode agents building from this design doc, you reviewing and merging, Code0 for understanding, tests, debugging and review) and what worked or did not.
9. **Code0 tasks:** the five activities, each with prompt, result, what you verified, outcome, screenshot.
10. **Testing:** what is covered, how to run it, coverage numbers, the manual script, the bug log.
11. **Known limitations and future work** (below).
12. **API reference:** the endpoint table, or a link to `docs/DESIGN.md`.

### Known limitations

- Balances are recomputed on every request. That is fast at group scale, but a group with very many expenses would need a cached balance updated in a transaction.
- Settle-up uses greedy matching: at most n − 1 payments, not always the true minimum (counterexample in A5).
- INR only; no currency conversion.
- Members must already have an account; no email invites. A non-creator member with zero net and no expense or settlement history can be removed by any member (including themselves, as a leave action in that case); otherwise removal returns 422 `MEMBER_HAS_BALANCE` or `MEMBER_HAS_HISTORY`, and the creator can never be removed. There is no dedicated leave flow beyond this.
- Any member can edit or delete any expense in the group. Only the last editor is kept; there is no full edit history and no undo for deletes.
- Sessions last 7 days with no refresh tokens, and a token cannot be revoked early: logout clears the cookie only in that browser.
- No real-time updates between users; data refreshes on navigation, focus or reload.
- The split preview logic exists in both client and server, kept in step by shared test cases.
- Free hosting: the API sleeps when idle, so the first request is slow; Atlas network access is limited to Render's regional outbound IP ranges (shared across Render services in the region and can change; re-check the Render Outbound tab if connections fail) plus the developer's own IP for local development.
- Check-then-act across collections: each individual write touches one document, but member removal reads balances and history and then saves the group in separate operations, so a concurrent expense or settlement referencing the member could land between the check and the pull. Member addition is atomic (conditional `findOneAndUpdate`); removal would need a transaction or version guard.
- Auth rate limiting uses express-rate-limit's in-memory per-process store: counters reset on restart/sleep and are not shared across instances. The per-email login limit (10 failed attempts per 15 minutes) can be abused to lock an email for 15 minutes. With the default `RATE_LIMIT_IP_SOURCE=ip` behind the Vercel rewrite, `req.ip` can be a shared proxy address (one shared 100-requests/15-minutes bucket); choose a trusted header plus `RATE_LIMIT_IP_HOPS` after checking logs.
- Existence oracle in 404 codes: unknown expense or settlement ids return `EXPENSE_NOT_FOUND` / `SETTLEMENT_NOT_FOUND`, while ids that exist in another group return `GROUP_NOT_FOUND`; a caller with a guessed id can tell whether it exists (low-risk, no data exposed).
- No quotas on authenticated writes and an unpaginated CSV export: only login and register are rate limited, and `GET /api/groups/:groupId/expenses/export` returns every expense in one response, a free-tier abuse/scale risk for very large groups.
- SHA-256 repository: `actions/checkout` needs v6+ (v6.0.3 added support), and some third-party developer integrations may not support SHA-256 repositories yet.
- Dependencies were upgraded on 2026-12-17 (Mongoose 9, React Router 7, zod 4, Vitest 4, mongodb-memory-server 12); `npm audit --omit=dev` is clean, while a moderate dev-only `glob` advisory remains via Jest with no fixed release at the time of writing.

### Future work

- Optimal settle-up for small groups: an exact search over subsets that sum to zero is practical up to about 15 members, with greedy as the fallback.
- Email invites with a signed invite link; a dedicated "leave group" flow for members with no history (self-removal already works for non-creators with zero net and no history).
- Refresh tokens and server-side session revocation.
- Transactions or version guards for cross-collection races (member removal) and a shared rate-limit store (e.g. Redis) across instances.
- Shared `@hisaab/core` package for the money functions used by both client and server.
- Monthly charts and receipt photos (expense categories and CSV export are now implemented as stretch F11 and F13).
- Live updates with WebSockets or server-sent events when another member adds an expense.
- UPI deep links for "Pay ₹800 to Aarav" on each suggested transfer.
- Upgrade Jest when the transitive dev-only `glob` advisory has a fixed release.

## Explain-it checklist

Before submitting, you should be able to answer each question below aloud in under a minute without opening the code. Frigga states that code you cannot explain counts as unsuccessful, so treat this list as part of the deliverable.

### Design questions

- [ ] Why store money in paise? (Floats cannot represent most decimals; `0.29 * 100` is 28.999…; integers add exactly.)
- [ ] Walk through splitting ₹100 three ways. Who gets the extra paisa, and why that person? (A2: 3,334 / 3,333 / 3,333; largest remainder, ties by user id for determinism.)
- [ ] Why can 33.33 / 33.33 / 33.34 not use plain rounding? (Rounding each share can make the total off by a paisa; largest remainder guarantees the sum.)
- [ ] Why compute balances on read instead of storing them? (Cannot drift; edits and deletes need no reversal; cost is two indexed aggregations.)
- [ ] Derive the Goa trip nets and the three transfers on paper (A4, A5).
- [ ] Prove the settle-up gives at most n − 1 payments, and show a case where it is not optimal (A5 counterexample).
- [ ] What does `$facet` do in the balances query, and why does `$match` need an ObjectId?
- [ ] Why embed splits but reference users?
- [ ] Why is every write atomic without transactions?

### Backend questions

- [ ] Trace a `POST /groups/:id/expenses` through every middleware and layer.
- [ ] Why does a non-member get 404 rather than 403?
- [ ] How does the unique index handle two people registering the same email at once?
- [ ] Why the dummy bcrypt compare on unknown emails?
- [ ] What does pinning `algorithms: ['HS256']` protect against?
- [ ] Why split `app.js` from `server.js`?
- [ ] What happens to an unexpected exception, from throw to response?
- [ ] What does Express 5 change about async error handling compared with Express 4?
- [ ] Why `trust proxy` on Render?

### Frontend questions

- [ ] What does TanStack Query give you over `useEffect` + `fetch`? Which queries does recording a payment invalidate, and why?
- [ ] How does the 401 interceptor and ProtectedRoute flow work after a token expires?
- [ ] Why keep amounts as strings in form state until submit?
- [ ] Why does the client have its own copy of `allocate`, and what keeps it honest?
- [ ] Why an httpOnly cookie instead of `localStorage`, and how do `SameSite=Lax` and the `X-Requested-With` check stop CSRF?

### Process questions

- [ ] How did you split work between OpenCode agents, and how did you check their output?
- [ ] Describe each Code0 activity: what it suggested, what you rejected, what you kept.
- [ ] Name a bug you found, how you found it, and the test that now guards it.
- [ ] What would you build next, and what would you change with more time?

Tick each box only after answering it aloud once without notes.
