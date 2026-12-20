import {
  AnswerLookupHit,
  AnswerLookupQuery,
  StoredAnswerRecord,
} from '../types'
import { lookupStoredAnswers } from '../answerMatch'
import {
  JAF_BRIDGE_SOURCE,
  JafBridgeRequest,
  isBridgeRequest,
  isTrustedBridgeEvent,
} from './protocol'

export interface IsolatedBridgeHandlers {
  ping: () => Promise<{ ready: boolean }>
  lookupAnswers: (queries: AnswerLookupQuery[]) => Promise<AnswerLookupHit[]>
}

export function startIsolatedBridge(handlers: IsolatedBridgeHandlers): () => void {
  const onMessage = async (event: MessageEvent) => {
    if (!isTrustedBridgeEvent(event)) {
      return
    }
    if (!isBridgeRequest(event.data)) {
      return
    }
    const request = event.data as JafBridgeRequest
    try {
      let data: unknown
      if (request.method === 'ping') {
        data = await handlers.ping()
      } else if (request.method === 'lookupAnswers') {
        const queries = Array.isArray(request.data)
          ? (request.data as AnswerLookupQuery[])
          : []
        data = await handlers.lookupAnswers(queries)
      } else {
        throw new Error(`Unknown JAF bridge method: ${request.method}`)
      }
      window.postMessage(
        {
          source: JAF_BRIDGE_SOURCE,
          direction: 'isolated-to-main',
          requestId: request.requestId,
          ok: true,
          data,
        },
        window.location.origin
      )
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      window.postMessage(
        {
          source: JAF_BRIDGE_SOURCE,
          direction: 'isolated-to-main',
          requestId: request.requestId,
          ok: false,
          error: message,
        },
        window.location.origin
      )
    }
  }

  window.addEventListener('message', onMessage)
  return () => window.removeEventListener('message', onMessage)
}

export function lookupFromRecords(
  queries: AnswerLookupQuery[],
  records: StoredAnswerRecord[]
): AnswerLookupHit[] {
  return lookupStoredAnswers(queries, records)
}
