# Frontend feature review

Reviewed the merged frontend feature implementation in the current `main` checkout. The worktree was clean at review time. The review covered feature components, pages, query hooks and API modules under `client/src/`, along with related tests and the relevant API pagination contract in `docs/DESIGN.md`. Existing tests were inspected but not run. No code changes were made as part of the review.

## Findings

1. **Major — Settlement history stops at 50 payments.** `client/src/hooks/useSettlements.js:8-12` requests only page 1 with a limit of 50. The list has no pagination control, so older payments cannot be viewed or deleted once a group has more than 50. The API contract defines paginated settlement lists (`docs/DESIGN.md:569`). Fetch further pages using the response's `total` and add a test covering more than 50 settlements.
2. **Minor — Dialog focus is not contained.** `client/src/components/RecordPaymentDialog.jsx:148-152` and `client/src/components/ConfirmDialog.jsx:33-37` declare modal dialogs but do not trap keyboard focus within them or restore focus on close. Add focus management and keyboard interaction tests.
3. **Minor — Login and registration field errors remain stale while editing.** The input change handlers do not clear their field errors (`client/src/pages/Login.jsx:169-197`, `client/src/pages/Register.jsx:165-222`). After a failed submission, a corrected value can continue to be marked invalid until the next submit. Clear the corresponding field error when its input changes.

## Other review notes

- The inspected query and mutation flows include loading/error states for their main data views and invalidate relevant expense, balance, settlement and group queries after mutations.
- The repeated error parsing is not a good fit for a shared hook: it is stateless mapping logic. A small pure utility could share common detail normalization, while ExpenseForm's field mapping should remain specialized.
- Related tests cover split preview and expense submission, payment recording and deletion, query invalidation, and CSV export. Coverage is missing for settlement pagination beyond the first 50 items, dialog focus behavior, and clearing auth field errors while editing.

**Verdict: merge after fixes.**

Screenshot: activity-5.png.

## Follow-up (2026-12-17)

All three findings were addressed in the fix commit after this review:

- **Settlement history pagination:** `useSettlementPages` loads per-page keys `['settlements', groupId, page]` (50 per page), and `SettlementList` shows "Showing X of Y" with Load more; a failed page keeps Retry and blocks Load more, with tests for page 2 past 50.
- **Dialog focus:** shared `useFocusTrap` traps Tab/Shift+Tab inside `ConfirmDialog` and `RecordPaymentDialog` and restores focus to the previously focused element on close/unmount, with keyboard tests.
- **Stale auth field errors:** `Login` and `Register` clear the edited field's error (preserving other field errors) when its input changes, with tests.
