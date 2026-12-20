# Job App Filler project docs

Design, research and test material for [berellevy/job_app_filler](https://github.com/berellevy/job_app_filler) v3. The install GIF in this folder (`load_unpacked.gif`) is used by the main README.

| Document | Description |
|---|---|
| [CODE_REVIEW_AND_EXPANSION_PLAN.md](CODE_REVIEW_AND_EXPANSION_PLAN.md) | Code review of the current extension, bugs found, expansion plans, and the locked-in v3 design decisions. |
| [DESIGN_INTENT.md](DESIGN_INTENT.md) | Design intent and product philosophy for v3: decided choices, our reading of why, and assumptions for confirmation. |
| [NEW_SITE_DISCOVERY_SPEC.md](NEW_SITE_DISCOVERY_SPEC.md) | Spec for discovering and onboarding new ATS sites: the field contract, probe methods, adapter types and readiness gates. |
| [STORAGE_ARCHITECTURE_SQLITE_VS_INDEXEDDB.md](STORAGE_ARCHITECTURE_SQLITE_VS_INDEXEDDB.md) | SQLite-WASM vs IndexedDB research and recommendation, Chrome MV3 test results, multi-tab single-writer design, and versioned migrations for stale tabs. |
| [site-discovery/probe.mjs](site-discovery/probe.mjs) | Playwright probe that opens a live application form and emits a site blueprint JSON. |
| [site-discovery/benchmark-results.json](site-discovery/benchmark-results.json) | Probe benchmark across the discovery methods on the baseline sites (Workday, Greenhouse, Lever, Ashby and others). |
| [site-discovery/blueprints/smartrecruiters.json](site-discovery/blueprints/smartrecruiters.json) | SmartRecruiters blueprint (Experian OneClick UI); needs a thin custom adapter for nested Shadow DOM. |
| [site-discovery/blueprints/rippling.json](site-discovery/blueprints/rippling.json) | Rippling blueprint (CareWeather); needs a thin custom adapter for the Pebble UI and randomized `name` attributes. |
| [site-discovery/blueprints/bamboohr.json](site-discovery/blueprints/bamboohr.json) | BambooHR blueprint (Image Engine); candidate for a declarative blueprint adapter, excluding the honeypot field. |
| [site-discovery/blueprints/secondary/](site-discovery/blueprints/secondary/) | Secondary probes of the same three ATS platforms on other companies (Bosch, Western Digital, Shippo, Loop, Astroscale, plus Experian with experience/education open). |
| [seed-data/](seed-data/) | Synthetic seed answers and sample Application History, with a validator and a seed helper. |

More site blueprints (iCIMS, Jobvite, JazzHR and others) will be added under `site-discovery/blueprints/` as discovery batches finish.
