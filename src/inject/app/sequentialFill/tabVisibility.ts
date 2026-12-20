export const BACKGROUND_TAB_PAUSE_MESSAGE = 'Paused (tab in background)'

export function isTabActive(): boolean {
  return document.visibilityState === 'visible' && document.hidden !== true
}
