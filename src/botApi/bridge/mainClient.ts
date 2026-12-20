import {
  JAF_BRIDGE_SOURCE,
  JAF_BRIDGE_TIMEOUT_MS,
  JafBridgeMethod,
  JafBridgeResponse,
  createRequestId,
  isBridgeResponse,
} from './protocol'
import { takePrivateBridgePort } from './privatePort'

export class MainWorldBridgeClient {
  private readonly timeoutMs: number
  private port: MessagePort | null = null
  private connecting: Promise<MessagePort> | null = null

  constructor(timeoutMs: number = JAF_BRIDGE_TIMEOUT_MS) {
    this.timeoutMs = timeoutMs
  }

  private connect(): Promise<MessagePort> {
    if (this.port) {
      return Promise.resolve(this.port)
    }
    if (this.connecting) {
      return this.connecting
    }
    this.connecting = new Promise<MessagePort>((resolve, reject) => {
      let poll = 0
      const timer = window.setTimeout(() => {
        window.clearInterval(poll)
        window.removeEventListener('message', onMessage)
        this.connecting = null
        reject(new Error(`JAF bridge timeout after ${this.timeoutMs}ms for connect`))
      }, this.timeoutMs)

      const finish = (port: MessagePort) => {
        window.clearTimeout(timer)
        window.clearInterval(poll)
        window.removeEventListener('message', onMessage)
        this.port = port
        this.connecting = null
        resolve(port)
      }

      const onMessage = (event: MessageEvent) => {
        if (event.source && event.source !== window) {
          return
        }
        if (
          event.data?.source !== JAF_BRIDGE_SOURCE ||
          event.data?.type !== 'bridge-port' ||
          event.ports.length === 0
        ) {
          return
        }
        finish(event.ports[0])
      }

      poll = window.setInterval(() => {
        const privatePort = takePrivateBridgePort()
        if (privatePort) {
          finish(privatePort)
        }
      }, 10)

      window.addEventListener('message', onMessage)
      window.postMessage(
        {
          source: JAF_BRIDGE_SOURCE,
          direction: 'main-to-isolated',
          type: 'connect',
        },
        window.location.origin
      )
    })
    return this.connecting
  }

  async send<T>(method: JafBridgeMethod, data?: unknown): Promise<T> {
    const port = await this.connect()
    const requestId = createRequestId()
    return new Promise<T>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        port.removeEventListener('message', onMessage)
        reject(new Error(`JAF bridge timeout after ${this.timeoutMs}ms for ${method}`))
      }, this.timeoutMs)

      const onMessage = (event: MessageEvent) => {
        if (!isBridgeResponse(event.data) || event.data.requestId !== requestId) {
          return
        }
        window.clearTimeout(timer)
        port.removeEventListener('message', onMessage)
        const response = event.data as JafBridgeResponse
        if (!response.ok) {
          reject(new Error(response.error || `JAF bridge method ${method} failed`))
          return
        }
        resolve(response.data as T)
      }

      port.addEventListener('message', onMessage)
      port.start()
      port.postMessage({
        source: JAF_BRIDGE_SOURCE,
        direction: 'main-to-isolated',
        requestId,
        method,
        data,
      })
    })
  }
}
