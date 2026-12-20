import { contentScriptAPI } from '../services/contentScriptApi'
import { DEFAULT_FILL_SETTINGS, FillSettings } from './types'

const LOCAL_FALLBACK_KEY = 'jafFillSettings'

function normalizeSettings(value: unknown): FillSettings {
  if (!value || typeof value !== 'object') {
    return { ...DEFAULT_FILL_SETTINGS }
  }
  const candidate = value as Partial<FillSettings>
  return {
    autoStartOnPageLoad: candidate.autoStartOnPageLoad === true,
  }
}

function readLocalFallback(): FillSettings {
  try {
    const raw = window.localStorage.getItem(LOCAL_FALLBACK_KEY)
    return raw ? normalizeSettings(JSON.parse(raw)) : { ...DEFAULT_FILL_SETTINGS }
  } catch {
    return { ...DEFAULT_FILL_SETTINGS }
  }
}

function writeLocalFallback(settings: FillSettings): void {
  try {
    window.localStorage.setItem(LOCAL_FALLBACK_KEY, JSON.stringify(settings))
  } catch {
    // Host pages can block storage; chrome.storage remains the source of truth.
  }
}

export async function loadFillSettings(): Promise<FillSettings> {
  try {
    const response = await contentScriptAPI.send<FillSettings>('getFillSettings')
    if (response.ok) {
      const settings = normalizeSettings(response.data)
      writeLocalFallback(settings)
      return settings
    }
  } catch {
    // Fall back to page storage when the content-script bridge is unavailable.
  }
  return readLocalFallback()
}

export async function saveFillSettings(settings: FillSettings): Promise<FillSettings> {
  const normalized = normalizeSettings(settings)
  writeLocalFallback(normalized)
  try {
    const response = await contentScriptAPI.send<FillSettings>('setFillSettings', normalized)
    if (response.ok) {
      return normalizeSettings(response.data)
    }
  } catch {
    // Keep the local fallback if persistence through the extension fails.
  }
  return normalized
}
