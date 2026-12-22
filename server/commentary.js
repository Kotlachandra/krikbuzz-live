const pool = require("./db");
const { generateAI } = require("./ai");
const { broadcast } = require("./websocket");

const mode = process.env.COMMENTARY_MODE || "demo";

let activeRequests = 0;
let demoAttempts = 0;
let lastRequest = 0;
let retryAfter = 0;

// Construct fact-safe commentary options
function commentaryOptions(ball) {
    const batter = ball.batter;
    const bowler = ball.bowler;
    const runs = Number(ball.runs);

    if (ball.is_wicket) {
        return [
            `Wicket! ${bowler} dismisses ${batter}.`,
            `${batter} is out! A wicket for ${bowler}.`,
            `${bowler} strikes, dismissing ${batter}!`
        ];
    }

    if (!ball.is_legal) {
        return [
            `Wide from ${bowler}! ${runs} extra run(s).`,
            `${bowler} concedes ${runs} extra run(s).`,
            `An illegal delivery adds ${runs} run(s).`
        ];
    }

    if (runs === 0) {
        return [
            `Dot ball! No run for ${batter}.`,
            `${bowler} keeps ${batter} scoreless on this ball.`,
            `${batter} gets no run off ${bowler}.`
        ];
    }

    if (runs === 6) {
        return [
            `Six! ${batter} takes six runs off ${bowler}.`,
            `${batter} adds six runs to the total!`,
            `A six-run delivery for ${batter}!`
        ];
    }

    if (runs === 4) {
        return [
            `Four! ${batter} scores four off ${bowler}.`,
            `${batter} adds four runs!`,
            `Four more runs for ${batter}.`
        ];
    }

    return [
        `${batter} scores ${runs} run(s) off ${bowler}.`,
        `${runs} run(s) added by ${batter}.`,
        `${batter} takes ${runs} run(s).`
    ];
}

// Protect the AI service from excessive requests
function canUseAI() {
    const now = Date.now();

    if (now < retryAfter || activeRequests >= 4) {
        return false;
    }

    if (mode === "all") return true;

    if (mode !== "demo") return false;

    return demoAttempts < 10 &&
        now - lastRequest >= 12000;
}

async function writeCommentary(ball) {
    const options = commentaryOptions(ball);

    let commentary = options[ball.seq % options.length];
    let source = "fallback";

    if (canUseAI()) {
        activeRequests++;
        demoAttempts++;
        lastRequest = Date.now();

        try {
            const schema = {
                type: "object",
                properties: {
                    commentary: {
                        type: "string",
                        enum: options
                    }
                },
                required: ["commentary"],
                additionalProperties: false
            };

            const result = await generateAI(
                `You are a cricket commentator.
                Select one engaging commentary line
                using only the supplied ball facts.
                Never invent match statistics,
                player names or delivery details.`,
                JSON.stringify({
                    seq: ball.seq,
                    batter: ball.batter,
                    bowler: ball.bowler,
                    runs: ball.runs,
                    isWicket: ball.is_wicket,
                    isLegal: ball.is_legal,
                    options
                }),
                schema
            );

            if (options.includes(result.commentary)) {
                commentary = result.commentary;
                source = "ai";
            }

        } catch (error) {
            console.error(
                "AI commentary unavailable:",
                error.message
            );

            retryAfter = Date.now() + 60000;

        } finally {
            activeRequests--;
        }
    }

    await pool.query(
        `UPDATE balls
         SET commentary = $1,
             commentary_source = $2
         WHERE match_id = $3 AND seq = $4`,
        [
            commentary,
            source,
            ball.match_id,
            ball.seq
        ]
    );

    broadcast(ball.match_id, {
        type: "commentary",
        seq: ball.seq,
        commentary,
        source
    });
}

module.exports = { writeCommentary };