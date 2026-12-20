import { afterEach, describe, expect, it, vi } from 'vitest'
import { SequentialFillEngine } from '../sequentialFillEngine'
import { EngineState } from '../types'
import { createMutableSource, FakeField, resetDom } from './helpers'

afterEach(() => {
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
