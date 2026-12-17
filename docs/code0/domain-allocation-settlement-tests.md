# Domain allocation and settlement unit tests

## Work performed

Added Jest unit coverage for `allocate(total, parts)` in
`server/tests/unit/allocate.test.js` and `simplifyDebts(nets)` in
`server/tests/unit/settle.test.js`. The tests match the ESM
`@jest/globals` style already used in both files and add cases not covered by
the existing suites.

No production code was changed.

## Allocation cases

| Case                               | Input                                                   | Expected output                        | Justification                                                                                  |
| ---------------------------------- | ------------------------------------------------------- | -------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Single participant, zero total     | `allocate(0, [{ userId: A, weight: 10000 }])`           | `[{ userId: A, amountPaise: 0 }]`      | Confirms the full total remains zero with only one participant                                 |
| Single participant, positive total | `allocate(123456, [{ userId: A, weight: 10000 }])`      | `[{ userId: A, amountPaise: 123456 }]` | Confirms one participant receives the complete paise total                                     |
| Leftover distribution              | `allocate(7, [{ D, 4 }, { B, 2 }, { A, 1 }, { C, 3 }])` | D 3, B 1, A 1, C 2 paise               | Verifies the two largest remainders receive the leftover paise regardless of participant order |
| Duplicate-weight tie-breaking      | `allocate(10, [{ C, 3 }, { B, 3 }, { A, 3 }])`          | C 3, B 3, A 4 paise                    | Identical remainders are resolved by ascending user ID                                         |

## Settlement cases

| Case                            | Input                                                | Expected output                       | Justification                                                          |
| ------------------------------- | ---------------------------------------------------- | ------------------------------------- | ---------------------------------------------------------------------- |
| Equal multi-debtor amounts      | `[{ C, -100 }, { A, 200 }, { B, -100 }]`             | `B -> A 100`, `C -> A 100`            | Equal debtor amounts are processed by ascending debtor ID              |
| Equal creditors and debtors     | `[{ D, -100 }, { B, 100 }, { C, -100 }, { A, 100 }]` | `C -> A 100`, `D -> B 100`            | Verifies deterministic pairing when both sides contain equal amounts   |
| One creditor with three debtors | `[{ C, -50 }, { A, 150 }, { B, -50 }, { D, -50 }]`   | `B -> A 50`, `C -> A 50`, `D -> A 50` | Equal negative nets settle in ID order against the single positive net |

## Results

Ran the two targeted unit suites:

```text
npm --workspace=server test -- tests/unit/allocate.test.js tests/unit/settle.test.js
```

Both suites passed: 2 test suites passed, 21 tests passed, 0 failures.
Prettier was applied to the modified test files.

Screenshot: activity-2.png.
