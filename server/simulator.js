const { scoreOver } = require("./prediction-scoring");
const pool = require("./db");
const { EventEmitter } = require("events");

const events = new EventEmitter();

const teams = {
    "Mumbai Meteors": [
        "Arjun", "Rohan", "Vikram", "Aditya",
        "Rahul", "Karan", "Dev", "Aman",
        "Yash", "Nikhil", "Varun"
    ],
    "Punjab Falcons": [
        "Kabir", "Harsh", "Aryan", "Sahil",
        "Raj", "Ishaan", "Manav", "Tushar",
        "Ravi", "Kunal", "Dhruv"
    ]
};

const outcomes = [
    0, 0, 0, 1, 1, 1, 1, 2, 2,
    3, 4, 4, 6, "W", "WD"
];

function formatBall(ball) {
    const legal = ball.legal_balls_after;

    return {
        ...ball,
        type: "ball",
        over: ball.over_number,
        score: {
            runs: ball.score_runs,
            wickets: ball.score_wickets,
            overs: `${Math.floor(legal / 6)}.${legal % 6}`,
            runRate: legal
                ? Number((ball.score_runs * 6 / legal).toFixed(2))
                : 0
        }
    };
}

async function generateBall(matchId) {
    const db = await pool.connect();

    try {
        await db.query("BEGIN");

        const matchResult = await db.query(
            "SELECT * FROM matches WHERE id = $1 FOR UPDATE",
            [matchId]
        );

        const match = matchResult.rows[0];

        if (!match) {
            throw new Error("Match not found");
        }

        const inningsResult = await db.query(
            `SELECT * FROM innings
             WHERE match_id = $1 AND innings = $2`,
            [matchId, match.current_innings]
        );

        const innings = inningsResult.rows[0];

        const battingTeam = innings.batting_team;
        const bowlingTeam = battingTeam === match.team1
            ? match.team2
            : match.team1;

        let striker = innings.striker_index;
        let nonStriker = innings.non_striker_index;
        let nextBatter = innings.next_batter_index;

        const over = Math.floor(innings.legal_balls / 6) + 1;

        const batter = teams[battingTeam][striker];
        const bowler = teams[bowlingTeam][6 + (over - 1) % 5];

        const outcome = outcomes[
            Math.floor(Math.random() * outcomes.length)
        ];

        const isLegal = outcome !== "WD";
        const isWicket = outcome === "W";

        const batterRuns = isLegal && !isWicket
            ? outcome
            : 0;

        const extras = isLegal ? 0 : 1;
        const deliveryRuns = batterRuns + extras;

        const runs = innings.runs + deliveryRuns;
        const wickets = innings.wickets + Number(isWicket);
        const legalBalls = innings.legal_balls + Number(isLegal);

        const finished =
            wickets >= 10 ||
            legalBalls >= 120 ||
            (innings.target !== null && runs >= innings.target);

        if (!finished) {
            if (isWicket) {
                striker = nextBatter++;
            } else if (batterRuns % 2 === 1) {
                [striker, nonStriker] = [nonStriker, striker];
            }

            if (isLegal && legalBalls % 6 === 0) {
                [striker, nonStriker] = [nonStriker, striker];
            }
        }

        const result = await db.query(
            `INSERT INTO balls (
                match_id, seq, innings, over_number,
                batter, bowler, runs, batter_runs,
                extras, is_legal, is_wicket,
                score_runs, score_wickets,
                legal_balls_after, innings_ended
             ) VALUES (
                $1,$2,$3,$4,$5,$6,$7,$8,
                $9,$10,$11,$12,$13,$14,$15
             ) RETURNING *`,
            [
                matchId, match.next_seq,
                match.current_innings, over,
                batter, bowler, deliveryRuns,
                batterRuns, extras, isLegal,
                isWicket, runs, wickets,
                legalBalls, finished
            ]
        );

        await db.query(
            `UPDATE innings SET
                runs = $3,
                wickets = $4,
                legal_balls = $5,
                striker_index = $6,
                non_striker_index = $7,
                next_batter_index = $8,
                finished_at = CASE
                    WHEN $9::boolean THEN NOW()
                    ELSE finished_at
                END
             WHERE match_id = $1 AND innings = $2`,
            [
                matchId, match.current_innings,
                runs, wickets, legalBalls,
                striker, nonStriker, nextBatter,
                finished
            ]
        );
        if (finished || (isLegal && legalBalls % 6 === 0)) {
    await scoreOver(
        db,
        matchId,
        match.current_innings,
        over
    );
}

if (finished) {
    await db.query(
        `UPDATE predictions SET voided = TRUE
         WHERE match_id = $1
         AND innings = $2
         AND over_number > $3
         AND points IS NULL`,
        [matchId, match.current_innings, over]
    );
}

        let currentInnings = match.current_innings;

        if (finished) {
            currentInnings += 1;

            const target = match.current_innings % 2 === 1
                ? runs + 1
                : null;

            await db.query(
                `INSERT INTO innings
                (match_id, innings, batting_team, target)
                VALUES ($1, $2, $3, $4)`,
                [matchId, currentInnings, bowlingTeam, target]
            );
        }

        await db.query(
            `UPDATE matches SET
             next_seq = next_seq + 1,
             current_innings = $2
             WHERE id = $1`,
            [matchId, currentInnings]
        );

        await db.query("COMMIT");

        return formatBall(result.rows[0]);

    } catch (error) {
        await db.query("ROLLBACK");
        throw error;
    } finally {
        db.release();
    }
}

let queue = Promise.resolve();

function simulateBall(matchId = "demo") {
    const task = queue.then(async () => {
        const ball = await generateBall(matchId);
        ball.publishedAt = Date.now();
        events.emit("ball", ball);
        return ball;
    });

    queue = task.catch(() => {});

    return task;
}

module.exports = {
    simulateBall,
    formatBall,
    events
};