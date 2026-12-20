import {
  AnswerLookupHit,
  AnswerLookupQuery,
  JafFillKnownOptions,
  JafFillResult,
  StoredAnswerRecord,
} from '../types'
import { lookupStoredAnswers } from '../answerMatch'
import {
  JAF_BRIDGE_SOURCE,
  JafBridgeRequest,
  isBridgeHandshake,
  isBridgeRequest,
  isTrustedBridgeEvent,
  sanitizeAnswerQueries,
} from './protocol'
import { offerPrivateBridgePort } from './privatePort'

export interface IsolatedBridgeHandlers {
  ping: () => Promise<{ ready: boolean }>
  matchMetadata: (queries: AnswerLookupQuery[]) => Promise<AnswerLookupHit[]>
  fillKnown: (options?: JafFillKnownOptions) => Promise<JafFillResult>
}

function metadataOnly(hits: AnswerLookupHit[]): AnswerLookupHit[] {
  return hits.map((hit) => ({
    id: hit.id,
    hasStoredAnswer: hit.hasStoredAnswer,
    matchedScore: hit.matchedScore,
  }))
}

async function dispatch(
  handlers: IsolatedBridgeHandlers,
  request: JafBridgeRequest
): Promise<unknown> {
  if (request.method === 'ping') {
    return handlers.ping()
  }
  if (request.method === 'matchMetadata') {
    const queries = sanitizeAnswerQueries(request.data) as AnswerLookupQuery[]
    return metadataOnly(await handlers.matchMetadata(queries))
  }
  if (request.method === 'fillKnown') {
    const options =
      request.data && typeof request.data === 'object'
        ? (request.data as JafFillKnownOptions)
        : undefined
    return handlers.fillKnown(options)
  }
  throw new Error(`Unknown JAF bridge method: ${request.method}`)
}

function respond(
  target: MessagePort | Window,
  requestId: string,
  ok: boolean,
  data?: unknown,
  error?: string
): void {
  const payload = {
    source: JAF_BRIDGE_SOURCE,
    direction: 'isolated-to-main' as const,
    requestId,
    ok,
    data,
    error,
  }
  if (target === window) {
    window.postMessage(payload, window.location.origin)
    return
  }
  ;(target as MessagePort).postMessage(payload)
}

export function startIsolatedBridge(handlers: IsolatedBridgeHandlers): () => void {
  let ready = false
  let activePort: MessagePort | null = null

  const handleBridgeRequest = async (
    request: JafBridgeRequest,
    replyTarget: MessagePort
  ) => {
    if (!ready) {
      respond(replyTarget, request.requestId, false, undefined, 'bridge not initialized')
      return
    }
    try {
      const data = await dispatch(handlers, request)
      respond(replyTarget, request.requestId, true, data)
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      respond(replyTarget, request.requestId, false, undefined, message)
    }
  }

  const onWindowMessage = (event: MessageEvent) => {
    if (!isTrustedBridgeEvent(event)) {
      return
    }
    // Page scripts can forge window.postMessage. Never answer those requests,
    // and never return stored answers over the window message bus.
    if (isBridgeRequest(event.data) || event.data?.method === 'lookupAnswers') {
      return
    }
    if (!isBridgeHandshake(event.data) || !ready) {
      return
    }
    activePort?.close()
    const Channel = globalThis.MessageChannel
    const channel = new Channel()
    activePort = channel.port1
    activePort.onmessage = (portEvent: MessageEvent) => {
      if (isBridgeRequest(portEvent.data)) {
        void handleBridgeRequest(portEvent.data, channel.port1)
      }
    }
    offerPrivateBridgePort(channel.port2)
    try {
      window.postMessage(
        {
          source: JAF_BRIDGE_SOURCE,
          direction: 'isolated-to-main',
          type: 'bridge-port',
        },
        window.location.origin,
        [channel.port2]
      )
    } catch {
      // Some test environments cannot transfer ports through window.postMessage.
    }
  }

  window.addEventListener('message', onWindowMessage)
  void handlers.ping().then((result) => {
    ready = Boolean(result.ready)
  })
  const readyTimer = window.setInterval(() => {
    void handlers.ping().then((result) => {
      ready = Boolean(result.ready)
      if (ready) {
        window.clearInterval(readyTimer)
      }
    })
  }, 200)

  return () => {
    window.clearInterval(readyTimer)
    window.removeEventListener('message', onWindowMessage)
    activePort?.close()
  }
}

export function lookupFromRecords(
  queries: AnswerLookupQuery[],
  records: StoredAnswerRecord[]
): AnswerLookupHit[] {
  return lookupStoredAnswers(queries, records)
}

export function metadataFromRecords(
  queries: AnswerLookupQuery[],
  records: StoredAnswerRecord[]
): AnswerLookupHit[] {
  return metadataOnly(lookupStoredAnswers(queries, records))
}
