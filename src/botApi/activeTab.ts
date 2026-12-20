export const HIDDEN_TAB_FILL_ERROR =
  'Tab is not active; fill only runs on the visible tab'

export function isActiveTab(
  documentRef: Document = document
): boolean {
  return documentRef.visibilityState === 'visible' && !documentRef.hidden
}
