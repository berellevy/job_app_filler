import { sleep } from '@src/shared/utils/async'
import { MainWorldBridgeClient } from './bridge/mainClient'
import { createJafRuntime } from './runtime'
import { AnswerLookupHit, AnswerLookupQuery, JAF_BOT_API_VERSION } from './types'

const client = new MainWorldBridgeClient()

async function lookupAnswers(
  queries: AnswerLookupQuery[]
): Promise<AnswerLookupHit[]> {
  try {
    return await client.send<AnswerLookupHit[]>('lookupAnswers', queries)
  } catch {
    return queries.map((query) => ({
      id: query.id,
      hasStoredAnswer: false,
    }))
  }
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

export function installMainWorldBotApi(): void {
  if (window.__jaf?.version === JAF_BOT_API_VERSION) {
    return
  }

  const api = createJafRuntime({
    lookupAnswers,
    isReady: () => api.ready,
  })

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
