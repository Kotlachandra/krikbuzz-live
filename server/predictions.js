const express = require("express");
const pool = require("./db");
const { requireAuth } = require("./auth");

const router = express.Router();

async function getWindow(db, matchId) {
    const result = await db.query(
        `SELECT m.current_innings AS innings,
                (i.legal_balls / 6) + 1 AS over_number,
                EXISTS (
                    SELECT 1 FROM balls b
                    WHERE b.match_id = m.id
                    AND b.innings = m.current_innings
                    AND b.over_number = (i.legal_balls / 6) + 1
                ) AS started
         FROM matches m
         JOIN innings i
         ON i.match_id = m.id
         AND i.innings = m.current_innings
         WHERE m.id = $1`,
        [matchId]
    );

    if (!result.rows.length) return null;

    const row = result.rows[0];

    const over = row.started
        ? row.over_number + 1
        : row.over_number;

    return {
        innings: row.innings,
        over: over <= 20 ? over : null
    };
}

router.get("/:id/predictions", requireAuth, async (req, res) => {
    try {
        const window = await getWindow(pool, req.params.id);

        if (!window) {
            return res.status(404).json({
                error: "Match not found"
            });
        }

        const result = await pool.query(
            `SELECT * FROM predictions
             WHERE match_id = $1 AND user_id = $2
             ORDER BY innings DESC, over_number DESC
             LIMIT 20`,
            [req.params.id, req.user.id]
        );

        res.json({
            window,
            predictions: result.rows
        });

    } catch {
        res.status(500).json({
            error: "Unable to fetch predictions"
        });
    }
});

router.post("/:id/predictions", requireAuth, async (req, res) => {
    const { innings, over, bucket } = req.body || {};

    if (
        !Number.isInteger(innings) ||
        innings < 1 ||
        !Number.isInteger(over) ||
        over < 1 ||
        over > 20 ||
        !["0-5", "6-10", "11+"].includes(bucket)
    ) {
        return res.status(400).json({
            error: "Invalid prediction"
        });
    }

    let db;

    try {
        db = await pool.connect();
        await db.query("BEGIN");

        // Use the same lock as the cricket simulator
        await db.query(
            "SELECT id FROM matches WHERE id = $1 FOR UPDATE",
            [req.params.id]
        );

        const window = await getWindow(db, req.params.id);

        if (!window) {
            await db.query("ROLLBACK");

            return res.status(404).json({
                error: "Match not found"
            });
        }

        if (
            window.innings !== innings ||
            window.over !== over
        ) {
            await db.query("ROLLBACK");

            return res.status(409).json({
                error: "Prediction window is locked or unavailable"
            });
        }

        const result = await db.query(
            `INSERT INTO predictions
             (match_id, user_id, innings, over_number, bucket)
             VALUES ($1, $2, $3, $4, $5)
             RETURNING *`,
            [
                req.params.id,
                req.user.id,
                innings,
                over,
                bucket
            ]
        );

        await db.query("COMMIT");

        res.status(201).json({
            prediction: result.rows[0]
        });

    } catch (error) {
        if (db) await db.query("ROLLBACK");

        if (error.code === "23505") {
            return res.status(409).json({
                error: "You already predicted this over"
            });
        }

        res.status(500).json({
            error: "Prediction failed"
        });

    } finally {
        if (db) db.release();
    }
});

async function getLeaderboard(matchId) {
    const result = await pool.query(
        `SELECT u.id::text AS "userId",
                u.name,
                COALESCE(SUM(p.points), 0)::integer AS points,
                COUNT(*) FILTER (
                    WHERE p.points = 10
                )::integer AS correct,
                COUNT(*) FILTER (
                    WHERE p.points IS NOT NULL
                )::integer AS scored
         FROM predictions p
         JOIN users u ON u.id = p.user_id
         WHERE p.match_id = $1
         GROUP BY u.id, u.name
         ORDER BY points DESC, correct DESC, u.id ASC`,
        [matchId]
    );

    return result.rows.map((user, index) => ({
        rank: index + 1,
        ...user
    }));
}

router.get("/:id/leaderboard", async (req, res) => {
    try {
        const leaderboard = await getLeaderboard(
            req.params.id
        );

        res.json({ leaderboard });

    } catch {
        res.status(500).json({
            error: "Unable to fetch leaderboard"
        });
    }
});

module.exports = { router, getLeaderboard };