export const JAF_BRIDGE_SOURCE = 'jaf-bot-api'
export const JAF_BRIDGE_TIMEOUT_MS = 8000
export const JAF_BRIDGE_MAX_QUERIES = 100
export const JAF_BRIDGE_MAX_LABEL_LENGTH = 500

export type JafBridgeDirection = 'main-to-isolated' | 'isolated-to-main'

export type JafBridgeMethod = 'ping' | 'matchMetadata' | 'fillKnown'

export interface JafBridgeRequest {
  source: typeof JAF_BRIDGE_SOURCE
  direction: 'main-to-isolated'
  requestId: string
  method: JafBridgeMethod
  data?: unknown
}

export interface JafBridgeResponse {
  source: typeof JAF_BRIDGE_SOURCE
  direction: 'isolated-to-main'
  requestId: string
  ok: boolean
  data?: unknown
  error?: string
}

export interface JafBridgeHandshake {
  source: typeof JAF_BRIDGE_SOURCE
  direction: 'main-to-isolated'
  type: 'connect'
}

export function isBridgeRequest(value: unknown): value is JafBridgeRequest {
  if (!value || typeof value !== 'object') {
    return false
  }
  const message = value as Partial<JafBridgeRequest>
  return (
    message.source === JAF_BRIDGE_SOURCE &&
    message.direction === 'main-to-isolated' &&
    typeof message.requestId === 'string' &&
    typeof message.method === 'string'
  )
}

export function isBridgeHandshake(value: unknown): value is JafBridgeHandshake {
  if (!value || typeof value !== 'object') {
    return false
  }
  const message = value as Partial<JafBridgeHandshake>
  return (
    message.source === JAF_BRIDGE_SOURCE &&
    message.direction === 'main-to-isolated' &&
    message.type === 'connect'
  )
}

export function isBridgeResponse(value: unknown): value is JafBridgeResponse {
  if (!value || typeof value !== 'object') {
    return false
  }
  const message = value as Partial<JafBridgeResponse>
  return (
    message.source === JAF_BRIDGE_SOURCE &&
    message.direction === 'isolated-to-main' &&
    typeof message.requestId === 'string' &&
    typeof message.ok === 'boolean'
  )
}

export function isTrustedBridgeEvent(event: MessageEvent): boolean {
  if (event.source && event.source !== window) {
    return false
  }
  if (
    event.origin &&
    event.origin !== 'null' &&
    event.origin !== window.location.origin
  ) {
    return false
  }
  return true
}

export function createRequestId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID()
  }
  return `jaf-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

export function sanitizeAnswerQueries(data: unknown): unknown[] {
  if (!Array.isArray(data)) {
    return []
  }
  return data.slice(0, JAF_BRIDGE_MAX_QUERIES).map((item) => {
    if (!item || typeof item !== 'object') {
      return item
    }
    const query = item as { label?: unknown; section?: unknown }
    return {
      ...query,
      label:
        typeof query.label === 'string'
          ? query.label.slice(0, JAF_BRIDGE_MAX_LABEL_LENGTH)
          : query.label,
      section:
        typeof query.section === 'string'
          ? query.section.slice(0, JAF_BRIDGE_MAX_LABEL_LENGTH)
          : query.section,
    }
  })
}
