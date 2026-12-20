import { EngineState, FieldFillStatus } from './types'

const BADGE_HOST_ATTR = 'data-jaf-seq-badge'
const BADGE_STYLE = `
  :host {
    all: initial;
    display: inline-flex;
    vertical-align: middle;
    margin-left: 6px;
    pointer-events: auto;
  }
  .badge {
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 18px;
    height: 18px;
    padding: 0 6px;
    border-radius: 999px;
    font: 600 10px/1 system-ui, -apple-system, Segoe UI, sans-serif;
    letter-spacing: 0.01em;
    color: #fff;
    white-space: nowrap;
    box-shadow: 0 0 0 1px rgba(15, 23, 42, 0.08);
  }
  .queued { background: #64748b; }
  .filling { background: #2563eb; box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.28); }
  .filled { background: #15803d; }
  .skipped { background: #a16207; }
  .unmatched { background: #7c3aed; }
  .error { background: #b91c1c; }
`

const STATUS_LABEL: Record<FieldFillStatus, string> = {
  queued: 'Queued',
  filling: 'Filling',
  filled: 'Filled',
  skipped: 'Skipped',
  unmatched: 'Unmatched',
  error: 'Error',
}

type BadgeHandle = {
  host: HTMLElement
  badge: HTMLElement
}

export class FieldStatusBadges {
  private badges = new Map<string, BadgeHandle>()
  private fieldElements = new Map<string, HTMLElement>()

  setFieldElements(entries: Array<{ id: string; element: HTMLElement }>): void {
    this.fieldElements = new Map(entries.map((entry) => [entry.id, entry.element]))
  }

  render(state: EngineState): void {
    if (state.runStatus === 'idle' && state.fields.length === 0) {
      this.clear()
      return
    }

    const seen = new Set<string>()
    for (const field of state.fields) {
      seen.add(field.id)
      const element = this.fieldElements.get(field.id)
      if (!element || !document.contains(element)) {
        continue
      }
      const handle = this.ensureBadge(field.id, element)
      handle.badge.className = `badge ${field.status}`
      handle.badge.textContent = STATUS_LABEL[field.status]
      handle.badge.title = field.reason
        ? `${STATUS_LABEL[field.status]}: ${field.reason}`
        : STATUS_LABEL[field.status]
    }

    for (const [id, handle] of this.badges) {
      if (!seen.has(id)) {
        handle.host.remove()
        this.badges.delete(id)
      }
    }
  }

  clear(): void {
    for (const handle of this.badges.values()) {
      handle.host.remove()
    }
    this.badges.clear()
  }

  private ensureBadge(fieldId: string, fieldElement: HTMLElement): BadgeHandle {
    const existing = this.badges.get(fieldId)
    if (existing && document.contains(existing.host)) {
      return existing
    }

    const host = document.createElement('span')
    host.setAttribute(BADGE_HOST_ATTR, fieldId)
    host.style.cssText = 'display:inline-flex;vertical-align:middle;margin-left:6px;'
    const shadow = host.attachShadow({ mode: 'open' })
    const style = document.createElement('style')
    style.textContent = BADGE_STYLE
    const badge = document.createElement('span')
    badge.className = 'badge queued'
    shadow.append(style, badge)

    const label = fieldElement.querySelector('label, legend')
    if (label?.parentElement) {
      label.insertAdjacentElement('afterend', host)
    } else {
      fieldElement.insertAdjacentElement('afterbegin', host)
    }

    const handle = { host, badge }
    this.badges.set(fieldId, handle)
    return handle
  }
}
