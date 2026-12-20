import { isFieldVisible } from './fieldRegistry'
import { EngineState, FieldFillStatus } from './types'

const BADGE_HOST_ATTR = 'data-jaf-seq-badge'
const BADGE_STYLE = `
  :host {
    all: initial;
    display: inline-flex;
    pointer-events: none;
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

type FieldBadgeTarget = {
  id: string
  element: HTMLElement
  labelElement?: HTMLElement | null
}

type BadgeHandle = {
  host: HTMLElement
  badge: HTMLElement
  fieldElement: HTMLElement
  labelElement: HTMLElement | null
}

export class FieldStatusBadges {
  private badges = new Map<string, BadgeHandle>()
  private fieldTargets = new Map<string, FieldBadgeTarget>()
  private repositionBound = false

  constructor() {
    this.handleViewportChange = this.handleViewportChange.bind(this)
  }

  setFieldElements(entries: FieldBadgeTarget[]): void {
    this.fieldTargets = new Map(entries.map((entry) => [entry.id, entry]))
  }

  render(state: EngineState): void {
    if (state.runStatus === 'idle' && state.fields.length === 0) {
      this.clear()
      return
    }

    this.ensureViewportListeners()
    const seen = new Set<string>()
    for (const field of state.fields) {
      seen.add(field.id)
      const target = this.fieldTargets.get(field.id)
      if (!target || !this.isBadgeTargetVisible(target)) {
        this.removeBadge(field.id)
        continue
      }
      const handle = this.ensureBadge(field.id, target)
      handle.badge.className = `badge ${field.status}`
      handle.badge.textContent = STATUS_LABEL[field.status]
      handle.badge.title = field.reason
        ? `${STATUS_LABEL[field.status]}: ${field.reason}`
        : STATUS_LABEL[field.status]
      this.positionBadge(handle)
    }

    for (const id of [...this.badges.keys()]) {
      if (!seen.has(id)) {
        this.removeBadge(id)
      }
    }
  }

  clear(): void {
    for (const id of [...this.badges.keys()]) {
      this.removeBadge(id)
    }
    this.removeViewportListeners()
  }

  private isBadgeTargetVisible(target: FieldBadgeTarget): boolean {
    return target.element.isConnected && isFieldVisible(target.element)
  }

  private ensureBadge(fieldId: string, target: FieldBadgeTarget): BadgeHandle {
    const existing = this.badges.get(fieldId)
    if (existing && existing.host.isConnected) {
      existing.fieldElement = target.element
      existing.labelElement = target.labelElement ?? null
      return existing
    }

    const host = document.createElement('span')
    host.setAttribute(BADGE_HOST_ATTR, fieldId)
    host.style.cssText =
      'position:fixed;z-index:2147483645;pointer-events:none;display:inline-flex;'
    const shadow = host.attachShadow({ mode: 'open' })
    const style = document.createElement('style')
    style.textContent = BADGE_STYLE
    const badge = document.createElement('span')
    badge.className = 'badge queued'
    shadow.append(style, badge)
    document.documentElement.appendChild(host)

    const handle: BadgeHandle = {
      host,
      badge,
      fieldElement: target.element,
      labelElement: target.labelElement ?? null,
    }
    this.badges.set(fieldId, handle)
    return handle
  }

  private positionBadge(handle: BadgeHandle): void {
    const fieldRect = handle.fieldElement.getBoundingClientRect()
    const badgeWidth = Math.max(handle.host.getBoundingClientRect().width, 18)
    const badgeHeight = 18
    const top = Math.max(0, fieldRect.top + 4)
    let left = fieldRect.right - badgeWidth - 4
    left = Math.max(fieldRect.left, left)
    left = Math.min(left, Math.max(0, window.innerWidth - badgeWidth - 4))
    handle.host.style.top = `${Math.min(top, Math.max(0, fieldRect.bottom - badgeHeight))}px`
    handle.host.style.left = `${left}px`
  }

  private removeBadge(fieldId: string): void {
    const handle = this.badges.get(fieldId)
    handle?.host.remove()
    this.badges.delete(fieldId)
  }

  private handleViewportChange(): void {
    for (const [id, handle] of this.badges) {
      const target = this.fieldTargets.get(id)
      if (!target || !this.isBadgeTargetVisible(target)) {
        this.removeBadge(id)
        continue
      }
      this.positionBadge(handle)
    }
  }

  private ensureViewportListeners(): void {
    if (this.repositionBound) {
      return
    }
    window.addEventListener('scroll', this.handleViewportChange, true)
    window.addEventListener('resize', this.handleViewportChange)
    this.repositionBound = true
  }

  private removeViewportListeners(): void {
    if (!this.repositionBound) {
      return
    }
    window.removeEventListener('scroll', this.handleViewportChange, true)
    window.removeEventListener('resize', this.handleViewportChange)
    this.repositionBound = false
  }
}
