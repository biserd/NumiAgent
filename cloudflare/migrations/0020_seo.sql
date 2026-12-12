-- Public keyword metrics only. Never include searches from a collector's collection.
CREATE TABLE seo_terms (
  query TEXT PRIMARY KEY, volume INTEGER NOT NULL, seed_batch TEXT NOT NULL,
  discovered TEXT NOT NULL, refreshed TEXT NOT NULL, intent TEXT NOT NULL, path TEXT, reason TEXT NOT NULL
);
CREATE INDEX seo_priority ON seo_terms(intent,volume DESC);
CREATE TABLE seo_editions (
  id TEXT PRIMARY KEY CHECK(length(id)=64), path TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('guide','refresh')), topic TEXT NOT NULL, parent TEXT NOT NULL,
  payload TEXT NOT NULL CHECK(json_valid(payload)), created INTEGER NOT NULL,
  state TEXT NOT NULL DEFAULT 'draft' CHECK(state IN ('draft','published','rejected','withdrawn','superseded')),
  reviewed INTEGER, published INTEGER, approval TEXT,
  CHECK(state!='published' OR (approval IS NOT NULL AND approval=id AND reviewed IS NOT NULL AND published IS NOT NULL))
);
CREATE UNIQUE INDEX seo_pending ON seo_editions(path) WHERE state='draft';
CREATE UNIQUE INDEX seo_public ON seo_editions(path,kind) WHERE state='published';
CREATE INDEX seo_queue ON seo_editions(state,created);
CREATE TRIGGER seo_immutable BEFORE UPDATE OF id,path,kind,topic,parent,payload,created ON seo_editions
BEGIN SELECT RAISE(ABORT,'Review a new edition'); END;
-- A rebuilt seed edition must not delete or replace a separately reviewed new page.
CREATE VIEW seo_guides AS SELECT * FROM growth_guides UNION ALL
  SELECT path,'us-coins',json_extract(payload,'$.guide.title'),json_extract(payload,'$.guide'),NULL,id,
    'Growth Center',date(published,'unixepoch') FROM seo_editions e
    WHERE kind='guide' AND state='published' AND approval=id
      AND NOT EXISTS(SELECT 1 FROM growth_guides g WHERE g.path=e.path);
