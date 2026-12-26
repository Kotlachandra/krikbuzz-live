# Krikbuzz Live - System Architecture

## Architecture Diagram

```mermaid
flowchart TD
    A[React Frontend - Vercel]
    B[Express Backend - Render]
    C[Neon PostgreSQL]
    D[Groq AI API]
    E[Cricket Simulator]
    F[WebSocket Event System]

    A -->|REST API| B
    A <-->|Secure WebSocket| F
    B <-->|SQL Queries| C
    B <-->|AI Requests| D
    E --> B
    E --> F
    E --> C
    B --> F
```

## Data Flow

1. The simulator generates cricket deliveries.
2. Match state and delivery data are stored in PostgreSQL.
3. WebSocket events broadcast committed deliveries to clients.
4. React updates the scoreboard without refreshing the page.
5. Asynchronous commentary generation enriches the delivery feed.
6. Sequence numbers allow missed deliveries to be recovered
   after reconnection.

## Database Design

| Table | Purpose |
|---|---|
| users | User accounts and authorization roles |
| matches | Match metadata and delivery sequence state |
| innings | Innings scores and batting state |
| balls | Individual deliveries and commentary |
| predictions | User predictions and awarded points |
| chat_messages | Approved fan chat messages |

## Security

- Password hashing using bcrypt.
- JWT-based authentication.
- Server-side fan and admin authorization.
- Parameterized SQL queries.
- Request validation and rate limiting.
- AI-based chat moderation.
- Environment variables for credentials.

## Real-Time Reliability

Every delivery has a unique increasing sequence number
within its match. Clients track the last received sequence
and request missed events when reconnecting.

Database transactions protect match-state consistency.
AI commentary runs asynchronously so that scoreboard
updates do not wait for AI responses.

## AI Integration

Commentary uses fact-constrained AI-assisted selection
with deterministic fallback messages.

Chat moderation evaluates whether messages should be
accepted or blocked.

Ask the Match uses AI to identify question intent and
database queries to retrieve factual match statistics.

## Deployment

The React frontend is deployed on Vercel.
REST requests are forwarded to the Render backend.
Secure WebSocket connections connect directly to Render.
Neon provides persistent PostgreSQL storage.

## Trade-offs

A single backend instance simplifies event ordering
and deployment. Horizontal scaling would require a
shared event broker and coordinated simulator workers.

Free hosting and AI quotas introduce cold starts and
commentary generation limits.