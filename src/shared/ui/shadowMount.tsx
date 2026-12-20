import createCache, { EmotionCache } from '@emotion/cache';
import { CacheProvider } from '@emotion/react';
import { StyledEngineProvider, ThemeProvider } from '@mui/material/styles';
import React, { ReactNode } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { createJafTheme } from '@src/shared/utils/react';

export const JAF_WIDGET_CLASS = 'jaf-widget';
export const JAF_HOST_ATTR = 'data-jaf-host';
export const JAF_CONTENT_ROOT_ID = 'jaf-content-root';

const HOST_STYLE = [
  'all: initial',
  'display: inline-flex',
  'align-items: center',
  'justify-content: flex-start',
  'box-sizing: border-box',
  'margin: 0',
  'padding: 0',
  'border: 0',
  'background: transparent',
  'vertical-align: middle',
  'line-height: 1',
  'max-width: 100%',
  'position: relative',
  'z-index: 1',
  'pointer-events: auto',
].join(';');

const SHADOW_BASE_CSS = `
  :host {
    all: initial;
    display: inline-flex;
    align-items: center;
    box-sizing: border-box;
    font-family: Roboto, Helvetica, Arial, sans-serif;
    font-size: 14px;
    line-height: 1.4;
    color: #004d40;
  }
  *, *::before, *::after {
    box-sizing: border-box;
  }
  .jaf-shadow-root,
  .jaf-portal-root {
    font-family: Roboto, Helvetica, Arial, sans-serif;
    font-size: 14px;
    line-height: 1.4;
    color: #004d40;
  }
  .jaf-portal-root {
    position: relative;
    z-index: 2147483646;
  }
  svg.MuiSvgIcon-root {
    width: 1em !important;
    height: 1em !important;
    font-size: 1.25rem !important;
    flex: none !important;
    position: static !important;
    top: auto !important;
  }
`;

export type ShadowMount = {
  host: HTMLElement;
  shadowRoot: ShadowRoot;
  appContainer: HTMLElement;
  portalContainer: HTMLElement;
  cache: EmotionCache;
  emotionContainer: HTMLElement;
  root: Root;
  unmount: () => void;
};

export type CreateShadowHostOptions = {
  id?: string;
  overlay?: boolean;
};

export function createShadowHost(
  options: CreateShadowHostOptions = {},
): ShadowMount {
  const host = document.createElement('div');
  host.classList.add(JAF_WIDGET_CLASS);
  host.setAttribute(JAF_HOST_ATTR, 'true');
  if (options.id) {
    host.id = options.id;
  }
  host.style.cssText = options.overlay
    ? `${HOST_STYLE}; position: fixed; inset: 0; pointer-events: none; z-index: 2147483646; display: block;`
    : HOST_STYLE;

  const shadowRoot = host.attachShadow({ mode: 'open' });
  const styleEl = document.createElement('style');
  styleEl.textContent = SHADOW_BASE_CSS;
  // Emotion's style sheet inserts <style> tags into an Element. A dedicated
  // container inside the shadow root keeps those tags out of document.head.
  const emotionContainer = document.createElement('div');
  emotionContainer.setAttribute('data-jaf-emotion', 'true');
  const appContainer = document.createElement('div');
  appContainer.className = 'jaf-shadow-root';
  const portalContainer = document.createElement('div');
  portalContainer.className = 'jaf-portal-root';
  if (options.overlay) {
    portalContainer.style.pointerEvents = 'auto';
    appContainer.style.pointerEvents = 'auto';
  }
  shadowRoot.append(styleEl, emotionContainer, appContainer, portalContainer);

  const cache = createCache({
    key: 'jaf',
    container: emotionContainer,
    prepend: true,
  });
  const root = createRoot(appContainer);

  return {
    host,
    shadowRoot,
    appContainer,
    portalContainer,
    cache,
    emotionContainer,
    root,
    unmount: () => {
      root.unmount();
      host.remove();
    },
  };
}

export function renderInShadow(mount: ShadowMount, app: ReactNode): void {
  const theme = createJafTheme(mount.portalContainer);
  mount.root.render(
    React.createElement(
      CacheProvider,
      { value: mount.cache },
      React.createElement(
        StyledEngineProvider,
        { injectFirst: true },
        React.createElement(ThemeProvider, { theme }, app),
      ),
    ),
  );
}

export function mountReactAppInShadow(
  app: ReactNode,
  insertHost: (host: HTMLElement) => void,
  options: CreateShadowHostOptions = {},
): ShadowMount {
  const mount = createShadowHost(options);
  insertHost(mount.host);
  renderInShadow(mount, app);
  return mount;
}

export function getShadowPortalContainer(
  node: Node | null | undefined,
): HTMLElement | undefined {
  const root = node instanceof Element ? node.getRootNode() : null;
  if (root instanceof ShadowRoot) {
    const portal = root.querySelector('.jaf-portal-root');
    if (portal instanceof HTMLElement) {
      return portal;
    }
  }
  return undefined;
}
