-- Requires pgvector installed on the PostgreSQL server. Additive and opt-in.
CREATE EXTENSION IF NOT EXISTS vector;
ALTER TABLE rag_chunks ADD COLUMN IF NOT EXISTS embedding_vector vector(768);
CREATE INDEX IF NOT EXISTS idx_rag_embedding_vector
  ON rag_chunks USING hnsw (embedding_vector vector_cosine_ops);
-- Existing TEXT embeddings remain untouched. New/reindexed uploads populate
-- the vector column; retrieval also supports existing TEXT embeddings.
