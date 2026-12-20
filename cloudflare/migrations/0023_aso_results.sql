-- Daily Apple aggregates only. The Apple signing key stays in its protected environment.
CREATE TABLE IF NOT EXISTS aso_receipts(
  id INTEGER PRIMARY KEY CHECK(id=1), received INTEGER NOT NULL, reports TEXT NOT NULL,
  version TEXT NOT NULL, details TEXT NOT NULL CHECK(json_valid(details))
);
CREATE TABLE IF NOT EXISTS aso_results(
  day TEXT NOT NULL, intent TEXT NOT NULL, metric TEXT NOT NULL, n INTEGER NOT NULL CHECK(n>=0),
  PRIMARY KEY(day,intent,metric)
);
