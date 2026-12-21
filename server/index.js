const http = require("http");
const { setupWebSocket } = require("./websocket");
const express = require("express");
const cors = require("cors");
const auth = require("./auth");
const matches = require("./matches");
const { simulateBall } = require("./simulator");

const app = express();

app.use(cors());
app.use(express.json({ limit: "16kb" }));

app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
});

app.use("/api/auth", auth.router);
app.use("/api/matches", matches);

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

const server = http.createServer(app);

setupWebSocket(server);

server.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);

    tick();
    setInterval(tick, 2500);
});