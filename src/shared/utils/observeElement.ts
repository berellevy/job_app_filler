/**
 * Observe a node only when it exists. Prevents `observe(null)` crashes
 * on late-loading or partially rendered fields.
 */
export function observeIfPresent(
  target: Node | null | undefined,
  observer: MutationObserver,
  options: MutationObserverInit,
): boolean {
  if (!target) {
    return false;
  }
  observer.observe(target, options);
  return true;
}
