const chat = require("./chat");
const http = require("http");
const express = require("express");
const cors = require("cors");
const auth = require("./auth");
const matches = require("./matches");
const ask = require("./ask");
const { writeCommentary } = require("./commentary");

const {
    router: predictions,
    getLeaderboard
} = require("./predictions");

const {
    setupWebSocket,
    broadcast
} = require("./websocket");

const {
    simulateBall,
    events
} = require("./simulator");

const app = express();

app.use(cors());
app.use(express.json({ limit: "16kb" }));

app.get("/api/health", (req, res) => {
    
    res.json({ status: "ok" });
});
app.get("/api/time", (req, res) => {
    res.set("Cache-Control", "no-store");
    res.json({
        serverTimeMs: Date.now()
    });
});

app.use("/api/auth", auth.router);
app.use("/api/matches", matches);
app.use("/api/matches", predictions);
app.use("/api/matches", chat);
app.use("/api/matches", ask);

const PORT = process.env.PORT || 5000;

let running = false;

async function tick() {
    if (running) return;

    running = true;

    try {
        const ball = await simulateBall("demo");

        if (process.env.NODE_ENV !== "production") {
            console.log(
                `Ball #${ball.seq} | Score: ${ball.score.runs}/${ball.score.wickets} | Overs: ${ball.score.overs}`
            );
        }

    } catch (error) {
        console.error("Simulator error:", error.message);
    } finally {
        running = false;
    }
}
const clientBuild = require("node:path").join(
  __dirname,
  "../client/dist"
);

app.use(express.static(clientBuild));
const server = http.createServer(app);

setupWebSocket(server);
events.on("ball", ball => {
    writeCommentary(ball).catch(error => {
        console.error("Commentary error:", error.message);
    });
});

events.on("ball", ball => {
    if (
        ball.innings_ended ||
        (ball.is_legal && ball.legal_balls_after % 6 === 0)
    ) {
        getLeaderboard(ball.match_id)
            .then(leaderboard => {
                broadcast(ball.match_id, {
                    type: "leaderboard",
                    leaderboard
                });
            })
            .catch(error => {
                console.error(
                    "Leaderboard error:", error.message
                );
            });
    }
});

server.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);

    tick();
    setInterval(tick, 2500);
});