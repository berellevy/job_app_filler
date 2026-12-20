# Job App Filler seed data

Reusable test data so a dev or QA run can start with a realistic set of saved answers, built from the ATS forms probed so far (Workday, classic and job-boards Greenhouse, SmartRecruiters, Rippling, BambooHR).

All data here is **synthetic**. The persona is "Berel Test" with `berel.test@example.com`, the reserved fictional phone number `(555) 010-2026`, `123 Test Street`, and small synthetic resume/cover-letter PDFs embedded as base64 in the exact file-record format the extension stores.

| File | What it is |
|---|---|
| `jaf-test-seed.json` | 161 saved-answer records in the exact `chrome.storage.local` `answers1010` schema (`{ store: [[id, record]], autoIncrement }`). |
| `jaf-sample-history-seed.json` | Sample Application History records (3 postings, 4 fill sessions) for the History UI and storage-migration tests. The Track 5 history schema is marked PROPOSED in `_meta`; align keys with the real implementation when it lands. |
| `validate-seed.mjs` | Checks seed files against the `answers1010` schema (record keys, field types, answer shapes, file records) and scans public seeds for possible real personal data. |
| `seed-helper.mjs` | Loads a seed into a real Chrome that has the extension installed (via puppeteer-core), exports current answers, or prints a DevTools console snippet. |

## Usage

```bash
cd docs/seed-data

# 1. Validate
node validate-seed.mjs

# 2. Load the answer seed (replace or merge) into an installed extension build
node seed-helper.mjs seed --ext <path-to-dist-dir | extension-id> --file jaf-test-seed.json --mode replace

# 3. Also load the sample Application History
node seed-helper.mjs seed --ext <path-to-dist-dir> --history

# 4. Or print a snippet to paste into the extension's DevTools console
node seed-helper.mjs print-snippet --file jaf-test-seed.json --mode replace

# 5. Export what is currently stored
node seed-helper.mjs export --ext <path-to-dist-dir> --out exported-answers1010.json
```

`seed-helper.mjs` needs `puppeteer-core` (`npm i puppeteer-core`, or set `PUPPETEER_CORE=/path/to/puppeteer-core`) and Chrome (`--chrome`, default `/usr/bin/google-chrome`).
