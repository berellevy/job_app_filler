import { sleep as defaultSleep } from '@src/shared/utils/async'
import { isElementInView } from '@src/shared/utils/scroll'
import { sortFieldsTopToBottom } from './fieldOrder'
import { classifyFillOutcome } from './fillOutcome'
import { BACKGROUND_TAB_PAUSE_MESSAGE, isTabActive } from './tabVisibility'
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
  lateFieldPollMs?: number
  discoverDebounceMs?: number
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

function usableStableKey(field: FillableField): string | null {
  const key = field.stableKey?.trim()
  if (!key || key.replace(/\|/g, '').length === 0) {
    return null
  }
  return key
}

export class SequentialFillEngine {
  private readonly source: FieldSource
  private readonly settleMs: number
  private readonly lateFieldWaitMs: number
  private readonly lateFieldPollMs: number
  private readonly discoverDebounceMs: number
  private readonly sleep: (ms: number) => Promise<void>
  private readonly scrollFieldIntoView: (element: HTMLElement) => Promise<void>
  private readonly observeMutations: boolean

  private listeners = new Set<EngineListener>()
  private fieldsById = new Map<string, FillableField>()
  private records = new Map<string, FieldRecord>()
  private queue: string[] = []
  private processedIds = new Set<string>()
  private processedElements = new WeakSet<HTMLElement>()
  private processedStableKeys = new Set<string>()

  private runStatus: RunStatus = 'idle'
  private statusMessage: string | null = null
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
  private discoverTimer: ReturnType<typeof setTimeout> | null = null
  private refreshInFlight: Promise<void> | null = null
  private refreshInFlightToken: number | null = null
  private refreshPending = false
  private visibilityBound = false

  constructor(source: FieldSource, options: SequentialFillEngineOptions = {}) {
    this.source = source
    this.settleMs = options.settleMs ?? 180
    this.lateFieldWaitMs = options.lateFieldWaitMs ?? 550
    this.lateFieldPollMs = options.lateFieldPollMs ?? 50
    this.discoverDebounceMs = options.discoverDebounceMs ?? 80
    this.sleep = options.sleep ?? defaultSleep
    this.scrollFieldIntoView = options.scrollFieldIntoView ?? defaultScrollFieldIntoView
    this.observeMutations = options.observeMutations ?? true
    this.bindVisibilityListener()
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
      statusMessage: this.statusMessage,
    }
  }

  async start(): Promise<void> {
    if (this.runStatus === 'running' || this.runStatus === 'paused') {
      return
    }
    if (!isTabActive()) {
      await this.beginRun({ stepMode: false, startPaused: true })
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
    this.statusMessage = null
    this.emit()
  }

  resume(): void {
    if (this.runStatus !== 'paused') {
      return
    }
    if (!isTabActive()) {
      this.pauseForBackgroundTab()
      return
    }
    this.pauseRequested = false
    this.stepMode = false
    this.statusMessage = null
    this.runStatus = 'running'
    this.flushResumeWaiters()
    this.emit()
  }

  async step(): Promise<void> {
    if (this.runStatus === 'running') {
      return
    }
    if (!isTabActive()) {
      if (this.runStatus === 'paused') {
        this.pauseForBackgroundTab()
        return
      }
      await this.beginRun({ stepMode: true, startPaused: true })
      return
    }
    if (this.runStatus === 'paused') {
      this.stepMode = true
      this.pauseRequested = false
      this.statusMessage = null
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
    this.runToken += 1
    this.stopRequested = true
    this.pauseRequested = false
    this.skipRequested = false
    this.clearDiscoverTimer()
    this.flushResumeWaiters()
    this.clearFillingState()
    this.runStatus = 'idle'
    this.statusMessage = null
    this.currentFieldId = null
    this.disconnectObserver()
    this.emit()
  }

  destroy(): void {
    this.stop()
    this.disconnectObserver()
    this.unbindVisibilityListener()
    this.listeners.clear()
  }

  private async beginRun(options: { stepMode: boolean; startPaused?: boolean }): Promise<void> {
    this.runToken += 1
    const token = this.runToken
    this.resetRunState()
    this.stepMode = options.stepMode
    if (options.startPaused || !isTabActive()) {
      this.pauseRequested = true
      this.runStatus = 'paused'
      this.statusMessage = BACKGROUND_TAB_PAUSE_MESSAGE
    } else {
      this.runStatus = 'running'
      this.statusMessage = null
    }
    this.connectObserver()
    this.emit()
    this.loopPromise = this.runLoop(token)
    if (options.startPaused) {
      return
    }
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
      await this.refreshQueue(token)
      if (!this.isActive(token)) {
        this.finalizeInactiveRun(token)
        return
      }
      this.emit()

      while (this.isActive(token)) {
        await this.waitIfPaused(token)
        if (!this.isActive(token)) {
          break
        }

        if (!isTabActive()) {
          this.pauseForBackgroundTab()
          await this.waitIfPaused(token)
          if (!this.isActive(token)) {
            break
          }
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

        await this.refreshQueue(token)
        if (!this.isActive(token)) {
          break
        }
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
        return
      }

      this.finalizeInactiveRun(token)
    } catch (error) {
      if (this.isActive(token)) {
        this.runStatus = 'done'
        this.currentFieldId = null
        this.disconnectObserver()
        this.emit()
      } else {
        this.finalizeInactiveRun(token)
      }
      console.error('Sequential fill run failed', error)
    }
  }

  private finalizeInactiveRun(_token: number): void {
    // stop() already bumps runToken and returns the engine to idle.
    // A restarted run owns the new token, so a stale loop must not mutate state.
  }

  private async processField(fieldId: string, token: number): Promise<void> {
    const field = this.fieldsById.get(fieldId)
    if (!field || this.isProcessed(field) || !field.element.isConnected) {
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
      if (!this.isActive(token)) {
        return
      }
      this.updateRecord(fieldId, outcome.status, outcome.reason)
    } catch (error) {
      if (!this.isActive(token)) {
        return
      }
      this.updateRecord(
        fieldId,
        'error',
        error instanceof Error ? error.message : 'Fill failed'
      )
    }

    if (!this.isActive(token)) {
      return
    }

    this.markProcessed(field)
    this.queue = this.queue.filter((id) => id !== fieldId)
    this.currentFieldId = null
    this.emit()
  }

  private async afterFieldProcessed(token: number): Promise<void> {
    await this.refreshQueue(token)
    if (!this.isActive(token)) {
      return
    }
    this.emit()
    if (this.stepMode && this.isActive(token)) {
      this.stepMode = false
      this.pauseRequested = true
      this.runStatus = 'paused'
      this.emit()
    }
  }

  private async waitForLateFields(token: number): Promise<boolean> {
    if (this.lateFieldWaitMs <= 0) {
      await this.refreshQueue(token)
      return Boolean(this.nextQueuedId())
    }

    const deadline = Date.now() + this.lateFieldWaitMs
    while (this.isActive(token) && Date.now() < deadline) {
      const remaining = Math.max(0, deadline - Date.now())
      await this.sleep(Math.min(this.lateFieldPollMs, remaining || this.lateFieldPollMs))
      if (!this.isActive(token)) {
        return false
      }
      await this.refreshQueue(token)
      this.emit()
      if (this.nextQueuedId()) {
        return true
      }
    }
    return Boolean(this.nextQueuedId())
  }

  private async refreshQueue(token: number = this.runToken): Promise<void> {
    if (token !== this.runToken) {
      return
    }

    if (this.refreshInFlight) {
      if (this.refreshInFlightToken === token) {
        this.refreshPending = true
        await this.refreshInFlight
        return
      }
      try {
        await this.refreshInFlight
      } catch {
        // A stale scan must not fail the active run.
      }
      if (token !== this.runToken) {
        return
      }
    }

    if (this.refreshInFlight && this.refreshInFlightToken === token) {
      this.refreshPending = true
      await this.refreshInFlight
      return
    }

    const refreshPromise = this.runRefreshLoop(token)
    this.refreshInFlight = refreshPromise
    this.refreshInFlightToken = token
    try {
      await refreshPromise
    } finally {
      if (this.refreshInFlight === refreshPromise) {
        this.refreshInFlight = null
        this.refreshInFlightToken = null
      }
    }
  }

  private async runRefreshLoop(token: number): Promise<void> {
    do {
      this.refreshPending = false
      await this.refreshQueueNow(token)
    } while (this.refreshPending && token === this.runToken)
  }

  private async refreshQueueNow(token: number): Promise<void> {
    this.pendingDiscover = false
    try {
      await this.source.discover()
    } catch (error) {
      console.error('Field discovery failed', error)
    }

    if (token !== this.runToken) {
      return
    }

    const collected = this.source.collect().filter((field) => field.element?.isConnected)
    const liveIds = new Set(collected.map((field) => field.id))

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

    for (const [id, record] of [...this.records.entries()]) {
      const field = this.fieldsById.get(id)
      if (record.status === 'queued' && (!field || !field.element.isConnected || !liveIds.has(id))) {
        this.records.delete(id)
        this.queue = this.queue.filter((queuedId) => queuedId !== id)
      }
    }

    const remaining = this.queue
      .map((id) => this.fieldsById.get(id))
      .filter(
        (field): field is FillableField =>
          Boolean(field) && field.element.isConnected && !this.isProcessed(field)
      )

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
    const stableKey = usableStableKey(field)
    if (stableKey) {
      this.processedStableKeys.add(stableKey)
    }
  }

  private isProcessed(field: FillableField): boolean {
    if (this.processedIds.has(field.id) || this.processedElements.has(field.element)) {
      return true
    }
    const stableKey = usableStableKey(field)
    return Boolean(stableKey && this.processedStableKeys.has(stableKey))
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

  private clearFillingState(): void {
    if (!this.currentFieldId) {
      return
    }
    const record = this.records.get(this.currentFieldId)
    if (record?.status === 'filling') {
      this.updateRecord(this.currentFieldId, 'queued')
    }
  }

  private resetRunState(): void {
    this.fieldsById.clear()
    this.records.clear()
    this.queue = []
    this.processedIds.clear()
    this.processedElements = new WeakSet<HTMLElement>()
    this.processedStableKeys.clear()
    this.currentFieldId = null
    this.pauseRequested = false
    this.stopRequested = false
    this.skipRequested = false
    this.pendingDiscover = false
    this.refreshPending = false
    this.statusMessage = null
    this.clearDiscoverTimer()
  }

  private pauseForBackgroundTab(): void {
    this.pauseRequested = true
    this.runStatus = 'paused'
    this.statusMessage = BACKGROUND_TAB_PAUSE_MESSAGE
    this.emit()
  }

  private bindVisibilityListener(): void {
    if (this.visibilityBound || typeof document === 'undefined') {
      return
    }
    document.addEventListener('visibilitychange', this.handleVisibilityChange)
    this.visibilityBound = true
  }

  private unbindVisibilityListener(): void {
    if (!this.visibilityBound) {
      return
    }
    document.removeEventListener('visibilitychange', this.handleVisibilityChange)
    this.visibilityBound = false
  }

  private handleVisibilityChange = (): void => {
    if (this.runStatus === 'running' && !isTabActive()) {
      this.pauseForBackgroundTab()
    }
  }

  private connectObserver(): void {
    if (!this.observeMutations || typeof MutationObserver === 'undefined' || !document.body) {
      return
    }
    this.disconnectObserver()
    this.mutationObserver = new MutationObserver(() => {
      this.pendingDiscover = true
      this.scheduleDiscoverRefresh()
    })
    this.mutationObserver.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['disabled', 'aria-disabled', 'hidden', 'style', 'class'],
    })
  }

  private scheduleDiscoverRefresh(): void {
    if (this.discoverTimer != null) {
      return
    }
    this.discoverTimer = setTimeout(() => {
      this.discoverTimer = null
      if (!this.pendingDiscover) {
        return
      }
      if (this.runStatus !== 'running' && this.runStatus !== 'paused') {
        this.pendingDiscover = false
        return
      }
      void this.refreshQueue(this.runToken).then(() => this.emit())
    }, this.discoverDebounceMs)
  }

  private clearDiscoverTimer(): void {
    if (this.discoverTimer != null) {
      clearTimeout(this.discoverTimer)
      this.discoverTimer = null
    }
  }

  private disconnectObserver(): void {
    this.mutationObserver?.disconnect()
    this.mutationObserver = null
    this.clearDiscoverTimer()
  }

  private emit(): void {
    const state = this.getState()
    this.listeners.forEach((listener) => listener(state))
  }
}
