import { sleep as defaultSleep } from '@src/shared/utils/async'
import { isElementInView } from '@src/shared/utils/scroll'
import { sortFieldsTopToBottom } from './fieldOrder'
import { classifyFillOutcome } from './fillOutcome'
import {
  EngineListener,
  EngineState,
  FieldFillStatus,
  FieldRecord,
  FieldSource,
  FillableField,
  FillCounts,
  RunStatus,
} from './types'

export type SequentialFillEngineOptions = {
  settleMs?: number
  lateFieldWaitMs?: number
  sleep?: (ms: number) => Promise<void>
  scrollFieldIntoView?: (element: HTMLElement) => Promise<void>
  observeMutations?: boolean
}

const EMPTY_COUNTS: FillCounts = {
  filled: 0,
  skipped: 0,
  unmatched: 0,
  error: 0,
  queued: 0,
  filling: 0,
}

async function defaultScrollFieldIntoView(element: HTMLElement): Promise<void> {
  if (isElementInView(element, 80, 40)) {
    return
  }
  element.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' })
  await defaultSleep(120)
}

function countStatuses(fields: FieldRecord[]): FillCounts {
  const counts = { ...EMPTY_COUNTS }
  for (const field of fields) {
    counts[field.status] += 1
  }
  return counts
}

export class SequentialFillEngine {
  private readonly source: FieldSource
  private readonly settleMs: number
  private readonly lateFieldWaitMs: number
  private readonly sleep: (ms: number) => Promise<void>
  private readonly scrollFieldIntoView: (element: HTMLElement) => Promise<void>
  private readonly observeMutations: boolean

  private listeners = new Set<EngineListener>()
  private fieldsById = new Map<string, FillableField>()
  private records = new Map<string, FieldRecord>()
  private queue: string[] = []
  private processedIds = new Set<string>()
  private processedElements = new WeakSet<HTMLElement>()

  private runStatus: RunStatus = 'idle'
  private currentFieldId: string | null = null
  private runToken = 0
  private pauseRequested = false
  private stopRequested = false
  private skipRequested = false
  private stepMode = false
  private loopPromise: Promise<void> | null = null
  private resumeWaiters: Array<() => void> = []
  private mutationObserver: MutationObserver | null = null
  private pendingDiscover = false

  constructor(source: FieldSource, options: SequentialFillEngineOptions = {}) {
    this.source = source
    this.settleMs = options.settleMs ?? 180
    this.lateFieldWaitMs = options.lateFieldWaitMs ?? 220
    this.sleep = options.sleep ?? defaultSleep
    this.scrollFieldIntoView = options.scrollFieldIntoView ?? defaultScrollFieldIntoView
    this.observeMutations = options.observeMutations ?? true
  }

  subscribe(listener: EngineListener): () => void {
    this.listeners.add(listener)
    listener(this.getState())
    return () => {
      this.listeners.delete(listener)
    }
  }

  getState(): EngineState {
    const fields = this.orderedRecords()
    const current = this.currentFieldId ? this.records.get(this.currentFieldId) : null
    return {
      runStatus: this.runStatus,
      fields,
      currentFieldId: this.currentFieldId,
      currentFieldLabel: current?.label ?? null,
      processedCount: fields.filter((field) =>
        field.status === 'filled' ||
        field.status === 'skipped' ||
        field.status === 'unmatched' ||
        field.status === 'error'
      ).length,
      totalCount: fields.length,
      counts: countStatuses(fields),
    }
  }

  async start(): Promise<void> {
    if (this.runStatus === 'running' || this.runStatus === 'paused') {
      return
    }
    void this.beginRun({ stepMode: false })
    await this.waitUntil((status) => status === 'done' || status === 'idle')
  }

  pause(): void {
    if (this.runStatus !== 'running') {
      return
    }
    this.pauseRequested = true
    this.runStatus = 'paused'
    this.emit()
  }

  resume(): void {
    if (this.runStatus !== 'paused') {
      return
    }
    this.pauseRequested = false
    this.stepMode = false
    this.runStatus = 'running'
    this.flushResumeWaiters()
    this.emit()
  }

  async step(): Promise<void> {
    if (this.runStatus === 'running') {
      return
    }
    if (this.runStatus === 'paused') {
      this.stepMode = true
      this.pauseRequested = false
      this.runStatus = 'running'
      this.flushResumeWaiters()
      this.emit()
      await this.waitUntil((status) => status === 'paused' || status === 'done' || status === 'idle')
      return
    }
    void this.beginRun({ stepMode: true })
    await this.waitUntil((status) => status === 'paused' || status === 'done' || status === 'idle')
  }

  skip(): void {
    if (this.runStatus === 'idle' || this.runStatus === 'done') {
      return
    }
    if (this.runStatus === 'paused') {
      const nextId = this.nextQueuedId()
      if (nextId) {
        this.markSkipped(nextId)
        this.emit()
      }
      return
    }
    this.skipRequested = true
  }

  stop(): void {
    if (this.runStatus === 'idle') {
      this.resetRunState()
      this.emit()
      return
    }
    this.stopRequested = true
    this.pauseRequested = false
    this.skipRequested = false
    this.flushResumeWaiters()
    this.runStatus = 'idle'
    this.currentFieldId = null
    this.emit()
  }

  destroy(): void {
    this.stop()
    this.disconnectObserver()
    this.listeners.clear()
  }

  private async beginRun(options: { stepMode: boolean }): Promise<void> {
    this.runToken += 1
    const token = this.runToken
    this.resetRunState()
    this.stepMode = options.stepMode
    this.runStatus = 'running'
    this.connectObserver()
    this.emit()
    this.loopPromise = this.runLoop(token)
    await this.loopPromise
  }

  private waitUntil(predicate: (status: RunStatus) => boolean): Promise<void> {
    if (predicate(this.runStatus)) {
      return Promise.resolve()
    }
    return new Promise((resolve) => {
      let unsubscribe: (() => void) | undefined
      unsubscribe = this.subscribe((state) => {
        if (predicate(state.runStatus)) {
          unsubscribe?.()
          resolve()
        }
      })
    })
  }

  private async runLoop(token: number): Promise<void> {
    try {
      await this.refreshQueue()
      this.emit()

      while (this.isActive(token)) {
        await this.waitIfPaused(token)
        if (!this.isActive(token)) {
          break
        }

        if (this.skipRequested) {
          this.skipRequested = false
          const skipId = this.nextQueuedId()
          if (skipId) {
            this.markSkipped(skipId)
            this.emit()
            await this.afterFieldProcessed(token)
            continue
          }
        }

        await this.refreshQueue()
        const nextId = this.nextQueuedId()
        if (!nextId) {
          const foundLateField = await this.waitForLateFields(token)
          if (!foundLateField) {
            break
          }
          continue
        }

        await this.processField(nextId, token)
        if (!this.isActive(token)) {
          break
        }
        await this.afterFieldProcessed(token)
      }

      if (this.isActive(token) && !this.stopRequested) {
        this.runStatus = 'done'
        this.currentFieldId = null
        this.disconnectObserver()
        this.emit()
      }
    } catch (error) {
      if (this.isActive(token)) {
        this.runStatus = 'done'
        this.currentFieldId = null
        this.disconnectObserver()
        this.emit()
      }
      console.error('Sequential fill run failed', error)
    }
  }

  private async processField(fieldId: string, token: number): Promise<void> {
    const field = this.fieldsById.get(fieldId)
    if (!field || this.isProcessed(field)) {
      this.queue = this.queue.filter((id) => id !== fieldId)
      return
    }

    this.currentFieldId = fieldId
    this.updateRecord(fieldId, 'filling')
    this.emit()

    try {
      await this.scrollFieldIntoView(field.element)
      if (!this.isActive(token)) {
        return
      }
      await field.fill()
      await this.sleep(this.settleMs)
      if (!this.isActive(token)) {
        return
      }
      const outcome = await classifyFillOutcome(field)
      this.updateRecord(fieldId, outcome.status, outcome.reason)
    } catch (error) {
      this.updateRecord(
        fieldId,
        'error',
        error instanceof Error ? error.message : 'Fill failed'
      )
    }

    this.markProcessed(field)
    this.queue = this.queue.filter((id) => id !== fieldId)
    this.currentFieldId = null
    this.emit()
  }

  private async afterFieldProcessed(token: number): Promise<void> {
    await this.refreshQueue()
    this.emit()
    if (this.stepMode && this.isActive(token)) {
      this.stepMode = false
      this.pauseRequested = true
      this.runStatus = 'paused'
      this.emit()
    }
  }

  private async waitForLateFields(token: number): Promise<boolean> {
    await this.sleep(this.lateFieldWaitMs)
    if (!this.isActive(token)) {
      return false
    }
    await this.refreshQueue()
    this.emit()
    return Boolean(this.nextQueuedId())
  }

  private async refreshQueue(): Promise<void> {
    this.pendingDiscover = false
    try {
      await this.source.discover()
    } catch (error) {
      console.error('Field discovery failed', error)
    }

    const collected = this.source.collect()
    for (const field of collected) {
      this.fieldsById.set(field.id, field)
      if (this.isProcessed(field) || this.records.has(field.id)) {
        continue
      }
      this.records.set(field.id, {
        id: field.id,
        label: field.label,
        status: 'queued',
      })
      this.queue.push(field.id)
    }

    const remaining = this.queue
      .map((id) => this.fieldsById.get(id))
      .filter((field): field is FillableField => Boolean(field) && !this.isProcessed(field))

    this.queue = sortFieldsTopToBottom(remaining).map((field) => field.id)
  }

  private nextQueuedId(): string | null {
    for (const id of this.queue) {
      const record = this.records.get(id)
      if (record?.status === 'queued') {
        return id
      }
    }
    return null
  }

  private markSkipped(fieldId: string): void {
    const field = this.fieldsById.get(fieldId)
    this.updateRecord(fieldId, 'skipped', 'Skipped by user')
    if (field) {
      this.markProcessed(field)
    } else {
      this.processedIds.add(fieldId)
    }
    this.queue = this.queue.filter((id) => id !== fieldId)
  }

  private markProcessed(field: FillableField): void {
    this.processedIds.add(field.id)
    this.processedElements.add(field.element)
  }

  private isProcessed(field: FillableField): boolean {
    return this.processedIds.has(field.id) || this.processedElements.has(field.element)
  }

  private updateRecord(fieldId: string, status: FieldFillStatus, reason?: string): void {
    const existing = this.records.get(fieldId)
    const field = this.fieldsById.get(fieldId)
    this.records.set(fieldId, {
      id: fieldId,
      label: existing?.label ?? field?.label ?? 'Field',
      status,
      reason,
    })
  }

  private orderedRecords(): FieldRecord[] {
    const records = [...this.records.values()]
    const withElements = records
      .map((record) => {
        const field = this.fieldsById.get(record.id)
        return field ? { record, element: field.element } : null
      })
      .filter((entry): entry is { record: FieldRecord; element: HTMLElement } => Boolean(entry))

    const sorted = sortFieldsTopToBottom(withElements).map((entry) => entry.record)
    const missing = records.filter((record) => !this.fieldsById.get(record.id)?.element)
    return [...sorted, ...missing]
  }

  private async waitIfPaused(token: number): Promise<void> {
    while (this.pauseRequested && this.isActive(token) && !this.stopRequested) {
      await new Promise<void>((resolve) => {
        this.resumeWaiters.push(resolve)
      })
    }
  }

  private flushResumeWaiters(): void {
    const waiters = this.resumeWaiters
    this.resumeWaiters = []
    waiters.forEach((resolve) => resolve())
  }

  private isActive(token: number): boolean {
    return token === this.runToken && !this.stopRequested
  }

  private resetRunState(): void {
    this.fieldsById.clear()
    this.records.clear()
    this.queue = []
    this.processedIds.clear()
    this.processedElements = new WeakSet<HTMLElement>()
    this.currentFieldId = null
    this.pauseRequested = false
    this.stopRequested = false
    this.skipRequested = false
    this.pendingDiscover = false
  }

  private connectObserver(): void {
    if (!this.observeMutations || typeof MutationObserver === 'undefined' || !document.body) {
      return
    }
    this.disconnectObserver()
    this.mutationObserver = new MutationObserver(() => {
      this.pendingDiscover = true
    })
    this.mutationObserver.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['disabled', 'aria-disabled', 'hidden', 'style', 'class'],
    })
  }

  private disconnectObserver(): void {
    this.mutationObserver?.disconnect()
    this.mutationObserver = null
  }

  private emit(): void {
    const state = this.getState()
    this.listeners.forEach((listener) => listener(state))
  }
}
