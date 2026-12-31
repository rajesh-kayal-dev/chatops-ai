ALTER TABLE user_custom_models
  DROP CONSTRAINT IF EXISTS user_custom_models_provider_check;

ALTER TABLE user_custom_models
  ADD CONSTRAINT user_custom_models_provider_check
  CHECK (provider IN ('gemini', 'openai', 'anthropic', 'freeai'));

ALTER TABLE user_custom_models
  ADD COLUMN IF NOT EXISTS base_url TEXT;
