function bucketForRuns(runs) {
    if (runs <= 5) return "0-5";
    if (runs <= 10) return "6-10";
    return "11+";
}

async function scoreOver(db, matchId, innings, over) {
    const result = await db.query(
        `SELECT COALESCE(SUM(runs), 0)::integer AS total
         FROM balls
         WHERE match_id = $1
         AND innings = $2
         AND over_number = $3`,
        [matchId, innings, over]
    );

    const runs = result.rows[0].total;
    const actualBucket = bucketForRuns(runs);

    const buckets = ["0-5", "6-10", "11+"];
    const actualIndex = buckets.indexOf(actualBucket);

    await db.query(
        `UPDATE predictions
         SET points = CASE
             WHEN bucket = $4 THEN 10
             WHEN ABS(
                 CASE bucket
                     WHEN '0-5' THEN 0
                     WHEN '6-10' THEN 1
                     ELSE 2
                 END - $5::integer
             ) = 1 THEN 3
             ELSE 0
         END
         WHERE match_id = $1
         AND innings = $2
         AND over_number = $3
         AND points IS NULL
         AND NOT voided`,
        [matchId, innings, over, actualBucket, actualIndex]
    );
}

module.exports = { bucketForRuns, scoreOver };