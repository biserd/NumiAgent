-- Admin membership is provisioned only by an operator with D1 access.
CREATE TABLE engine_admin (email_hash TEXT PRIMARY KEY CHECK(length(email_hash)=64));
CREATE TABLE engine_link_scores(path TEXT PRIMARY KEY,weight REAL NOT NULL);
CREATE TABLE engine_control (
  id INTEGER PRIMARY KEY CHECK(id=1), mode INTEGER NOT NULL CHECK(mode BETWEEN 0 AND 3),
  paused INTEGER NOT NULL CHECK(paused IN(0,1)), exploration INTEGER NOT NULL CHECK(exploration BETWEEN 0 AND 50)
);
INSERT INTO engine_control VALUES (1,3,0,20);
CREATE TABLE engine_jobs (
  id TEXT PRIMARY KEY, kind TEXT NOT NULL, due INTEGER NOT NULL, lease INTEGER NOT NULL DEFAULT 0,
  attempts INTEGER NOT NULL DEFAULT 0, state TEXT NOT NULL DEFAULT 'pending', detail TEXT, finished INTEGER
);
CREATE INDEX engine_due ON engine_jobs(state,due);
CREATE TABLE engine_audit (
  id INTEGER PRIMARY KEY, at INTEGER NOT NULL DEFAULT(unixepoch()), actor TEXT NOT NULL,
  action TEXT NOT NULL, subject TEXT NOT NULL, evidence TEXT NOT NULL
);
CREATE TABLE engine_spend (
  id TEXT PRIMARY KEY, provider TEXT NOT NULL, day TEXT NOT NULL, units INTEGER NOT NULL, actual INTEGER,
  unit TEXT NOT NULL, state TEXT NOT NULL
);
CREATE INDEX engine_spend_day ON engine_spend(provider,day);
CREATE TABLE engine_search (
  source TEXT NOT NULL, day TEXT NOT NULL, query TEXT NOT NULL, path TEXT NOT NULL,
  clicks INTEGER, impressions INTEGER, position REAL, volume INTEGER, country TEXT NOT NULL,
  PRIMARY KEY(source,day,query,path,country)
);
CREATE INDEX engine_search_day ON engine_search(day);
CREATE TABLE engine_ideas (
  topic TEXT PRIMARY KEY, cluster TEXT NOT NULL, target TEXT NOT NULL, score REAL NOT NULL,
  hypothesis TEXT NOT NULL, inputs TEXT NOT NULL, refreshed TEXT NOT NULL, evidence TEXT NOT NULL
);
CREATE TABLE engine_tests (
  id TEXT PRIMARY KEY, cluster TEXT NOT NULL, topic TEXT NOT NULL, surface TEXT NOT NULL,
  baseline TEXT NOT NULL, candidate TEXT NOT NULL, protocol TEXT NOT NULL,
  starts INTEGER NOT NULL, ends INTEGER NOT NULL, state TEXT NOT NULL, decision TEXT, decided INTEGER
);
CREATE UNIQUE INDEX engine_one_active ON engine_tests(surface) WHERE state='running';
CREATE UNIQUE INDEX engine_one_winner ON engine_tests(surface) WHERE state='live';
CREATE TABLE engine_counts (
  test TEXT NOT NULL REFERENCES engine_tests(id), arm TEXT NOT NULL, day TEXT NOT NULL,
  visits INTEGER NOT NULL DEFAULT 0, confirms INTEGER NOT NULL DEFAULT 0, errors INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(test,arm,day)
);
-- Short-lived one-use receipt. No visitor, device, referral or collection data.
CREATE TABLE engine_receipts (
  hash TEXT PRIMARY KEY, test TEXT NOT NULL, arm TEXT NOT NULL, day TEXT NOT NULL,
  expires INTEGER NOT NULL, outcome TEXT
);
CREATE INDEX engine_receipts_expire ON engine_receipts(expires);
CREATE TRIGGER engine_exposure AFTER INSERT ON engine_receipts BEGIN
  INSERT INTO engine_counts(test,arm,day,visits) VALUES(NEW.test,NEW.arm,NEW.day,1)
    ON CONFLICT(test,arm,day) DO UPDATE SET visits=visits+1;
END;
CREATE TRIGGER engine_outcome AFTER UPDATE OF outcome ON engine_receipts
WHEN OLD.outcome IS NULL AND NEW.outcome IS NOT NULL BEGIN
  UPDATE engine_counts SET confirms=confirms+(NEW.outcome='confirm'), errors=errors+(NEW.outcome='error')
    WHERE test=NEW.test AND arm=NEW.arm AND day=NEW.day;
END;
CREATE TABLE engine_reports(week TEXT PRIMARY KEY, created INTEGER NOT NULL, body TEXT NOT NULL);
CREATE TABLE engine_health(day TEXT NOT NULL,path TEXT NOT NULL, issues TEXT NOT NULL,
  PRIMARY KEY(day,path));
CREATE TABLE engine_drafts (
  id TEXT PRIMARY KEY, kind TEXT NOT NULL, path TEXT NOT NULL, edition TEXT NOT NULL,
  payload TEXT NOT NULL, created INTEGER NOT NULL, state TEXT NOT NULL DEFAULT 'draft',
  reviewed INTEGER, due INTEGER, UNIQUE(kind,path,edition)
);
CREATE TABLE engine_versions (
  id INTEGER PRIMARY KEY, path TEXT NOT NULL, version TEXT NOT NULL, record TEXT NOT NULL,
  created INTEGER NOT NULL DEFAULT(unixepoch()), UNIQUE(path,version)
);
CREATE TABLE weekly_readers(
  id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, interest TEXT NOT NULL, consent TEXT NOT NULL,
  requested INTEGER NOT NULL, confirmed INTEGER, proof TEXT UNIQUE, manage TEXT UNIQUE,
  last_sent INTEGER, suppressed TEXT
);
CREATE TABLE weekly_deliveries (
  reader TEXT NOT NULL, campaign TEXT NOT NULL, at INTEGER NOT NULL, state TEXT NOT NULL,
  PRIMARY KEY(reader,campaign)
);
CREATE INDEX weekly_reader ON weekly_readers(confirmed,suppressed,last_sent);
CREATE TABLE engine_channels (
  day TEXT NOT NULL, channel TEXT NOT NULL, metric TEXT NOT NULL, count INTEGER NOT NULL,
  PRIMARY KEY(day,channel,metric)
);
