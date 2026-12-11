const { Pool } = require("pg");
const crypto = require("crypto");

let pool;

function getPool() {
  if (!pool) {
    if (!process.env.DATABASE_URL) {
      throw new Error("DATABASE_URL is not configured");
    }
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.NODE_ENV === "production" ? { rejectUnauthorized: false } : undefined
    });
  }
  return pool;
}

function sendJson(res, statusCode, body) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.status(statusCode).json(body);
}

function authorized(req) {
  const configuredPin = process.env.HOST_PIN || "1234";
  const suppliedPin = String(
    req.headers["x-host-pin"] || req.body?.hostPin || ""
  ).trim();

  if (!suppliedPin) return false;
  const supplied = Buffer.from(suppliedPin);
  const configured = Buffer.from(configuredPin);
  return supplied.length === configured.length && crypto.timingSafeEqual(supplied, configured);
}

module.exports = async function handler(req, res) {
  const sessionCode = typeof req.query.session === "string"
    ? req.query.session.trim().slice(0, 64)
    : "";

  if (!sessionCode) {
    return sendJson(res, 400, { error: "session is required" });
  }

  try {
    const db = getPool();

    if (req.method === "POST") {
      const body = req.body || {};
      const groupName = String(body.groupName || "グループ名未設定").trim().slice(0, 30);
      const score = Number(body.score);
      const totalQuestions = Number(body.totalQuestions);
      const elapsedSeconds = Number(body.elapsedSeconds);
      const rankTitle = String(body.rankTitle || "テック探検チーム").trim().slice(0, 100);

      if (!groupName || !Number.isInteger(score) || score < 0) {
        return sendJson(res, 400, { error: "invalid score payload" });
      }
      if (!Number.isInteger(totalQuestions) || totalQuestions <= 0) {
        return sendJson(res, 400, { error: "invalid totalQuestions" });
      }
      if (score > totalQuestions) {
        return sendJson(res, 400, { error: "score exceeds totalQuestions" });
      }
      if (!Number.isFinite(elapsedSeconds) || elapsedSeconds < 0) {
        return sendJson(res, 400, { error: "invalid elapsedSeconds" });
      }

      const result = await db.query(`
        INSERT INTO quiz_results
          (session_code, group_name, score, total_questions, elapsed_seconds, rank_title, updated_at)
        VALUES ($1, $2, $3, $4, $5, $6, NOW())
        ON CONFLICT (session_code, group_name)
        DO UPDATE SET
          score = EXCLUDED.score,
          total_questions = EXCLUDED.total_questions,
          elapsed_seconds = EXCLUDED.elapsed_seconds,
          rank_title = EXCLUDED.rank_title,
          updated_at = NOW()
        WHERE EXCLUDED.score > quiz_results.score
           OR (EXCLUDED.score = quiz_results.score AND EXCLUDED.elapsed_seconds < quiz_results.elapsed_seconds)
        RETURNING id, session_code, group_name, score, total_questions,
                  elapsed_seconds, rank_title, created_at, updated_at
      `, [sessionCode, groupName, score, totalQuestions, Math.round(elapsedSeconds), rankTitle]);

      return sendJson(res, 200, {
        saved: result.rowCount > 0,
        result: result.rows[0] || null
      });
    }

    if (req.method === "GET") {
      const result = await db.query(`
        SELECT id, session_code, group_name, score, total_questions,
               elapsed_seconds, rank_title, created_at, updated_at
        FROM quiz_results
        WHERE session_code = $1
        ORDER BY score DESC, elapsed_seconds ASC, updated_at ASC
      `, [sessionCode]);

      return sendJson(res, 200, { session: sessionCode, ranking: result.rows });
    }

    if (req.method === "DELETE") {
      if (!authorized(req)) return sendJson(res, 401, { error: "Unauthorized" });

      const result = await db.query(
        "DELETE FROM quiz_results WHERE session_code = $1",
        [sessionCode]
      );
      return sendJson(res, 200, { deleted: result.rowCount });
    }

    res.setHeader("Allow", "GET, POST, DELETE");
    return sendJson(res, 405, { error: "method not allowed" });
  } catch (error) {
    console.error("quiz scores API error:", error);
    return sendJson(res, 500, { error: "database operation failed" });
  }
};
