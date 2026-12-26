const WebSocket = require("ws");

const CLIENTS = 50;
const BALLS = 10;

const BASE_URL =
    process.env.TEST_BASE_URL || "http://localhost:5000";
async function calibrateClock() {
    let lower = -Infinity;
    let upper = Infinity;

    for (let i = 0; i < 8; i++) {
        const sent = Date.now();

        const response = await fetch(
            new URL("/api/time", BASE_URL),
            { cache: "no-store" }
        );

        if (!response.ok) {
            throw new Error("Clock calibration failed");
        }

        const data = await response.json();
        const received = Date.now();
        const serverTime = data.serverTimeMs;

        if (!Number.isFinite(serverTime)) {
            throw new Error("Invalid server timestamp");
        }

        lower = Math.max(lower, serverTime - received - 2);
        upper = Math.min(upper, serverTime - sent + 2);
    }

    if (lower > upper) {
        throw new Error("Inconsistent clock calibration");
    }

    console.log(`Clock offset bounds: ${lower} to ${upper} ms`);
    console.log(`Clock uncertainty: ${upper - lower} ms`);

    return upper;
}
async function runTest() {
    const clockOffsetUpperMs = await calibrateClock();

    const response = await fetch(
        new URL("/api/matches", BASE_URL)
    );
    if (!response.ok) {
        throw new Error("Match API unavailable");
    }

    const data = await response.json();

    const match = data.matches.find(
        item => item.id === "demo"
    );

    if (!match) {
        throw new Error("Demo match not found");
    }

    const baseline = Number(match.latestSeq);

    if (!Number.isInteger(baseline)) {
        throw new Error("Invalid starting sequence");
    }

    const url = new URL("/ws", BASE_URL);

    url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
    url.searchParams.set("matchId", "demo");
    url.searchParams.set("since", baseline);

    const clients = [];
    const deliveries = new Map();

    let startSeq = null;
    let finished = false;
    let resolveTest;
    let rejectTest;

    const completion = new Promise((resolve, reject) => {
        resolveTest = resolve;
        rejectTest = reject;
    });

    function fail(error) {
        if (finished) return;

        finished = true;
        rejectTest(error);
    }

    const timer = setTimeout(() => {
        fail(new Error("Test timed out after 60 seconds"));
    }, 60000);

    function checkCompletion() {
        if (startSeq === null || finished) return;

        for (
            let seq = startSeq + 1;
            seq <= startSeq + BALLS;
            seq++
        ) {
            if (deliveries.get(seq)?.size !== CLIENTS) {
                return;
            }
        }

        finished = true;
        resolveTest();
    }

    try {
        for (let id = 0; id < CLIENTS; id++) {
            const socket = new WebSocket(url);

            const client = {
                socket,
                id,
                lastSeq: baseline,
                ready: false
            };

            clients.push(client);

            socket.on("message", raw => {
                if (finished) return;

                try {
                    const message = JSON.parse(raw.toString());

                    if (message.type === "ready") {
                        client.ready = true;

                        if (
                            startSeq === null &&
                            clients.length === CLIENTS &&
                            clients.every(c => c.ready)
                        ) {
                            startSeq = Math.max(
                                ...clients.map(c => c.lastSeq)
                            );

                            console.log("50 clients connected");
                            console.log(
                                `Testing after sequence ${startSeq}`
                            );
                        }

                        return;
                    }

                    if (message.type !== "ball") return;

                    const seq = message.seq;

                    if (
                        !Number.isInteger(seq) ||
                        seq !== client.lastSeq + 1
                    ) {
                        return fail(new Error(
                            `Client ${id}: sequence gap or duplicate`
                        ));
                    }

                    client.lastSeq = seq;

                    if (
                        startSeq === null ||
                        seq <= startSeq ||
                        seq > startSeq + BALLS
                    ) {
                        return;
                    }

                    if (!deliveries.has(seq)) {
                        deliveries.set(seq, new Map());
                    }

                    const arrival = Date.now();

                    deliveries.get(seq).set(id, {
                        arrival,
                        age: arrival - Number(message.publishedAt) + clockOffsetUpperMs
                    });

                    if (deliveries.get(seq).size === CLIENTS) {
                        console.log(
                            `Ball #${seq}: received by 50/50 clients`
                        );
                    }

                    checkCompletion();

                } catch (error) {
                    fail(error);
                }
            });

            socket.on("error", fail);

            socket.on("close", () => {
                if (!finished) {
                    fail(new Error(
                        `Client ${id} disconnected early`
                    ));
                }
            });
        }

        await completion;

        let maximumSpread = 0;
        let maximumAge = 0;
        let validTimestamps = true;

        for (const records of deliveries.values()) {
            const arrivals = [...records.values()]
                .map(record => record.arrival);

            const spread =
                Math.max(...arrivals) - Math.min(...arrivals);

            maximumSpread = Math.max(maximumSpread, spread);

            for (const record of records.values()) {
                if (
                    !Number.isFinite(record.age) ||
                    record.age < 0
                ) {
                    validTimestamps = false;
                }

                maximumAge = Math.max(maximumAge, record.age);
            }
        }

        console.log("\n===== LOAD TEST RESULTS =====");
        console.log("Connected clients: 50");
        console.log("Tested deliveries: 10");
        console.log("Expected messages: 500");
        console.log("Received messages: 500");
        console.log("Missing messages: 0");
        console.log("Sequence errors: 0");
        console.log(`Maximum fan-out spread: ${maximumSpread} ms`);
        console.log(`Maximum timestamp age: ${maximumAge} ms`);

        if (!validTimestamps) {
            throw new Error(
                "Timestamp latency cannot be verified. Check clocks."
            );
        }

        if (maximumSpread > 1000 || maximumAge > 1000) {
            throw new Error("One-second latency target exceeded");
        }

        console.log("RESULT: PASS");

    } finally {
        clearTimeout(timer);

        for (const client of clients) {
            client.socket.terminate();
        }
    }
}

runTest().catch(error => {
    console.error("RESULT: FAIL");
    console.error(error);

    process.exitCode = 1;
});