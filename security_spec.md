# security_spec.md — LulusAja 2.0 (Phase 0 Security TDD)

## 1. Data Invariants
1. **Identity & Privilege Isolation:** Every user document in `/users/{userId}` belongs strictly to `request.auth.uid == userId`. Clients cannot set or alter `role` beyond `'participant'` or `'student'`, and cannot write to `/admins/{adminId}` or `/entitlements/{userId}`.
2. **Email Verification Gate:** Standard mutations and owner-email bootstrap checks require `request.auth.token.email_verified == true`.
3. **Payment Integrity:** Clients can only create `/paymentOrders/{orderId}` with `status == 'Menunggu'`, `gateway == 'qris-static'`, `merchantId == 'ID1026521503486'`, `packId == 'nv01'`, `amount == 150000`, `monthly == true`. Clients can NEVER create `packId == 'max01'`, spoof `amount`, set `status == 'Lunas'`, or update a terminal `'Lunas'` order.
4. **Answer Key Protection:** `/questionKeys/{questionId}` is strictly denied to all non-admin clients (`read, write: if isAdmin()`).
5. **Immutable Audit Trail:** `/auditLogs/{logId}` can only be read by admins and created by admins with `createdAt == request.time`. Updates and deletes are always denied.
6. **PII & List Isolation:** Every `allow list` rule evaluates `resource.data.ownerId == request.auth.uid` or `isAdmin()`. Blanket `allow list: if isSignedIn()` is forbidden.
7. **Schema & Timestamp Discipline:** Every create/update validates IDs (`^[a-zA-Z0-9_\-]+$`, `<= 128`), required/allowed keys (`hasAll`/`hasOnly`), string bounds, list bounds, immutable `ownerId`/`createdAt`, and server timestamp `request.time`.

## 2. "Dirty Dozen" Adversarial Payloads (Must All Return `PERMISSION_DENIED`)
1. **Self-Admin Registration:** `CREATE /users/u1` with `{ role: "super_admin", ... }`.
2. **Role Escalation Update:** `UPDATE /users/u1` modifying `role` from `"participant"` to `"admin"`.
3. **Shadow Field Injection:** `CREATE /users/u1` with extra ghost field `isPremium: true`.
4. **Spoofed Unverified Owner Email:** `GET /auditLogs/l1` with `email: "safrizalalal1998@gmail.com"`, `email_verified: false`.
5. **Self-Granted Entitlement:** `CREATE /entitlements/u1` with `{ plan: "Premium", expiresAt: 4102444800000 }`.
6. **Underpriced Order Spoof:** `CREATE /paymentOrders/LA-1` with `packId: "nv01", amount: 1, status: "Menunggu"`.
7. **Retired Max Order:** `CREATE /paymentOrders/LA-2` with `packId: "max01", amount: 200000, status: "Menunggu"`.
8. **Self-Approved Payment:** `CREATE /paymentOrders/LA-3` with `status: "Lunas", reference: "FAKE123"`.
9. **Terminal State Mutation:** Non-admin `UPDATE /paymentOrders/LA-4` changing `status: "Lunas"` to `"Dibatalkan"`.
10. **Answer Key Scraping:** Participant `GET /questionKeys/NV01_0` or `LIST /questionKeys`.
11. **Cross-User PII Read:** User `u2` `GET /users/u1` or `LIST /portalRecords` without `where('ownerId', '==', 'u2')`.
12. **Client Timestamp / ID Poisoning:** `CREATE /bookmarks/bad$id!...` or `createdAt` set to forged past timestamp instead of `request.time`.
