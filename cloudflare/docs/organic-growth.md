# NumiAgent organic growth operations

## What ships

The public Vue renderer and Cloudflare Worker serve /scan, /es, /es/identificar, /reference and /reference/{category}/{slug}. The Worker adds published records to the existing sitemap, emits canonical and breadcrumb metadata, and caches public pages for five minutes in production. The client hydrates the same public record used by SSR. The reference index and the footer provide discovery without JavaScript. Only the English homepage and scanner have Spanish counterparts. The authenticated workspace, individual articles and iOS interface retain their existing languages.

Category keys are us-coins, world-coins, ancient-coins and banknotes. Category labels distinguish portrait or issuer, reverse or back, and mint, date or attribution checks. This edition has 30 US guides. It is separate from the identification catalog, which includes source data that has not undergone editorial review. It does not infer values from mintage, listings, AI text or auction headlines.

## Editorial release and media

1. Work from the cloudflare directory with Node 24. Add the reference to editorial/guides.json and record search evidence in editorial/keywords.json. The December 2026 seed used US English Google Ads volume through DataForSEO, through November 2026. Volume is an estimate and does not establish difficulty or expected traffic. Check live search intent and competing pages manually before extending the set.
2. Set editorial/approval.json to null while editing. Run `npm run growth:review`. Review .wrangler/editorial/review.md against the linked Mint and PCGS material. Check the issuer, dates, denomination, both faces, composition and look-alikes, especially claims concerning varieties. The validator checks format, source hosts, duplication and selected unsupported claims. Only a human can establish factual accuracy.
3. For optional images use a reviewed PNG under 1.5 MB in editorial named by SHA-256. Include creator, license, source page and alt text. Check rights for the photograph and design, and any territory limitations. The first images are a [Smithsonian steel cent](https://commons.wikimedia.org/wiki/File:Obverse_steel_cent.png) and a [Mint quarter reverse](https://commons.wikimedia.org/wiki/File:1976_Bicentennial_Quarter_Rev.png). The upload only writes under editorial/ in the environment R2 bucket. Public requests require a published D1 hash and the correct object digest. Collection keys are never accepted.
4. Obtain explicit approval for the exact edition. Only then record the editor, UTC date and printed edition digest in editorial/approval.json. Changes invalidate approval. Review this file in the PR. Restrict deploy access to trusted maintainers. A repository writer can change the gate, so do not rely on the digest as an identity signature. Never run the local fixture SQL against a remote database.
5. Review .wrangler/editorial/social-drafts.json separately. Each item contains a post, video shots, narration and citations. Check platform rules, sources and image permissions, disclose NumiAgent affiliation, obtain separate channel-specific human approval and then post manually. No social write credentials, community automation or scheduled posts are configured.

## Conversion and privacy

| Journey | Before | Now | Reason |
|---|---|---|---|
| First iOS photo from library on a camera-equipped device | Start scanning, dismiss camera, import | Choose existing photos | One tap to the native picker instead of three. Selection and system confirmation still apply. |
| First camera scan | Start scanning, shutter, accept | Same | Retains camera permission and local recognition. |
| Returning guest | Open draft or Scan | Same | No new interruption. |
| Web identification from home | Account and email verification before workspace import | Free scan, choose photos, identify | Three site actions including explicit upload. OS picker actions vary. No registration. |
| Second opinion from a web result | No guest route | Confirm a suggestion, download | Two actions. Inspect the generated card before sharing. |
| Paid offer | No product | Inactive | No verified billing integration or approved pricing. |

A selected file is resized and encoded locally. The user must tap Identify before sending one or two pictures. Workers AI processes the request without a collection write, photo storage or analytics payload. The public allowance defaults to three attempts per UTC day per address hash, 15 requests per hour and 60 total daily identifications, plus existing global AI inference limits. Networks may share the limit. A two-photo Roman request can require additional transcription calls. Set NUMIS_PUBLIC_SCAN_GLOBAL to 0 to close paid inference on this route. Daily quotas count attempts even on upstream failure. Treat results as suggestions. Empty results and failures are separate outcomes. Generic cards render only allowed denominations, four-digit dates, a category and public URL. They exclude user photos, model prose, notes, prices and identifiers.

The native guest scan stays local by default. A first visit spans at most 30 minutes in the initial guest process. A user can explicitly send one summary via Settings. Only the furthest stage is submitted. It omits dates, account cookies, images and record content. Confirm the Product Interaction analytics declaration in App Store Connect before public submission. No change to StoreKit products, entitlements, trials, subscriptions or existing free access. The web offer component accepts a verified billing adapter only after explicit match confirmation. It stays disconnected until real terms, checkout and cancellation routes exist. Do not turn it on with sample data. For future iOS commerce use [Apple purchase guidance](https://developer.apple.com/design/human-interface-guidelines/apple-in-app-purchase) and [trial eligibility](https://developer.apple.com/documentation/storekit/implementing-introductory-offers-in-your-app). Test pending, restore, cancellation and renewal with a real sandbox product before launch.

## Deploy and verify

Use the existing Cloudflare environment credentials. Do not print secrets. Configure NUMIS_APP_ORIGIN, NUMIS_D1_ID, NUMIS_OAUTH_KV_ID, NUMIS_EMAIL_FROM, NUMIS_TURNSTILE_SITE_KEY, NUMIS_APP_STORE_AVAILABLE=true and all existing model and market settings. Production also needs NUMIS_REFERENCE_D1_ID. FIRECRAWL_API_KEY is a Worker secret. The GitHub deployment environment additionally needs CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN with access to the Worker, D1 and R2. Verify the saved bindings against the live Worker before deploying. Use the existing authenticated Wrangler session if Actions is missing these settings.

```sh
npm ci
npm run check
npm run build
npm test
npm run test:integration
npx playwright install chromium
npm run test:e2e
npm run growth:review
node scripts/cloudflare-config.mjs staging
npx wrangler d1 migrations list DB --config wrangler.deploy.json --remote
npx wrangler d1 migrations apply DB --config wrangler.deploy.json --remote
node scripts/editorial.mjs --publish
npx wrangler deploy --config wrangler.deploy.json
node scripts/verify-growth.mjs https://staging.numiagent.com --scan
```

Repeat with production and https://numiagent.com after checks pass and main includes the reviewed changes. Each --scan spends a public scan on the repository demo nickel. The deployment workflow also runs the publication step. Record the prior Worker version before deploy. Roll back the Worker with Wrangler if needed. The migration is additive. For a content withdrawal, remove the guide, reapprove and publish the revised set, then purge affected cached pages, media and sitemap or wait five minutes. D1 import replaces only growth_guides. Remote D1 file import may briefly block access during commit. Keep old image hashes for rollback.

Run the unsigned iOS verification workflow on the tested commit, inspect screenshots and run the main-only internal TestFlight workflow once with guest_backend=production. Confirm the internal group reaches IN_BETA_TESTING. Physical device checks include canceling the library picker, scanning two sides of the same piece, airplane mode, relaunch, guest isolation, VoiceOver, larger text, reduced motion, resized iPad and both appearances. Never substitute CI upload for a device pass.

## Weekly research

Monday 06:31 UTC runs a separate scheduled handler. The hourly maintenance job is unchanged. The official Firecrawl SDK 4.59.0 uses POST /v2/scrape with an alexandria array and x-request-id. Contracts come from [Serpstat](https://alexandria.firecrawl.dev/providers/serpstat) and [Apple App Store](https://alexandria.firecrawl.dev/providers/apps-apple-com). Domain rankings mean US Google keyword positions for Coinoscope and Numista, alongside ten estimated top pages. App metadata covers US public offers for Coinoscope and CoinSnap. Review themes count matching terms in up to ten recent reviews per app. Overlap is possible and a mention does not establish dissatisfaction. Raw reviews and reviewer names are discarded.

NUMIS_RESEARCH_WEEKLY_CREDITS defaults to 24 for production and zero for staging. Set zero to pause. Four small Serpstat requests reserve one credit each and four App Store requests reserve five each at the checked prices. D1 reserves before the request and caches a normalized snapshot keyed by UTC Monday and capability. A failed or in-flight call keeps its reservation. Provider prices can change. An unexpectedly higher bill stops remaining work for that week. A network failure interrupts that run. Review charges and terms at Firecrawl before changing the budget. No DataForSEO credentials are deployed. Analytics and research snapshots expire after 180 days.

Growth backlog scores are relative priorities. Keyword scores weight log search volume, first-page positions, coin relevance and difficulty. Page scores use log estimated traffic. Low-rating theme mentions add more weight. Public plan changes prompt a review, never automatic repricing. The backlog records changes without reopening completed work. Inspect evidence for intent overlap, verify with Search Console, and change status in D1 once triaged. No research output is published automatically.

## 30-day operating dashboard

Run `npm run growth:dashboard -- --remote` after selecting the right wrangler.deploy.json. Open .wrangler/growth/30-days.html locally. No dashboard is exposed over the public site. Use --empty for layout review. Import only aggregate UTC daily totals with `npm run growth:dashboard -- --remote --metrics /path/to/totals.json`. Input is a JSON array of objects with day (YYYY-MM-DD), metric and nonnegative integer count. Import is idempotent per day and metric. Do not include IDs, transaction references, queries or receipts.

* Search Console supplies search_clicks and search_impressions. App Store Connect supplies downloads (first-time downloads). Store reports supply trials, paid_starts, trial_to_paid, renewals and cancellations. For conversion use trial_cohort and cohort_converted, recording each matured start cohort and conversions on the same original date after its trial window. Include explicit zero rows. No paid product means unmeasured, never assumed zero.
* Only consenting web tabs send a fixed event at most once per sessionStorage key. Public counters can be noisy and are rate limited. Organic visit is a search-referrer proxy. Daily totals are not linked across devices, visits, people or purchases. Cross-day ratios can be affected by sessions spanning midnight. Confirmation is a user choice, not verified accuracy. Native reports are voluntary, not representative of all installs.
* Days 1–7 verify all canonical pages, index coverage, impressions, true downloads, scanner failures, and quota usage. Establish a baseline. Days 8–14 compare confirmed suggestions per scan start, first results within 60 seconds and App Store clicks. Days 15–21 review changes in the research backlog and test one edit on a low-CTR page with sufficient impressions. Days 22–30 compare equivalent dates and report actual downloads, activation, failed scans, and any mature paid cohorts separately. Avoid causal claims from before/after counts.
