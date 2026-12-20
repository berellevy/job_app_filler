export const HISTORY_TOKEN_DATASET_KEY = 'jafHistoryToken'
export const HISTORY_TOKEN_ATTR = 'data-jaf-history-token'

let historyToken = ''

export function setHistoryToken(token: string): void {
  historyToken = token
}

export function getHistoryToken(): string {
  return historyToken
}

export function readHistoryTokenFromDom(doc: Document = document): string {
  const script = doc.querySelector(`script[${HISTORY_TOKEN_ATTR}]`)
  return script?.getAttribute(HISTORY_TOKEN_ATTR) ?? ''
}

export function tokensMatch(expected: string, actual: unknown): boolean {
  return Boolean(expected) && typeof actual === 'string' && actual === expected
}
