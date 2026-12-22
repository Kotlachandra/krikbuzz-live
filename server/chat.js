const express = require("express");
const pool = require("./db");
const { requireAuth } = require("./auth");
const { moderateChat } = require("./ai");
const { broadcast } = require("./websocket");

const router = express.Router();
const rateLimits = new Map();

const WINDOW_MS = 10000;
const MAX_MESSAGES = 5;

// Remove expired rate-limit records
setInterval(() => {
    const now = Date.now();

    for (const [id, times] of rateLimits) {
        const recent = times.filter(
            time => now - time < WINDOW_MS
        );

        if (recent.length) {
            rateLimits.set(id, recent);
        } else {
            rateLimits.delete(id);
        }
    }
}, 60000).unref();

// Get recent chat messages
router.get("/:id/chat", async (req, res) => {
    try {
        const match = await pool.query(
            "SELECT id FROM matches WHERE id = $1",
            [req.params.id]
        );

        if (!match.rowCount) {
            return res.status(404).json({
                error: "Match not found"
            });
        }

        const result = await pool.query(
            `SELECT c.*, u.name
             FROM chat_messages c
             JOIN users u ON u.id = c.user_id
             WHERE c.match_id = $1
             ORDER BY c.id DESC
             LIMIT 50`,
            [req.params.id]
        );

        res.json({
            messages: result.rows.reverse()
        });

    } catch (error) {
        console.error("Chat history:", error.message);

        res.status(500).json({
            error: "Unable to load chat"
        });
    }
});

// Send a chat message
router.post("/:id/chat", requireAuth, async (req, res) => {
    try {
        const matchId = req.params.id;
        const userId = String(req.user.id);

        const text = typeof req.body?.text === "string"
            ? req.body.text.trim()
            : "";

        if (!text || text.length > 500) {
            return res.status(400).json({
                error: "Enter a message between 1 and 500 characters"
            });
        }

        // Rate limiting
        const now = Date.now();

        const recent = (rateLimits.get(userId) || [])
            .filter(time => now - time < WINDOW_MS);

        if (recent.length >= MAX_MESSAGES) {
            res.set(
                "Retry-After",
                String(Math.ceil(
                    (recent[0] + WINDOW_MS - now) / 1000
                ))
            );

            return res.status(429).json({
                error: "Maximum 5 messages per 10 seconds"
            });
        }

        recent.push(now);
        rateLimits.set(userId, recent);

        // Check whether match exists
        const match = await pool.query(
            "SELECT id FROM matches WHERE id = $1",
            [matchId]
        );

        if (!match.rowCount) {
            return res.status(404).json({
                error: "Match not found"
            });
        }

        // AI moderation
        let allowed;

        try {
            allowed = await moderateChat(text);
        } catch (error) {
            console.error("Moderation error:", error.message);

            return res.status(503).json({
                error: "AI moderation temporarily unavailable"
            });
        }

        if (!allowed) {
            return res.status(422).json({
                error: "Message blocked by AI moderation"
            });
        }

        // Save approved message
        const result = await pool.query(
            `WITH saved AS (
                INSERT INTO chat_messages
                    (match_id, user_id, text)
                VALUES ($1, $2, $3)
                RETURNING *
             )
             SELECT saved.*, users.name
             FROM saved
             JOIN users ON users.id = saved.user_id`,
            [matchId, userId, text]
        );

        const message = result.rows[0];

        // Broadcast message to connected fans
        broadcast(matchId, {
            type: "chat",
            message
        });

        res.status(201).json({ message });

    } catch (error) {
        console.error("Chat error:", error.message);

        res.status(500).json({
            error: "Unable to send message"
        });
    }
});

module.exports = router;