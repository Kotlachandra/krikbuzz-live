# Krikbuzz Live

An AI-powered, real-time cricket match centre built for
India AI Open Round 2.

## Live Demo

- Frontend: https://krikbuzz-live-sage-five.vercel.app
- Backend: https://krikbuzz-live-mkjt.onrender.com

## Features

- Simulated T20 cricket matches
- Real-time scoreboard using WebSockets
- Ball-by-ball commentary
- Automatic reconnection and missed-ball replay
- JWT authentication with fan and admin roles
- Next-over predictions and live leaderboard
- AI-moderated fan chat
- Match-data-grounded AI question answering
- Persistent PostgreSQL match data

## Technology Stack

- Frontend: React, Vite, CSS
- Backend: Node.js, Express
- Real-time communication: WebSocket
- Database: Neon PostgreSQL
- Authentication: JWT and bcrypt
- AI: Groq API
- Deployment: Vercel and Render

## Local Setup

Clone the repository:

```bash
git clone https://github.com/Kotlachandra/krikbuzz-live.git
cd krikbuzz-live
```

Install dependencies:

```bash
npm ci --prefix server
npm ci --prefix client
```

Create server/.env using server/.env.example as a template.
Provide your own database URL, JWT secret and Groq API key.

For a new database:

```bash
cd server
node init-db.js
```

Start the backend from the server directory:

```bash
node index.js
```

In another terminal, from the project root:

```bash
cd client
npm run dev
```

Open http://localhost:5173

## Testing

Run these commands from the server directory while the
local backend is running:

```bash
node tests/ws-load.js
node tests/ws-reconnect.js
node tests/auth-roles.js
```

### Recorded Local Test Results

| Metric | Result |
|---|---|
| Concurrent WebSocket clients | 50 |
| Deliveries tested | 10 |
| Expected messages | 500 |
| Received messages | 500 |
| Missing messages | 0 |
| Sequence errors | 0 |
| Maximum fan-out spread | 8 ms |
| Maximum publication timestamp age | 9 ms |
| Reconnection replay test | PASS |
| Role authorization test | PASS |
| Frontend production build | PASS |

These measurements were obtained locally and are not
guarantees of production network latency.

## Demonstration Accounts

Reviewers can create a fan account directly on the live
website and test predictions and chat.

For local admin testing, register a user and run:

```bash
node scripts/promote-admin.js YOUR_EMAIL
```

Administrator credentials are not published.

## Current Limitations

- Free backend hosting may sleep during inactivity.
- Continuous availability depends on hosting quotas.
- AI commentary uses demo-mode limits with deterministic
  fallback commentary to manage API consumption.
- The backend currently uses a single-instance architecture.
- Cricket match data is simulated.

## AI Usage Disclosure

ChatGPT assisted with implementation, debugging, testing,
documentation and deployment guidance.

The application uses Groq for AI-assisted commentary,
chat moderation and match-related question answering.

## Developer

Kotla Chandrasekhar
B.Tech Computer Science and Engineering
Lovely Professional University
## Public Demo Login

Email: krikbuzz.demo@example.com

Password: DemoFan2026!

Role: Fan

This account is intentionally shared for demonstration.
It has no administrator permissions.

## AI Usage Log

| Date | AI Tool | Usage |
|---|---|---|
| Dec 21, 2026 | ChatGPT | Project architecture, simulator and initial implementation |
| Dec 22, 2026 | ChatGPT | Predictions, chat, authentication and AI integration |
| Dec 26, 2026 | ChatGPT | Testing, debugging, deployment and documentation |
| Runtime | Groq | Commentary selection, moderation and question answering |

## Production Test Results - December 26, 2026

Primary live application:
https://krikbuzz-live-mkjt.onrender.com

Alternative frontend:
https://krikbuzz-live-sage-five.vercel.app

WebSocket:
wss://krikbuzz-live-mkjt.onrender.com/ws?matchId=demo&since=0

| Metric | Result |
|---|---|
| Concurrent clients | 50 |
| Tested deliveries | 10 |
| Expected messages | 500 |
| Received messages | 500 |
| Missing messages | 0 |
| Sequence errors | 0 |
| Maximum fan-out spread | 49 ms |
| Maximum calibrated timestamp age | 318 ms |
| Replayed missed deliveries | 5/5 |
| Reconnection test | PASS |
| Hosted load test | PASS |

Initial timestamp checks failed because of clock
differences between the client and server.
Independent clock calibration using /api/time
corrected the measurement with a conservative
upper bound on publication-to-client latency.

These results describe the observed test run,
not a guarantee for every network or hosting condition.