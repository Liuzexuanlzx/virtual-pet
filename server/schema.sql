CREATE TABLE IF NOT EXISTS app_users (
  id uuid PRIMARY KEY,
  email text NOT NULL UNIQUE,
  display_name text NOT NULL,
  avatar_url text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT NOW(),
  updated_at timestamptz NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS oauth_accounts (
  provider text NOT NULL,
  provider_account_id text NOT NULL,
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT NOW(),
  updated_at timestamptz NOT NULL DEFAULT NOW(),
  PRIMARY KEY (provider, provider_account_id)
);

CREATE TABLE IF NOT EXISTS auth_tokens (
  token_hash text PRIMARY KEY,
  kind text NOT NULL,
  email text,
  user_id uuid REFERENCES app_users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS auth_tokens_kind_expiry_idx ON auth_tokens (kind, expires_at);

CREATE TABLE IF NOT EXISTS auth_sessions (
  session_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  csrf_token text NOT NULL,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  user_agent text NOT NULL DEFAULT '',
  ip_hash text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS auth_sessions_user_idx ON auth_sessions (user_id, expires_at DESC);

CREATE TABLE IF NOT EXISTS user_saves (
  user_id uuid PRIMARY KEY REFERENCES app_users(id) ON DELETE CASCADE,
  revision bigint NOT NULL DEFAULT 0,
  state jsonb NOT NULL,
  world jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS shared_doodles (
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  doodle_id text NOT NULL,
  drawing jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, doodle_id)
);

CREATE INDEX IF NOT EXISTS shared_doodles_zone_idx ON shared_doodles ((drawing->>'worldZoneId'), updated_at DESC);

CREATE TABLE IF NOT EXISTS audit_log (
  id bigserial PRIMARY KEY,
  user_id uuid REFERENCES app_users(id) ON DELETE CASCADE,
  action text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS audit_log_created_idx ON audit_log (created_at DESC);

CREATE TABLE IF NOT EXISTS moderation_reports (
  id uuid PRIMARY KEY,
  reporter_user_id uuid REFERENCES app_users(id) ON DELETE SET NULL,
  reporter_name text NOT NULL,
  target_name text NOT NULL,
  target_key text NOT NULL,
  zone_id text NOT NULL DEFAULT '',
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'open',
  evidence jsonb NOT NULL DEFAULT '{}'::jsonb,
  actions jsonb NOT NULL DEFAULT '[]'::jsonb,
  appeal jsonb,
  created_at timestamptz NOT NULL DEFAULT NOW(),
  updated_at timestamptz NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS moderation_reports_status_created_idx ON moderation_reports (status, created_at DESC);
CREATE INDEX IF NOT EXISTS moderation_reports_reporter_idx ON moderation_reports (reporter_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS moderation_reports_target_idx ON moderation_reports (target_key, created_at DESC);

CREATE TABLE IF NOT EXISTS moderation_sanctions (
  id uuid PRIMARY KEY,
  target_name text NOT NULL,
  target_key text NOT NULL,
  type text NOT NULL,
  reason text NOT NULL,
  report_id uuid REFERENCES moderation_reports(id) ON DELETE SET NULL,
  created_by uuid REFERENCES app_users(id) ON DELETE SET NULL,
  expires_at timestamptz,
  revoked_at timestamptz,
  revoked_by uuid REFERENCES app_users(id) ON DELETE SET NULL,
  revoke_note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS moderation_sanctions_target_idx ON moderation_sanctions (target_key, created_at DESC);
CREATE INDEX IF NOT EXISTS moderation_sanctions_active_idx ON moderation_sanctions (revoked_at, expires_at);
