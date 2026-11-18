# Master removal consistency

Rule: confirmed Owner removal clears only that zero-balance Master's commercial registration, wallet, invitations, orders and transactions. Login, customers, devices, playlists, DNS and other users remain untouched. Linked reseller licenses remain protected pending the user's choice.

## Read in this sweep

- Owner Revendedores: all six tabs read the shared Owner query. Deletion confirms irreversible commercial cleanup and refreshes its lists. Fixed stale selected credit/status dialogs and local commercial/license caches after success.
- Revenda: Master overview, resellers, invitations, wallet, orders, statement, activation and renewal use authenticated relational reads; no separate copied commercial store exists. Removed Master reads fail rather than recreate a wallet. Recipient view reads current invitations/account.
- Navigation and subscription: ResaleNavLinks uses current commercial profile; MySubscription uses current license. Commercial caches now invalidate after local deletion. Other tabs/users re-read on normal query refresh; cross-user instantaneous refresh is not claimed.
- Authentication/license admission: authenticated gate and checkLicense resolve current commercial identity. Removing a Master does not remove the login or direct license token; direct access returns to the existing direct-license checks.
- Server functions: all reseller reads, create/status/adjust/request/confirm/consent/remove functions were read. Removal requires Owner verification and the caller RPC; no privileged account-delete call exists.
- Database: current removal function plus commercial license/app/feature/store/device guards, request/activate/adjust/confirm, invitation send/respond/cancel/list and account guards were read. Removal locks Master/wallet, checks zero balance/no accounts, deletes children before parent. Foreign keys prevent orphaned concurrent inserts. Concurrent deadlock/retry behavior was not newly stress-tested. Cleanup includes settled commercial history only because the user explicitly requested it; this sweep executes no live deletion or payment change.
- Backups: login hook, manual export/upload/download/restore, collector/restorer, daily job and Central-triggered job were read. They preserve personal user_store/client/device/playlist/DNS data, do not export/restore commercial tables and cannot resurrect the Master. Existing external snapshots are not erased; Google Drive delivery/deletion remains unverified.

## Limitations

Latest regression run: seven files / 64 tests passed, covering authenticated removal, database isolation/history cleanup, linked-account denial, direct licensing and personal backup preservation. Preview build OK.

Signed-in Owner delete/readback remains unavailable: requester session has no matching app account. No real Master, settled order, credit movement or user data was deleted. Linked-reseller handling awaits the user's answer; removal remains blocked when linked accounts exist. Tests validate database behavior in isolation, not production-role UI.