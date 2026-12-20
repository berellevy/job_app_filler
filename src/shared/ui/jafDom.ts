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
