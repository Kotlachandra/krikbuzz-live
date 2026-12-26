require("dotenv").config({ quiet: true });

const { Pool } = require("pg");

const pool = new Pool({
  connectionString: process.env.DATABASE_URL
});

async function main() {
  const email = process.argv[2]?.trim().toLowerCase();

  if (!email) {
    throw new Error("Email is required");
  }

  const result = await pool.query(
    "UPDATE users SET role = 'admin' WHERE email = $1 RETURNING name, email, role",
    [email]
  );

  if (!result.rowCount) {
    throw new Error("User not found");
  }

  console.table(result.rows);
}

main()
  .catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());