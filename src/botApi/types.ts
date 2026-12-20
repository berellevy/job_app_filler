export const JAF_BOT_API_VERSION = '1.0.0'

export type JafAdapterName =
  | 'workday'
  | 'greenhouse'
  | 'lever'
  | 'ashby'
  | 'generic'

export type JafFieldType =
  | 'text'
  | 'email'
  | 'tel'
  | 'url'
  | 'number'
  | 'textarea'
  | 'select'
  | 'multiselect'
  | 'combobox'
  | 'radio'
  | 'checkbox'
  | 'date'
  | 'file'
  | 'password'
  | 'unknown'

export type JafFieldStatus = 'unfilled' | 'filled' | 'error' | 'skipped'

export type JafFieldValue = string | string[] | boolean | number | null

export interface JafFieldOption {
  value: string
  label: string
}

export interface JafField {
  id: string
  fieldId: string
  label: string
  section?: string
  fieldType: JafFieldType
  required: boolean
  currentValue: string | string[] | boolean | null
  options?: JafFieldOption[]
  hasStoredAnswer: boolean
  hasSavedAnswer: boolean
  matchedScore?: number
  matchScore?: number
  status: JafFieldStatus
}

export interface JafScanResult {
  adapter: JafAdapterName
  url: string
  timestamp: string
  fields: JafField[]
}

export interface JafFieldFillOutcome {
  id: string
  fieldId: string
  label: string
  status: 'filled' | 'error' | 'skipped' | 'unmatched'
  error?: string
  currentValue: string | string[] | boolean | null
}

export interface JafFillResult {
  adapter: JafAdapterName
  status?: 'ok' | 'blocked' | 'error'
  error?: string
  bridgeError?: string
  filledCount: number
  unfilledCount: number
  errorCount: number
  results: JafFieldFillOutcome[]
  fields: JafField[]
  filled: JafFieldFillOutcome[]
  unmatched: JafFieldFillOutcome[]
  failed: JafFieldFillOutcome[]
}

export interface JafFillKnownOptions {
  overwrite?: boolean
  includeDynamic?: boolean
}

export type JafFillFieldsInput =
  | Record<string, JafFieldValue>
  | Array<{ id?: string; fieldId?: string; value: JafFieldValue }>

export interface JafStatusResult {
  ready: boolean
  version: string
  adapter: JafAdapterName
  url: string
  isFilling: boolean
  isActiveTab: boolean
  bridgeError?: string
  totalFields: number
  filledCount: number
  unfilledCount: number
  errorCount: number
  fillProgress: number
  remainingEmptyRequiredFields: JafField[]
  fields: JafField[]
}

export interface JafBotApi {
  version: string
  ready: boolean
  scanFields: () => Promise<JafScanResult>
  fillKnown: (options?: JafFillKnownOptions) => Promise<JafFillResult>
  fillFields: (input: JafFillFieldsInput) => Promise<JafFillResult>
  getStatus: () => Promise<JafStatusResult>
}

export interface AnswerLookupQuery {
  id: string
  label: string
  section?: string
  fieldType: JafFieldType
}

export interface StoredAnswerRecord {
  fieldName: string
  section?: string
  fieldType?: string
  answer: unknown
}

export interface AnswerLookupHit {
  id: string
  hasStoredAnswer: boolean
  matchedScore?: number
  answer?: JafFieldValue
}


export type AnswerLookupFn = (
  queries: AnswerLookupQuery[]
) => Promise<AnswerLookupHit[]>

export interface InternalField {
  id: string
  label: string
  section?: string
  fieldType: JafFieldType
  required: boolean
  currentValue: string | string[] | boolean | null
  options?: JafFieldOption[]
  elements: HTMLElement[]
  fill: (value: JafFieldValue) => Promise<void>
}

declare global {
  interface Window {
    __jaf?: JafBotApi
  }
}
