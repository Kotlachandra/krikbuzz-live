CREATE TABLE IF NOT EXISTS users (
    id BIGSERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role VARCHAR(10) NOT NULL DEFAULT 'fan'
        CHECK (role IN ('fan', 'admin')),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS matches (
    id TEXT PRIMARY KEY,
    team1 TEXT NOT NULL,
    team2 TEXT NOT NULL,
    current_innings INTEGER DEFAULT 1,
    next_seq INTEGER DEFAULT 1
);

CREATE TABLE IF NOT EXISTS innings (
    match_id TEXT REFERENCES matches(id),
    innings INTEGER NOT NULL,
    batting_team TEXT NOT NULL,
    runs INTEGER DEFAULT 0,
    wickets INTEGER DEFAULT 0,
    legal_balls INTEGER DEFAULT 0,
    finished_at TIMESTAMPTZ,
    PRIMARY KEY (match_id, innings)
);

CREATE TABLE IF NOT EXISTS balls (
    match_id TEXT NOT NULL,
    seq INTEGER NOT NULL,
    innings INTEGER NOT NULL,
    over_number INTEGER NOT NULL,
    batter TEXT NOT NULL,
    bowler TEXT NOT NULL,
    runs INTEGER NOT NULL CHECK (runs >= 0),
    batter_runs INTEGER NOT NULL CHECK (batter_runs >= 0),
    extras INTEGER NOT NULL DEFAULT 0 CHECK (extras >= 0),
    is_legal BOOLEAN NOT NULL DEFAULT TRUE,
    is_wicket BOOLEAN NOT NULL DEFAULT FALSE,
    commentary TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    PRIMARY KEY (match_id, seq),
    FOREIGN KEY (match_id, innings)
        REFERENCES innings(match_id, innings),
    CHECK (runs = batter_runs + extras)
);

CREATE TABLE IF NOT EXISTS predictions (
    match_id TEXT NOT NULL,
    user_id BIGINT REFERENCES users(id),
    innings INTEGER NOT NULL,
    over_number INTEGER NOT NULL,
    bucket TEXT NOT NULL
        CHECK (bucket IN ('0-5', '6-10', '11+')),
    points INTEGER CHECK (points IN (0, 3, 10)),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    PRIMARY KEY (match_id, innings, over_number, user_id),
    FOREIGN KEY (match_id, innings)
        REFERENCES innings(match_id, innings)
);

CREATE TABLE IF NOT EXISTS chat_messages (
    id BIGSERIAL PRIMARY KEY,
    match_id TEXT NOT NULL REFERENCES matches(id),
    user_id BIGINT NOT NULL REFERENCES users(id),
    text VARCHAR(500) NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_balls_over
ON balls(match_id, innings, over_number);

CREATE INDEX IF NOT EXISTS idx_chat_match
ON chat_messages(match_id, id);

INSERT INTO matches (id, team1, team2)
VALUES ('demo', 'Mumbai Meteors', 'Punjab Falcons')
ON CONFLICT DO NOTHING;

INSERT INTO innings (match_id, innings, batting_team)
VALUES ('demo', 1, 'Mumbai Meteors')
ON CONFLICT DO NOTHING;
ALTER TABLE innings
ADD COLUMN IF NOT EXISTS striker_index INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS non_striker_index INTEGER DEFAULT 1,
ADD COLUMN IF NOT EXISTS next_batter_index INTEGER DEFAULT 2,
ADD COLUMN IF NOT EXISTS target INTEGER;

ALTER TABLE balls
ADD COLUMN IF NOT EXISTS score_runs INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS score_wickets INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS legal_balls_after INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS innings_ended BOOLEAN DEFAULT FALSE;

ALTER TABLE predictions
ADD COLUMN IF NOT EXISTS voided BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE balls
ADD COLUMN IF NOT EXISTS commentary_source TEXT;