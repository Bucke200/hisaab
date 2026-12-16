# Member removal and historical balances

## What was reported

A member whose current net is zero could be removed despite being referenced by
old expenses or settlements. Later edits or deletions of those records could
leave the remaining members' net balances with a non-zero sum, while the
suggested transfers were empty and `settled` was `true`. Editing an old expense
that still referenced the removed member could also fail with
`422 INVALID_PARTICIPANT`.

## Trace and root cause

The balance formula in `docs/DESIGN.md` preserves a zero sum only when every
participant in the underlying records is represented in the group nets.
`computeGroupNets` in `server/src/services/balanceService.js` aggregates expense
and settlement history, then passes the current group member IDs to
`domain/balances.computeNet`.
`computeNet` only returns entries for those IDs, so a former member's
contribution disappears from the returned balances even though their history
still affects the other members.

For the reported example, after deleting the expense the two remaining
settlements still add 10,000 paise to A and B. C's corresponding -20,000 paise
is omitted after removal, leaving a +20,000-paise sum. `domain/settle.js`
matches positive nets against negative nets; with no debtors its loop emits no
transfers. `getBalances` in `server/src/services/balanceService.js` defines
`settled` as `transfers.length === 0`, so that inconsistent result is reported
as settled. Editing the expense also checks the payer and participants against
current group membership and rejects C as an invalid participant.

The `Expense` and `Settlement` schemas store user references but do not
themselves enforce that referenced users remain group members. Membership is
validated by the write services, so removing a historically referenced member
can invalidate the assumptions used by later balance calculations.

## Minimal fix found in this checkout

The current `removeMember` in `server/src/services/groupService.js` already
checks for history after the zero-net check. It counts expenses where the user
is payer or split participant and settlements where the user is either party;
if any are found, removal returns `422 MEMBER_HAS_HISTORY`. This is the simplest invariant-preserving
guard. Its trade-off is that a member with any history cannot leave, even when
their net is zero. Deleting or rewriting historical records, or retaining
former members as participants in balance calculations, would be more
complex.

The guard was already present in the checkout (in commit `d74fa9b`), so no
service change was needed.

## Regression test and verification

Updated the existing regression in
`server/tests/integration/groups.test.js` to match the reported amounts:

- C pays 30,000 paise, split equally among A, B and C.
- A and B each settle 10,000 paise to C.
- C's pre-removal net is zero; removing C must fail with
  `422 MEMBER_HAS_HISTORY`.
- After deleting the expense, with C still in the group, the nets remain
  +10,000, +10,000 and -20,000 paise; the sum is zero and two transfers remain.

To demonstrate the regression, temporarily bypassed the existing history
guard and ran the test. It failed as expected at member removal:
`Expected: 422; Received: 200`. Restored the guard and reran the case; it
passed. The complete groups integration suite passed (22 tests), and ESLint
passed for the updated test file. The temporary guard change was restored and
is not part of the final diff.

Screenshot: activity-3.png.
