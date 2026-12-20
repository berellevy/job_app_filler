import { afterEach, describe, expect, it, vi } from 'vitest'
import { deferAutoStartUntilVisible } from '../autoStart'
import { SequentialFillEngine } from '../sequentialFillEngine'
import { createMutableSource, FakeField, resetDom } from './helpers'

function setTabHidden(hidden: boolean): void {
  Object.defineProperty(document, 'hidden', {
    configurable: true,
    get: () => hidden,
  })
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    get: () => (hidden ? 'hidden' : 'visible'),
  })
}

afterEach(() => {
  setTabHidden(false)
  resetDom()
  vi.restoreAllMocks()
})

describe('auto-start visibility gate', () => {
  it('does not auto-start in a hidden tab and starts once the tab becomes visible if still idle', async () => {
    const field = new FakeField({ id: 'name', top: 0 })
    const engine = new SequentialFillEngine(createMutableSource([field]), {
      settleMs: 0,
      lateFieldWaitMs: 0,
      sleep: async () => undefined,
      scrollFieldIntoView: async () => undefined,
      observeMutations: false,
    })

    setTabHidden(true)
    const handle = deferAutoStartUntilVisible(engine)
    await Promise.resolve()
    expect(field.fillCalls).toBe(0)
    expect(engine.getState().runStatus).toBe('idle')

    setTabHidden(false)
    document.dispatchEvent(new Event('visibilitychange'))
    await vi.waitFor(() => {
      expect(field.fillCalls).toBe(1)
    })
    expect(engine.getState().runStatus).toBe('done')

    handle.cancel()
    engine.destroy()
  })

  it('does not auto-start after the tab becomes visible if the run is no longer idle', async () => {
    const field = new FakeField({ id: 'name', top: 0 })
    const engine = new SequentialFillEngine(createMutableSource([field]), {
      settleMs: 0,
      lateFieldWaitMs: 0,
      sleep: async () => undefined,
      scrollFieldIntoView: async () => undefined,
      observeMutations: false,
    })

    setTabHidden(true)
    const handle = deferAutoStartUntilVisible(engine)
    await engine.start()
    expect(engine.getState().runStatus).toBe('paused')
    expect(field.fillCalls).toBe(0)

    setTabHidden(false)
    document.dispatchEvent(new Event('visibilitychange'))
    await Promise.resolve()
    expect(field.fillCalls).toBe(0)
    expect(engine.getState().runStatus).toBe('paused')

    handle.cancel()
    engine.destroy()
  })
})
