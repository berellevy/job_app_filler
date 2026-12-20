export const ATS_TYPES = [
  'greenhouse',
  'lever',
  'ashby',
  'workday',
  'smartrecruiters',
  'rippling',
  'generic',
] as const

export type AtsType = (typeof ATS_TYPES)[number]

export const TRIGGER_SOURCES = [
  'fill',
  'manual',
  'sequential-fill',
  'bot-api',
] as const

export type TriggerSource = (typeof TRIGGER_SOURCES)[number]

export const ANSWER_STATUSES = [
  'filled',
  'unmatched',
  'skipped',
  'error',
] as const

export type AnswerStatus = (typeof ANSWER_STATUSES)[number]

export type AnswerSource =
  | 'stored'
  | 'user'
  | 'page'
  | 'fill'
  | 'saved-answer'
  | 'edit'
  | 'unknown'

export interface JobMetadata {
  atsType: AtsType
  companyName: string
  companySlug: string
  externalJobId: string
  jobTitle: string
  location: string
  canonicalUrl: string
  postingKey: string
}

export interface LoggedQuestionAnswer {
  fieldKey: string
  questionLabel: string
  section: string
  fieldType: string
  filledValue: string
  status: AnswerStatus
  answerSource: AnswerSource
  timestamp: string
}

export interface JobPostingRecord {
  postingKey: string
  atsType: AtsType
  companyName: string
  companySlug: string
  externalJobId: string
  jobTitle: string
  location: string
  canonicalUrl: string
  firstSeenAt: string
  lastFilledAt: string
  latestRunId: string
  runIds: string[]
  latestJobDescriptionMarkdown: string
  jdHash?: string
}

export interface ApplicationRunSnapshot {
  runId: string
  postingKey: string
  applicationUrl: string
  pageTitle: string
  atsType: AtsType
  companyName: string
  jobTitle: string
  externalJobId: string
  triggeredAt: string
  completedAt: string
  triggerSource: TriggerSource
  jobDescriptionMarkdown: string
  pageSnapshotMarkdown: string
  answers: LoggedQuestionAnswer[]
  totalFields: number
  filledCount: number
  unmatchedCount: number
  skippedCount: number
  errorCount: number
}

export interface ApplicationHistoryStore {
  postings: Record<string, JobPostingRecord>
  runs: Record<string, ApplicationRunSnapshot>
}

export interface VersionedHistoryPayload<T> {
  schemaVersion: number
  records: T
}

export interface FillStartedDetail {
  triggerSource: TriggerSource
  applicationUrl?: string
  startedAt?: string
}

export interface FieldFilledDetail {
  fieldKey: string
  questionLabel: string
  section?: string
  fieldType?: string
  filledValue: string
  status: AnswerStatus
  answerSource?: AnswerSource
  timestamp?: string
}

export interface FillCompletedDetail {
  triggerSource?: TriggerSource
  completedAt?: string
}

export interface HistorySearchQuery {
  text: string
  atsType: AtsType | 'all'
}

export type HistoryViewMode = 'runs' | 'postings'

export interface StorageAdapter {
  get(keys: string[]): Promise<Record<string, unknown>>
  set(values: Record<string, unknown>): Promise<void>
  remove(keys: string[]): Promise<void>
}

export interface CapturedFormField {
  fieldKey: string
  questionLabel: string
  section: string
  fieldType: string
  filledValue: string
  status: AnswerStatus
}

export interface PageCapture {
  metadata: JobMetadata
  applicationUrl: string
  pageTitle: string
  jobDescriptionMarkdown: string
  fields: CapturedFormField[]
}
