import {
  JAF_BRIDGE_SOURCE,
  JAF_BRIDGE_TIMEOUT_MS,
  JafBridgeMethod,
  JafBridgeResponse,
  createRequestId,
  isBridgeResponse,
  isTrustedBridgeEvent,
} from './protocol'

export class MainWorldBridgeClient {
  private readonly timeoutMs: number

  constructor(timeoutMs: number = JAF_BRIDGE_TIMEOUT_MS) {
    this.timeoutMs = timeoutMs
  }

  send<T>(method: JafBridgeMethod, data?: unknown): Promise<T> {
    const requestId = createRequestId()
    return new Promise<T>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        window.removeEventListener('message', onMessage)
        reject(new Error(`JAF bridge timeout after ${this.timeoutMs}ms for ${method}`))
      }, this.timeoutMs)

      const onMessage = (event: MessageEvent) => {
        if (!isTrustedBridgeEvent(event)) {
          return
        }
        if (!isBridgeResponse(event.data) || event.data.requestId !== requestId) {
          return
        }
        window.clearTimeout(timer)
        window.removeEventListener('message', onMessage)
        const response = event.data as JafBridgeResponse
        if (!response.ok) {
          reject(new Error(response.error || `JAF bridge method ${method} failed`))
          return
        }
        resolve(response.data as T)
      }

      window.addEventListener('message', onMessage)
      window.postMessage(
        {
          source: JAF_BRIDGE_SOURCE,
          direction: 'main-to-isolated',
          requestId,
          method,
          data,
        },
        window.location.origin
      )
    })
  }
}
