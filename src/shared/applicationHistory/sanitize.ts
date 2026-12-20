import {
  ANSWER_STATUSES,
  ATS_TYPES,
  TRIGGER_SOURCES,
  type AnswerSource,
  type AnswerStatus,
  type ApplicationRunSnapshot,
  type AtsType,
  type JobPostingRecord,
  type LoggedQuestionAnswer,
  type TriggerSource,
} from './types'
import {
  MAX_ANSWER_VALUE_CHARS,
  MAX_ANSWERS_PER_RUN,
  MAX_JOB_DESCRIPTION_CHARS,
  MAX_SNAPSHOT_CHARS,
} from './constants'
import { redactIfSensitive } from './redact'

const ANSWER_SOURCES: AnswerSource[] = [
  'stored',
  'user',
  'page',
  'fill',
  'saved-answer',
  'edit',
  'unknown',
]

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback
}

function asAtsType(value: unknown): AtsType {
  return ATS_TYPES.includes(value as AtsType) ? (value as AtsType) : 'generic'
}

function asTriggerSource(value: unknown): TriggerSource {
  return TRIGGER_SOURCES.includes(value as TriggerSource)
    ? (value as TriggerSource)
    : 'fill'
}

function asAnswerStatus(value: unknown): AnswerStatus {
  return ANSWER_STATUSES.includes(value as AnswerStatus)
    ? (value as AnswerStatus)
    : 'unmatched'
}

function asAnswerSource(value: unknown): AnswerSource {
  return ANSWER_SOURCES.includes(value as AnswerSource)
    ? (value as AnswerSource)
    : 'unknown'
}

export function truncateText(value: string, maxChars: number): string {
  if (value.length <= maxChars) {
    return value
  }
  return `${value.slice(0, Math.max(0, maxChars - 20))}\n\n…[truncated]`
}

export function sanitizeAnswer(
  answer: LoggedQuestionAnswer
): LoggedQuestionAnswer {
  const questionLabel = truncateText(asString(answer.questionLabel), 500)
  const fieldType = truncateText(asString(answer.fieldType), 80)
  const filledValue = redactIfSensitive(
    fieldType,
    null,
    truncateText(asString(answer.filledValue), MAX_ANSWER_VALUE_CHARS),
    questionLabel
  )
  return {
    fieldKey: truncateText(asString(answer.fieldKey), 300),
    questionLabel,
    section: truncateText(asString(answer.section), 200),
    fieldType,
    filledValue,
    status: asAnswerStatus(answer.status),
    answerSource: asAnswerSource(answer.answerSource),
    timestamp: asString(answer.timestamp),
  }
}

export function computeAnswerStats(answers: LoggedQuestionAnswer[]): {
  totalFields: number
  filledCount: number
  unmatchedCount: number
  skippedCount: number
  errorCount: number
} {
  return {
    totalFields: answers.length,
    filledCount: answers.filter((answer) => answer.status === 'filled').length,
    unmatchedCount: answers.filter((answer) => answer.status === 'unmatched')
      .length,
    skippedCount: answers.filter((answer) => answer.status === 'skipped').length,
    errorCount: answers.filter((answer) => answer.status === 'error').length,
  }
}

export function sanitizeRun(
  run: ApplicationRunSnapshot
): ApplicationRunSnapshot {
  const answers = (Array.isArray(run.answers) ? run.answers : [])
    .slice(0, MAX_ANSWERS_PER_RUN)
    .map((answer) => sanitizeAnswer(answer))
  return {
    runId: asString(run.runId),
    postingKey: asString(run.postingKey),
    applicationUrl: asString(run.applicationUrl),
    pageTitle: asString(run.pageTitle),
    atsType: asAtsType(run.atsType),
    companyName: asString(run.companyName),
    jobTitle: asString(run.jobTitle),
    externalJobId: asString(run.externalJobId),
    triggeredAt: asString(run.triggeredAt),
    completedAt: asString(run.completedAt),
    triggerSource: asTriggerSource(run.triggerSource),
    jobDescriptionMarkdown: truncateText(
      asString(run.jobDescriptionMarkdown),
      MAX_JOB_DESCRIPTION_CHARS
    ),
    pageSnapshotMarkdown: truncateText(
      asString(run.pageSnapshotMarkdown),
      MAX_SNAPSHOT_CHARS
    ),
    answers,
    ...computeAnswerStats(answers),
  }
}

export function sanitizePosting(posting: JobPostingRecord): JobPostingRecord {
  const runIds = Array.isArray(posting.runIds)
    ? posting.runIds.filter((id): id is string => typeof id === 'string')
    : []
  return {
    postingKey: asString(posting.postingKey),
    atsType: asAtsType(posting.atsType),
    companyName: asString(posting.companyName),
    companySlug: asString(posting.companySlug),
    externalJobId: asString(posting.externalJobId),
    jobTitle: asString(posting.jobTitle),
    location: asString(posting.location),
    canonicalUrl: asString(posting.canonicalUrl),
    firstSeenAt: asString(posting.firstSeenAt),
    lastFilledAt: asString(posting.lastFilledAt),
    latestRunId: asString(posting.latestRunId),
    runIds,
    latestJobDescriptionMarkdown: truncateText(
      asString(posting.latestJobDescriptionMarkdown),
      MAX_JOB_DESCRIPTION_CHARS
    ),
    jdHash: asString(posting.jdHash),
  }
}
