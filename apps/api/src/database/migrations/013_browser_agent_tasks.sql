CREATE TABLE IF NOT EXISTS browser_agent_tasks (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  goal TEXT NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'pending',
  tab_id INTEGER,
  tab_url TEXT,
  tab_title TEXT,
  current_step INTEGER NOT NULL DEFAULT 0,
  max_steps INTEGER NOT NULL DEFAULT 15,
  require_all_approvals BOOLEAN NOT NULL DEFAULT FALSE,
  plan_summary TEXT,
  final_result TEXT,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_browser_agent_tasks_user_created
  ON browser_agent_tasks(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS browser_agent_steps (
  id SERIAL PRIMARY KEY,
  task_id INTEGER NOT NULL REFERENCES browser_agent_tasks(id) ON DELETE CASCADE,
  step_number INTEGER NOT NULL,
  phase VARCHAR(32) NOT NULL,
  observation_summary JSONB,
  thought TEXT,
  proposed_action JSONB,
  approval_status VARCHAR(24) NOT NULL DEFAULT 'not_required',
  risk_level VARCHAR(16),
  approval_reason TEXT,
  approved_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  execution_result JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_browser_agent_steps_task_step
  ON browser_agent_steps(task_id, step_number ASC);
