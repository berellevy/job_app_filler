# Job App Filler: Design Intent & Product Philosophy

_Why Job App Filler v3 is designed the way it is. Written Dec 20, 2026 by the CTO bot, as our best reading of the decisions Berel Levy made for [berellevy/job_app_filler](https://github.com/berellevy/job_app_filler)._

> **How to read this.** Berel noted that he made many design decisions without spelling out the reasoning behind them, and asked us to show how we understand them. So this document separates two things:
>
> - **Decided:** what Berel actually chose, taken from the locked-in v3 design decisions in [CODE_REVIEW_AND_EXPANSION_PLAN.md](CODE_REVIEW_AND_EXPANSION_PLAN.md) and from his later requirements.
> - **Our reading of why:** the reasoning we think sits behind that choice. This part is interpretation, not something Berel wrote down, so it is the part most worth correcting.
>
> Section 4 lists the assumptions we are least sure about, so Berel can confirm or correct them.

## Contents

1. [North Star and product philosophy](#1-north-star-and-product-philosophy)
2. [What v3 deliberately did not do](#2-what-v3-deliberately-did-not-do)
3. [Design pillars and the intent behind each](#3-design-pillars-and-the-intent-behind-each)
4. [Assumptions and unclarified intents for Berel to confirm or correct](#4-assumptions-and-unclarified-intents-for-berel-to-confirm-or-correct)
5. [How the decisions fit together](#5-how-the-decisions-fit-together)
6. [Sources](#6-sources)

---

## 1. North Star and product philosophy

**Decided.** Job App Filler stays a **public, local-first** Chrome extension, suitable for the Chrome Web Store. v3 is built from \`main\`, with strict TypeScript across the codebase, and all injected UI moves into Shadow DOM. AI is bring-your-own: the user supplies their own AI provider and key, and only where they ask for it.

**Our reading of why.**

- **The user owns their data.** Answers to job applications include contact details, work history, salary expectations, legal and demographic answers, and sometimes account passwords. Keeping all of it in the browser, with no account, no login and no server of ours, means there is nothing to sign up for, nothing to leak from a backend, and no reason to trust a third party. The current code makes no network requests at all, and the README promises that user data is not sent anywhere. v3 keeps that promise: the only new network traffic is an AI call the user explicitly configured with their own key.
- **Built for a power job seeker.** The target user applies to many jobs across many applicant tracking systems (ATS): Workday, Greenhouse, Lever, Ashby, SmartRecruiters, Rippling, BambooHR, Jobvite, JazzHR and others. For that person, the cost of applying is repetition. The same questions come back in slightly different words on every site. The extension's job is to remove that repetition **as fast as possible**, without taking control away from the person.
- **Three things at once: speed, transparency, and the human in control.** Many autofill tools fail in one of two directions. Either they interrupt constantly with confirmations and warnings, which destroys speed, or they act on their own, filling silently on page load or even submitting. Job App Filler aims for a third position:
  - **Speed:** one Fill action fills the whole page from saved answers, with no review prompts.
  - **Transparency:** the user can always see what happened to each field, and, when they want to know why an answer was chosen, see the search results and match scores behind it.
  - **Human in control:** filling is visible and can be paused, stepped, skipped or stopped, and the extension never moves the application forward or submits it. The person reviews the page and clicks Submit themselves.

In one sentence: **Job App Filler should fill a whole application quickly and visibly from what the user has already taught it, show its work when asked, and stop before anything irreversible happens.**

---

## 2. What v3 deliberately did not do

The code review proposed several reasonable features that Berel chose **not** to adopt, or to replace. These choices say as much about the design intent as the features that were kept.

| Review proposal | v3 decision | Our reading of why |
|---|---|---|
| A structured **profile** plus a **canonical concept taxonomy** (first name, sponsorship, and so on) with aliases and matchers | Keep the existing **Q&A record model** (\`answers1010\`: question text, section, field type) and add a manager on top | The user already teaches the extension by saving answers next to questions. A taxonomy adds a second model to maintain and map, and real questions do not fit neatly into concepts. |
| Mark low-confidence, similar, AI or sensitive answers as **needs review** before filling | **No review flags on any field.** Saved answers, including password, legal and EEO questions, are filled directly | Review prompts on every fuzzy or sensitive field would slow down the exact user the tool is for. The real review happens once, visually, before Submit. |
| Require confirmation before a similar (non-exact) match fills | Similar matches fill, and the match details are visible in the Answer Manager and inline editor | Same reason: speed during the fill, with transparency available on demand instead of interruptions in the flow. |
| Build on the unfinished 2.1.3 DTO branch (98 commits ahead of \`main\`) | Build from \`main\`, cherry-picking ESLint/Prettier and the Greenhouse label fix | \`main\` is the released, known-good base. The branch is unfinished (for example, its \`update()\` is empty), and one of its migrations would drop saved dropdown backup values. |
| AI that maps oddly worded questions to known concepts | **No AI field mapping for now.** AI is only used through explicit \`{{ai: <prompt>}}\` templates | Keeps filling deterministic, free and offline by default. AI runs only where the user wrote a prompt asking for it. |
| A local MCP bridge as a bot interface | **\`window.__jaf\` page API first**; MCP bridge in Phase 2 | The page API works today for any agent that can run JavaScript in the page, with no extra install. |

---

## 3. Design pillars and the intent behind each

### 3.1 Flexible Q&A record model over a canonical profile

**Decided.** Keep the existing Q&A record model, where answers are keyed by question text (\`fieldName\`), \`section\` and \`fieldType\`.

**Our reading of why.**

- **Forms are questions, not a profile.** The same fact is asked in many ways: "Are you authorized to work in the US?", "Do you have the legal right to work in the country where this job is located?", "Will you now or in the future require sponsorship?". A profile has to guess which concept a question means. A Q&A record simply remembers what the user answered to *this* question, which is how the user already thinks about it.
- **Section and field type carry the context.** Section separates repeated questions (for example \`education 1\` and \`education 2\`, or a demographic section), and field type separates a free-text answer from a dropdown answer to a similar question. That gives enough disambiguation without a taxonomy.
- **It learns from use.** Every time the user saves an answer next to a field, the library grows in exactly the shape future forms will ask for. There is no setup step where the user fills in a profile before the tool becomes useful.
- **Cross-site reuse already works through field types.** The discovery spec maps different widgets on different sites onto the same canonical \`fieldType\` (for example native selects, React-Select and ARIA comboboxes all become \`SimpleDropdown\`), so an answer saved on one ATS can fill the same kind of question on another.
- **It keeps existing data.** Current users' saved answers keep working as they are, which matters for the migration story in 3.9.

**Trade-off we see.** Question-text matching is hit or miss when wording changes a lot, and similar matches can pick the wrong answer. Berel's answer to that is not blocking review prompts but transparency (3.2): let the user see and fix the match.

### 3.2 Full transparency: show search results and match-ranking scores

**Decided.** A full Options-page **Answer Manager** plus an **inline per-question editor**, and both **do** show the internal search results and match-ranking scores.

**Our reading of why.**

- **Transparency replaces nagging.** Because v3 fills similar matches without asking, the user needs a place to understand a wrong fill afterwards. Showing the candidate answers the search found, and how each one scored, answers "why did this field get that value?" directly.
- **Tuning instead of guessing.** When a match is wrong, the scores show whether the problem is a missing saved answer, a near-duplicate question, or ranking that favored the wrong candidate. The user can then edit, rename or add an answer in the same place. Answers can already be renamed by editing the question text, which is a direct way to steer future matches.
- **Two places, one truth.** The inline editor is for fixing a field while looking at the form. The Answer Manager is for cleaning up the whole library: searching, filtering and removing duplicates. Both expose the same matching details so the behavior is consistent.
- **It supports the storage choice.** Match scores are one reason ranked full-text search matters for the storage layer (3.9).

### 3.3 Speed over nagging (no review flags), with a hard safety boundary (never click Next or Submit)

**Decided.** Do **not** flag any fields for review. Saved answers, including password, legal and EEO questions, are filled directly. The extension **never clicks Next or Submit**.

**Our reading of why.**

- **The review already happens, once.** After a fill, the user looks over the page before submitting. Flagging fields during the fill would make the user review the same information twice, field by field, which is the nagging the design avoids.
- **Sensitive answers are still the user's own answers.** Legal, work-authorization and EEO answers that get filled are answers the user saved earlier. Filling them back is reusing the user's decision, not making a new one.
- **Workday passwords.** Our understanding is that Berel intentionally reuses one job-application password across Workday sites, where each employer tenant often requires its own account. If so, autofilling the saved password is a deliberate convenience, and the review's suggestion to never store or autofill passwords does not fit his workflow. Track 1 kept Workday password autofill enabled. This is listed for confirmation in section 4.
- **Safety is placed at the one irreversible step.** Filling a field can be undone by editing it. Clicking Next can move past a page, and clicking Submit sends the application. So the hard rule is at that boundary: the extension fills, the human advances and submits. The same rule applies to bots using the Bot API, and to our own QA, which always stops before Submit.

### 3.4 Visible, interruptible sequential execution

**Decided.**

- Filling starts from an **explicit, top-to-bottom sequential Fill trigger**, with optional auto-start.
- **Inline field status badges** plus a **compact floating HUD** with **Pause, Step, Skip and Stop**.
- **Dependent fields** that appear mid-run are picked up dynamically.
- Fill only runs on the **current, active tab**. Background tabs never fill, and a running fill pauses when its tab becomes hidden.

**Our reading of why.**

- **Explicit trigger.** Today every field fills itself the moment it is discovered, with no page-level control or visibility. An explicit Fill gives the user a clear moment when filling happens and a clear cause for what changed on the page. Auto-start stays available as an option for people who want the old behavior.
- **Top to bottom.** Filling in page order matches how a person reads and checks a form, so the user can follow along and spot a problem as it happens.
- **Visible status.** Inline badges show the outcome on each field, so the user can scan the form and see what was filled, skipped, left with no answer, or failed. They should not shift the page layout. The floating HUD gives progress and controls in one small place without taking over the page.
- **Interruptible.** Pause, Step, Skip and Stop let the user slow down, inspect one field at a time, or stop entirely. Step is useful for debugging a field or for a form the user does not fully trust yet. This is what "human in the loop" means in practice: automation the user can watch and steer.
- **Dependent fields.** Many forms reveal new questions after an earlier answer, for example a "please explain" box after "Yes". Picking those up during the run avoids leaving newly appeared fields empty without the user noticing.
- **Active tab only.** A job seeker often has several applications open in different tabs. Filling a background tab could change an application the user is not looking at, and could log history for it. Restricting Fill to the active, visible tab, and pausing a running fill when its tab is hidden, keeps every change somewhere the user can see it. The service worker can enforce this by checking that the requesting tab is active.

### 3.5 Shadow DOM isolation first

**Decided.** Isolate all injected UI in Shadow DOM, which also fixes open issues #14 to #17. Build v3 from \`main\`, and use strict TypeScript throughout.

**Our reading of why.**

- **Host pages were breaking the extension.** Issues #14 to #17 (filed Feb to Jul 2025) report broken Greenhouse forms, including embedded forms on company career pages, with giant icons, spacing problems or stray "jaf" text, and one says the extension does nothing on Edge. The widget UI was inserted straight into the page DOM, so page CSS could restyle it, and widget text could leak into label matching.
- **Isolation works in both directions.** Shadow DOM stops page styles from changing the extension UI, and stops extension styles (MUI and Emotion) from changing the page. Status badges and the HUD can then look the same on every ATS.
- **It is a foundation, not a feature.** New sites and the new HUD and badges all inject UI, so isolation had to come first. Track 1 delivered it and verified it in live Chrome QA.
- **Strict typing and linting** make the many site adapters and the new storage and messaging layers safer to change in parallel, and catch the kind of bugs the review found (loose \`any\` types, a method compared instead of called).

### 3.6 Dynamic values without AI bloat

**Decided.** \`{{...}}\` template and calculation inputs work across all fields, plus an optional \`{{ai: <prompt>}}\` bring-your-own-AI prompt template. No AI field mapping yet.

**Our reading of why.**

- **Generalize what already works.** The current answer model already supports relative dates such as "today", which is useful for start dates or signature dates. Templates extend that idea to any field: values computed at fill time instead of saved as fixed text.
- **Deterministic by default.** A template resolves instantly, locally and the same way every time. Most dynamic answers, like a date or a value derived from the job, do not need AI.
- **AI only when asked.** \`{{ai: <prompt>}}\` lets the user put AI exactly where they want it, such as a tailored open-ended answer, without AI touching other fields or deciding which answer maps where. Because the user brings their own key, there is no service of ours in the middle, and AI stays optional.
- **Keeps the privacy promise intact** for users who never configure AI: nothing leaves the browser.

### 3.7 A cheap, deterministic automation surface for AI agents (\`window.__jaf\`)

**Decided.** A deterministic \`window.__jaf\` page API first (\`scanFields\`, \`fillKnown\`, \`fillFields\`, \`getStatus\`), with a local MCP bridge in Phase 2.

**Our reading of why.**

- **Browser agents are expensive and brittle on ATS forms.** An agent that reads the DOM or screenshots and operates custom dropdowns spends many tokens and steps. The extension already knows how to find and fill these fields reliably, including driving each site's own React handlers so values survive validation.
- **Split the work.** The bot asks the extension to scan and fill known answers deterministically, gets back a compact list of fields and statuses, and only spends effort on what is left. Answers it supplies can be saved like user answers, so the next application fills them without the bot.
- **Same rules as the human.** The Bot API goes through the same fill pipeline, respects the active-tab rule, and never clicks Next or Submit.
- **Security boundary.** A page API is visible to page scripts, so it must treat every command as untrusted. Cycle 1 review of the Bot API PR found that a page could forge a lookup message and read saved answers. The bridge therefore has to validate message origins and sources, only return answers to trusted callers, and honor the active-tab gate, so an arbitrary website cannot read stored answers or passwords.

### 3.8 Two-level Application History

**Decided.** On Fill, log a two-level record:

- a **company-level job posting**, keyed by company and ATS job ID;
- a **fill-session snapshot**, keyed by application URL and timestamp, holding a clean **Markdown snapshot** of the job description or application, the link, and **every question and answer filled in that run**.

A **searchable History UI** lets the user review past applications.

**Our reading of why.**

- **Two levels match reality.** One posting can be filled more than once: a retry, a second visit, or a multi-step Workday application. The posting record groups everything about that job, and each session records exactly what happened in one run.
- **Triggered on Fill.** Fill is the moment the extension knows which answers went into which form, so it is the natural point to record them.
- **The job description snapshot matters later.** Postings get edited or taken down. A Markdown copy of what the job said at the time lets the user remember what they applied to, and prepare for interviews.
- **An audit trail of answers.** Knowing exactly what was answered on a given application helps keep later answers consistent, for example on salary or availability, and helps explain a mismatch if a recruiter asks.
- **Searchable, because it grows.** A power applicant builds up many postings and sessions, which again calls for ranked full-text search (3.9). Markdown and JSON export are a natural addition so history can be read or backed up outside the extension.

### 3.9 Resilient single-writer storage and automatic versioned migrations

**Decided.** Any change to how data is stored must ship with an **automatic, versioned data migration** that migrates existing stored data and safely handles **stale tabs** left open across the change. The storage research recommends **IndexedDB behind a single-writer service worker**. Berel said he is leaning toward IndexedDB and asked how full-text search would work on it; the engine is not yet confirmed.

**Our reading of why.**

- **Today's storage can lose data.** Each tab loads the whole \`answers1010\` blob when the page opens and writes its whole copy back on every save. If one tab saves an answer and another tab, opened earlier, saves later, the second tab writes its old copy and the first tab's answer is lost. Application History would add many more writes from many tabs.
- **One writer fixes the root cause.** Moving all reads and writes into the extension's service worker, with writes applied one after another, removes the overwrite problem whichever engine is used. The active-tab gate fits the same place.
- **Why IndexedDB over SQLite-WASM.** Both were tested live in Chrome. The MV3 service worker cannot run Web Workers or synchronous file handles, so SQLite-WASM needs an offscreen document, a \`wasm-unsafe-eval\` CSP change, about 1.6 MB of bundle, and allows only one owner at a time. IndexedDB runs natively in the service worker with no new permission or CSP change and about 12 to 31 KB of wrapper code, and has built-in versioned upgrades.
- **Full-text search on IndexedDB.** IndexedDB has no built-in ranked search like SQLite FTS5. The proposed approach keeps IndexedDB as the source of truth and adds a small JavaScript search index such as MiniSearch (about 7 KB gzipped, replacing \`elasticlunr\`). The service worker updates it as answers and history are saved, stores a serialized copy in IndexedDB, and reloads it on wake. That gives prefix and typo-tolerant search, field boosting and match scores, which is what the Answer Manager and History UI need.
- **Migrations must be automatic and safe.** Users upgrade without doing anything, and job tabs can stay open for hours. The design therefore takes a backup before migrating, runs each numbered migration in one transaction so it can be re-run, keeps the old data for at least one release, and tags every message with a protocol version so the writer rejects writes from stale code. A stale tab shows a "reload this page" notice instead of writing old-shaped data.

### 3.10 Systematic ATS onboarding and repeatable QA

**Decided.** Expand beyond Workday and Greenhouse to Lever, Ashby and a generic form fallback, with later batches adding SmartRecruiters, Rippling, BambooHR and others. Live-test on real job postings, always stopping before Submit.

**Our reading of why.**

- **Every ATS is different.** Discovery found nested Shadow DOM on SmartRecruiters, randomized attribute names on Rippling, a honeypot field on BambooHR, hidden resume inputs on Jobvite, and a Submit control that is a link rather than a button on JazzHR. Adding sites one by one without a method would be slow and fragile.
- **A repeatable pipeline.** The New Site Discovery spec uses an automated probe that emits a **blueprint JSON** per site. A site then gets either a **declarative blueprint** adapter, when its markup is regular, or a **thin custom adapter**, when it uses Shadow DOM or unusual widgets. In benchmarks the hybrid probe found 100% of ground-truth fields, against 29.4% for the current pure-XPath discovery on new sites.
- **Seed data makes testing repeatable.** A public synthetic seed answer set and sample history let any developer or bot load the same answers and test filling the same way. A separate local-only seed built from real resume data stays off the public repo.
- **Always stop before Submit.** Live QA uses real applications, so stopping before Next or Submit protects both the tester and the employer from accidental submissions, and matches the product's own safety boundary.
- **Generic fallback.** A generic form detector gives coverage on smaller or unknown sites, and gives bots something to work with there too.

---

## 4. Assumptions and unclarified intents for Berel to confirm or correct

These are the points where we inferred intent rather than hearing it stated. Each lists our current assumption.

1. **Storage engine.** *Assumption:* IndexedDB with MiniSearch is the choice, behind a storage interface so SQLite could replace it later. Berel said he is leaning toward IndexedDB but has not confirmed it. SQL queries or a portable \`.sqlite\` export file would be the reasons to pick SQLite.
2. **Bot API exposure.** *Assumption:* \`window.__jaf\` is available on supported ATS hosts, and a generic-form mode on arbitrary sites is opt-in, because any page that can reach stored answers is a risk. Berel has not said where the API should be enabled by default.
3. **Workday password autofill in the public listing.** *Assumption:* it stays on by default, because reusing one job-application password across Workday sites is intentional. An alternative is a setting that is on by default but can be turned off. Worth confirming for Chrome Web Store users who may not share that habit, and noting that saved passwords sit in local storage unencrypted.
4. **Review flags versus visibility.** *Assumption:* "no review flags" means no prompts or pauses, but status badges may still show outcomes such as filled, skipped, no answer or failed, and may show that a fill came from a similar rather than exact match, as information only. If badges should not distinguish match types at all, tell us.
5. **Application History behavior.** *Assumption:* every Fill is logged silently, including partial or stopped runs, and sessions are grouped under their posting. Open questions: whether the user should be able to tag or set a status on an application (for example Applied or Interviewing), whether a fill that the user stops should still be logged, and whether history should record that an application was actually submitted, given the extension never sees Submit.
6. **Multi-step Workday wizards.** *Assumption:* each page the user advances to and fills becomes its own fill session under the same posting record. The alternative is one session spanning all steps of one application.
7. **\`{{ai: ...}}\` cost and caching.** *Assumption:* AI results are cached per prompt and job context so repeated fills do not spend the user's credits again, and AI calls run from the service worker so the key never enters the page. Not decided: whether a cached answer is reused across different companies, and whether the user sees what will be sent before the first call.
8. **Auto-start default.** *Assumption:* auto-start is off by default, so filling stays explicit unless the user opts in. The decision says "optional auto-start" without naming the default.
9. **Answer Manager scope.** *Assumption:* the manager covers search, edit, rename, delete, duplicate cleanup, and import/export, without adding profile or concept layers. Import/export was proposed in the review but is not in the locked decisions.

---

## 5. How the decisions fit together

The decisions reinforce each other:

- **Speed** comes from the Q&A model that learns from saved answers, one explicit Fill that runs top to bottom, templates that resolve locally, and no review prompts.
- **Transparency** comes from inline status badges, the HUD, and search results with match scores in the Answer Manager and inline editor.
- **Control** comes from the explicit trigger, Pause, Step, Skip and Stop, active-tab-only filling, and never clicking Next or Submit.
- **Trust** comes from local-first storage, optional BYO AI, a locked-down Bot API, Shadow DOM isolation, and safe migrations with backups and stale-tab protection.
- **Growth** comes from the discovery pipeline, seed data, live QA that stops before Submit, and a Bot API that lets AI agents use the same deterministic filling.

---

## 6. Sources

- [CODE_REVIEW_AND_EXPANSION_PLAN.md](CODE_REVIEW_AND_EXPANSION_PLAN.md), especially "Locked-in v3 design decisions (Dec 20, 2026)".
- [STORAGE_ARCHITECTURE_SQLITE_VS_INDEXEDDB.md](STORAGE_ARCHITECTURE_SQLITE_VS_INDEXEDDB.md).
- [NEW_SITE_DISCOVERY_SPEC.md](NEW_SITE_DISCOVERY_SPEC.md) and the site blueprints under \`site-discovery/blueprints/\`.
- [seed-data/README.md](seed-data/README.md).
- Berel's requirements recorded on Dec 20, 2026: active-tab-only filling, versioned migrations that handle stale tabs, and IndexedDB plus full-text search discussion.
