# App Store research

Open the private Growth Center and choose App Store. Each UTC week the regular growth scheduler uses the previous week’s Apple Labs totals to size each core sample (100–1,000 keywords). It samples NumiAgent, CoinSnap, Coinoscope, LuckyCoin, NoteSnap and up to 11 additional peers chosen by keyword overlap from the previous week. It also refreshes the competing apps report. These are US English estimates from DataForSEO. Search volume is neither first-time downloads nor Google demand. A missing result is unknown. Changes compare observed ranks exactly one week apart. The peer number is the best rank in the sampled competitors. Validate keywords against the shipped product and avoid brands and unsupported claims.

The worker only queries in production with a configured credential, active growth controls at level 2 or above, verified tariff and enough shared budget. It reserves $0.012 per request plus at most $0.00012 per requested result ($0.948 worst case for a full week at 5 × 1,000 and 12 × 100 results) inside the existing $10 monthly allowance for DataForSEO and research generation. The engine retains the full monthly reservation on uncertain outcomes and avoids duplicate purchases. Pausing growth or removing the allowance stops new purchases. Private D1 snapshots expire after a year. No collector inputs go to the provider.

Apply migrations through 0023 to DB before deploying the Worker. Run npm run check, npm test, npm run build and the engine and growth verification scripts against staging before promoting. Never publish secret bindings or raw responses.

## Page routing

Use the App Store Connect product page ID from an approved public page for the matching intent (Scan, Collection, Banknotes, World or Sets). The daily storefront sync enables only approved, visible, pre-registered pages with working Apple links. To permanently stop routing, remove that registered destination. A missing page or failed link check returns to the default listing on the next successful sync. Unmapped campaigns retain the default listing and provider attribution. The routing table cannot send visitors to an arbitrary host. Allow the page cache to expire. App Store keyword selection and review stay in App Store Connect. Revisit the primary keywords after a version update and compare the page's impressions, downloads and conversion in App Analytics. Do not infer a conversion lift from rank alone.

## Native keyword policy

Every supported listing must be registered in `src/worker/storeMarkets.ts` with its Apple locale, country, provider location, language and native vocabulary. Add a locally relevant peer and an evidence isolation test before enabling another market. A US ranking or a translated list cannot justify another market's keywords. The planner needs a matching current UTC week's observed app or peer ranking. A blank proposal means hold changes and retain the existing listing. Never clear Apple's saved field from an empty proposal. The glossary only filters measured queries and normalizes accents. Global page totals do not represent localized conversion rates.

The production scheduler runs `aso-native` weekly at level 2 or above before the US job. It samples NumiAgent, CoinSnap, Coinoscope, NoteSnap and one local app per region, up to 100 results each. Each request uses the original shared ledger and price check. The **maximum additional reservation is $0.36 per week** within the same $10 monthly maximum. Jobs interleave markets and stop buying when funds run out. Each app, country, endpoint and week has one reservation. Unknown outcomes consume the full reservation. Look at App Store in Growth Center for weekly samples and Automation for failed jobs.

To fill missing regional samples after deployment use the protected NumiAgent storefront workflow on main with operation `research`. This explicit dispatch uses the same reservations, does not modify Apple metadata or sync routing and requires the production Worker to have been deployed first. Routine Apple sync still uses the approved page during draft review.

## Regional listing research, 21 December 2026

These are native-language examples from local App Store listings, not measurements of keyword demand. They inform copy and test ideas only.

- Spain. [Calderilla](https://apps.apple.com/es/app/id6829004251) and [Euro Coins Album](https://apps.apple.com/es/app/id687740467) emphasize pesetas and commemorative two-euro coins. Test “colección de pesetas” and “monedas conmemorativas de 2 euros”.
- Mexico. [Numisma](https://apps.apple.com/mx/app/id6795180725) and [LuckyCoin](https://apps.apple.com/mx/app/id1551180145) use pesos, centavos and Mexican collection terminology. Test “monedas mexicanas”, “colección de centavos” and “monedas de 20 pesos”.
- Brazil. [Keepmint](https://apps.apple.com/br/app/id6833163279) and [CoinEye](https://apps.apple.com/br/app/id6761312456) highlight Brazilian coins and collection catalogs. Test “coleção de moedas brasileiras” and “catálogo de moedas”.

The five page-specific texts are in `storefront/pages.json`. Preserve the existing English edition and product page IDs. Capture the actual device UI before replacing inherited screenshots. Product page promotional copy, keyword assignments and the app version keyword field are separate. Leave the submitted app version intact during review.
