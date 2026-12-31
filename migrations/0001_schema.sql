CREATE TABLE projects (
  id          TEXT PRIMARY KEY,
  section     TEXT NOT NULL CHECK (section IN ('company', 'tests', 'uiux', 'more')),
  company     TEXT NOT NULL DEFAULT '',
  client      TEXT NOT NULL,
  title       TEXT NOT NULL,
  description TEXT NOT NULL,
  unit        TEXT NOT NULL DEFAULT 'pieces',
  columns     INTEGER NOT NULL DEFAULT 3,
  backdrop    TEXT NOT NULL,
  sort        INTEGER NOT NULL,
  visible     INTEGER NOT NULL DEFAULT 1,
  edited      INTEGER NOT NULL DEFAULT 0  -- 1 once changed on the admin page, so a deploy keeps that text
);

CREATE TABLE pieces (
  project_id TEXT NOT NULL,
  position   INTEGER NOT NULL,
  src        TEXT NOT NULL,
  thumb      TEXT NOT NULL,
  w          INTEGER NOT NULL,
  h          INTEGER NOT NULL,
  cover      INTEGER NOT NULL DEFAULT 0,  -- order on the project card, 0 = not on the card
  gallery    INTEGER NOT NULL DEFAULT 1,  -- 0 = shown on the card only
  PRIMARY KEY (project_id, position)
);

CREATE TABLE messages (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT NOT NULL,
  email      TEXT NOT NULL,
  topic      TEXT NOT NULL,
  message    TEXT NOT NULL,
  is_read    INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE likes (
  project_id TEXT NOT NULL,
  visitor    TEXT NOT NULL,  -- salted hash, never an address
  PRIMARY KEY (project_id, visitor)
);

CREATE TABLE views (
  project_id TEXT NOT NULL,
  day        TEXT NOT NULL,
  count      INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (project_id, day)
);

CREATE TABLE attempts (
  key TEXT NOT NULL,
  at  INTEGER NOT NULL
);
CREATE INDEX attempts_key_at ON attempts (key, at);

CREATE TABLE settings (
  name  TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
INSERT INTO settings (name, value) VALUES ('salt', lower(hex(randomblob(32))));
