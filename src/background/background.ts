import { completeAiPrompt } from '@src/shared/ai/complete'
import { loadAiSettings, loadResumeBio } from '@src/shared/ai/storage'
import {
  AI_COMPLETE_MESSAGE,
  AI_TEST_MESSAGE,
  AiRuntimeMessage,
} from '@src/shared/ai/messages'
import { EMPTY_TEMPLATE_CONTEXT } from '@src/shared/templates/types'

chrome.runtime.onMessage.addListener((message: AiRuntimeMessage | { type: string }, _sender, sendResponse) => {
  if (message?.type === 'JAF_OPEN_OPTIONS') {
    chrome.runtime.openOptionsPage()
    sendResponse({ ok: true })
    return false
  }

  if (message?.type === AI_TEST_MESSAGE) {
    ;(async () => {
      const settings = await loadAiSettings()
      const resumeBio = await loadResumeBio()
      const result = await completeAiPrompt(
        { prompt: 'Reply with the single word: ok' },
        settings,
        { resumeBio, timeoutMs: 20000 }
      )
      sendResponse(result)
    })()
    return true
  }

  if (message?.type === AI_COMPLETE_MESSAGE) {
    const payload = message as Extract<AiRuntimeMessage, { type: typeof AI_COMPLETE_MESSAGE }>
    ;(async () => {
      const settings = await loadAiSettings()
      const resumeBio = await loadResumeBio()
      const result = await completeAiPrompt(
        {
          prompt: payload.prompt,
          questionContext: payload.questionContext,
        },
        settings,
        {
          resumeBio,
          templateContext: payload.templateContext || EMPTY_TEMPLATE_CONTEXT,
        }
      )
      sendResponse(result)
    })()
    return true
  }

  return false
})
