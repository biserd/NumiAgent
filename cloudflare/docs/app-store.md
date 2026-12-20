# App Store research

Open the private Growth Center and choose App Store. Each UTC week the regular growth scheduler requests up to 100 Apple Labs keywords per app for NumiAgent, CoinSnap, Coinoscope, LuckyCoin and NoteSnap, plus the competing apps for NumiAgent. These are US English estimates from DataForSEO. Search volume is neither first-time downloads nor Google demand. A missing result is unknown. Changes compare observed ranks exactly one week apart. The peer number is the best rank in the sampled competitors. Validate keywords against the shipped product and avoid brands and unsupported claims.

The worker only queries in production with a configured credential, active growth controls at level 2 or above, verified tariff and enough shared budget. It reserves up to $0.024 per request ($0.144 per week, at most $0.72 in five weekly batches) inside the existing $10 monthly allowance for DataForSEO and research generation. The engine retains the full monthly reservation on uncertain outcomes and avoids duplicate purchases. Pausing growth or removing the allowance stops new purchases. Private D1 snapshots expire after a year. No collector inputs go to the provider.

Apply migration 0022 to DB before deploying the Worker. Run npm run check, npm test, npm run build and the engine and growth verification scripts against staging before promoting. Never publish secret bindings or raw responses.

## Page routing

Use the App Store Connect product page ID from an approved public page for the matching intent (Scan, Collection, Banknotes, World or Sets). Verify the Apple link before setting enabled to 1 in aso_destinations. Roll back by setting enabled to 0. Unmapped campaigns retain the default listing and provider attribution. The routing table cannot send visitors to an arbitrary host. Allow the page cache to expire. App Store keyword selection and review stay in App Store Connect. Revisit the primary keywords after a version update and compare the page's impressions, downloads and conversion in App Analytics. Do not infer a conversion lift from rank alone.
