-- One immutable packet per UTC slot. Publishing is a visibility transition, not a copy to an asset.
CREATE TABLE growth_calendar (
  id TEXT PRIMARY KEY, week TEXT NOT NULL, due INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('article','social','video','newsletter')),
  subject TEXT NOT NULL, path TEXT, payload TEXT NOT NULL CHECK(json_valid(payload)),
  fingerprint TEXT NOT NULL CHECK(length(fingerprint)=64), created INTEGER NOT NULL,
  state TEXT NOT NULL DEFAULT 'draft' CHECK(state IN ('draft','approved','published','ready','withdrawn','expired','blocked','sending','sent','review')),
  approved TEXT, reviewed INTEGER, released INTEGER, reason TEXT,
  CHECK(state NOT IN ('approved','published','ready','sending','sent') OR (approved IS NOT NULL AND approved=fingerprint AND reviewed IS NOT NULL)),
  UNIQUE(week,kind,subject), UNIQUE(week,due)
);
CREATE INDEX growth_calendar_due ON growth_calendar(state,due);
CREATE UNIQUE INDEX growth_one_article ON growth_calendar(path) WHERE kind='article' AND state IN ('approved','published','draft');
CREATE TRIGGER growth_packet_lock BEFORE UPDATE OF id,week,due,kind,subject,path,payload,fingerprint,created ON growth_calendar
BEGIN SELECT RAISE(ABORT,'Create a new editorial revision'); END;
CREATE TABLE growth_views (
  day TEXT NOT NULL, path TEXT NOT NULL, visits INTEGER NOT NULL DEFAULT 0, starts INTEGER NOT NULL DEFAULT 0,
  confirms INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(day,path)
);
CREATE TABLE growth_revisits (
  path TEXT NOT NULL, edition TEXT NOT NULL, milestone INTEGER NOT NULL, observed TEXT NOT NULL,
  status TEXT NOT NULL, detail TEXT NOT NULL, evidence TEXT NOT NULL, PRIMARY KEY(path,edition,milestone)
);
CREATE TABLE weekly_messages (
  message TEXT PRIMARY KEY, reader TEXT NOT NULL, campaign TEXT NOT NULL, status TEXT NOT NULL, updated INTEGER NOT NULL,
  UNIQUE(reader,campaign)
);
CREATE INDEX weekly_messages_age ON weekly_messages(updated);
