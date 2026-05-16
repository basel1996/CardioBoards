# Security Specifications

## Data Invariants
1. A metric profile cannot exist without a valid user ID.
2. A user can only access their own data.
3. Cases, evaluations, savedCases, and errorLedger belong to a specific user and cannot be accessed or modified by others.

## The "Dirty Dozen" Payloads
1. Create metric for different user
2. Update metric adding "isAdmin"
3. Create evaluation without required fields
4. Read someone else's saved cases
5. Inject massive string into case text
6. Update a saved case with an invalid subspecialty type
7. Read someone else's metrics
8. Update metrics setting casesGenerated to negative
9. Create a case cache with a missing date
10. Update someone else's error ledger
11. Update evaluation with wrong user ID
12. Delete someone else's case

## Test Runner
See \`firestore.rules.test.ts\`
