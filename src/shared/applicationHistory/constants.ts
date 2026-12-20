export const JOB_POSTINGS_STORAGE_KEY = 'jaf_job_postings_v1'
export const APPLICATION_RUNS_STORAGE_KEY = 'jaf_application_runs_v1'

export const MAX_JOB_DESCRIPTION_CHARS = 50_000
export const MAX_SNAPSHOT_CHARS = 80_000
export const MAX_ANSWER_VALUE_CHARS = 4_000
export const MAX_ANSWERS_PER_RUN = 250
export const MAX_STORED_RUNS = 400

export const JAF_FILL_STARTED_EVENT = 'jaf:fill-started'
export const JAF_FIELD_FILLED_EVENT = 'jaf:field-filled'
export const JAF_FILL_COMPLETED_EVENT = 'jaf:fill-completed'
export const JAF_FIELD_SAVED_EVENT = 'jaf:field-saved'
export const JAF_REQUEST_FILL_PAGE_EVENT = 'jaf:request-fill-page'

export const FILL_PAGE_MESSAGE_TYPE = 'JAF_FILL_PAGE'
export const HISTORY_SAVE_RUN_METHOD = 'jafHistorySaveRun'
export const HISTORY_UPDATE_RUN_METHOD = 'jafHistoryUpdateRun'
export const HISTORY_SCHEMA_VERSION = 1
export const HISTORY_WRITE_WINDOW_MS = 60_000
export const HISTORY_MAX_WRITES_PER_WINDOW = 20
export const BACKGROUND_HISTORY_SAVE_TYPE = 'JAF_HISTORY_SAVE'
export const BACKGROUND_HISTORY_UPDATE_TYPE = 'JAF_HISTORY_UPDATE'
