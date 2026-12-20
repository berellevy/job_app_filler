import { describe, expect, it } from 'vitest'
import { captureFormFields } from '../captureFormFields'
import { extractJobMetadata } from '../extractMetadata'
import { htmlToMarkdown } from '../htmlToMarkdown'
import { createMemoryStorage } from '../storage'
import { loadFullHistory, upsertFillRun } from '../repository'
import { completeFillSession, startFillSession } from '../session'
import { exportRunJson, exportRunMarkdown } from '../exportHistory'
import { extractJobDescriptionMarkdown } from '../htmlToMarkdown'
import type { PageCapture } from '../types'
import {
  APPLICATION_RUNS_STORAGE_KEY,
  JOB_POSTINGS_STORAGE_KEY,
} from '../constants'

function captureFor(url: string): PageCapture {
  return {
    metadata: extractJobMetadata(url, document),
    applicationUrl: url,
    pageTitle: document.title,
    jobDescriptionMarkdown: extractJobDescriptionMarkdown(document),
    fields: captureFormFields(document),
  }
}

describe('review fixes: secrets, markdown safety, and posting keys', () => {
  it('never stores or exports password values', async () => {
    document.body.innerHTML = `
      <h1>Engineer</h1>
      <main><p>We are hiring a thoughtful engineer to build delightful recruiting tools for growing teams.</p></main>
      <label for="password">Password</label>
      <input id="password" type="password" value="SuperSecret123" autocomplete="current-password" />
    `
    const url = 'https://shi.wd5.myworkdayjobs.com/en-US/External/job/USA/Engineer_JR1'
    const capture = captureFor(url)
    const session = startFillSession(capture, {
      triggerSource: 'fill',
      startedAt: '2026-12-20T16:00:00.000Z',
    })
    const run = completeFillSession(session, '2026-12-20T16:00:02.000Z')
    const storage = createMemoryStorage()
    const saved = await upsertFillRun(storage, {
      run,
      posting: {
        postingKey: run.postingKey,
        atsType: run.atsType,
        companyName: capture.metadata.companyName,
        companySlug: capture.metadata.companySlug,
        externalJobId: run.externalJobId,
        jobTitle: run.jobTitle,
        location: capture.metadata.location,
        canonicalUrl: capture.metadata.canonicalUrl,
        latestJobDescriptionMarkdown: capture.jobDescriptionMarkdown,
        jdHash: '',
      },
    })
    const store = await loadFullHistory(storage)
    const blob = JSON.stringify(store)
    expect(blob).not.toContain('SuperSecret123')
    expect(saved.run.answers.some((answer) => answer.filledValue === '[redacted]')).toBe(
      true
    )
    expect(exportRunMarkdown(saved.run, saved.posting)).not.toContain('SuperSecret123')
    expect(exportRunJson(saved.run, saved.posting)).not.toContain('SuperSecret123')
    expect(saved.run.pageSnapshotMarkdown).not.toContain('SuperSecret123')
  })

  it('neutralizes raw HTML and unsafe markdown links', () => {
    const markdown = htmlToMarkdown(`
      <p>Hello <iframe srcdoc="<script>alert(1)</script>"></iframe></p>
      <form action="https://evil.example"><input /></form>
      <script>alert('xss')</script>
      <p>Click <a href="javascript:alert(1)">here</a> or <a href="https://example.com">safe</a></p>
      <p>1 < 2 & 3 > 0</p>
    `)
    expect(markdown).not.toContain('<iframe')
    expect(markdown).not.toContain('<form')
    expect(markdown).not.toContain('<script')
    expect(markdown).not.toContain('javascript:')
    expect(markdown).toContain('[safe](https://example.com)')
    expect(markdown).toContain('1 &lt; 2 &amp; 3 &gt; 0')
  })

  it('extracts Workday apply URLs and myworkdaysite recruiting companies', () => {
    document.body.innerHTML = '<h1>Sr SE</h1>'
    const apply = extractJobMetadata(
      'https://salesforce.wd12.myworkdayjobs.com/en-US/External/job/California/Sr-SE_JR123456/apply',
      document
    )
    expect(apply.postingKey).toBe('workday:salesforce:jr123456')
    expect(apply.externalJobId).toBe('jr123456')

    const site = extractJobMetadata(
      'https://wd5.myworkdaysite.com/recruiting/acme/External/job/Remote/Staff-Engineer_JR999/applyManually',
      document
    )
    expect(site.companySlug).toBe('acme')
    expect(site.postingKey).toBe('workday:acme:jr999')
  })

  it('extracts Greenhouse embed URLs from for and token params', () => {
    document.body.innerHTML = '<h1>Engineer</h1>'
    const metadata = extractJobMetadata(
      'https://boards.greenhouse.io/embed/job_app?for=faire&token=8872787002',
      document
    )
    expect(metadata.companySlug).toBe('faire')
    expect(metadata.externalJobId).toBe('8872787002')
    expect(metadata.postingKey).toBe('greenhouse:faire:8872787002')
  })

  it('stores schemaVersion wrappers and reads unversioned payloads', async () => {
    const storage = createMemoryStorage({
      [JOB_POSTINGS_STORAGE_KEY]: {
        'greenhouse:faire:1': {
          postingKey: 'greenhouse:faire:1',
          atsType: 'greenhouse',
          companyName: 'Faire',
          companySlug: 'faire',
          externalJobId: '1',
          jobTitle: 'Engineer',
          location: '',
          canonicalUrl: 'https://job-boards.greenhouse.io/faire/jobs/1',
          firstSeenAt: '2026-12-20T10:00:00.000Z',
          lastFilledAt: '2026-12-20T10:00:00.000Z',
          latestRunId: 'run-1',
          runIds: ['run-1'],
          latestJobDescriptionMarkdown: 'Legacy JD',
        },
      },
      [APPLICATION_RUNS_STORAGE_KEY]: {
        'run-1': {
          runId: 'run-1',
          postingKey: 'greenhouse:faire:1',
          applicationUrl: 'https://job-boards.greenhouse.io/faire/jobs/1',
          pageTitle: 'Engineer',
          atsType: 'greenhouse',
          companyName: 'Faire',
          jobTitle: 'Engineer',
          externalJobId: '1',
          triggeredAt: '2026-12-20T10:00:00.000Z',
          completedAt: '2026-12-20T10:00:01.000Z',
          triggerSource: 'fill',
          jobDescriptionMarkdown: 'Legacy JD',
          pageSnapshotMarkdown: '# Legacy',
          answers: [],
          totalFields: 0,
          filledCount: 0,
          unmatchedCount: 0,
          skippedCount: 0,
          errorCount: 0,
        },
      },
    })
    const legacy = await loadFullHistory(storage)
    expect(legacy.runs['run-1'].jobDescriptionMarkdown).toBe('Legacy JD')

    document.body.innerHTML =
      '<h1>Engineer</h1><main><p>We are hiring a thoughtful engineer to build delightful recruiting tools for growing teams.</p></main>'
    const url = 'https://job-boards.greenhouse.io/faire/jobs/8872787002'
    const capture = captureFor(url)
    const run = completeFillSession(
      startFillSession(capture, {
        triggerSource: 'fill',
        startedAt: '2026-12-20T17:00:00.000Z',
      })
    )
    await upsertFillRun(storage, {
      run,
      posting: {
        postingKey: run.postingKey,
        atsType: run.atsType,
        companyName: capture.metadata.companyName,
        companySlug: capture.metadata.companySlug,
        externalJobId: run.externalJobId,
        jobTitle: run.jobTitle,
        location: '',
        canonicalUrl: capture.metadata.canonicalUrl,
        latestJobDescriptionMarkdown: capture.jobDescriptionMarkdown,
        jdHash: '',
      },
    })
    const raw = await storage.get([
      JOB_POSTINGS_STORAGE_KEY,
      APPLICATION_RUNS_STORAGE_KEY,
    ])
    const postingsPayload = raw[JOB_POSTINGS_STORAGE_KEY] as {
      schemaVersion: number
      records: Record<string, { latestJobDescriptionMarkdown: string; jdHash: string }>
    }
    const runsPayload = raw[APPLICATION_RUNS_STORAGE_KEY] as {
      schemaVersion: number
      records: Record<string, { jobDescriptionMarkdown: string; pageSnapshotMarkdown: string }>
    }
    expect(postingsPayload.schemaVersion).toBe(1)
    expect(runsPayload.schemaVersion).toBe(1)
    const storedRun = Object.values(runsPayload.records).find(
      (item) => item.jobDescriptionMarkdown === ''
    )
    expect(storedRun?.pageSnapshotMarkdown).toBe('')
    expect(
      postingsPayload.records['greenhouse:faire:8872787002'].jdHash
    ).toBeTruthy()
  })

  it('does not tag Greenhouse country under a Phone section', () => {
    document.body.innerHTML = `
      <fieldset class="phone-input">
        <legend class="visually-hidden">Phone</legend>
        <label for="country">Country</label>
        <select id="country"><option>United States</option></select>
        <input class="iti__search-input" type="search" value="uni" />
      </fieldset>
    `
    const fields = captureFormFields(document)
    expect(fields.some((field) => field.fieldType === 'search')).toBe(false)
    const country = fields.find((field) => field.fieldKey === 'country')
    expect(country?.questionLabel).toBe('Country')
    expect(country?.section).not.toBe('Phone')
  })
})
