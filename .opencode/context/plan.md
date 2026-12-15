# Phase 0 Implementation Plan

## Step 1: Design Contract & Diagram Cleanup
- **Files:** `docs/DESIGN.md` (renamed from `docs/Hisaab design doc.md`), `docs/diagrams.md` (kept as standalone source)
- **Actions:** Move `docs/Hisaab design doc.md` to `docs/DESIGN.md` and remove the old file. Replace caption at L76 with caption + Architecture `mermaid` block from `docs/diagrams.md` (L7–37) and caption at L967 with caption + Build-order `mermaid` block (L45–83). Update repo tree L166 (`docs/images/` → `docs/diagrams.md  # Mermaid source for architecture & build-order diagrams`), Phase 3 L974 (diagrams embedded as Mermaid from `docs/diagrams.md`, no PNGs), and README outline L1029 (Mermaid architecture diagram).
- **Acceptance:** `docs/DESIGN.md` exists, `docs/Hisaab design doc.md` is removed, two `mermaid` fenced blocks exist in `docs/DESIGN.md`, and `grep -iE "images/|\.png" docs/DESIGN.md` returns 0 matches.

## Step 2: Documentation Stubs, Agent Conventions & CI Workflow
- **Files:** `AGENTS.md`, `README.md`, `docs/NOTES.md`, `docs/code0/.gitkeep`, `docs/screenshots/.gitkeep`, `.github/workflows/ci.yml`, `.gitignore`
- **Actions:** Write `AGENTS.md` with shared rules (ESM `"type": "module"`, naming, `{ error: { code, message, details? } }` shape, integer paise rule, unit/integration test layout, strict agent file ownership + stub handoffs per `docs/DESIGN.md`). Create minimal stubs for `README.md` and `docs/NOTES.md`, plus `.gitkeep` placeholders in `docs/code0/` and `docs/screenshots/`. Create `.gitignore` (`node_modules/`, `.env`, `.env.*`, `!.env.example`, `dist/`, `coverage/`, `*.log`). Create `.github/workflows/ci.yml` (push/PR on Ubuntu, Node 20: `npm ci`, `npm run lint`, `npm --workspace=server test`, `npm --workspace=client test`, `npm --workspace=client run build`).
- **Acceptance:** All files exist; `.gitignore` ignores `.env` but tracks `.env.example`; `.github/workflows/ci.yml` runs all 5 checks from DESIGN.md L867.

## Step 3: Workspace Package Skeletons, Linting & Env Templates
- **Files:** `package.json`, `eslint.config.js`, `.prettierrc.json`, `.prettierignore`, `server/package.json`, `server/.env.example`, `client/package.json`, `client/.env.example`
- **Actions:**
  - Root `package.json`: `"private": true`, `"workspaces": ["server", "client"]`, scripts `dev` (`concurrently -n api,web "npm --workspace=server run dev" "npm --workspace=client run dev"`), `test` (`npm --workspace=server test && npm --workspace=client test`), `lint` (`eslint . && prettier --check .`), `build` (`npm --workspace=client run build`), `seed` (`npm --workspace=server run seed`). Root devDeps: `concurrently`, `cross-env`, `eslint@^9`, `@eslint/js`, `globals`, `eslint-plugin-react`, `eslint-plugin-react-hooks`, `eslint-plugin-react-refresh`, `prettier`, `eslint-config-prettier`.
  - Configs: Root `eslint.config.js` (flat config: `server/**/*.js` with Node+Jest globals; `client/**/*.{js,jsx}` with Browser+Vitest globals, React 18 settings, react-hooks/react-refresh; `eslint-config-prettier`; ignores `node_modules/`, `dist/`, `coverage/`, `.opencode/`). `.prettierrc.json` (`semi: true`, `singleQuote: true`, `endOfLine: "lf"`) and `.prettierignore` (`node_modules`, `dist`, `coverage`, `package-lock.json`, `.opencode`, `docs/DESIGN.md`).
  - `server/package.json`: `"type": "module"`, scripts `dev`, `start`, `test` (`cross-env NODE_OPTIONS=--experimental-vm-modules jest --passWithNoTests`), `lint`, `seed`; deps: `express@^5.0.0`, `mongoose@^8.0.0`, `zod`, `jsonwebtoken`, `bcryptjs`, `helmet`, `cookie-parser`, `express-rate-limit`, `morgan`, `dotenv`; devDeps: `jest`, `supertest`, `mongodb-memory-server`, `cross-env`.
  - `client/package.json`: `"type": "module"`, scripts `dev`, `build`, `preview`, `test` (`vitest run --passWithNoTests`), `lint`; deps: `react@^18.3.1`, `react-dom@^18.3.1`, `react-router-dom@^6.28.0`, `@tanstack/react-query@^5.0.0`, `axios`; devDeps: `vite`, `@vitejs/plugin-react`, `tailwindcss@^4.0.0`, `@tailwindcss/vite`, `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/jest-dom`, `@testing-library/user-event`.
  - Env files: `server/.env.example` with `MONGODB_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN=7d`, `NODE_ENV=development`, `PORT=5000`, `RATE_LIMIT_IP_SOURCE=ip`; `client/.env.example` noting same-origin `/api` proxy/rewrite requires no `VITE_` env vars.
- **Acceptance:** `server/.env.example` lists all 6 vars from DESIGN.md L875–882; all JSON manifests parse cleanly.

## Step 4: Lockfile Generation, Verification & Git Initialization
- **Files:** `package-lock.json`, `.git/`
- **Actions:** Run `npm install` at root to generate `package-lock.json`. Format new files with Prettier, verify `npm run lint` and `npm test` pass on Windows, and initialize git (`git init -b main`, initial commit) so Phase 1 worktrees can branch.
- **Acceptance:** `package-lock.json` exists; `npm run lint` and `npm test` both exit 0; `git status` is clean on `main`.

## Concrete Choices, Ambiguities & Risks
- **Tailwind strategy:** Tailwind v4 (`tailwindcss@^4` + `@tailwindcss/vite`) avoids adding `tailwind.config.js`/`postcss.config.js` files not listed in DESIGN.md's repo tree.
- **Windows + Linux ESM Jest:** `cross-env NODE_OPTIONS=--experimental-vm-modules` avoids Windows shell syntax errors while keeping CI compatible.
- **Windows CRLF vs Prettier:** `.prettierrc.json` enforces `"endOfLine": "lf"`; `.prettierignore` excludes `.opencode/` and `docs/DESIGN.md` to avoid line-ending churn.
- **Render workspaces caveat:** Root npm workspaces put `package-lock.json` at repo root; if Render uses `rootDir: server`, its build command should be `npm install` (or deploy from root with `--workspace=server`).
