import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  attachFillShortcutListener,
  isFillShortcutEvent,
  shortcutActionForStatus,
} from '../keyboardShortcut'
import { SequentialFillEngine } from '../sequentialFillEngine'
import { createMutableSource, FakeField, resetDom } from './helpers'

function keyEvent(init: KeyboardEventInit): KeyboardEvent {
  return new KeyboardEvent('keydown', init)
}

afterEach(() => {
  resetDom()
  vi.restoreAllMocks()
})

describe('fill keyboard shortcut', () => {
  it('matches Alt+Shift+F', () => {
    expect(
      isFillShortcutEvent(
        keyEvent({ key: 'F', code: 'KeyF', altKey: true, shiftKey: true })
      )
    ).toBe(true)
  })

  it('ignores the shortcut without the required modifiers', () => {
    expect(isFillShortcutEvent(keyEvent({ key: 'F', code: 'KeyF' }))).toBe(false)
    expect(
      isFillShortcutEvent(keyEvent({ key: 'F', code: 'KeyF', altKey: true }))
    ).toBe(false)
  })

  it('maps run status to start, pause, or resume', () => {
    expect(shortcutActionForStatus('idle')).toBe('start')
    expect(shortcutActionForStatus('done')).toBe('start')
    expect(shortcutActionForStatus('running')).toBe('pause')
    expect(shortcutActionForStatus('paused')).toBe('resume')
  })

  it('starts a fill from the shortcut even when focus is inside an input', async () => {
    const field = new FakeField({ id: 'name', top: 0 })
    const engine = new SequentialFillEngine(createMutableSource([field]), {
      settleMs: 0,
      lateFieldWaitMs: 0,
      sleep: async () => undefined,
      scrollFieldIntoView: async () => undefined,
      observeMutations: false,
    })
    const detach = attachFillShortcutListener(engine, () => engine.getState().runStatus)
    const input = document.createElement('input')
    document.body.appendChild(input)
    input.focus()

    input.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'F',
        code: 'KeyF',
        altKey: true,
        shiftKey: true,
        bubbles: true,
      })
    )

    await vi.waitFor(() => {
      expect(field.fillCalls).toBe(1)
    })
    detach()
  })
})
