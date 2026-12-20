import {
  identityForAnswer,
  mergeLoggedAnswers,
  normalizeQuestionLabel,
  normalizeSection,
} from './fieldIdentity'
import { buildRunId } from './keys'
import { renderRunToMarkdown } from './renderMarkdown'
import { redactIfSensitive } from './redact'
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
    questionLabel: normalizeQuestionLabel(detail.questionLabel),
    section: normalizeSection(detail.section ?? ''),
    fieldType: detail.fieldType ?? '',
    filledValue: redactIfSensitive(
      detail.fieldType ?? '',
      null,
      detail.filledValue,
      detail.questionLabel
    ),
    status: detail.status,
    answerSource: detail.answerSource ?? fallbackSource,
    timestamp: detail.timestamp ?? nowIso(),
  }
}

function findExistingAnswerKey(
  session: ActiveFillSession,
  answer: LoggedQuestionAnswer
): string | null {
  if (session.answers.has(answer.fieldKey)) {
    return answer.fieldKey
  }
  const identity = identityForAnswer(answer)
  const labelIdentity = `label:${normalizeSection(answer.section)}::${normalizeQuestionLabel(answer.questionLabel)}`
  for (const [key, existing] of session.answers.entries()) {
    if (identityForAnswer(existing) === identity) {
      return key
    }
    const existingLabel = `label:${normalizeSection(existing.section)}::${normalizeQuestionLabel(existing.questionLabel)}`
    if (
      labelIdentity !== 'label::' &&
      existingLabel === labelIdentity
    ) {
      return key
    }
  }
  return null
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
  const existingKey = findExistingAnswerKey(session, answer)
  if (!existingKey) {
    session.answers.set(answer.fieldKey, answer)
    return
  }
  const existing = session.answers.get(existingKey)
  if (!existing) {
    session.answers.set(answer.fieldKey, answer)
    return
  }
  const merged = mergeLoggedAnswers(existing, answer)
  if (existingKey !== merged.fieldKey) {
    session.answers.delete(existingKey)
  }
  session.answers.set(merged.fieldKey, merged)
}

export function mergeCapturedFields(session: ActiveFillSession): void {
  session.capture.fields.forEach((field) => {
    upsertSessionAnswer(
      session,
      {
        fieldKey: field.fieldKey,
        questionLabel: field.questionLabel,
        section: field.section,
        fieldType: field.fieldType,
        filledValue: field.filledValue,
        status: field.status,
        answerSource: 'page',
        timestamp: nowIso(),
      },
      'page'
    )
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
