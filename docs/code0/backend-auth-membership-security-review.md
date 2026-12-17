# Backend auth and membership security review

Reviewed the Hisaab backend authentication and group-membership implementation in the current checkout. The review covered:

- `server/src/middleware/requireAuth.js`, `requireCsrfHeader.js`, `validate.js`, `rateLimits.js` and `loadGroupForMember.js`
- `server/src/routes/*.js`
- `server/src/controllers/authController.js`, `server/src/services/authService.js` and the group-scoped controllers

## Findings

No security vulnerabilities were found in the reviewed scope. No code changes were made as part of the review.

## Controls checked

- JWT verification pins HS256. The auth cookie uses `HttpOnly`, `Secure` in production, `SameSite=Lax`, `Path=/api`, and a `maxAge` derived from the token's expiry.
- Password hashing uses bcrypt at the configured cost, and the dummy-hash guard is present to reduce timing differences for unknown accounts.
- POST, PATCH and DELETE requests require the `X-Requested-With: hisaab` CSRF header.
- Authentication rate limits cover email and IP, with `RATE_LIMIT_IP_HOPS` parsed for trusted proxy/IP handling.
- Group lookup scopes membership to the authenticated user; non-members receive 404 rather than 403.
- Zod schemas validate request input before controllers use it, and controllers/services use parsed, explicitly selected fields rather than spreading raw request bodies into persisted records.
- Group routes apply authentication and group-membership middleware before their handlers.

**Overall risk: Low** for the reviewed backend auth and membership code.

Screenshot: activity-4.png.
