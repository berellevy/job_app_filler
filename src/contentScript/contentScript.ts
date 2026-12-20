import { Server } from '@src/shared/utils/crossContextCommunication/server'
import { FieldPath, Answer } from '@src/shared/utils/types'
import { EVENT_LISTENER_ID, loadApp } from './app/App'
import { answers1010, migrate1010 } from './utils/storage/Answers1010'
import { convert106To1010, convert1010To106 } from './utils/storage/DataStore'
import { SavedAnswer } from './utils/storage/DataStoreTypes'
import { migrateEducation } from './utils/storage/migrateEducationSectionNames'
import { registerApplicationHistoryServer } from './applicationHistory/registerServer'
import {
  FILL_PAGE_MESSAGE_TYPE,
  JAF_REQUEST_FILL_PAGE_EVENT,
} from '@src/shared/applicationHistory/constants'

// Regiser server and methods accessible to injected script.
const server = new Server(process.env.CONTENT_SCRIPT_URL)
server.register('addAnswer', async (newAnswer: Answer) => {
  const answer1010 = answers1010.add(convert106To1010(newAnswer))
  return convert1010To106(answer1010)
})

server.register('updateAnswer', async (newAnswer: Answer) => {
  const answer1010 = answers1010.update(
    convert106To1010(newAnswer) as SavedAnswer
  )
  return convert1010To106(answer1010)
})

server.register('getAnswer', async (fieldPath: FieldPath) => {
  return answers1010.search(fieldPath).map((record) => convert1010To106(record))
})

server.register('deleteAnswer', async (id: number) => {
  return answers1010.delete(id)
})

const historyToken = crypto.randomUUID()
registerApplicationHistoryServer(server, historyToken)

// inject script
function injectScript(filePath: string) {
  const script = document.createElement('script')
  script.src = chrome.runtime.getURL(filePath)
  script.setAttribute('async', 'true')
  script.type = 'module'
  script.setAttribute('data-jaf-history-token', historyToken)
  script.onload = function () {
    script.remove()
  }
  ;(document.head || document.documentElement).appendChild(script)
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id) {
    return
  }
  if (message.type === 'SHOW_WHATS_NEW') {
    document.dispatchEvent(new CustomEvent(EVENT_LISTENER_ID))
  }
  if (message.type === FILL_PAGE_MESSAGE_TYPE) {
    document.dispatchEvent(
      new CustomEvent(JAF_REQUEST_FILL_PAGE_EVENT, {
        detail: { token: historyToken },
      })
    )
    sendResponse({ ok: true })
  }
})

const run = async () => {
  await answers1010.load()
  await migrate1010()
  await migrateEducation()
  injectScript('inject.js')
  loadApp()
}

run()
