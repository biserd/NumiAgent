-- US App Store snapshot per app and endpoint. Private, separate from web search.
CREATE TABLE IF NOT EXISTS aso_snapshots(
  week TEXT NOT NULL, market TEXT NOT NULL, app TEXT NOT NULL, kind TEXT NOT NULL,
  sampled TEXT NOT NULL, total INTEGER NOT NULL, items TEXT NOT NULL CHECK(json_valid(items)),
  PRIMARY KEY(week,market,app,kind)
);
CREATE TABLE IF NOT EXISTS aso_destinations(
  intent TEXT PRIMARY KEY CHECK(intent IN ('Scan','Collection','Banknotes','World','Sets')),
  page_id TEXT NOT NULL UNIQUE, enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN(0,1))
);
