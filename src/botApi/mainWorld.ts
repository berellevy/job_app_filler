import { sleep } from '@src/shared/utils/async'
import { MainWorldBridgeClient } from './bridge/mainClient'
import { createJafRuntime } from './runtime'
import {
  AnswerLookupHit,
  AnswerLookupQuery,
  JAF_BOT_API_VERSION,
  JafFillKnownOptions,
  JafFillResult,
} from './types'

const client = new MainWorldBridgeClient()

async function matchMetadata(
  queries: AnswerLookupQuery[]
): Promise<AnswerLookupHit[]> {
  const hits = await client.send<AnswerLookupHit[]>('matchMetadata', queries)
  return hits.map((hit) => ({
    id: hit.id,
    hasStoredAnswer: Boolean(hit.hasStoredAnswer),
    matchedScore: hit.matchedScore,
  }))
}

async function waitForBridge(apiReadySetter: (ready: boolean) => void): Promise<void> {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    try {
      const ping = await client.send<{ ready: boolean }>('ping')
      if (ping?.ready) {
        apiReadySetter(true)
        return
      }
    } catch {
      // Isolated content script may still be loading answers.
    }
    await sleep(150)
  }
}

function bridgeFailureResult(
  adapter: JafFillResult['adapter'],
  message: string
): JafFillResult {
  return {
    adapter,
    status: 'error',
    error: message,
    bridgeError: message,
    filledCount: 0,
    unfilledCount: 0,
    errorCount: 1,
    results: [],
    fields: [],
    filled: [],
    unmatched: [],
    failed: [],
  }
}

export function installMainWorldBotApi(): void {
  if (window.__jaf?.version === JAF_BOT_API_VERSION) {
    return
  }

  const api = createJafRuntime({
    lookupAnswers: matchMetadata,
    isReady: () => api.ready,
  })

  api.fillKnown = async (options?: JafFillKnownOptions): Promise<JafFillResult> => {
    try {
      return await client.send<JafFillResult>('fillKnown', options)
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      const status = await api.getStatus().catch(() => null)
      return {
        ...bridgeFailureResult(status?.adapter || 'generic', message),
        unfilledCount: status?.unfilledCount || 0,
        fields: status?.fields || [],
      }
    }
  }

  Object.defineProperty(window, '__jaf', {
    configurable: true,
    enumerable: true,
    writable: false,
    value: api,
  })

  void waitForBridge((ready) => {
    api.ready = ready
  })
}

installMainWorldBotApi()
