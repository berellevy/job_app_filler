import { sleep as _sleep } from './async';

type GetElemementFromMutationConfig = {
  only?: 'addedNodes' | 'removedNodes';
};

type GetElementContext =
  Node | Node[] | MutationRecord | MutationRecord[] | null | undefined;

/**
 * find an element matching `xpath` starting from `context`.
 * `context` can be any of `Node`, `MutationRecord` of arrays thereof.
 */
export function getElement(
  context: Node | Node[] | null | undefined,
  xpath: string,
): HTMLElement;
export function getElement(
  context: MutationRecord | MutationRecord[] | null | undefined,
  xpath: string,
  config?: GetElemementFromMutationConfig,
): Node;
export function getElement(
  context: GetElementContext,
  xpath: string,
  config: GetElemementFromMutationConfig = {},
): HTMLElement | Node {
  if (!context) {
    return null as unknown as HTMLElement;
  }
  if (context instanceof Node) {
    return getElementFromNode(context, xpath);
  }
  if (context instanceof MutationRecord) {
    return getElementFromMutation(context, xpath, config);
  }
  if (Array.isArray(context)) {
    for (const item of context) {
      const found = getElement(item as Node & MutationRecord, xpath, config);
      if (found) {
        return found;
      }
    }
  }
  return null as unknown as HTMLElement;
}

/**
 * Convenience wrapper around `document.evaluate`.
 * Find the first HTMLElement by a given xpath
 */
const getElementFromNode = (context: Node, xpath: string): HTMLElement => {
  try {
    const node = document.evaluate(
      xpath,
      context,
      null,
      XPathResult.FIRST_ORDERED_NODE_TYPE,
      null,
    ).singleNodeValue;
    return ((node as HTMLElement) ?? null) as HTMLElement;
  } catch (error) {
    console.warn('JAF xpath lookup failed', xpath, error);
    return null as unknown as HTMLElement;
  }
};

const getElementFromMutation = (
  mutation: MutationRecord,
  xpath: string,
  config: GetElemementFromMutationConfig = {},
): Node => {
  const placesToCheck = config.only
    ? [config.only]
    : (['addedNodes', 'removedNodes'] as const);
  for (const place of placesToCheck) {
    for (const el of Array.from(mutation[place])) {
      if (getElementFromNode(el, xpath)) {
        return el;
      }
    }
  }
  return null as unknown as Node;
};

export function getRequiredElement(
  context: Node | null | undefined,
  xpath: string,
): HTMLElement {
  const element = getElement(context, xpath);
  if (!element) {
    throw new Error(`JAF expected element for xpath: ${xpath}`);
  }
  return element;
}

/**
 * Find multiple HTMLElements by a given xpath.
 */
export const getElements = (
  parent: Node | null | undefined,
  xpath: string,
): HTMLElement[] => {
  if (!parent) {
    return [];
  }
  try {
    const iterator = document.evaluate(
      xpath,
      parent,
      null,
      XPathResult.ORDERED_NODE_SNAPSHOT_TYPE,
      null,
    );
    const result: HTMLElement[] = [];
    for (let i = 0; i < iterator.snapshotLength; i++) {
      const item = iterator.snapshotItem(i);
      if (item) {
        result.push(item as HTMLElement);
      }
    }
    return result;
  } catch (error) {
    console.warn('JAF xpath snapshot failed', xpath, error);
    return [];
  }
};

type WaitForElementOptions = {
  /**
   * only return if a new element shows up,
   * but not if a matching element was already there when the function was called
   */
  onlyNew?: boolean;
  timeout?: number;
};

/**
 * if target exists before this function is called, return it.
 * Otherwise, create an observer.
 */
export const waitForElement = (
  parent: Node | null | undefined,
  xpath: string,
  { onlyNew = false, timeout = 3000 }: WaitForElementOptions = {},
): Promise<HTMLElement | null> => {
  return new Promise((resolve) => {
    if (!parent) {
      resolve(null);
      return;
    }
    const target = getElementFromNode(parent, xpath);
    if (!onlyNew && target) {
      resolve(target);
      return;
    }
    const observer = new MutationObserver(() => {
      const found = getElementFromNode(parent, xpath);
      if (found) {
        observer.disconnect();
        clearTimeout(timer);
        resolve(found);
      }
    });
    const timer = setTimeout(() => {
      observer.disconnect();
      resolve(null);
    }, timeout);
    observer.observe(parent, { childList: true, subtree: true });
  });
};

void _sleep;
