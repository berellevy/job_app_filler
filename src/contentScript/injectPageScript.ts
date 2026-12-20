/**
 * Inject a page-world script from the extension.
 *
 * `type=module` is always decoded as UTF-8, but classic scripts are not.
 * Track 1 switched to a classic script for broader Chromium/Edge support,
 * so the tag must declare UTF-8 or Chrome can mis-decode lodash/MUI
 * unicode and throw `Uncaught SyntaxError: Invalid or unexpected token`.
 */
export function injectPageScript(
  filePath: string,
  onError?: (error: Error) => void,
): HTMLScriptElement {
  const script = document.createElement('script');
  script.src = chrome.runtime.getURL(filePath);
  script.async = true;
  script.charset = 'utf-8';
  script.setAttribute('charset', 'utf-8');
  script.onload = function () {
    script.remove();
  };
  script.onerror = function () {
    onError?.(new Error(`${filePath} failed to load`));
  };
  (document.head || document.documentElement).appendChild(script);
  return script;
}
