# Job App Filler — New Site Discovery & Onboarding Spec

> **Audience**: CTO, Developer Bots (`@JAF-1`–`@JAF-4`), and Explorer Bots onboarding new ATS platforms onto `berellevy/job_app_filler`.
> **Status**: Battle-tested against 6 live ATS platforms on Dec 20, 2026 using `/workspace/job-app-filler-review/site-discovery/probe.mjs`.

---

## 1. Existing JAF Site-Adapter Contract

Today, `src/inject/inject.ts` maps hostnames to an async `RegisterInputs(node: Node)` registrar driven by a `MutationObserver` on `document.body`. Each site adapter (`workday/`, `greenhouse/`, `greenhouseReact/`) registers subclasses of `BaseFormInput<AnswerType>`.

Every discovered field on a new site **must** satisfy this exact contract:

| Contract Field | Type / Requirement | Why It Matters in JAF |
|---|---|---|
| `element` | `HTMLElement` (enclosing field wrapper) | Must wrap **both** the label and the control(s) so JAF can stamp `job-app-filler="<uuid>"`, attach the inline widget/status badge cleanly, and avoid double-registration. |
| `fieldName` | `string` (clean question title) | Primary key in `FieldPath = { page, section, fieldType, fieldName }`. Must strip trailing `*`, `✱`, `(required)`, `(optional)`, helper text, and button text (`"Attach"`). |
| `fieldType` | Canonical JAF `FieldType` string | Determines answer storage, cross-site answer reuse, and fill strategy (see canonical map below). |
| `section` | `string` (`""` if top-level) | Disambiguates repeated questions (e.g., `education 1`, `education 2`, `Work Experience 1`, `U.S. Demographic Questions`). |
| `page` | `string` | Step/page title (e.g., Workday's `<h2>`). |
| `currentValue()` | `any` | Reads live DOM state so `isFilled()` and Save work accurately. |
| `fill()` | `Promise<void>` | Performs site-appropriate interaction (native setter + `input`/`change` events, click-open + option match for React-Select/ARIA comboboxes, `DataTransfer` for file inputs, button click for custom Yes/No groups). |
| `isFilled(cur, stored)` | `boolean` | Compares current DOM value against saved answers (exact/backup match). |
| `listenForChanges()` | `void` | Subscribes to DOM/input/mutation events and calls `triggerReactUpdate()`. |
| `attachReactApp()` | `void` | Mounts JAF's widget inside an isolated **Shadow DOM** host adjacent to the label/control without breaking host CSS. |

### Canonical `fieldType` Vocabulary (Cross-Site Answer Reuse)
Multiple UI widgets intentionally map to the **same** canonical `fieldType` so answers saved on Workday or Greenhouse immediately fill on Lever, Ashby, Rippling, etc.:

- **`TextInput`**: `<input type="text|email|tel|url|number">`, `<textarea>`
- **`PasswordInput`**: `<input type="password">`
- **`SimpleDropdown`**: native `<select>`, React-Select (single & multi), Select2, Workday listbox/searchable dropdown, ARIA `role="combobox"` / `role="listbox"`, address autocomplete, 3+ option radio groups
- **`SingleCheckbox`**: standalone boolean `<input type="checkbox">`
- **`MultiCheckbox`**: `<fieldset>` / group with `> 1` `<input type="checkbox">`
- **`BooleanRadio`**: 2-option Yes/No radio group **or** custom 2-button Yes/No group (e.g., Ashby `_yesno_`)
- **`SingleFileUpload`** / **`MultiFileUpload`**: `<input type="file">` (including visually hidden inputs behind dropzones)
- **`MonthDayYear`** / **`MonthYear`** / **`Year`**: composite date inputs or `<input type="date">`

---

## 2. Live Benchmark: Comparing 4 Field-Discovery Methods

We built `/workspace/job-app-filler-review/site-discovery/probe.mjs` and ran all 4 discovery methods side-by-side in headless Chromium against **6 real, live ATS pages** (Dec 20, 2026):
1. **Greenhouse React** — Faire Solutions Engineer (`job-boards.greenhouse.io`, 20 fields)
2. **Lever** — Blinq Technical Sales Engineer (`jobs.lever.co`, 14 fields)
3. **Ashby** — Merge Solutions Engineer (`jobs.ashbyhq.com`, 9 fields)
4. **Rippling ATS** — CareWeather Engineer (`ats.rippling.com`, 25 fields)
5. **SmartRecruiters** — Experian Solution Engineer (`jobs.smartrecruiters.com`, 9 Shadow DOM hosts)
6. **Workday** — SHI Solutions Engineer (`shi.wd12.myworkdayjobs.com`, auth-gated multi-step SPA)

### Objective Scorecard (68 Ground-Truth Fields Across 4 Public Forms + 2 Gated/Shadow Sites)

| Method | Field Recall (68 fields) | Precision (No Dupes) | Clean Exact Title Rate | Custom Widget Detection (25 widgets) | Shadow DOM & Blocker Detection | Verdict |
|---|---:|---:|---:|---:|---|---|
| **A. Pure XPath (Current JAF)** | **29.4%** (20/68; 0% on new sites) | **100%** (0 dupes) | **26.5%** (18/68) | **40.0%** (10/25; known site only) | None (XPath cannot cross Shadow DOM) | **Do not use for discovery.** Great runtime speed once hand-authored, zero transfer to unseen sites. |
| **B. Semantic / ARIA Association** | **97.1%** (66/68; missed 2 Ashby Yes/No button groups) | **86.8%** (10 dupes on Greenhouse React) | **64.7%** (44/68; noisy wrapping labels & `"Attach"`/`"Search"`) | **64.0%** (16/25; misses non-ARIA buttons & hidden dropzones) | None | **Useful as a secondary verification signal only.** Too noisy and blind to custom widgets. |
| **C. Container-First Structural + Heuristic** | **100%** (68/68) | **100%** (0 dupes) | **92.6%** (63/68; 100% on GH/Lever/Ashby, 80% on Rippling) | **100%** (25/25) | Shadow-DOM piercing query engine | **Strong core engine**, but silently degrades on the remaining ~7% unlabeled/weird controls if used alone. |
| **D. Hybrid Probe → Site Blueprint JSON (WINNER)** | **100%** (68/68) | **100%** (0 dupes) | **92.6% auto + 100% anomaly-flagged** | **100%** (25/25) | **Explicitly flags Shadow DOM (9 hosts on SmartRecruiters), visible iframes, auth gates, and missing titles** | **WINNER.** Combines C + B verification + explicit anomaly triage to emit a Site Blueprint JSON that drives either a Declarative Adapter or a Thin Custom Adapter. |

### Key Empirical Findings That Shaped the Spec
1. **Outer-first container clustering eliminates duplicates**: Method B emitted 30 controls on Greenhouse React's 20-field form (10 duplicates from React-Select and multi-checkboxes). Grouping by outer field wrapper (`li.application-question`, `.select`, `.text-input-wrapper`, `fieldset`, `[data-automation-id^="formField-"]`) dropped false positives to **0**.
2. **Ranked title extraction must filter generic action words**: On Greenhouse React, `label[for]` on file inputs resolves to `"Attach"`, and on Rippling comboboxes `aria-label` resolves to `"Search"`. Filtering generic tokens (`attach`, `upload`, `search`, `select`) and checking `<legend>` / explicit label wrappers (`.application-label`, `.file-upload_label`) first raised title accuracy from **64.7% → 92.6%** (100% on Greenhouse React, Lever, and Ashby).
3. **Non-input custom widgets require structural pattern rules**: Ashby renders Yes/No questions as `<button>Yes</button><button>No</button>` inside `[class*="_yesno_"]` with no `<input>` or `role="radiogroup"`. Method B missed 100% of them; Method C/D caught 100% and tagged `non-input-button-group`.
4. **Shadow DOM is a hard wall for XPath and light-DOM selectors**: SmartRecruiters uses 9 Shadow DOM web components (`smartrecruiters-shadow-wc`). Any discovery probe or adapter **must** use recursive `shadowRoot` traversal (`queryAllDeep`) and never rely on `document.evaluate` (XPath) inside Shadow DOM.

---

## 3. Winning Site Discovery Protocol (Method D)

Any explorer bot or developer onboarding a new ATS platform executes this 5-step protocol:

### Step 1 — Run the Automated Discovery Probe
```bash
node /workspace/job-app-filler-review/site-discovery/probe.mjs "<JOB_APPLICATION_URL>" \
  --click-apply \
  --out /workspace/job-app-filler-review/site-discovery/blueprints/<ats-slug>.json
```
If the site is multi-step or auth-gated (like Workday, iCIMS, Taleo), navigate to each step in the browser and inject `runAllMethodsInPage()` from `probe.mjs` at every step to capture a blueprint per step.

### Step 2 — Inspect the Emitted Site Blueprint JSON
Review the blueprint's top-level diagnostics:
- `usesShadowDom` & `shadowHosts`: If `true`, adapter must use `queryAllDeep` (no XPath).
- `visibleIframes`: Check if the application form itself is cross-origin embedded (e.g., Greenhouse/Lever embedded iframe — ensure `manifest.json` has `all_frames: true` and matching host permissions).
- `widgetLibraries`: Reuse shared JAF widget handlers (`react-select`, `select2`, `aria-combobox`, `custom-file-dropzone`, `custom-yesno-buttons`).
- `containerPatterns`: Top repeating CSS/attribute wrappers that identify field boundaries.
- `anomalies[]`: Every field with `missing-title`, `low-confidence-title`, `non-input-button-group`, `hidden-file-input`, or `inside-shadow-dom`.

### Step 3 — Choose Adapter Mode (`recommendedAdapterMode`)
1. **Declarative Blueprint Adapter** (fast path — e.g., **Lever**, **Ashby**, **BambooHR**, **JazzHR**):
   When `usesShadowDom === false` and `customWidgetCount <= 40%` of fields, add a compact declarative site config (`hostPatterns`, `formRootSelector`, `fieldContainerSelectors`, `titleOverrides`, `sectionSelector`, `customWidgetHooks`) consumed by JAF's shared generic/declarative engine.
2. **Thin Custom Adapter** (complex SPA/Shadow path — e.g., **Greenhouse React**, **Rippling**, **SmartRecruiters**, **Workday**, **iCIMS**):
   Use the Site Blueprint's verified `containerPatterns` and `widgetLibraries` to scaffold a thin adapter subclassing `BaseFormInput` that only overrides what is genuinely site-specific (Shadow DOM traversal, custom combobox open/select, repeating section numbering, or anomaly title selectors).

### Step 4 — Resolve Every Flagged Anomaly
Never ship an adapter with unresolved blueprint anomalies:
- `missing-title` / `low-confidence-title`: Inspect the field's parent/sibling DOM in DevTools and add a targeted title selector rule (e.g., Rippling's dropzone header or preceding label div).
- `custom-dropdown-requires-click-or-type`: Verify whether options render in a portal at `document.body` (common in React-Select, MUI, Rippling, Workday) and test keyboard (`ArrowDown` + `Enter`) vs click selection.
- `hidden-file-input`: Verify setting `input.files = dataTransfer.files` + dispatching `change` (and `input`) updates the ATS's visible filename state.
- `non-input-button-group`: Implement `currentValue()` by reading `aria-pressed` / active class on the Yes/No buttons, and `fill()` by clicking the matching button.
- **Repeating sections** (Education / Work History): Verify adding/removing an entry dynamically re-indexes `section` (e.g., `education 1`, `education 2`) via `MutationObserver`.

### Step 5 — Live Dry-Run Verification (Stop Before Submit)
Load the built extension in Chrome, navigate to **at least 2 real live jobs** on the target ATS, run sequential fill + `window.__jaf.scanFields()`, verify every field visually and programmatically, capture a screenshot, and **always stop before clicking Submit**.

---

## 4. Quality Rubric & Acceptance Checklist

A new site adapter (or declarative blueprint) is **Ready for PR** only when it passes every gate:

| Gate | Requirement | Target |
|---|---|---|
| **1. Field Recall** | Percentage of visible user-fillable fields detected (including hidden file inputs & custom button groups) | **>= 95%** (100% on core contact/resume/dropdown fields) |
| **2. Field Precision** | Zero duplicate registrations per logical field; zero captcha/honeypot/search-bar false positives | **100%** (0 duplicates) |
| **3. Title Accuracy** | Clean, human-readable `fieldName` matching the visible prompt (no `*`, helper text, `"Attach"`, or raw input `name`) | **>= 95%** exact match |
| **4. Canonical `fieldType` Accuracy** | Every field maps to the right canonical JAF `fieldType` so cross-site answers reuse cleanly | **100%** |
| **5. Custom Widget Fill & Readback** | Custom dropdowns, multi-selects, radio/button groups, dates, and file dropzones pass `fill()` -> `isFilled() === true` | **100%** of supported widgets |
| **6. Dynamic & Repeating Fields** | Dependent fields appearing mid-fill and added/removed repeating sections auto-register with accurate `section` | Verified on >= 1 live form |
| **7. UI & CSS Isolation** | JAF widgets/badges mount inside Shadow DOM with zero host-page layout breakage or overlap | Visually verified via screenshot |
| **8. Bot API Parity** | `window.__jaf.scanFields()`, `fillKnown()`, `fillFields(map)`, and `getStatus()` return clean JSON for every field | Verified in console |
| **9. Safety** | Never clicks Next/Submit automatically; never mutates hidden CSRF/honeypot inputs | Verified |

---

## 5. Recommended Next ATS Platforms for Explorer Bots

Run `probe.mjs` on these high-value ATS platforms next (ordered by ROI for NYC / US-Remote tech roles):
1. **SmartRecruiters** (`jobs.smartrecruiters.com`) — *High priority*: requires Shadow DOM piercing (`queryAllDeep`) on `oneclick-ui` web components.
2. **Rippling ATS** (`ats.rippling.com`) — *High priority*: 25 fields probed, 80% auto-ready; only needs 3 dropzone title selectors + combobox portal handler.
3. **BambooHR** (`*.bamboohr.com/careers/*`) — Classic clean form; strong candidate for fast Declarative Blueprint.
4. **iCIMS** (`careers-*.icims.com`) — Heavy iframe usage (`#icims_content_iframe`); tests cross-frame injection.
5. **Jobvite** (`jobs.jobvite.com`) — Mid-market staple; clean HTML + custom selects.
6. **Recruitee / Teamtailor / Breezy HR / JazzHR** — Common startup/mid-market boards; ideal for testing Declarative Blueprint generalization.
7. **Oracle Taleo / BrassRing / SuccessFactors** — Enterprise legacy boards; test after modern ATS coverage is complete.
