import { useEffect, useState } from "react";

export default function useLiveMatch() {
    const [match, setMatch] = useState(null);
    const [balls, setBalls] = useState([]);
    const [status, setStatus] = useState("Connecting");
    const [error, setError] = useState("");
    const [leaderboard, setLeaderboard] = useState(null);

    useEffect(() => {
        let socket;
        let retryTimer;
        let stopped = false;
        let initialized = false;
        let lastSeq = 0;
        let attempts = 0;
        let leaderboardVersion = 0;

        const controller = new AbortController();

        async function getJSON(path) {
            const response = await fetch(path, {
                signal: controller.signal
            });

            if (!response.ok) {
                throw new Error("Unable to load data");
            }

            return response.json();
        }

        function refreshLeaderboard() {
            const version = ++leaderboardVersion;

            getJSON("/api/matches/demo/leaderboard")
                .then(data => {
                    if (
                        !stopped &&
                        version === leaderboardVersion
                    ) {
                        setLeaderboard(data.leaderboard);
                    }
                })
                .catch(console.error);
        }

        function applyBall(ball) {
            if (ball.seq <= lastSeq) return true;

            if (ball.seq !== lastSeq + 1) return false;

            lastSeq = ball.seq;

            setMatch(previous => ({
                ...previous,
                innings: ball.innings,
                batting_team: ball.innings % 2 === 1
                    ? previous.team1
                    : previous.team2,
                score: ball.score,
                latestSeq: ball.seq,
                legal_balls: ball.legal_balls_after
            }));

            setBalls(previous =>
                [...previous, ball].slice(-40)
            );

            return true;
        }

        function retry() {
            if (stopped || retryTimer) return;

            setStatus("Reconnecting");

            const delay = Math.min(
                1000 * 2 ** attempts++,
                5000
            );

            retryTimer = setTimeout(() => {
                retryTimer = null;

                if (initialized) connect();
                else initialize();
            }, delay);
        }

        function connect() {
            if (stopped) return;

            const protocol =
                window.location.protocol === "https:"
                    ? "wss:"
                    : "ws:";

            const current = new WebSocket(
                `${protocol}//${window.location.host}/ws?matchId=demo&since=${lastSeq}`
            );

            socket = current;

            current.onopen = () => {
                if (!stopped) setStatus("Catching up");
            };

            current.onmessage = event => {
                if (stopped || socket !== current) return;

                try {
                    const message = JSON.parse(event.data);
                    if (message.type === "chat") {
    window.dispatchEvent(
        new CustomEvent("krikbuzz:chat", {
            detail: message.message
        })
    );

    return;
}
if (message.type === "commentary") {
    setBalls(current =>
        current.map(ball =>
            Number(ball.seq) === Number(message.seq)
                ? {
                    ...ball,
                    commentary: message.commentary,
                    commentary_source: message.source
                }
                : ball
        )
    );

    return;
}
                    if (message.type === "ball") {
                        if (!applyBall(message)) {
                            current.close();
                        }
                    }

                    if (message.type === "leaderboard") {
                        leaderboardVersion++;
                        setLeaderboard(message.leaderboard);
                    }

                    if (message.type === "ready") {
                        setStatus("Live");
                        setError("");
                        attempts = 0;

                        refreshLeaderboard();
                    }

                } catch {
                    current.close();
                }
            };

            current.onerror = () => current.close();

            current.onclose = () => {
                if (socket === current) retry();
            };
        }

        async function initialize() {
            try {
                const data = await getJSON("/api/matches");

                const demo = data.matches.find(
                    item => item.id === "demo"
                );

                if (!demo) {
                    throw new Error("Demo match not found");
                }

                const recent = await getJSON(
                    `/api/matches/demo/balls?since=${Math.max(0, demo.latestSeq - 30)}`
                );

                if (stopped) return;

                lastSeq = demo.latestSeq;
                setMatch(demo);

                setBalls(
                    recent.balls
                        .filter(ball => ball.seq <= lastSeq)
                        .slice(-40)
                );

                for (const ball of recent.balls) {
                    if (ball.seq > lastSeq) {
                        if (!applyBall(ball)) {
                            throw new Error("Missing delivery");
                        }
                    }
                }

                initialized = true;

                refreshLeaderboard();
                connect();

            } catch {
                if (stopped) return;

                setError("Match unavailable. Retrying...");
                retry();
            }
        }

        initialize();

        return () => {
            stopped = true;
            controller.abort();
            clearTimeout(retryTimer);
            socket?.close();
        };
    }, []);

    return {
        match,
        balls,
        status,
        error,
        leaderboard
    };
}