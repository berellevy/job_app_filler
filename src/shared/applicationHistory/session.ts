import { buildRunId } from './keys'
import { renderRunToMarkdown } from './renderMarkdown'
import { computeAnswerStats } from './sanitize'
import type {
  AnswerSource,
  ApplicationRunSnapshot,
  FieldFilledDetail,
  FillStartedDetail,
  JobMetadata,
  LoggedQuestionAnswer,
  PageCapture,
  TriggerSource,
} from './types'

export interface ActiveFillSession {
  runId: string
  triggeredAt: string
  triggerSource: TriggerSource
  capture: PageCapture
  answers: Map<string, LoggedQuestionAnswer>
}

function nowIso(): string {
  return new Date().toISOString()
}

function toLoggedAnswer(
  detail: FieldFilledDetail,
  fallbackSource: AnswerSource
): LoggedQuestionAnswer {
  return {
    fieldKey: detail.fieldKey,
    questionLabel: detail.questionLabel,
    section: detail.section ?? '',
    fieldType: detail.fieldType ?? '',
    filledValue: detail.filledValue,
    status: detail.status,
    answerSource: detail.answerSource ?? fallbackSource,
    timestamp: detail.timestamp ?? nowIso(),
  }
}

export function startFillSession(
  capture: PageCapture,
  detail: FillStartedDetail
): ActiveFillSession {
  const triggeredAt = detail.startedAt ?? nowIso()
  const applicationUrl = detail.applicationUrl || capture.applicationUrl
  return {
    runId: buildRunId(applicationUrl, triggeredAt),
    triggeredAt,
    triggerSource: detail.triggerSource,
    capture: {
      ...capture,
      applicationUrl,
    },
    answers: new Map(),
  }
}

export function upsertSessionAnswer(
  session: ActiveFillSession,
  detail: FieldFilledDetail,
  fallbackSource: AnswerSource = 'fill'
): void {
  const answer = toLoggedAnswer(detail, fallbackSource)
  session.answers.set(answer.fieldKey, answer)
}

export function mergeCapturedFields(session: ActiveFillSession): void {
  session.capture.fields.forEach((field) => {
    if (session.answers.has(field.fieldKey)) {
      const existing = session.answers.get(field.fieldKey)
      if (existing && !existing.filledValue && field.filledValue) {
        session.answers.set(field.fieldKey, {
          ...existing,
          filledValue: field.filledValue,
          status: field.status,
          timestamp: nowIso(),
        })
      }
      return
    }
    session.answers.set(field.fieldKey, {
      fieldKey: field.fieldKey,
      questionLabel: field.questionLabel,
      section: field.section,
      fieldType: field.fieldType,
      filledValue: field.filledValue,
      status: field.status,
      answerSource: 'page',
      timestamp: nowIso(),
    })
  })
}

export function completeFillSession(
  session: ActiveFillSession,
  completedAt: string = nowIso()
): ApplicationRunSnapshot {
  mergeCapturedFields(session)
  const answers = Array.from(session.answers.values())
  const metadata: JobMetadata = session.capture.metadata
  const draft: ApplicationRunSnapshot = {
    runId: session.runId,
    postingKey: metadata.postingKey,
    applicationUrl: session.capture.applicationUrl,
    pageTitle: session.capture.pageTitle,
    atsType: metadata.atsType,
    companyName: metadata.companyName,
    jobTitle: metadata.jobTitle,
    externalJobId: metadata.externalJobId,
    triggeredAt: session.triggeredAt,
    completedAt,
    triggerSource: session.triggerSource,
    jobDescriptionMarkdown: session.capture.jobDescriptionMarkdown,
    pageSnapshotMarkdown: '',
    answers,
    ...computeAnswerStats(answers),
  }
  return {
    ...draft,
    pageSnapshotMarkdown: renderRunToMarkdown(draft),
  }
}

export function postingFromCapture(
  capture: PageCapture
): {
  postingKey: string
  atsType: JobMetadata['atsType']
  companyName: string
  companySlug: string
  externalJobId: string
  jobTitle: string
  location: string
  canonicalUrl: string
  latestJobDescriptionMarkdown: string
} {
  return {
    postingKey: capture.metadata.postingKey,
    atsType: capture.metadata.atsType,
    companyName: capture.metadata.companyName,
    companySlug: capture.metadata.companySlug,
    externalJobId: capture.metadata.externalJobId,
    jobTitle: capture.metadata.jobTitle,
    location: capture.metadata.location,
    canonicalUrl: capture.metadata.canonicalUrl,
    latestJobDescriptionMarkdown: capture.jobDescriptionMarkdown,
  }
}
