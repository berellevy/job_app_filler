import { describe, expect, it } from 'vitest'
import { createMemoryStorage } from '../storage'
import {
  deletePosting,
  deleteRun,
  listRuns,
  loadFullHistory,
  upsertFillRun,
} from '../repository'
import { buildRunId } from '../keys'
import { completeFillSession, startFillSession } from '../session'
import { extractJobMetadata } from '../extractMetadata'
import { renderRunToMarkdown } from '../renderMarkdown'
import { exportAllHistoryJson, exportRunJson, exportRunMarkdown } from '../exportHistory'
import { filterPostings, filterRuns } from '../search'
import type { PageCapture } from '../types'
import { JOB_POSTINGS_STORAGE_KEY } from '../constants'

function captureFor(url: string, title: string): PageCapture {
  document.body.innerHTML = `<h1>${title}</h1><main><p>We are hiring a thoughtful engineer to build delightful recruiting tools for growing teams.</p></main>`
  document.title = title
  return {
    metadata: extractJobMetadata(url, document),
    applicationUrl: url,
    pageTitle: title,
    jobDescriptionMarkdown: 'We are hiring a thoughtful engineer.',
    fields: [
      {
        fieldKey: 'email',
        questionLabel: 'Email',
        section: '',
        fieldType: 'email',
        filledValue: 'ada@example.com',
        status: 'filled',
      },
      {
        fieldKey: 'phone',
        questionLabel: 'Phone',
        section: '',
        fieldType: 'tel',
        filledValue: '',
        status: 'unmatched',
      },
    ],
  }
}

describe('two-level history repository', () => {
  it('links multiple runs to one postingKey and uses url+timestamp runIds', async () => {
    const storage = createMemoryStorage()
    const url = 'https://job-boards.greenhouse.io/faire/jobs/8872787002'
    const firstCapture = captureFor(url, 'Senior Software Engineer')
    const firstSession = startFillSession(firstCapture, {
      triggerSource: 'fill',
      startedAt: '2026-12-20T10:00:00.000Z',
    })
    const firstRun = completeFillSession(firstSession, '2026-12-20T10:00:05.000Z')
    expect(firstRun.runId).toBe(buildRunId(url, '2026-12-20T10:00:00.000Z'))
    expect(firstRun.postingKey).toBe('greenhouse:faire:8872787002')

    await upsertFillRun(storage, {
      run: firstRun,
      posting: {
        postingKey: firstRun.postingKey,
        atsType: firstRun.atsType,
        companyName: firstCapture.metadata.companyName,
        companySlug: firstCapture.metadata.companySlug,
        externalJobId: firstRun.externalJobId,
        jobTitle: firstRun.jobTitle,
        location: firstCapture.metadata.location,
        canonicalUrl: firstCapture.metadata.canonicalUrl,
        latestJobDescriptionMarkdown: firstRun.jobDescriptionMarkdown,
      },
    })

    const secondSession = startFillSession(firstCapture, {
      triggerSource: 'sequential-fill',
      startedAt: '2026-12-20T11:00:00.000Z',
    })
    const secondRun = completeFillSession(
      secondSession,
      '2026-12-20T11:00:04.000Z'
    )
    await upsertFillRun(storage, {
      run: secondRun,
      posting: {
        postingKey: secondRun.postingKey,
        atsType: secondRun.atsType,
        companyName: firstCapture.metadata.companyName,
        companySlug: firstCapture.metadata.companySlug,
        externalJobId: secondRun.externalJobId,
        jobTitle: secondRun.jobTitle,
        location: firstCapture.metadata.location,
        canonicalUrl: firstCapture.metadata.canonicalUrl,
        latestJobDescriptionMarkdown: secondRun.jobDescriptionMarkdown,
      },
    })

    const store = await loadFullHistory(storage)
    expect(Object.keys(store.postings)).toEqual(['greenhouse:faire:8872787002'])
    expect(store.postings['greenhouse:faire:8872787002'].runIds).toHaveLength(2)
    expect(store.postings['greenhouse:faire:8872787002'].latestRunId).toBe(
      secondRun.runId
    )
    expect(firstRun.runId).not.toBe(secondRun.runId)
  })

  it('logs Q&A, renders Markdown/JSON exports, and supports search plus deletion', async () => {
    const storage = createMemoryStorage({
      answers1010: { keep: true },
    })
    const url =
      'https://jobs.lever.co/blinq/5056e8cd-e3d6-49b6-8d6e-0436bebeac3d/apply'
    const capture = captureFor(url, 'Account Executive')
    const session = startFillSession(capture, {
      triggerSource: 'bot-api',
      startedAt: '2026-12-20T12:00:00.000Z',
    })
    session.answers.set('email', {
      fieldKey: 'email',
      questionLabel: 'Email',
      section: 'Contact',
      fieldType: 'email',
      filledValue: 'ada@example.com',
      status: 'filled',
      answerSource: 'fill',
      timestamp: '2026-12-20T12:00:01.000Z',
    })
    const run = completeFillSession(session, '2026-12-20T12:00:03.000Z')
    await upsertFillRun(storage, {
      run,
      posting: {
        postingKey: run.postingKey,
        atsType: run.atsType,
        companyName: 'Blinq',
        companySlug: 'blinq',
        externalJobId: run.externalJobId,
        jobTitle: run.jobTitle,
        location: '',
        canonicalUrl: capture.metadata.canonicalUrl,
        latestJobDescriptionMarkdown: run.jobDescriptionMarkdown,
      },
    })

    const markdown = exportRunMarkdown(run)
    expect(markdown).toContain('# Account Executive')
    expect(markdown).toContain('ada@example.com')
    expect(renderRunToMarkdown(run)).toContain('## Application questions & answers')
    expect(JSON.parse(exportRunJson(run)).runId).toBe(run.runId)

    const store = await loadFullHistory(storage)
    expect(exportAllHistoryJson(store)).toContain('Blinq')
    expect(
      filterRuns(Object.values(store.runs), {
        text: 'ada@example.com',
        atsType: 'all',
      })
    ).toHaveLength(1)
    expect(
      filterRuns(Object.values(store.runs), { text: 'blinq', atsType: 'ashby' })
    ).toHaveLength(0)
    expect(
      filterPostings(Object.values(store.postings), Object.values(store.runs), {
        text: 'account executive',
        atsType: 'lever',
      })
    ).toHaveLength(1)

    const leftover = await storage.get(['answers1010'])
    expect(leftover.answers1010).toEqual({ keep: true })
    expect(JOB_POSTINGS_STORAGE_KEY).toBe('jaf_job_postings_v1')

    await deleteRun(storage, run.runId)
    expect(await listRuns(storage)).toHaveLength(0)

    await upsertFillRun(storage, {
      run,
      posting: {
        postingKey: run.postingKey,
        atsType: run.atsType,
        companyName: 'Blinq',
        companySlug: 'blinq',
        externalJobId: run.externalJobId,
        jobTitle: run.jobTitle,
        location: '',
        canonicalUrl: capture.metadata.canonicalUrl,
        latestJobDescriptionMarkdown: run.jobDescriptionMarkdown,
      },
    })
    await deletePosting(storage, run.postingKey)
    const after = await loadFullHistory(storage)
    expect(Object.keys(after.postings)).toHaveLength(0)
    expect(Object.keys(after.runs)).toHaveLength(0)
  })

  it('upserts an edited answer onto the active session snapshot', () => {
    const capture = captureFor(
      'https://jobs.ashbyhq.com/merge/fe48ba75-1111-2222-3333-444444444444',
      'Backend Engineer'
    )
    const session = startFillSession(capture, {
      triggerSource: 'fill',
      startedAt: '2026-12-20T13:00:00.000Z',
    })
    session.answers.set('email', {
      fieldKey: 'email',
      questionLabel: 'Email',
      section: '',
      fieldType: 'email',
      filledValue: 'old@example.com',
      status: 'filled',
      answerSource: 'fill',
      timestamp: '2026-12-20T13:00:01.000Z',
    })
    session.answers.set('email', {
      fieldKey: 'email',
      questionLabel: 'Email',
      section: '',
      fieldType: 'email',
      filledValue: 'new@example.com',
      status: 'filled',
      answerSource: 'user',
      timestamp: '2026-12-20T13:00:02.000Z',
    })
    const run = completeFillSession(session)
    expect(run.answers.find((answer) => answer.fieldKey === 'email')?.filledValue).toBe(
      'new@example.com'
    )
    expect(run.postingKey).toBe(
      'ashby:merge:fe48ba75-1111-2222-3333-444444444444'
    )
  })
})
