import { Server } from '@src/shared/utils/crossContextCommunication/server'
import { FieldPath, Answer } from '@src/shared/utils/types'
import { EVENT_LISTENER_ID, loadApp } from './app/App'
import { answers1010, migrate1010 } from './utils/storage/Answers1010'
import { convert106To1010, convert1010To106 } from './utils/storage/DataStore'
import { SavedAnswer } from './utils/storage/DataStoreTypes'
import { migrateEducation } from './utils/storage/migrateEducationSectionNames'
import { AI_COMPLETE_MESSAGE } from '@src/shared/ai/messages'
import { MatchInspection } from '@src/shared/answers/types'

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

server.register(
  'inspectAnswerMatches',
  async (
    fieldPath: FieldPath & { company?: string; role?: string }
  ): Promise<MatchInspection> => {
    return answers1010.inspectSearch(fieldPath)
  }
)

server.register('completeAiPrompt', async (payload: {
  prompt: string
  questionContext?: {
    questionLabel?: string
    company?: string
    role?: string
    fieldType?: string
  }
  templateContext?: {
    company: string
    role: string
    jobTitle: string
    url: string
    domain: string
    pageTitle: string
    fieldLabel: string
  }
}) => {
  return chrome.runtime.sendMessage({
    type: AI_COMPLETE_MESSAGE,
    ...payload,
  })
})

server.register('openOptionsPage', async () => {
  await chrome.runtime.sendMessage({ type: 'JAF_OPEN_OPTIONS' })
  return true
})

// inject script
function injectScript(filePath: string) {
  const script = document.createElement('script')
  script.src = chrome.runtime.getURL(filePath)
  script.setAttribute('async', 'true')
  script.type = 'module'
  script.onload = function () {
    script.remove()
  }
  ;(document.head || document.documentElement).appendChild(script)
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'SHOW_WHATS_NEW') {
    document.dispatchEvent(new CustomEvent(EVENT_LISTENER_ID))
  }
})

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.answers1010) {
    answers1010.load()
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
