import { describe, expect, it } from 'vitest'
import {
  isFillShortcutEvent,
  isTypingTarget,
  shortcutActionForStatus,
} from '../keyboardShortcut'

function keyEvent(init: KeyboardEventInit): KeyboardEvent {
  return new KeyboardEvent('keydown', init)
}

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

  it('does not treat typing targets as shortcut hosts', () => {
    const input = document.createElement('input')
    const textarea = document.createElement('textarea')
    const div = document.createElement('div')
    expect(isTypingTarget(input)).toBe(true)
    expect(isTypingTarget(textarea)).toBe(true)
    expect(isTypingTarget(div)).toBe(false)
  })

  it('maps run status to start, pause, or resume', () => {
    expect(shortcutActionForStatus('idle')).toBe('start')
    expect(shortcutActionForStatus('done')).toBe('start')
    expect(shortcutActionForStatus('running')).toBe('pause')
    expect(shortcutActionForStatus('paused')).toBe('resume')
  })
})
