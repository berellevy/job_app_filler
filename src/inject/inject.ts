import { RegisterInputs as workday } from './app/services/formFields/workday'
import { RegisterInputs as greenhouse } from './app/services/formFields/greenhouse'
import { RegisterInputs as greenhouseReact } from './app/services/formFields/greenhouseReact'
import { installTrack5ApplicationHistory } from './app/applicationHistory/install'
import {
  readHistoryTokenFromDom,
  setHistoryToken,
} from '@src/shared/applicationHistory/historyToken'

setHistoryToken(readHistoryTokenFromDom())

type InputSetup = (node: Node) => Promise<void>
const inputRegistrars: [string, InputSetup][] = [
  ['myworkdayjobs.com', workday],
  ['myworkdaysite.com', workday],
  ['job-boards.greenhouse.io', greenhouseReact],
  ['boards.greenhouse.io', greenhouse],
  ['boards.eu.greenhouse.io', greenhouse],
]
const getRegisterInput = (domain: string): InputSetup | undefined => {
  return inputRegistrars.find((site) => {
    return domain.endsWith(site[0])
  })?.[1]
}

const run = async () => {
  installTrack5ApplicationHistory()
  const RegisterInputs = getRegisterInput(window.location.host)
  if (!RegisterInputs) {
    return
  }
  const observer = new MutationObserver(async (_) => {
    RegisterInputs(document)
  })
  observer.observe(document.body, {
    childList: true,
    subtree: true,
  })
  RegisterInputs(document)
}

/**
 * Prevent the injected script from running until the tab is revealed.
 * For example, when you open multiple tabs at once.
 */
if (!document.hidden) {
  run()
} else {
  const f = () => {
    run()
    document.removeEventListener('visibilitychange', f)
  }
  document.addEventListener('visibilitychange', f)
}
