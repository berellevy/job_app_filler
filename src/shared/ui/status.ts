export const JAF_STATUS_EVENT = 'jaf-status';
export const JAF_STATUS_ATTR = 'data-jaf-status';

export type JafPageStatus = {
  active: boolean;
  supported: boolean;
  site: string | null;
  host: string;
  message: string;
  error?: string;
};

export function writePageStatus(status: JafPageStatus): void {
  const root = document.documentElement;
  root.setAttribute(JAF_STATUS_ATTR, JSON.stringify(status));
  document.dispatchEvent(new CustomEvent(JAF_STATUS_EVENT, { detail: status }));
}

export function readPageStatus(): JafPageStatus | null {
  const raw = document.documentElement.getAttribute(JAF_STATUS_ATTR);
  if (!raw) {
    return null;
  }
  try {
    return JSON.parse(raw) as JafPageStatus;
  } catch {
    return null;
  }
}
