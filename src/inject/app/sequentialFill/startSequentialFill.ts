import { sleep } from '@src/shared/utils/async'
import { createAdapterFieldSource, resolveSiteAdapter } from './adapters'
import { FieldStatusBadges } from './badges'
import { collectRegisteredFillableFields } from './fieldRegistry'
import { loadFillSettings, saveFillSettings } from './fillSettings'
import { FillHud } from './hud'
import { attachFillShortcutListener } from './keyboardShortcut'
import { SequentialFillEngine } from './sequentialFillEngine'
import { DEFAULT_FILL_SETTINGS, FillSettings } from './types'

let started = false
let engine: SequentialFillEngine | null = null
let hud: FillHud | null = null
let badges: FieldStatusBadges | null = null
let detachShortcut: (() => void) | null = null
let settings: FillSettings = { ...DEFAULT_FILL_SETTINGS }

function syncBadgeElements(): void {
  badges?.setFieldElements(
    collectRegisteredFillableFields().map((field) => ({
      id: field.id,
      element: field.element,
    }))
  )
}

export async function startSequentialFill(): Promise<void> {
  if (started) {
    return
  }

  const adapter = resolveSiteAdapter()
  if (!adapter) {
    return
  }

  started = true
  await sleep(250)
  await adapter.discover()

  if (!adapter.isApplicationPage() && adapter.collect().length === 0) {
    started = false
    return
  }

  settings = await loadFillSettings()
  engine = new SequentialFillEngine(createAdapterFieldSource(adapter))
  badges = new FieldStatusBadges()
  hud = new FillHud({
    engine,
    getSettings: () => settings,
    onToggleAutoStart: async (enabled) => {
      settings = await saveFillSettings({ autoStartOnPageLoad: enabled })
    },
    onStopCleanup: () => {
      badges?.clear()
    },
  })

  engine.subscribe((state) => {
    if (state.runStatus === 'idle') {
      badges?.clear()
      return
    }
    syncBadgeElements()
    badges?.render(state)
  })

  hud.mount()
  detachShortcut = attachFillShortcutListener(engine, () => engine?.getState().runStatus ?? 'idle')

  window.addEventListener('pagehide', stopSequentialFill)

  if (settings.autoStartOnPageLoad) {
    await sleep(400)
    await engine.start()
  }
}

export function stopSequentialFill(): void {
  engine?.stop()
  badges?.clear()
  hud?.unmount()
  detachShortcut?.()
  engine?.destroy()
  engine = null
  hud = null
  badges = null
  detachShortcut = null
  started = false
  window.removeEventListener('pagehide', stopSequentialFill)
}

export function getSequentialFillEngine(): SequentialFillEngine | null {
  return engine
}
