import { beforeEach, describe, expect, it, vi } from 'vitest';
import { injectPageScript } from './injectPageScript';

describe('injectPageScript', () => {
  beforeEach(() => {
    document.head.innerHTML = '';
    vi.stubGlobal('chrome', {
      runtime: {
        getURL: (filePath: string) => `chrome-extension://test/${filePath}`,
      },
    });
  });

  it('injects a classic script tagged as UTF-8', () => {
    const script = injectPageScript('inject.js');

    expect(script.src).toBe('chrome-extension://test/inject.js');
    expect(script.charset).toBe('utf-8');
    expect(script.getAttribute('charset')).toBe('utf-8');
    expect(script.type).not.toBe('module');
    expect(document.head.contains(script)).toBe(true);
  });
});
