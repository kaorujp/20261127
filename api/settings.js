const { Pool } = require("pg");
const crypto = require("crypto");

let pool;

function getPool() {
  if (!pool) {
    if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not configured");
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

  if (!sessionCode) return sendJson(res, 400, { error: "session is required" });

  try {
    const db = getPool();

    if (req.method === "GET") {
      const result = await db.query(`
        SELECT session_code, course, shuffle_enabled, timer_enabled, timer_seconds, updated_at
        FROM quiz_settings
        WHERE session_code = $1
      `, [sessionCode]);

      const row = result.rows[0];
      const settings = row ? {
        course: row.course,
        shuffleEnabled: row.shuffle_enabled,
        timerEnabled: row.timer_enabled,
        timerSeconds: row.timer_seconds
      } : {
        course: "short",
        shuffleEnabled: false,
        timerEnabled: true,
        timerSeconds: 60
      };

      return sendJson(res, 200, { session: sessionCode, settings });
    }

    if (req.method === "POST") {
      if (!authorized(req)) return sendJson(res, 401, { error: "Unauthorized" });

      const body = req.body || {};
      const course = body.course === "all" ? "all" : "short";
      const shuffleEnabled = Boolean(body.shuffleEnabled);
      const timerEnabled = Boolean(body.timerEnabled);
      const timerSeconds = [30, 45, 60].includes(Number(body.timerSeconds))
        ? Number(body.timerSeconds)
        : 60;

      const result = await db.query(`
        INSERT INTO quiz_settings
          (session_code, course, shuffle_enabled, timer_enabled, timer_seconds, updated_at)
        VALUES ($1, $2, $3, $4, $5, NOW())
        ON CONFLICT (session_code)
        DO UPDATE SET
          course = EXCLUDED.course,
          shuffle_enabled = EXCLUDED.shuffle_enabled,
          timer_enabled = EXCLUDED.timer_enabled,
          timer_seconds = EXCLUDED.timer_seconds,
          updated_at = NOW()
        RETURNING session_code, course, shuffle_enabled, timer_enabled, timer_seconds, updated_at
      `, [sessionCode, course, shuffleEnabled, timerEnabled, timerSeconds]);

      const row = result.rows[0];
      return sendJson(res, 200, {
        saved: true,
        settings: {
          course: row.course,
          shuffleEnabled: row.shuffle_enabled,
          timerEnabled: row.timer_enabled,
          timerSeconds: row.timer_seconds
        }
      });
    }

    res.setHeader("Allow", "GET, POST");
    return sendJson(res, 405, { error: "method not allowed" });
  } catch (error) {
    console.error("quiz settings API error:", error);
    return sendJson(res, 500, { error: "database operation failed" });
  }
};
