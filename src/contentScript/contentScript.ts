import { Server } from '@src/shared/utils/crossContextCommunication/server';
import { FieldPath, Answer } from '@src/shared/utils/types';
import { EVENT_LISTENER_ID, loadApp } from './app/App';
import { answers1010, migrate1010 } from './utils/storage/Answers1010';
import { convert106To1010, convert1010To106 } from './utils/storage/DataStore';
import { SavedAnswer } from './utils/storage/DataStoreTypes';
import { migrateEducation } from './utils/storage/migrateEducationSectionNames';
import { detectSupportedSite } from '@src/shared/utils/siteDetection';
import { readPageStatus, writePageStatus } from '@src/shared/ui/status';

const server = new Server(process.env.CONTENT_SCRIPT_URL);
server.register('addAnswer', async (newAnswer: Answer) => {
  const answer1010 = answers1010.add(convert106To1010(newAnswer));
  return convert1010To106(answer1010);
});

server.register('updateAnswer', async (newAnswer: Answer) => {
  const answer1010 = answers1010.update(
    convert106To1010(newAnswer) as SavedAnswer,
  );
  return convert1010To106(answer1010);
});

server.register('getAnswer', async (fieldPath: FieldPath) => {
  return answers1010
    .search(fieldPath)
    .map((record) => convert1010To106(record));
});

server.register('deleteAnswer', async (id: number) => {
  return answers1010.delete(id);
});

function injectScript(filePath: string) {
  const script = document.createElement('script');
  script.src = chrome.runtime.getURL(filePath);
  script.async = true;
  script.onload = function () {
    script.remove();
  };
  script.onerror = function () {
    writePageStatus({
      active: false,
      supported: Boolean(detectSupportedSite()),
      site: detectSupportedSite(),
      host: window.location.host,
      message:
        'Job App Filler could not inject its page script. The site may be blocking extension scripts.',
      error: 'inject.js failed to load',
    });
  };
  (document.head || document.documentElement).appendChild(script);
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'SHOW_WHATS_NEW') {
    document.dispatchEvent(new CustomEvent(EVENT_LISTENER_ID));
    sendResponse({ ok: true });
    return false;
  }
  if (message?.type === 'GET_JAF_STATUS') {
    const status = readPageStatus();
    const site = detectSupportedSite();
    sendResponse(
      status ?? {
        active: false,
        supported: Boolean(site),
        site,
        host: window.location.host,
        message: site
          ? 'Job App Filler is loading on this page.'
          : 'Job App Filler is idle because this page has no supported Workday or Greenhouse form.',
      },
    );
    return false;
  }
  return false;
});

const run = async () => {
  try {
    await answers1010.load();
    await migrate1010();
    await migrateEducation();
    injectScript('inject.js');
    loadApp();
    const site = detectSupportedSite();
    writePageStatus({
      active: false,
      supported: Boolean(site),
      site,
      host: window.location.host,
      message: site
        ? 'Job App Filler is starting on this page.'
        : 'Job App Filler is idle because this page has no supported Workday or Greenhouse form.',
    });
  } catch (error) {
    console.error('JAF content script failed', error);
    writePageStatus({
      active: false,
      supported: false,
      site: null,
      host: window.location.host,
      message: 'Job App Filler failed to start on this page.',
      error: error instanceof Error ? error.message : String(error),
    });
  }
};

void run();
