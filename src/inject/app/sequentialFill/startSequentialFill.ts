import { sleep } from '@src/shared/utils/async'
import { createAdapterFieldSource, resolveSiteAdapter, SiteFormAdapter } from './adapters'
import { FieldStatusBadges } from './badges'
import { collectRegisteredFillableFields } from './fieldRegistry'
import { loadFillSettings, saveFillSettings } from './fillSettings'
import { FillHud } from './hud'
import { attachFillShortcutListener } from './keyboardShortcut'
import { AutoStartHandle, deferAutoStartUntilVisible } from './autoStart'
import { SequentialFillEngine } from './sequentialFillEngine'
import { isTabActive } from './tabVisibility'
import { DEFAULT_FILL_SETTINGS, FillSettings } from './types'

let started = false
let initializing = false
let engine: SequentialFillEngine | null = null
let hud: FillHud | null = null
let badges: FieldStatusBadges | null = null
let detachShortcut: (() => void) | null = null
let settings: FillSettings = { ...DEFAULT_FILL_SETTINGS }
let appearanceObserver: MutationObserver | null = null
let lastHref = ''
let restoreHistory: (() => void) | null = null
let pageShowBound = false
let autoStartHandle: AutoStartHandle | null = null

function syncBadgeElements(): void {
  badges?.setFieldElements(
    collectRegisteredFillableFields().map((field) => ({
      id: field.id,
      element: field.element,
      labelElement: field.labelElement ?? null,
    }))
  )
}

function hasApplicationForm(adapter: SiteFormAdapter): boolean {
  return adapter.isApplicationPage() || adapter.collect().length > 0
}

function resetRunUi(): void {
  engine?.stop()
  badges?.clear()
}

async function initializeRuntime(adapter: SiteFormAdapter): Promise<void> {
  if (engine || initializing) {
    return
  }
  initializing = true
  try {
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
      if (state.runStatus !== 'idle') {
        autoStartHandle?.cancel()
        autoStartHandle = null
      }
      if (state.runStatus === 'idle') {
        badges?.clear()
        return
      }
      syncBadgeElements()
      badges?.render(state)
    })

    hud.mount()
    detachShortcut = attachFillShortcutListener(engine, () => engine?.getState().runStatus ?? 'idle')

    if (settings.autoStartOnPageLoad) {
      await scheduleAutoStart()
    }
  } finally {
    initializing = false
  }
}

function watchForApplicationForm(adapter: SiteFormAdapter): void {
  if (appearanceObserver || !document.body) {
    return
  }
  appearanceObserver = new MutationObserver(() => {
    void (async () => {
      await adapter.discover()
      if (hasApplicationForm(adapter)) {
        appearanceObserver?.disconnect()
        appearanceObserver = null
        if (engine) {
          hud?.mount()
          return
        }
        await initializeRuntime(adapter)
      }
    })()
  })
  appearanceObserver.observe(document.body, {
    childList: true,
    subtree: true,
  })
}

function currentHref(): string {
  return `${window.location.pathname}${window.location.search}${window.location.hash}`
}

async function handleRouteChange(adapter: SiteFormAdapter): Promise<void> {
  const href = currentHref()
  if (href === lastHref) {
    return
  }
  lastHref = href
  resetRunUi()
  await sleep(150)
  await adapter.discover()
  if (!hasApplicationForm(adapter)) {
    hud?.unmount()
    watchForApplicationForm(adapter)
    return
  }
  if (!engine) {
    await initializeRuntime(adapter)
    return
  }
  hud?.mount()
}

function installRouteWatchers(adapter: SiteFormAdapter): void {
  lastHref = currentHref()
  const onPopState = () => {
    void handleRouteChange(adapter)
  }
  window.addEventListener('popstate', onPopState)

  const originalPushState = history.pushState.bind(history)
  const originalReplaceState = history.replaceState.bind(history)
  history.pushState = ((...args: Parameters<History['pushState']>) => {
    const result = originalPushState(...args)
    void handleRouteChange(adapter)
    return result
  }) as History['pushState']
  history.replaceState = ((...args: Parameters<History['replaceState']>) => {
    const result = originalReplaceState(...args)
    void handleRouteChange(adapter)
    return result
  }) as History['replaceState']

  restoreHistory = () => {
    window.removeEventListener('popstate', onPopState)
    history.pushState = originalPushState
    history.replaceState = originalReplaceState
  }
}

async function scheduleAutoStart(): Promise<void> {
  if (!engine) {
    return
  }
  if (!isTabActive()) {
    autoStartHandle?.cancel()
    autoStartHandle = deferAutoStartUntilVisible(engine)
    return
  }

  await sleep(400)
  if (!engine || engine.getState().runStatus !== 'idle' || !isTabActive()) {
    if (engine && engine.getState().runStatus === 'idle' && !isTabActive()) {
      autoStartHandle?.cancel()
      autoStartHandle = deferAutoStartUntilVisible(engine)
    }
    return
  }
  await engine.start()
}

function onPageShow(event: PageTransitionEvent): void {
  if (!event.persisted) {
    return
  }
  stopSequentialFill()
  void startSequentialFill()
}

function ensurePageShowListener(): void {
  if (pageShowBound) {
    return
  }
  window.addEventListener('pageshow', onPageShow)
  pageShowBound = true
}

export async function startSequentialFill(): Promise<void> {
  ensurePageShowListener()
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
  installRouteWatchers(adapter)
  window.addEventListener('pagehide', stopSequentialFill)

  if (!hasApplicationForm(adapter)) {
    watchForApplicationForm(adapter)
    return
  }

  await initializeRuntime(adapter)
}

export function stopSequentialFill(): void {
  appearanceObserver?.disconnect()
  appearanceObserver = null
  restoreHistory?.()
  restoreHistory = null
  autoStartHandle?.cancel()
  autoStartHandle = null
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
  initializing = false
  window.removeEventListener('pagehide', stopSequentialFill)
}

export function getSequentialFillEngine(): SequentialFillEngine | null {
  return engine
}
