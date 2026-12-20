# Job App Filler: Code Review & Expansion Plan

How the extension works today, the bugs and fragilities found in the code, and a plan for sequential visual filling, better answer management, bring-your-own AI, and a cheap interface for AI bots.

## Summary

- **Repository:** berellevy/job_app_filler (public), default branch main
- **Released version:** 2.1.3 in manifest.json; README and CHANGELOG say 2.1.2
- **Stack:** TypeScript, React 18, MUI 5, Webpack 5, elasticlunr
- **Manifest:** Manifest V3; permissions storage and unlimitedStorage only
- **Supported sites:** Workday (myworkdayjobs.com, myworkdaysite.com), classic Greenhouse (boards.greenhouse.io, boards.eu), new Greenhouse (job-boards.greenhouse.io)
- **Size:** About 8,000 lines across 122 text files; no tests, no linter on main
- **Last activity:** main merged Dec 11, 2024; unmerged branch 11-213-code-reorg-2-convert-to-dtos is 98 commits ahead, last pushed Feb 11, 2025

The core idea is strong and worth keeping: one class per field type per site, answers saved by the user next to each field, and filling that drives the page's own React handlers so values survive validation and submit. The weak spots are that every field fills itself the moment it is discovered, with no page-level control or visibility; answers are keyed by the raw question text and field type, so reuse across sites is hit or miss; and there is no options page, import/export, AI, or programmatic interface.

> **Before adding features:** Four open GitHub issues (#14, #15, #16, #17, filed Feb to Jul 2025) report broken Greenhouse forms, including embedded forms on company career pages, and one says the extension does nothing on Edge. The widget UI is inserted straight into the page DOM, so page CSS can restyle it. Fixing this and deciding what to do with the unmerged 2.1.3 branch come first.

## Current architecture and how it works today

The extension runs in three contexts, wired in webpack.common.js:

- Content script (src/contentScript/contentScript.ts).
  - Loads the answer store (answers1010.load()), runs migrations (migrate1010, migrateEducation), injects inject.js into the page as a script tag, and mounts a hidden React app that only shows the What's New dialog.
  - Runs a Server (shared/utils/crossContextCommunication/server.ts) that listens for DOM CustomEvents named with a per-build UUID (CONTENT_SCRIPT_URL, generated in webpack.common.js) and answers addAnswer, updateAnswer, getAnswer and deleteAnswer.
- Injected page script (src/inject/inject.ts).
  - Runs in the page's own JS world, which is needed to reach React's internal props on DOM nodes.
  - Picks a site registrar by host: workday, greenhouse (classic) or greenhouseReact (job-boards).
  - Runs a MutationObserver on document.body and re-runs field discovery on every DOM change, so fields added later get registered. Waits until the tab is visible.
- Background script (src/background/background.ts) is an empty placeholder, and the manifest does not even declare a service worker. The popup (src/popup/app/App.tsx) is informational only: What's New, Tutorial, GitHub, Contact.

Field discovery and registration

- Each site folder has xpaths.ts with one XPath per field type, keyed mostly on site attributes (Workday data-automation-id starting with formField-, Greenhouse div.field, job-boards class names like text-input-wrapper and select).
- BaseFormInput.autoDiscover finds matching elements, skips ones already marked with the job-app-filler attribute, and constructs the subclass. The constructor marks the element, starts listenForChanges(), and attaches a small React widget (logo plus Fill, Save and More info buttons) next to the field.
- Repeating sections (education, employment) are tagged with a jaf-section attribute such as "education 1" by Sections.ts (classic) and Section.ts (job-boards). Workday derives the section from the nearest fieldset or role=group heading.
- Search pages are skipped: Workday checks for the jobSearch element; job-boards checks once, at load, for div.application--container.

How a field fills

- The widget's React context (AppContext.tsx) calls handleFill() on mount, so every discovered field fills itself automatically as soon as it appears. There is no fill-page button and no way to turn autofill off.
- Most fill() methods enqueue their work on the singleton fieldFillerQueue (shared/utils/fieldFillerQueue.ts), so fills run one at a time. Some do not: Workday Password and the job-boards TextInput, Textarea and NumberInput fill directly.
- Text fields set input.value and then call the React handler found on the node (getReactProps looks for __reactProps), usually onChange, sometimes onBlur for validated fields.
- Dropdowns open the menu, find the option whose text matches, and click it or fire the React mouse handler. Searchable dropdowns type the answer into the search box first. Workday date parts are filled by setting value minus one and sending ArrowUp.
- File uploads rebuild a File from base64 stored in chrome.storage.local and simulate a drop or change event.
- scrollBack() restores the scroll position after dropdown fills, but the changelog still lists scrolling flying all over the place on job-boards Greenhouse.

How answers are stored and matched

- Storage is chrome.storage.local under the key answers1010: a flat list of records {id, section, fieldType, fieldName, answer} managed by DataStore (contentScript/utils/storage/DataStore.ts), with an exact-name index and an elasticlunr full-text index.
- DataStore.search returns exact fieldName matches first, then similar ones from full-text search, keeps only records with the same fieldType and section, and caps the list at 10.
- page is no longer used for matching (removed in 1.0.9). fieldType is a string like TextInput, SimpleDropdown, SingleCheckbox, MonthYear, MonthDayYear, Year, BooleanRadio, MultiCheckbox, SingleFileUpload or MultiFileUpload. Dropdown-like widgets across sites share SimpleDropdown so answers carry over.
- Fill uses the returned list in order. Text fields use the first answer; dropdowns try each stored answer, and each answer can hold backup values, until one matches an option.
- Similar (non-exact) matches are filled automatically too, with no behavioral difference from exact matches.
- The user saves an answer with the Save button (current value) or edits answers in the More info popup, which shows the path breadcrumbs, match type, values, backup values, file upload, and current value. Answers can be renamed by editing the question text.

## Code review

**Pros**

- Filling goes through the site's own React handlers, so values stick through validation and submit. This is the hard part and it works.
- Clean per-site, per-field-type class structure ported from site_applier, easy to extend to new sites.
- Answer model already supports backup values for dropdowns, relative dates (today), and stored resume files.
- A fill queue already serializes most fills, which is the right base for sequential filling.
- Local-only storage with no network calls; minimal permissions.
- Per-field widget gives inline save and edit right where the user is.

**Cons**

- Autofill is implicit and invisible: no progress, no status, no pause, no opt-out.
- Answers are tied to raw question text, section and internal field type; no profile, no canonical fields, no central manager.
- Site-specific XPaths and class names break when a site changes its markup.
- Widget UI shares the page's DOM and CSS.
- Several concrete bugs listed below; no tests to catch regressions.

Bugs and fragilities found in the code

| Severity | Where | Problem |
|---|---|---|
| High | User issues #14, #15, #16 | Greenhouse and embedded Greenhouse forms reported broken with giant icons or spacing and jaf text. Widgets render in the page DOM, so host CSS can restyle MUI components. main still strips the widget's j a f text out of Greenhouse labels, a sign the widget text was leaking into label matching. |
| High | DataStore.search and fill() | Similar full-text matches are auto-filled when no exact match exists. A differently worded question can silently get the wrong answer, which is risky for legal, sponsorship or demographic questions. |
| Medium | fieldFillerQueue.ts | If a task throws, the error is logged but the caller's promise is never resolved, so anything awaiting that fill hangs. Tasks have no timeout. |
| Medium | greenhouseReact/CheckboxBoolean.ts | Compares this.currentValue (the method itself) instead of this.currentValue(), so the guard never works as intended and a saved false can still check the box. |
| Medium | baseFormInput.save() | Calls saveAnswer, which the content script never registers (it has addAnswer), so that save path fails. It is only reached from the unused backupAnswerList handler, but it is a trap. |
| Medium | greenhouseReact/index.ts | applicationContainerElement is looked up once when the script loads. If a job-boards form renders later (single-page navigation or late load), no fields are ever registered. |
| Medium | inject.ts | Discovery re-runs for every registered field type on every DOM mutation, with no debounce; widget insertion itself causes mutations. |
| Medium | Branch 11-213 migration | simpleDropdownToDropdown keeps only the first backup value of each dropdown answer, which would drop saved backups. |
| Low | greenhouse/Select.ts and Dropdown.ts | Builds XPath with the answer interpolated directly; an answer containing quotes breaks the query, and Select compares against an array value. |
| Low | workday/DropdownSearchable.ts | When several options match, it clicks the first choice, which may not be the intended one. It also removes the dropdown popup element from the DOM to close it. |
| Low | Multi-select fields | greenhouse DropdownMulti, greenhouseReact CheckboxMulti and DropdownMultiSearchable only fill or read one value (noted in the changelog and code comments). |
| Low | workday/BooleanRadio.tsx | Loops with for...in over an array of names, and reads a legend without a null check. |
| Low | stringMatch.ts | The caseSensitive option is inverted: when true, strings are lowercased. |
| Low | contentScript/app/App.tsx | A useEffect with no dependency array adds a new event listener on every render. |
| Low | crossContextCommunication/client.ts | The response timeout is never cleared after a successful reply, and rejections are often unhandled. |

Manifest V3 and Chrome APIs

- Already MV3, which is good. There is no service worker; adding one (background) is the natural home for AI calls, cross-tab coordination, and a side panel.
- inject.js is loaded as a web-accessible script tag. A cleaner MV3 option is chrome.scripting with world MAIN for the page-world code, which also avoids exposing the file to every site.
- chrome.storage.local is fine, but there is no storage change listener, so edits made in one tab or an options page do not refresh widgets in other tabs.
- No side panel, options page, keyboard shortcuts, or context menus yet; all would help the expansion.
- Consider optional host permissions so new sites can be enabled by the user instead of widening the install prompt.

Security and privacy

- The README promise that user data isn't sent anywhere holds today: no network requests exist in the code. Adding BYO AI changes this and needs explicit consent and controls.
- The CustomEvent bridge is visible to page scripts. The channel name is a UUID baked into the bundle, but page code can watch events. A malicious or compromised page could read saved answers, including stored resume files, or write answers. Moving storage calls to chrome.runtime messaging through the content script, and validating senders, closes this.
- Workday password fields are supported and can be saved as answers in plain storage. Passwords should never be stored, or at least never auto-saved.
- Resume files are stored as base64 inside the answer records; fine locally, but they must be kept out of casually shared exports and out of AI prompts unless the user opts in.

Performance and maintainability

- Each field mounts its own React root with MUI, Emotion and the Roboto font import; on long forms that is dozens of roots. A single overlay root in a Shadow DOM would be lighter and isolated.
- Lots of duplicated dropdown logic across the three site folders (open, search, find option, click). A shared dropdown driver with site adapters would cut the duplication.
- Answer types are loosely typed (any everywhere), and conversions between storage formats (106 and 1010) are scattered. The unmerged branch starts fixing this with AnswerDTO classes.
- No tests. Saved HTML snapshots of real Workday and Greenhouse forms would make a good regression suite.
- Version numbers disagree (package.json 1.0.2, README 2.1.2, manifest 2.1.3).

ATS compatibility gaps

- Supported: Workday and both Greenhouse generations. The README roadmap lists iCIMS, which is not implemented.
- Not supported: Lever, Ashby, SmartRecruiters, Workable, Taleo, SuccessFactors, iCIMS, LinkedIn Easy Apply, and generic company forms.
- No generic fallback detector for plain HTML inputs, labels and selects, which would cover many smaller sites and give AI or bots something to work with.
- No shadow DOM handling (some embedded forms and web components) and no special handling for cross-origin iframes beyond all_frames: true.

The unmerged 2.1.3 branch

Branch 11-213-code-reorg-2-convert-to-dtos is 98 commits ahead of main and was last pushed Feb 11, 2025 with the message \"push changes for computer switch\". It adds AnswerDTO classes, a new Answers UI with an add-new-answer flow, ESLint and Prettier, a reusable OneOffTask migration helper, a Windows build fix, and getShallowTextContent for Greenhouse labels. It is unfinished: update() is empty, and some old state code is commented out. It is also a redesign of exactly the answer-management UI Berel wants to improve, so it should be reviewed and either finished or deliberately set aside before new work starts.

## Expansion 1: Sequential filling with visual tracking

Today each field fills itself on mount and most fills pass through a queue, but nothing owns the page as a whole. The change is to add a page-level Fill Session that drives the existing field classes in order.

1. **Field registry**: When a field class is constructed, register the instance in a page-level registry with its element, path, type and current status. Sort by DOM order (compareDocumentPosition) so the sequence follows the page top to bottom.
2. **Stop auto-filling on mount**: Remove the automatic handleFill() in the context. Filling happens when a session runs, or when the user clicks the field's own Fill button. Offer a setting: auto-fill on load (today's behavior), fill on button or shortcut, or fill and pause for review.
3. **Session controller**: States: idle, scanning, running, paused, reviewing, done, cancelled. Supports start, pause, resume, step (fill next field only), skip, retry and cancel. One field at a time, awaiting each fill and its verification.
4. **Resolve the answer before filling**: For each field, compute a decision: value, source (exact saved, similar saved, profile, AI, bot), and confidence. Low-confidence decisions become needs-review instead of being filled.
5. **Verify after filling**: After fill, re-read currentValue() and compare with isFilled(). Mark filled only if verified; otherwise failed, with the reason.
6. **Handle dependent fields**: After each fill, wait briefly for DOM changes (MutationObserver plus a quiet period). Newly appeared fields are inserted into the sequence right after the field that revealed them, then the session rescans at the end.

Visual tracking

| Status | On-field indicator | Meaning |
|---|---|---|
| Pending | Neutral outline and number | In the queue, not reached yet |
| Filling | Animated outline, scrolled into view | Being filled right now |
| Filled | Green check | Filled and verified |
| Skipped | Gray dash | Already filled by the user, skipped by rule, or skipped manually |
| Needs review | Amber question mark | Similar match, AI suggestion, or sensitive question; shows the proposed value |
| No answer | Hollow circle | Nothing saved or matched; click to answer and optionally save |
| Failed | Red exclamation | Fill attempted but not verified; shows the reason and a retry |

- Draw indicators in a Shadow DOM overlay positioned over each field, so page CSS cannot restyle them. This also fixes the reported giant-icon issue.
- Scroll the active field into view smoothly (the existing waitForScrollIntoView helper is a start), unless the user has scrolled manually.
- Add a progress HUD: a small floating panel or a Chrome side panel listing every field with its status, source and value, plus Pause, Step, Skip and Cancel. Clicking a row scrolls to that field.
- Keyboard shortcut to start, pause or step.
- Multi-page flows like Workday: carry the session summary across pages and show a per-page result, but never click Next or Submit automatically.

```ts
type FieldStatus = "pending" | "filling" | "filled" | "skipped"
  | "needs_review" | "no_answer" | "failed";

interface FieldDecision {
  value: unknown;
  source: "exact" | "similar" | "profile" | "rule" | "ai" | "bot" | "none";
  confidence: number;        // 0..1
  reason?: string;
}

interface SessionField {
  id: string;                // stable per page load
  order: number;
  label: string;
  type: string;
  required: boolean;
  status: FieldStatus;
  decision?: FieldDecision;
}
```

## Expansion 2: Customizing and managing answers per field

Today an answer is a value tied to a question's text, section and field type. That works well for repeated identical questions, but it gives the user no single place to see and manage everything, and no notion of who they are. The proposal is a layered answer model, with the existing saved answers kept as one layer.

1. Profile.
  - Structured personal data: name, email, phone, address, links, work authorization, sponsorship, notice period, salary expectation, education and work history entries.
  - Entered once in an options page or side panel, optionally pre-filled by parsing a resume locally.
2. Canonical field taxonomy.
  - A list of concepts such as first name, LinkedIn URL, requires sponsorship, work authorization, years of experience, willing to relocate.
  - Each concept has aliases and matchers (exact, contains, regex) over the normalized question text, plus negative matchers to avoid wrong hits.
  - Map each detected field to a concept with a confidence score.
3. Q&A library.
  - Free-form saved answers for custom questions, migrated from today's answers1010 records.
  - Each entry keeps its question text, matchers, answer variants and tags.
4. Scoped overrides.
  - Per company, per site or ATS, per role type, or per resume version.
  - Resolution order: scoped override, exact saved answer, concept from profile, rule, similar saved answer, AI suggestion.
5. Variants and templates.
  - Short, medium and long versions of open-ended answers, chosen by the field's length limit.
  - Variables such as company, role and hiring manager filled from the job page.
6. Sensitive questions.
  - Demographic, disability, veteran and legal questions default to needs-review or leave for me, never filled from a similar match.

Managing answers

- A full-page answer manager (options page) with search, filters by concept, site, company and field type, usage counts, last used date, and duplicate detection with merge.
- Inline quick edit: when a field is filled wrong, the field indicator offers change answer, which fills the new value and asks whether to save it for this question, this concept, or this company only.
- Learning from corrections: record when the user overwrites a filled value, and propose updating the saved answer or adding a matcher.
- Import and export as JSON (with an optional CSV view), including a backup before migrations.
- Show the match source and confidence on every answer in the More info popup, and require confirmation before similar matches fill.

## Expansion 3: Bring your own AI

AI should fill the gaps that saved answers and rules cannot, mainly mapping oddly worded questions to known concepts and drafting open-ended answers. It should never be needed for ordinary fields.

- Provider abstraction.
  - One interface: listModels, complete, testConnection.
  - Adapters for OpenAI, Anthropic, Google Gemini, OpenRouter, and local servers such as Ollama or LM Studio (OpenAI-compatible endpoints).
  - Optionally Chrome's built-in on-device AI (Prompt API) where available, which keeps data on the device.
- Where calls run.
  - From the background service worker, so API keys never enter the page and site CSP does not block requests.
  - Add optional host permissions for the chosen provider's API domain.
- Key storage.
  - chrome.storage.local, never synced, never exposed to the page or content scripts.
  - Show only the last four characters in settings; allow clearing.
- Model routing.
  - Fast, cheap model: classify a question to a concept, pick the best dropdown option, choose a variant length.
  - Stronger model: only for open-ended prose such as why do you want to work here.
  - Batch every unresolved field on the page into one request.
- Context budgeting.
  - Send the job title, company and a trimmed job description, the relevant profile fields, and compact field descriptors.
  - Cache by a hash of question plus context so repeated questions cost nothing.
- Privacy controls.
  - A clear toggle per data type: profile, resume text, job description.
  - A preview of what will be sent; AI suggestions always land as needs-review unless the user allows auto-accept above a confidence level.
  - Sensitive questions are excluded from AI by default.

## Expansion 4: Cheap and reliable for AI bots

Browser agents normally spend many tokens reading the DOM or screenshots and many steps operating custom dropdowns. The extension already knows how to find and fill these fields deterministically, so a bot can hand it the job and read back a small result.

1. Deterministic first. Saved answers, profile concepts and rules fill most fields with zero tokens. The bot only deals with what is left.
2. Compact field manifest. scanFields() returns a small JSON list instead of the DOM: id, label, type, required, options (only for short lists), current value, status, and the proposed answer with source and confidence.
3. One batched decision. The bot answers all unknown or open-ended fields in a single response, and fillFields(map) applies them through the same verified fill pipeline.
4. Reuse across applications. Answers a bot gives are saved like user answers, so the next application fills them deterministically.
5. Never submit. Bots and the extension stop before Submit; the human reviews.

```json
{
  "page": "My Information",
  "fields": [
    {"id": "f1", "label": "First Name", "type": "text", "required": true,
     "status": "filled", "source": "profile"},
    {"id": "f7", "label": "Will you require sponsorship?", "type": "dropdown",
     "options": ["Yes", "No"], "status": "needs_review", "proposed": "No",
     "source": "similar", "confidence": 0.62},
    {"id": "f9", "label": "Why do you want to join us?", "type": "textarea",
     "maxLength": 1000, "status": "no_answer"}
  ]
}
```

Programmatic interface options

| Interface | How a bot uses it | Notes |
|---|---|---|
| DOM attributes and CustomEvents | Bot reads a JSON manifest from a hidden element or dispatches command events | Works for any agent that can run page JS; the page can see it too, so treat commands as untrusted input |
| Window bridge function | Call a function on window with a command name | Simple for Playwright, Puppeteer and browser-use style agents |
| Extension messaging | chrome.runtime.sendMessage from another extension | Only for extensions marked externally_connectable |
| Local MCP bridge | A small native or localhost helper exposes MCP tools scan_fields, fill_known, fill_fields, get_status | Best for desktop agents and MCP clients; more install work |

Core commands: scanFields(), fillKnown(), fillFields(map), getStatus(), pause(), resume(), highlight(id). Each returns the compact manifest with statuses so the bot never needs a screenshot to know what happened.

## Phased roadmap

1. **Phase 0: Stabilize and choose a base**: Decide whether to continue the unmerged 2.1.3 branch. Reproduce and fix issues #14 to #17 by moving widget UI into Shadow DOM. Fix the queue hang, CheckboxBoolean comparison, similar-match autofill, and the job-boards late-render check. Add saved-page regression tests and align version numbers.
2. **Phase 1: Sequential filling with visual tracking**: Field registry, session controller, per-field status overlays, progress HUD or side panel, pause, step, skip, cancel, verification, and rescanning for dependent fields. Setting for autofill on load versus on demand.
3. **Phase 2: Answer management**: Options page answer manager, profile, canonical concepts and matchers, scoped overrides, variants, sensitive-question rules, inline correction with learning, import and export.
4. **Phase 3: Bring your own AI**: Provider adapters through the background worker, key storage, batched classification and drafting, caching, privacy controls.
5. **Phase 4: Bot interface and more sites**: Compact manifest and command API, then an optional MCP bridge. Generic field detector plus Lever, Ashby and iCIMS adapters.

## Locked-in v3 design decisions (Dec 20, 2026)

These decisions were made after the review above and supersede the proposals and open questions in the earlier sections where they differ.

**Foundation**

- Build v3 from `main`, cherry-picking ESLint/Prettier and the Greenhouse label fix from the unfinished 2.1.3 DTO branch (`11-213-code-reorg-2-convert-to-dtos`).
- Strongly type the entire codebase (strict TypeScript).
- Isolate all injected UI in Shadow DOM, which also fixes open issues #14 to #17.
- Stay public and local-first, suitable for the Chrome Web Store.
- Expand beyond Workday and Greenhouse to Lever, Ashby and a generic form fallback (later batches add SmartRecruiters, Rippling, BambooHR and others).

**Filling UX**

- Filling starts from an explicit, top-to-bottom sequential **Fill** trigger, with optional auto-start.
- Inline field status badges plus a compact floating HUD with Pause, Step, Skip and Stop.
- Dependent fields that appear mid-run are picked up dynamically.
- Never click Next or Submit.
- Fill only runs on the current, active tab; background tabs never fill, and a running fill pauses when its tab becomes hidden.

**Answers, templates, AI and bots**

- Keep the existing Q&A record model (answers keyed by question text, section and field type).
- Do **not** flag any fields for review: saved answers, including password, legal and EEO questions, are filled directly. (This replaces the "needs review" proposal in Expansion 1 and 2.)
- A full Options-page Answer Manager plus an inline per-question editor, which **does** show the internal search results and match-ranking scores.
- `{{...}}` template/calculation inputs work across all fields, plus an optional `{{ai: <prompt>}}` bring-your-own-AI prompt template. No AI field mapping yet.
- Deterministic `window.__jaf` page API first; a local MCP bridge comes in Phase 2.
- Live-test on real jobs from Job Coach, always stopping before Submit.

**Application History**

- On Fill, log a two-level record: a company-level job posting (keyed by company/ATS job ID) and a fill-session snapshot (keyed by application URL + timestamp) holding a clean Markdown snapshot of the job description/application, the link, and every question and answer filled in that run.
- A searchable History UI to review past applications.

**Storage and migrations**

- Any change to how data is stored must ship with an automatic, versioned data migration script that migrates existing stored data and safely handles stale tabs left open across the change. See [STORAGE_ARCHITECTURE_SQLITE_VS_INDEXEDDB.md](STORAGE_ARCHITECTURE_SQLITE_VS_INDEXEDDB.md) for the storage engine research (recommendation: IndexedDB behind a single-writer service worker).

## Open design questions for the grill-me session

_These questions were answered on Dec 20, 2026; see "Locked-in v3 design decisions" above._

- Which codebase to build on: main, or the unfinished 2.1.3 branch.
- Whether fields should still autofill as soon as the page loads, or wait for a Fill action that runs sequentially.
- Where progress is shown: on-field markers, a floating panel, the Chrome side panel, or a mix.
- How much the answer model should change: keep question-text matching and add a manager, or move to a profile plus concept taxonomy.
- Which AI providers and privacy defaults.
- Which bot interface to offer first, and whether bots may fill sensitive fields.
- Which new ATS sites matter most, and whether to publish on the Chrome Web Store.
