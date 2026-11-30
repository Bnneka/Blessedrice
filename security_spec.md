# HarvestLedger Security Specification

## 1. Data Invariants
1. **Identity & Role Integrity**: Only the bootstrapped owner (`bnneka82@gmail.com` with `email_verified == true`) or an explicitly recorded `admins/{uid}` user has Admin privileges. Self-signup users cannot assign themselves `admin` or `salesperson` roles without a matching verified invite in `invites/{inviteId}`.
2. **PII Isolation**: Staff emails are isolated in `staff_private/{uid}` (readable only by owner or admin), `invites/{inviteId}` (listable only by admins; single-get restricted to matching verified email or admin), and `access_requests/{uid}` (readable only by owner or admin). Public/shared collections (`staff`, `inventory`, `sales`, `warehouse`) contain zero email PII.
3. **Atomic Stock Deduction**: A `sales/{saleId}` document cannot be created unless the referenced `inventory/{itemId}` document exists, has `stockBags >= quantity`, and is atomically decremented in the same transaction (`getAfter(...).data.stockBags == get(...).data.stockBags - quantity`).
4. **Tiered Inventory Mutation**: Salespeople can only decrement `inventory/{itemId}.stockBags` (`stockBags < existing.stockBags && stockBags >= 0`) and cannot alter `unitPrice`, `sku`, `name`, `reorderLevel`, or delete inventory items.
5. **Terminal State Locking**: Once a sale `status` transitions to `'voided'`, no further updates are permitted. Only Admins can void a `'completed'` sale.
6. **Temporal Integrity**: All `createdAt` and `updatedAt` timestamps must strictly equal `request.time`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Self-Assigned Admin Role**: Uninvited user creates `staff/{uid}` with `{ role: 'admin', active: true }` -> `PERMISSION_DENIED`.
2. **Unverified Email Spoof**: User with `email: 'bnneka82@gmail.com'` and `email_verified: false` attempts admin write -> `PERMISSION_DENIED`.
3. **Ghost Field Shadow Update**: Salesperson updates `inventory/{itemId}` with `{ stockBags: 5, updatedBy: uid, updatedAt: time, unitPrice: 1 }` -> `PERMISSION_DENIED` (`affectedKeys().hasOnly(...)` + Tier 2 restriction).
4. **Stock Inflation by Salesperson**: Salesperson updates `inventory/{itemId}` increasing `stockBags` from `10` to `50` -> `PERMISSION_DENIED`.
5. **Orphan Sale Without Stock Deduction**: Salesperson creates `sales/{saleId}` without decrementing `inventory/{itemId}` in the same transaction -> `PERMISSION_DENIED` (`getAfter` invariant).
6. **Oversell Negative Stock**: Salesperson creates `sales/{saleId}` with `quantity: 999` when `stockBags == 5` -> `PERMISSION_DENIED`.
7. **Salesperson Spoofing Another Salesperson**: Salesperson A creates `sales/{saleId}` with `salespersonId: 'other-uid'` -> `PERMISSION_DENIED`.
8. **Voided Sale Re-Activation**: User attempts to update a `'voided'` sale back to `'completed'` -> `PERMISSION_DENIED`.
9. **Salesperson Voiding Sale**: Salesperson attempts to update `sales/{saleId}` `status` to `'voided'` -> `PERMISSION_DENIED`.
10. **PII Scraping on `staff_private` or `invites`**: Salesperson attempts `list` on `invites` or `get` on another user's `staff_private/{otherUid}` -> `PERMISSION_DENIED`.
11. **1MB Resource Poisoning ID**: Attacker attempts `create` on `inventory/AAAA...1500chars` -> `PERMISSION_DENIED` (`isValidId`).
12. **Client-Forged Timestamp**: User creates `sales/{saleId}` with `createdAt: Timestamp(2020-01-01)` instead of `serverTimestamp()` -> `PERMISSION_DENIED`.
