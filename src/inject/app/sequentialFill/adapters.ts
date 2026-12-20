import { getElement } from '@src/shared/utils/getElements'
import { RegisterInputs as registerGreenhouse } from '../services/formFields/greenhouse'
import { RegisterInputs as registerGreenhouseReact } from '../services/formFields/greenhouseReact'
import { RegisterInputs as registerWorkday } from '../services/formFields/workday'
import { collectRegisteredFillableFields } from './fieldRegistry'
import { FieldSource, FillableField } from './types'

export type SiteFormAdapter = FieldSource & {
  id: string
  matches: (host: string) => boolean
  isApplicationPage: () => boolean
}

function hostEndsWith(host: string, suffix: string): boolean {
  return host === suffix || host.endsWith(`.${suffix}`) || host.endsWith(suffix)
}

const workdayAdapter: SiteFormAdapter = {
  id: 'workday',
  matches: (host) =>
    hostEndsWith(host, 'myworkdayjobs.com') || hostEndsWith(host, 'myworkdaysite.com'),
  isApplicationPage: () => !getElement(document, ".//div[@data-automation-id='jobSearch']"),
  discover: async () => {
    await registerWorkday(document)
  },
  collect: collectRegisteredFillableFields,
}

const greenhouseReactAdapter: SiteFormAdapter = {
  id: 'greenhouseReact',
  matches: (host) => hostEndsWith(host, 'job-boards.greenhouse.io'),
  isApplicationPage: () =>
    Boolean(getElement(document, `.//div[@class="application--container"]`)) ||
    collectRegisteredFillableFields().length > 0,
  discover: async () => {
    await registerGreenhouseReact(document)
  },
  collect: collectRegisteredFillableFields,
}

const greenhouseAdapter: SiteFormAdapter = {
  id: 'greenhouse',
  matches: (host) =>
    hostEndsWith(host, 'boards.greenhouse.io') || hostEndsWith(host, 'boards.eu.greenhouse.io'),
  isApplicationPage: () =>
    Boolean(
      getElement(document, './/form') ||
        getElement(document, './/div[@id="application"]') ||
        collectRegisteredFillableFields().length > 0
    ),
  discover: async () => {
    await registerGreenhouse(document)
  },
  collect: collectRegisteredFillableFields,
}

const adapters: SiteFormAdapter[] = [
  workdayAdapter,
  greenhouseReactAdapter,
  greenhouseAdapter,
]

export function registerSiteAdapter(adapter: SiteFormAdapter): void {
  const existingIndex = adapters.findIndex((entry) => entry.id === adapter.id)
  if (existingIndex >= 0) {
    adapters[existingIndex] = adapter
    return
  }
  adapters.push(adapter)
}

export function resolveSiteAdapter(host: string = window.location.host): SiteFormAdapter | null {
  return adapters.find((adapter) => adapter.matches(host)) ?? null
}

export function createAdapterFieldSource(adapter: SiteFormAdapter): FieldSource {
  return {
    discover: () => adapter.discover(),
    collect: (): FillableField[] => adapter.collect(),
  }
}

export function listSiteAdapters(): SiteFormAdapter[] {
  return [...adapters]
}
