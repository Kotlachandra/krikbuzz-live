import { useEffect, useState } from "react";
import { api } from "./useAuth";

function AuthForm({ auth }) {
    const [mode, setMode] = useState("signup");
    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");

    async function submit(event) {
        event.preventDefault();

        const success = await auth.authenticate(mode, {
            name,
            email,
            password
        });

        if (success) setPassword("");
    }

    if (auth.user) {
        return (
            <section className="panel fan-panel">
                <h2>Welcome, {auth.user.name}</h2>
                <p>Role: {auth.user.role}</p>
                <button onClick={auth.logout}>
                    Log out
                </button>
            </section>
        );
    }

    return (
        <section className="panel fan-panel">
            <h2>
                {mode === "signup" ? "Join the match" : "Log in"}
            </h2>

            <form onSubmit={submit}>
                {mode === "signup" && (
                    <label>
                        Name
                        <input
                            value={name}
                            onChange={e => setName(e.target.value)}
                            autoComplete="name"
                            required
                        />
                    </label>
                )}

                <label>
                    Email
                    <input
                        type="email"
                        value={email}
                        onChange={e => setEmail(e.target.value)}
                        autoComplete="email"
                        required
                    />
                </label>

                <label>
                    Password
                    <input
                        type="password"
                        value={password}
                        onChange={e => setPassword(e.target.value)}
                        minLength={8}
                        autoComplete={
                            mode === "signup"
                                ? "new-password"
                                : "current-password"
                        }
                        required
                    />
                </label>

                {auth.error && (
                    <p className="error" role="alert">
                        {auth.error}
                    </p>
                )}

                <button disabled={auth.busy}>
                    {auth.busy
                        ? "Please wait..."
                        : mode === "signup"
                            ? "Create account"
                            : "Log in"}
                </button>
            </form>

            <button
                className="secondary-button"
                onClick={() =>
                    setMode(mode === "signup" ? "login" : "signup")
                }
            >
                {mode === "signup"
                    ? "Already registered? Log in"
                    : "New user? Sign up"}
            </button>
        </section>
    );
}

function Predictions({ auth, match, balls, status }) {
    const [data, setData] = useState(null);
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState("");
    const [revision, setRevision] = useState(0);

    const token = auth.token;

    const currentOver = Math.floor(match.legal_balls / 6) + 1;
    const latest = balls[balls.length - 1];

    const started =
        latest?.innings === match.innings &&
        latest?.over === currentOver;

    const windowKey =
        `${match.innings}:${currentOver}:${started}:${latest?.innings_ended}`;

    useEffect(() => {
        if (!token || status !== "Live") return;

        const controller = new AbortController();

        api("/api/matches/demo/predictions", {
            token,
            signal: controller.signal
        }).then(result => {
            setData({ ...result, token });
        }).catch(error => {
            if (error.name !== "AbortError") {
                setMessage(error.message);
            }
        });

        return () => controller.abort();

    }, [token, windowKey, revision, status]);

    const active = data?.token === token ? data : null;
    const predictionWindow = active?.window;
    const history = active?.predictions || [];

    const existing = history.find(item =>
        item.innings === predictionWindow?.innings &&
        item.over_number === predictionWindow?.over
    );

    async function predict(bucket) {
        if (!predictionWindow || busy || existing) return;

        setBusy(true);
        setMessage("");

        try {
            const result = await api(
                "/api/matches/demo/predictions",
                {
                    token,
                    method: "POST",
                    body: {
                        innings: predictionWindow.innings,
                        over: predictionWindow.over,
                        bucket
                    }
                }
            );

            setData(previous => ({
                ...previous,
                predictions: [
                    result.prediction,
                    ...(previous?.predictions || [])
                ]
            }));

            setMessage("Prediction submitted successfully!");

        } catch (error) {
            setMessage(error.message);
        } finally {
            setBusy(false);
            setRevision(value => value + 1);
        }
    }

    return (
        <section className="panel fan-panel">
            <h2>Next-over prediction</h2>

            {!auth.user ? (
                <p>Sign up or log in to submit a prediction.</p>
            ) : !predictionWindow ? (
                <p>Loading prediction window...</p>
            ) : predictionWindow.over === null ? (
                <p>Waiting for the next innings.</p>
            ) : (
                <>
                    <p>
                        Innings {predictionWindow.innings} ·
                        Over {predictionWindow.over}
                    </p>

                    <div className="prediction-options">
                        {["0-5", "6-10", "11+"].map(bucket => (
                            <button
                                key={bucket}
                                disabled={
                                    busy ||
                                    Boolean(existing) ||
                                    status !== "Live"
                                }
                                className={
                                    existing?.bucket === bucket
                                        ? "selected-bucket"
                                        : ""
                                }
                                onClick={() => predict(bucket)}
                            >
                                {bucket}
                                <small>Runs</small>
                            </button>
                        ))}
                    </div>

                    {existing && (
                        <p>
                            Prediction locked: {existing.bucket}
                        </p>
                    )}
                </>
            )}

            {message && <p role="status">{message}</p>}

            {auth.user && history.length > 0 && (
                <div className="prediction-history">
                    <h3>Your recent predictions</h3>

                    {history.slice(0, 5).map(item => (
                        <div
                            className="ranking-row"
                            key={`${item.innings}-${item.over_number}`}
                        >
                            <span>
                                Inn {item.innings} ·
                                Over {item.over_number}
                            </span>

                            <span>{item.bucket}</span>

                            <strong>
                                {item.voided
                                    ? "Void"
                                    : item.points === null
                                        ? "Pending"
                                        : `${item.points} pts`}
                            </strong>
                        </div>
                    ))}
                </div>
            )}
        </section>
    );
}

function Leaderboard({ leaderboard }) {
    return (
        <section className="panel fan-panel">
            <h2>Live leaderboard</h2>

            {!leaderboard ? (
                <p>Loading leaderboard...</p>
            ) : leaderboard.length === 0 ? (
                <p>No predictions yet. Be the first!</p>
            ) : (
                leaderboard.map(player => (
                    <div
                        className="ranking-row"
                        key={player.userId}
                    >
                        <span>#{player.rank}</span>
                        <strong>{player.name}</strong>
                        <span className="points">
                            {player.points} pts
                        </span>
                    </div>
                ))
            )}
        </section>
    );
}

export default function FanPanel({
    auth,
    match,
    balls,
    status,
    leaderboard
}) {
    return (
        <div className="fan-grid">
            <div>
                <AuthForm auth={auth} />

                <Predictions
                    auth={auth}
                    match={match}
                    balls={balls}
                    status={status}
                />
            </div>

            <Leaderboard leaderboard={leaderboard} />
        </div>
    );
}