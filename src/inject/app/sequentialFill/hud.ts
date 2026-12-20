import {
  clampHudPosition,
  defaultHudPosition,
  HudPosition,
  loadHudPosition,
  saveHudPosition,
} from './hudPosition'
import { FILL_SHORTCUT_LABEL } from './keyboardShortcut'
import { SequentialFillEngine } from './sequentialFillEngine'
import { EngineState, FillSettings } from './types'

const HUD_HOST_ID = 'jaf-sequential-fill-hud'

const HUD_STYLE = `
  :host {
    all: initial;
    position: fixed;
    z-index: 2147483646;
    font-family: system-ui, -apple-system, Segoe UI, sans-serif;
  }
  .panel {
    box-sizing: border-box;
    width: 300px;
    background: #0f172a;
    color: #e2e8f0;
    border-radius: 12px;
    box-shadow: 0 10px 30px rgba(15, 23, 42, 0.28);
    padding: 10px;
  }
  .panel.collapsed {
    width: auto;
    padding: 8px 10px;
  }
  .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .header {
    cursor: grab;
    user-select: none;
  }
  .header.dragging {
    cursor: grabbing;
  }
  .title {
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.02em;
  }
  .status {
    font-size: 11px;
    color: #93c5fd;
  }
  .counts, .current {
    margin-top: 6px;
    font-size: 11px;
    color: #cbd5e1;
    line-height: 1.35;
  }
  .current {
    min-height: 15px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .controls {
    display: flex;
    flex-wrap: nowrap;
    gap: 6px;
    margin-top: 8px;
  }
  button {
    appearance: none;
    border: 0;
    border-radius: 7px;
    background: #1e293b;
    color: #f8fafc;
    font: 600 11px/1 system-ui, sans-serif;
    padding: 6px 7px;
    cursor: pointer;
  }
  button:hover { background: #334155; }
  button:disabled {
    opacity: 0.45;
    cursor: default;
  }
  button.primary { background: #2563eb; }
  button.primary:hover { background: #1d4ed8; }
  button:focus-visible, input:focus-visible {
    outline: 2px solid #93c5fd;
    outline-offset: 2px;
  }
  .toggle {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-top: 8px;
    font-size: 11px;
    color: #cbd5e1;
  }
  .icon-btn {
    padding: 4px 6px;
    min-width: 24px;
  }
  .body[hidden] {
    display: none;
  }
`

export type FillHudOptions = {
  engine: SequentialFillEngine
  getSettings: () => FillSettings
  onToggleAutoStart: (enabled: boolean) => Promise<void> | void
  onStopCleanup?: () => void
}

type HudNodes = {
  panel: HTMLDivElement
  header: HTMLDivElement
  collapse: HTMLButtonElement
  body: HTMLDivElement
  status: HTMLDivElement
  counts: HTMLDivElement
  current: HTMLDivElement
  fill: HTMLButtonElement
  pause: HTMLButtonElement
  step: HTMLButtonElement
  skip: HTMLButtonElement
  stop: HTMLButtonElement
  autoStart: HTMLInputElement
}

export class FillHud {
  private readonly options: FillHudOptions
  private host: HTMLElement | null = null
  private shadow: ShadowRoot | null = null
  private nodes: HudNodes | null = null
  private collapsed = false
  private unsubscribe: (() => void) | null = null
  private latestState: EngineState
  private position: HudPosition | null = null
  private dragOffset: { x: number; y: number } | null = null

  constructor(options: FillHudOptions) {
    this.options = options
    this.latestState = options.engine.getState()
    this.onPointerMove = this.onPointerMove.bind(this)
    this.onPointerUp = this.onPointerUp.bind(this)
    this.onResize = this.onResize.bind(this)
  }

  mount(): void {
    if (this.host && document.contains(this.host)) {
      return
    }
    this.unmount()
    const host = document.createElement('div')
    host.id = HUD_HOST_ID
    const shadow = host.attachShadow({ mode: 'open' })
    const style = document.createElement('style')
    style.textContent = HUD_STYLE
    shadow.append(style)
    document.documentElement.appendChild(host)
    this.host = host
    this.shadow = shadow
    this.nodes = this.buildPanel()
    this.unsubscribe = this.options.engine.subscribe((state) => {
      this.latestState = state
      this.update()
    })
    this.update()
    this.applyStoredPosition()
    window.addEventListener('resize', this.onResize)
  }

  unmount(): void {
    this.unsubscribe?.()
    this.unsubscribe = null
    window.removeEventListener('resize', this.onResize)
    window.removeEventListener('pointermove', this.onPointerMove)
    window.removeEventListener('pointerup', this.onPointerUp)
    this.host?.remove()
    this.host = null
    this.shadow = null
    this.nodes = null
  }

  private buildPanel(): HudNodes {
    if (!this.shadow) {
      throw new Error('HUD shadow root is not mounted')
    }

    const panel = document.createElement('div')
    panel.className = 'panel'

    const header = document.createElement('div')
    header.className = 'row header'
    header.setAttribute('aria-label', 'Drag Job App Filler HUD')
    const title = document.createElement('div')
    title.className = 'title'
    title.textContent = 'Job App Filler'
    const collapse = document.createElement('button')
    collapse.className = 'icon-btn'
    collapse.type = 'button'
    collapse.addEventListener('click', (event) => {
      event.stopPropagation()
      this.collapsed = !this.collapsed
      this.update()
    })
    header.append(title, collapse)
    header.addEventListener('pointerdown', (event) => this.onPointerDown(event))

    const body = document.createElement('div')
    body.className = 'body'

    const status = document.createElement('div')
    status.className = 'status'
    status.setAttribute('role', 'status')
    status.setAttribute('aria-live', 'polite')

    const counts = document.createElement('div')
    counts.className = 'counts'
    counts.setAttribute('role', 'status')
    counts.setAttribute('aria-live', 'polite')

    const current = document.createElement('div')
    current.className = 'current'

    const controls = document.createElement('div')
    controls.className = 'controls'
    const fill = this.button('Fill', `Fill (${FILL_SHORTCUT_LABEL})`, () => this.options.engine.start(), true)
    const pause = this.button('Pause', 'Pause fill', () => {
      if (this.latestState.runStatus === 'paused') {
        this.options.engine.resume()
      } else {
        this.options.engine.pause()
      }
    })
    const step = this.button('Step', 'Fill one field and pause', () => this.options.engine.step())
    const skip = this.button('Skip next', 'Skip next queued field', () => this.options.engine.skip())
    const stop = this.button('Stop', 'Stop the current run', () => {
      this.options.engine.stop()
      this.options.onStopCleanup?.()
    })
    controls.append(fill, pause, step, skip, stop)

    const toggle = document.createElement('label')
    toggle.className = 'toggle'
    const autoStart = document.createElement('input')
    autoStart.type = 'checkbox'
    autoStart.setAttribute('aria-label', 'Auto-start on page load')
    autoStart.addEventListener('change', () => {
      void this.options.onToggleAutoStart(autoStart.checked)
    })
    const toggleText = document.createElement('span')
    toggleText.textContent = 'Auto-start on page load'
    toggle.append(autoStart, toggleText)

    body.append(status, counts, current, controls, toggle)
    panel.append(header, body)
    this.shadow.append(panel)

    return {
      panel,
      header,
      collapse,
      body,
      status,
      counts,
      current,
      fill,
      pause,
      step,
      skip,
      stop,
      autoStart,
    }
  }

  private update(): void {
    if (!this.nodes || !this.host) {
      return
    }
    const state = this.latestState
    const settings = this.options.getSettings()
    this.nodes.panel.className = this.collapsed ? 'panel collapsed' : 'panel'
    this.nodes.body.hidden = this.collapsed
    this.nodes.collapse.textContent = this.collapsed ? '▢' : '—'
    this.nodes.collapse.title = this.collapsed ? 'Expand HUD' : 'Minimize HUD'
    this.nodes.collapse.setAttribute(
      'aria-label',
      this.collapsed ? 'Expand HUD' : 'Minimize HUD'
    )

    this.nodes.status.textContent = state.statusMessage || this.statusLabel(state)
    this.nodes.counts.textContent = `${state.counts.filled} / ${state.totalCount} filled · ${state.counts.skipped} skipped · ${state.counts.unmatched} unmatched · ${state.counts.error} error`
    this.nodes.current.textContent = state.currentFieldLabel
      ? `Current: ${state.currentFieldLabel}`
      : state.runStatus === 'done'
        ? 'All fillable fields processed'
        : 'Current: —'

    this.nodes.fill.disabled = state.runStatus === 'running' || state.runStatus === 'paused'
    this.nodes.pause.disabled = state.runStatus !== 'running' && state.runStatus !== 'paused'
    this.nodes.pause.textContent = state.runStatus === 'paused' ? 'Resume' : 'Pause'
    this.nodes.pause.title = state.runStatus === 'paused' ? 'Resume fill' : 'Pause fill'
    this.nodes.pause.setAttribute(
      'aria-label',
      state.runStatus === 'paused' ? 'Resume fill' : 'Pause fill'
    )
    this.nodes.step.disabled = state.runStatus === 'running'
    this.nodes.skip.disabled = state.runStatus !== 'running' && state.runStatus !== 'paused'
    this.nodes.stop.disabled = state.runStatus === 'idle'
    this.nodes.autoStart.checked = settings.autoStartOnPageLoad
    this.clampToViewport()
  }

  private statusLabel(state: EngineState): string {
    switch (state.runStatus) {
      case 'running':
        return 'Running'
      case 'paused':
        return 'Paused'
      case 'done':
        return 'Done'
      default:
        return 'Idle'
    }
  }

  private button(
    label: string,
    ariaLabel: string,
    onClick: () => void | Promise<void>,
    primary = false
  ): HTMLButtonElement {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = label
    button.title = ariaLabel
    button.setAttribute('aria-label', ariaLabel)
    if (primary) {
      button.classList.add('primary')
    }
    button.addEventListener('click', () => {
      void onClick()
    })
    return button
  }

  private applyStoredPosition(): void {
    if (!this.host) {
      return
    }
    const size = this.hostSize()
    const stored = loadHudPosition()
    this.position = clampHudPosition(stored ?? defaultHudPosition(size), size)
    this.applyPosition()
  }

  private hostSize(): { width: number; height: number } {
    const rect = this.host?.getBoundingClientRect()
    return {
      width: rect?.width || 300,
      height: rect?.height || 160,
    }
  }

  private applyPosition(): void {
    if (!this.host || !this.position) {
      return
    }
    this.host.style.left = `${this.position.left}px`
    this.host.style.top = `${this.position.top}px`
    this.host.style.right = 'auto'
    this.host.style.bottom = 'auto'
  }

  private clampToViewport(): void {
    if (!this.position) {
      return
    }
    this.position = clampHudPosition(this.position, this.hostSize())
    this.applyPosition()
  }

  private onPointerDown(event: PointerEvent): void {
    if (!this.host || event.button !== 0) {
      return
    }
    const target = event.target as HTMLElement | null
    if (target?.closest('button')) {
      return
    }
    const rect = this.host.getBoundingClientRect()
    this.dragOffset = {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    }
    this.nodes?.header.classList.add('dragging')
    window.addEventListener('pointermove', this.onPointerMove)
    window.addEventListener('pointerup', this.onPointerUp)
  }

  private onPointerMove(event: PointerEvent): void {
    if (!this.dragOffset) {
      return
    }
    this.position = clampHudPosition(
      {
        left: event.clientX - this.dragOffset.x,
        top: event.clientY - this.dragOffset.y,
      },
      this.hostSize()
    )
    this.applyPosition()
  }

  private onPointerUp(): void {
    if (!this.dragOffset) {
      return
    }
    this.dragOffset = null
    this.nodes?.header.classList.remove('dragging')
    window.removeEventListener('pointermove', this.onPointerMove)
    window.removeEventListener('pointerup', this.onPointerUp)
    if (this.position) {
      saveHudPosition(this.position)
    }
  }

  private onResize(): void {
    this.clampToViewport()
    if (this.position) {
      saveHudPosition(this.position)
    }
  }
}
