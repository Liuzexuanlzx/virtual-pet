# Accounts, Cloud Saves, and Session Security

This document describes the first production-oriented account and persistence slice. It is implemented, but external email delivery, OAuth credentials, a managed Postgres instance, TLS, and real-device acceptance still require the operator.

## Product Decision

Virtual Pet does not store passwords.

The supported sign-in paths are:

- **Email magic link** through Resend.
- **GitHub OAuth** with a verified email address.
- **Local development link** when `AUTH_DEV_MODE=true`; the link is returned to the browser instead of being emailed.

Passkeys can be added later, but they should use a managed WebAuthn implementation rather than a custom credential store.

## Local Development

```bash
cp .env.example .env.local
AUTH_DEV_MODE=true \
AUTH_SECRET=local-development-secret \
AUTH_PUBLIC_ORIGIN=http://127.0.0.1:3000 \
npm run dev:world
```

Open `http://127.0.0.1:3000/settings`, enter an email address, and use the returned development link. Cookies are `HttpOnly` and `SameSite=Lax`; the API is same-origin through the Vite proxy.

If a separate frontend origin is used, add it to `AUTH_ALLOWED_ORIGINS` and configure `AUTH_PUBLIC_ORIGIN` for callback links.

## Cloud Save Contract

The browser keeps a local guest save. After sign-in:

1. The server is authoritative for the account save.
2. If the account has no save, the existing local save is migrated once.
3. Changes are debounced and written through `PUT /api/save`.
4. Every save has an integer revision.
5. A stale revision receives HTTP `409` instead of overwriting another device.
6. The browser keeps a local conflict backup and shows a visible conflict state.
7. Settings lets the user reload the cloud version or explicitly keep this device by first reading the latest revision, then overwriting it.
8. Account export and account deletion are available from Settings.

Cloud saves contain only the pet state and the world data needed by the product: field notes, Meadow Trail progress, blocked display names, guest nickname, and petting permission. Chat bodies, OAuth tokens, session tokens, and passwords are not stored in the save.

Signed-in player reports are stored separately from cloud saves as bounded moderation evidence: reporter account ID, target display name, optional target session ID, zone, reason, timestamp, a generated report ID and action history. Immediate kick/ban prefers the recorded session ID, reducing same-name mistakes. Persistent mute/ban sanctions still match the current meadow display name, so account-backed persistent identity remains an operator/product gap. Chat bodies are not copied into that evidence. Guests keep a local report history and can see it in Settings.

## Moderation Operations

Set a comma-separated operator allowlist outside source control:

```bash
MODERATOR_EMAILS=trust@example.com,ops@example.com
```

Those accounts see a **Moderation console** in Settings. The console contains the open/resolved/closed report queue, appeal text, evidence metadata, action history, active and expired sanctions, and revoke controls. Supported actions are resolve, dismiss, reopen, mute, kick and ban. Mute and ban durations can be one hour, 24 hours, seven days or until revoked.

The world server refreshes sanctions every 30 seconds and also receives immediate action notifications. Muted identities cannot send chat; banned identities are closed with policy code `1008`; kicked identities are removed without reconnecting.

Reports and sanctions are retained for up to 180 days after resolution or revocation by the built-in cleanup job. Operators must still publish their actual jurisdiction-specific retention and appeal policy.

### Moderation API

```text
POST /api/reports
GET  /api/reports/mine
POST /api/reports/:id/appeal
GET  /api/moderation/queue
GET  /api/moderation/sanctions
POST /api/moderation/reports/:id/actions
POST /api/moderation/sanctions/:id/revoke
```

All mutating operator requests require an authenticated moderator session and CSRF token.

## Session And WebSocket Flow

```text
Email or GitHub
  -> signed-in account session cookie
  -> GET /api/auth/ws-ticket
  -> short-lived HMAC-signed ticket
  -> WebSocket /world?ticket=...
  -> server binds the presence session to the account
```

The WebSocket ticket is short-lived. The world server rejects unauthenticated connections when `AUTH_REQUIRED_FOR_WORLD=true`. In local development that flag defaults to false so guest demos still work.

## Storage Modes

### File Mode

Without `DATABASE_URL`, the server writes an atomic JSON store under `AUTH_DATA_DIR`. This is useful for a single-process staging service or a local acceptance test. The Docker Compose file mounts `/app/data` as a named volume.

File mode is not suitable for multiple independent replicas.

### Postgres Mode

Set `DATABASE_URL` to a managed Postgres connection string. The server can apply the idempotent schema at startup. Use the explicit migration command in controlled environments:

```bash
DATABASE_URL=postgres://... npm run db:migrate
```

The schema is stored in `server/schema.sql`. It contains user profiles, OAuth links, one-time tokens, sessions, versioned saves, and an audit log.

## Required Production Configuration

Set these values in the platform secret manager, not in Git:

- `AUTH_SECRET`: long random secret used for session and WebSocket-ticket hashing.
- `AUTH_PUBLIC_ORIGIN`: the public HTTPS origin.
- `AUTH_COOKIE_SECURE=true`.
- `AUTH_DEV_MODE=false`.
- `DATABASE_URL`: managed Postgres with backups.
- `RESEND_API_KEY` and `AUTH_EMAIL_FROM` for email magic links.
- `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, and `GITHUB_REDIRECT_URI` if GitHub login is enabled.
- `AUTH_REQUIRED_FOR_WORLD=true` if anonymous world access is not desired.

## Remaining Operator Acceptance

- Verify the email sender domain with the email provider.
- Create and verify the GitHub OAuth callback URL.
- Run the Postgres migration against the target database.
- Confirm cookie behavior and WSS through the real TLS domain.
- Review privacy copy, retention, and account deletion with the target jurisdiction.
- Add alerting for login failures, database errors, WebSocket authentication failures and moderation-queue age.
- Configure `MODERATOR_EMAILS`, staff the queue and document response times.
- Run the browser account smoke test against staging, not only localhost.

## Automated Evidence

```bash
npm run smoke:auth
APP_URL=http://127.0.0.1:3011 npm run smoke:account
```

`smoke:auth` checks magic-link creation, one-time verification, CSRF, account sessions, cloud-save revisions, conflict rejection, export, logout, anonymous WebSocket rejection, and authenticated WebSocket access. `smoke:account` drives the real Settings UI through sign-in, cloud sync, sign-out, restore, and account deletion. `smoke:moderation` verifies moderator-only access, report queueing, chat mute enforcement, appeal submission, ban disconnection, sanction revocation, reconnection and report resolution.
