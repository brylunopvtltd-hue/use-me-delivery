# USE ME Push Notification Dispatch Audit

Date: 2026-12-15
Project: `woytuayeuyfvucttvosw`
Branch: `release/v1.0-preparation`
Scope: read-only inspection only

## Executive finding

The database contains the queueing side of Owner push notifications, but the configured delivery path is not currently verifiable and appears incomplete. Do not treat Owner push delivery as operational until a server-side dispatcher is located, configured, and tested in a non-production environment.

## Verified observations

1. The `public.notifications` table has an `AFTER INSERT` trigger named `useme_notifications_queue_owner_push`, which calls `useme_queue_owner_push()`.
2. That trigger queues a push job only when the new notification has an order ID, its recipient's profile role is `owner`, and that owner has an enabled push subscription.
3. `useme_claim_push_jobs(p_key, p_batch)` and `useme_complete_push_jobs(p_key, p_results)` are `SECURITY DEFINER` functions. Both call `useme_push_dispatch_authenticated(p_key)`; the guard requires a key of at least 32 characters and compares its SHA-256 digest with a stored configuration hash.
4. The two queue RPCs currently have `EXECUTE` grants for `anon` as well as `service_role`. The internal key check is present, so the advisory alone does not prove an exploit. However, public invocation increases the attack surface and should be reviewed after the intended dispatcher is identified.
5. A read-only query found **zero** row with `id=1` in `useme_push_dispatch_config`. Therefore no configured SHA-256 key hash is currently present in that expected configuration row.
6. The Supabase project currently lists four Edge Functions. None is a push dispatcher; the photo-import and catalogue-import functions inspected return HTTP 410, while the road-quote function is unrelated.
7. The database has `pg_net` installed, but `pg_cron` is not installed. No matching push/notification trigger beyond the queue trigger was found in the trigger inventory.
8. The current deployed Worker asset bundle was searched earlier and did not contain references to the push claim/complete RPCs or dispatcher authentication helper.

## Impact / status

- Notification creation can enqueue eligible Owner push jobs.
- The inspected database configuration does not contain the expected dispatcher hash row.
- No dispatcher runtime was found in the currently listed Supabase Edge Functions or the inspected deployed Worker assets.
- Consequently, successful push delivery cannot be claimed. Jobs may remain pending unless an external dispatcher exists outside the inspected resources.

## Required safe follow-up

1. Locate any external dispatcher, scheduled worker, or Cloudflare service that may call these RPCs. Inspect its runtime and secret handling without printing or exporting secret values.
2. Confirm whether the intended dispatch key hash should exist and whether its provisioning was omitted. Never create or expose the raw key in browser code, Worker static assets, GitHub, or an Android package.
3. In a separate non-production environment, provision a server-only key, test claim/send/complete/retry/gone paths, and verify job locking and duplicate prevention.
4. After the caller is known, review whether `anon` needs `EXECUTE` on the two queue RPCs. Do not revoke grants blindly because doing so could break a legitimate dispatcher.
5. Only after successful isolated tests, prepare a reviewed production change plan. No production changes are authorized by this audit.

## Other current security-advisor warnings

The current Supabase security advisor still reports:
- 5 anon-callable `SECURITY DEFINER` functions, including the two push queue RPCs;
- 65 authenticated-callable `SECURITY DEFINER` functions;
- leaked-password protection disabled;
- `pg_net` installed in the `public` schema.

These are findings for individual review, not instructions to bulk-revoke grants or alter functions.

## Safety

This audit used read-only inspection. No database writes, migrations, Edge Function deployments, Worker deployments, storage changes, key changes, or customer-data changes were made.
