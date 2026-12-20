# Job App Filler Bot API (`window.__jaf`)

Job App Filler exposes a deterministic, JSON-serializable page API on `window.__jaf` in the **MAIN** world. External AI browser agents (Playwright, Puppeteer, Chrome DevTools / computer-use agents) can inspect and fill job application forms in a few calls without DOM scraping or screenshot loops.

The API is local-first: saved answers stay in the extension's Chrome storage. Nothing is sent to a remote service.

**Hard safety rule:** no Bot API method clicks Next, Continue, or Submit.

**Active-tab rule:** `fillKnown()` and `fillFields()` run only when `document.visibilityState === 'visible'` and `document.hidden` is false. Hidden tabs can still call `scanFields()`. A hidden-tab fill returns `status: "blocked"` and `filledCount: 0`.

## Availability

After the extension loads on a supported page, wait until `window.__jaf?.ready === true`.

Supported adapters:

| Adapter | Hosts |
| --- | --- |
| `workday` | `*.myworkdayjobs.com`, `*.myworkdaysite.com` |
| `greenhouse` | `*.greenhouse.io` |
| `lever` | `jobs.lever.co`, `*.lever.co` |
| `ashby` | `jobs.ashbyhq.com`, `*.ashbyhq.com` |
| `generic` | known ATS hosts only when a job-application form is present; arbitrary sites are not injected |

On generic pages with no meaningful form fields, `scanFields()` returns an empty `fields` list and does not alter the page.

## Contract

```ts
window.__jaf.version // "1.0.0"
window.__jaf.ready   // boolean

await window.__jaf.scanFields()
await window.__jaf.fillKnown({ overwrite?: boolean, includeDynamic?: boolean })
await window.__jaf.fillFields(input)
await window.__jaf.getStatus()
```

### Field object

Each scanned field includes:

- `id` / `fieldId`: stable deterministic ID for this page
- `label`, `section`, `fieldType`, `required`
- `currentValue`: `string | string[] | boolean | null`
- `options`: `{ value, label }[]` for selects, radios, checkbox groups, comboboxes
- `hasStoredAnswer` / `hasSavedAnswer`
- `matchedScore` / `matchScore`
- `status`: `"unfilled" | "filled" | "error" | "skipped"`

`fieldType` is one of: `text`, `email`, `tel`, `url`, `number`, `textarea`, `select`, `multiselect`, `combobox`, `radio`, `checkbox`, `date`, `file`, `password`, `unknown`.

### `scanFields()`

Returns `{ adapter, url, timestamp, fields }` in top-to-bottom DOM order.

### `fillKnown(options?)`

Fills every field that has a matching saved answer in the local Q&A store, including passwords, legal, EEO, and fuzzy label matches. Auto-fill happens directly; fields are not held back for review.

- `overwrite` (default `false`): refill fields that already have a value
- `includeDynamic` (default `true`): rescan for newly revealed dependent fields, bounded to 5 iterations

Returns summary counts plus:

- `filled`, `unmatched`, `failed` arrays
- `results` per-field outcomes
- `fields` refreshed scan so an agent can see what still needs a value

### `fillFields(input)`

`input` may be either:

- `{ [id]: value }`
- `[{ id, value }]` or `[{ fieldId, value }]`

Supports native inputs, React/Vue/Angular controlled inputs (native value setter + `input`/`change`/`blur`), selects, radios, checkboxes, dates, Lever/Ashby custom controls, and Workday/Greenhouse comboboxes.

File inputs cannot be populated from a string because of browser security rules; those attempts return `status: "error"`.

### `getStatus()`

Returns adapter, URL, `isFilling`, `isActiveTab`, field counts, `fillProgress`, the current field list, and `remainingEmptyRequiredFields` (required fields that are still empty).

## Example: Playwright / Puppeteer

```js
await page.waitForFunction(() => window.__jaf?.ready === true)

const scan = await page.evaluate(() => window.__jaf.scanFields())
const known = await page.evaluate(() => window.__jaf.fillKnown())

const remaining = known.fields.filter((field) => field.status === 'unfilled')
if (remaining.length) {
  await page.evaluate((values) => window.__jaf.fillFields(values), {
    [remaining[0].id]: 'Answer from the agent',
  })
}

const status = await page.evaluate(() => window.__jaf.getStatus())
console.log(status.remainingEmptyRequiredFields)
```

The agent still decides when to click Next/Submit. The extension will not do that.

## Example: Chrome DevTools / computer-use

```js
await window.__jaf.scanFields()
await window.__jaf.fillKnown()
await window.__jaf.getStatus()
```

## Bridge internals

1. A MAIN-world content script (`botApiMain.js`, `"world": "MAIN"`) installs `window.__jaf`.
2. The isolated content script owns Chrome storage and answers Q&A lookups.
3. The two worlds talk over a private `MessageChannel` established at startup. Raw stored answers never cross `window.postMessage`. `scanFields()` only receives `hasStoredAnswer` and `matchedScore`. `fillKnown()` runs inside the isolated content script. Forged `window.postMessage` lookup requests are ignored.


This reuses the same MAIN-world vs isolated split as the existing injected UI script, which already needs page JS access to fill React-controlled inputs.

## Phase 2: local MCP bridge

A future local MCP server can wrap this page API without adding remote telemetry:

1. MCP tools map 1:1 onto `scanFields`, `fillKnown`, `fillFields`, and `getStatus`.
2. The MCP process talks to the active tab through Chrome DevTools Protocol `Runtime.evaluate`, or through a native-messaging host that asks the extension to evaluate the same calls.
3. Tool schemas are the JSON types in this document, so an agent can plan from `scanFields()` and then call `fillKnown()` / `fillFields()`.
4. Keep the safety rule in the MCP server as well: expose fill/inspect tools only; do not add a submit tool that clicks Next/Continue/Submit.

Suggested MCP tool names:

- `jaf_scan_fields`
- `jaf_fill_known`
- `jaf_fill_fields`
- `jaf_get_status`
