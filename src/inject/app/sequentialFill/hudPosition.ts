export type HudPosition = {
  left: number
  top: number
}

const HUD_POSITION_KEY = 'jafHudPosition'
const VIEWPORT_MARGIN = 8

export function clampHudPosition(
  position: HudPosition,
  size: { width: number; height: number },
  viewport: { width: number; height: number } = {
    width: window.innerWidth,
    height: window.innerHeight,
  }
): HudPosition {
  const maxLeft = Math.max(VIEWPORT_MARGIN, viewport.width - size.width - VIEWPORT_MARGIN)
  const maxTop = Math.max(VIEWPORT_MARGIN, viewport.height - size.height - VIEWPORT_MARGIN)
  return {
    left: Math.min(Math.max(VIEWPORT_MARGIN, position.left), maxLeft),
    top: Math.min(Math.max(VIEWPORT_MARGIN, position.top), maxTop),
  }
}

export function loadHudPosition(): HudPosition | null {
  try {
    const raw = window.localStorage.getItem(HUD_POSITION_KEY)
    if (!raw) {
      return null
    }
    const parsed = JSON.parse(raw) as Partial<HudPosition>
    if (typeof parsed.left !== 'number' || typeof parsed.top !== 'number') {
      return null
    }
    return { left: parsed.left, top: parsed.top }
  } catch {
    return null
  }
}

export function saveHudPosition(position: HudPosition): void {
  try {
    window.localStorage.setItem(HUD_POSITION_KEY, JSON.stringify(position))
  } catch {
    // Host pages can block storage; the HUD still works with in-memory position.
  }
}

export function defaultHudPosition(size: { width: number; height: number }): HudPosition {
  return clampHudPosition(
    {
      left: window.innerWidth - size.width - 16,
      top: window.innerHeight - size.height - 16,
    },
    size
  )
}
