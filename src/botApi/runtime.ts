import { sleep } from '@src/shared/utils/async'
import { HIDDEN_TAB_FILL_ERROR, isActiveTab } from './activeTab'
import { resolveAdapter } from './adapters/registry'
import { fieldIdStableKey } from './fieldId'
import { isEmptyValue, normalizeLabel } from './text'
import {
  AnswerLookupFn,
  AnswerLookupHit,
  InternalField,
  JAF_BOT_API_VERSION,
  JafBotApi,
  JafField,
  JafFieldFillOutcome,
  JafFieldValue,
  JafFillFieldsInput,
  JafFillKnownOptions,
  JafFillResult,
  JafScanResult,
  JafStatusResult,
} from './types'

const DYNAMIC_FILL_MAX_ITERATIONS = 5

export interface JafRuntimeOptions {
  lookupAnswers: AnswerLookupFn
  isReady?: () => boolean
  documentRef?: Document
  url?: string
  hostname?: string
}

function toPublicField(
  field: InternalField,
  hit: AnswerLookupHit | undefined,
  errorIds: Set<string>
): JafField {
  const filled = !isEmptyValue(field.currentValue)
  const status = errorIds.has(field.id) ? 'error' : filled ? 'filled' : 'unfilled'
  const matchedScore = hit?.matchedScore
  return {
    id: field.id,
    fieldId: field.id,
    label: field.label,
    section: field.section,
    fieldType: field.fieldType,
    required: field.required,
    currentValue: field.currentValue,
    options: field.options,
    hasStoredAnswer: Boolean(hit?.hasStoredAnswer),
    hasSavedAnswer: Boolean(hit?.hasStoredAnswer),
    matchedScore,
    matchScore: matchedScore,
    status,
  }
}

function summarizeFill(
  adapter: JafFillResult['adapter'],
  results: JafFieldFillOutcome[],
  fields: JafField[]
): JafFillResult {
  const filled = results.filter((result) => result.status === 'filled')
  const unmatched = results.filter((result) => result.status === 'unmatched')
  const failed = results.filter((result) => result.status === 'error')
  return {
    adapter,
    status: 'ok',
    filledCount: filled.length,
    unfilledCount: fields.filter((field) => field.status === 'unfilled').length,
    errorCount: failed.length,
    results,
    fields,
    filled,
    unmatched,
    failed,
  }
}

function normalizeFillInput(
  input: JafFillFieldsInput
): Array<{ id: string; value: JafFieldValue }> {
  if (Array.isArray(input)) {
    return input
      .map((item) => ({
        id: item.id || item.fieldId || '',
        value: item.value,
      }))
      .filter((item) => item.id)
  }
  return Object.entries(input).map(([id, value]) => ({ id, value }))
}

export function createJafRuntime(options: JafRuntimeOptions): JafBotApi {
  const errorIds = new Set<string>()
  let isFilling = false
  let bridgeError: string | undefined

  const documentRef = () => options.documentRef || document
  const currentUrl = () => options.url || window.location.href
  const currentHost = () => options.hostname || window.location.hostname

  const scanInternal = (): InternalField[] => {
    const adapter = resolveAdapter(currentHost(), documentRef())
    if (adapter.name === 'generic' && adapter.hasMeaningfulFields) {
      if (!adapter.hasMeaningfulFields(documentRef())) {
        return []
      }
    }
    return adapter.scan(documentRef())
  }

  const annotate = async (fields: InternalField[]): Promise<JafField[]> => {
    try {
      const hits = await options.lookupAnswers(
        fields.map((field) => ({
          id: field.id,
          label: field.label,
          section: field.section,
          fieldType: field.fieldType,
        }))
      )
      bridgeError = undefined
      const byId = new Map(hits.map((hit) => [hit.id, hit]))
      return fields.map((field) => toPublicField(field, byId.get(field.id), errorIds))
    } catch (error) {
      bridgeError = error instanceof Error ? error.message : String(error)
      return fields.map((field) => toPublicField(field, undefined, errorIds))
    }
  }

  const blockedFillResult = async (
    adapter: JafFillResult['adapter'],
    error: string
  ): Promise<JafFillResult> => {
    const fields = await refreshPublicFields().catch(() => [])
    return {
      adapter,
      status: error === HIDDEN_TAB_FILL_ERROR ? 'blocked' : 'error',
      error,
      filledCount: 0,
      unfilledCount: fields.filter((field) => field.status === 'unfilled').length,
      errorCount: 0,
      results: [],
      fields,
      filled: [],
      unmatched: [],
      failed: [],
    }
  }

  const refreshPublicFields = async (): Promise<JafField[]> => {
    return annotate(scanInternal())
  }

  const findFieldById = (
    fields: InternalField[],
    id: string
  ): InternalField | undefined => {
    const exact = fields.find((field) => field.id === id)
    if (exact) {
      return exact
    }
    const stable = fieldIdStableKey(id)
    const byStable = fields.filter((field) => fieldIdStableKey(field.id) === stable)
    if (byStable.length === 1) {
      return byStable[0]
    }
    const labelGuess = normalizeLabel(id.split(':')[2] || id)
    const byLabel = fields.filter(
      (field) => normalizeLabel(field.label).toLowerCase() === labelGuess.toLowerCase()
    )
    return byLabel.length === 1 ? byLabel[0] : undefined
  }

  const api: JafBotApi = {
    version: JAF_BOT_API_VERSION,
    ready: false,

    async scanFields(): Promise<JafScanResult> {
      const adapter = resolveAdapter(currentHost(), documentRef())
      const fields = await refreshPublicFields()
      return {
        adapter: adapter.name,
        url: currentUrl(),
        timestamp: new Date().toISOString(),
        fields,
      }
    },

    async fillKnown(fillOptions: JafFillKnownOptions = {}): Promise<JafFillResult> {
      const overwrite = Boolean(fillOptions.overwrite)
      const includeDynamic = fillOptions.includeDynamic !== false
      const adapter = resolveAdapter(currentHost(), documentRef())
      if (!isActiveTab(documentRef())) {
        return blockedFillResult(adapter.name, HIDDEN_TAB_FILL_ERROR)
      }
      if (isFilling) {
        return blockedFillResult(adapter.name, 'fill in progress')
      }
      const results: JafFieldFillOutcome[] = []
      isFilling = true
      try {
        const attempted = new Set<string>()
        const maxIterations = includeDynamic ? DYNAMIC_FILL_MAX_ITERATIONS : 1
        for (let iteration = 0; iteration < maxIterations; iteration += 1) {
          if (!isActiveTab(documentRef())) {
            return blockedFillResult(adapter.name, HIDDEN_TAB_FILL_ERROR)
          }
          const internal = scanInternal()
          let hits: AnswerLookupHit[]
          try {
            hits = await options.lookupAnswers(
              internal.map((field) => ({
                id: field.id,
                label: field.label,
                section: field.section,
                fieldType: field.fieldType,
              }))
            )
          } catch (error) {
            const message = error instanceof Error ? error.message : String(error)
            bridgeError = message
            const blocked = await blockedFillResult(adapter.name, message)
            return { ...blocked, bridgeError: message, status: 'error' }
          }
          const byId = new Map(hits.map((hit) => [hit.id, hit]))
          let filledThisPass = 0

          for (const field of internal) {
            if (!isActiveTab(documentRef())) {
              return blockedFillResult(adapter.name, HIDDEN_TAB_FILL_ERROR)
            }
            if (attempted.has(field.id) && !includeDynamic) {
              continue
            }
            const hit = byId.get(field.id)
            const alreadyFilled = !isEmptyValue(field.currentValue)
            if (!hit?.hasStoredAnswer) {
              if (!attempted.has(field.id)) {
                results.push({
                  id: field.id,
                  fieldId: field.id,
                  label: field.label,
                  status: 'unmatched',
                  currentValue: field.currentValue,
                })
                attempted.add(field.id)
              }
              continue
            }
            if (alreadyFilled && !overwrite) {
              if (!attempted.has(field.id)) {
                results.push({
                  id: field.id,
                  fieldId: field.id,
                  label: field.label,
                  status: 'skipped',
                  currentValue: field.currentValue,
                })
                attempted.add(field.id)
              }
              continue
            }
            try {
              if (hit.answer === undefined) {
                throw new Error('Stored answer was not available to the fill engine')
              }
              await field.fill(hit.answer ?? null)
              const refreshed = scanInternal().find((item) => item.id === field.id)
              const filledValue = refreshed?.currentValue ?? field.currentValue
              if (
                !isEmptyValue(
                  typeof hit.answer === 'number' ? String(hit.answer) : hit.answer
                ) &&
                isEmptyValue(filledValue)
              ) {
                throw new Error('Fill did not change the stored field value')
              }
              errorIds.delete(field.id)
              results.push({
                id: field.id,
                fieldId: field.id,
                label: field.label,
                status: 'filled',
                currentValue: filledValue,
              })
              filledThisPass += 1
            } catch (error) {
              errorIds.add(field.id)
              results.push({
                id: field.id,
                fieldId: field.id,
                label: field.label,
                status: 'error',
                error: error instanceof Error ? error.message : String(error),
                currentValue: field.currentValue,
              })
            }
            attempted.add(field.id)
          }

          if (!includeDynamic || filledThisPass === 0) {
            if (!includeDynamic) {
              break
            }
            const nextIds = new Set(scanInternal().map((field) => field.id))
            const hasNew = [...nextIds].some((id) => !attempted.has(id))
            if (!hasNew) {
              break
            }
          }
          await sleep(50)
        }
      } finally {
        isFilling = false
      }

      const fields = await refreshPublicFields()
      return summarizeFill(adapter.name, results, fields)
    },

    async fillFields(input: JafFillFieldsInput): Promise<JafFillResult> {
      const adapter = resolveAdapter(currentHost(), documentRef())
      if (!isActiveTab(documentRef())) {
        return blockedFillResult(adapter.name, HIDDEN_TAB_FILL_ERROR)
      }
      if (isFilling) {
        return blockedFillResult(adapter.name, 'fill in progress')
      }
      const targets = normalizeFillInput(input)
      const results: JafFieldFillOutcome[] = []
      isFilling = true
      try {
        for (const target of targets) {
          if (!isActiveTab(documentRef())) {
            return blockedFillResult(adapter.name, HIDDEN_TAB_FILL_ERROR)
          }
          const field = findFieldById(scanInternal(), target.id)
          if (!field) {
            results.push({
              id: target.id,
              fieldId: target.id,
              label: '',
              status: 'error',
              error: `Unknown field id: ${target.id}`,
              currentValue: null,
            })
            continue
          }
          try {
            await field.fill(target.value)
            const refreshed = scanInternal().find((item) => item.id === field.id)
            errorIds.delete(field.id)
            results.push({
              id: field.id,
              fieldId: field.id,
              label: field.label,
              status: 'filled',
              currentValue: refreshed?.currentValue ?? field.currentValue,
            })
          } catch (error) {
            errorIds.add(field.id)
            results.push({
              id: field.id,
              fieldId: field.id,
              label: field.label,
              status: 'error',
              error: error instanceof Error ? error.message : String(error),
              currentValue: field.currentValue,
            })
          }
        }
      } finally {
        isFilling = false
      }
      const fields = await refreshPublicFields()
      return summarizeFill(adapter.name, results, fields)
    },

    async getStatus(): Promise<JafStatusResult> {
      const adapter = resolveAdapter(currentHost(), documentRef())
      const fields = await refreshPublicFields()
      const filledCount = fields.filter((field) => field.status === 'filled').length
      const unfilledCount = fields.filter((field) => field.status === 'unfilled').length
      const errorCount = fields.filter((field) => field.status === 'error').length
      const remainingEmptyRequiredFields = fields.filter(
        (field) => field.required && isEmptyValue(field.currentValue)
      )
      return {
        ready: options.isReady ? options.isReady() : api.ready,
        version: api.version,
        adapter: adapter.name,
        url: currentUrl(),
        isFilling,
        isActiveTab: isActiveTab(documentRef()),
        bridgeError,
        totalFields: fields.length,
        filledCount,
        unfilledCount,
        errorCount,
        fillProgress: fields.length === 0 ? 1 : filledCount / fields.length,
        remainingEmptyRequiredFields,
        fields,
      }
    },
  }

  return api
}
