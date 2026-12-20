import { FILL_SHORTCUT_LABEL } from './keyboardShortcut'
import { SequentialFillEngine } from './sequentialFillEngine'
import { EngineState, FillSettings } from './types'

const HUD_HOST_ID = 'jaf-sequential-fill-hud'

const HUD_STYLE = `
  :host {
    all: initial;
    position: fixed;
    right: 16px;
    bottom: 16px;
    z-index: 2147483646;
    font-family: system-ui, -apple-system, Segoe UI, sans-serif;
  }
  .panel {
    box-sizing: border-box;
    width: 268px;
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
  .title {
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.02em;
  }
  .status {
    font-size: 11px;
    color: #93c5fd;
  }
  .meta, .current, .counts {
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
    flex-wrap: wrap;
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
    padding: 6px 8px;
    cursor: pointer;
  }
  button:hover { background: #334155; }
  button:disabled {
    opacity: 0.45;
    cursor: default;
  }
  button.primary { background: #2563eb; }
  button.primary:hover { background: #1d4ed8; }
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
`

export type FillHudOptions = {
  engine: SequentialFillEngine
  getSettings: () => FillSettings
  onToggleAutoStart: (enabled: boolean) => Promise<void> | void
  onStopCleanup?: () => void
}

export class FillHud {
  private readonly options: FillHudOptions
  private host: HTMLElement | null = null
  private shadow: ShadowRoot | null = null
  private collapsed = false
  private unsubscribe: (() => void) | null = null
  private latestState: EngineState

  constructor(options: FillHudOptions) {
    this.options = options
    this.latestState = options.engine.getState()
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
    this.unsubscribe = this.options.engine.subscribe((state) => {
      this.latestState = state
      this.render()
    })
    this.render()
  }

  unmount(): void {
    this.unsubscribe?.()
    this.unsubscribe = null
    this.host?.remove()
    this.host = null
    this.shadow = null
  }

  private render(): void {
    if (!this.shadow) {
      return
    }
    const existing = this.shadow.querySelector('.panel')
    existing?.remove()

    const state = this.latestState
    const settings = this.options.getSettings()
    const panel = document.createElement('div')
    panel.className = this.collapsed ? 'panel collapsed' : 'panel'

    const header = document.createElement('div')
    header.className = 'row'
    const title = document.createElement('div')
    title.className = 'title'
    title.textContent = 'Job App Filler'
    const collapse = document.createElement('button')
    collapse.className = 'icon-btn'
    collapse.type = 'button'
    collapse.title = this.collapsed ? 'Expand HUD' : 'Minimize HUD'
    collapse.textContent = this.collapsed ? '▢' : '—'
    collapse.addEventListener('click', () => {
      this.collapsed = !this.collapsed
      this.render()
    })
    header.append(title, collapse)
    panel.append(header)

    if (!this.collapsed) {
      const status = document.createElement('div')
      status.className = 'status'
      status.textContent = this.statusLabel(state)
      panel.append(status)

      const counts = document.createElement('div')
      counts.className = 'counts'
      counts.textContent = `${state.counts.filled} / ${state.totalCount} filled · ${state.counts.skipped} skipped · ${state.counts.unmatched} unmatched · ${state.counts.error} error`
      panel.append(counts)

      const current = document.createElement('div')
      current.className = 'current'
      current.textContent = state.currentFieldLabel
        ? `Current: ${state.currentFieldLabel}`
        : state.runStatus === 'done'
          ? 'All fillable fields processed'
          : 'Current: —'
      panel.append(current)

      const controls = document.createElement('div')
      controls.className = 'controls'
      controls.append(
        this.button('Fill', () => this.options.engine.start(), {
          primary: true,
          disabled: state.runStatus === 'running' || state.runStatus === 'paused',
          title: `Fill (${FILL_SHORTCUT_LABEL})`,
        }),
        this.button(
          state.runStatus === 'paused' ? 'Resume' : 'Pause',
          () => {
            if (state.runStatus === 'paused') {
              this.options.engine.resume()
            } else {
              this.options.engine.pause()
            }
          },
          {
            disabled: state.runStatus !== 'running' && state.runStatus !== 'paused',
            title: state.runStatus === 'paused' ? 'Resume fill' : 'Pause fill',
          }
        ),
        this.button('Step', () => this.options.engine.step(), {
          disabled: state.runStatus === 'running',
          title: 'Fill one field and pause',
        }),
        this.button('Skip', () => this.options.engine.skip(), {
          disabled: state.runStatus !== 'running' && state.runStatus !== 'paused',
          title: 'Skip the next queued field',
        }),
        this.button('Stop', () => {
          this.options.engine.stop()
          this.options.onStopCleanup?.()
        }, {
          disabled: state.runStatus === 'idle',
          title: 'Stop the current run',
        })
      )
      panel.append(controls)

      const toggle = document.createElement('label')
      toggle.className = 'toggle'
      const checkbox = document.createElement('input')
      checkbox.type = 'checkbox'
      checkbox.checked = settings.autoStartOnPageLoad
      checkbox.addEventListener('change', () => {
        void this.options.onToggleAutoStart(checkbox.checked)
      })
      const toggleText = document.createElement('span')
      toggleText.textContent = 'Auto-start on page load'
      toggle.append(checkbox, toggleText)
      panel.append(toggle)
    }

    this.shadow.append(panel)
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
    onClick: () => void | Promise<void>,
    options: { primary?: boolean; disabled?: boolean; title?: string } = {}
  ): HTMLButtonElement {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = label
    if (options.primary) {
      button.classList.add('primary')
    }
    button.disabled = Boolean(options.disabled)
    if (options.title) {
      button.title = options.title
    }
    button.addEventListener('click', () => {
      void onClick()
    })
    return button
  }
}
