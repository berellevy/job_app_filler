import { afterEach, describe, expect, it, vi } from 'vitest'
import { SequentialFillEngine } from '../sequentialFillEngine'
import { BACKGROUND_TAB_PAUSE_MESSAGE } from '../tabVisibility'
import { EngineState } from '../types'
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

function createEngine(source: ReturnType<typeof createMutableSource>) {
  return new SequentialFillEngine(source, {
    settleMs: 0,
    lateFieldWaitMs: 0,
    sleep: async () => undefined,
    scrollFieldIntoView: async () => undefined,
    observeMutations: false,
  })
}

function waitForStatus(
  engine: SequentialFillEngine,
  predicate: (state: EngineState) => boolean
): Promise<EngineState> {
  return new Promise((resolve) => {
    let unsubscribe: (() => void) | undefined
    unsubscribe = engine.subscribe((state) => {
      if (predicate(state)) {
        unsubscribe?.()
        resolve(state)
      }
    })
  })
}

describe('SequentialFillEngine', () => {
  it('fills fields sequentially from top to bottom', async () => {
    const order: string[] = []
    let inFlight = 0
    let maxInFlight = 0

    const lower = new FakeField({
      id: 'lower',
      top: 60,
      fillImpl: async (field) => {
        inFlight += 1
        maxInFlight = Math.max(maxInFlight, inFlight)
        order.push(field.id)
        field.value = field.answers[0]
        inFlight -= 1
      },
    })
    const upper = new FakeField({
      id: 'upper',
      top: 10,
      fillImpl: async (field) => {
        inFlight += 1
        maxInFlight = Math.max(maxInFlight, inFlight)
        order.push(field.id)
        field.value = field.answers[0]
        inFlight -= 1
      },
    })

    const engine = createEngine(createMutableSource([lower, upper]))
    await engine.start()

    expect(order).toEqual(['upper', 'lower'])
    expect(maxInFlight).toBe(1)
    expect(engine.getState().runStatus).toBe('done')
    expect(engine.getState().counts.filled).toBe(2)
  })

  it('pauses before the next field and resumes', async () => {
    let releaseFirst: (() => void) | undefined
    const first = new FakeField({
      id: 'first',
      top: 0,
      fillImpl: (field) =>
        new Promise<void>((resolve) => {
          releaseFirst = () => {
            field.value = field.answers[0]
            resolve()
          }
        }),
    })
    const second = new FakeField({ id: 'second', top: 40 })
    const engine = createEngine(createMutableSource([first, second]))

    const started = engine.start()
    await waitForStatus(engine, (state) => state.currentFieldId === 'first')
    await vi.waitFor(() => {
      expect(first.fillCalls).toBe(1)
      expect(releaseFirst).toBeTypeOf('function')
    })
    engine.pause()
    releaseFirst?.()
    await waitForStatus(
      engine,
      (state) => state.runStatus === 'paused' && state.counts.filled === 1
    )

    expect(first.fillCalls).toBe(1)
    expect(second.fillCalls).toBe(0)

    engine.resume()
    await started
    expect(second.fillCalls).toBe(1)
    expect(engine.getState().runStatus).toBe('done')
  })

  it('steps exactly one field from idle and from paused', async () => {
    const first = new FakeField({ id: 'first', top: 0 })
    const second = new FakeField({ id: 'second', top: 30 })
    const third = new FakeField({ id: 'third', top: 60 })
    const engine = createEngine(createMutableSource([first, second, third]))

    await engine.step()
    expect(engine.getState().runStatus).toBe('paused')
    expect(first.fillCalls).toBe(1)
    expect(second.fillCalls).toBe(0)

    await engine.step()
    expect(engine.getState().runStatus).toBe('paused')
    expect(second.fillCalls).toBe(1)
    expect(third.fillCalls).toBe(0)
  })

  it('skips the next queued field and marks it skipped', async () => {
    const first = new FakeField({ id: 'first', top: 0 })
    const second = new FakeField({ id: 'second', top: 30 })
    const engine = createEngine(createMutableSource([first, second]))

    await engine.step()
    engine.skip()
    expect(engine.getState().fields.find((field) => field.id === 'second')?.status).toBe(
      'skipped'
    )
    expect(second.fillCalls).toBe(0)
  })

  it('stops an active run cleanly', async () => {
    let releaseFirst: (() => void) | undefined
    const first = new FakeField({
      id: 'first',
      top: 0,
      fillImpl: (field) =>
        new Promise<void>((resolve) => {
          releaseFirst = () => {
            field.value = field.answers[0]
            resolve()
          }
        }),
    })
    const second = new FakeField({ id: 'second', top: 40 })
    const engine = createEngine(createMutableSource([first, second]))

    const started = engine.start()
    await waitForStatus(engine, (state) => state.currentFieldId === 'first')
    await vi.waitFor(() => {
      expect(first.fillCalls).toBe(1)
      expect(releaseFirst).toBeTypeOf('function')
    })
    engine.stop()
    releaseFirst?.()
    await started

    expect(engine.getState().runStatus).toBe('idle')
    expect(second.fillCalls).toBe(0)
  })

  it('picks up newly revealed dependent fields without refilling processed ones', async () => {
    const parent = new FakeField({ id: 'parent', top: 0 })
    const child = new FakeField({ id: 'child', top: 40 })
    const source = createMutableSource([parent])
    parent.fill = async () => {
      parent.fillCalls += 1
      parent.value = parent.answers[0]
      source.fields = [parent, child]
    }

    const engine = createEngine(source)
    await engine.start()

    expect(parent.fillCalls).toBe(1)
    expect(child.fillCalls).toBe(1)
    expect(engine.getState().counts.filled).toBe(2)
    expect(engine.getState().fields.map((field) => field.id)).toEqual(['parent', 'child'])
  })

  it('auto-fills matched fields directly, including sensitive answers', async () => {
    const password = new FakeField({
      id: 'password',
      label: 'Password',
      answers: ['s3cret'],
    })
    const workAuth = new FakeField({
      id: 'work-auth',
      label: 'Are you authorized to work?',
      top: 30,
      answers: ['Yes'],
    })
    const engine = createEngine(createMutableSource([password, workAuth]))
    await engine.start()

    expect(password.fillCalls).toBe(1)
    expect(workAuth.fillCalls).toBe(1)
    expect(password.value).toBe('s3cret')
    expect(workAuth.value).toBe('Yes')
    expect(engine.getState().fields.every((field) => field.status === 'filled')).toBe(true)
  })

  it('never clicks Next, Continue, or Submit', async () => {
    const next = document.createElement('button')
    next.textContent = 'Next'
    const submit = document.createElement('button')
    submit.textContent = 'Submit'
    const continueButton = document.createElement('button')
    continueButton.textContent = 'Save & Continue'
    document.body.append(next, submit, continueButton)

    const nextClick = vi.fn()
    const submitClick = vi.fn()
    const continueClick = vi.fn()
    next.addEventListener('click', nextClick)
    submit.addEventListener('click', submitClick)
    continueButton.addEventListener('click', continueClick)

    const field = new FakeField({ id: 'name', top: 0 })
    const engine = createEngine(createMutableSource([field]))
    await engine.start()

    expect(field.fillCalls).toBe(1)
    expect(nextClick).not.toHaveBeenCalled()
    expect(submitClick).not.toHaveBeenCalled()
    expect(continueClick).not.toHaveBeenCalled()
  })

  it('restarts immediately after Stop without clobbering the new run', async () => {
    let releaseFirst: (() => void) | undefined
    const first = new FakeField({
      id: 'first',
      top: 0,
      fillImpl: (field) =>
        new Promise<void>((resolve) => {
          releaseFirst = () => {
            field.value = field.answers[0]
            resolve()
          }
        }),
    })
    const second = new FakeField({ id: 'second', top: 40 })
    const engine = createEngine(createMutableSource([first, second]))

    const firstRun = engine.start()
    await waitForStatus(engine, (state) => state.currentFieldId === 'first')
    await vi.waitFor(() => {
      expect(first.fillCalls).toBe(1)
      expect(releaseFirst).toBeTypeOf('function')
    })

    engine.stop()
    expect(engine.getState().runStatus).toBe('idle')
    expect(engine.getState().currentFieldId).toBeNull()

    first.fill = async () => {
      first.fillCalls += 1
      first.value = first.answers[0]
    }
    const secondRun = engine.start()
    releaseFirst?.()
    await firstRun
    await secondRun

    expect(engine.getState().runStatus).toBe('done')
    expect(engine.getState().currentFieldId).toBeNull()
    expect(second.fillCalls).toBe(1)
    expect(engine.getState().counts.filled).toBe(2)
  })

  it('skips the next field while a run is in progress', async () => {
    let releaseFirst: (() => void) | undefined
    const first = new FakeField({
      id: 'first',
      top: 0,
      fillImpl: (field) =>
        new Promise<void>((resolve) => {
          releaseFirst = () => {
            field.value = field.answers[0]
            resolve()
          }
        }),
    })
    const second = new FakeField({ id: 'second', top: 30 })
    const third = new FakeField({ id: 'third', top: 60 })
    const engine = createEngine(createMutableSource([first, second, third]))

    const started = engine.start()
    await waitForStatus(engine, (state) => state.currentFieldId === 'first')
    await vi.waitFor(() => {
      expect(releaseFirst).toBeTypeOf('function')
    })
    engine.skip()
    releaseFirst?.()
    await started

    expect(first.fillCalls).toBe(1)
    expect(second.fillCalls).toBe(0)
    expect(third.fillCalls).toBe(1)
    expect(engine.getState().fields.find((field) => field.id === 'second')?.status).toBe(
      'skipped'
    )
  })

  it('does not refill a redrawn field that received a new uuid', async () => {
    const original = new FakeField({
      id: 'uuid-1',
      label: 'Phone',
      stableKey: 'phone||phone|',
      top: 0,
    })
    const source = createMutableSource([original])
    original.fill = async () => {
      original.fillCalls += 1
      original.value = original.answers[0]
      const redrawn = new FakeField({
        id: 'uuid-2',
        label: 'Phone',
        stableKey: 'phone||phone|',
        top: 0,
      })
      source.fields = [redrawn]
    }

    const engine = createEngine(source)
    await engine.start()

    expect(original.fillCalls).toBe(1)
    expect(source.fields[0].id).toBe('uuid-2')
    expect((source.fields[0] as FakeField).fillCalls).toBe(0)
  })

  it('filters detached DOM fields out of the queue', async () => {
    const live = new FakeField({ id: 'live', top: 0 })
    const detached = new FakeField({ id: 'detached', top: 30 })
    detached.element.remove()
    const engine = createEngine(createMutableSource([live, detached]))
    await engine.start()

    expect(live.fillCalls).toBe(1)
    expect(detached.fillCalls).toBe(0)
    expect(engine.getState().fields.map((field) => field.id)).toEqual(['live'])
  })

  it('picks up and fills a field that appears mid-refresh', async () => {
    const first = new FakeField({ id: 'first', top: 0 })
    const late = new FakeField({ id: 'late', top: 40 })
    const source = createMutableSource([first])
    let releaseDiscover: (() => void) | undefined
    let discoverCalls = 0
    source.discover = async () => {
      discoverCalls += 1
      if (discoverCalls === 1) {
        await new Promise<void>((resolve) => {
          releaseDiscover = resolve
        })
      }
    }

    const engine = new SequentialFillEngine(source, {
      settleMs: 0,
      lateFieldWaitMs: 0,
      discoverDebounceMs: 0,
      sleep: async () => undefined,
      scrollFieldIntoView: async () => undefined,
      observeMutations: true,
    })

    const started = engine.start()
    await vi.waitFor(() => {
      expect(releaseDiscover).toBeTypeOf('function')
    })
    source.fields = [first, late]
    document.body.appendChild(document.createElement('div'))
    releaseDiscover?.()
    await started

    expect(first.fillCalls).toBe(1)
    expect(late.fillCalls).toBe(1)
    expect(engine.getState().counts.filled).toBe(2)
  })

  it('does not reuse or clobber a new run with a scan from a stopped run', async () => {
    const first = new FakeField({ id: 'first', top: 0 })
    const source = createMutableSource([first])
    let releaseDiscover: (() => void) | undefined
    let discoverCalls = 0
    source.discover = async () => {
      discoverCalls += 1
      if (discoverCalls === 1) {
        await new Promise<void>((resolve) => {
          releaseDiscover = resolve
        })
      }
    }

    const engine = createEngine(source)
    const firstRun = engine.start()
    await vi.waitFor(() => {
      expect(releaseDiscover).toBeTypeOf('function')
    })

    engine.stop()
    expect(engine.getState().runStatus).toBe('idle')

    const secondRun = engine.start()
    releaseDiscover?.()
    await firstRun
    await secondRun

    expect(engine.getState().runStatus).toBe('done')
    expect(engine.getState().currentFieldId).toBeNull()
    expect(first.fillCalls).toBe(1)
    expect(engine.getState().fields.map((field) => field.id)).toEqual(['first'])
  })

  it('refuses to start, step, or resume while the tab is hidden', async () => {
    const first = new FakeField({ id: 'first', top: 0 })
    const second = new FakeField({ id: 'second', top: 30 })
    const engine = createEngine(createMutableSource([first, second]))

    setTabHidden(true)
    await engine.start()
    expect(engine.getState().runStatus).toBe('paused')
    expect(engine.getState().statusMessage).toBe(BACKGROUND_TAB_PAUSE_MESSAGE)
    expect(first.fillCalls).toBe(0)
    expect(second.fillCalls).toBe(0)

    engine.resume()
    expect(engine.getState().runStatus).toBe('paused')
    expect(engine.getState().statusMessage).toBe(BACKGROUND_TAB_PAUSE_MESSAGE)
    expect(first.fillCalls).toBe(0)

    engine.stop()
    await engine.step()
    expect(engine.getState().runStatus).toBe('paused')
    expect(engine.getState().statusMessage).toBe(BACKGROUND_TAB_PAUSE_MESSAGE)
    expect(first.fillCalls).toBe(0)
    engine.destroy()
  })

  it('pauses an in-flight run when the tab goes to the background', async () => {
    let releaseFirst: (() => void) | undefined
    const first = new FakeField({
      id: 'first',
      top: 0,
      fillImpl: (field) =>
        new Promise<void>((resolve) => {
          releaseFirst = () => {
            field.value = field.answers[0]
            resolve()
          }
        }),
    })
    const second = new FakeField({ id: 'second', top: 40 })
    const engine = createEngine(createMutableSource([first, second]))

    const started = engine.start()
    await waitForStatus(engine, (state) => state.currentFieldId === 'first')
    await vi.waitFor(() => {
      expect(releaseFirst).toBeTypeOf('function')
    })

    setTabHidden(true)
    document.dispatchEvent(new Event('visibilitychange'))
    expect(engine.getState().runStatus).toBe('paused')
    expect(engine.getState().statusMessage).toBe(BACKGROUND_TAB_PAUSE_MESSAGE)

    releaseFirst?.()
    await waitForStatus(
      engine,
      (state) => state.runStatus === 'paused' && state.counts.filled === 1
    )
    expect(second.fillCalls).toBe(0)

    setTabHidden(false)
    document.dispatchEvent(new Event('visibilitychange'))
    expect(engine.getState().runStatus).toBe('paused')
    expect(second.fillCalls).toBe(0)

    engine.resume()
    await started
    expect(second.fillCalls).toBe(1)
    engine.destroy()
  })

  it('records unmatched and error outcomes without flagging review', async () => {
    const unmatched = new FakeField({ id: 'unmatched', answers: [], top: 0 })
    const broken = new FakeField({
      id: 'broken',
      top: 30,
      fillImpl: async () => {
        throw new Error('widget failed')
      },
    })
    const engine = createEngine(createMutableSource([unmatched, broken]))
    await engine.start()

    const state = engine.getState()
    expect(state.fields.find((field) => field.id === 'unmatched')?.status).toBe('unmatched')
    expect(state.fields.find((field) => field.id === 'broken')?.status).toBe('error')
    expect(state.fields.some((field) => (field.status as string) === 'review')).toBe(false)
  })
})
