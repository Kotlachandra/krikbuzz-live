const { WebSocketServer, WebSocket } = require("ws");
const pool = require("./db");
const { events, formatBall } = require("./simulator");

const clients = new Map();

function send(socket, message) {
    if (socket.readyState !== WebSocket.OPEN) {
        return false;
    }

    if (socket.bufferedAmount > 2 * 1024 * 1024) {
        socket.terminate();
        return false;
    }

    try {
        socket.send(JSON.stringify(message));
        return true;
    } catch {
        socket.terminate();
        return false;
    }
}

function sendBall(socket, state, ball) {
    if (ball.seq <= state.lastSeq) return true;

    if (ball.seq !== state.lastSeq + 1) {
        socket.terminate();
        return false;
    }

    if (!send(socket, ball)) return false;

    state.lastSeq = ball.seq;
    return true;
}

function broadcast(matchId, message) {
    for (const [socket, state] of clients) {
        if (state.matchId !== matchId) continue;

        if (message.type === "ball") {
            if (state.replaying) {
                state.pending.push(message);
            } else {
                sendBall(socket, state, message);
            }
        } else if (!state.replaying) {
            send(socket, message);
        }
    }
}

function setupWebSocket(server) {
    const wss = new WebSocketServer({
        server,
        path: "/ws",
        maxPayload: 1024
    });

    wss.on("connection", async (socket, request) => {
        socket.on("error", () => {});
        socket.on("close", () => clients.delete(socket));

        socket.isAlive = true;

        socket.on("pong", () => {
            socket.isAlive = true;
        });

        const url = new URL(
            request.url,
            "http://localhost"
        );

        const matchId = url.searchParams.get("matchId");
        const rawSince = url.searchParams.get("since") ?? "0";
        const since = Number(rawSince);

        if (
            !matchId ||
            !/^\d+$/.test(rawSince) ||
            !Number.isInteger(since) ||
            since > 2147483647
        ) {
            socket.close(1008, "Invalid parameters");
            return;
        }

        const state = {
            matchId,
            lastSeq: since,
            replaying: true,
            pending: []
        };

        clients.set(socket, state);

        try {
            const result = await pool.query(
                `SELECT next_seq - 1 AS latest
                 FROM matches WHERE id = $1`,
                [matchId]
            );

            if (!result.rows.length) {
                socket.close(1008, "Match not found");
                return;
            }

            const latest = result.rows[0].latest;

            if (since > latest) {
                socket.close(1008, "Invalid sequence");
                return;
            }

            // Replay stored balls in ordered batches
            while (state.lastSeq < latest) {
                if (socket.readyState !== WebSocket.OPEN) {
                    return;
                }

                const missed = await pool.query(
                    `SELECT * FROM balls
                     WHERE match_id = $1
                     AND seq > $2 AND seq <= $3
                     ORDER BY seq ASC
                     LIMIT 500`,
                    [matchId, state.lastSeq, latest]
                );

                if (!missed.rows.length) {
                    socket.terminate();
                    return;
                }

                for (const row of missed.rows) {
                    if (!sendBall(socket, state, formatBall(row))) {
                        return;
                    }
                }
            }

            // Deliver balls generated during replay
            state.pending.sort((a, b) => a.seq - b.seq);

            for (const ball of state.pending) {
                if (!sendBall(socket, state, ball)) return;
            }

            state.pending = [];
            state.replaying = false;

            send(socket, {
                type: "ready",
                lastSeq: state.lastSeq
            });

        } catch (error) {
            socket.close(1011, "Replay failed");
        }
    });

    const handleBall = ball => {
        broadcast(ball.match_id, ball);
    };

    events.on("ball", handleBall);

    // Detect disconnected clients
    const heartbeat = setInterval(() => {
        for (const socket of wss.clients) {
            if (!socket.isAlive) {
                socket.terminate();
                continue;
            }

            socket.isAlive = false;
            socket.ping();
        }
    }, 30000);

    wss.on("close", () => {
        clearInterval(heartbeat);
        events.off("ball", handleBall);
    });

    console.log("WebSocket hub initialized on /ws");

    return wss;
}

module.exports = {
    setupWebSocket,
    broadcast
};