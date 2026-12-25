ALTER TABLE messages ADD COLUMN type TEXT NOT NULL DEFAULT 'text' CHECK (type IN ('text', 'image'));
UPDATE messages SET type = 'image' WHERE image_id IS NOT NULL;

WITH first_prompts AS (
  SELECT DISTINCT ON (conversation_id) conversation_id, LEFT(BTRIM(content), 40) AS title
  FROM messages WHERE role = 'user' AND BTRIM(content) <> ''
  ORDER BY conversation_id, created_at, id
)
UPDATE conversations c SET title = CASE
  WHEN LOWER(p.title) IN ('chat', 'new chat', 'untitled', 'new conversation') THEN p.title || ' message'
  ELSE p.title END
FROM first_prompts p WHERE c.id = p.conversation_id
  AND LOWER(BTRIM(c.title)) IN ('', 'chat', 'new chat', 'untitled', 'new conversation');
