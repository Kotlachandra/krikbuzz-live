require("dotenv").config({ quiet: true });

const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { Pool } = require("pg");

const pool = new Pool({
  connectionString: process.env.DATABASE_URL
});

const BASE = "http://localhost:5000";
const email = `test-${crypto.randomUUID()}@example.com`;
const password = crypto.randomBytes(24).toString("hex");

let created = false;

async function post(path, body, token) {
  const headers = {
    "Content-Type": "application/json"
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(BASE + path, {
    method: "POST",
    headers,
    body: JSON.stringify(body)
  });

  return {
    status: res.status,
    data: await res.json()
  };
}

async function run() {
  const anonymous = await post(
    "/api/matches/demo/simulate", {}
  );

  assert.equal(anonymous.status, 401);
  console.log("Anonymous: PASS (401)");

  const signup = await post("/api/auth/signup", {
    name: "Role Test",
    email,
    password
  });

  created = [200, 201].includes(signup.status);

  assert.ok(created, `Signup failed: ${signup.status}`);
  assert.equal(signup.data.user.role, "fan");

  console.log("Signup: PASS");

  const fan = await post(
    "/api/matches/demo/simulate",
    {},
    signup.data.token
  );

  assert.equal(fan.status, 403);
  console.log("Fan: PASS (403)");

  await pool.query(
    "UPDATE users SET role = 'admin' WHERE email = $1",
    [email]
  );

  const login = await post("/api/auth/login", {
    email,
    password
  });

  assert.equal(login.status, 200);
  assert.equal(login.data.user.role, "admin");

  const admin = await post(
    "/api/matches/demo/simulate",
    {},
    login.data.token
  );

  assert.ok([200, 201].includes(admin.status));

  console.log("Admin: PASS");
  console.log("RESULT: PASS");
}

run()
  .catch(error => {
    console.error("RESULT: FAIL", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    try {
      if (created) {
        await pool.query(
          "DELETE FROM users WHERE email = $1",
          [email]
        );
      }
    } finally {
      await pool.end();
    }
  });