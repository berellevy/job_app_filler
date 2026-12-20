export type FieldFillStatus =
  | 'queued'
  | 'filling'
  | 'filled'
  | 'skipped'
  | 'unmatched'
  | 'error'

export type RunStatus = 'idle' | 'running' | 'paused' | 'done'

export type FillableField = {
  id: string
  element: HTMLElement
  label: string
  stableKey?: string
  section?: string
  labelElement?: HTMLElement | null
  fill: () => Promise<void>
  getAnswerCount: () => Promise<number>
  isCurrentlyFilled: () => Promise<boolean>
  getError: () => string | null
  getCurrentValue?: () => unknown
}

export type FieldSource = {
  discover: () => Promise<void>
  collect: () => FillableField[]
}

export type FieldRecord = {
  id: string
  label: string
  status: FieldFillStatus
  reason?: string
}

export type FillCounts = {
  filled: number
  skipped: number
  unmatched: number
  error: number
  queued: number
  filling: number
}

export type EngineState = {
  runStatus: RunStatus
  fields: FieldRecord[]
  currentFieldId: string | null
  currentFieldLabel: string | null
  processedCount: number
  totalCount: number
  counts: FillCounts
  statusMessage: string | null
}

export type FillSettings = {
  autoStartOnPageLoad: boolean
}

export const DEFAULT_FILL_SETTINGS: FillSettings = {
  autoStartOnPageLoad: false,
}

export type EngineListener = (state: EngineState) => void
