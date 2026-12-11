CREATE TABLE IF NOT EXISTS quiz_results (
  id BIGSERIAL PRIMARY KEY,
  session_code VARCHAR(64) NOT NULL,
  group_name VARCHAR(30) NOT NULL,
  score INTEGER NOT NULL CHECK (score >= 0),
  total_questions INTEGER NOT NULL CHECK (total_questions > 0),
  elapsed_seconds INTEGER NOT NULL CHECK (elapsed_seconds >= 0),
  rank_title VARCHAR(100) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (session_code, group_name)
);

CREATE INDEX IF NOT EXISTS quiz_results_ranking_idx
  ON quiz_results (session_code, score DESC, elapsed_seconds ASC);

CREATE TABLE IF NOT EXISTS quiz_settings (
  session_code VARCHAR(64) PRIMARY KEY,
  course VARCHAR(10) NOT NULL DEFAULT 'short'
    CHECK (course IN ('short', 'all')),
  shuffle_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  timer_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  timer_seconds INTEGER NOT NULL DEFAULT 60
    CHECK (timer_seconds IN (30, 45, 60)),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
