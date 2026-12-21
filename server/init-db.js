const fs = require("fs");
const path = require("path");
const pool = require("./db");

async function initializeDatabase() {
    try {
        const sql = fs.readFileSync(
            path.join(__dirname, "schema.sql"),
            "utf8"
        );

        await pool.query(sql);

        console.log("Database tables created successfully!");
    } catch (error) {
        console.error("Database error:", error.message);
        process.exitCode = 1;
    } finally {
        await pool.end();
    }
}

initializeDatabase();