import createCache, { EmotionCache } from '@emotion/cache'

const CONTAINER_ID = 'jaf-emotion-root'
const FALLBACK_STYLE_ID = 'jaf-fallback-style'

let container: HTMLElement | null = null
let cache: EmotionCache | null = null
let watching = false
const keptStyles: HTMLStyleElement[] = []

const ensureContainer = (): HTMLElement => {
  if (container && container.isConnected) {
    return container
  }
  const existing = document.getElementById(CONTAINER_ID)
  if (existing) {
    container = existing
    return existing
  }
  container = document.createElement('div')
  container.id = CONTAINER_ID
  document.documentElement.appendChild(container)
  return container
}

const ensureFallbackStyle = (parent: HTMLElement) => {
  if (document.getElementById(FALLBACK_STYLE_ID)) {
    return
  }
  const style = document.createElement('style')
  style.id = FALLBACK_STYLE_ID
  style.textContent = `
    .jaf-widget { display: block; max-width: 100%; margin: 4px 0; }
    .jaf-widget svg { width: 20px !important; height: 20px !important; }
    .jaf-widget .MuiAvatar-root { width: 28px !important; height: 28px !important; border-radius: 50% !important; background: #00897b !important; color: #fff !important; }
    .jaf-widget .MuiButton-root { min-width: 32px; padding: 2px 6px; }
  `
  parent.appendChild(style)
}

const rememberStyles = (parent: HTMLElement) => {
  parent.querySelectorAll('style').forEach((style) => {
    if (!keptStyles.includes(style)) {
      keptStyles.push(style)
    }
  })
}

const restoreStyles = () => {
  const parent = ensureContainer()
  if (!parent.isConnected) {
    document.documentElement.appendChild(parent)
  }
  ensureFallbackStyle(parent)
  rememberStyles(parent)
  keptStyles.forEach((style) => {
    if (!style.isConnected) {
      parent.appendChild(style)
    }
  })
}

export const getJafEmotionCache = (): EmotionCache => {
  const parent = ensureContainer()
  ensureFallbackStyle(parent)
  if (!cache) {
    cache = createCache({ key: 'jaf', container: parent })
  }
  if (!watching) {
    watching = true
    const observer = new MutationObserver(() => {
      restoreStyles()
    })
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
    })
    rememberStyles(parent)
  }
  return cache
}
