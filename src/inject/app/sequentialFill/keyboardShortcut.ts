import { SequentialFillEngine } from './sequentialFillEngine'
import { RunStatus } from './types'

export const FILL_SHORTCUT_LABEL = 'Alt+Shift+F'

const TYPING_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT'])

export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false
  }
  if (target.isContentEditable) {
    return true
  }
  if (TYPING_TAGS.has(target.tagName)) {
    return true
  }
  const editable = target.closest('[contenteditable="true"], input, textarea, select')
  return Boolean(editable)
}

export function isFillShortcutEvent(event: KeyboardEvent): boolean {
  if (event.defaultPrevented || event.repeat) {
    return false
  }
  if (!event.altKey || !event.shiftKey || event.ctrlKey || event.metaKey) {
    return false
  }
  return event.key === 'F' || event.key === 'f' || event.code === 'KeyF'
}

export function shortcutActionForStatus(
  runStatus: RunStatus
): 'start' | 'pause' | 'resume' {
  if (runStatus === 'running') {
    return 'pause'
  }
  if (runStatus === 'paused') {
    return 'resume'
  }
  return 'start'
}

export async function applyFillShortcut(
  engine: SequentialFillEngine,
  runStatus: RunStatus
): Promise<void> {
  const action = shortcutActionForStatus(runStatus)
  if (action === 'pause') {
    engine.pause()
    return
  }
  if (action === 'resume') {
    engine.resume()
    return
  }
  await engine.start()
}

export function attachFillShortcutListener(
  engine: SequentialFillEngine,
  getStatus: () => RunStatus
): () => void {
  const onKeyDown = (event: KeyboardEvent) => {
    if (!isFillShortcutEvent(event) || isTypingTarget(event.target)) {
      return
    }
    event.preventDefault()
    event.stopPropagation()
    void applyFillShortcut(engine, getStatus())
  }

  window.addEventListener('keydown', onKeyDown, true)
  return () => {
    window.removeEventListener('keydown', onKeyDown, true)
  }
}
