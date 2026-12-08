CREATE TABLE IF NOT EXISTS board_views (
  token TEXT PRIMARY KEY,
  board TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS board_library (
  subject TEXT NOT NULL,
  token TEXT NOT NULL,
  name TEXT NOT NULL,
  updated INTEGER NOT NULL,
  PRIMARY KEY (subject, token)
);
CREATE TABLE IF NOT EXISTS board_presence (
  board TEXT NOT NULL,
  visitor TEXT NOT NULL,
  name TEXT NOT NULL,
  x REAL,
  y REAL,
  seen INTEGER NOT NULL,
  PRIMARY KEY (board, visitor)
);
