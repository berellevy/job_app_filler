import { RegisterInputs as workday } from './app/services/formFields/workday';
import { RegisterInputs as greenhouse } from './app/services/formFields/greenhouse';
import { RegisterInputs as greenhouseReact } from './app/services/formFields/greenhouseReact';
import {
  detectSupportedSite,
  SupportedSite,
} from '@src/shared/utils/siteDetection';
import { mutationTouchesOnlyJafUi } from './utils/dom';
import { writePageStatus } from '@src/shared/ui/status';

type InputSetup = (node: Node) => Promise<void>;

const registrars: Record<SupportedSite, InputSetup> = {
  workday,
  greenhouse,
  greenhouseReact,
};

const getRegisterInput = (): InputSetup | null => {
  const site = detectSupportedSite(window.location.host, document);
  return site ? registrars[site] : null;
};

let observer: MutationObserver | null = null;
let scanTimer: number | null = null;
let started = false;

const scan = async () => {
  const RegisterInputs = getRegisterInput();
  const site = detectSupportedSite(window.location.host, document);
  if (!RegisterInputs) {
    writePageStatus({
      active: false,
      supported: false,
      site: null,
      host: window.location.host,
      message:
        'Job App Filler is idle on this page because no supported Workday or Greenhouse form was found.',
    });
    return;
  }

  try {
    await RegisterInputs(document);
    writePageStatus({
      active: true,
      supported: true,
      site,
      host: window.location.host,
      message: `Job App Filler is active on this ${site} page.`,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error('JAF scan failed', error);
    writePageStatus({
      active: false,
      supported: true,
      site,
      host: window.location.host,
      message: 'Job App Filler hit an error while scanning this page.',
      error: message,
    });
  }
};

const scheduleScan = () => {
  if (scanTimer !== null) {
    window.clearTimeout(scanTimer);
  }
  scanTimer = window.setTimeout(() => {
    scanTimer = null;
    void scan();
  }, 50);
};

const run = async () => {
  if (started) {
    return;
  }
  started = true;

  if (!document.body) {
    await new Promise<void>((resolve) => {
      document.addEventListener('DOMContentLoaded', () => resolve(), {
        once: true,
      });
    });
  }

  observer = new MutationObserver((mutations) => {
    if (mutationTouchesOnlyJafUi(mutations)) {
      return;
    }
    scheduleScan();
  });
  observer.observe(document.body, {
    childList: true,
    subtree: true,
  });
  await scan();
  // Greenhouse boards such as Pallet can finish hydrating after the first
  // idle scan. Retry a few times so late fields still get widgets.
  for (const delay of [250, 1000, 3000, 8000]) {
    window.setTimeout(() => {
      void scan();
    }, delay);
  }
};

const start = () => {
  run().catch((error) => {
    console.error('JAF failed to start', error);
    writePageStatus({
      active: false,
      supported: false,
      site: null,
      host: window.location.host,
      message: 'Job App Filler failed to start on this page.',
      error: error instanceof Error ? error.message : String(error),
    });
  });
};

/**
 * Prevent the injected script from running until the tab is revealed.
 * For example, when you open multiple tabs at once.
 */
if (!document.hidden) {
  start();
} else {
  const onVisible = () => {
    start();
    document.removeEventListener('visibilitychange', onVisible);
  };
  document.addEventListener('visibilitychange', onVisible);
}
