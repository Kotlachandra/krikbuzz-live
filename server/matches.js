const express = require("express");
const pool = require("./db");
const { simulateBall, formatBall } = require("./simulator");
const { requireAuth, requireAdmin } = require("./auth");

const router = express.Router();

// GET ALL MATCHES
router.get("/", async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT m.id, m.team1, m.team2,
                   m.current_innings AS innings,
                   m.next_seq - 1 AS "latestSeq",
                   i.batting_team, i.runs, i.wickets,
                   i.legal_balls, i.target
            FROM matches m
            JOIN innings i
            ON i.match_id = m.id
            AND i.innings = m.current_innings
        `);

        const matches = result.rows.map(match => ({
            ...match,
            score: {
                runs: match.runs,
                wickets: match.wickets,
                overs: `${Math.floor(match.legal_balls / 6)}.${match.legal_balls % 6}`,
                runRate: match.legal_balls
                    ? Number(
                        (match.runs * 6 / match.legal_balls).toFixed(2)
                    )
                    : 0
            }
        }));

        res.json({ matches });

    } catch (error) {
        res.status(500).json({
            error: "Unable to fetch matches"
        });
    }
});

// GET BALLS AFTER SEQUENCE NUMBER
router.get("/:id/balls", async (req, res) => {
    try {
        const rawSince = req.query.since ?? "0";
        const since = Number(rawSince);

        if (
            typeof rawSince !== "string" ||
            !/^\d+$/.test(rawSince) ||
            !Number.isInteger(since) ||
            since > 2147483647
        ) {
            return res.status(400).json({
                error: "Invalid sequence number"
            });
        }

        const match = await pool.query(
            "SELECT id FROM matches WHERE id = $1",
            [req.params.id]
        );

        if (!match.rows.length) {
            return res.status(404).json({
                error: "Match not found"
            });
        }

        const result = await pool.query(
            `SELECT * FROM balls
             WHERE match_id = $1 AND seq > $2
             ORDER BY seq ASC`,
            [req.params.id, since]
        );

        res.json({
            balls: result.rows.map(formatBall)
        });

    } catch (error) {
        res.status(500).json({
            error: "Unable to fetch balls"
        });
    }
});

// ADMIN-ONLY SIMULATION
router.post(
    "/:id/simulate",
    requireAuth,
    requireAdmin,
    async (req, res) => {
        try {
            if (req.params.id !== "demo") {
                return res.status(404).json({
                    error: "Match not found"
                });
            }

            const ball = await simulateBall(req.params.id);

            res.json({ ball });

        } catch (error) {
            res.status(500).json({
                error: "Simulation failed"
            });
        }
    }
);

module.exports = router;