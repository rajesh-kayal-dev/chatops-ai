CREATE TABLE IF NOT EXISTS user_custom_models (
  id UUID PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider VARCHAR(32) NOT NULL CHECK (provider IN ('gemini', 'openai', 'anthropic')),
  model_id VARCHAR(120) NOT NULL,
  display_name VARCHAR(120) NOT NULL,
  api_key_enc TEXT NOT NULL,
  key_hint VARCHAR(24) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, provider, model_id)
);
