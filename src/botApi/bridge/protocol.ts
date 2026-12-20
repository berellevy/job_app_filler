export const JAF_BRIDGE_SOURCE = 'jaf-bot-api'
export const JAF_BRIDGE_TIMEOUT_MS = 8000

export type JafBridgeDirection = 'main-to-isolated' | 'isolated-to-main'

export type JafBridgeMethod = 'ping' | 'lookupAnswers'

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
