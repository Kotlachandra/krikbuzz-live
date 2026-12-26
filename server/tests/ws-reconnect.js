const WebSocket = require("ws");
const assert = require("node:assert/strict");

const BASE_URL =
    process.env.TEST_BASE_URL || "http://localhost:5000";

const delay = ms =>
    new Promise(resolve => setTimeout(resolve, ms));

function readSession(since, liveCount) {
    return new Promise((resolve, reject) => {
        const url = new URL("/ws", BASE_URL);

        url.protocol =
            url.protocol === "https:" ? "wss:" : "ws:";

        url.searchParams.set("matchId", "demo");
        url.searchParams.set("since", since);

        const socket = new WebSocket(url);

        let lastSeq = since;
        let ready = false;
        let finished = false;

        const replay = [];
        const live = [];

        const timer = setTimeout(() => {
            finish(new Error("WebSocket test timed out"));
        }, 30000);

        function finish(error) {
            if (finished) return;

            finished = true;
            clearTimeout(timer);

            socket.terminate();

            if (error) {
                reject(error);
            } else {
                resolve({ lastSeq, replay, live });
            }
        }

        socket.on("message", raw => {
            if (finished) return;

            try {
                const message = JSON.parse(raw.toString());

                if (message.type === "ready") {
                    ready = true;
                    return;
                }

                if (message.type !== "ball") return;

                assert.equal(
                    message.seq,
                    lastSeq + 1,
                    "Missing, duplicate or out-of-order ball"
                );

                lastSeq = message.seq;

                if (ready) {
                    live.push(lastSeq);

                    console.log(`Live ball #${lastSeq}`);
                } else {
                    replay.push(lastSeq);

                    console.log(`Replayed ball #${lastSeq}`);
                }

                if (live.length >= liveCount) {
                    finish();
                }

            } catch (error) {
                finish(error);
            }
        });

        socket.on("error", finish);

        socket.on("close", () => {
            if (!finished) {
                finish(new Error("Unexpected disconnect"));
            }
        });
    });
}

async function runTest() {
    console.log("Starting reconnect test...\n");

    const response = await fetch(
        new URL("/api/matches", BASE_URL)
    );

    assert(response.ok, "Match API unavailable");

    const data = await response.json();

    const match = data.matches.find(
        item => item.id === "demo"
    );

    assert(match, "Demo match not found");

    const startingSeq = Number(match.latestSeq);

    assert(Number.isInteger(startingSeq));

    // Connect and receive three live balls
    const first = await readSession(startingSeq, 3);

    const lastSeen = first.lastSeq;

    console.log(`\nDisconnected at ball #${lastSeen}`);
    console.log("Simulating network loss for 12 seconds...");

    await delay(12000);

    // Find the balls missed during disconnection
    const missedResponse = await fetch(
        new URL(
            `/api/matches/demo/balls?since=${lastSeen}`,
            BASE_URL
        )
    );

    assert(missedResponse.ok, "Replay API failed");

    const missedData = await missedResponse.json();

    const missed = missedData.balls.map(ball => ball.seq);

    assert(missed.length > 0, "No missed balls to test");

    console.log(`Missed balls: ${missed.join(", ")}`);

    // Reconnect using the last received sequence
    console.log(`Reconnecting with since=${lastSeen}\n`);

    const second = await readSession(lastSeen, 2);

    assert.deepEqual(
        second.replay.slice(0, missed.length),
        missed,
        "Not all missed balls were replayed before live delivery"
    );

    console.log("\n===== RECONNECT TEST RESULTS =====");
    console.log(`Last received before disconnect: ${lastSeen}`);
    console.log(`Expected missed balls: ${missed.length}`);
    console.log(`Replayed balls: ${second.replay.length}`);
    console.log(`New live balls: ${second.live.length}`);
    console.log("Missing or duplicate balls: 0");
    console.log("Replay order: Correct");
    console.log("RESULT: PASS");
}

runTest().catch(error => {
    console.error("RESULT: FAIL");
    console.error(error.message);

    process.exitCode = 1;
});