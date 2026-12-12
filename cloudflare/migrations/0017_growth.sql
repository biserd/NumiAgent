-- This table is a publication projection, never an ingestion or draft store.
CREATE TABLE IF NOT EXISTS growth_guides (
  path TEXT PRIMARY KEY, category TEXT NOT NULL, title TEXT NOT NULL,
  record TEXT NOT NULL CHECK(json_valid(record)), image_digest TEXT,
  edition TEXT NOT NULL CHECK(length(edition)=64),
  approved_by TEXT NOT NULL CHECK(length(approved_by)>=2), approved_on TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS growth_images ON growth_guides(image_digest);
CREATE TABLE IF NOT EXISTS growth_daily (
  day TEXT NOT NULL, metric TEXT NOT NULL, count INTEGER NOT NULL CHECK(count>=0),
  PRIMARY KEY(day,metric)
);
CREATE TABLE IF NOT EXISTS growth_research (
  week TEXT NOT NULL, query TEXT NOT NULL, domain TEXT NOT NULL, capability TEXT NOT NULL,
  reserved INTEGER NOT NULL CHECK(reserved>0), billed INTEGER CHECK(billed>=0),
  state TEXT NOT NULL CHECK(state IN ('running','failed','done','overrun')),
  snapshot TEXT, delta TEXT, PRIMARY KEY(week,query)
);
CREATE TABLE IF NOT EXISTS growth_backlog (
  key TEXT PRIMARY KEY, domain TEXT NOT NULL, opportunity TEXT NOT NULL, score INTEGER NOT NULL,
  week TEXT NOT NULL, evidence TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open'
);
