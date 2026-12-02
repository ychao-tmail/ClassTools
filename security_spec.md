# Security Specification & Red-Team Audit Matrix

## Data Invariants
1. **Strict Ownership Isolation**: Every `/users/{userId}`, `/users/{userId}/classrooms/{classroomId}`, and `/users/{userId}/drawRecords/{recordId}` document is strictly scoped to `request.auth.uid == userId` with `request.auth.token.email_verified == true`.
2. **No Cross-User Listing or PII Leakage**: `/users` cannot be listed (`allow list: if false`); subcollection `list` queries require `request.auth.uid == userId && resource.data.ownerId == request.auth.uid`.
3. **Referential Integrity**: A `Classroom` cannot be created unless the parent `/users/{userId}` document exists; a `DrawRecord` cannot be created unless the referenced `/users/{userId}/classrooms/{classroomId}` document exists.
4. **Immutable Ownership & Timestamps**: `ownerId`/`uid` and `createdAt` are immutable after creation; `createdAt` and `updatedAt` must equal `request.time`.
5. **Bounded Payloads**: All strings, IDs, integers, and seat arrays (`excludedSeats`, `absentSeats`, `drawnSeats` max 120 items) enforce strict type and range bounds.

## Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Read**: `GET /users/u1/classrooms/c1` with `auth = null`.
2. **Cross-Tenant Read**: `GET /users/u2/classrooms/c1` authenticated as `u1`.
3. **PII Directory Scrape**: `LIST /users` authenticated as `u1`.
4. **Unverified Email Write**: `CREATE /users/u1` with `email_verified = false`.
5. **Owner Spoofing on Create**: `CREATE /users/u1/classrooms/c1` with `ownerId: "u2"`.
6. **Shadow Ghost Field Injection**: `CREATE /users/u1/classrooms/c1` including `isAdmin: true`.
7. **ID Poisoning**: `CREATE /users/u1/classrooms/bad$id..` violating `^[a-zA-Z0-9_\-]+$`.
8. **Oversized Array Denial-of-Wallet**: `CREATE /users/u1/classrooms/c1` with `excludedSeats` of 121+ items.
9. **Client Timestamp Forgery**: `CREATE /users/u1/drawRecords/r1` with `createdAt` != `request.time`.
10. **Immutable Field Tampering**: `UPDATE /users/u1/classrooms/c1` attempting to mutate `ownerId` or `createdAt`.
11. **Invalid Seat Range**: `UPDATE /users/u1/classrooms/c1` with `maxSeat < minSeat` or `maxSeat - minSeat >= 120`.
12. **Orphaned Draw Record**: `CREATE /users/u1/drawRecords/r1` referencing nonexistent `classroomId`.
