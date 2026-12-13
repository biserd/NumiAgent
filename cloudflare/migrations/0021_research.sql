-- Preserve earlier proposals as private research briefs. Human decisions never transfer.
CREATE TABLE seo_briefs (
  id TEXT PRIMARY KEY, path TEXT NOT NULL, kind TEXT NOT NULL, topic TEXT NOT NULL,
  parent TEXT NOT NULL, payload TEXT NOT NULL CHECK(json_valid(payload)), created INTEGER NOT NULL,
  state TEXT NOT NULL DEFAULT 'research' CHECK(state IN ('research','used','covered'))
);
CREATE UNIQUE INDEX one_open_brief ON seo_briefs(path) WHERE state='research';
INSERT INTO seo_briefs(id,path,kind,topic,parent,payload,created)
 SELECT id,path,kind,topic,parent,payload,created FROM seo_editions WHERE state='draft' AND reviewed IS NULL;
UPDATE seo_editions SET state='superseded' WHERE id IN (SELECT id FROM seo_briefs);
CREATE TABLE research_inbox (
  base TEXT PRIMARY KEY, body TEXT NOT NULL CHECK(json_valid(body)), status TEXT NOT NULL DEFAULT 'submitted',
  reason TEXT, submitted INTEGER NOT NULL DEFAULT(unixepoch())
);
UPDATE growth_calendar SET state='review',reason='Research required'
 WHERE kind='article' AND state='draft' AND reviewed IS NULL;
-- Only an unreviewed placeholder can acquire its first manuscript. Once a draft, immutable again.
DROP TRIGGER growth_packet_lock;
CREATE TRIGGER growth_packet_lock BEFORE UPDATE OF id,week,due,kind,subject,path,payload,fingerprint,created ON growth_calendar
WHEN NOT (OLD.state='review' AND OLD.kind='article' AND OLD.approved IS NULL AND OLD.reviewed IS NULL
  AND NEW.state='draft' AND NEW.approved IS NULL AND NEW.reviewed IS NULL AND NEW.kind=OLD.kind
  AND NEW.id=OLD.id AND NEW.week=OLD.week AND NEW.due=OLD.due AND NEW.created=OLD.created
  AND NEW.path IS OLD.path AND NEW.subject=OLD.subject AND NEW.fingerprint<>OLD.fingerprint
  AND json_type(NEW.payload,'$.article.research') IS 'object')
BEGIN SELECT RAISE(ABORT,'Create a new editorial revision'); END;
CREATE VIEW research_links AS
 SELECT path,CASE WHEN kind='guide' THEN json_extract(payload,'$.guide.study') ELSE json_extract(payload,'$.revision.research.study') END AS study,
    state='published' AND approval=id AS visible FROM seo_editions WHERE state IN ('draft','published')
 UNION ALL SELECT path,json_extract(payload,'$.article.research.study'),state='published' AND approved=fingerprint
 FROM growth_calendar WHERE kind='article' AND state IN ('draft','approved','published');
CREATE VIEW research_images AS SELECT path,visible,
 json_extract(study,'$.photo.digest')||'.'||json_extract(study,'$.photo.format') AS file FROM research_links;
