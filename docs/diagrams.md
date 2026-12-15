# Hisaab diagrams

## Architecture

Each request is checked for auth, input and membership before data is read.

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

A request leaves the React app through Axios, passes the middleware checks, and only then reaches a controller. Services call pure domain functions for arithmetic and Mongoose models for storage. Anything thrown along the way (dashed lines) ends in the error handler, which sends the standard error JSON.

## Build order

Three agents start at once; the two feature agents wait on their foundations. The app is deployed early and redeployed on every merge.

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

backend-features needs both domain and backend-core merged; frontend-features needs only frontend-shell. Code0 activities #1 to #4 happen during the build (after the Phase 1 merge, after domain merges, at the first real bug, after backend-features merges); only #5 is in Phase 3.
