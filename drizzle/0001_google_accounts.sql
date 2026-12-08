CREATE TABLE IF NOT EXISTS papertrail_oauth (
  state TEXT PRIMARY KEY,
  verifier TEXT NOT NULL,
  board TEXT NOT NULL,
  prefer_board INTEGER NOT NULL,
  expires INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS papertrail_accounts (
  subject TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  board TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS papertrail_sessions (
  token TEXT PRIMARY KEY,
  subject TEXT NOT NULL,
  expires INTEGER NOT NULL
);
