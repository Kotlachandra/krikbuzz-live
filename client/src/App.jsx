import AskMatch from "./AskMatch";
import FanChat from "./FanChat";
import useLiveMatch from "./useLiveMatch";
import FanPanel from "./FanPanel";
import useAuth from "./useAuth";

function ballLabel(ball) {
    if (ball.is_wicket) return "W";
    if (!ball.is_legal) return "WD";
    return ball.runs;
}

function ballClass(ball) {
    if (ball.is_wicket) return "wicket";
    if (ball.runs === 4 || ball.runs === 6) return "boundary";
    return "";
}

function commentary(ball) {
    if (ball.commentary) return ball.commentary;

    if (ball.is_wicket) {
        return `${ball.bowler} dismisses ${ball.batter}.`;
    }

    if (!ball.is_legal) {
        return `Wide ball from ${ball.bowler}.`;
    }

    if (ball.runs === 0) {
        return `${ball.batter} plays a dot ball.`;
    }

    return `${ball.batter} scores ${ball.runs} run(s) off ${ball.bowler}.`;
}

export default function App() {
    const { match, balls, status, error, leaderboard } = useLiveMatch();
    const auth = useAuth();

    const recent = balls
        .filter(ball => ball.innings === match?.innings)
        .slice(-8);

    return (
        <>
            <header className="header">
                <div className="brand">
                    <span className="logo">K</span>
                    Krikbuzz <span>Live</span>
                </div>

                <div
                    className={`connection ${status === "Live" ? "online" : ""}`}
                    role="status"
                >
                    <span className="status-dot" />
                    {status}
                </div>
            </header>

            <main className="container">
                <div className="page-heading">
                    <div>
                        <p className="eyebrow">MATCH CENTRE</p>
                        <h1>Live cricket</h1>
                    </div>

                    <span className="demo-tag">
                        SIMULATED T20
                    </span>
                </div>

                {error && (
                    <div className="error" role="alert">
                        {error}
                    </div>
                )}

                {!match ? (
                    <section className="panel" role="status">
                        Loading live match...
                    </section>
                ) : (
                    <>
                        <section className="scoreboard">
                            <div className="match-header">
                                <span className="live-label">
                                    ● LIVE MATCH
                                </span>

                                <span>Innings {match.innings}</span>
                            </div>

                            <p className="teams">
                                {match.team1} vs {match.team2}
                            </p>

                            <h2>{match.batting_team}</h2>

                            <div className="score">
                                {match.score.runs}
                                <span>/{match.score.wickets}</span>
                            </div>

                            <div className="score-stats">
                                <div>
                                    <small>OVERS</small>
                                    <strong>
                                        {match.score.overs}
                                    </strong>
                                </div>

                                <div>
                                    <small>RUN RATE</small>
                                    <strong>
                                        {match.score.runRate.toFixed(2)}
                                    </strong>
                                </div>

                                <div>
                                    <small>DELIVERY</small>
                                    <strong>
                                        #{match.latestSeq}
                                    </strong>
                                </div>
                            </div>

                            <div className="recent">
                                <small>RECENT DELIVERIES</small>

                                <div className="ball-list">
                                    {recent.length === 0 ? (
                                        <p>Waiting for delivery...</p>
                                    ) : (
                                        recent.map(ball => (
                                            <span
                                                key={ball.seq}
                                                className={`ball ${ballClass(ball)}`}
                                            >
                                                {ballLabel(ball)}
                                            </span>
                                        ))
                                    )}
                                </div>
                            </div>
                        </section>
                        <FanPanel
    auth={auth}
    match={match}
    balls={balls}
    status={status}
    leaderboard={leaderboard}
/>
<FanChat auth={auth} status={status} />

<AskMatch />

<section className="panel">
    <div className="panel-heading">
        <h2>Ball-by-ball feed</h2>
                                <span>{status}</span>
                            </div>

                            {balls.length === 0 && (
                                <p>Waiting for match events...</p>
                            )}

                            <ol className="feed">
                                {[...balls].reverse().map(ball => (
                                    <li key={ball.seq}>
                                        <span className={`ball ${ballClass(ball)}`}>
                                            {ballLabel(ball)}
                                        </span>

                                        <div className="delivery">
                                            <strong>
                                                {ball.commentary_source === "ai" && (
    <span className="ai-commentary-label">AI · </span>
)}
{commentary(ball)}
                                            </strong>

                                            <small>
                                                Innings {ball.innings} ·
                                                Over {ball.score.overs}
                                            </small>
                                        </div>

                                        <span className="sequence">
                                            #{ball.seq}
                                        </span>
                                    </li>
                                ))}
                            </ol>
                        </section>
                    </>
                )}
            </main>
        </>
    );
}