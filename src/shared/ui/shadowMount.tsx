import createCache, { EmotionCache } from '@emotion/cache';
import { CacheProvider } from '@emotion/react';
import { ThemeProvider } from '@mui/material/styles';
import React, { ReactNode } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { createJafTheme } from '@src/shared/utils/react';

export const JAF_WIDGET_CLASS = 'jaf-widget';
export const JAF_HOST_ATTR = 'data-jaf-host';
export const JAF_FOR_ATTR = 'data-jaf-for';
export const JAF_CONTENT_ROOT_ID = 'jaf-content-root';

const HOST_STYLE = [
  'all: initial',
  'display: inline-flex',
  'align-items: center',
  'justify-content: flex-start',
  'box-sizing: border-box',
  'margin: 4px 0 0',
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
  .jaf-shadow-root {
    display: inline-flex;
    align-items: center;
  }
  .jaf-portal-root {
    position: relative;
    z-index: 2147483646;
  }
  .jaf-widget-row {
    display: inline-flex;
    flex-direction: row;
    align-items: center;
    gap: 6px;
  }
  .jaf-fill-error {
    color: #b71c1c;
    font-size: 12px;
    line-height: 1.2;
    max-width: 16rem;
  }
  .jaf-logo {
    display: inline-flex;
    flex-direction: row;
    align-items: center;
    justify-content: center;
    width: 1.7em;
    height: 1.7em;
    border-radius: 50%;
    background: #00897b;
    color: #fff;
    font-size: 1.25rem;
    line-height: 1;
    box-shadow: 0 3px 5px rgba(0,0,0,.2);
    flex: none;
  }
  .jaf-logo span {
    display: inline;
    color: #fff;
    line-height: 1;
  }
  .jaf-logo .jaf-logo-j { font-weight: 100; font-size: .65em; }
  .jaf-logo .jaf-logo-a { font-weight: 500; font-size: .75em; }
  .jaf-logo .jaf-logo-f { font-weight: 900; font-size: .8em; }
  button {
    font-family: inherit;
    cursor: pointer;
  }
  .MuiPaper-root,
  .MuiCard-root,
  .MuiPopover-paper,
  .MuiDialog-paper {
    background-color: #fff;
    color: #004d40;
  }
  .MuiPopper-root,
  .MuiPopover-root,
  .MuiModal-root,
  .MuiDialog-root {
    z-index: 2147483646;
  }
  .MuiBreadcrumbs-ol {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    list-style: none;
    margin: 0;
    padding: 0;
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
  fieldId?: string;
};

export function createShadowHost(
  options: CreateShadowHostOptions = {},
): ShadowMount {
  const host = document.createElement('div');
  host.classList.add(JAF_WIDGET_CLASS);
  host.setAttribute(JAF_HOST_ATTR, 'true');
  if (options.fieldId) {
    host.setAttribute(JAF_FOR_ATTR, options.fieldId);
  }
  if (options.id) {
    host.id = options.id;
  }
  host.style.cssText = options.overlay
    ? `${HOST_STYLE}; position: fixed; inset: 0; pointer-events: none; z-index: 2147483646; display: block; margin: 0;`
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
  // Do not wrap with StyledEngineProvider injectFirst. That provider creates a
  // second Emotion cache on document.head and overrides this shadow cache,
  // which leaves Shadow DOM UI completely unstyled.
  mount.root.render(
    React.createElement(
      CacheProvider,
      { value: mount.cache },
      React.createElement(ThemeProvider, { theme }, app),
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

export function pruneOrphanWidgetHosts(root: ParentNode = document): void {
  const seen = new Set<string>();
  root
    .querySelectorAll<HTMLElement>(`[${JAF_HOST_ATTR}][${JAF_FOR_ATTR}]`)
    .forEach((host) => {
      const fieldId = host.getAttribute(JAF_FOR_ATTR);
      if (!fieldId) {
        host.remove();
        return;
      }
      const field = document.querySelector(
        `[job-app-filler="${CSS.escape(fieldId)}"]`,
      );
      if (!field || !field.isConnected || seen.has(fieldId)) {
        host.remove();
        return;
      }
      seen.add(fieldId);
    });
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
