# Release and Rollback Runbook

This runbook applies to the single-world staging topology. It is intentionally conservative: preserve data before changing code or schemas, and never delete account data to recover a failed release.

## Release Inputs

Record before every deployment:

- Git commit SHA and `WORLD_RELEASE` value;
- generated `server/world-collision-map.json` checksum;
- frontend image digest;
- world image digest;
- database mode (`file` or `postgres`);
- database backup identifier;
- operator, start time and change ticket.

## Pre-Release Backup

Create a checksummed backup first:

```bash
npm run db:backup
```

Set `BACKUP_DIR` to the protected backup volume. The command writes `manifest.json` with file hashes and record counts for file mode, or a custom `pg_dump` plus SHA-256 for Postgres mode.

### File mode

1. Stop write traffic or put the world behind a maintenance page.
2. Copy the entire `server-data/` volume to a timestamped location outside the container.
3. Verify the copy contains `auth-store.json` and can be read.
4. Start the new release.
5. Run a restore drill against the recorded backup:

```bash
BACKUP_PATH=backups/<timestamp> npm run db:restore-drill
```

### Postgres mode

1. Take a managed database snapshot or `pg_dump` with a timestamp.
2. Record the snapshot ID and restore location.
3. Run `npm run db:migrate` against staging and verify it completes without destructive changes.
4. Keep the previous image and migration artifact available.
5. Verify the dump without touching production, then restore it into a scratch database:

```bash
BACKUP_PATH=backups/<timestamp> \
RESTORE_DATABASE_URL=postgres://scratch.example/virtual_pet_drill \
npm run db:restore-drill
```

The drill refuses to run if `RESTORE_DATABASE_URL` equals `DATABASE_URL`.

## Deploy

```bash
docker compose pull
docker compose up -d --remove-orphans
curl --fail https://<staging-host>/health
curl --fail https://<staging-host>/metrics | head
```

Then verify in a browser:

1. Guest Home loads.
2. Settings can load account status.
3. World entry loads.
4. One map and chat session opens.
5. A cloud-save read succeeds and a save revision is visible.

## Failed Frontend Release

1. Route traffic back to the previous frontend image/digest.
2. Do not invoke a database migration rollback unless the new release wrote an incompatible schema.
3. Hard-refresh one client and confirm the previous asset hash is served.
4. Keep the failed image and logs for diagnosis.

## Failed World Release

1. Scale the new world process out of the load balancer.
2. Start the previous known-good world image with the same database mode and secret references.
3. Confirm `/health`, `/metrics` and a WebSocket presence handshake.
4. Existing clients should reconnect through the normal backoff path; clients closed with terminal policy/auth codes must reload or sign in again.
5. Confirm the server loaded the same collision-manifest checksum recorded for the release.
5. If the failure involved account writes, stop accepting writes before restoring from the snapshot.

## Database Restore

Use the provider's point-in-time restore or the recorded dump. Restore into a new database first, verify `profiles`, `world_saves`, `auth_sessions` and `audit_log`, then switch the connection string.

Verify:

```bash
DATABASE_URL=<restored-db> npm run db:migrate
```

Run `smoke:auth` and `smoke:account` against the restored staging database before routing traffic back.

### Migration rollback

The schema is additive and idempotent. Prefer rollback by restoring the pre-migration snapshot into a new database and switching the connection string. Do not manually drop moderation tables while evidence is needed.

```bash
npm run db:backup
npm run db:migrate
# rehearse the release
# if rollback is required, restore the pre-release snapshot:
BACKUP_PATH=backups/<pre-release-timestamp> \
RESTORE_DATABASE_URL=postgres://scratch.example/virtual_pet_rollback \
npm run db:restore-drill
```

## Incident Communication

Tell users:

- what is unavailable;
- whether local guest saves remain safe;
- whether cloud saves are read-only or temporarily unavailable;
- the next update time;
- where to report data-loss or account-access concerns.

Never promise that deleted account data can be restored after a completed deletion.

## Post-Incident

- preserve logs and release identifiers;
- record the first failing request and first recovery request;
- document the data integrity result;
- add a regression test or runbook step;
- only delete the old image or backup after the retention window closes.
