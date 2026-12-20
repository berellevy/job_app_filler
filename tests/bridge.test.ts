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

  it('round-trips ping and lookupAnswers with correlation IDs', async () => {
    stop = startIsolatedBridge({
      ping: async () => ({ ready: true }),
      lookupAnswers: async (queries) =>
        lookupStoredAnswers(queries, [
          { fieldName: 'Email', answer: 'bridge@example.com' },
        ]),
    })

    const client = new MainWorldBridgeClient(1000)
    await expect(client.send('ping')).resolves.toEqual({ ready: true })
    const hits = await client.send<
      Array<{ id: string; hasStoredAnswer: boolean; answer?: unknown }>
    >('lookupAnswers', [
      { id: 'email-1', label: 'Email', fieldType: 'email' },
    ])
    expect(hits[0]?.hasStoredAnswer).toBe(true)
    expect(hits[0]?.answer).toBe('bridge@example.com')
  })

  it('times out when the isolated bridge is not listening', async () => {
    const client = new MainWorldBridgeClient(50)
    await expect(client.send('ping')).rejects.toThrow(/timeout/i)
  })
})
