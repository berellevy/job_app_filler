import { JafAdapterName } from '../types'
import { ashbyAdapter } from './ashby'
import { genericAdapter } from './generic'
import { greenhouseAdapter } from './greenhouse'
import { leverAdapter } from './lever'
import { SiteAdapter } from './types'
import { workdayAdapter } from './workday'

const adapters: SiteAdapter[] = [
  workdayAdapter,
  greenhouseAdapter,
  leverAdapter,
  ashbyAdapter,
  genericAdapter,
]

export function resolveAdapter(
  hostname: string = typeof window !== 'undefined' ? window.location.hostname : '',
  documentRef: Document = document
): SiteAdapter {
  return (
    adapters.find(
      (adapter) => adapter.name !== 'generic' && adapter.matches(hostname, documentRef)
    ) || genericAdapter
  )
}

export function adapterNameForHost(hostname: string): JafAdapterName {
  return resolveAdapter(hostname).name
}

export { adapters }
