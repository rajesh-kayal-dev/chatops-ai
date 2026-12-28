CREATE TABLE IF NOT EXISTS chat_group_orders (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  group_key VARCHAR(120) NOT NULL,
  chat_ids INTEGER[] NOT NULL DEFAULT '{}',
  client_version BIGINT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, group_key)
);
