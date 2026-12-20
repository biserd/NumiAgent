-- Published editions only. A refresh and its original can both contribute copy.
CREATE TABLE locale_editions (
  path TEXT NOT NULL, edition TEXT NOT NULL, translations TEXT NOT NULL DEFAULT '{}',
  headings TEXT NOT NULL DEFAULT '{}', ready INTEGER NOT NULL DEFAULT 0,
  updated INTEGER NOT NULL, PRIMARY KEY(path,edition)
);
CREATE VIEW locale_sources AS
SELECT path, edition, 'guide' kind FROM seo_guides
UNION ALL
SELECT c.path, c.fingerprint, 'article' FROM growth_calendar c
WHERE c.kind='article' AND c.state='published' AND c.approved=c.fingerprint
AND NOT EXISTS (SELECT 1 FROM json_each(c.payload,'$.sources') s LEFT JOIN growth_guides g
 ON g.path=json_extract(s.value,'$.path') WHERE g.path IS NULL OR
 g.edition<>json_extract(c.payload,'$.editions['||s.key||']'))
UNION ALL
SELECT path,id,'refresh' FROM seo_editions WHERE kind='refresh' AND state='published' AND approval=id;
