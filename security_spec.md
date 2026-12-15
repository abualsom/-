# Firestore Security Specification — نتحدى بقرآننا

## 1. Data Invariants
1. **User Isolation & PII Protection**: `/users/{userId}` (including `email`, settings, and reading progress) is strictly readable and writable only by `request.auth.uid == userId`. No user can list `/users`.
2. **Public Leaderboard Non-PII Separation**: `/publicProfiles/{userId}` stores only non-PII fields (`uid`, `displayName`, `avatarLetter`, `avatarColor`, `points`, `pagesRead`, `streak`, `dailyDone`, `updatedAt`) and can only be written by `request.auth.uid == userId`.
3. **Group Membership & Master Gate**: `/groups/{groupId}/members/{memberId}` and `/groups/{groupId}/cheers/{cheerId}` require the caller to be a verified member of `groupId` (`exists(/databases/$(database)/documents/groups/$(groupId)/members/$(request.auth.uid))`), except when joining a valid existing group for their own UID (`memberId == request.auth.uid`).
4. **Invite Lookup Anti-Scraping**: `/invites/{inviteCode}` permits `get` by signed-in users who know the exact code, forbids `list`, and requires atomic group creation (`existsAfter` on `/groups/{groupId}`).
5. **Immutable Identity & Server Timestamps**: `uid`, `ownerId`, and `createdAt` cannot change after creation; `createdAt` and `updatedAt` must equal `request.time`.
6. **Verified Daily Wird Completion**: `/users/{userId}` can set `dailyDone: true` and `pointsAwardedToday: true` (and write `/pointsLog/daily-{YYYY-MM-DD}`) at most once per day and only when `todayPagesVisited.size() >= dailyTargetPages`, preventing client bypass or double-counting.

## 2. The "Dirty Dozen" Attack Payloads
1. Unauthenticated read on `/users/uid1`.
2. Unverified email user writing `/users/uid1`.
3. User A reading User B's `/users/uidB` (PII leak).
4. User A listing `/users` collection.
5. Shadow field injection (`isAdmin: true` or `role: "admin"`) on `/users/uid1` or `/publicProfiles/uid1`.
6. Identity spoofing: User A creating `/publicProfiles/uidB` or setting `uid: "uidB"`.
7. Client timestamp forgery (`createdAt` != `request.time`) on `/groups/g1`.
8. Non-member listing `/groups/g1/members` or `/groups/g1/cheers`.
9. Group member modifying another member's score at `/groups/g1/members/uidB`.
10. Non-owner updating `dailyPages` or `name` of `/groups/g1`.
11. Listing `/invites` to scrape all private invite codes.
12. Creating an orphaned `/invites/CODE1` pointing to a non-existent `/groups/nonexistent`.
