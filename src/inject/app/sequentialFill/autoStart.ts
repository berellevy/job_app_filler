import { SequentialFillEngine } from './sequentialFillEngine'
import { isTabActive } from './tabVisibility'

export type AutoStartHandle = {
  cancel: () => void
}

export function deferAutoStartUntilVisible(
  engine: SequentialFillEngine,
  start: () => Promise<void> = () => engine.start()
): AutoStartHandle {
  let cancelled = false

  const onVisibilityChange = () => {
    if (cancelled || !isTabActive()) {
      return
    }
    if (engine.getState().runStatus !== 'idle') {
      cleanup()
      return
    }
    cleanup()
    void start()
  }

  const cleanup = () => {
    cancelled = true
    document.removeEventListener('visibilitychange', onVisibilityChange)
  }

  if (!isTabActive()) {
    document.addEventListener('visibilitychange', onVisibilityChange)
    return { cancel: cleanup }
  }

  void start()
  return { cancel: cleanup }
}
