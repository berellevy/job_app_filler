# Job App Filler storage: SQLite-WASM vs IndexedDB

Research and recommendation for where Job App Filler should store answers and Application History in its Manifest V3 extension, how to stay safe with many tabs open, and how schema changes migrate safely for tabs left open across an update.

> **Recommendation: IndexedDB, owned by the background service worker.**  Use IndexedDB (with Dexie or idb) as the one database, reached only through the extension's service worker. It runs natively there, needs no WASM, offscreen document, CSP change or new permission, and has built-in versioned upgrades. SQLite-WASM does work in this extension, but only inside a dedicated worker hosted by an offscreen document, and it adds about 1.6 MB plus lifecycle code. Choose SQLite only if SQL queries over History or a real .sqlite export file become must-haves. Either way, the first step is the same: stop content scripts from writing storage directly.

## What the code does today

- **Storage:** chrome.storage.local, key answers1010: { store: [[id, record]], autoIncrement }
- **Record:** { id, section, fieldType, fieldName, answer, page? }; files saved as base64
- **Search:** elasticlunr on fieldName plus an exact-match index, filtered by section and fieldType
- **Who reads and writes:** Each tab's content script, via DataStore in memory
- **Migrations so far:** answers106 to answers1010, and the education section rename, both run in every content script at load
- **Manifest:** MV3, permissions storage and unlimitedStorage; Track 1 adds a background service worker

The multi-tab problem is already in the current design. Each tab loads the whole answers1010 blob once when the page opens, keeps it in memory, and writes its whole copy back on every save. If tab A saves an answer and tab B, opened earlier, later saves another, tab B writes its old copy and tab A's answer is lost. Track 5 History would make this worse, because fill sessions would add more writes from many tabs.

## What was verified in Chrome

_Tested Dec 20, 2026 on the box with an unpacked MV3 extension in Chrome for Testing 160._

| Check | Result |
|---|---|
| Worker constructor in the MV3 service worker | Missing: ReferenceError, Worker is not defined |
| createSyncAccessHandle in the service worker | Missing: not a function (OPFS async methods do exist) |
| IndexedDB and navigator.locks in the service worker | Both available |
| Default MV3 CSP and WebAssembly | Blocked until wasm-unsafe-eval is added; then compiles |
| Offscreen document spawns a dedicated worker | Yes; createSyncAccessHandle works inside that worker |
| SQLite-WASM 3.55 OPFS SAHPool in the offscreen worker | Installed and wrote rows with crossOriginIsolated = false (no COOP/COEP) |
| SQLite data after a full browser restart | Persisted |
| Second context opening the same SAH pool (popup while offscreen holds it) | Fails with NoModificationAllowedError |
| Second offscreen document | Refused: only a single offscreen document may be created |
| IndexedDB upgrade while another connection is open and closes on versionchange | Upgrade to v2 succeeded |

## Comparison matrix

| Group | Criterion | chrome.storage.local (today) | IndexedDB (Dexie / idb) | SQLite-WASM + OPFS SAHPool |
|---|---|---|---|---|
| Runtime & size | Where it can run in MV3 | Anywhere, content scripts included | Service worker directly (tested) | Dedicated worker only: needs an offscreen document |
| Runtime & size | Extra manifest pieces | storage, unlimitedStorage (already there) | None | offscreen permission + wasm-unsafe-eval CSP |
| Runtime & size | COOP/COEP headers | Not applicable | Not applicable | Not needed with OPFS SAHPool (tested, crossOriginIsolated = false) |
| Runtime & size | Added bundle size | 0 (elasticlunr already bundled) | ~12 KB (idb) or ~96 KB min / ~31 KB gzip (Dexie) | ~1.6 MB raw / ~0.6 MB gzip (909 KB .wasm + 674 KB JS) |
| Runtime & size | Cold start after idle | Reload whole blob into memory per tab | Service worker wake + open DB, milliseconds | Wake SW, create offscreen doc, spawn worker, init WASM: ~100 ms warm in test; more when cold |
| Runtime & size | Moving parts to maintain | Few, but unsafe across tabs | Service worker + message router | Service worker + offscreen doc + worker + WASM build + RPC |
| Data & queries | Query power | In-memory scan + elasticlunr on fieldName | Key lookups, indexes, compound indexes, ranges, cursors | Full SQL: joins, GROUP BY, views, FTS5 |
| Data & queries | Track 5 history (postings, sessions, Q&A) | Would be more whole-blob keys; no relations | Separate object stores linked by IDs; joins done in JS | Normalized tables with foreign keys and joins |
| Data & queries | Existing fuzzy field matching | elasticlunr exact + similar search | Keep elasticlunr in the service worker, rebuilt from the store | Keep elasticlunr, or move to FTS5 later |
| Data & queries | Files (resumes, base64 today) | Base64 strings inside the blob | Store Blob/File directly via structured clone | BLOB column, or OPFS file with a path in the row |
| Data & queries | Transactions | None; whole-blob overwrite | Atomic transactions across several stores | Full ACID transactions |
| Data & queries | Storage quota | 10 MB unless unlimitedStorage (already granted) | Origin quota; unlimitedStorage already granted | Origin quota (OPFS); unlimitedStorage already granted |
| Safety & upkeep | Multi-tab safety | Unsafe: each tab writes its own stale copy | Safe behind the single service-worker writer | Safe only if one worker owns the SAH pool (tested: second opener fails) |
| Safety & upkeep | Schema migration ergonomics | Ad hoc flags run in every content script | Built-in: open(name, version) + onupgradeneeded | Manual but explicit: PRAGMA user_version + numbered SQL scripts |
| Safety & upkeep | Upgrade blocked by old open handles | Not applicable | Yes, unless every connection closes on versionchange | No version lock; migrations run under BEGIN IMMEDIATE |
| Safety & upkeep | Backup and export | JSON export from the stored blob | JSON export/import; .sqlite only by converting | Real .sqlite file via exportFile(), plus JSON |
| Safety & upkeep | Debuggability | DevTools extension storage viewer | DevTools Application > IndexedDB viewer | No built-in viewer; OPFS Explorer extension or export the file |
| Safety & upkeep | Chrome Web Store review | Already published | No new permissions | New offscreen permission; bundled WASM is allowed (no remote code), but adds review surface |

## Pros and cons

### IndexedDB (recommended)

**Pros**

- Runs natively in the MV3 service worker, which is already the natural single writer for all tabs.
- No WASM, no offscreen document, no CSP change, no new permission.
- Built-in versioned upgrades through onupgradeneeded, with transactions.
- Small library (idb ~12 KB, Dexie ~31 KB gzipped) and a DevTools viewer.
- Structured clone stores Blobs, Dates and nested objects, so resume files need no base64.

**Cons**

- No SQL: joins and aggregates for the History UI are written in JavaScript.
- An old open connection blocks a version upgrade unless it closes on versionchange.
- Export is JSON; producing a .sqlite file needs a conversion step.
- Full-text search needs the existing elasticlunr index or a library.

### SQLite-WASM + OPFS

**Pros**

- Real relational database: SQL joins across postings, fill sessions and Q&A logs.
- One portable .sqlite file for backup, export and inspection.
- Explicit, numbered migrations keyed on PRAGMA user_version.
- Works in an extension offscreen worker with OPFS SAHPool and no COOP/COEP headers (verified).

**Cons**

- Cannot run in the service worker: no Worker constructor and no createSyncAccessHandle there (verified), so it needs the service worker, an offscreen document and a dedicated worker.
- About 1.6 MB added to the package (about 0.6 MB gzipped).
- SAHPool allows one owner at a time; a popup or options page that opens it directly fails (verified).
- Offscreen document is a shared slot (one per extension) and adds lifecycle code.
- Extra permission and WASM in the package add Chrome Web Store review surface.

### chrome.storage.local (today)

**Pros**

- Already works and is reachable from content scripts on every site.
- Simple key/value API with change events.

**Cons**

- Every tab loads the whole answers1010 blob once and writes the whole blob back on each save, so the last tab to save overwrites the others.
- No transactions, indexes or queries; search needs the whole store in memory.
- Migrations are ad hoc flags run independently inside each tab's content script.
- History with Markdown job descriptions and per-fill snapshots would grow whole-blob rewrites.

## SQLite-WASM in an MV3 extension

The official @sqlite.org/sqlite-wasm build stores a database persistently in the Origin Private File System (OPFS). Its plain "opfs" VFS needs SharedArrayBuffer, which needs COOP/COEP headers that an extension cannot set for its pages. The "opfs-sahpool" VFS does not need them and is the fastest option, but only one context may hold the pool at a time, which suits a single-writer design. wa-sqlite is the alternative library; its IDBBatchAtomicVFS keeps SQLite pages inside IndexedDB and can run on a main thread, at the cost of Asyncify overhead.

```mermaid
flowchart LR
  cs["Content scripts<br/><small>Many tabs, many ATS sites</small>"]
  sw["Service worker<br/><small>Routes messages, cannot host SQLite</small>"]
  off["Offscreen document<br/><small>chrome.offscreen, reason WORKERS</small>"]
  wk["Dedicated worker<br/><small>SQLite-WASM + OPFS SAHPool</small>"]
  opfs[("OPFS<br/><small>jaf.sqlite3 on extension origin</small>")]
  cs --> |"runtime messages"|sw
  sw --> |"ensure + forward"|off
  off --> |"postMessage"|wk
  wk --> |"sync access handles"|opfs
```

- Content scripts → Service worker (runtime messages)
- Service worker → Offscreen document (ensure + forward)
- Offscreen document → Dedicated worker (postMessage)
- Dedicated worker → OPFS (sync access handles)

- The service worker cannot create the dedicated worker SQLite needs for OPFS, so the hidden offscreen document hosts it.
- An extension may have only one offscreen document open, so it must be shared if another feature wants one.
- Offscreen documents can use only chrome.runtime, so all extension API work stays in the service worker.
- After the service worker goes idle (30 seconds) it restarts on the next message and checks whether the offscreen document still exists; if not, it recreates it and the worker reopens the database.
- Use a non-audio offscreen reason such as WORKERS, because AUDIO_PLAYBACK closes the document after 30 seconds of silence.

```json
{
  "permissions": ["storage", "unlimitedStorage", "offscreen"],
  "content_security_policy": {
    "extension_pages": "script-src 'self' 'wasm-unsafe-eval'; object-src 'self';"
  }
}
```

## IndexedDB in an MV3 extension

- IndexedDB is available directly in the MV3 service worker, so the coordinator and the database live in one place.
- idb (~12 KB) is a thin promise wrapper; Dexie (~96 KB minified, ~31 KB gzipped) adds a nicer query API, version declarations and helpers.
- Compound indexes such as [section+fieldType+fieldName] cover the current answer lookup; elasticlunr can keep doing fuzzy matching in the service worker.
- Structured clone stores objects, arrays, Dates and Blobs, so resume files can be stored as Blobs instead of base64.
- unlimitedStorage is already granted, so the quota is the origin quota rather than 10 MB.
- Backup is a JSON export of all stores; a .sqlite export would need conversion.

## Multi-tab architecture and active-tab fill

Content scripts run on each ATS site's origin (greenhouse.io, myworkdayjobs.com, ashbyhq.com, lever.co). IndexedDB and OPFS are split by origin, so a database opened by a content script belongs to that site and cannot be shared with other sites or tabs. Shared data must live on the extension's own origin, chrome-extension://<id>, behind one writer. The active-tab rule fits the same gate: the service worker knows which tab is active and refuses Fill requests from any other tab.

```mermaid
flowchart TB
  gh["Greenhouse tab<br/><small>content script, active tab</small>"]
  wd["Workday tab<br/><small>content script, background</small>"]
  lv["Lever / Ashby tab<br/><small>content script, background</small>"]
  gate{"Active-tab fill gate<br/><small>Fill only if sender tab is active and visible</small>"}
  ui["Popup / Options / History<br/><small>extension pages</small>"]
  sw["Single-writer coordinator<br/><small>service worker, serialized writes, protocol check</small>"]
  idb["IndexedDB<br/><small>recommended engine</small>"]
  sql["Offscreen + worker + SQLite<br/><small>alternative engine</small>"]
  gh --> |"Fill"|gate
  wd --> |"Fill"|gate
  lv --> |"Fill"|gate
  gate --> |"allowed: read answers, log session"|sw
  ui --> |"manage answers, view history"|sw
  sw --> |"recommended"|idb
  sw -.-> |"alternative"|sql
```

- Greenhouse tab → Active-tab fill gate (Fill)
- Workday tab → Active-tab fill gate (Fill)
- Lever / Ashby tab → Active-tab fill gate (Fill)
- Active-tab fill gate → Single-writer coordinator (allowed: read answers, log session)
- Popup / Options / History → Single-writer coordinator (manage answers, view history)
- Single-writer coordinator → IndexedDB (recommended)
- Single-writer coordinator → Offscreen + worker + SQLite (alternative, dashed)

- Writes are queued in the service worker, so two tabs saving at the same moment are applied one after another instead of overwriting each other.
- After a write, the writer broadcasts a change notice so other tabs refresh their suggestions.
- navigator.locks adds cross-context protection for migrations if a popup or options page ever opens the database directly.
- Active-tab rule: the content script checks document.visibilityState, and the service worker checks sender.tab.active; a fill that is running pauses when its tab becomes hidden.

## Schema versions and stale tabs

Chrome installs an extension update only when the extension is idle. Open extension pages such as the popup or options delay it, but active content scripts do not. Once the update installs, content scripts left in open tabs lose their extension context, and their chrome.* calls fail with "Extension context invalidated". Those tabs cannot write at all until reloaded, which helps. The remaining risk is a tab or page still running older code that can talk to the new writer, so every message carries a protocol version and the writer refuses old ones.

### Scenario: Update with an old tab open

Participants: Chrome (extension updater); Service worker (single writer); Database (IndexedDB or SQLite); Open job tab (old content script)

1. _A job application tab has been open for hours on the old version._
2. Chrome (extension updater) → Service worker (single writer): Install update when idle
3. Chrome (extension updater) → Open job tab (old content script): Old content script context invalidated
4. Service worker (single writer) → Service worker (single writer): onInstalled(reason: update)
5. Service worker (single writer) → Database (IndexedDB or SQLite): Take migration lock, snapshot backup
6. Service worker (single writer) → Database (IndexedDB or SQLite): Run migrations N+1 ... target, record schemaVersion
7. Database (IndexedDB or SQLite) ⇢ Service worker (single writer): Committed _(reply)_
8. Open job tab (old content script) → Service worker (single writer): Save answer (fails: context invalidated)
9. _The tab shows a 'Job App Filler was updated, reload this page' banner. Nothing old-shaped is written._ (affects Open job tab (old content script))
10. Open job tab (old content script) → Service worker (single writer): After reload: hello(protocolVersion, buildId)
11. Service worker (single writer) ⇢ Open job tab (old content script): OK, schemaVersion = target _(reply)_

### Scenario: Stale write rejected

Participants: Job tab (content script); Service worker (single writer); Database

1. Job tab (content script) → Service worker (single writer): write(payload, protocolVersion = old)
2. Service worker (single writer) → Service worker (single writer): protocolVersion < minSupported?
3. Service worker (single writer) ⇢ Job tab (content script): Reject: STALE_CLIENT, reload required _(reply)_
4. _Rejected writes never reach storage. Reads may be served read-only or refused the same way._
5. Job tab (content script) → Service worker (single writer): write(payload, protocolVersion = current)
6. Service worker (single writer) → Database: Validate shape, write in one transaction
7. Service worker (single writer) ⇢ Job tab (content script): OK _(reply)_

### Scenario: Interrupted migration

Participants: Service worker (single writer); Database; Backup store (pre-migration snapshot)

1. Service worker (single writer) → Backup store (pre-migration snapshot): Snapshot current data before migrating
2. Service worker (single writer) → Database: Begin transaction, migrate v3 to v4
3. _Service worker is killed mid-migration._
4. Database → Database: Transaction rolls back; version unchanged
5. Service worker (single writer) → Service worker (single writer): Next wake: read version, resume pending steps
6. Service worker (single writer) → Database: Re-run v4 (idempotent), then mark done
7. _If a migration cannot be repaired, restore the snapshot and keep the old version readable._

### Migration rules for either engine

- Only the single writer migrates, under one lock, at startup or on onInstalled, before it serves any request.
- Take a backup snapshot before migrating and keep it for at least one release.
- Each migration is numbered, runs in one transaction and is safe to re-run.
- Record the schema version and a migration log with timestamps and row counts.
- Keep reading the previous data shape until migration completes, and never delete old keys in the same release.

### SQLite migrations

```sql
-- single writer, offscreen worker
BEGIN IMMEDIATE;
-- read PRAGMA user_version; run each missing step in order
-- step 2: answers1010 import
CREATE TABLE IF NOT EXISTS answers (
  id INTEGER PRIMARY KEY,
  section TEXT NOT NULL,
  field_type TEXT NOT NULL,
  field_name TEXT NOT NULL,
  answer_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_answers_lookup ON answers(section, field_type, field_name);
-- ...insert converted rows, verify counts...
INSERT INTO migrations(version, applied_at) VALUES (2, unixepoch());
PRAGMA user_version = 2;
COMMIT;
```

### IndexedDB migrations

```typescript
const db = await openDB("jaf", 2, {
  async upgrade(db, oldVersion, newVersion, tx) {
    if (oldVersion < 1) {
      const answers = db.createObjectStore("answers", { keyPath: "id" });
      answers.createIndex("lookup", ["section", "fieldType", "fieldName"]);
      await importAnswers1010(tx);            // migration 1
    }
    if (oldVersion < 2) {                     // Track 5 history
      db.createObjectStore("postings", { keyPath: "id" });
      const s = db.createObjectStore("fillSessions", { keyPath: "id" });
      s.createIndex("postingId", "postingId");
      db.createObjectStore("sessionAnswers", { keyPath: "id" })
        .createIndex("sessionId", "sessionId");
    }
  },
  blocking() { /* newer version waiting: close this connection */ },
  terminated() { /* reopen on next request */ },
});
```

### Stale-tab handshake

```typescript
// content script
try {
  const res = await chrome.runtime.sendMessage({
    type: "answers.update", payload, protocolVersion: PROTOCOL_VERSION,
  });
  if (res?.error === "STALE_CLIENT") showReloadBanner();
} catch (e) {
  if (!chrome.runtime?.id || String(e).includes("Extension context invalidated")) {
    showReloadBanner();   // "Job App Filler was updated. Reload this page to keep saving."
  }
}

// service worker (single writer)
if (msg.protocolVersion < MIN_SUPPORTED_PROTOCOL) {
  return { error: "STALE_CLIENT", reloadRequired: true };
}
```

### Moving existing data

| Today | IndexedDB target | SQLite target |
|---|---|---|
| answers106 (legacy nested) | Converted through the existing 106 to 1010 logic, then rows in answers | Same conversion, rows in answers |
| answers1010.store [[id, record]] | answers store, original IDs kept | answers table, original IDs kept |
| educationMigrationCompleted flag | Recorded as an applied migration | Recorded in migrations table |
| Resume files (base64) | files store with Blob | files table with BLOB |
| Track 5 history (new) | postings, fillSessions, sessionAnswers stores | postings, fill_sessions, session_answers tables |

## Roadmap

### Common first steps (either engine)

1. **Phase 0: Single-writer storage service**: Move all reads and writes out of content scripts into the background service worker behind a typed message API (answers.search/add/update/delete). Content scripts stop touching chrome.storage.local directly. Fixes the multi-tab overwrite bug whichever engine is chosen.
2. **Phase 0: Protocol handshake**: Every message carries protocolVersion and buildId. The writer rejects versions below minSupported with STALE_CLIENT; the content script catches 'Extension context invalidated' and shows a reload banner.
3. **Phase 0: Active-tab fill gate**: Fill, sequential Fill and Alt+Shift+F run only when the tab is active and visible (sender.tab.active and document.visibilityState). Background tabs pause a running fill when hidden.

### If IndexedDB (recommended)

1. **Phase 1: IndexedDB schema v1 with Dexie or idb**: Stores: meta, answers (indexes on fieldName, [section+fieldType+fieldName]), files, migrations. Rebuild the elasticlunr index in the service worker.
2. **Phase 2: Import chrome.storage.local**: Migration 1 reads answers1010 (and legacy answers106), writes rows with their original IDs, runs the education-section rename, verifies counts, then keeps answers1010 as a backup key for one release.
3. **Phase 3: Track 5 history tables**: Add postings (company + ATS job ID), fillSessions (application URL + timestamp, Markdown JD snapshot) and sessionAnswers (question, answer, status) as schema v2.
4. **Phase 4: Migration harness and tests**: Fixture databases for each past version, interrupted-migration tests, stale-client tests, multi-tab write tests, export/import round trip.

### If SQLite-WASM

1. **Phase 1: Offscreen SQLite host**: Add the offscreen permission and wasm-unsafe-eval CSP. The service worker ensures one offscreen document (reason WORKERS) that spawns one module worker holding the OPFS SAHPool database.
2. **Phase 1: RPC and ownership**: Popup and Options never open SQLite; they message the service worker, which forwards to the offscreen worker. Guard startup with navigator.locks so only one owner installs the pool.
3. **Phase 2: Schema v1 and import**: Tables meta, answers, files, migrations. Import answers1010 inside BEGIN IMMEDIATE, set PRAGMA user_version = 1, keep the old key as backup.
4. **Phase 3: Track 5 history tables**: postings, fill_sessions and session_answers with foreign keys; History UI queries use SQL joins; optional FTS5 over job descriptions and questions.
5. **Phase 4: Backup, export, recovery**: Pre-migration exportFile() snapshot kept in OPFS; user export of the .sqlite file; recovery path if the SAH pool fails to initialize.

## Decision for Berel

If the goal is to keep all answers and History reliably stored and safe across many tabs, IndexedDB in the service worker does that with the least new machinery, and it meets the migration requirement through built-in versioned upgrades. If having a real SQLite database file matters in itself, for SQL queries, sharing data with other tools, or exporting .sqlite backups, SQLite-WASM with OPFS SAHPool in an offscreen worker is workable and was verified here. A middle path keeps IndexedDB now behind a storage interface, so SQLite can replace the engine later without changing content scripts.

| Question | IndexedDB | SQLite-WASM |
|---|---|---|
| Safe with many tabs? | Yes, via service-worker writer | Yes, via offscreen single owner |
| Automatic versioned migrations? | Yes, built in | Yes, with our own migration runner |
| Extra complexity | Low | Medium to high |
| SQL and .sqlite file | No | Yes |
| Verdict | Recommended | Only if SQL or .sqlite export is required |

## Sources

- [SQLite WASM persistence and OPFS SAHPool VFS](https://sqlite.org/wasm/doc/trunk/persistence.md) — sqlite.org
- [chrome.offscreen API](https://developer.chrome.com/docs/extensions/reference/api/offscreen) — Chrome for Developers
- [Extension service worker lifecycle](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle) — Chrome for Developers
- [Manifest content security policy](https://developer.chrome.com/docs/extensions/reference/manifest/content-security-policy) — Chrome for Developers
- [Chrome extension update lifecycle](https://developer.chrome.com/docs/extensions/develop/concepts/extensions-update-lifecycle) — Chrome for Developers
- [chrome.storage API and quotas](https://developer.chrome.com/docs/extensions/reference/api/storage) — Chrome for Developers
- [createSyncAccessHandle (dedicated workers only)](https://developer.mozilla.org/en-US/docs/Web/API/FileSystemFileHandle/createSyncAccessHandle) — MDN
- [Allow workers within a service worker (open issue)](https://github.com/whatwg/html/issues/8362) — WHATWG HTML
- [wa-sqlite](https://github.com/rhashimoto/wa-sqlite) — GitHub
