CREATE TABLE pinboards (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT    NOT NULL,
  color       TEXT    NOT NULL,
  position    INTEGER NOT NULL,
  created_at  INTEGER NOT NULL
);

CREATE TABLE clips (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  kind            TEXT    NOT NULL CHECK (kind IN ('text', 'link', 'image')),
  content         TEXT,
  image_path      TEXT,
  image_width     INTEGER,
  image_height    INTEGER,
  hash            TEXT    NOT NULL,
  preview         TEXT,
  char_count      INTEGER,
  source_app_id   TEXT,
  source_app_name TEXT,
  pinboard_id     INTEGER REFERENCES pinboards(id) ON DELETE CASCADE,
  created_at      INTEGER NOT NULL,
  last_used_at    INTEGER NOT NULL
);

CREATE UNIQUE INDEX idx_clips_hash ON clips (hash, IFNULL(pinboard_id, 0));
CREATE INDEX idx_clips_order ON clips (pinboard_id, last_used_at DESC);

CREATE TABLE settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
