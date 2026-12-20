import { afterEach, describe, expect, it } from 'vitest'
import { MainWorldBridgeClient } from '../src/botApi/bridge/mainClient'
import { startIsolatedBridge } from '../src/botApi/bridge/isolatedServer'
import { lookupStoredAnswers } from '../src/botApi/answerMatch'

describe('MAIN world <-> isolated bridge', () => {
  let stop: (() => void) | undefined

  afterEach(() => {
    stop?.()
    stop = undefined
  })

  it('round-trips ping and metadata over the private bridge', async () => {
    stop = startIsolatedBridge({
      ping: async () => ({ ready: true }),
      matchMetadata: async (queries) =>
        lookupStoredAnswers(queries, [
          { fieldName: 'Email', answer: 'bridge@example.com' },
        ]),
      fillKnown: async () => ({
        adapter: 'generic',
        filledCount: 0,
        unfilledCount: 0,
        errorCount: 0,
        results: [],
        fields: [],
        filled: [],
        unmatched: [],
        failed: [],
      }),
    })

    await new Promise((resolve) => setTimeout(resolve, 20))
    const client = new MainWorldBridgeClient(1000)
    await expect(client.send('ping')).resolves.toEqual({ ready: true })
    const hits = await client.send<
      Array<{ id: string; hasStoredAnswer: boolean; answer?: unknown }>
    >('matchMetadata', [
      { id: 'email-1', label: 'Email', fieldType: 'email' },
    ])
    expect(hits[0]?.hasStoredAnswer).toBe(true)
    expect(hits[0]?.answer).toBeUndefined()
  })

  it('times out when the isolated bridge is not listening', async () => {
    const client = new MainWorldBridgeClient(50)
    await expect(client.send('ping')).rejects.toThrow(/timeout/i)
  })
})
