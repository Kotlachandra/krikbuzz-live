const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { rateLimit } = require("express-rate-limit");
const pool = require("./db");

const router = express.Router();
const secret = process.env.JWT_SECRET;

if (!secret) {
    throw new Error("JWT_SECRET is required");
}

const authLimiter = rateLimit({
    windowMs: 10 * 60 * 1000,
    limit: 30,
    standardHeaders: true,
    legacyHeaders: false
});

function generateToken(user) {
    return jwt.sign({}, secret, {
        subject: String(user.id),
        expiresIn: "1d",
        algorithm: "HS256"
    });
}

// SIGNUP
router.post("/signup", authLimiter, async (req, res) => {
    try {
        const { name, email, password } = req.body || {};

        if (
            typeof name !== "string" ||
            !name.trim() ||
            name.trim().length > 100 ||
            typeof email !== "string" ||
            email.length > 255 ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
            typeof password !== "string" ||
            password.length < 8 ||
            Buffer.byteLength(password, "utf8") > 72
        ) {
            return res.status(400).json({
                error: "Invalid name, email or password"
            });
        }

        const passwordHash = await bcrypt.hash(password, 12);

        const result = await pool.query(
            `INSERT INTO users (name, email, password_hash, role)
             VALUES ($1, $2, $3, 'fan')
             RETURNING id, name, email, role`,
            [name.trim(), email.trim().toLowerCase(), passwordHash]
        );

        const user = result.rows[0];

        res.status(201).json({
            token: generateToken(user),
            user
        });

    } catch (error) {
        if (error.code === "23505") {
            return res.status(409).json({
                error: "Email already registered"
            });
        }

        res.status(500).json({ error: "Signup failed" });
    }
});

// LOGIN
router.post("/login", authLimiter, async (req, res) => {
    try {
        const { email, password } = req.body || {};

        if (
            typeof email !== "string" ||
            typeof password !== "string" ||
            Buffer.byteLength(password, "utf8") > 72
        ) {
            return res.status(400).json({
                error: "Invalid credentials"
            });
        }

        const result = await pool.query(
            "SELECT * FROM users WHERE email = $1",
            [email.trim().toLowerCase()]
        );

        const record = result.rows[0];

        if (!record || !(await bcrypt.compare(
            password, record.password_hash
        ))) {
            return res.status(401).json({
                error: "Invalid credentials"
            });
        }

        const { password_hash, ...user } = record;

        res.json({
            token: generateToken(user),
            user
        });

    } catch (error) {
        res.status(500).json({ error: "Login failed" });
    }
});

// AUTHENTICATION MIDDLEWARE
async function requireAuth(req, res, next) {
    const header = req.headers.authorization || "";

    if (!header.startsWith("Bearer ")) {
        return res.status(401).json({
            error: "Authentication required"
        });
    }

    let decoded;

    try {
        decoded = jwt.verify(header.slice(7), secret, {
            algorithms: ["HS256"]
        });
    } catch (error) {
        return res.status(401).json({
            error: "Invalid or expired token"
        });
    }

    try {
        const result = await pool.query(
            "SELECT id, name, email, role FROM users WHERE id = $1",
            [decoded.sub]
        );

        if (!result.rows[0]) {
            return res.status(401).json({
                error: "User not found"
            });
        }

        req.user = result.rows[0];
        next();

    } catch (error) {
        res.status(500).json({
            error: "Authentication failed"
        });
    }
}

// ADMIN MIDDLEWARE
function requireAdmin(req, res, next) {
    if (req.user?.role !== "admin") {
        return res.status(403).json({
            error: "Admin access required"
        });
    }

    next();
}

router.get("/me", requireAuth, (req, res) => {
    res.json({ user: req.user });
});

module.exports = {
    router,
    requireAuth,
    requireAdmin
};