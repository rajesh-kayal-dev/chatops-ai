ALTER TABLE rag_chunks
  ADD COLUMN IF NOT EXISTS file_hash VARCHAR(64),
  ADD COLUMN IF NOT EXISTS embedding TEXT;

CREATE INDEX IF NOT EXISTS idx_conversations_user_id
  ON conversations(user_id);

CREATE INDEX IF NOT EXISTS idx_messages_conversation_id
  ON messages(conversation_id);

CREATE INDEX IF NOT EXISTS idx_oauth_tokens_user_id
  ON oauth_tokens(user_id);

CREATE INDEX IF NOT EXISTS idx_rag_chunks_conversation_id
  ON rag_chunks(conversation_id);

CREATE INDEX IF NOT EXISTS idx_rag_chunks_user_conversation
  ON rag_chunks(user_id, conversation_id);
