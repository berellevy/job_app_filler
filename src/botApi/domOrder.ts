export function sortByDomOrder<T extends { elements: HTMLElement[] }>(
  fields: T[]
): T[] {
  return [...fields].sort((left, right) => {
    const a = left.elements[0]
    const b = right.elements[0]
    if (!a || !b) {
      return 0
    }
    const position = a.compareDocumentPosition(b)
    if (position & Node.DOCUMENT_POSITION_FOLLOWING) {
      return -1
    }
    if (position & Node.DOCUMENT_POSITION_PRECEDING) {
      return 1
    }
    return 0
  })
}

export function queryAll<T extends Element>(
  root: ParentNode,
  selector: string
): T[] {
  return Array.from(root.querySelectorAll<T>(selector))
}
