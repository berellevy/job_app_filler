import { startPageScanner } from './pageScanner';
import { writePageStatus } from '@src/shared/ui/status';

let started = false;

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

  startPageScanner();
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
