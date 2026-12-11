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
