ALTER TABLE conversations
  ADD COLUMN IF NOT EXISTS project_id UUID REFERENCES projects(id) ON DELETE SET NULL;

UPDATE conversations c
SET project_id = p.id
FROM projects p
WHERE c.project_id IS NULL
  AND p.user_id = c.user_id
  AND c.id = ANY(p.chat_ids);

CREATE INDEX IF NOT EXISTS idx_conversations_project_id
  ON conversations(project_id);
