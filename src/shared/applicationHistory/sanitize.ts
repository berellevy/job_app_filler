import {
  MAX_ANSWER_VALUE_CHARS,
  MAX_ANSWERS_PER_RUN,
  MAX_JOB_DESCRIPTION_CHARS,
  MAX_SNAPSHOT_CHARS,
} from './constants'
import type {
  ApplicationRunSnapshot,
  JobPostingRecord,
  LoggedQuestionAnswer,
} from './types'

export function truncateText(value: string, maxChars: number): string {
  if (value.length <= maxChars) {
    return value
  }
  return `${value.slice(0, Math.max(0, maxChars - 20))}\n\n…[truncated]`
}

export function sanitizeAnswer(
  answer: LoggedQuestionAnswer
): LoggedQuestionAnswer {
  return {
    ...answer,
    questionLabel: truncateText(answer.questionLabel, 500),
    section: truncateText(answer.section, 200),
    fieldType: truncateText(answer.fieldType, 80),
    filledValue: truncateText(answer.filledValue, MAX_ANSWER_VALUE_CHARS),
    fieldKey: truncateText(answer.fieldKey, 300),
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
  const answers = run.answers
    .slice(0, MAX_ANSWERS_PER_RUN)
    .map(sanitizeAnswer)
  return {
    ...run,
    jobDescriptionMarkdown: truncateText(
      run.jobDescriptionMarkdown,
      MAX_JOB_DESCRIPTION_CHARS
    ),
    pageSnapshotMarkdown: truncateText(
      run.pageSnapshotMarkdown,
      MAX_SNAPSHOT_CHARS
    ),
    answers,
    ...computeAnswerStats(answers),
  }
}

export function sanitizePosting(posting: JobPostingRecord): JobPostingRecord {
  return {
    ...posting,
    latestJobDescriptionMarkdown: truncateText(
      posting.latestJobDescriptionMarkdown,
      MAX_JOB_DESCRIPTION_CHARS
    ),
    runIds: [...posting.runIds],
  }
}
