-- SQLite schema. Applied automatically every time the backend starts (all statements are "IF NOT EXISTS").

CREATE TABLE IF NOT EXISTS jobs (
  id          TEXT PRIMARY KEY,
  dedupe      TEXT NOT NULL UNIQUE,          -- lower(company|title): the same job found on two sites is stored once
  company     TEXT NOT NULL,
  title       TEXT NOT NULL,
  url         TEXT NOT NULL,
  location    TEXT NOT NULL DEFAULT '',
  source      TEXT NOT NULL DEFAULT '',
  posted_at   TEXT NOT NULL,                 -- ISO date-time
  first_seen  TEXT NOT NULL,                 -- when this tool first found it
  role        TEXT NOT NULL DEFAULT 'Software',
  stack       TEXT NOT NULL DEFAULT '',      -- comma separated
  level       TEXT NOT NULL DEFAULT 'Senior',
  years       INTEGER NOT NULL DEFAULT 0,
  salary      TEXT NOT NULL DEFAULT '',
  saved       INTEGER NOT NULL DEFAULT 0,
  applied     INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS jobs_posted_at ON jobs (posted_at);

-- One row per job source: when it last ran and what happened.
CREATE TABLE IF NOT EXISTS sources (
  name      TEXT PRIMARY KEY,
  state     TEXT NOT NULL DEFAULT '',        -- ok | error | off
  at        TEXT,
  last_run  TEXT,                            -- NULL = run again on the next minute check
  fetched   INTEGER,
  matched   INTEGER,
  note      TEXT NOT NULL DEFAULT ''
);

-- Small key/value store: API keys saved from the portal, last run times.
CREATE TABLE IF NOT EXISTS settings (
  k TEXT PRIMARY KEY,
  v TEXT NOT NULL
);
