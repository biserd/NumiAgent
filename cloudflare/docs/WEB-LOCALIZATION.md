# Web localization

English URLs stay stable. Spanish uses /es and Brazilian Portuguese uses /pt-br. The scanner is /es/identificar or /pt-br/identificar. The workspace uses /es/app and /pt-br/app. API routes, internal enum values, financial amounts, IDs, account content, credited source names and original inscriptions retain their source form. The private Growth Center shares the interface dictionary. Original editorial material in that workspace remains the source of record.

## Rendering and discovery

Use $t for display text and $local for internal page links. Add both translations to src/shared/translations.json, in Spanish then Brazilian Portuguese order. Use explicit option values. Each Vue instance gets its own locale, also on the server. Never submit collector fields to a translation service. Keep technical examples, third-party images and product screenshots intact. Keep language-specific headings natural and preserve all original qualifications and amounts.

Existing public D1 editions are listed by immutable identifier in src/worker/translationSeeds.json. Do not add a seed until its text exists in both languages. For a replacement guide, comparison or refresh, /sitemap.xml and alternate links wait for the current edition. Until then localized requests redirect temporarily to English. Check pending editions with the following query and compare with the seed manifest.

```sql
SELECT s.path,s.edition,l.updated FROM locale_sources s LEFT JOIN locale_editions l USING(path,edition)
WHERE coalesce(l.ready,0)=0;
```

## Autopilot

Every 15 minutes the production Worker processes one chunk of published editorial text if web-v2 is enabled, automation is in mode 3 and the engine is running. No visitor can trigger a paid request. The Worker reuses approved source links and images. New output is machine translated with structural and numeric safeguards, not expert certification. A missing pair stays out of the index. Inspect failed chunks in engine_spend under translate: IDs after three attempts. Correct the source with a new edition or validate and repair the held translation. Withdrawn editions stop contributing to live pages.

Weekly search-volume requests target the US, Spain and Brazil. Spanish is shared across regions. Search Console can also capture queries in Spanish elsewhere. Only curated phrases can enter the translation brief. Ranking by observed volume breaks ties in favor of the first curated phrase. Missing volumes do not imply demand. Keep collector content out of analytics. All calls share the existing USD 10 monthly ledger. Research AI has its own lower limits. A reservation is counted even for uncertain charges. Exhaustion delays work.

## Release

Run npm run check, npm test, npm run build, npm run test:integration and npm run test:e2e in cloudflare. Apply migration 0024 before deploying the Worker and assets together with /pt-br and /pt-br/* routed to the Worker. Verify both localized scanners, sign-in, rendered metadata and sitemap against staging first. Keep production reservations in place on rollback. To pause generation use the existing Growth Center pause control.
