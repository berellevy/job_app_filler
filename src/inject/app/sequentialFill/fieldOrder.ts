export type OrderableField = {
  element: HTMLElement
}

const ZERO_RECT: DOMRect = {
  top: 0,
  left: 0,
  bottom: 0,
  right: 0,
  width: 0,
  height: 0,
  x: 0,
  y: 0,
  toJSON: () => ({}),
}

function readRect(element: HTMLElement): DOMRect {
  try {
    return element.getBoundingClientRect()
  } catch {
    return ZERO_RECT
  }
}

function hasUsableRect(rect: DOMRect): boolean {
  return Number.isFinite(rect.top) && Number.isFinite(rect.left)
}

export const ROW_TOLERANCE_PX = 8

/**
 * Sort fields strictly top-to-bottom using visual position, then left-to-right.
 * Fields within ~8px of the same top are treated as one row and ordered left-to-right.
 * Falls back to DOM order when geometry is unavailable or identical.
 */
export function compareFieldOrder(a: OrderableField, b: OrderableField): number {
  const rectA = readRect(a.element)
  const rectB = readRect(b.element)
  const usableA = hasUsableRect(rectA)
  const usableB = hasUsableRect(rectB)

  if (usableA && usableB) {
    if (Math.abs(rectA.top - rectB.top) > ROW_TOLERANCE_PX) {
      return rectA.top - rectB.top
    }
    if (rectA.left !== rectB.left) {
      return rectA.left - rectB.left
    }
  } else if (usableA !== usableB) {
    return usableA ? -1 : 1
  }

  if (a.element === b.element) {
    return 0
  }

  const position = a.element.compareDocumentPosition(b.element)
  if (position & Node.DOCUMENT_POSITION_FOLLOWING) {
    return -1
  }
  if (position & Node.DOCUMENT_POSITION_PRECEDING) {
    return 1
  }
  return 0
}

export function sortFieldsTopToBottom<T extends OrderableField>(fields: T[]): T[] {
  return [...fields].sort(compareFieldOrder)
}
