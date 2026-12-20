import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { startIsolatedBridge } from '../src/botApi/bridge/isolatedServer'
import { MainWorldBridgeClient } from '../src/botApi/bridge/mainClient'
import { genericAdapter } from '../src/botApi/adapters/generic'
import { scanLeverFields } from '../src/botApi/adapters/lever'
import { createJafRuntime } from '../src/botApi/runtime'
import { safeClick } from '../src/botApi/safety'
import { mountFixture } from './helpers'

function setHiddenTab(hidden: boolean): void {
  Object.defineProperty(document, 'hidden', {
    configurable: true,
    get: () => hidden,
  })
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    get: () => (hidden ? 'hidden' : 'visible'),
  })
}

describe('Cycle 1 review fixes', () => {
  afterEach(() => {
    setHiddenTab(false)
  })

  it('rejects forged window.postMessage lookupAnswers and never returns raw answers', async () => {
    const stop = startIsolatedBridge({
      ping: async () => ({ ready: true }),
      matchMetadata: async (queries) =>
        queries.map((query) => ({
          id: query.id,
          hasStoredAnswer: true,
          matchedScore: 1,
        })),
      fillKnown: async () => ({
        adapter: 'workday',
        filledCount: 0,
        unfilledCount: 0,
        errorCount: 0,
        results: [],
        fields: [],
        filled: [],
        unmatched: [],
        failed: [],
      }),
    })

    const forged: unknown[] = []
    const listener = (event: MessageEvent) => {
      forged.push(event.data)
    }
    window.addEventListener('message', listener)
    window.postMessage(
      {
        source: 'jaf-bot-api',
        direction: 'main-to-isolated',
        requestId: 'forged-1',
        method: 'lookupAnswers',
        data: [{ id: 'pw', label: 'password', fieldType: 'password' }],
      },
      window.location.origin
    )
    await new Promise((resolve) => setTimeout(resolve, 50))
    window.removeEventListener('message', listener)
    expect(
      forged.some(
        (item) =>
          item &&
          typeof item === 'object' &&
          'data' in item &&
          JSON.stringify(item).includes('secret')
      )
    ).toBe(false)
    expect(
      forged.some(
        (item) =>
          item &&
          typeof item === 'object' &&
          (item as { requestId?: string }).requestId === 'forged-1' &&
          (item as { ok?: boolean }).ok === true
      )
    ).toBe(false)

    await new Promise((resolve) => setTimeout(resolve, 20))
    const client = new MainWorldBridgeClient(1000)
    const hits = await client.send<Array<{ answer?: unknown; hasStoredAnswer: boolean }>>(
      'matchMetadata',
      [{ id: 'email-1', label: 'Email', fieldType: 'email' }]
    )
    expect(hits[0]?.hasStoredAnswer).toBe(true)
    expect(hits[0]?.answer).toBeUndefined()
    stop()
  })

  it('refuses fill on a hidden tab and reports isActiveTab', async () => {
    mountFixture('generic.html')
    const api = createJafRuntime({
      lookupAnswers: async (queries) =>
        queries.map((query) => ({
          id: query.id,
          hasStoredAnswer: true,
          answer: 'Ada',
        })),
    })
    setHiddenTab(true)
    const known = await api.fillKnown()
    const filled = await api.fillFields({ missing: 'x' })
    const status = await api.getStatus()
    expect(known.status).toBe('blocked')
    expect(known.filledCount).toBe(0)
    expect(known.error).toMatch(/not active/i)
    expect(filled.status).toBe('blocked')
    expect(filled.filledCount).toBe(0)
    expect(status.isActiveTab).toBe(false)
    expect(status.totalFields).toBeGreaterThan(0)
  })

  it('rejects overlapping fill requests', async () => {
    mountFixture('generic.html')
    const api = createJafRuntime({
      lookupAnswers: async (queries) =>
        queries.map((query) => ({
          id: query.id,
          hasStoredAnswer: false,
        })),
    })
    const first = api.fillKnown({ includeDynamic: true })
    const second = await api.fillFields({})
    await first
    expect(second.error).toBe('fill in progress')
    expect(second.filledCount).toBe(0)
  })

  it('ignores navbar, newsletter, and cookie controls and requires application form fields', () => {
    document.body.innerHTML = `
      <header><form><input name="q" type="search" placeholder="Search" /></form></header>
      <nav><input name="newsletter" type="email" placeholder="Subscribe" /></nav>
      <div class="cookie-banner"><input name="cookieConsent" type="checkbox" /></div>
      <form id="job-apply">
        <label>Full name <input name="name" /></label>
        <label>Email <input name="email" type="email" /></label>
        <label>Phone <input name="phone" type="tel" /></label>
      </form>
    `
    expect(genericAdapter.hasMeaningfulFields?.(document)).toBe(true)
    const labels = genericAdapter.scan(document).map((field) => field.label)
    expect(labels).toEqual(expect.arrayContaining(['Full name', 'Email', 'Phone']))
    expect(labels.join(' ')).not.toMatch(/search|subscribe|cookie/i)

    document.body.innerHTML = `
      <header><input name="q" type="search" /></header>
      <form class="newsletter"><input name="email" type="email" /><input name="name" /></form>
    `
    expect(genericAdapter.hasMeaningfulFields?.(document)).toBe(false)
  })

  it('skips CSS-hidden and honeypot controls', () => {
    document.body.innerHTML = `
      <form id="application">
        <label>Full name <input name="name" /></label>
        <label>Email <input name="email" type="email" /></label>
        <label>Phone <input name="phone" type="tel" /></label>
        <input name="nickname_hpcsaf" style="display:none" />
        <input name="company" style="position:absolute; left:-9999px" />
        <label>Leave this field blank <input name="hp_blank" /></label>
      </form>
    `
    const labels = genericAdapter.scan(document).map((field) => field.label.toLowerCase())
    expect(labels).toEqual(expect.arrayContaining(['full name', 'email', 'phone']))
    expect(labels.join(' ')).not.toMatch(/nickname|company|leave this field blank/)
  })

  it('fills Lever multi-select options', async () => {
    document.body.innerHTML = `
      <form id="application-form">
        <div class="application-question">
          <div class="application-label">Skills</div>
          <select name="skills" multiple>
            <option value="ts">TypeScript</option>
            <option value="py">Python</option>
            <option value="go">Go</option>
          </select>
        </div>
      </form>
    `
    const fields = scanLeverFields(document)
    const skills = fields.find((field) => field.label === 'Skills')
    expect(skills?.fieldType).toBe('multiselect')
    await skills?.fill(['TypeScript', 'Go'])
    const selected = Array.from(
      document.querySelectorAll<HTMLOptionElement>('select[name="skills"] option:checked')
    ).map((option) => option.value)
    expect(selected).toEqual(['ts', 'go'])
  })

  it('errors Ashby Yes/No fill when the page state does not change', async () => {
    mountFixture('ashby.html')
    const api = createJafRuntime({
      hostname: 'jobs.ashbyhq.com',
      lookupAnswers: async () => [],
    })
    const scan = await api.scanFields()
    const office = scan.fields.find((field) => /office/i.test(field.label))
    const result = await api.fillFields({ [office!.id]: 'Yes' })
    expect(result.failed[0]?.status).toBe('error')
    expect(
      document.querySelector('[data-field-path="in-office"] [data-option="yes"]')?.getAttribute(
        'aria-pressed'
      )
    ).toBe('false')
  })

  it('blocks untyped submit buttons inside a form', () => {
    document.body.innerHTML = `<form><button>Continue later</button></form>`
    const button = document.querySelector('button') as HTMLButtonElement
    expect(button.type).toBe('submit')
    expect(() => safeClick(button)).toThrow(/navigation control/i)
  })
})
