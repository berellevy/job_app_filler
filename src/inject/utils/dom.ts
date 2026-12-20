/**
 * Collect text from an element without walking into nested field widgets
 * or answer controls. Used so Greenhouse labels do not absorb option text
 * or injected JAF UI.
 */
export function getShallowTextContent(
  element: HTMLElement | null | undefined,
  depth: number = 0,
): string {
  if (!element) {
    return '';
  }

  return Array.from(element.childNodes)
    .map((node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        return node.textContent?.trim() ?? '';
      }
      if (depth <= 0) {
        return '';
      }
      if (node.nodeType === Node.ELEMENT_NODE) {
        const child = node as HTMLElement;
        if (
          child.classList.contains('jaf-widget') ||
          child.hasAttribute('data-jaf-host')
        ) {
          return '';
        }
        return getShallowTextContent(child, depth - 1);
      }
      return '';
    })
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getFirstTextNodeContent(
  element: HTMLElement | null | undefined,
): string {
  const firstChild = element?.firstChild;
  if (firstChild?.nodeType === Node.TEXT_NODE) {
    return firstChild.textContent?.trim() ?? '';
  }
  return '';
}

export { isJafUiNode, mutationTouchesOnlyJafUi } from '@src/shared/ui/jafDom';
