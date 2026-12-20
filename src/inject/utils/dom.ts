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

export function isJafUiNode(node: Node | null | undefined): boolean {
  if (!(node instanceof HTMLElement)) {
    return false;
  }
  return (
    node.classList.contains('jaf-widget') ||
    node.hasAttribute('data-jaf-host') ||
    node.id === 'jaf-content-root' ||
    Boolean(node.closest?.('.jaf-widget, [data-jaf-host], #jaf-content-root'))
  );
}

export function mutationTouchesOnlyJafUi(mutations: MutationRecord[]): boolean {
  return mutations.every((mutation) => {
    const nodes = [
      ...Array.from(mutation.addedNodes),
      ...Array.from(mutation.removedNodes),
    ];
    if (nodes.length === 0) {
      return isJafUiNode(mutation.target);
    }
    return nodes.every((node) => isJafUiNode(node));
  });
}
